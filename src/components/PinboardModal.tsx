import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Download,
  Link2,
  Network,
  Plus,
  Sparkles,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import type { Bookmark, FolioDocument } from '../types/folio';
import { getAllPagesForDoc } from '../db/storage';

type CardColor = 'amber' | 'sky' | 'emerald' | 'rose' | 'violet';

interface PinCard {
  id: string;
  x: number;
  y: number;
  title: string;
  body: string;
  color: CardColor;
  pageNumber?: number;
}

interface PinEdge {
  id: string;
  from: string;
  to: string;
}

interface PinboardState {
  cards: PinCard[];
  edges: PinEdge[];
}

interface PinboardModalProps {
  open: boolean;
  onClose: () => void;
  doc: FolioDocument;
  bookmarks: Bookmark[];
  currentPage: number;
  onJumpToPage: (pageNumber: number) => void;
}

const CARD_STYLES: Record<CardColor, { bg: string; border: string; bar: string; dot: string }> = {
  amber: {
    bg: 'bg-amber-50 dark:bg-amber-950/50',
    border: 'border-amber-300 dark:border-amber-700',
    bar: 'bg-amber-200/70 dark:bg-amber-900/60',
    dot: 'bg-amber-500',
  },
  sky: {
    bg: 'bg-sky-50 dark:bg-sky-950/50',
    border: 'border-sky-300 dark:border-sky-700',
    bar: 'bg-sky-200/70 dark:bg-sky-900/60',
    dot: 'bg-sky-500',
  },
  emerald: {
    bg: 'bg-emerald-50 dark:bg-emerald-950/50',
    border: 'border-emerald-300 dark:border-emerald-700',
    bar: 'bg-emerald-200/70 dark:bg-emerald-900/60',
    dot: 'bg-emerald-500',
  },
  rose: {
    bg: 'bg-rose-50 dark:bg-rose-950/50',
    border: 'border-rose-300 dark:border-rose-700',
    bar: 'bg-rose-200/70 dark:bg-rose-900/60',
    dot: 'bg-rose-500',
  },
  violet: {
    bg: 'bg-violet-50 dark:bg-violet-950/50',
    border: 'border-violet-300 dark:border-violet-700',
    bar: 'bg-violet-200/70 dark:bg-violet-900/60',
    dot: 'bg-violet-500',
  },
};

const COLOR_ORDER: CardColor[] = ['amber', 'sky', 'emerald', 'rose', 'violet'];
const CARD_W = 224;
const CARD_H = 148;

function storageKey(docId: string) {
  return `bookit_pinboard_${docId}`;
}

