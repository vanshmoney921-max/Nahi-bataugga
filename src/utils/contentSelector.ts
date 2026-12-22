import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { Bookmark, Flashcard, FolioDocument, PageData } from '../types/folio';
import type {
  AITransformResult,
  ContentUnitKind,
  HighlightSnippet,
  SelectableDocument,
  SelectablePage,
  SelectableUnit,
  SelectionPayload,
} from '../types/aiStudio';

/** Cleanly break a raw text block into headings, subheadings, bullets, and paragraphs */
function parseTextBlockIntoUnits(
  rawText: string,
  docId: string,
  docTitle: string,
  pageNumber: number,
  fontSize: number,
  bold: boolean,
  prefix: string,
  activeHeading: { value: string }
): SelectableUnit[] {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const units: SelectableUnit[] = [];

  lines.forEach((line, idx) => {
    const id = `${prefix}_l${idx}`;
    let kind: ContentUnitKind = 'paragraph';
    let cleanText = line;

    if (/^(?:[-*•▪◦‣–—]|\d+[.)]|[a-z][.)])\s+/.test(line)) {
      kind = 'bullet';
      cleanText = line.replace(/^(?:[-*•▪◦‣–—]|\d+[.)]|[a-z][.)])\s+/, '').trim();
    } else if (/^#{1}\s+/.test(line)) {
      kind = 'heading';
      cleanText = line.replace(/^#+\s*/, '').trim();
      activeHeading.value = cleanText;
    } else if (/^#{2,4}\s+/.test(line)) {
      kind = 'subheading';
      cleanText = line.replace(/^#+\s*/, '').trim();
      activeHeading.value = cleanText;
    } else if ((bold && fontSize >= 20 && line.length <= 120) || (fontSize >= 22 && line.length <= 110)) {
      kind = 'heading';
      activeHeading.value = cleanText;
    } else if (
      (bold && fontSize >= 15 && line.length <= 110) ||
      (/^[A-Z0-9][A-Z0-9\s\-&()/:]{3,70}$/.test(line) && !/[.!?]$/.test(line)) ||
      (line.endsWith(':') && line.length <= 75 && !line.includes('. '))
    ) {
      kind = 'subheading';
      activeHeading.value = cleanText;
    }

    if (!cleanText) return;
    units.push({
      id,
      docId,
      docTitle,
      pageNumber,
      kind,
      text: cleanText,
      headingContext: kind === 'heading' || kind === 'subheading' ? undefined : activeHeading.value || undefined,
    });
  });

  return units;
}

