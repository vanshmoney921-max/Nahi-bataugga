import React, { useEffect, useMemo, useState } from 'react';
import { Check, GraduationCap, Plus, Trash2, X } from 'lucide-react';
import type { FolioDocument } from '../types/folio';

type ChapterStatus = 'not_started' | 'reading' | 'revised' | 'confident';

interface SyllabusChapter {
  id: string;
  subject: string;
  title: string;
  status: ChapterStatus;
  r1: boolean;
  r2: boolean;
  r3: boolean;
  linkedDocId?: string;
}

const STORAGE_KEY = 'bookit_syllabus_v1';

const DEFAULT_CHAPTERS: SyllabusChapter[] = [
  { id: 'sy_1', subject: 'Advanced Accounting', title: 'AS / Ind AS Framework & Disclosures', status: 'reading', r1: true, r2: false, r3: false },
  { id: 'sy_2', subject: 'Corporate Law', title: 'Companies Act 2013 — Meetings & Audits', status: 'not_started', r1: false, r2: false, r3: false },
  { id: 'sy_3', subject: 'Taxation (DT & GST)', title: 'Income Tax — TDS/TCS & Deductions (80C)', status: 'not_started', r1: false, r2: false, r3: false },
  { id: 'sy_4', subject: 'Taxation (DT & GST)', title: 'GST — Input Tax Credit (Sec. 16–17) & RCM', status: 'not_started', r1: false, r2: false, r3: false },
  { id: 'sy_5', subject: 'Audit & Assurance', title: 'CARO 2020 & SA 200 / SA 320 / SA 500', status: 'not_started', r1: false, r2: false, r3: false },
  { id: 'sy_6', subject: 'Costing & FM', title: 'Marginal Costing, Standard Costing & WACC', status: 'not_started', r1: false, r2: false, r3: false },
];

function loadChapters(): SyllabusChapter[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CHAPTERS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_CHAPTERS;
  } catch {
    return DEFAULT_CHAPTERS;
  }
}

interface SyllabusTrackerModalProps {
  open: boolean;
  onClose: () => void;
  allDocs: FolioDocument[];
  onOpenDoc: (docId: string) => void;
}

const STATUS_LABEL: Record<ChapterStatus, string> = {
  not_started: 'Not Started',
  reading: 'Reading',
  revised: 'Revised',
  confident: 'Confident',
};

const STATUS_CLS: Record<ChapterStatus, string> = {
  not_started: 'text-slate-500 bg-slate-100 dark:bg-slate-800',
  reading: 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60',
  revised: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60',
  confident: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60',
};

