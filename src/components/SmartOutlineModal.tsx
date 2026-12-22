import React, { useEffect, useMemo, useState } from 'react';
import { Bookmark as BookmarkIcon, ListTree, Search, Sparkles, StickyNote, Type, X } from 'lucide-react';
import type { Bookmark, FolioDocument, PageData } from '../types/folio';
import { getAllPagesForDoc } from '../db/storage';

interface OutlineItem {
  id: string;
  pageNumber: number;
  kind: 'bookmark' | 'sticky' | 'text' | 'stamp';
  title: string;
  subtitle?: string;
}

interface SmartOutlineModalProps {
  open: boolean;
  onClose: () => void;
  doc: FolioDocument;
  bookmarks: Bookmark[];
  onJumpToPage: (pageNum: number) => void;
}

export const SmartOutlineModal: React.FC<SmartOutlineModalProps> = ({
  open,
  onClose,
  doc,
  bookmarks,
  onJumpToPage,
}) => {
  const [pages, setPages] = useState<PageData[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'bookmark' | 'sticky' | 'text' | 'stamp'>('all');

  useEffect(() => {
    if (!open) return;
    let alive = true;
    getAllPagesForDoc(doc.id).then((list) => {
      if (alive) setPages(list);
    });
    return () => {
      alive = false;
    };
  }, [open, doc.id]);

  const items = useMemo<OutlineItem[]>(() => {
    const out: OutlineItem[] = [];
    for (const bm of bookmarks) {
      out.push({
        id: `bm_${bm.id}`,
        pageNumber: bm.pageNumber,
        kind: 'bookmark',
        title: bm.label || `Bookmark (Page ${bm.pageNumber})`,
        subtitle: bm.note,
      });
    }
    for (const p of pages) {
      for (const s of p.stickyNotes || []) {
        const clean = (s.text || '').trim().split('\n')[0];
        if (clean) {
          out.push({
            id: `sn_${p.pageNumber}_${s.id}`,
            pageNumber: p.pageNumber,
            kind: 'sticky',
            title: clean.slice(0, 90),
            subtitle: s.color,
          });
        }
      }
      for (const t of p.texts || []) {
        const clean = (t.text || '').trim().split('\n')[0];
        if (clean) {
          out.push({
            id: `tx_${p.pageNumber}_${t.id}`,
            pageNumber: p.pageNumber,
            kind: 'text',
            title: clean.slice(0, 90),
          });
        }
      }
      for (const st of p.stamps || []) {
        out.push({
          id: `st_${p.pageNumber}_${st.id}`,
          pageNumber: p.pageNumber,
          kind: 'stamp',
          title: `${st.emoji} ${st.label}`,
        });
      }
    }
    return out.sort((a, b) => a.pageNumber - b.pageNumber);
  }, [bookmarks, pages]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (filter !== 'all' && it.kind !== filter) return false;
      if (!q) return true;
      return it.title.toLowerCase().includes(q) || (it.subtitle || '').toLowerCase().includes(q) || String(it.pageNumber).includes(q);
    });
  }, [items, filter, query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] bg-slate-950/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[82vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden text-xs"
      >
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
            <ListTree className="w-4 h-4 text-blue-600" />
            <span>Smart Outline — {doc.title}</span>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 border-b border-slate-100 dark:border-slate-800 space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search bookmarks, sticky notes, text, or page #..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>
          <div className="flex items-center gap-1 flex-wrap">
            {(['all', 'bookmark', 'sticky', 'text', 'stamp'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize border ${
                  filter === k
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {k === 'all' ? `All (${items.length})` : k}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
          {filtered.length === 0 ? (
            <div className="text-center py-10 text-slate-500 dark:text-slate-400">
              No bookmarks, sticky notes, or typed text found yet. Add some on any page to auto-build your outline!
            </div>
          ) : (
            filtered.map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={() => {
                  onJumpToPage(it.pageNumber);
                  onClose();
                }}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-blue-50/70 dark:hover:bg-blue-950/30 flex items-center gap-2.5 text-left transition-colors"
              >
                <span className="shrink-0 w-7 h-7 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-slate-800">
                  {it.kind === 'bookmark' && <BookmarkIcon className="w-3.5 h-3.5 text-blue-600" />}
                  {it.kind === 'sticky' && <StickyNote className="w-3.5 h-3.5 text-amber-500" />}
                  {it.kind === 'text' && <Type className="w-3.5 h-3.5 text-emerald-600" />}
                  {it.kind === 'stamp' && <Sparkles className="w-3.5 h-3.5 text-violet-500" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">{it.title}</div>
                  {it.subtitle && <div className="text-[10px] text-slate-500 truncate">{it.subtitle}</div>}
                </div>
                <span className="shrink-0 font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  p.{it.pageNumber}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