/** Build full selectable hierarchy (docs -> pages -> headings/subheadings/paragraphs/bullets/bookmarks/cards/stickies) */
export function buildSelectableLibrary(
  docs: FolioDocument[],
  pagesByDoc: Map<string, PageData[]>,
  bookmarks: Bookmark[],
  flashcards: Flashcard[]
): SelectableDocument[] {
  return docs.map((doc) => {
    const pagesMap = new Map<number, SelectableUnit[]>();
    const addUnit = (pageNum: number, unit: SelectableUnit) => {
      const list = pagesMap.get(pageNum) || [];
      list.push(unit);
      pagesMap.set(pageNum, list);
    };

    const activeHeading = { value: '' };

    // 1. Real page text boxes & sticky notes
    const docPages = (pagesByDoc.get(doc.id) || []).slice().sort((a, b) => a.pageNumber - b.pageNumber);
    for (const pg of docPages) {
      const sortedTexts = (pg.texts || [])
        .filter((t) => t.text && t.text.trim())
        .slice()
        .sort((a, b) => a.y - b.y || a.x - b.x);

      sortedTexts.forEach((t, ti) => {
        const parsed = parseTextBlockIntoUnits(
          t.text,
          doc.id,
          doc.title,
          pg.pageNumber,
          t.fontSize || 14,
          Boolean(t.bold),
          `u:${doc.id}:p${pg.pageNumber}:t${t.id || ti}`,
          activeHeading
        );
        parsed.forEach((u) => addUnit(pg.pageNumber, u));
      });

      (pg.stickyNotes || []).forEach((st, si) => {
        const txt = st.text?.trim();
        if (!txt) return;
        addUnit(pg.pageNumber, {
          id: `u:${doc.id}:p${pg.pageNumber}:s${st.id || si}`,
          docId: doc.id,
          docTitle: doc.title,
          pageNumber: pg.pageNumber,
          kind: 'sticky',
          text: txt,
          headingContext: activeHeading.value || undefined,
        });
      });
    }

    // 2. Bookmarks linked to this doc
    bookmarks
      .filter((b) => b.docId === doc.id)
      .forEach((bm) => {
        const combined = [bm.label, bm.note].filter(Boolean).join(' — ').trim();
        if (!combined) return;
        addUnit(bm.pageNumber || 1, {
          id: `u:${doc.id}:p${bm.pageNumber || 1}:bm${bm.id}`,
          docId: doc.id,
          docTitle: doc.title,
          pageNumber: bm.pageNumber || 1,
          kind: 'bookmark',
          text: combined,
        });
      });

    // 3. Flashcards linked to this doc
    flashcards
      .filter((fc) => fc.docId === doc.id)
      .forEach((fc) => {
        const text = `Q: ${fc.front.trim()} | A: ${fc.back.trim()}`;
        addUnit(fc.pageNumber || 1, {
          id: `u:${doc.id}:p${fc.pageNumber || 1}:fc${fc.id}`,
          docId: doc.id,
          docTitle: doc.title,
          pageNumber: fc.pageNumber || 1,
          kind: 'flashcard',
          text,
        });
      });

    // 4. Scratchpad text stored directly on the document
    if (doc.scratchpadText && doc.scratchpadText.trim()) {
      const parsed = parseTextBlockIntoUnits(
        doc.scratchpadText,
        doc.id,
        doc.title,
        0,
        14,
        false,
        `u:${doc.id}:p0:pad`,
        { value: 'Scratchpad' }
      );
      parsed.forEach((u) => addUnit(0, { ...u, kind: u.kind === 'paragraph' ? 'scratchpad' : u.kind }));
    }

    const pages: SelectablePage[] = Array.from(pagesMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([pageNumber, units]) => ({
        docId: doc.id,
        docTitle: doc.title,
        pageNumber,
        units,
      }));

    const totalUnits = pages.reduce((sum, p) => sum + p.units.length, 0);
    return {
      docId: doc.id,
      title: doc.title,
      folder: doc.folder,
      kind: doc.kind,
      pages,
      totalUnits,
    };
  });
}

/** Determine tri-state checkbox value for a set of child IDs */
export function getTriState(ids: string[], selectedIds: Set<string>): 'all' | 'some' | 'none' {
  if (ids.length === 0) return 'none';
  let hit = 0;
  for (const id of ids) {
    if (selectedIds.has(id)) hit++;
  }
  if (hit === 0) return 'none';
  if (hit === ids.length) return 'all';
  return 'some';
}

/** Compile STRICTLY the selected units + highlighted snippets into the AI payload */
export function buildSelectionPayload(
  library: SelectableDocument[],
  selectedIds: Set<string>,
  highlights: HighlightSnippet[]
): SelectionPayload {
  const chosenDocIds = new Set<string>();
  const chosenPageKeys = new Set<string>();
  const chosenDocTitles = new Set<string>();
  const selectedHeadings: string[] = [];

  let paragraphsCount = 0;
  let headingsCount = 0;
  let bulletsCount = 0;

  const sections: string[] = [];

  for (const doc of library) {
    const docBlocks: string[] = [];
    for (const pg of doc.pages) {
      const picked = pg.units.filter((u) => selectedIds.has(u.id));
      if (picked.length === 0) continue;

      chosenDocIds.add(doc.docId);
      chosenDocTitles.add(doc.title);
      chosenPageKeys.add(`${doc.docId}:${pg.pageNumber}`);

      const pgLabel = pg.pageNumber === 0 ? 'Scratchpad' : `Page ${pg.pageNumber}`;
      const lines = picked.map((u) => {
        if (u.kind === 'heading' || u.kind === 'subheading') {
          headingsCount++;
          selectedHeadings.push(u.text);
          return `${u.kind === 'heading' ? '## ' : '### '}${u.text}`;
        }
        if (u.kind === 'bullet') {
          bulletsCount++;
          return `- ${u.text}`;
        }
        if (u.kind === 'bookmark') {
          paragraphsCount++;
          return `[Bookmark] ${u.text}`;
        }
        if (u.kind === 'flashcard') {
          paragraphsCount++;
          return `[Flashcard] ${u.text}`;
        }
        if (u.kind === 'sticky') {
          paragraphsCount++;
          return `[Sticky Note] ${u.text}`;
        }
        paragraphsCount++;
        return u.text;
      });
      docBlocks.push(`[${pgLabel}]\n${lines.join('\n')}`);
    }

    if (docBlocks.length > 0) {
      sections.push(`=== NOTE: ${doc.title} (${doc.folder}) ===\n${docBlocks.join('\n\n')}`);
    }
  }

  // Append highlighted excerpts strictly selected by the user
  if (highlights.length > 0) {
    highlights.forEach((h) => {
      chosenDocIds.add(h.docId);
      chosenDocTitles.add(h.docTitle);
      chosenPageKeys.add(`${h.docId}:${h.pageNumber}`);
    });
    const hlBlock = highlights
      .map(
        (h) =>
          `> "${h.text}" (from ${h.docTitle}, ${h.pageNumber === 0 ? 'Scratchpad' : `Page ${h.pageNumber}`})`
      )
      .join('\n');
    sections.push(`=== HIGHLIGHTED EXCERPTS ===\n${hlBlock}`);
  }

  const compiledText = sections.join('\n\n').trim();
  const wordCount = compiledText ? compiledText.split(/\s+/).filter(Boolean).length : 0;

  return {
    notesCount: chosenDocIds.size,
    pagesCount: chosenPageKeys.size,
    paragraphsCount,
    headingsCount,
    bulletsCount,
    highlightsCount: highlights.length,
    totalItems: selectedIds.size + highlights.length,
    wordCount,
    selectedHeadings: Array.from(new Set(selectedHeadings)),
    selectedDocTitles: Array.from(chosenDocTitles),
    compiledText,
    previewText: compiledText.slice(0, 4500),
  };
}

