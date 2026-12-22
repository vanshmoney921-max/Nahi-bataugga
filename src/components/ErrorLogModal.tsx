import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Layers, Plus, Trash2, X } from 'lucide-react';

interface ErrorEntry {
  id: string;
  subject: string;
  question: string;
  mistake: string;
  correction: string;
  resolved: boolean;
  createdAt: number;
}

const STORAGE_KEY = 'bookit_error_log_v1';

function loadErrors(): ErrorEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

interface ErrorLogModalProps {
  open: boolean;
  onClose: () => void;
  onCreateFlashcard?: (front: string, back: string) => void;
}

export const ErrorLogModal: React.FC<ErrorLogModalProps> = ({
  open,
  onClose,
  onCreateFlashcard,
}) => {
  const [entries, setEntries] = useState<ErrorEntry[]>(() => loadErrors());
  const [filter, setFilter] = useState<'all' | 'review' | 'resolved'>('all');
  const [subject, setSubject] = useState('');
  const [question, setQuestion] = useState('');
  const [mistake, setMistake] = useState('');
  const [correction, setCorrection] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // ignore quota
    }
  }, [entries]);

  const visible = useMemo(() => {
    return entries.filter((e) => {
      if (filter === 'review') return !e.resolved;
      if (filter === 'resolved') return e.resolved;
      return true;
    });
  }, [entries, filter]);

  const openCount = entries.filter((e) => !e.resolved).length;

  if (!open) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || !correction.trim()) return;
    setEntries((prev) => [
      {
        id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        subject: subject.trim() || 'General',
        question: question.trim(),
        mistake: mistake.trim(),
        correction: correction.trim(),
        resolved: false,
        createdAt: Date.now(),
      },
      ...prev,
    ]);
    setQuestion('');
    setMistake('');
    setCorrection('');
  };

  return (
    <div className="fixed inset-0 z-[92] bg-slate-950/60 flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[88vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Mistake Notebook (Error Log)</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {openCount} needs review · {entries.length - openCount} resolved
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="p-4 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 space-y-2 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject / Standard (e.g. GST 17(5))"
              className="px-2.5 py-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
            />
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Question / topic where error happened..."
              required
              className="sm:col-span-2 px-2.5 py-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={mistake}
              onChange={(e) => setMistake(e.target.value)}
              placeholder="What went wrong? (optional)"
              className="px-2.5 py-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
            />
            <input
              type="text"
              value={correction}
              onChange={(e) => setCorrection(e.target.value)}
              placeholder="Correct rule / formula / section fix..."
              required
              className="px-2.5 py-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-md">
              {([
                { id: 'all', label: `All (${entries.length})` },
                { id: 'review', label: `Needs Review (${openCount})` },
                { id: 'resolved', label: `Resolved (${entries.length - openCount})` },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilter(t.id)}
                  className={`px-2.5 py-1 rounded font-medium tabular-nums ${
                    filter === t.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Log Mistake
            </button>
          </div>
        </form>

        {notice && (
          <div className="px-5 py-2 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-medium border-b border-emerald-200/70 dark:border-emerald-900">
            {notice}
          </div>
        )}

        <div className="flex-1 overflow-y-auto studio-scroll divide-y divide-slate-100 dark:divide-slate-800">
          {visible.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No mistakes logged yet. Record tricky exam traps here so you review them before tests.
            </div>
          ) : (
            visible.map((entry) => (
              <div key={entry.id} className="px-5 py-4 space-y-1.5 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">{entry.question}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {entry.subject} · {entry.resolved ? 'Resolved' : 'Needs Review'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {onCreateFlashcard && (
                      <button
                        type="button"
                        onClick={() => {
                          onCreateFlashcard(
                            `${entry.subject}: ${entry.question}`,
                            entry.correction
                          );
                          setNotice('Converted mistake into a flashcard!');
                          window.setTimeout(() => setNotice(null), 2000);
                        }}
                        className="p-1.5 rounded hover:bg-blue-50 dark:hover:bg-blue-950/50 text-slate-400 hover:text-blue-600"
                        title="Save as flashcard"
                      >
                        <Layers className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setEntries((prev) => prev.map((x) => (x.id === entry.id ? { ...x, resolved: !x.resolved } : x)))
                      }
                      className={`p-1.5 rounded ${
                        entry.resolved
                          ? 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                          : 'text-slate-400 hover:text-emerald-600 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                      title={entry.resolved ? 'Mark Needs Review' : 'Mark Resolved'}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEntries((prev) => prev.filter((x) => x.id !== entry.id))}
                      className="p-1.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {entry.mistake && (
                  <p className="text-rose-700 dark:text-rose-300">
                    <span className="font-semibold">Trap:</span> {entry.mistake}
                  </p>
                )}
                <p className="text-emerald-800 dark:text-emerald-300">
                  <span className="font-semibold">Fix:</span> {entry.correction}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
