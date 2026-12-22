import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  SlidersHorizontal,
  Target,
  X,
} from 'lucide-react';
import { formatStudyClock, formatStudyDuration } from '../db/cloudSync';

export type GoalBarSkin = 'lavender' | 'ocean' | 'emerald' | 'sunset' | 'slate' | 'royal' | 'paper';
export type GoalBarAnimation = 'none' | 'shimmer' | 'wave' | 'glow';

export interface GoalBarConfig {
  skin: GoalBarSkin;
  animation: GoalBarAnimation;
  caption: string;
  compact: boolean;
  visible: boolean;
}

const GOAL_BAR_KEY = 'bookit_goal_bar_cfg_v1';

export const DEFAULT_GOAL_BAR_CFG: GoalBarConfig = {
  skin: 'lavender',
  animation: 'shimmer',
  caption: 'Daily focus target',
  compact: false,
  visible: true,
};

export const GOAL_BAR_SKINS: Array<{
  id: GoalBarSkin;
  label: string;
  fillClass: string;
  trackClass: string;
  swatch: string;
}> = [
  {
    id: 'lavender',
    label: 'Lavender',
    fillClass: 'bg-gradient-to-r from-violet-600 via-purple-500 to-fuchsia-400',
    trackClass: 'bg-violet-100/90 dark:bg-violet-950/60',
    swatch: 'linear-gradient(90deg, #7c3aed, #c084fc)',
  },
  {
    id: 'ocean',
    label: 'Ocean',
    fillClass: 'bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-500',
    trackClass: 'bg-blue-100/80 dark:bg-blue-950/60',
    swatch: 'linear-gradient(90deg, #2563eb, #06b6d4)',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    fillClass: 'bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-400',
    trackClass: 'bg-emerald-100/80 dark:bg-emerald-950/60',
    swatch: 'linear-gradient(90deg, #059669, #34d399)',
  },
  {
    id: 'sunset',
    label: 'Sunset',
    fillClass: 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500',
    trackClass: 'bg-amber-100/80 dark:bg-amber-950/60',
    swatch: 'linear-gradient(90deg, #f59e0b, #f43f5e)',
  },
  {
    id: 'slate',
    label: 'Slate',
    fillClass: 'bg-gradient-to-r from-slate-800 via-slate-600 to-slate-500 dark:from-slate-100 dark:via-slate-300 dark:to-slate-400',
    trackClass: 'bg-slate-200 dark:bg-slate-800',
    swatch: 'linear-gradient(90deg, #1e293b, #64748b)',
  },
  {
    id: 'royal',
    label: 'Indigo',
    fillClass: 'bg-gradient-to-r from-indigo-600 via-blue-600 to-violet-500',
    trackClass: 'bg-indigo-100/80 dark:bg-indigo-950/60',
    swatch: 'linear-gradient(90deg, #4f46e5, #8b5cf6)',
  },
  {
    id: 'paper',
    label: 'Paper',
    fillClass: 'bg-gradient-to-r from-stone-700 via-amber-800 to-stone-600 dark:from-amber-200 dark:via-stone-200 dark:to-amber-100',
    trackClass: 'bg-stone-200 dark:bg-stone-800',
    swatch: 'linear-gradient(90deg, #57534e, #92400e)',
  },
];

export const GOAL_BAR_ANIMS: Array<{ id: GoalBarAnimation; label: string }> = [
  { id: 'none', label: 'Calm' },
  { id: 'shimmer', label: 'Shimmer' },
  { id: 'wave', label: 'Wave' },
  { id: 'glow', label: 'Glow' },
];

const QUICK_GOAL_PRESETS = [
  { label: '1h', mins: 60 },
  { label: '2h', mins: 120 },
  { label: '4h', mins: 240 },
  { label: '8h', mins: 480 },
  { label: '12h', mins: 720 },
  { label: '24h', mins: 1440 },
];