/** Format the complete AI result into clean plain text / markdown for copying or saving to a note */
export function formatResultAsNoteText(result: AITransformResult): string {
  const { summary, chartAnalysis } = result;
  const lines: string[] = [];
  lines.push(`# ${summary.mainTopic}`);
  lines.push('');
  lines.push(`## Overall Summary`);
  lines.push(summary.overallSummary);
  lines.push('');

  if (summary.importantHeadings.length > 0) {
    lines.push(`## Important Headings`);
    summary.importantHeadings.forEach((h) => lines.push(`- ${h}`));
    lines.push('');
  }

  if (summary.keyConcepts.length > 0) {
    lines.push(`## Key Concepts`);
    summary.keyConcepts.forEach((c) => {
      lines.push(`- ${c.term}: ${c.definition}${c.detail ? ` (${c.detail})` : ''}`);
    });
    lines.push('');
  }

  if (summary.supportingPoints.length > 0) {
    lines.push(`## Supporting Points`);
    summary.supportingPoints.forEach((p) => lines.push(`- ${p}`));
    lines.push('');
  }

  if (summary.factsAndFigures.length > 0) {
    lines.push(`## Important Facts & Figures`);
    summary.factsAndFigures.forEach((f) => lines.push(`- ${f}`));
    lines.push('');
  }

  if (summary.relationships.length > 0) {
    lines.push(`## Relationships`);
    summary.relationships.forEach((r) => lines.push(`- ${r.from} --[${r.label}]--> ${r.to}`));
    lines.push('');
  }

  if (summary.conclusions.length > 0) {
    lines.push(`## Conclusions`);
    summary.conclusions.forEach((c) => lines.push(`- ${c}`));
    lines.push('');
  }

  if (summary.keyTakeaways.length > 0) {
    lines.push(`## Key Takeaways`);
    summary.keyTakeaways.forEach((t) => lines.push(`- ${t}`));
    lines.push('');
  }

  if (chartAnalysis.numericSeries.length > 0) {
    lines.push(`## Chart Data (${chartAnalysis.chartTitle})`);
    chartAnalysis.numericSeries.forEach((s) =>
      lines.push(`- ${s.label}: ${s.value}${s.unit ? ` ${s.unit}` : ''}`)
    );
    lines.push('');
  }

  return lines.join('\n').trim();
}

/** Rasterize an SVG element cleanly to a PNG data URL */
export async function exportSvgElementToPng(
  svgEl: SVGSVGElement,
  fileName: string,
  scale = 2
): Promise<string> {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  const vb = svgEl.viewBox.baseVal;
  const width = vb && vb.width > 0 ? vb.width : svgEl.clientWidth || 1000;
  const height = vb && vb.height > 0 ? vb.height : svgEl.clientHeight || 650;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));

  const serialized = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Failed to render diagram to image.'));
      i.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.fillStyle = '#FAF8FE';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = fileName.endsWith('.png') ? fileName : `${fileName}.png`;
    a.click();
    return dataUrl;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Generate a clean, multi-page PDF report containing the Summary + optional embedded diagram PNG */