export const SyllabusTrackerModal: React.FC<SyllabusTrackerModalProps> = ({
  open,
  onClose,
  allDocs,
  onOpenDoc,
}) => {
  const [chapters, setChapters] = useState<SyllabusChapter[]>(() => loadChapters());
  const [subjectFilter, setSubjectFilter] = useState('All');
  const [newSubject, setNewSubject] = useState('Advanced Accounting');
  const [newTitle, setNewTitle] = useState('');
  const [newDocId, setNewDocId] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(chapters));
    } catch {
      // ignore quota
    }
  }, [chapters]);

  const subjects = useMemo(() => {
    const s = new Set(chapters.map((c) => c.subject).filter(Boolean));
    return ['All', ...Array.from(s)];
  }, [chapters]);

  const filtered = useMemo(
    () => (subjectFilter === 'All' ? chapters : chapters.filter((c) => c.subject === subjectFilter)),
    [chapters, subjectFilter]
  );

  const docMap = useMemo(() => new Map(allDocs.map((d) => [d.id, d])), [allDocs]);

  const progressPct = useMemo(() => {
    if (chapters.length === 0) return 0;
    const score = chapters.reduce((acc, c) => {
      const s = c.status === 'confident' ? 1 : c.status === 'revised' ? 0.7 : c.status === 'reading' ? 0.35 : 0;
      return acc + s;
    }, 0);
    return Math.round((score / chapters.length) * 100);
  }, [chapters]);

  if (!open) return null;

  const addChapter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setChapters((prev) => [
      {
        id: `sy_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        subject: newSubject.trim() || 'General',
        title: newTitle.trim(),
        status: 'not_started',
        r1: false,
        r2: false,
        r3: false,
        linkedDocId: newDocId || undefined,
      },
      ...prev,
    ]);
    setNewTitle('');
  };

  const updateChapter = (id: string, patch: Partial<SyllabusChapter>) => {
    setChapters((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const removeChapter = (id: string) => {
    setChapters((prev) => prev.filter((c) => c.id !== id));
  };

  const totalR = chapters.reduce((acc, c) => acc + (c.r1 ? 1 : 0) + (c.r2 ? 1 : 0) + (c.r3 ? 1 : 0), 0);

  return (
    <div className="fixed inset-0 z-[92] bg-slate-950/60 flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[88vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <GraduationCap className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Syllabus &amp; Revision Tracker</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {progressPct}% weighted progress · {chapters.length} chapters · {totalR} / {chapters.length * 3} revision rounds done
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Overall Progress Bar */}
        <div className="px-6 py-3 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div className="h-full bg-blue-600 transition-all duration-300" style={{ width: `${progressPct}%` }} />
          </div>

          <form onSubmit={addChapter} className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
            <input
              type="text"
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="Subject"
              className="sm:col-span-3 px-2.5 py-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
            />
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Chapter or topic name..."
              className="sm:col-span-5 px-2.5 py-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
            />
            <select
              value={newDocId}
              onChange={(e) => setNewDocId(e.target.value)}
              className="sm:col-span-2 px-2 py-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
            >
              <option value="">No PDF</option>
              {allDocs.map((d) => (
                <option key={d.id} value={d.id}>{d.title}</option>
              ))}
            </select>
            <button
              type="submit"
              className="sm:col-span-2 px-3 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </form>

          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 text-xs">
            {subjects.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setSubjectFilter(sub)}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 ${
                  subjectFilter === sub
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                {sub}
              </button>
            ))}
          </div>
        </div>

        {/* Chapters Table */}
        <div className="flex-1 overflow-y-auto studio-scroll">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">No chapters in this subject yet.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="text-left font-medium px-5 py-2.5">Chapter &amp; Subject</th>
                  <th className="text-left font-medium px-3 py-2.5">Status</th>
                  <th className="text-center font-medium px-3 py-2.5">Revisions</th>
                  <th className="text-right font-medium px-5 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((ch) => {
                  const linked = ch.linkedDocId ? docMap.get(ch.linkedDocId) : undefined;
                  return (
                    <tr key={ch.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3">
                        <div className="font-medium text-sm text-slate-900 dark:text-slate-100">{ch.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                          <span>{ch.subject}</span>
                          {linked && (
                            <>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => {
                                  onOpenDoc(linked.id);
                                  onClose();
                                }}
                                className="text-blue-600 dark:text-blue-400 hover:underline"
                              >
                                Open {linked.title}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <select
                          value={ch.status}
                          onChange={(e) => updateChapter(ch.id, { status: e.target.value as ChapterStatus })}
                          className={`px-2 py-1 rounded-md text-[11px] font-medium outline-none ${STATUS_CLS[ch.status]}`}
                        >
                          {(Object.keys(STATUS_LABEL) as ChapterStatus[]).map((k) => (
                            <option key={k} value={k}>{STATUS_LABEL[k]}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center justify-center gap-1.5">
                          {(['r1', 'r2', 'r3'] as const).map((rk) => (
                            <button
                              key={rk}
                              type="button"
                              onClick={() => updateChapter(ch.id, { [rk]: !ch[rk] } as Partial<SyllabusChapter>)}
                              className={`w-8 h-7 rounded-md font-mono text-[10px] font-semibold flex items-center justify-center gap-0.5 border transition-colors ${
                                ch[rk]
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'border-slate-300 dark:border-slate-700 text-slate-500 hover:border-blue-500'
                              }`}
                              title={`Toggle Revision ${rk.toUpperCase()}`}
                            >
                              {ch[rk] ? <Check className="w-3 h-3" /> : rk.toUpperCase()}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => removeChapter(ch.id)}
                          className="p-1.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-600"
                          aria-label="Delete chapter"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
