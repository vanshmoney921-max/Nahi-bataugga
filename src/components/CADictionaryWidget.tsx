import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Layers, Loader2, Plus, Search, Trash2, Volume2, X } from 'lucide-react';
import {
  CA_DICT_CATEGORIES,
  loadCustomCATerms,
  lookupCATerm,
  saveCustomCATerms,
  type CADictCategory,
  type CADictEntry,
} from '../utils/caIndiaDictionary';
import { lookupEnglishWord, type EnglishDictResult } from '../utils/englishDictionary';

type DictMode = 'both' | 'ca' | 'english';

interface CADictionaryWidgetProps {
  open: boolean;
  initialQuery?: string;
  onClose: () => void;
  onCreateFlashcard?: (front: string, back: string) => void;
}

export const CADictionaryWidget: React.FC<CADictionaryWidgetProps> = ({
  open,
  initialQuery = '',
  onClose,
  onCreateFlashcard,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [mode, setMode] = useState<DictMode>('both');
  const [category, setCategory] = useState<'All' | CADictCategory>('All');
  const [customTerms, setCustomTerms] = useState<CADictEntry[]>(() => loadCustomCATerms());
  const [showAdd, setShowAdd] = useState(false);
  const [newTerm, setNewTerm] = useState('');
  const [newCat, setNewCat] = useState<CADictCategory>('Accounting');
  const [newRef, setNewRef] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [addedMsg, setAddedMsg] = useState<string | null>(null);
  const [engLoading, setEngLoading] = useState(false);
  const [engResult, setEngResult] = useState<EnglishDictResult | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (open && initialQuery) {
      setQuery(initialQuery);
      setCategory('All');
    }
  }, [open, initialQuery]);

  // Debounced live English dictionary lookup when searching a word
  useEffect(() => {
    if (!open || mode === 'ca') {
      setEngLoading(false);
      return;
    }
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setEngResult(null);
      setEngLoading(false);
      return;
    }

    const controller = new AbortController();
    setEngLoading(true);
    const timer = window.setTimeout(() => {
      lookupEnglishWord(trimmed, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) {
            setEngResult(res);
            setEngLoading(false);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setEngLoading(false);
          }
        });
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, mode, query]);

  const results = useMemo(() => {
    const matches = lookupCATerm(query, customTerms);
    if (category === 'All') return matches;
    return matches.filter((m) => m.category === category);
  }, [query, category, customTerms]);

  if (!open) return null;

  const handlePlayAudio = (url?: string) => {
    if (!url) return;
    try {
      audioRef.current?.pause();
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.play().catch(() => {});
    } catch {
      // ignore playback restriction
    }
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTerm.trim() || !newMeaning.trim()) return;
    const entry: CADictEntry = {
      term: newTerm.trim(),
      category: newCat,
      reference: newRef.trim() || 'Personal CA Note',
      meaning: newMeaning.trim(),
    };
    const next = [entry, ...customTerms];
    setCustomTerms(next);
    saveCustomCATerms(next);
    setNewTerm('');
    setNewRef('');
    setNewMeaning('');
    setShowAdd(false);
    setQuery(entry.term);
  };

  const handleDeleteCustom = (term: string) => {
    const next = customTerms.filter((t) => t.term !== term);
    setCustomTerms(next);
    saveCustomCATerms(next);
  };

  const isCustom = (term: string) => customTerms.some((t) => t.term === term);
  const showCASection = mode === 'both' || mode === 'ca';
  const showEngSection = mode === 'both' || mode === 'english';
  const hasQuery = query.trim().length >= 2;

  return (
    <div
      className="fixed bottom-4 right-4 z-[95] w-[min(430px,calc(100vw-2rem))] max-h-[82vh] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden"
      role="dialog"
      aria-label="CA India & English Dictionary"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              CA India &amp; English Dictionary
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              ICAI · Ind AS · Tax · GST · Audit · Original English Dict
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="px-2 py-1 rounded-md text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
            title="Add your own CA term"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            aria-label="Close Dictionary"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Add Custom Term Form */}
      {showAdd && (
        <form onSubmit={handleAddCustom} className="p-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 space-y-2 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={newTerm}
              onChange={(e) => setNewTerm(e.target.value)}
              placeholder="Term (e.g. Sec 43B(h))"
              required
              className="px-2.5 py-1.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
            />
            <select
              value={newCat}
              onChange={(e) => setNewCat(e.target.value as CADictCategory)}
              className="px-2 py-1.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
            >
              {CA_DICT_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <input
            type="text"
            value={newRef}
            onChange={(e) => setNewRef(e.target.value)}
            placeholder="Section / Standard (e.g. Sec. 43B(h) IT Act)"
            className="w-full px-2.5 py-1.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
          />
          <textarea
            value={newMeaning}
            onChange={(e) => setNewMeaning(e.target.value)}
            placeholder="Meaning as per Indian CA / ICAI..."
            rows={2}
            required
            className="w-full px-2.5 py-1.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none resize-none"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-2.5 py-1 text-slate-600 dark:text-slate-300">Cancel</button>
            <button type="submit" className="px-3 py-1 rounded-md bg-blue-600 text-white font-semibold">Save Term</button>
          </div>
        </form>
      )}

      {/* Search + Source Switcher + Category Filter */}
      <div className="p-3 space-y-2 border-b border-slate-200 dark:border-slate-800">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any CA term, section, or English word..."
            className="w-full pl-8 pr-8 py-1.5 text-xs rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500/30"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Source Segmented Control */}
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-medium">
          {(
            [
              { id: 'both', label: 'Both' },
              { id: 'ca', label: 'CA India' },
              { id: 'english', label: 'English Dict' },
            ] as Array<{ id: DictMode; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`py-1 rounded-md transition-colors whitespace-nowrap ${
                mode === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {showCASection && (
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 text-[11px]">
            {CA_DICT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2 py-1 rounded-md whitespace-nowrap shrink-0 font-medium transition-colors ${
                  category === cat
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {addedMsg && (
        <div className="px-4 py-1.5 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium border-b border-emerald-200/70 dark:border-emerald-900">
          {addedMsg}
        </div>
      )}

      {/* Results List */}
      <div className="flex-1 overflow-y-auto studio-scroll">
        {/* Section 1: CA India Entries */}
        {showCASection && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {mode === 'both' && hasQuery && (
              <div className="px-3.5 py-1.5 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 flex items-center justify-between">
                <span>CA India Dictionary</span>
                <span className="font-mono tabular-nums text-slate-400">{results.length}</span>
              </div>
            )}

            {results.length === 0 ? (
              mode === 'ca' ? (
                <div className="p-6 text-center space-y-2 text-xs text-slate-500">
                  <p>No exact CA India entry found for &ldquo;{query}&rdquo;.</p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMode('english')}
                      className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium"
                    >
                      Search English Dict
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewTerm(query);
                        setShowAdd(true);
                      }}
                      className="px-3 py-1.5 rounded-md bg-blue-600 text-white font-semibold"
                    >
                      Add CA Term
                    </button>
                  </div>
                </div>
              ) : (
                <div className="px-3.5 py-3 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
                  <span>No CA India entry for &ldquo;{query}&rdquo;.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setNewTerm(query);
                      setShowAdd(true);
                    }}
                    className="text-blue-600 dark:text-blue-400 font-medium hover:underline shrink-0"
                  >
                    + Add term
                  </button>
                </div>
              )
            ) : (
              results.map((item) => (
                <div key={`${item.category}_${item.term}`} className="p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm text-slate-900 dark:text-white leading-tight">
                        {item.term}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {item.category} · {item.reference}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {onCreateFlashcard && (
                        <button
                          type="button"
                          onClick={() => {
                            onCreateFlashcard(
                              `${item.term} (CA India — ${item.category})`,
                              `${item.meaning}\n\nRef: ${item.reference}`
                            );
                            setAddedMsg(`Saved "${item.term}" to flashcards!`);
                            window.setTimeout(() => setAddedMsg(null), 2000);
                          }}
                          className="p-1 rounded hover:bg-blue-50 dark:hover:bg-blue-950/50 text-slate-400 hover:text-blue-600"
                          title="Save as flashcard"
                        >
                          <Layers className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isCustom(item.term) && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustom(item.term)}
                          className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-600"
                          title="Delete custom term"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                    {item.meaning}
                  </p>
                  {item.example && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                      Example: {item.example}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* Section 2: Live Original English Dictionary */}
        {showEngSection && (
          <div className={`${showCASection ? 'border-t border-slate-200 dark:border-slate-800' : ''}`}>
            {(mode === 'english' || hasQuery) && (
              <div className="px-3.5 py-1.5 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 flex items-center justify-between">
                <span>Original English Dictionary</span>
                {engLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />}
              </div>
            )}

            {!hasQuery ? (
              mode === 'english' && (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Type any English word above to look up its definition, pronunciation, examples, and synonyms.
                </div>
              )
            ) : engLoading ? (
              <div className="p-5 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Looking up &ldquo;{query.trim()}&rdquo;...
              </div>
            ) : engResult?.status === 'ok' ? (
              <div className="p-3.5 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-base text-slate-900 dark:text-white leading-tight">
                        {engResult.entry.word}
                      </span>
                      {engResult.entry.phonetic && (
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {engResult.entry.phonetic}
                        </span>
                      )}
                      {engResult.entry.audioUrl && (
                        <button
                          type="button"
                          onClick={() => handlePlayAudio(engResult.entry.audioUrl)}
                          className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-blue-600 dark:text-blue-400"
                          title="Listen to pronunciation"
                          aria-label="Listen to pronunciation"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  {onCreateFlashcard && (
                    <button
                      type="button"
                      onClick={() => {
                        const firstDef = engResult.entry.meanings[0]?.definitions[0]?.definition || '';
                        const pos = engResult.entry.meanings[0]?.partOfSpeech || '';
                        onCreateFlashcard(
                          `${engResult.entry.word}${pos ? ` (${pos})` : ''}`,
                          firstDef
                        );
                        setAddedMsg(`Saved "${engResult.entry.word}" to flashcards!`);
                        window.setTimeout(() => setAddedMsg(null), 2000);
                      }}
                      className="p-1 rounded hover:bg-blue-50 dark:hover:bg-blue-950/50 text-slate-400 hover:text-blue-600 shrink-0"
                      title="Save English definition as flashcard"
                    >
                      <Layers className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {engResult.entry.meanings.map((m, idx) => (
                    <div key={`${m.partOfSpeech}_${idx}`} className="space-y-1.5">
                      <div className="text-[11px] font-semibold italic text-blue-700 dark:text-blue-400">
                        {m.partOfSpeech}
                      </div>
                      <ol className="list-decimal list-inside space-y-1.5 text-slate-700 dark:text-slate-300 leading-relaxed">
                        {m.definitions.map((d, dIdx) => (
                          <li key={dIdx} className="space-y-0.5">
                            <span>{d.definition}</span>
                            {d.example && (
                              <div className="pl-4 text-[11px] text-slate-500 dark:text-slate-400 italic">
                                &ldquo;{d.example}&rdquo;
                              </div>
                            )}
                          </li>
                        ))}
                      </ol>
                      {m.synonyms.length > 0 && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                          Synonyms:{' '}
                          <span className="text-slate-700 dark:text-slate-300">
                            {m.synonyms.join(', ')}
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : engResult?.status === 'not_found' ? (
              <div className="p-4 text-center text-[11px] text-slate-500 dark:text-slate-400">
                No English dictionary entry found for &ldquo;{query.trim()}&rdquo;. Try a single root word (e.g., &ldquo;accrue&rdquo;, &ldquo;liability&rdquo;, &ldquo;estoppel&rdquo;).
              </div>
            ) : engResult?.status === 'error' ? (
              <div className="p-4 text-center text-[11px] text-amber-700 dark:text-amber-400">
                {engResult.message}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * Subtle floating "CA Meaning" action that appears whenever a user highlights text
 * anywhere in Bookit (PDFs, notes, flashcards, library).
 */
export const CASelectionLookupBar: React.FC<{ onLookup: (term: string) => void }> = ({ onLookup }) => {
  const [selected, setSelected] = useState<{ text: string; x: number; y: number } | null>(null);

  useEffect(() => {
    const updateSelection = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        setSelected(null);
        return;
      }
      const raw = sel.toString().trim();
      if (raw.length < 2 || raw.length > 48 || raw.includes('\n')) {
        setSelected(null);
        return;
      }
      const range = sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
      if (!range) return;
      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;
      setSelected({
        text: raw,
        x: Math.max(80, Math.min(window.innerWidth - 90, rect.left + rect.width / 2)),
        y: Math.max(44, rect.top - 10),
      });
    };

    const onPointerUp = () => window.setTimeout(updateSelection, 30);
    const onKeyUp = () => window.setTimeout(updateSelection, 30);
    document.addEventListener('mouseup', onPointerUp);
    document.addEventListener('touchend', onPointerUp);
    document.addEventListener('keyup', onKeyUp);
    return () => {
      document.removeEventListener('mouseup', onPointerUp);
      document.removeEventListener('touchend', onPointerUp);
      document.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  if (!selected) return null;

  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        onLookup(selected.text);
        setSelected(null);
      }}
      style={{
        left: `${selected.x}px`,
        top: `${selected.y}px`,
        transform: 'translate(-50%, -100%)',
      }}
      className="fixed z-[98] px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold shadow-xl flex items-center gap-1.5 whitespace-nowrap hover:bg-blue-600 dark:hover:bg-blue-500 transition-colors"
    >
      <BookOpen className="w-3.5 h-3.5" />
      CA Meaning: &ldquo;{selected.text.slice(0, 18)}{selected.text.length > 18 ? '…' : ''}&rdquo;
    </button>
  );
};