export async function exportAIResultToPdf(
  result: AITransformResult,
  diagramSvgEl?: SVGSVGElement | null
): Promise<void> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;

  const sanitize = (s: string) =>
    s
      .replace(/[^\x20-\x7E\n]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const wrapLine = (text: string, size: number, f: typeof font): string[] => {
    const words = sanitize(text).split(' ');
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (f.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
    return lines.length > 0 ? lines : [''];
  };

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };

  // Title banner
  page.drawRectangle({
    x: 0,
    y: pageHeight - 78,
    width: pageWidth,
    height: 78,
    color: rgb(0.32, 0.16, 0.62),
  });
  page.drawText(sanitize(result.summary.mainTopic).slice(0, 62), {
    x: margin,
    y: pageHeight - 42,
    size: 16,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText('Bookit AI Summary & Visual Study Report', {
    x: margin,
    y: pageHeight - 62,
    size: 9.5,
    font,
    color: rgb(0.88, 0.83, 1),
  });
  y = pageHeight - 104;

  const writeSection = (heading: string, paragraphs: string[]) => {
    if (paragraphs.length === 0) return;
    ensureSpace(32);
    page.drawText(sanitize(heading), {
      x: margin,
      y,
      size: 11.5,
      font: bold,
      color: rgb(0.35, 0.16, 0.68),
    });
    y -= 16;
    for (const p of paragraphs) {
      const wrapped = wrapLine(p, 9.5, font);
      for (const ln of wrapped) {
        ensureSpace(14);
        page.drawText(ln, {
          x: margin,
          y,
          size: 9.5,
          font,
          color: rgb(0.18, 0.15, 0.25),
        });
        y -= 13;
      }
      y -= 3;
    }
    y -= 8;
  };

  writeSection('Overall Summary', [result.summary.overallSummary]);
  writeSection('Important Headings', result.summary.importantHeadings.map((h) => `- ${h}`));
  writeSection(
    'Key Concepts',
    result.summary.keyConcepts.map((c) => `- ${c.term}: ${c.definition}`)
  );
  writeSection('Supporting Points', result.summary.supportingPoints.map((p) => `- ${p}`));
  writeSection('Facts & Figures', result.summary.factsAndFigures.map((f) => `- ${f}`));
  writeSection(
    'Concept Relationships',
    result.summary.relationships.map((r) => `- ${r.from} -> (${r.label}) -> ${r.to}`)
  );
  writeSection('Conclusions', result.summary.conclusions.map((c) => `- ${c}`));
  writeSection('Key Takeaways', result.summary.keyTakeaways.map((t) => `- ${t}`));

  // Embed diagram SVG if available
  if (diagramSvgEl) {
    try {
      const clone = diagramSvgEl.cloneNode(true) as SVGSVGElement;
      const vb = diagramSvgEl.viewBox.baseVal;
      const w = vb && vb.width > 0 ? vb.width : diagramSvgEl.clientWidth || 1000;
      const h = vb && vb.height > 0 ? vb.height : diagramSvgEl.clientHeight || 650;
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', String(w));
      clone.setAttribute('height', String(h));
      const serialized = new XMLSerializer().serializeToString(clone);
      const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = url;
      });
      URL.revokeObjectURL(url);
      const c = document.createElement('canvas');
      c.width = Math.round(w * 1.5);
      c.height = Math.round(h * 1.5);
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FAF8FE';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const pngBytes = await fetch(c.toDataURL('image/png')).then((r) => r.arrayBuffer());
        const embedded = await pdfDoc.embedPng(pngBytes);
        const imgPage = pdfDoc.addPage([pageHeight, pageWidth]); // landscape for diagram
        const targetW = pageHeight - 60;
        const targetH = Math.min(pageWidth - 80, (embedded.height / embedded.width) * targetW);
        imgPage.drawText('Visual Mind Map / Diagram', {
          x: 30,
          y: pageWidth - 34,
          size: 13,
          font: bold,
          color: rgb(0.32, 0.16, 0.62),
        });
        imgPage.drawImage(embedded, {
          x: (pageHeight - targetW) / 2,
          y: (pageWidth - 50 - targetH) / 2,
          width: targetW,
          height: targetH,
        });
      }
    } catch {
      // Skip embedded diagram cleanly if rasterization fails
    }
  }

  const pdfBytes = await pdfDoc.save();
  const safeBytes = new Uint8Array(pdfBytes.length);
  safeBytes.set(pdfBytes);
  const blob = new Blob([safeBytes.buffer], { type: 'application/pdf' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  const slug = result.summary.mainTopic.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'bookit-ai';
  link.download = `${slug}-report.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
}
