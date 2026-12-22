import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckSquare, Plus, Square, Trash2, X } from 'lucide-react';
import type { FolioDocument } from '../types/folio';

interface StudyBlock {
  id: string;
  startTime: string;
  durationMin: number;
  subject: string;
  goal: string;
  done: boolean;
  linkedDocId?: string;
}

const STORAGE_KEY = 'bookit_study_planner_v1';

function loadBlocks(): StudyBlock[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

interface StudyPlannerModalProps {
  open: boolean;
  onClose: () => void;
  allDocs: FolioDocument[];
  onOpenDoc: (docId: string) => void;
}

export const StudyPlannerModal: React.FC<StudyPlannerModalProps> = ({
  open,
  onClose,
  allDocs,
  onOpenDoc,
}) => {
  const [blocks, setBlocks] = useState<StudyBlock[]>(() => loadBlocks());
  const [startTime, setStartTime] = useState('09:00');
  const [durationMin, setDurationMin] = useState(60);
  const [subject, setSubject] = useState('');
  const [goal, setGoal] = useState('');
  const [linkedDocId, setLinkedDocId] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(blocks));
    } catch {
      // ignore quota
    }
  }, [blocks]);

  const sorted = useMemo(
    () => [...blocks].sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [blocks]
  );

  const docMap = useMemo(() => new Map(allDocs.map((d) => [d.id, d])), [allDocs]);

  const totalMin = blocks.reduce((acc, b) => acc + (b.durationMin || 0), 0);
  const doneMin = blocks.filter((b) => b.done).reduce((acc, b) => acc + (b.durationMin || 0), 0);

  if (!open) return null;

  const fmtHrs = (m: number) => {
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return h === 0 ? `${rem}m` : rem === 0 ? `${h}h` : `${h}h ${rem}m`;
  };

  const addBlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() && !goal.trim()) return;
    setBlocks((prev) => [
      ...prev,
      {
        id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        startTime,
        durationMin: Math.max(15, Math.min(360, Number(durationMin) || 60)),
        subject: subject.trim() || 'Study Session',
        goal: goal.trim(),
        done: false,
        linkedDocId: linkedDocId || undefined,
      },
    ]);
    setSubject('');
    setGoal('');
  };

  return (
    <div className="fixed inset-0 z-[92] bg-slate-950/60 flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[85vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Daily Study Schedule</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {fmtHrs(doneMin)} completed of {fmtHrs(totalMin)} planned today
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={addBlock} className="p-4 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 space-y-2 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-12 gap-2">
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="sm:col-span-3 px-2.5 py-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono outline-none"
            />
            <select
              value={durationMin}
              onChange={(e) => setDurationMin(Number(e.target.value))}
              className="sm:col-span-2 px-2 py-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono outline-none"
            >
              {[30, 45, 60, 90, 120, 180].map((m) => (
                <option key={m} value={m}>{fmtHrs(m)}</option>
              ))}
            </select>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject (e.g. Direct Tax)"
              className="col-span-2 sm:col-span-4 px-2.5 py-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
            />
            <select
              value={linkedDocId}
              onChange={(e) => setLinkedDocId(e.target.value)}
              className="col-span-2 sm:col-span-3 px-2 py-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
            >
              <option value="">Link PDF / Note</option>
              {allDocs.map((d) => (
                <option key={d.id} value={d.id}>{d.title}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Specific target (e.g. Solve 10 RTP questions on ITC Sec. 17(5))"
              className="flex-1 px-2.5 py-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-1 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Block
            </button>
          </div>
        </form>

        <div className="flex-1 overflow-y-auto studio-scroll divide-y divide-slate-100 dark:divide-slate-800">
          {sorted.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No study blocks scheduled yet. Add your first block above to plan today.
            </div>
          ) : (
            sorted.map((b) => {
              const linked = b.linkedDocId ? docMap.get(b.linkedDocId) : undefined;
              return (
                <div key={b.id} className="px-5 py-3.5 flex items-start gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <button
                    type="button"
                    onClick={() =>
                      setBlocks((prev) => prev.map((x) => (x.id === b.id ? { ...x, done: !x.done } : x)))
                    }
                    className="mt-0.5 text-slate-400 hover:text-blue-600 shrink-0"
                  >
                    {b.done ? (
                      <CheckSquare className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                  <div className="w-20 shrink-0 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums pt-0.5">
                    <div>{b.startTime}</div>
                    <div className="text-[11px] text-slate-400">{fmtHrs(b.durationMin)}</div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className={`text-sm font-medium ${b.done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                      {b.subject}
                    </div>
                    {b.goal && <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{b.goal}</div>}
                    {linked && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenDoc(linked.id);
                          onClose();
                        }}
                        className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline mt-1"
                      >
                        Open {linked.title}
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setBlocks((prev) => prev.filter((x) => x.id !== b.id))}
                    className="p-1.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-600 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