export function loadGoalBarConfig(): GoalBarConfig {
  try {
    const raw = localStorage.getItem(GOAL_BAR_KEY);
    if (!raw) return DEFAULT_GOAL_BAR_CFG;
    const p = JSON.parse(raw) as Partial<GoalBarConfig>;
    const validSkin = GOAL_BAR_SKINS.some((s) => s.id === p.skin) ? (p.skin as GoalBarSkin) : 'lavender';
    const validAnim = GOAL_BAR_ANIMS.some((a) => a.id === p.animation)
      ? (p.animation as GoalBarAnimation)
      : 'shimmer';
    return {
      skin: validSkin,
      animation: validAnim,
      caption: typeof p.caption === 'string' && p.caption.trim() ? p.caption.slice(0, 80) : DEFAULT_GOAL_BAR_CFG.caption,
      compact: Boolean(p.compact),
      visible: typeof p.visible === 'boolean' ? p.visible : true,
    };
  } catch {
    return DEFAULT_GOAL_BAR_CFG;
  }
}

export function saveGoalBarConfig(cfg: GoalBarConfig): void {
  try {
    localStorage.setItem(GOAL_BAR_KEY, JSON.stringify(cfg));
  } catch {
    // ignore quota
  }
}

export type AutoTimerStatus = 'running' | 'idle-paused' | 'manual-paused' | 'ready';

interface StudyGoalBarProps {
  todayMinutes: number;
  /** Extra live seconds accumulated in the current minute for smooth ticking fill */
  extraSeconds?: number;
  dailyGoalMinutes: number;
  onChangeGoalMinutes: (mins: number) => void;
  config: GoalBarConfig;
  onChangeConfig: (next: GoalBarConfig) => void;
  onOpenAnalytics: () => void;
  /** Optional live auto-timer controls (wired in StudioView) */
  autoTimerStatus?: AutoTimerStatus;
  idleSecondsLeft?: number;
  onToggleTimer?: () => void;
  compactWidth?: boolean;
  /** Library variant sits nicely in the opening page flow */
  variant?: 'studio' | 'library';
}

