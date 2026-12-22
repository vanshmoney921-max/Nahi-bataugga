import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark as BookmarkIcon, Plus, X } from 'lucide-react';
import type { Bookmark, FolioDocument, PageData, Stroke } from '../types/folio';
import { getAllPagesForDoc } from '../db/storage';
import { getPreloadedPdfPage, renderPdfThumbnail } from '../utils/pdfEngine';
import { PAPER_COLORS } from '../utils/templates';

interface PageGridModalProps {
  open: boolean;
  doc: FolioDocument;
  currentPage: number;
  annotatedPages: Set<number>;
  bookmarks: Bookmark[];
  onClose: () => void;
  onJumpToPage: (pageNumber: number) => void;
  onAddPages: (count: number) => void;
}

/** Lightweight miniature SVG renderer for real ink strokes, shapes & curved arrows in Page Overview */
const MiniStrokeLayer: React.FC<{ strokes: Stroke[]; width: number; height: number }> = ({
  strokes,
  width,
  height,
}) => {
  if (strokes.length === 0) return null;
  const maxShow = 90;
  const subset = strokes.length > maxShow ? strokes.slice(0, maxShow) : strokes;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      className="absolute inset-0 w-full h-full pointer-events-none"
    >
      {subset.map((s) => {
        const sw = Math.max(s.width * 2.2, s.tool === 'highlighter' ? 16 : 5);
        const op = s.tool === 'highlighter' ? Math.min(0.45, s.opacity) : s.opacity;

        if (s.shape) {
          const { kind, x1, y1, x2, y2, cx, cy } = s.shape;
          if (kind === 'rectangle') {
            return (
              <rect
                key={s.id}
                x={Math.min(x1, x2)}
                y={Math.min(y1, y2)}
                width={Math.abs(x2 - x1)}
                height={Math.abs(y2 - y1)}
                fill="none"
                stroke={s.color}
                strokeWidth={sw}
                opacity={op}
              />
            );
          }
          if (kind === 'ellipse') {
            return (
              <ellipse
                key={s.id}
                cx={(x1 + x2) / 2}
                cy={(y1 + y2) / 2}
                rx={Math.abs(x2 - x1) / 2}
                ry={Math.abs(y2 - y1) / 2}
                fill="none"
                stroke={s.color}
                strokeWidth={sw}
                opacity={op}
              />
            );
          }
          if (kind === 'triangle') {
            const topX = (x1 + x2) / 2;
            return (
              <polygon
                key={s.id}
                points={`${topX},${Math.min(y1, y2)} ${x2},${Math.max(y1, y2)} ${x1},${Math.max(y1, y2)}`}
                fill="none"
                stroke={s.color}
                strokeWidth={sw}
                opacity={op}
              />
            );
          }
          if (kind === 'curved-arrow') {
            const mx = cx ?? (x1 + x2) / 2 + (y2 - y1) * 0.2;
            const my = cy ?? (y1 + y2) / 2 - (x2 - x1) * 0.2;
            return (
              <path
                key={s.id}
                d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`}
                fill="none"
                stroke={s.color}
                strokeWidth={sw}
                strokeLinecap="round"
                opacity={op}
              />
            );
          }
          return (
            <line
              key={s.id}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={s.color}
              strokeWidth={sw}
              strokeLinecap="round"
              opacity={op}
            />
          );
        }

        if (s.points.length < 2) return null;
        // Decimate points for ultra-fast thumbnail rendering
        const step = Math.max(1, Math.floor(s.points.length / 22));
        let d = `M ${s.points[0].x.toFixed(1)} ${s.points[0].y.toFixed(1)}`;
        for (let i = step; i < s.points.length; i += step) {
          d += ` L ${s.points[i].x.toFixed(1)} ${s.points[i].y.toFixed(1)}`;
        }
        const last = s.points[s.points.length - 1];
        d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
        return (
          <path
            key={s.id}
            d={d}
            fill="none"
            stroke={s.color}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={op}
          />
        );
      })}
    </svg>
  );
};

/** Preloaded virtualized grid displaying real miniature text, ink strokes, and PDF thumbnails for 1,000+ pages */
export const PageGridModal: React.FC<PageGridModalProps> = ({
  open,
  doc,
  currentPage,
  annotatedPages,
  bookmarks,
  onClose,
  onJumpToPage,
  onAddPages,
}) => {
  const [filter, setFilter] = useState<'all' | 'annotated' | 'bookmarked'>('all');
  const [jumpInput, setJumpInput] = useState('');
  const [scrollTop, setScrollTop] = useState(0);
  const [pagesByNum, setPagesByNum] = useState<Map<number, PageData>>(() => new Map());
  const [loadingPages, setLoadingPages] = useState(false);
  const [thumbUrls, setThumbUrls] = useState<Record<number, string>>({});
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inflightThumbsRef = useRef<Set<number>>(new Set());
  const thumbUrlsRef = useRef<Record<number, string>>({});
  thumbUrlsRef.current = thumbUrls;

  // Preload ALL stored page text/strokes immediately whenever overview opens
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoadingPages(true);
    getAllPagesForDoc(doc.id)
      .then((pages) => {
        if (!active) return;
        const map = new Map<number, PageData>();
        for (const p of pages) {
          map.set(p.pageNumber, p);
        }
        setPagesByNum(map);
      })
      .finally(() => {
        if (active) setLoadingPages(false);
      });
    return () => {
      active = false;
    };
  }, [open, doc.id]);

  // Reset thumbnail cache when switching documents
  useEffect(() => {
    inflightThumbsRef.current.clear();
    setThumbUrls({});
  }, [doc.id, doc.pdfBlobId]);

  const bmMap = useMemo(() => {
    const m = new Map<number, Bookmark>();
    for (const b of bookmarks) m.set(b.pageNumber, b);
    return m;
  }, [bookmarks]);

  const pageNumbers = useMemo(() => {
    const out: number[] = [];
    for (let i = 1; i <= doc.pageCount; i++) {
      if (filter === 'annotated' && !annotatedPages.has(i)) continue;
      if (filter === 'bookmarked' && !bmMap.has(i)) continue;
      out.push(i);
    }
    return out;
  }, [doc.pageCount, filter, annotatedPages, bmMap]);

  const COLS = 6;
  const ROW_H = 178;
  const VIEW_H = 540;
  const totalRows = Math.ceil(pageNumbers.length / COLS);
  const startRow = Math.max(0, Math.floor(scrollTop / ROW_H) - 1);
  const endRow = Math.min(totalRows - 1, Math.ceil((scrollTop + VIEW_H) / ROW_H) + 1);

  const visibleItems = useMemo(() => {
    const items: Array<{ pageNumber: number; row: number; col: number }> = [];
    for (let r = startRow; r <= endRow; r++) {
      for (let c = 0; c < COLS; c++) {
        const idx = r * COLS + c;
        if (idx < pageNumbers.length) {
          items.push({ pageNumber: pageNumbers[idx], row: r, col: c });
        }
      }
    }
    return items;
  }, [startRow, endRow, pageNumbers]);

  // Preload PDF miniature previews for visible rows (plus 1 row overscan) cleanly with instant preloaded-cache reuse
  useEffect(() => {
    if (!open || doc.kind !== 'pdf' || !doc.pdfBlobId) return;
    let active = true;
    const blobId = doc.pdfBlobId;

    const immediate: Record<number, string> = {};
    const toRender: number[] = [];

    for (const item of visibleItems) {
      const pNum = item.pageNumber;
      if (thumbUrlsRef.current[pNum] || inflightThumbsRef.current.has(pNum)) continue;

      const pre = getPreloadedPdfPage(blobId, pNum);
      if (pre) {
        try {
          const tiny = document.createElement('canvas');
          const scale = 120 / Math.max(1, pre.width);
          tiny.width = Math.max(1, Math.round(pre.width * scale));
          tiny.height = Math.max(1, Math.round(pre.height * scale));
          const ctx = tiny.getContext('2d');
          if (ctx) {
            ctx.drawImage(pre, 0, 0, tiny.width, tiny.height);
            immediate[pNum] = tiny.toDataURL('image/jpeg', 0.68);
            continue;
          }
        } catch {
          // fall through to async thumbnail renderer
        }
      }
      toRender.push(pNum);
    }

    if (Object.keys(immediate).length > 0 && active) {
      setThumbUrls((prev) => ({ ...prev, ...immediate }));
    }

    if (toRender.length > 0) {
      toRender.forEach((p) => inflightThumbsRef.current.add(p));
      (async () => {
        // Gentle batches of 4 so scrolling through 500-page PDFs stays silky smooth
        for (let i = 0; i < toRender.length; i += 4) {
          if (!active) break;
          const batch = toRender.slice(i, i + 4);
          const results = await Promise.all(
            batch.map((pNum) => renderPdfThumbnail(blobId, pNum).then((url) => [pNum, url] as const))
          );
          if (!active) break;
          const updates: Record<number, string> = {};
          for (const [pNum, url] of results) {
            if (url) updates[pNum] = url;
          }
          if (Object.keys(updates).length > 0) {
            setThumbUrls((prev) => ({ ...prev, ...updates }));
          }
        }
      })();
    }

    return () => {
      active = false;
    };
  }, [open, doc.kind, doc.pdfBlobId, visibleItems]);

  if (!open) return null;

  const palette = PAPER_COLORS[doc.paperColor] || PAPER_COLORS.white;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Page Overview
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {doc.pageCount.toLocaleString()} total pages · {annotatedPages.size} annotated · {bookmarks.length} bookmarked
              {loadingPages ? ' · Loading previews...' : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const n = parseInt(jumpInput, 10);
                if (n >= 1 && n <= doc.pageCount) {
                  onJumpToPage(n);
                  onClose();
                }
              }}
              className="flex items-center gap-1"
            >
              <input
                type="number"
                min={1}
                max={doc.pageCount}
                value={jumpInput}
                onChange={(e) => setJumpInput(e.target.value)}
                placeholder="Jump #"
                className="w-20 px-2.5 py-1.5 text-xs rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 tabular-nums outline-none"
              />
            </form>
            <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md text-xs">
              {([
                { id: 'all', label: `All (${doc.pageCount})` },
                { id: 'annotated', label: `Annotated (${annotatedPages.size})` },
                { id: 'bookmarked', label: `Bookmarked (${bookmarks.length})` },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setFilter(tab.id);
                    setScrollTop(0);
                    if (scrollRef.current) scrollRef.current.scrollTop = 0;
                  }}
                  className={`px-2.5 py-1 rounded font-medium whitespace-nowrap tabular-nums ${
                    filter === tab.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {doc.kind === 'notebook' && (
              <button
                type="button"
                onClick={() => onAddPages(10)}
                className="px-2.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                +10 pages
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Virtualized Grid Viewport */}
        <div
          ref={scrollRef}
          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
          className="flex-1 overflow-y-auto studio-scroll p-5 bg-slate-50 dark:bg-slate-950/60"
          style={{ height: `${VIEW_H}px` }}
        >
          {pageNumbers.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center gap-3 text-sm text-slate-500">
              <span>No pages match this filter yet.</span>
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="px-3 py-1.5 rounded-md bg-slate-200 dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                Show all pages
              </button>
            </div>
          ) : (
            <div className="relative w-full" style={{ height: `${totalRows * ROW_H}px` }}>
              {visibleItems.map(({ pageNumber, row, col }) => {
                const isActive = pageNumber === currentPage;
                const pageData = pagesByNum.get(pageNumber);
                const bm = bmMap.get(pageNumber);
                const pdfThumb = thumbUrls[pageNumber];
                const pagePalette =
                  pageData?.colorOverride && PAPER_COLORS[pageData.colorOverride]
                    ? PAPER_COLORS[pageData.colorOverride]
                    : palette;
                const isDarkPaper = pageData?.colorOverride === 'midnight' || (!pageData?.colorOverride && doc.paperColor === 'midnight');
                const sortedTexts = pageData?.texts
                  ? [...pageData.texts]
                      .filter((t) => t.text.trim().length > 0)
                      .sort((a, b) => a.y - b.y || a.x - b.x)
                  : [];
                const hasRealContent =
                  Boolean(pdfThumb) ||
                  sortedTexts.length > 0 ||
                  Boolean(pageData && pageData.strokes.length > 0) ||
                  Boolean(pageData && pageData.tapes.length > 0);
                const isAnnotated = annotatedPages.has(pageNumber);

                return (
                  <button
                    key={pageNumber}
                    type="button"
                    onClick={() => {
                      onJumpToPage(pageNumber);
                      onClose();
                    }}
                    style={{
                      position: 'absolute',
                      top: `${row * ROW_H}px`,
                      left: `${(col / COLS) * 100}%`,
                      width: `${100 / COLS}%`,
                      height: `${ROW_H}px`,
                    }}
                    className="p-2 flex flex-col items-center gap-1.5 group focus:outline-none"
                  >
                    <div
                      style={{ backgroundColor: pdfThumb ? '#FFFFFF' : pagePalette.bg }}
                      className={`relative w-full flex-1 rounded-sm border transition-all overflow-hidden text-left ${
                        isActive
                          ? 'border-blue-600 ring-2 ring-blue-500/35 shadow-md'
                          : 'border-slate-300 dark:border-slate-700 group-hover:border-blue-400 shadow-xs'
                      }`}
                    >
                      {/* Real PDF miniature image */}
                      {pdfThumb && (
                        <img
                          src={pdfThumb}
                          alt={`Page ${pageNumber}`}
                          draggable={false}
                          className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
                        />
                      )}

                      {/* Subtle template lines only for blank paper pages */}
                      {!hasRealContent && (
                        <div className="absolute inset-2.5 opacity-25 flex flex-col gap-2 pointer-events-none">
                          <div className="h-px bg-slate-400 w-3/4" />
                          <div className="h-px bg-slate-300 w-full" />
                          <div className="h-px bg-slate-300 w-5/6" />
                          <div className="h-px bg-slate-300 w-full" />
                        </div>
                      )}

                      {/* Real miniature vector ink, arrows, curved arrows & shapes */}
                      {pageData && pageData.strokes.length > 0 && (
                        <MiniStrokeLayer
                          strokes={pageData.strokes}
                          width={doc.pageWidth}
                          height={doc.pageHeight}
                        />
                      )}

                      {/* Real miniature page text preview so users know what's on each page */}
                      {sortedTexts.length > 0 && (
                        <div
                          className={`relative z-10 p-1.5 space-y-0.5 overflow-hidden pointer-events-none ${
                            isDarkPaper ? 'text-slate-200' : 'text-slate-800'
                          }`}
                        >
                          {sortedTexts.slice(0, 7).map((t) => (
                            <div
                              key={t.id}
                              style={{ color: pdfThumb ? '#0F172A' : t.color }}
                              className="text-[7px] leading-[1.2] font-medium line-clamp-2 break-words"
                            >
                              {t.text}
                            </div>
                          ))}
                        </div>
                      )}

                      {bm && (
                        <BookmarkIcon
                          className="w-3.5 h-3.5 absolute top-1 right-1 z-20"
                          style={{ color: bm.color, fill: bm.color }}
                        />
                      )}

                      {isAnnotated && (
                        <span
                          className="absolute bottom-1 left-1 z-20 w-1.5 h-1.5 rounded-full bg-blue-600"
                          title="Has notes"
                        />
                      )}
                    </div>
                    <span
                      className={`font-mono text-[11px] tabular-nums truncate max-w-full ${
                        isActive
                          ? 'font-semibold text-blue-600 dark:text-blue-400'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {pageNumber.toLocaleString()}
                      {bm?.label ? ` · ${bm.label}` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
