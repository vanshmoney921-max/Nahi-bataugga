import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark as BookmarkIcon,
  CalendarClock,
  EyeOff,
  FileText,
  Hash,
  Layers,
  Network,
  Search,
  Sigma,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import type { Bookmark, Flashcard, FolioDocument, PageData, ToolType } from '../types/folio';
import { getAllPagesForDoc } from '../db/storage';
import { searchPdfText } from '../utils/pdfEngine';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  doc: FolioDocument;
  bookmarks: Bookmark[];
  flashcards?: Flashcard[];
  allDocs: FolioDocument[];
  onJumpToPage: (pageNumber: number) => void;
  onSelectTool: (tool: ToolType) => void;
  onToggleStylusOnly: () => void;
  onOpenDoc: (docId: string) => void;
  onOpenPinboard?: () => void;
  onOpenExams?: () => void;
  onToggleFormulaPad?: () => void;
  onMaskAllTapes?: () => void;
}

interface TextMatch {
  key: string;
  pageNumber: number;
  source: 'Text' | 'Sticky' | 'Stamp' | 'PDF';
  snippet: string;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  doc,
  bookmarks,
  flashcards = [],
  allDocs,
  onJumpToPage,
  onSelectTool,
  onToggleStylusOnly,
  onOpenDoc,
  onOpenPinboard,
  onOpenExams,
  onToggleFormulaPad,
  onMaskAllTapes,
}) => {
  const [query, setQuery] = useState('');
  const [allPages, setAllPages] = useState<PageData[]>([]);
  const [pdfMatches, setPdfMatches] = useState<TextMatch[]>([]);
  const [searchingPdf, setSearchingPdf] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setPdfMatches([]);
    getAllPagesForDoc(doc.id).then(setAllPages).catch(() => setAllPages([]));
  }, [open, doc.id]);

  // Debounced PDF text search when query has 2+ chars
  useEffect(() => {
    if (!open || !doc.pdfBlobId || query.trim().length < 2) {
      setPdfMatches([]);
      setSearchingPdf(false);
      return;
    }
    let cancelled = false;
    setSearchingPdf(true);
    const t = window.setTimeout(() => {
      searchPdfText(doc.pdfBlobId!, query, 10, 160)
        .then((res) => {
          if (cancelled) return;
          setPdfMatches(
            res.map((r, i) => ({
              key: `pdf_${r.pageNumber}_${i}`,
              pageNumber: r.pageNumber,
              source: 'PDF',
              snippet: r.snippet,
            }))
          );
        })
        .catch(() => {
          if (!cancelled) setPdfMatches([]);
        })
        .finally(() => {
          if (!cancelled) setSearchingPdf(false);
        });
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [open, doc.pdfBlobId, query]);

  const parsedPage = useMemo(() => {
    const clean = query.replace(/[^0-9]/g, '');
    if (!clean || !/^[p.\s]*\d+$/i.test(query.trim())) return null;
    const n = parseInt(clean, 10);
    if (n >= 1 && n <= doc.pageCount) return n;
    return null;
  }, [query, doc.pageCount]);

  const q = query.trim().toLowerCase();

  const noteMatches = useMemo<TextMatch[]>(() => {
    if (q.length < 2) return [];
    const out: TextMatch[] = [];
    for (const p of allPages) {
      for (const t of p.texts || []) {
        const idx = t.text.toLowerCase().indexOf(q);
        if (idx !== -1) {
          const s = Math.max(0, idx - 26);
          const e = Math.min(t.text.length, idx + q.length + 44);
          out.push({
            key: `txt_${t.id}`,
            pageNumber: p.pageNumber,
            source: 'Text',
            snippet: `${s > 0 ? '…' : ''}${t.text.slice(s, e)}${e < t.text.length ? '…' : ''}`,
          });
        }
      }
      for (const sn of p.stickyNotes || []) {
        const idx = sn.text.toLowerCase().indexOf(q);
        if (idx !== -1) {
          const s = Math.max(0, idx - 26);
          const e = Math.min(sn.text.length, idx + q.length + 44);
          out.push({
            key: `sn_${sn.id}`,
            pageNumber: p.pageNumber,
            source: 'Sticky',
            snippet: `${s > 0 ? '…' : ''}${sn.text.slice(s, e)}${e < sn.text.length ? '…' : ''}`,
          });
        }
      }
      for (const st of p.stamps || []) {
        if (st.label.toLowerCase().includes(q)) {
          out.push({
            key: `st_${st.id}`,
            pageNumber: p.pageNumber,
            source: 'Stamp',
            snippet: `${st.emoji} ${st.label}`,
          });
        }
      }
      if (out.length >= 14) break;
    }
    return out;
  }, [allPages, q]);

  const matchedFlashcards = useMemo(() => {
    if (q.length < 2) return [];
    return flashcards
      .filter(
        (fc) =>
          fc.front.toLowerCase().includes(q) || fc.back.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [flashcards, q]);

  if (!open) return null;

  const allTools: Array<{ label: string; tool: ToolType; shortcut: string }> = [
    { label: 'Laser Pointer', tool: 'laser', shortcut: 'L' },
    { label: 'Fountain Pen', tool: 'fountain', shortcut: 'P' },
    { label: 'Highlighter', tool: 'highlighter', shortcut: 'H' },
    { label: 'Eraser', tool: 'eraser', shortcut: 'E' },
    { label: 'Study Tape Occlusion', tool: 'tape', shortcut: 'A' },
    { label: 'Text Box', tool: 'text', shortcut: 'T' },
    { label: 'Lasso Selection', tool: 'lasso', shortcut: 'S' },
  ];
  const quickTools = allTools.filter((t) => !q || t.label.toLowerCase().includes(q));

  const matchedBms = bookmarks.filter(
    (b) =>
      !q ||
      b.label.toLowerCase().includes(q) ||
      (b.note || '').toLowerCase().includes(q) ||
      String(b.pageNumber).includes(q)
  );

  const matchedDocs = allDocs.filter((d) => d.id !== doc.id && (!q || d.title.toLowerCase().includes(q)));

  const quickActions: Array<{ label: string; icon: React.ReactNode; run: () => void; keywords: string }> = [
    ...(onOpenPinboard
      ? [{ label: 'Open Concept Pinboard', icon: <Network className="w-4 h-4 text-violet-500" />, run: onOpenPinboard, keywords: 'pinboard mind map excerpt board concept' }]
      : []),
    ...(onOpenExams
      ? [{ label: 'Open Exam Countdown & Planner', icon: <CalendarClock className="w-4 h-4 text-blue-500" />, run: onOpenExams, keywords: 'exam countdown planner test deadline quiz' }]
      : []),
    ...(onToggleFormulaPad
      ? [{ label: 'Toggle Equation & Symbol Pad', icon: <Sigma className="w-4 h-4 text-indigo-500" />, run: onToggleFormulaPad, keywords: 'math equation formula symbol greek calculus' }]
      : []),
    ...(onMaskAllTapes
      ? [{ label: 'Mask All Tapes (Quiz Mode)', icon: <EyeOff className="w-4 h-4 text-amber-500" />, run: onMaskAllTapes, keywords: 'tape mask hide quiz recall occlusion' }]
      : []),
    { label: 'Toggle Stylus-Only Palm Rejection', icon: <Sparkles className="w-4 h-4 text-slate-400" />, run: onToggleStylusOnly, keywords: 'stylus palm touch bluetooth' },
  ].filter((a) => !q || a.label.toLowerCase().includes(q) || a.keywords.includes(q));

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-start justify-center pt-[10vh] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && parsedPage) {
                onJumpToPage(parsedPage);
                onClose();
              }
            }}
            placeholder={`Search notes, PDF text, flashcards, or jump to page (1–${doc.pageCount.toLocaleString()})...`}
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 outline-none"
          />
          <kbd className="font-mono text-[10px] text-slate-400 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded">
            Esc
          </kbd>
        </div>

        <div className="max-h-96 overflow-y-auto studio-scroll p-2 space-y-2">
          {parsedPage !== null && (
            <button
              type="button"
              onClick={() => {
                onJumpToPage(parsedPage);
                onClose();
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-sm font-medium hover:bg-blue-100"
            >
              <span className="flex items-center gap-2">
                <Hash className="w-4 h-4" />
                Jump to page {parsedPage.toLocaleString()}
              </span>
              <span className="text-xs opacity-75">Enter</span>
            </button>
          )}

          {/* Full-text matches in notes */}
          {noteMatches.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[11px] font-medium text-slate-400">
                Matches in Notes ({noteMatches.length})
              </div>
              {noteMatches.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => {
                    onJumpToPage(m.pageNumber);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-xs text-slate-800 dark:text-slate-200"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <StickyNote className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span className="truncate">{m.snippet}</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-500">
                      {m.source}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      p.{m.pageNumber}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Full-text matches in PDF */}
          {(searchingPdf || pdfMatches.length > 0) && (
            <div>
              <div className="px-3 py-1 text-[11px] font-medium text-slate-400">
                {searchingPdf ? 'Searching PDF text...' : `Matches in PDF (${pdfMatches.length})`}
              </div>
              {pdfMatches.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => {
                    onJumpToPage(m.pageNumber);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-xs text-slate-800 dark:text-slate-200"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <FileText className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    <span className="truncate">{m.snippet}</span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                    p.{m.pageNumber}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Flashcard matches */}
          {matchedFlashcards.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[11px] font-medium text-slate-400">Flashcards</div>
              {matchedFlashcards.map((fc) => (
                <button
                  key={fc.id}
                  type="button"
                  onClick={() => {
                    onJumpToPage(fc.pageNumber);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-xs text-slate-800 dark:text-slate-200"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Layers className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="truncate">
                      <strong>{fc.front}</strong> — {fc.back}
                    </span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                    p.{fc.pageNumber}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Quick Actions */}
          {quickActions.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[11px] font-medium text-slate-400">Study Tools</div>
              {quickActions.map((act) => (
                <button
                  key={act.label}
                  type="button"
                  onClick={() => {
                    act.run();
                    onClose();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-sm text-slate-800 dark:text-slate-200"
                >
                  {act.icon}
                  <span>{act.label}</span>
                </button>
              ))}
            </div>
          )}

          {quickTools.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[11px] font-medium text-slate-400">Tools</div>
              {quickTools.map((t) => (
                <button
                  key={t.tool}
                  type="button"
                  onClick={() => {
                    onSelectTool(t.tool);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-sm text-slate-800 dark:text-slate-200"
                >
                  <span>{t.label}</span>
                  <kbd className="font-mono text-[10px] text-slate-400">{t.shortcut}</kbd>
                </button>
              ))}
            </div>
          )}

          {matchedBms.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[11px] font-medium text-slate-400">Bookmarks</div>
              {matchedBms.slice(0, 6).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    onJumpToPage(b.pageNumber);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-sm text-slate-800 dark:text-slate-200"
                >
                  <span className="flex items-center gap-2 truncate">
                    <BookmarkIcon className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span className="truncate">{b.label}</span>
                  </span>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    p.{b.pageNumber.toLocaleString()}
                  </span>
                </button>
              ))}
            </div>
          )}

          {matchedDocs.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[11px] font-medium text-slate-400">Switch notebook</div>
              {matchedDocs.slice(0, 5).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    onOpenDoc(d.id);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-sm text-slate-800 dark:text-slate-200"
                >
                  <span className="flex items-center gap-2 truncate">
                    <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{d.title}</span>
                  </span>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {d.pageCount.toLocaleString()}p
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