export const StudyGoalBar: React.FC<StudyGoalBarProps> = ({
  todayMinutes,
  extraSeconds = 0,
  dailyGoalMinutes,
  onChangeGoalMinutes,
  config,
  onChangeConfig,
  onOpenAnalytics,
  autoTimerStatus,
  idleSecondsLeft,
  onToggleTimer,
  compactWidth = false,
  variant = 'studio',
}) => {
  const [showCustomize, setShowCustomize] = useState(false);
  const [goalHoursDraft, setGoalHoursDraft] = useState(String(Math.floor(dailyGoalMinutes / 60)));
  const [goalMinsDraft, setGoalMinsDraft] = useState(String(dailyGoalMinutes % 60));

  useEffect(() => {
    setGoalHoursDraft(String(Math.floor(dailyGoalMinutes / 60)));
    setGoalMinsDraft(String(dailyGoalMinutes % 60));
  }, [dailyGoalMinutes]);

  if (!config.visible && variant === 'studio') return null;

  const skin = GOAL_BAR_SKINS.find((s) => s.id === config.skin) || GOAL_BAR_SKINS[0];
  const totalStudiedSec = Math.max(0, todayMinutes * 60 + extraSeconds);
  const goalSec = Math.max(300, Math.min(86400, dailyGoalMinutes * 60));
  const rawPct = (totalStudiedSec / goalSec) * 100;
  const pct = Math.min(100, rawPct);
  const pctDisplay = pct >= 10 || pct === 0 ? `${Math.round(pct)}%` : `${pct.toFixed(1)}%`;
  const remainingSec = Math.max(0, goalSec - totalStudiedSec);
  const animClass =
    config.animation === 'shimmer'
      ? 'goal-anim-shimmer'
      : config.animation === 'wave'
      ? 'goal-anim-wave'
      : config.animation === 'glow'
      ? 'goal-anim-glow'
      : '';
  const shouldAnimate = config.animation !== 'none' && (autoTimerStatus === 'running' || variant === 'library') && pct > 0;

  const applyCustomGoal = () => {
    const h = Math.max(0, Math.min(24, Number.parseInt(goalHoursDraft, 10) || 0));
    const m = Math.max(0, Math.min(59, Number.parseInt(goalMinsDraft, 10) || 0));
    const total = Math.max(5, Math.min(1440, h * 60 + (h === 24 ? 0 : m)));
    onChangeGoalMinutes(total);
  };

  const timerStatusText =
    autoTimerStatus === 'running'
      ? idleSecondsLeft !== undefined && idleSecondsLeft <= 120
        ? `Active · pauses in ${formatStudyClock(idleSecondsLeft)}`
        : 'Active · auto-tracking'
      : autoTimerStatus === 'idle-paused'
      ? 'Paused after 5m idle · write to resume'
      : autoTimerStatus === 'manual-paused'
      ? 'Paused · write or press play'
      : 'Starts when you write';

  const wrapperCls =
    variant === 'library'
      ? 'rounded-2xl bg-white/90 dark:bg-[#1A1429]/90 border border-violet-200/70 dark:border-violet-800/60 shadow-sm px-4 py-3 relative'
      : 'shrink-0 bg-white/95 dark:bg-[#171226]/95 border-b border-violet-100 dark:border-violet-900/60 px-3 relative z-40';

  return (
    <div className={wrapperCls}>
      {config.compact && variant === 'studio' ? (
        <div className="flex items-center gap-2 py-1">
          <div className={`flex-1 h-1.5 rounded-full overflow-hidden ${skin.trackClass}`}>
            <div
              className={`h-full rounded-full relative overflow-hidden transition-[width] duration-300 ${skin.fillClass} ${
                shouldAnimate ? animClass : ''
              }`}
              style={{ width: `${pct > 0 ? Math.max(1.2, pct) : 0}%` }}
            />
          </div>
          <span className="font-mono text-[10px] tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
            {formatStudyClock(totalStudiedSec)} / {formatStudyDuration(dailyGoalMinutes)} · {pctDisplay}
          </span>
          <button
            type="button"
            onClick={() => onChangeConfig({ ...config, compact: false })}
            className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 shrink-0"
            title="Expand goal bar"
            aria-label="Expand goal bar"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className={`flex flex-col gap-1.5 ${variant === 'studio' ? 'py-1.5' : ''}`}>
          {/* Top info line */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0 text-[11px]">
              <Target className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[180px] sm:max-w-xs">
                {config.caption || 'Daily focus target'}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600 hidden sm:inline">
                ·
              </span>
              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                {formatStudyClock(totalStudiedSec)} / {formatStudyDuration(dailyGoalMinutes)}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600 hidden md:inline">
                ·
              </span>
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 hidden md:inline">
                {pct >= 100 ? 'Goal reached' : `${formatStudyDuration(Math.ceil(remainingSec / 60))} left`}
              </span>
              {autoTimerStatus && !compactWidth && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600 hidden lg:inline">
                    ·
                  </span>
                  <span
                    className={`hidden lg:inline whitespace-nowrap text-[11px] font-medium ${
                      autoTimerStatus === 'running'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : autoTimerStatus === 'idle-paused'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {timerStatusText}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0 text-[11px]">
              <span className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200 mr-1">
                {pctDisplay}
              </span>
              {onToggleTimer && (
                <button
                  type="button"
                  onClick={onToggleTimer}
                  title={autoTimerStatus === 'running' ? 'Pause study timer' : 'Start study timer'}
                  aria-label={autoTimerStatus === 'running' ? 'Pause study timer' : 'Start study timer'}
                  className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                >
                  {autoTimerStatus === 'running' ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={onOpenAnalytics}
                title="Open study analytics chart"
                aria-label="Open study analytics chart"
                className="px-2 py-0.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium flex items-center gap-1 whitespace-nowrap"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Analytics</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCustomize((s) => !s)}
                title="Customize goal bar skin, animation, caption & hours"
                aria-label="Customize goal bar"
                className={`p-1 rounded-md transition-colors ${
                  showCustomize
                    ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
              {variant === 'studio' && (
                <button
                  type="button"
                  onClick={() => onChangeConfig({ ...config, compact: true })}
                  title="Minimize goal bar to thin strip"
                  aria-label="Minimize goal bar"
                  className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Progress Track */}
          <div className={`w-full h-2.5 rounded-full overflow-hidden ${skin.trackClass}`}>
            <div
              className={`h-full rounded-full relative overflow-hidden transition-[width] duration-300 ease-out ${skin.fillClass} ${
                shouldAnimate ? animClass : ''
              }`}
              style={{ width: `${pct > 0 ? Math.max(1.2, pct) : 0}%` }}
            />
          </div>

          {/* Compact timer readout on portrait / narrow screens */}
          {autoTimerStatus && compactWidth && (
            <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
              <span
                className={
                  autoTimerStatus === 'running'
                    ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                    : autoTimerStatus === 'idle-paused'
                    ? 'text-amber-700 dark:text-amber-400 font-medium'
                    : ''
                }
              >
                {timerStatusText}
              </span>
              <span className="font-mono tabular-nums">
                {pct >= 100 ? 'Complete' : `${formatStudyDuration(Math.ceil(remainingSec / 60))} remaining`}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Goal Bar Customizer Popover */}
      {showCustomize && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="absolute right-2 top-full mt-1.5 w-[min(320px,calc(100vw-16px))] p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl z-50 text-xs space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">Goal Bar Settings</span>
            <button
              type="button"
              onClick={() => setShowCustomize(false)}
              className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              aria-label="Close goal bar settings"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Custom Goal Target (up to 24h) */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Today&apos;s target (5m – 24h)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                max={24}
                value={goalHoursDraft}
                onChange={(e) => setGoalHoursDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && applyCustomGoal()}
                aria-label="Goal hours"
                className="w-16 px-2 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono text-center tabular-nums"
              />
              <span className="text-slate-500">h</span>
              <input
                type="number"
                min={0}
                max={59}
                value={goalMinsDraft}
                onChange={(e) => setGoalMinsDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && applyCustomGoal()}
                aria-label="Goal minutes"
                className="w-16 px-2 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono text-center tabular-nums"
              />
              <span className="text-slate-500">m</span>
              <button
                type="button"
                onClick={applyCustomGoal}
                className="ml-auto px-3 py-1.5 rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium whitespace-nowrap"
              >
                Set
              </button>
            </div>
            <div className="grid grid-cols-6 gap-1 pt-0.5">
              {QUICK_GOAL_PRESETS.map((p) => (
                <button
                  key={p.mins}
                  type="button"
                  onClick={() => onChangeGoalMinutes(p.mins)}
                  className={`py-1 rounded-md border font-mono text-[10px] font-medium transition-colors ${
                    dailyGoalMinutes === p.mins
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Custom Caption */}
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Custom caption
            </label>
            <input
              type="text"
              maxLength={80}
              value={config.caption}
              onChange={(e) => onChangeConfig({ ...config, caption: e.target.value })}
              placeholder="e.g. Study 24 hours today"
              className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs outline-none focus:ring-2 focus:ring-blue-500/30"
            />
          </div>

          {/* Custom Skins */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">Skin</span>
            <div className="grid grid-cols-3 gap-1.5">
              {GOAL_BAR_SKINS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onChangeConfig({ ...config, skin: s.id })}
                  className={`p-1.5 rounded-md border text-left space-y-1 transition-colors ${
                    config.skin === s.id
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="h-2 rounded-full w-full" style={{ background: s.swatch }} />
                  <div className="text-[10px] font-medium text-slate-700 dark:text-slate-200">{s.label}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Custom Animation */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">Animation</span>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {GOAL_BAR_ANIMS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onChangeConfig({ ...config, animation: a.id })}
                  className={`py-1 rounded-md text-[10px] font-medium transition-colors ${
                    config.animation === a.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>

          {variant === 'studio' && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px]">
              <button
                type="button"
                onClick={() => {
                  onChangeConfig({ ...config, compact: !config.compact });
                  setShowCustomize(false);
                }}
                className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium"
              >
                {config.compact ? 'Expand bar' : 'Minimize bar'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeConfig({ ...config, visible: false });
                  setShowCustomize(false);
                }}
                className="text-rose-600 dark:text-rose-400 hover:underline font-medium"
              >
                Hide bar
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
