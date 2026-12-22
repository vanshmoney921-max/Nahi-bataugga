import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument } from 'pdf-lib';
import type { FolioDocument, PageData } from '../types/folio';
import { getAllPagesForDoc, getBlob } from '../db/storage';
import { renderPaperTemplate } from './templates';
import { drawStroke } from './strokeMath';

// Configure local bundled worker once
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

// Cache loaded PDFDocumentProxy instances so switching pages in a 1,000-page PDF is instant
const pdfDocCache = new Map<string, pdfjsLib.PDFDocumentProxy>();
const PDF_THUMB_CACHE_LIMIT = 80;
const thumbCache = new Map<string, string>(); // `${blobId}:${pageNumber}` -> dataURL

// Pre-rendered PDF page bitmaps so scrolling through an opened PDF has ZERO buffer/lag!
const preloadedPageCache = new Map<string, Map<number, HTMLCanvasElement>>(); // blobId -> (pageNum -> canvas)
const preloadedCompleteSet = new Set<string>();

export function hasPreloadedPdf(blobId: string): boolean {
  return preloadedCompleteSet.has(blobId);
}

export function getPreloadedPdfPage(blobId: string, pageNumber: number): HTMLCanvasElement | null {
  return preloadedPageCache.get(blobId)?.get(pageNumber) || null;
}

export async function preloadAllPdfPages(
  blobId: string,
  targetLogicalWidth: number,
  targetLogicalHeight: number,
  renderScale: number,
  onProgress?: (loaded: number, total: number) => void,
  shouldCancel?: () => boolean
): Promise<boolean> {
  if (preloadedCompleteSet.has(blobId)) {
    const map = preloadedPageCache.get(blobId);
    onProgress?.(map?.size || 0, map?.size || 0);
    return true;
  }

  const pdf = await loadPdfProxy(blobId);
  const total = pdf.numPages;

  // Smart memory budget so even 500–1,000 page PDFs preload safely without crashing tablets
  const effectiveScale =
    total > 350 ? Math.min(renderScale, 0.72) : total > 150 ? Math.min(renderScale, 0.92) : Math.min(renderScale, 1.25);

  let map = preloadedPageCache.get(blobId);
  if (!map) {
    map = new Map<number, HTMLCanvasElement>();
    preloadedPageCache.set(blobId, map);
  }

  // Cap cached canvases on gigantic >400-page textbooks to protect tablet RAM while preloading the doc proxy
  const maxCachePages = 220;
  const pagesToCache = Math.min(total, maxCachePages);

  for (let p = 1; p <= pagesToCache; p++) {
    if (shouldCancel?.()) return false;
    if (!map.has(p)) {
      try {
        const page = await pdf.getPage(p);
        const baseViewport = page.getViewport({ scale: 1 });
        const fitScale = Math.min(
          (targetLogicalWidth * effectiveScale) / baseViewport.width,
          (targetLogicalHeight * effectiveScale) / baseViewport.height
        );
        const viewport = page.getViewport({ scale: fitScale });
        const off = document.createElement('canvas');
        off.width = Math.round(viewport.width);
        off.height = Math.round(viewport.height);
        const ctx = off.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, off.width, off.height);
          await page.render({ canvasContext: ctx, viewport, canvas: off }).promise;
          map.set(p, off);
        }
        page.cleanup();
      } catch {
        // skip broken individual page without aborting whole PDF
      }
    }
    onProgress?.(p, pagesToCache);
    // Yield to paint loop so progress bar updates smoothly at 60fps
    if (p % 2 === 0 || total <= 20) {
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
    }
  }

  if (pagesToCache === total) {
    preloadedCompleteSet.add(blobId);
  }
  return true;
}

export async function loadPdfProxy(blobId: string): Promise<pdfjsLib.PDFDocumentProxy> {
  const existing = pdfDocCache.get(blobId);
  if (existing) return existing;

  const blob = await getBlob(blobId);
  if (!blob) throw new Error('PDF file not found in local storage.');
  const buffer = await blob.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: buffer, disableAutoFetch: true, disableStream: false });
  const proxy = await loadingTask.promise;
  pdfDocCache.set(blobId, proxy);
  return proxy;
}

export function evictPdfProxy(blobId: string) {
  const proxy = pdfDocCache.get(blobId);
  if (proxy) {
    proxy.cleanup();
    pdfDocCache.delete(blobId);
  }
  preloadedCompleteSet.delete(blobId);
  const cachedMap = preloadedPageCache.get(blobId);
  if (cachedMap) {
    cachedMap.forEach((c) => {
      c.width = 0;
      c.height = 0;
    });
    cachedMap.clear();
    preloadedPageCache.delete(blobId);
  }
  for (const k of Array.from(thumbCache.keys())) {
    if (k.startsWith(`${blobId}:`)) thumbCache.delete(k);
  }
}

