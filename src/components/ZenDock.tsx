import React, { useEffect, useState } from 'react';
import {
  Calculator,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Eye,
  Highlighter,
  Minimize2,
  Minus,
  Moon,
  Pause,
  PenTool,
  Play,
  Plus,
  Radio,
  Redo2,
  SlidersHorizontal,
  StickyNote,
  Sun,
  Undo2,
  Volume2,
} from 'lucide-react';
import type { LaserConfig, ToolType } from '../types/folio';
import { LaserPopover } from './ToolPopovers';
import {
  AMBIENT_OPTIONS,
  getAmbientLabel,
  isCustomAmbient,
  type AmbientKind,
} from '../utils/ambientSound';
import { listCustomSongs, type CustomSong } from '../utils/customAudioLibrary';

export type ZenFeatureId =
  | 'laser'
  | 'timer'
  | 'sound'
  | 'pen'
  | 'pageNav'
  | 'zoom'
  | 'undo'
  | 'sticky'
  | 'calc'
  | 'dark'
  | 'dim';

export const ZEN_FEATURE_CATALOG: Array<{ id: ZenFeatureId; label: string; group: 'core' | 'extra'; desc: string }> = [
  { id: 'laser', label: 'Laser Pointer', group: 'core', desc: 'Toggle laser pointer directly in Zen' },
  { id: 'pen', label: 'Pen / Eraser', group: 'core', desc: 'Quick pen, highlighter & eraser' },
  { id: 'timer', label: 'Focus Timer', group: 'core', desc: 'Live Pomodoro clock & start/pause' },
  { id: 'sound', label: 'Ambient Sound', group: 'core', desc: 'Rain, Ocean, Warm Pad & Breeze' },
  { id: 'pageNav', label: 'Page Switch', group: 'core', desc: 'Jump previous & next pages' },
  { id: 'zoom', label: 'Zoom Controls', group: 'core', desc: 'Zoom in, out & reset' },
  { id: 'undo', label: 'Undo / Redo', group: 'extra', desc: 'Quick stroke undo & redo' },
  { id: 'sticky', label: 'Sticky Note', group: 'extra', desc: 'Drop a quick note in Zen' },
  { id: 'calc', label: 'Calculator', group: 'extra', desc: 'Open floating scientific calc' },
  { id: 'dark', label: 'Night Theme', group: 'extra', desc: 'Toggle dark/light interface' },
  { id: 'dim', label: 'Eye Comfort', group: 'extra', desc: 'Warm low-glare reading tint' },
];

export const DEFAULT_ZEN_FEATURES: ZenFeatureId[] = [];

interface ZenDockProps {
  enabledFeatures: ZenFeatureId[];
  onToggleFeature: (id: ZenFeatureId) => void;
  onSelectAllFeatures?: () => void;
  onResetFeatures: () => void;
  laserColor?: string;
  laserConfig?: LaserConfig;
  onLaserConfigChange?: (next: LaserConfig) => void;
  // Timer sync
  timerSeconds: number;
  timerRunning: boolean;
  onToggleTimer: () => void;
  // Sound sync
  ambientKind: AmbientKind;
  ambientVolume: number;
  onAmbientChange: (kind: AmbientKind) => void;
  onVolumeChange: (vol: number) => void;
  onOpenMusicLibrary?: () => void;
  // Tool sync
  activeTool: ToolType;
  onSelectTool: (t: ToolType) => void;
  // Page / Zoom
  currentPage: number;
  pageCount: number;
  onJumpPage: (n: number) => void;
  zoom: number;
  onZoomChange: (z: number) => void;
  // Extras
  onUndo: () => void;
  onRedo: () => void;
  onAddSticky: () => void;
  onToggleCalc: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
  warmDim: boolean;
  onToggleWarmDim: () => void;
  onExitZen: () => void;
}

