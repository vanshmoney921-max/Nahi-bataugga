import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Circle,
  GripHorizontal,
  Music2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AMBIENT_OPTIONS,
  CHIME_OPTIONS,
  getAmbientLabel,
  getSavedChimeKind,
  isCustomAmbient,
  playSmoothChime,
  setSavedChimeKind,
  type AmbientKind,
  type ChimeKind,
} from '../utils/ambientSound';
import { listCustomSongs, type CustomSong } from '../utils/customAudioLibrary';

type Phase = 'focus' | 'shortBreak' | 'longBreak';

interface FocusTask {
  id: string;
  label: string;
  done: boolean;
}

interface CycleSettings {
  focusMin: number;
  shortBreakMin: number;
  longBreakMin: number;
  cycles: number;
  autoAdvance: boolean;
}

const SETTINGS_KEY = 'bookit_pomodoro_cfg_v1';
const TASKS_KEY = 'bookit_pomodoro_tasks_v1';

const DEFAULT_CFG: CycleSettings = {
  focusMin: 25,
  shortBreakMin: 5,
  longBreakMin: 15,
  cycles: 4,
  autoAdvance: true,
};

function loadCfg(): CycleSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_CFG;
    const p = JSON.parse(raw) as Partial<CycleSettings>;
    return {
      focusMin: Math.max(1, Math.min(180, Number(p.focusMin) || 25)),
      shortBreakMin: Math.max(1, Math.min(60, Number(p.shortBreakMin) || 5)),
      longBreakMin: Math.max(1, Math.min(90, Number(p.longBreakMin) || 15)),
      cycles: Math.max(1, Math.min(12, Number(p.cycles) || 4)),
      autoAdvance: typeof p.autoAdvance === 'boolean' ? p.autoAdvance : true,
    };
  } catch {
    return DEFAULT_CFG;
  }
}

interface FocusTimerWidgetProps {
  open: boolean;
  onClose: () => void;
  ambientKind: AmbientKind;
  ambientVolume: number;
  onAmbientChange: (kind: AmbientKind) => void;
  onVolumeChange: (vol: number) => void;
  onOpenMusicLibrary?: () => void;
  onComplete?: (minutes: number, tone: 'focus' | 'break') => void;
  onTickState?: (state: { secondsLeft: number; running: boolean; tone: 'focus' | 'break'; toggle: () => void }) => void;
  todayMinutes?: number;
  dailyGoalMinutes?: number;
  streakDays?: number;
}

