import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { FolioDocument } from '../types/folio';

interface ExamTopic {
  id: string;
  label: string;
  done: boolean;
}

export interface ExamItem {
  id: string;
  title: string;
  subject: string;
  date: string; // YYYY-MM-DD
  priority: 'high' | 'medium' | 'low';
  linkedDocId?: string;
  topics: ExamTopic[];
}

interface ExamCountdownModalProps {
  open: boolean;
  onClose: () => void;
  allDocs: FolioDocument[];
  onOpenDoc?: (docId: string) => void;
}

const EXAMS_KEY = 'bookit_exams_v1';

function daysUntil(dateStr: string): number {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(y, (m || 1) - 1, d || 1).getTime();
  return Math.round((target - today) / 86400000);
}

function countdownLabel(diff: number): { text: string; tone: string } {
  if (diff < 0) return { text: `${Math.abs(diff)}d ago`, tone: 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400' };
  if (diff === 0) return { text: 'Today', tone: 'bg-rose-600 text-white' };
  if (diff === 1) return { text: 'Tomorrow', tone: 'bg-amber-500 text-white' };
  if (diff <= 7) return { text: `${diff}d left`, tone: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' };
  return { text: `${diff}d left`, tone: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300' };
}

export const ExamCountdownModal: React.FC<ExamCountdownModalProps> = ({
  open,
  onClose,
  allDocs,
  onOpenDoc,
}) => {
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [date, setDate] = useState(() => {
    const d = new Date(Date.now() + 7 * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [priority, setPriority] = useState<ExamItem['priority']>('high');
  const [linkedDocId, setLinkedDocId] = useState('');
  const [topicDrafts, setTopicDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    try {
      const raw = localStorage.getItem(EXAMS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setExams(parsed);
      }
    } catch {
      // ignore
    }
  }, [open]);

  const persist = (next: ExamItem[]) => {
    setExams(next);
    try {
      localStorage.setItem(EXAMS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const sortedExams = useMemo(
    () => [...exams].sort((a, b) => a.date.localeCompare(b.date)),
    [exams]
  );

  if (!open) return null;

  const addExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date) return;
    const item: ExamItem = {
      id: `ex_${Date.now()}`,
      title: title.trim(),
      subject: subject.trim() || 'General',
      date,
      priority,
      linkedDocId: linkedDocId || undefined,
      topics: [],
    };
    persist([...exams, item]);
    setTitle('');
    setSubject('');
  };

  const removeExam = (id: string) => persist(exams.filter((x) => x.id !== id));

  const addTopic = (examId: string) => {
    const text = (topicDrafts[examId] || '').trim();
    if (!text) return;
    persist(
      exams.map((ex) =>
        ex.id === examId
          ? {
              ...ex,
              topics: [...ex.topics, { id: `tp_${Date.now()}`, label: text, done: false }],
            }
          : ex
      )
    );
    setTopicDrafts((prev) => ({ ...prev, [examId]: '' }));
  };

  const toggleTopic = (examId: string, topicId: string) => {
    persist(
      exams.map((ex) =>
        ex.id === examId
          ? {
              ...ex,
              topics: ex.topics.map((t) => (t.id === topicId ? { ...t, done: !t.done } : t)),
            }
          : ex
      )
    );
  };

  const removeTopic = (examId: string, topicId: string) => {
    persist(
      exams.map((ex) =>
        ex.id === examId ? { ...ex, topics: ex.topics.filter((t) => t.id !== topicId) } : ex
      )
    );
  };

  return (
    <div
      className="fixed inset-0 z-[95] bg-slate-950/55 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[85vh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden text-xs"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
            <CalendarClock className="w-4 h-4 text-blue-600" />
            <span>Exam Countdown &amp; Study Planner</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={addExam}
          className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 grid grid-cols-1 sm:grid-cols-12 gap-2 shrink-0"
        >
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Exam or deadline (e.g. Organic Chem Midterm)"
            className="sm:col-span-5 px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
          />
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject"
            className="sm:col-span-2 px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
          />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="sm:col-span-3 px-2 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 outline-none"
          />
          <button
            type="submit"
            className="sm:col-span-2 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
          <div className="sm:col-span-12 flex flex-wrap items-center gap-2 pt-0.5">
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as ExamItem['priority'])}
              className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
            >
              <option value="high">High priority</option>
              <option value="medium">Medium priority</option>
              <option value="low">Low priority</option>
            </select>
            <select
              value={linkedDocId}
              onChange={(e) => setLinkedDocId(e.target.value)}
              className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 max-w-[240px]"
            >
              <option value="">Link notebook (optional)</option>
              {allDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
          </div>
        </form>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 studio-scroll">
          {sortedExams.length === 0 ? (
            <div className="py-12 text-center text-slate-500 dark:text-slate-400 space-y-1">
              <div className="font-semibold text-slate-700 dark:text-slate-200">No upcoming exams yet</div>
              <p>Add a midterm, quiz, or essay deadline above to track your countdown and revision checklist.</p>
            </div>
          ) : (
            sortedExams.map((ex) => {
              const diff = daysUntil(ex.date);
              const badge = countdownLabel(diff);
              const doneCount = ex.topics.filter((t) => t.done).length;
              const pct = ex.topics.length ? Math.round((doneCount / ex.topics.length) * 100) : 0;
              const linked = ex.linkedDocId ? allDocs.find((d) => d.id === ex.linkedDocId) : undefined;
              return (
                <div
                  key={ex.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                          {ex.title}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold ${badge.tone}`}>
                          {badge.text}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                          {ex.subject}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                        <span>{new Date(`${ex.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
                        <span>· {ex.priority} priority</span>
                        {linked && onOpenDoc && (
                          <button
                            type="button"
                            onClick={() => {
                              onOpenDoc(linked.id);
                              onClose();
                            }}
                            className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                          >
                            Open {linked.title}
                          </button>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeExam(ex.id)}
                      className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-600"
                      title="Delete exam"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {ex.topics.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] text-slate-500">
                        <span>Revision checklist</span>
                        <span className="font-mono font-semibold">
                          {doneCount}/{ex.topics.length} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="space-y-1 pt-0.5">
                        {ex.topics.map((tp) => (
                          <div
                            key={tp.id}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800/70"
                          >
                            <button
                              type="button"
                              onClick={() => toggleTopic(ex.id, tp.id)}
                              className="flex items-center gap-2 text-left flex-1 min-w-0"
                            >
                              {tp.done ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              ) : (
                                <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              )}
                              <span
                                className={`truncate ${
                                  tp.done ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                {tp.label}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => removeTopic(ex.id, tp.id)}
                              className="text-slate-400 hover:text-rose-500 p-0.5"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5">
                    <input
                      value={topicDrafts[ex.id] || ''}
                      onChange={(e) => setTopicDrafts((prev) => ({ ...prev, [ex.id]: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addTopic(ex.id);
                        }
                      }}
                      placeholder="Add revision topic (press Enter)..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500 text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() => addTopic(ex.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold text-slate-700 dark:text-slate-200 text-[11px]"
                    >
                      Add Topic
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