export async function inspectPdfFile(file: File): Promise<{ pageCount: number; width: number; height: number }> {
  const buffer = await file.arrayBuffer();
  const task = pdfjsLib.getDocument({ data: buffer, disableAutoFetch: true });
  const pdf = await task.promise;
  const page1 = await pdf.getPage(1);
  const viewport = page1.getViewport({ scale: 1 });
  const count = pdf.numPages;
  await task.destroy();
  // Normalize width to ~816 logical units while preserving exact aspect ratio
  const scale = 816 / viewport.width;
  return {
    pageCount: count,
    width: Math.round(viewport.width * scale),
    height: Math.round(viewport.height * scale),
  };
}

export async function renderPdfPageToCanvas(
  blobId: string,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  targetLogicalWidth: number,
  targetLogicalHeight: number,
  renderScale = 1.5
): Promise<{ cancel: () => void; done: Promise<boolean> }> {
  let cancelled = false;
  let activeRenderTask: pdfjsLib.RenderTask | null = null;

  const done = (async () => {
    try {
      // Instant <0.2ms blit if page was already preloaded — ZERO buffer/lag!
      const preloaded = getPreloadedPdfPage(blobId, pageNumber);
      if (preloaded && !cancelled) {
        canvas.width = preloaded.width;
        canvas.height = preloaded.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(preloaded, 0, 0);
          return true;
        }
      }

      const pdf = await loadPdfProxy(blobId);
      if (cancelled || pageNumber < 1 || pageNumber > pdf.numPages) return false;
      const page = await pdf.getPage(pageNumber);
      if (cancelled) return false;

      const baseViewport = page.getViewport({ scale: 1 });
      const fitScale = Math.min(
        (targetLogicalWidth * renderScale) / baseViewport.width,
        (targetLogicalHeight * renderScale) / baseViewport.height
      );
      const viewport = page.getViewport({ scale: fitScale });

      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) return false;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      activeRenderTask = page.render({ canvasContext: ctx, viewport, canvas });
      await activeRenderTask.promise;
      return !cancelled;
    } catch {
      return false;
    }
  })();

  return {
    cancel: () => {
      cancelled = true;
      if (activeRenderTask) {
        try {
          activeRenderTask.cancel();
        } catch {
          // ignore
        }
      }
    },
    done,
  };
}

export async function renderPdfThumbnail(blobId: string, pageNumber: number): Promise<string | null> {
  const key = `${blobId}:${pageNumber}`;
  const cached = thumbCache.get(key);
  if (cached) return cached;

  try {
    const pdf = await loadPdfProxy(blobId);
    if (pageNumber < 1 || pageNumber > pdf.numPages) return null;
    const page = await pdf.getPage(pageNumber);
    const vp = page.getViewport({ scale: 1 });
    const scale = 120 / vp.width;
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const url = canvas.toDataURL('image/jpeg', 0.65);
    thumbCache.set(key, url);
    if (thumbCache.size > PDF_THUMB_CACHE_LIMIT) {
      const oldest = thumbCache.keys().next().value;
      if (oldest) thumbCache.delete(oldest);
    }
    return url;
  } catch {
    return null;
  }
}