export const PinboardModal: React.FC<PinboardModalProps> = ({
  open,
  onClose,
  doc,
  bookmarks,
  currentPage,
  onJumpToPage,
}) => {
  const [board, setBoard] = useState<PinboardState>({ cards: [], edges: [] });
  const [linkingFrom, setLinkingFrom] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setLinkingFrom(null);
    setStatus(null);
    try {
      const raw = localStorage.getItem(storageKey(doc.id));
      if (raw) {
        const parsed = JSON.parse(raw) as PinboardState;
        if (Array.isArray(parsed?.cards) && Array.isArray(parsed?.edges)) {
          setBoard(parsed);
          return;
        }
      }
    } catch {
      // ignore
    }
    setBoard({
      cards: [
        {
          id: `pin_intro_${doc.id}`,
          x: 60,
          y: 60,
          title: doc.title,
          body: 'Add cards, drag them to organize ideas, link concepts together, or pull excerpts from your notes.',
          color: 'sky',
          pageNumber: currentPage,
        },
      ],
      edges: [],
    });
  }, [open, doc.id, doc.title, currentPage]);

  useEffect(() => {
    if (!open) return;
    try {
      localStorage.setItem(storageKey(doc.id), JSON.stringify(board));
    } catch {
      // ignore quota
    }
  }, [board, doc.id, open]);

  const cardMap = useMemo(() => {
    const m = new Map<string, PinCard>();
    for (const c of board.cards) m.set(c.id, c);
    return m;
  }, [board.cards]);

  useEffect(() => {
    if (!open) return;
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const nx = Math.max(12, Math.round(d.origX + (e.clientX - d.startX)));
      const ny = Math.max(12, Math.round(d.origY + (e.clientY - d.startY)));
      setBoard((prev) => ({
        ...prev,
        cards: prev.cards.map((c) => (c.id === d.id ? { ...c, x: nx, y: ny } : c)),
      }));
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [open]);

  if (!open) return null;

  const flash = (msg: string) => {
    setStatus(msg);
    window.setTimeout(() => setStatus((cur) => (cur === msg ? null : cur)), 2400);
  };

  const addCard = (color: CardColor = 'amber') => {
    const idx = board.cards.length;
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const card: PinCard = {
      id: `pin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      x: 48 + col * 248,
      y: 48 + row * 176,
      title: `Idea ${idx + 1}`,
      body: '',
      color,
      pageNumber: currentPage,
    };
    setBoard((prev) => ({ ...prev, cards: [...prev.cards, card] }));
  };

  const pullFromNotes = async () => {
    const pages = await getAllPagesForDoc(doc.id);
    const existingKeys = new Set(board.cards.map((c) => `${c.pageNumber ?? ''}:${c.title}:${c.body}`));
    const incoming: PinCard[] = [];
    let offset = board.cards.length;

    const pushCandidate = (title: string, body: string, pageNumber: number, color: CardColor) => {
      const cleanBody = body.trim();
      const key = `${pageNumber}:${title}:${cleanBody}`;
      if (existingKeys.has(key)) return;
      existingKeys.add(key);
      const col = offset % 4;
      const row = Math.floor(offset / 4);
      incoming.push({
        id: `pin_imp_${Date.now()}_${offset}`,
        x: 48 + col * 248,
        y: 48 + row * 176,
        title,
        body: cleanBody,
        color,
        pageNumber,
      });
      offset++;
    };

    for (const bm of bookmarks) {
      pushCandidate(bm.label || `Bookmark p.${bm.pageNumber}`, bm.note || `Linked to page ${bm.pageNumber}`, bm.pageNumber, 'amber');
    }
    for (const p of pages) {
      for (const sn of p.stickyNotes || []) {
        if (sn.text.trim()) {
          pushCandidate(`Sticky · p.${p.pageNumber}`, sn.text, p.pageNumber, sn.color === 'mint' ? 'emerald' : sn.color === 'sky' ? 'sky' : sn.color === 'rose' ? 'rose' : 'amber');
        }
      }
      for (const t of p.texts || []) {
        if (t.text.trim().length > 6 && incoming.length < 18) {
          pushCandidate(`Note · p.${p.pageNumber}`, t.text.slice(0, 180), p.pageNumber, 'violet');
        }
      }
    }

    if (incoming.length === 0) {
      flash('No new bookmarks, sticky notes, or text excerpts found.');
      return;
    }
    setBoard((prev) => ({ ...prev, cards: [...prev.cards, ...incoming] }));
    flash(`Imported ${incoming.length} card${incoming.length === 1 ? '' : 's'} from your notes.`);
  };

  const toggleLink = (targetId: string) => {
    if (!linkingFrom) {
      setLinkingFrom(targetId);
      flash('Click another card’s link button to connect');
      return;
    }
    if (linkingFrom === targetId) {
      setLinkingFrom(null);
      return;
    }
    setBoard((prev) => {
      const exists = prev.edges.some(
        (e) =>
          (e.from === linkingFrom && e.to === targetId) ||
          (e.from === targetId && e.to === linkingFrom)
      );
      if (exists) {
        return {
          ...prev,
          edges: prev.edges.filter(
            (e) =>
              !(
                (e.from === linkingFrom && e.to === targetId) ||
                (e.from === targetId && e.to === linkingFrom)
              )
          ),
        };
      }
      return {
        ...prev,
        edges: [...prev.edges, { id: `edge_${Date.now()}`, from: linkingFrom, to: targetId }],
      };
    });
    setLinkingFrom(null);
  };

  const cycleColor = (id: string) => {
    setBoard((prev) => ({
      ...prev,
      cards: prev.cards.map((c) => {
        if (c.id !== id) return c;
        const nextIdx = (COLOR_ORDER.indexOf(c.color) + 1) % COLOR_ORDER.length;
        return { ...c, color: COLOR_ORDER[nextIdx] };
      }),
    }));
  };

  const removeCard = (id: string) => {
    setBoard((prev) => ({
      cards: prev.cards.filter((c) => c.id !== id),
      edges: prev.edges.filter((e) => e.from !== id && e.to !== id),
    }));
    if (linkingFrom === id) setLinkingFrom(null);
  };

  const exportMarkdown = () => {
    const lines = [`# ${doc.title} — Concept Pinboard`, ''];
    for (const c of board.cards) {
      const pg = c.pageNumber ? ` (p.${c.pageNumber})` : '';
      lines.push(`## ${c.title || 'Untitled'}${pg}`);
      if (c.body.trim()) lines.push(c.body.trim());
      const related = board.edges
        .filter((e) => e.from === c.id || e.to === c.id)
        .map((e) => cardMap.get(e.from === c.id ? e.to : e.from)?.title)
        .filter(Boolean);
      if (related.length > 0) lines.push(`- Connected to: ${related.join(', ')}`);
      lines.push('');
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.title.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'bookit'}_pinboard.md`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    flash('Exported pinboard as Markdown.');
  };

  const boardWidth = Math.max(1180, ...board.cards.map((c) => c.x + CARD_W + 120));
  const boardHeight = Math.max(680, ...board.cards.map((c) => c.y + CARD_H + 120));

  return (
    <div
      className="fixed inset-0 z-[95] bg-slate-950/60 flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full h-full max-w-6xl max-h-[88vh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Network className="w-4 h-4 text-violet-600 shrink-0" />
            <div className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
              Concept Pinboard — {doc.title}
            </div>
            <span className="font-mono text-[11px] text-slate-500">
              {board.cards.length} cards · {board.edges.length} links
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => addCard('amber')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold flex items-center gap-1 hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" />
              New Card
            </button>
            <button
              type="button"
              onClick={pullFromNotes}
              className="px-2.5 py-1.5 rounded-lg border border-violet-300 dark:border-violet-700 bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 font-semibold flex items-center gap-1 hover:bg-violet-100 dark:hover:bg-violet-900/50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Pull from Notes
            </button>
            <button
              type="button"
              onClick={exportMarkdown}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              Export .md
            </button>
            {board.edges.length > 0 && (
              <button
                type="button"
                onClick={() => setBoard((p) => ({ ...p, edges: [] }))}
                className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 flex items-center gap-1"
                title="Clear all links"
              >
                <Unlink className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              aria-label="Close pinboard"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {status && (
          <div className="px-4 py-1.5 bg-violet-50 dark:bg-violet-950/40 border-b border-violet-200 dark:border-violet-800 text-[11px] font-medium text-violet-800 dark:text-violet-200 shrink-0">
            {status}
          </div>
        )}

        <div className="flex-1 overflow-auto bg-[#F8FAFC] dark:bg-[#0B1120] relative studio-scroll">
          <div
            className="relative"
            style={{
              width: boardWidth,
              height: boardHeight,
              backgroundImage:
                'radial-gradient(circle, rgba(148,163,184,0.32) 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          >
            {/* SVG connector lines */}
            <svg
              className="absolute inset-0 pointer-events-none"
              width={boardWidth}
              height={boardHeight}
            >
              {board.edges.map((edge) => {
                const a = cardMap.get(edge.from);
                const b = cardMap.get(edge.to);
                if (!a || !b) return null;
                const x1 = a.x + CARD_W / 2;
                const y1 = a.y + CARD_H / 2;
                const x2 = b.x + CARD_W / 2;
                const y2 = b.y + CARD_H / 2;
                const mx = (x1 + x2) / 2;
                return (
                  <path
                    key={edge.id}
                    d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                    fill="none"
                    stroke="#6366F1"
                    strokeWidth={2}
                    strokeOpacity={0.65}
                  />
                );
              })}
            </svg>

            {board.cards.map((card) => {
              const st = CARD_STYLES[card.color];
              const isSource = linkingFrom === card.id;
              return (
                <div
                  key={card.id}
                  style={{ left: card.x, top: card.y, width: CARD_W, minHeight: CARD_H }}
                  className={`absolute rounded-xl border shadow-sm flex flex-col overflow-hidden transition-shadow ${st.bg} ${st.border} ${
                    isSource ? 'ring-2 ring-violet-600 shadow-lg' : 'hover:shadow-md'
                  }`}
                >
                  <div
                    onPointerDown={(e) => {
                      if ((e.target as HTMLElement).closest('button')) return;
                      dragRef.current = {
                        id: card.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        origX: card.x,
                        origY: card.y,
                      };
                    }}
                    className={`px-2 py-1.5 flex items-center justify-between gap-1 cursor-grab active:cursor-grabbing ${st.bar}`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => cycleColor(card.id)}
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${st.dot}`}
                        title="Change card color"
                      />
                      <input
                        value={card.title}
                        onChange={(e) =>
                          setBoard((prev) => ({
                            ...prev,
                            cards: prev.cards.map((c) =>
                              c.id === card.id ? { ...c, title: e.target.value } : c
                            ),
                          }))
                        }
                        onPointerDown={(e) => e.stopPropagation()}
                        placeholder="Title"
                        className="bg-transparent text-[11px] font-bold text-slate-900 dark:text-slate-100 outline-none w-full min-w-0"
                      />
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleLink(card.id)}
                        className={`p-1 rounded hover:bg-white/60 dark:hover:bg-slate-900/50 ${
                          isSource ? 'text-violet-700 bg-white/80' : 'text-slate-600 dark:text-slate-300'
                        }`}
                        title={linkingFrom ? 'Connect / disconnect link' : 'Link to another card'}
                      >
                        <Link2 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeCard(card.id)}
                        className="p-1 rounded hover:bg-rose-100 dark:hover:bg-rose-900/50 text-slate-500 hover:text-rose-600"
                        title="Delete card"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <textarea
                    value={card.body}
                    onChange={(e) =>
                      setBoard((prev) => ({
                        ...prev,
                        cards: prev.cards.map((c) =>
                          c.id === card.id ? { ...c, body: e.target.value } : c
                        ),
                      }))
                    }
                    placeholder="Write excerpt or key idea..."
                    className="flex-1 p-2.5 bg-transparent text-[11px] text-slate-800 dark:text-slate-200 outline-none resize-none leading-relaxed min-h-[78px]"
                  />
                  <div className="px-2.5 py-1.5 border-t border-black/5 dark:border-white/5 flex items-center justify-between text-[10px]">
                    <div className="flex items-center gap-1 text-slate-500">
                      <span>p.</span>
                      <input
                        type="number"
                        min={1}
                        max={doc.pageCount}
                        value={card.pageNumber ?? ''}
                        onChange={(e) => {
                          const v = e.target.value ? Math.max(1, Math.min(doc.pageCount, Number(e.target.value))) : undefined;
                          setBoard((prev) => ({
                            ...prev,
                            cards: prev.cards.map((c) =>
                              c.id === card.id ? { ...c, pageNumber: v } : c
                            ),
                          }));
                        }}
                        className="w-10 bg-white/70 dark:bg-slate-900/60 border border-black/10 dark:border-white/10 rounded px-1 font-mono text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    {card.pageNumber && (
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToPage(card.pageNumber!);
                          onClose();
                        }}
                        className="flex items-center gap-0.5 font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Jump
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
