import React, { useState } from 'react';
import { Pin, Plus, StickyNote, Trash2, X } from 'lucide-react';
import {
  loadHomeStickies,
  saveHomeStickies,
  type HomeStickyNote,
} from '../utils/smartNoteFeatures';

const STICKY_THEMES: Record<
  HomeStickyNote['color'],
  { label: string; bg: string; border: string; dot: string }
> = {
  lavender: {
    label: 'Lavender',
    bg: 'bg-[#F3EEFE] dark:bg-[#2A2044]',
    border: 'border-[#DDD0F9] dark:border-[#493772]',
    dot: '#8B5CF6',
  },
  lilac: {
    label: 'Lilac',
    bg: 'bg-[#FAF0FA] dark:bg-[#311F38]',
    border: 'border-[#ECCFED] dark:border-[#5D396A]',
    dot: '#C026D3',
  },
  sky: {
    label: 'Mist',
    bg: 'bg-[#EEF5FD] dark:bg-[#19283D]',
    border: 'border-[#CFE0F8] dark:border-[#2C476B]',
    dot: '#3B82F6',
  },
  mint: {
    label: 'Mint',
    bg: 'bg-[#EDF9F4] dark:bg-[#172F27]',
    border: 'border-[#C6EBDC] dark:border-[#265646]',
    dot: '#10B981',
  },
  peach: {
    label: 'Peach',
    bg: 'bg-[#FFF3EC] dark:bg-[#38231A]',
    border: 'border-[#FCDAC6] dark:border-[#633C29]',
    dot: '#F97316',
  },
  butter: {
    label: 'Butter',
    bg: 'bg-[#FEF9E7] dark:bg-[#332C15]',
    border: 'border-[#F6E6A9] dark:border-[#5D4F22]',
    dot: '#EAB308',
  },
};

export const HomeStickyBoard: React.FC = () => {
  const [stickies, setStickies] = useState<HomeStickyNote[]>(() => loadHomeStickies());
  const [adding, setAdding] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [draftColor, setDraftColor] = useState<HomeStickyNote['color']>('lavender');

  const commit = (next: HomeStickyNote[]) => {
    setStickies(next);
    saveHomeStickies(next);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftBody.trim() && !draftTitle.trim()) return;
    const item: HomeStickyNote = {
      id: `hs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: draftTitle.trim() || 'Quick Note',
      body: draftBody.trim(),
      color: draftColor,
      pinned: true,
      updatedAt: Date.now(),
    };
    commit([item, ...stickies]);
    setDraftTitle('');
    setDraftBody('');
    setAdding(false);
  };

  const sorted = [...stickies].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <StickyNote className="w-4 h-4 text-violet-600 dark:text-violet-400" />
          <h2 className="text-sm font-semibold text-[#1E1633] dark:text-[#F3EFFC]">
            Pinned Sticky Notes
          </h2>
          {stickies.length > 0 && (
            <span className="text-xs font-mono tabular-nums text-violet-600/80 dark:text-violet-300/80">
              {stickies.length}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-[#1E1730] border border-violet-200/80 dark:border-violet-800/70 text-violet-700 dark:text-violet-200 hover:bg-violet-50 dark:hover:bg-violet-950/60 transition-colors flex items-center gap-1.5"
        >
          {adding ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {adding ? 'Close' : 'Pin Note'}
        </button>
      </div>

      {adding && (
        <form
          onSubmit={handleAdd}
          className="p-4 rounded-2xl bg-white dark:bg-[#1A1429] border border-violet-200 dark:border-violet-800/80 shadow-sm space-y-2.5 animate-fade-up"
        >
          <input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="Title (e.g. Exam reminder)"
            className="w-full px-3 py-1.5 rounded-lg text-xs font-semibold bg-violet-50/60 dark:bg-[#241C38] border border-violet-200/70 dark:border-violet-800/60 outline-none focus:ring-2 focus:ring-violet-400/40"
          />
          <textarea
            value={draftBody}
            onChange={(e) => setDraftBody(e.target.value)}
            placeholder="Jot down a quick thought to keep pinned on your home screen..."
            rows={2}
            required
            className="w-full px-3 py-1.5 rounded-lg text-xs bg-violet-50/60 dark:bg-[#241C38] border border-violet-200/70 dark:border-violet-800/60 outline-none focus:ring-2 focus:ring-violet-400/40 resize-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(Object.keys(STICKY_THEMES) as HomeStickyNote['color'][]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setDraftColor(c)}
                  aria-label={STICKY_THEMES[c].label}
                  className={`w-5 h-5 rounded-full transition-transform ${
                    draftColor === c ? 'ring-2 ring-offset-2 ring-violet-500 scale-110' : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: STICKY_THEMES[c].dot }}
                />
              ))}
            </div>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white text-xs font-semibold shadow-sm"
            >
              Pin to Home
            </button>
          </div>
        </form>
      )}

      {sorted.length === 0 ? (
        !adding && (
          <div className="px-4 py-3 rounded-xl border border-dashed border-violet-200 dark:border-violet-800/70 bg-white/50 dark:bg-[#191327]/50 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-violet-200/70">
            <span>Keep important formulas, reminders, or short thoughts pinned right here.</span>
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="text-violet-700 dark:text-violet-300 font-semibold hover:underline whitespace-nowrap shrink-0"
            >
              + Add first sticky
            </button>
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {sorted.map((s) => {
            const th = STICKY_THEMES[s.color] || STICKY_THEMES.lavender;
            return (
              <div
                key={s.id}
                className={`p-3.5 rounded-2xl border shadow-sm space-y-1.5 bookit-card-hover ${th.bg} ${th.border}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-semibold text-[#1E1633] dark:text-[#F4EFFC] truncate">
                    {s.title}
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        commit(stickies.map((x) => (x.id === s.id ? { ...x, pinned: !x.pinned } : x)))
                      }
                      title={s.pinned ? 'Unpin' : 'Pin to top'}
                      className={`p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10 ${
                        s.pinned ? 'text-violet-600 dark:text-violet-300' : 'text-slate-400'
                      }`}
                    >
                      <Pin className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => commit(stickies.filter((x) => x.id !== s.id))}
                      title="Delete sticky note"
                      className="p-1 rounded-md hover:bg-rose-500/10 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-[#3D315B] dark:text-[#D9CEEF] whitespace-pre-wrap break-words max-h-24 overflow-y-auto studio-scroll">
                  {s.body}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