/** Composite a single page (background + strokes + texts + images + tapes) to an offscreen canvas for PNG/PDF export */
export async function compositePageToCanvas(
  doc: FolioDocument,
  page: PageData,
  scale = 2,
  includeTapes = true
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(doc.pageWidth * scale);
  canvas.height = Math.round(doc.pageHeight * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  // Base layer
  if (doc.kind === 'pdf' && doc.pdfBlobId) {
    const pdfCanvas = document.createElement('canvas');
    const task = await renderPdfPageToCanvas(
      doc.pdfBlobId,
      page.pageNumber,
      pdfCanvas,
      doc.pageWidth,
      doc.pageHeight,
      scale
    );
    await task.done;
    ctx.drawImage(pdfCanvas, 0, 0, doc.pageWidth, doc.pageHeight);
  } else {
    renderPaperTemplate(
      ctx,
      doc.pageWidth,
      doc.pageHeight,
      page.templateOverride || doc.template,
      page.colorOverride || doc.paperColor
    );
  }

  // Images
  for (const imgItem of page.images) {
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, imgItem.x, imgItem.y, imgItem.width, imgItem.height);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = imgItem.dataUrl;
    });
  }

  // Highlighter behind ink
  for (const s of page.strokes) {
    if (s.tool === 'highlighter') drawStroke(ctx, s);
  }
  // Regular ink
  for (const s of page.strokes) {
    if (s.tool !== 'highlighter') drawStroke(ctx, s);
  }

  // Text items
  for (const t of page.texts) {
    ctx.save();
    if (t.background) {
      ctx.fillStyle = t.background;
      ctx.fillRect(t.x - 4, t.y - 2, t.width + 8, t.fontSize * 1.4 * Math.max(1, t.text.split('\n').length) + 4);
    }
    const fam =
      t.fontFamily === 'serif'
        ? '"Lora", Georgia, serif'
        : t.fontFamily === 'mono'
        ? '"JetBrains Mono", monospace'
        : '"Plus Jakarta Sans", sans-serif';
    ctx.font = `${t.italic ? 'italic ' : ''}${t.bold ? '700 ' : '400 '}${t.fontSize}px ${fam}`;
    ctx.fillStyle = t.color;
    ctx.textBaseline = 'top';
    const lines = t.text.split('\n');
    lines.forEach((line, idx) => {
      ctx.fillText(line, t.x, t.y + idx * t.fontSize * 1.38);
    });
    ctx.restore();
  }

  // Unrevealed occlusion tapes
  if (includeTapes) {
    for (const tape of page.tapes) {
      if (tape.revealed) continue;
      ctx.save();
      ctx.fillStyle = tape.color;
      ctx.fillRect(tape.x, tape.y, tape.width, tape.height);
      if (tape.label) {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tape.label, tape.x + tape.width / 2, tape.y + tape.height / 2);
      }
      ctx.restore();
    }
  }

  return canvas;
}

export async function exportPagesToPdf(
  doc: FolioDocument,
  fromPage: number,
  toPage: number,
  onProgress?: (current: number, total: number) => void
): Promise<Uint8Array> {
  const start = Math.max(1, Math.min(doc.pageCount, fromPage));
  const end = Math.max(start, Math.min(doc.pageCount, toPage));
  const total = end - start + 1;

  const storedPages = await getAllPagesForDoc(doc.id);
  const pageMap = new Map<number, PageData>();
  for (const p of storedPages) pageMap.set(p.pageNumber, p);

  const outPdf = await PDFDocument.create();
  for (let pNum = start; pNum <= end; pNum++) {
    onProgress?.(pNum - start + 1, total);
    const data: PageData = pageMap.get(pNum) || {
      id: `${doc.id}:${pNum}`,
      docId: doc.id,
      pageNumber: pNum,
      strokes: [],
      texts: [],
      tapes: [],
      images: [],
      updatedAt: Date.now(),
    };
    const canvas = await compositePageToCanvas(doc, data, 1.5, true);
    const jpgDataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const jpgBytes = await fetch(jpgDataUrl).then((r) => r.arrayBuffer());
    const embedded = await outPdf.embedJpg(jpgBytes);
    const pdfPage = outPdf.addPage([doc.pageWidth * 0.75, doc.pageHeight * 0.75]);
    pdfPage.drawImage(embedded, {
      x: 0,
      y: 0,
      width: doc.pageWidth * 0.75,
      height: doc.pageHeight * 0.75,
    });
  }

  return outPdf.save();
}

const pdfTextCache = new Map<string, Map<number, string>>();

/**
 * Search inside an imported PDF's text layer with per-page plain-text caching
 * so subsequent queries feel instant even on large textbooks.
 */
export async function searchPdfText(
  blobId: string,
  query: string,
  maxMatches = 12,
  maxScanPages = 160
): Promise<Array<{ pageNumber: number; snippet: string }>> {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const pdf = await loadPdfProxy(blobId);
  let cache = pdfTextCache.get(blobId);
  if (!cache) {
    cache = new Map<number, string>();
    pdfTextCache.set(blobId, cache);
  }
  const results: Array<{ pageNumber: number; snippet: string }> = [];
  const limit = Math.min(pdf.numPages, maxScanPages);

  for (let p = 1; p <= limit; p++) {
    let text = cache.get(p);
    if (text === undefined) {
      try {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        text = content.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ');
        cache.set(p, text);
        page.cleanup();
      } catch {
        cache.set(p, '');
        text = '';
      }
    }
    if (!text) continue;
    const idx = text.toLowerCase().indexOf(q);
    if (idx !== -1) {
      const start = Math.max(0, idx - 34);
      const end = Math.min(text.length, idx + q.length + 52);
      const snippet = `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
      results.push({ pageNumber: p, snippet });
      if (results.length >= maxMatches) break;
    }
  }
  return results;
}

