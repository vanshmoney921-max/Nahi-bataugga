import React, { useEffect, useState } from 'react';
import { Check, CheckSquare, Plus, Square, Trash2, X } from 'lucide-react';

interface InboxTask {
  id: string;
  text: string;
  done: boolean;
  dueLabel?: string;
  createdAt: number;
}

interface InboxData {
  scratchpad: string;
  tasks: InboxTask[];
}

const STORAGE_KEY = 'bookit_quick_inbox_v1';

function loadInbox(): InboxData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { scratchpad: '', tasks: [] };
    const parsed = JSON.parse(raw) as Partial<InboxData>;
    return {
      scratchpad: typeof parsed.scratchpad === 'string' ? parsed.scratchpad : '',
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
    };
  } catch {
    return { scratchpad: '', tasks: [] };
  }
}

interface QuickInboxModalProps {
  open: boolean;
  onClose: () => void;
}

export const QuickInboxModal: React.FC<QuickInboxModalProps> = ({ open, onClose }) => {
  const [data, setData] = useState<InboxData>(() => loadInbox());
  const [tab, setTab] = useState<'tasks' | 'notes'>('tasks');
  const [draftTask, setDraftTask] = useState('');
  const [draftDue, setDraftDue] = useState('');
  const [filter, setFilter] = useState<'all' | 'open' | 'done'>('all');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore quota
    }
  }, [data]);

  if (!open) return null;

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draftTask.trim();
    if (!text) return;
    setData((prev) => ({
      ...prev,
      tasks: [
        {
          id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          text,
          done: false,
          dueLabel: draftDue.trim() || undefined,
          createdAt: Date.now(),
        },
        ...prev.tasks,
      ],
    }));
    setDraftTask('');
    setDraftDue('');
  };

  const toggleTask = (id: string) => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    }));
  };

  const deleteTask = (id: string) => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== id),
    }));
  };

  const clearCompleted = () => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => !t.done),
    }));
  };

  const openCount = data.tasks.filter((t) => !t.done).length;
  const doneCount = data.tasks.length - openCount;
  const visibleTasks = data.tasks.filter((t) => {
    if (filter === 'open') return !t.done;
    if (filter === 'done') return t.done;
    return true;
  });

  return (
    <div className="fixed inset-0 z-[90] bg-slate-950/45 flex justify-end" onClick={onClose}>
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Quick Notes &amp; Checklist
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {openCount} open · {doneCount} completed
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            aria-label="Close Quick Notes"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 flex items-center gap-1 border-b border-slate-200 dark:border-slate-800">
          {([
            { id: 'tasks', label: 'Study Checklist' },
            { id: 'notes', label: 'Scratchpad' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'border-blue-600 text-slate-900 dark:text-white'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'tasks' ? (
          <div className="flex-1 flex flex-col min-h-0 p-5 gap-4">
            <form onSubmit={addTask} className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={draftTask}
                  onChange={(e) => setDraftTask(e.target.value)}
                  placeholder="Add homework, reading, or revision task..."
                  className="flex-1 px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500/30"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
              <input
                type="text"
                value={draftDue}
                onChange={(e) => setDraftDue(e.target.value)}
                placeholder="Optional note or due day (e.g. Fri, Chapter 4)"
                className="w-full px-3 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 outline-none"
              />
            </form>

            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
                {(['all', 'open', 'done'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFilter(f)}
                    className={`px-2.5 py-1 rounded capitalize font-medium ${
                      filter === f
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              {doneCount > 0 && (
                <button
                  type="button"
                  onClick={clearCompleted}
                  className="text-slate-500 hover:text-rose-600 font-medium"
                >
                  Clear completed
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto studio-scroll divide-y divide-slate-100 dark:divide-slate-800">
              {visibleTasks.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  {filter === 'done' ? 'No completed tasks yet.' : 'Your study checklist is clear.'}
                </div>
              ) : (
                visibleTasks.map((task) => (
                  <div key={task.id} className="py-2.5 flex items-start gap-2.5 group">
                    <button
                      type="button"
                      onClick={() => toggleTask(task.id)}
                      className="mt-0.5 text-slate-400 hover:text-blue-600 shrink-0"
                      aria-label={task.done ? 'Mark incomplete' : 'Mark complete'}
                    >
                      {task.done ? (
                        <CheckSquare className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                    <div className="flex-1 min-w-0">
                      <div
                        className={`text-sm leading-snug break-words ${
                          task.done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {task.text}
                      </div>
                      {task.dueLabel && (
                        <div className="text-[11px] text-slate-500 mt-0.5">{task.dueLabel}</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteTask(task.id)}
                      className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-600 opacity-70 group-hover:opacity-100 shrink-0"
                      aria-label="Delete task"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0 p-5 gap-2">
            <textarea
              value={data.scratchpad}
              onChange={(e) => setData((prev) => ({ ...prev, scratchpad: e.target.value }))}
              placeholder="Jot down quick formulas, questions for class, book references, or reminders..."
              className="flex-1 w-full p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 leading-relaxed outline-none resize-none focus:ring-2 focus:ring-blue-500/30"
            />
            <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
              <span className="flex items-center gap-1">
                <Check className="w-3 h-3 text-emerald-600" />
                Saved automatically on this device
              </span>
              <span>{data.scratchpad.trim().split(/\s+/).filter(Boolean).length} words</span>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