export const ZenDock: React.FC<ZenDockProps> = ({
  enabledFeatures,
  onToggleFeature,
  onSelectAllFeatures,
  onResetFeatures,
  laserColor = '#ef4444',
  laserConfig,
  onLaserConfigChange,
  timerSeconds,
  timerRunning,
  onToggleTimer,
  ambientKind,
  ambientVolume,
  onAmbientChange,
  onVolumeChange,
  onOpenMusicLibrary,
  activeTool,
  onSelectTool,
  currentPage,
  pageCount,
  onJumpPage,
  zoom,
  onZoomChange,
  onUndo,
  onRedo,
  onAddSticky,
  onToggleCalc,
  darkMode,
  onToggleDark,
  warmDim,
  onToggleWarmDim,
  onExitZen,
}) => {
  const [showConfig, setShowConfig] = useState(false);
  const [showSoundPop, setShowSoundPop] = useState(false);
  const [showLaserPop, setShowLaserPop] = useState(false);
  const [customSongs, setCustomSongs] = useState<CustomSong[]>(() => listCustomSongs());
  const has = (id: ZenFeatureId) => enabledFeatures.includes(id);

  useEffect(() => {
    const refresh = () => setCustomSongs(listCustomSongs());
    window.addEventListener('bookit:songs-changed', refresh);
    return () => window.removeEventListener('bookit:songs-changed', refresh);
  }, []);

  const mins = Math.floor(timerSeconds / 60);
  const secs = timerSeconds % 60;
  const currentSound = isCustomAmbient(ambientKind)
    ? { emoji: '🎵', label: getAmbientLabel(ambientKind) }
    : AMBIENT_OPTIONS.find((o) => o.id === ambientKind) || AMBIENT_OPTIONS[0];

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 max-w-[96vw]">
      {/* Customize Zen Features Popover */}
      {showConfig && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="w-72 p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl text-xs space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-slate-900 dark:text-slate-100">
              Select Zen Tools ({enabledFeatures.length}/{ZEN_FEATURE_CATALOG.length})
            </span>
            <div className="flex items-center gap-2">
              {onSelectAllFeatures && (
                <button
                  type="button"
                  onClick={onSelectAllFeatures}
                  className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  All
                </button>
              )}
              <button
                type="button"
                onClick={onResetFeatures}
                className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 hover:underline"
              >
                Clear
              </button>
            </div>
          </div>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 -mt-1">
            Manually pick the tools you want in Zen Mode. Choices save automatically.
          </p>
          <div className="space-y-1 max-h-64 overflow-y-auto pr-1">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 pt-0.5">
              Core Tools
            </div>
            {ZEN_FEATURE_CATALOG.filter((f) => f.group === 'core').map((f) => (
              <label
                key={f.id}
                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <div>
                  <div className="font-medium text-slate-800 dark:text-slate-100">{f.label}</div>
                  <div className="text-[10px] text-slate-500">{f.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={has(f.id)}
                  onChange={() => onToggleFeature(f.id)}
                  className="accent-blue-600 w-4 h-4 shrink-0"
                />
              </label>
            ))}
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 pt-2">
              5 Smart Extras
            </div>
            {ZEN_FEATURE_CATALOG.filter((f) => f.group === 'extra').map((f) => (
              <label
                key={f.id}
                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <div>
                  <div className="font-medium text-slate-800 dark:text-slate-100">{f.label}</div>
                  <div className="text-[10px] text-slate-500">{f.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={has(f.id)}
                  onChange={() => onToggleFeature(f.id)}
                  className="accent-emerald-600 w-4 h-4 shrink-0"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Full Laser Options Popover (identical to outside Zen Mode) */}
      {showLaserPop && laserConfig && onLaserConfigChange && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="max-h-[70vh] overflow-y-auto rounded-xl shadow-2xl"
        >
          <LaserPopover
            config={laserConfig}
            onChange={onLaserConfigChange}
            onClose={() => setShowLaserPop(false)}
          />
        </div>
      )}

      {/* Smooth Sound & Custom Song Picker Popover */}
      {showSoundPop && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="w-72 p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl text-xs space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
              {ambientKind === 'off' ? 'Zen Music & Sounds' : currentSound.label}
            </span>
            {onOpenMusicLibrary && (
              <button
                type="button"
                onClick={() => {
                  setShowSoundPop(false);
                  onOpenMusicLibrary();
                }}
                className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline shrink-0"
              >
                + Upload Song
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
                className={`py-1.5 px-1.5 rounded-lg text-[10px] font-medium border flex items-center justify-center gap-1 transition-colors ${
                  ambientKind === opt.id
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-800 dark:text-emerald-300'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>{opt.emoji}</span>
                <span>{opt.short}</span>
              </button>
            ))}
          </div>
          {customSongs.length > 0 && (
            <select
              value={isCustomAmbient(ambientKind) ? ambientKind : ''}
              onChange={(e) => {
                if (e.target.value) onAmbientChange(e.target.value as AmbientKind);
              }}
              className="w-full px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-800 dark:text-slate-100"
            >
              <option value="">Choose uploaded song ({customSongs.length})...</option>
              {customSongs.map((s) => (
                <option key={s.id} value={`custom:${s.id}`}>
                  ♪ {s.name}
                </option>
              ))}
            </select>
          )}
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={ambientVolume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              className="flex-1 h-1.5 accent-emerald-600"
            />
            <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400 w-8 text-right">
              {Math.round(ambientVolume * 100)}%
            </span>
          </div>
        </div>
      )}

      {/* Main Floating Zen Dock */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="flex items-center gap-1 px-2 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-x-auto max-w-[96vw] text-xs"
      >
        {has('timer') && (
          <button
            type="button"
            onClick={onToggleTimer}
            className={`px-2.5 py-1 rounded-full font-mono font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              timerRunning
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
            }`}
            title="Start/Pause focus timer"
          >
            {timerRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
          </button>
        )}

        {has('sound') && (
          <button
            type="button"
            onClick={() => {
              setShowSoundPop((s) => !s);
              setShowConfig(false);
              setShowLaserPop(false);
            }}
            className={`px-2.5 py-1 rounded-full font-medium flex items-center gap-1 whitespace-nowrap shrink-0 ${
              ambientKind !== 'off'
                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
            title="Smooth ambient sound"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>{currentSound.emoji}</span>
          </button>
        )}

        {has('laser') && (
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => onSelectTool(activeTool === 'laser' ? 'fountain' : 'laser')}
              className={`px-2 py-1 rounded-full font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                activeTool === 'laser'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-rose-50 dark:hover:bg-rose-950/50'
              }`}
              title="Toggle Laser Pointer (L)"
            >
              <Radio className="w-3.5 h-3.5" />
              <span
                className="w-2 h-2 rounded-full border border-white/60 shrink-0"
                style={{ backgroundColor: activeTool === 'laser' ? '#FFFFFF' : laserColor }}
              />
            </button>
            {laserConfig && onLaserConfigChange && (
              <button
                type="button"
                onClick={() => {
                  setShowLaserPop((p) => !p);
                  setShowSoundPop(false);
                  setShowConfig(false);
                }}
                className={`px-2 py-1 rounded-full text-[10px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  showLaserPop
                    ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title="Laser Options (mode, color, glow, hold wipe)"
              >
                Laser Opts
              </button>
            )}
          </div>
        )}

        {has('pen') && (
          <div className="flex items-center gap-0.5 pl-1 border-l border-slate-200 dark:border-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => onSelectTool('fountain')}
              className={`p-1.5 rounded-full ${
                activeTool === 'fountain' || activeTool === 'ballpoint' || activeTool === 'brush'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Pen"
            >
              <PenTool className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSelectTool('highlighter')}
              className={`p-1.5 rounded-full ${
                activeTool === 'highlighter'
                  ? 'bg-amber-400 text-slate-900'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Highlighter"
            >
              <Highlighter className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSelectTool('eraser')}
              className={`p-1.5 rounded-full ${
                activeTool === 'eraser'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Eraser"
            >
              <Eraser className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {has('undo') && (
          <div className="flex items-center gap-0.5 pl-1 border-l border-slate-200 dark:border-slate-700 shrink-0">
            <button
              type="button"
              onClick={onUndo}
              className="p-1.5 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Undo"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              className="p-1.5 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Redo"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {has('pageNav') && (
          <div className="flex items-center gap-0.5 pl-1 border-l border-slate-200 dark:border-slate-700 shrink-0">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => onJumpPage(Math.max(1, currentPage - 1))}
              className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-[11px] font-semibold px-1 tabular-nums text-slate-700 dark:text-slate-200">
              {currentPage}/{pageCount}
            </span>
            <button
              type="button"
              disabled={currentPage >= pageCount}
              onClick={() => onJumpPage(Math.min(pageCount, currentPage + 1))}
              className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {has('zoom') && (
          <div className="flex items-center gap-0.5 pl-1 border-l border-slate-200 dark:border-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => onZoomChange(Math.max(0.4, Math.round((zoom - 0.1) * 100) / 100))}
              className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Zoom out"
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onZoomChange(1)}
              className="font-mono text-[11px] w-10 text-center text-slate-700 dark:text-slate-200"
              title="Reset zoom"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => onZoomChange(Math.min(2.2, Math.round((zoom + 0.1) * 100) / 100))}
              className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Zoom in"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        )}

        {has('sticky') && (
          <button
            type="button"
            onClick={onAddSticky}
            className="p-1.5 rounded-full text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/50 shrink-0"
            title="Drop sticky note"
          >
            <StickyNote className="w-3.5 h-3.5" />
          </button>
        )}

        {has('calc') && (
          <button
            type="button"
            onClick={onToggleCalc}
            className="p-1.5 rounded-full text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 shrink-0"
            title="Toggle calculator"
          >
            <Calculator className="w-3.5 h-3.5" />
          </button>
        )}

        {has('dark') && (
          <button
            type="button"
            onClick={onToggleDark}
            className="p-1.5 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            title="Toggle dark mode"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        )}

        {has('dim') && (
          <button
            type="button"
            onClick={onToggleWarmDim}
            className={`p-1.5 rounded-full shrink-0 ${
              warmDim
                ? 'bg-amber-200 text-amber-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Toggle warm reading eye-comfort tint"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
        )}

        {enabledFeatures.length > 0 && (
          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />
        )}

        <button
          type="button"
          onClick={() => {
            setShowConfig((c) => !c);
            setShowSoundPop(false);
            setShowLaserPop(false);
          }}
          className={`px-2 py-1 rounded-full font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 ${
            showConfig || enabledFeatures.length === 0
              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
          title="Manually select which tools appear in Zen Mode"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          {enabledFeatures.length === 0 && <span>Select Tools</span>}
        </button>

        <button
          type="button"
          onClick={onExitZen}
          className="px-2.5 py-1 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
          title="Exit Zen Mode (F)"
        >
          <Minimize2 className="w-3 h-3" />
          Exit
        </button>
      </div>
    </div>
  );
};