export const FocusTimerWidget: React.FC<FocusTimerWidgetProps> = ({
  open,
  onClose,
  ambientKind,
  ambientVolume,
  onAmbientChange,
  onVolumeChange,
  onOpenMusicLibrary,
  onComplete,
  onTickState,
  todayMinutes = 0,
  dailyGoalMinutes = 30,
  streakDays = 0,
}) => {
  const [cfg, setCfg] = useState<CycleSettings>(() => loadCfg());
  const [showCustom, setShowCustom] = useState(false);
  const [phase, setPhase] = useState<Phase>('focus');
  const [cycleIndex, setCycleIndex] = useState(1); // 1..cfg.cycles
  const [secondsLeft, setSecondsLeft] = useState(() => loadCfg().focusMin * 60);
  const [running, setRunning] = useState(false);
  const [chimeOn, setChimeOn] = useState(true);
  const [chimeKind, setChimeKind] = useState<ChimeKind>(() => getSavedChimeKind());
  const [customSongs, setCustomSongs] = useState<CustomSong[]>(() => listCustomSongs());
  const [tasks, setTasks] = useState<FocusTask[]>(() => {
    try {
      const raw = localStorage.getItem(TASKS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [taskInput, setTaskInput] = useState('');
  const [sessions, setSessions] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('folio_focus_sessions_v1') || 0);
    } catch {
      return 0;
    }
  });
  const [pos, setPos] = useState({ x: 20, y: 112 });
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    const refresh = () => setCustomSongs(listCustomSongs());
    window.addEventListener('bookit:songs-changed', refresh);
    return () => window.removeEventListener('bookit:songs-changed', refresh);
  }, []);

  const phaseMinutes = (p: Phase, c = cfg) =>
    p === 'focus' ? c.focusMin : p === 'shortBreak' ? c.shortBreakMin : c.longBreakMin;

  const updateCfg = (patch: Partial<CycleSettings>) => {
    setCfg((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      if (!running) {
        setSecondsLeft(phaseMinutes(phase, next) * 60);
      }
      if (cycleIndex > next.cycles) setCycleIndex(next.cycles);
      return next;
    });
  };

  const advancePhase = (completed: boolean) => {
    const wasFocus = phase === 'focus';
    if (completed) {
      if (chimeOn) playSmoothChime('complete', chimeKind);
      if (wasFocus) {
        setSessions((n) => {
          const next = n + 1;
          try {
            localStorage.setItem('folio_focus_sessions_v1', String(next));
          } catch {
            // ignore
          }
          return next;
        });
      }
      onComplete?.(phaseMinutes(phase), wasFocus ? 'focus' : 'break');
    }

    let nextPhase: Phase = 'focus';
    let nextCycle = cycleIndex;

    if (wasFocus) {
      if (cycleIndex >= cfg.cycles) {
        nextPhase = 'longBreak';
      } else {
        nextPhase = 'shortBreak';
      }
    } else if (phase === 'shortBreak') {
      nextPhase = 'focus';
      nextCycle = Math.min(cfg.cycles, cycleIndex + 1);
    } else {
      // Finished long break -> reset cycle back to 1
      nextPhase = 'focus';
      nextCycle = 1;
    }

    setPhase(nextPhase);
    setCycleIndex(nextCycle);
    setSecondsLeft(phaseMinutes(nextPhase) * 60);
    setRunning(completed && cfg.autoAdvance);
  };

  const toggleRun = () => {
    setRunning((r) => {
      const next = !r;
      if (next && chimeOn) playSmoothChime('start', chimeKind);
      return next;
    });
  };

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          advancePhase(true);
          return prev;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, chimeOn, chimeKind, phase, cycleIndex, cfg]);

  useEffect(() => {
    onTickState?.({
      secondsLeft,
      running,
      tone: phase === 'focus' ? 'focus' : 'break',
      toggle: toggleRun,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, running, phase]);

  const persistTasks = (next: FocusTask[]) => {
    setTasks(next);
    try {
      localStorage.setItem(TASKS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  if (!open) return null;

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const totalSec = phaseMinutes(phase) * 60;
  const pct = Math.max(0, Math.min(100, ((totalSec - secondsLeft) / Math.max(1, totalSec)) * 100));
  const goalPct = Math.min(100, Math.round((todayMinutes / Math.max(1, dailyGoalMinutes)) * 100));

  const onDragStart = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y };
  };
  const onDragMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    setPos({
      x: Math.max(8, Math.min(window.innerWidth - 300, dragRef.current.ox + (e.clientX - dragRef.current.sx))),
      y: Math.max(52, Math.min(window.innerHeight - 240, dragRef.current.oy + (e.clientY - dragRef.current.sy))),
    });
  };
  const onDragEnd = () => {
    dragRef.current = null;
  };

  const phaseTitle =
    phase === 'focus' ? 'Focus Cycle' : phase === 'shortBreak' ? 'Short Break' : 'Long Break';
  const phaseColor =
    phase === 'focus' ? 'bg-blue-600' : phase === 'shortBreak' ? 'bg-emerald-500' : 'bg-violet-500';

  return (
    <div
      style={{ left: pos.x, top: pos.y }}
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed z-50 w-76 sm:w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden select-none text-xs max-h-[82vh] flex flex-col"
    >
      {/* Draggable header */}
      <div
        onPointerDown={onDragStart}
        onPointerMove={onDragMove}
        onPointerUp={onDragEnd}
        className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between cursor-grab active:cursor-grabbing shrink-0"
      >
        <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
          <GripHorizontal className="w-3.5 h-3.5 text-slate-400" />
          <span>{phaseTitle}</span>
          <span className="ml-1 px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[10px] font-mono">
            {cycleIndex}/{cfg.cycles}
          </span>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setShowCustom((s) => !s)}
            className={`p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 ${
              showCustom ? 'text-blue-600' : 'text-slate-600 dark:text-slate-300'
            }`}
            title="Custom cycle times"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setChimeOn((c) => !c)}
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
            title={chimeOn ? 'Mute bell chime' : 'Enable bell chime'}
          >
            {chimeOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Progress strip */}
      <div className="h-1.5 bg-slate-100 dark:bg-slate-800 shrink-0">
        <div className={`h-full transition-all duration-300 ${phaseColor}`} style={{ width: `${pct}%` }} />
      </div>

      <div className="p-3.5 space-y-3 overflow-y-auto studio-scroll">
        {/* Phase Tabs */}
        <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[10px] font-semibold">
          {(
            [
              { id: 'focus', label: `Focus ${cfg.focusMin}m` },
              { id: 'shortBreak', label: `Short ${cfg.shortBreakMin}m` },
              { id: 'longBreak', label: `Long ${cfg.longBreakMin}m` },
            ] as Array<{ id: Phase; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setRunning(false);
                setPhase(t.id);
                setSecondsLeft(phaseMinutes(t.id) * 60);
              }}
              className={`py-1 rounded-md transition-colors ${
                phase === t.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Big Clock + Cycle Dots */}
        <div className="text-center space-y-1.5">
          <div className="font-mono text-4xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
            {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
          </div>
          <div className="flex items-center justify-center gap-1.5">
            {Array.from({ length: cfg.cycles }, (_, i) => {
              const n = i + 1;
              const done = n < cycleIndex || (n === cycleIndex && phase !== 'focus');
              const active = n === cycleIndex && phase === 'focus';
              return (
                <span
                  key={n}
                  className={`h-2 rounded-full transition-all ${
                    done
                      ? 'w-2 bg-emerald-500'
                      : active
                      ? 'w-5 bg-blue-600'
                      : 'w-2 bg-slate-300 dark:bg-slate-700'
                  }`}
                  title={`Cycle ${n}`}
                />
              );
            })}
            <span className="text-[10px] font-mono text-slate-500 ml-1">
              {sessions} done
            </span>
          </div>
        </div>

        {/* Custom Cycle Settings Drawer */}
        {showCustom && (
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
              Custom Cycle Times
            </div>
            <div className="grid grid-cols-4 gap-1.5 text-[10px]">
              <label className="space-y-0.5">
                <span className="text-slate-500">Focus</span>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={cfg.focusMin}
                  onChange={(e) => updateCfg({ focusMin: Math.max(1, Math.min(180, Number(e.target.value) || 1)) })}
                  className="w-full px-1.5 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-center"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-slate-500">Short</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={cfg.shortBreakMin}
                  onChange={(e) => updateCfg({ shortBreakMin: Math.max(1, Math.min(60, Number(e.target.value) || 1)) })}
                  className="w-full px-1.5 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-center"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-slate-500">Long</span>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={cfg.longBreakMin}
                  onChange={(e) => updateCfg({ longBreakMin: Math.max(1, Math.min(90, Number(e.target.value) || 1)) })}
                  className="w-full px-1.5 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-center"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-slate-500">Cycles</span>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={cfg.cycles}
                  onChange={(e) => updateCfg({ cycles: Math.max(1, Math.min(12, Number(e.target.value) || 1)) })}
                  className="w-full px-1.5 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-center"
                />
              </label>
            </div>
            <label className="flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-300 cursor-pointer pt-0.5">
              <span>Auto-start next phase in cycle</span>
              <input
                type="checkbox"
                checked={cfg.autoAdvance}
                onChange={(e) => updateCfg({ autoAdvance: e.target.checked })}
                className="accent-blue-600"
              />
            </label>
          </div>
        )}

        {/* Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleRun}
            className={`flex-1 py-2 rounded-lg font-semibold text-white flex items-center justify-center gap-1.5 ${
              phase === 'focus'
                ? 'bg-blue-600 hover:bg-blue-700'
                : phase === 'shortBreak'
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-violet-600 hover:bg-violet-700'
            }`}
          >
            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {running ? 'Pause' : 'Start'}
          </button>
          <button
            type="button"
            onClick={() => advancePhase(false)}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Skip to next phase"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setSecondsLeft(phaseMinutes(phase) * 60);
            }}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Reset timer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Mini Focus Checklist */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500">
            <span>Session Tasks</span>
            <span className="font-mono">{tasks.filter((t) => t.done).length}/{tasks.length}</span>
          </div>
          <div className="flex items-center gap-1">
            <input
              value={taskInput}
              onChange={(e) => setTaskInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && taskInput.trim()) {
                  persistTasks([...tasks, { id: `ft_${Date.now()}`, label: taskInput.trim(), done: false }]);
                  setTaskInput('');
                }
              }}
              placeholder="Add focus task..."
              className="flex-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] outline-none"
            />
            <button
              type="button"
              onClick={() => {
                if (!taskInput.trim()) return;
                persistTasks([...tasks, { id: `ft_${Date.now()}`, label: taskInput.trim(), done: false }]);
                setTaskInput('');
              }}
              className="p-1.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
          {tasks.length > 0 && (
            <div className="space-y-1 max-h-20 overflow-y-auto studio-scroll">
              {tasks.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => persistTasks(tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))}
                    className="flex items-center gap-1.5 min-w-0 text-left flex-1"
                  >
                    {t.done ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                    <span className={`truncate ${t.done ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-200'}`}>
                      {t.label}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => persistTasks(tasks.filter((x) => x.id !== t.id))}
                    className="text-slate-400 hover:text-rose-500"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Smooth Songs & Custom Uploads */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1">
              <Music2 className="w-3 h-3 text-emerald-500" />
              {ambientKind === 'off' ? 'Music & Sounds' : getAmbientLabel(ambientKind)}
            </span>
            {onOpenMusicLibrary && (
              <button
                type="button"
                onClick={onOpenMusicLibrary}
                className="text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-0.5 font-semibold"
              >
                <Upload className="w-2.5 h-2.5" />
                Upload
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1">
            {AMBIENT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onAmbientChange(opt.id)}
                title={opt.desc}
                className={`py-1 px-1.5 rounded-lg text-[10px] font-medium border flex items-center justify-center gap-1 transition-colors ${
                  ambientKind === opt.id
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-800 dark:text-emerald-300'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                }`}
              >
                <span>{opt.emoji}</span>
                <span className="truncate">{opt.short}</span>
              </button>
            ))}
          </div>
          {customSongs.length > 0 && (
            <select
              value={isCustomAmbient(ambientKind) ? ambientKind : ''}
              onChange={(e) => {
                if (e.target.value) onAmbientChange(e.target.value as AmbientKind);
              }}
              className="w-full px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-800 dark:text-slate-100"
            >
              <option value="">Play one of your uploaded songs ({customSongs.length})...</option>
              {customSongs.map((s) => (
                <option key={s.id} value={`custom:${s.id}`}>
                  ♪ {s.name}
                </option>
              ))}
            </select>
          )}
          <input
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={ambientVolume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            className="w-full h-1.5 accent-emerald-600"
          />
        </div>

        {/* Finish Bell */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1">
              <Bell className="w-3 h-3" /> Finish Bell
            </span>
            <button
              type="button"
              onClick={() => playSmoothChime('complete', chimeKind)}
              className="text-blue-600 dark:text-blue-400 hover:underline font-semibold"
            >
              Test Bell
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {CHIME_OPTIONS.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  setChimeKind(ch.id);
                  setSavedChimeKind(ch.id);
                  playSmoothChime('complete', ch.id);
                }}
                className={`py-1 px-2 rounded-md border text-[10px] font-medium text-left truncate transition-colors ${
                  chimeKind === ch.id
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-400 text-blue-700 dark:text-blue-300'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                }`}
              >
                {ch.label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Study Goal Micro-Progress */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
          <span>
            Today: <strong className="text-slate-800 dark:text-slate-100">{todayMinutes}m</strong> / {dailyGoalMinutes}m
          </span>
          <span className="font-semibold text-amber-600 dark:text-amber-400">
            {streakDays > 0 ? `${streakDays}d streak` : `${goalPct}% goal`}
          </span>
        </div>
      </div>
    </div>
  );
};
