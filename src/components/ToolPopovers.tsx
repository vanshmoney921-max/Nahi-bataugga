import React from 'react';
import {
  BatteryCharging,
  Bluetooth,
  BluetoothConnected,
  Circle,
  Hand,
  Minus,
  MoveHorizontal,
  MoveUpRight,
  PenTool,
  Redo2,
  Square,
  Triangle,
  X,
} from 'lucide-react';
import type {
  BarrelAction,
  BluetoothStylusState,
  LaserConfig,
  LaserMode,
  PaperColor,
  PaperTemplate,
  PressureCurve,
  ShapeKind,
  StylusConfig,
  ToolSettings,
  TouchBehavior,
} from '../types/folio';
import { PAPER_COLORS, TEMPLATE_LABELS } from '../utils/templates';

const INK_COLORS = ['#0F172A', '#2563EB', '#DC2626', '#059669', '#7C3AED', '#EA580C', '#64748B', '#F8FAFC'];
const HIGHLIGHTER_COLORS = ['#FACC15', '#4ADE80', '#38BDF8', '#FB7185', '#C084FC', '#FB923C'];
const LASER_COLORS = ['#EF4444', '#06B6D4', '#22C55E', '#F59E0B', '#A855F7', '#EC4899'];
const TAPE_COLORS = ['#2563EB', '#0F766E', '#7C3AED', '#BE123C', '#334155', '#D97706'];

export const LaserPopover: React.FC<{
  config: LaserConfig;
  onChange: (next: LaserConfig) => void;
  onClose?: () => void;
}> = ({ config, onChange, onClose }) => {
  const modes: Array<{ id: LaserMode; label: string }> = [
    { id: 'dot', label: 'Dot' },
    { id: 'short-trail', label: 'Quick' },
    { id: 'ribbon', label: 'Ribbon' },
    { id: 'hold', label: 'Hold & Fade' },
  ];

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="w-72 p-4 space-y-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl text-xs select-none"
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">Laser Customizer</span>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-mono text-slate-500 capitalize">{config.mode}</span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              title="Close laser options"
              aria-label="Close laser options"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Live Preview Strip */}
      <div className="h-12 rounded-lg bg-slate-950 relative overflow-hidden flex items-center justify-center">
        {config.mode !== 'dot' && (
          <div
            className="absolute left-5 right-1/2 h-1.5 rounded-full"
            style={{
              background: `linear-gradient(90deg, transparent 0%, ${config.color} 100%)`,
              height: `${Math.max(3, config.size * 0.6)}px`,
              opacity: config.opacity * 0.85,
              boxShadow: config.glow > 0 ? `0 0 ${Math.max(4, config.glow / 5)}px ${config.color}` : 'none',
            }}
          />
        )}
        <div
          className="relative rounded-full flex items-center justify-center"
          style={{
            width: `${Math.max(8, config.size * 1.15)}px`,
            height: `${Math.max(8, config.size * 1.15)}px`,
            backgroundColor: config.color,
            opacity: config.opacity,
            boxShadow: config.glow > 0 ? `0 0 ${Math.max(6, config.glow / 3.5)}px ${config.color}` : 'none',
          }}
        >
          <div
            className="rounded-full bg-white"
            style={{
              width: `${Math.max(3, config.size * 0.5)}px`,
              height: `${Math.max(3, config.size * 0.5)}px`,
            }}
          />
          {config.showRing && (
            <div
              className="absolute rounded-full border pointer-events-none"
              style={{
                width: `${config.size * 2.4 + 8}px`,
                height: `${config.size * 2.4 + 8}px`,
                borderColor: config.color,
                opacity: 0.75,
              }}
            />
          )}
        </div>
      </div>

      {/* Mode */}
      <div className="space-y-1.5">
        <label className="text-slate-500 dark:text-slate-400 font-medium">Beam Mode</label>
        <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChange({ ...config, mode: m.id })}
              className={`py-1.5 px-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                config.mode === m.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Hold Wipe Behavior */}
      {config.mode !== 'dot' && (
        <div className="space-y-1.5">
          <label className="text-slate-500 dark:text-slate-400 font-medium">While Holding</label>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(
              [
                { id: 'wipe', label: 'Wipe while holding' },
                { id: 'keep', label: 'Wait until lift' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange({ ...config, holdBehavior: opt.id })}
                className={`py-1.5 px-1.5 rounded text-[10px] font-medium transition-colors whitespace-nowrap ${
                  (config.holdBehavior ?? 'wipe') === opt.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Colors */}
      <div className="space-y-1.5">
        <label className="text-slate-500 dark:text-slate-400 font-medium">Laser Color</label>
        <div className="flex items-center gap-2">
          {LASER_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onChange({ ...config, color: c })}
              style={{ backgroundColor: c }}
              className={`w-6 h-6 rounded-full transition-transform ${
                config.color.toLowerCase() === c.toLowerCase()
                  ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-105'
                  : 'hover:scale-105'
              }`}
              aria-label={`Laser color ${c}`}
            />
          ))}
          <input
            type="color"
            value={config.color}
            onChange={(e) => onChange({ ...config, color: e.target.value })}
            className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0"
            title="Custom hex color"
          />
        </div>
      </div>

      {/* Core size */}
      <div className="space-y-1">
        <div className="flex justify-between text-slate-600 dark:text-slate-300 tabular-nums">
          <span>Core Size</span>
          <span className="font-mono">{config.size} px</span>
        </div>
        <input
          type="range"
          min={3}
          max={26}
          value={config.size}
          onChange={(e) => onChange({ ...config, size: Number(e.target.value) })}
          className="w-full studio-slider"
        />
      </div>

      {/* Glow intensity */}
      <div className="space-y-1">
        <div className="flex justify-between text-slate-600 dark:text-slate-300 tabular-nums">
          <span>Glow Intensity</span>
          <span className="font-mono">{config.glow}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={config.glow}
          onChange={(e) => onChange({ ...config, glow: Number(e.target.value) })}
          className="w-full studio-slider"
        />
      </div>

      {/* Opacity */}
      <div className="space-y-1">
        <div className="flex justify-between text-slate-600 dark:text-slate-300 tabular-nums">
          <span>Opacity</span>
          <span className="font-mono">{Math.round(config.opacity * 100)}%</span>
        </div>
        <input
          type="range"
          min={30}
          max={100}
          value={Math.round(config.opacity * 100)}
          onChange={(e) => onChange({ ...config, opacity: Number(e.target.value) / 100 })}
          className="w-full studio-slider"
        />
      </div>

      {/* Motion Smoothness */}
      <div className="space-y-1">
        <div className="flex justify-between text-slate-600 dark:text-slate-300 tabular-nums">
          <span>Smoothness</span>
          <span className="font-mono">{config.smoothness ?? 32}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={config.smoothness ?? 32}
          onChange={(e) => onChange({ ...config, smoothness: Number(e.target.value) })}
          className="w-full studio-slider"
        />
      </div>

      {/* Fade Duration */}
      {config.mode !== 'dot' && (
        <div className="space-y-1">
          <div className="flex justify-between text-slate-600 dark:text-slate-300 tabular-nums">
            <span>Fade Duration</span>
            <span className="font-mono">{(config.fadeDurationMs / 1000).toFixed(1)}s</span>
          </div>
          <input
            type="range"
            min={300}
            max={5000}
            step={100}
            value={config.fadeDurationMs}
            onChange={(e) => onChange({ ...config, fadeDurationMs: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>
      )}

      {/* Toggles */}
      <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
        <label className="flex items-center justify-between cursor-pointer text-slate-700 dark:text-slate-200">
          <span>Precision reticle ring</span>
          <input
            type="checkbox"
            checked={config.showRing}
            onChange={(e) => onChange({ ...config, showRing: e.target.checked })}
            className="accent-blue-600 w-4 h-4"
          />
        </label>
        <label className="flex items-center justify-between cursor-pointer text-slate-700 dark:text-slate-200">
          <span>Spotlight page dimming</span>
          <input
            type="checkbox"
            checked={config.spotlight}
            onChange={(e) => onChange({ ...config, spotlight: e.target.checked })}
            className="accent-blue-600 w-4 h-4"
          />
        </label>
        {config.spotlight && (
          <div className="space-y-1 pt-1">
            <div className="flex justify-between text-slate-500 tabular-nums">
              <span>Dim strength</span>
              <span className="font-mono">{Math.round(config.spotlightDim * 100)}%</span>
            </div>
            <input
              type="range"
              min={15}
              max={75}
              value={Math.round(config.spotlightDim * 100)}
              onChange={(e) => onChange({ ...config, spotlightDim: Number(e.target.value) / 100 })}
              className="w-full studio-slider"
            />
          </div>
        )}
      </div>
    </div>
  );
};

export const StylusBluetoothPopover: React.FC<{
  config: StylusConfig;
  btState: BluetoothStylusState;
  onChange: (next: StylusConfig) => void;
  onConnectBT: () => void;
  onDisconnectBT: () => void;
}> = ({ config, btState, onChange, onConnectBT, onDisconnectBT }) => {
  return (
    <div className="w-80 p-4 space-y-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl text-xs">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Stylus & Palm Rejection
        </span>
        <span className="text-[11px] font-medium text-slate-500">
          {config.stylusOnly ? 'Touch Blocked' : 'All Inputs'}
        </span>
      </div>

      {/* Main Stylus-Only Toggle */}
      <label className="flex items-start justify-between gap-3 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 cursor-pointer">
        <div>
          <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <PenTool className="w-3.5 h-3.5 text-blue-600" />
            Stylus-Only Mode
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Blocks finger & palm touches from leaving stray ink marks.
          </div>
        </div>
        <input
          type="checkbox"
          checked={config.stylusOnly}
          onChange={(e) => onChange({ ...config, stylusOnly: e.target.checked })}
          className="accent-blue-600 w-4 h-4 mt-0.5 shrink-0"
        />
      </label>

      {/* Touch behavior when stylus-only */}
      <div className="space-y-1.5">
        <label className="text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5">
          <Hand className="w-3.5 h-3.5" />
          Touch / Finger Behavior
        </label>
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(
            [
              { id: 'pan', label: 'Pan Only' },
              { id: 'ignore', label: 'Ignore All' },
              { id: 'draw', label: 'Allow Draw' },
            ] as Array<{ id: TouchBehavior; label: string }>
          ).map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() =>
                onChange({
                  ...config,
                  touchBehavior: b.id,
                  stylusOnly: b.id !== 'draw',
                })
              }
              className={`py-1.5 rounded text-[11px] font-medium whitespace-nowrap ${
                config.touchBehavior === b.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      {/* Web Bluetooth Pairing */}
      <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <span className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            {btState.connected ? (
              <BluetoothConnected className="w-3.5 h-3.5 text-blue-600" />
            ) : (
              <Bluetooth className="w-3.5 h-3.5 text-slate-500" />
            )}
            Bluetooth Stylus
          </span>
          {btState.connected && btState.batteryLevel !== null && (
            <span className="flex items-center gap-1 font-mono text-[11px] text-emerald-600 dark:text-emerald-400 tabular-nums">
              <BatteryCharging className="w-3.5 h-3.5" />
              {btState.batteryLevel}%
            </span>
          )}
        </div>

        {btState.connected ? (
          <div className="flex items-center justify-between p-2 rounded-md bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800">
            <span className="font-medium text-blue-800 dark:text-blue-200 truncate">
              {btState.deviceName}
            </span>
            <button
              type="button"
              onClick={onDisconnectBT}
              className="text-[11px] text-rose-600 hover:underline font-medium shrink-0"
            >
              Disconnect
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={btState.connecting}
            onClick={onConnectBT}
            className="w-full py-2 px-3 rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50 font-medium flex items-center justify-center gap-2"
          >
            <Bluetooth className="w-3.5 h-3.5" />
            {btState.connecting ? 'Scanning Bluetooth...' : 'Pair Bluetooth Stylus'}
          </button>
        )}

        {btState.error && (
          <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-snug">{btState.error}</p>
        )}
        {btState.lastEventInfo && (
          <p className="text-[11px] font-mono text-slate-500 tabular-nums">{btState.lastEventInfo}</p>
        )}
      </div>

      {/* Pressure, Tilt & Smart Options */}
      <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
        <label className="flex items-center justify-between cursor-pointer text-slate-700 dark:text-slate-200">
          <span>Allow mouse drawing</span>
          <input
            type="checkbox"
            checked={config.allowMouse}
            onChange={(e) => onChange({ ...config, allowMouse: e.target.checked })}
            className="accent-blue-600 w-4 h-4"
          />
        </label>
        <label className="flex items-center justify-between cursor-pointer text-slate-700 dark:text-slate-200">
          <span>Pressure sensitivity</span>
          <input
            type="checkbox"
            checked={config.pressureEnabled}
            onChange={(e) => onChange({ ...config, pressureEnabled: e.target.checked })}
            className="accent-blue-600 w-4 h-4"
          />
        </label>
        {config.pressureEnabled && (
          <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
            {(['soft', 'linear', 'firm'] as PressureCurve[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onChange({ ...config, pressureCurve: c })}
                className={`py-1 rounded text-[11px] font-medium capitalize ${
                  config.pressureCurve === c
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        )}
        <label className="flex items-center justify-between cursor-pointer text-slate-700 dark:text-slate-200">
          <span>Tilt brush shading</span>
          <input
            type="checkbox"
            checked={config.tiltEnabled}
            onChange={(e) => onChange({ ...config, tiltEnabled: e.target.checked })}
            className="accent-blue-600 w-4 h-4"
          />
        </label>
        <label className="flex items-center justify-between cursor-pointer text-slate-700 dark:text-slate-200">
          <span>Hold to snap shapes</span>
          <input
            type="checkbox"
            checked={config.autoShapeSnap}
            onChange={(e) => onChange({ ...config, autoShapeSnap: e.target.checked })}
            className="accent-blue-600 w-4 h-4"
          />
        </label>
        <label className="flex items-center justify-between cursor-pointer text-slate-700 dark:text-slate-200">
          <span>Auto-convert arrows & shapes (offline)</span>
          <input
            type="checkbox"
            checked={Boolean(config.autoConvertShapes)}
            onChange={(e) => onChange({ ...config, autoConvertShapes: e.target.checked })}
            className="accent-blue-600 w-4 h-4"
          />
        </label>
        <label className="flex items-center justify-between cursor-pointer text-slate-700 dark:text-slate-200">
          <span>Two-finger tap undo</span>
          <input
            type="checkbox"
            checked={config.twoFingerUndo}
            onChange={(e) => onChange({ ...config, twoFingerUndo: e.target.checked })}
            className="accent-blue-600 w-4 h-4"
          />
        </label>
        <div className="flex items-center justify-between pt-1">
          <span className="text-slate-600 dark:text-slate-300">Side button action</span>
          <select
            value={config.barrelAction}
            onChange={(e) => onChange({ ...config, barrelAction: e.target.value as BarrelAction })}
            className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs outline-none"
          >
            <option value="eraser">Eraser</option>
            <option value="laser">Laser Pointer</option>
            <option value="lasso">Lasso Select</option>
            <option value="undo">Undo</option>
            <option value="pan">Pan / Scroll</option>
          </select>
        </div>
      </div>
    </div>
  );
};

export const PenPopover: React.FC<{
  settings: ToolSettings;
  isHighlighter?: boolean;
  onChange: (next: ToolSettings) => void;
}> = ({ settings, isHighlighter, onChange }) => {
  const colors = isHighlighter ? HIGHLIGHTER_COLORS : INK_COLORS;
  const activeColor = isHighlighter ? settings.highlighterColor : settings.color;
  const width = isHighlighter ? settings.highlighterWidth : settings.width;
  const opacity = isHighlighter ? settings.highlighterOpacity : settings.opacity;

  return (
    <div className="w-64 p-4 space-y-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl text-xs">
      <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
        {isHighlighter ? 'Highlighter' : 'Ink Settings'}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {colors.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() =>
              onChange(
                isHighlighter ? { ...settings, highlighterColor: c } : { ...settings, color: c }
              )
            }
            style={{ backgroundColor: c }}
            className={`w-6 h-6 rounded-full border border-slate-300 dark:border-slate-600 transition-transform ${
              activeColor.toLowerCase() === c.toLowerCase()
                ? 'ring-2 ring-offset-2 ring-blue-600 scale-105'
                : 'hover:scale-105'
            }`}
          />
        ))}
        <input
          type="color"
          value={activeColor}
          onChange={(e) =>
            onChange(
              isHighlighter
                ? { ...settings, highlighterColor: e.target.value }
                : { ...settings, color: e.target.value }
            )
          }
          className="w-6 h-6 border-0 bg-transparent p-0 cursor-pointer"
          title="Custom color"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between text-slate-600 dark:text-slate-300 tabular-nums">
          <span>Thickness</span>
          <span className="font-mono">{width} px</span>
        </div>
        <input
          type="range"
          min={isHighlighter ? 8 : 1}
          max={isHighlighter ? 44 : 18}
          step={isHighlighter ? 1 : 0.5}
          value={width}
          onChange={(e) =>
            onChange(
              isHighlighter
                ? { ...settings, highlighterWidth: Number(e.target.value) }
                : { ...settings, width: Number(e.target.value) }
            )
          }
          className="w-full studio-slider"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between text-slate-600 dark:text-slate-300 tabular-nums">
          <span>Opacity</span>
          <span className="font-mono">{Math.round(opacity * 100)}%</span>
        </div>
        <input
          type="range"
          min={15}
          max={100}
          value={Math.round(opacity * 100)}
          onChange={(e) =>
            onChange(
              isHighlighter
                ? { ...settings, highlighterOpacity: Number(e.target.value) / 100 }
                : { ...settings, opacity: Number(e.target.value) / 100 }
            )
          }
          className="w-full studio-slider"
        />
      </div>

      {!isHighlighter && (
        <div className="space-y-1 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex justify-between text-slate-600 dark:text-slate-300 tabular-nums">
            <span>Ink Stabilization</span>
            <span className="font-mono">{settings.inkStabilization ?? 0}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={settings.inkStabilization ?? 0}
            onChange={(e) => onChange({ ...settings, inkStabilization: Number(e.target.value) })}
            className="w-full studio-slider"
          />
          <p className="text-[10px] text-slate-400">
            0% keeps exact handwriting · higher gently smooths wobble
          </p>
        </div>
      )}

      {isHighlighter && (
        <label className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800 cursor-pointer text-slate-700 dark:text-slate-200">
          <span>Straight-line lock</span>
          <input
            type="checkbox"
            checked={settings.highlighterStraight}
            onChange={(e) => onChange({ ...settings, highlighterStraight: e.target.checked })}
            className="accent-blue-600 w-4 h-4"
          />
        </label>
      )}

      {/* Editable 3-Slot Quick Color & Size Presets shown right on the toolbar */}
      {(() => {
        const quickColors: [string, string, string] = isHighlighter
          ? settings.quickHlColors || ['#FACC15', '#4ADE80', '#38BDF8']
          : settings.quickInkColors || ['#0F172A', '#2563EB', '#DC2626'];
        const quickSizes: [number, number, number] = isHighlighter
          ? settings.quickHlSizes || [14, 22, 32]
          : settings.quickInkSizes || [1.8, 3.2, 6];
        const minS = isHighlighter ? 8 : 0.8;
        const maxS = isHighlighter ? 44 : 18;

        return (
          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Toolbar 3-Set (tap to edit)
            </div>
            <div className="flex items-center gap-2">
              {quickColors.map((qc, idx) => (
                <label
                  key={`qc-${idx}`}
                  className="flex items-center gap-1 cursor-pointer"
                  title={`Customize quick color ${idx + 1}`}
                >
                  <input
                    type="color"
                    value={qc}
                    onChange={(e) => {
                      const nextColors = [...quickColors] as [string, string, string];
                      nextColors[idx] = e.target.value;
                      onChange(
                        isHighlighter
                          ? { ...settings, quickHlColors: nextColors, highlighterColor: e.target.value }
                          : { ...settings, quickInkColors: nextColors, color: e.target.value }
                      );
                    }}
                    className="w-6 h-6 rounded-full cursor-pointer border border-slate-300 dark:border-slate-600 p-0 bg-transparent"
                  />
                </label>
              ))}
              <div className="flex-1 grid grid-cols-3 gap-1">
                {quickSizes.map((qs, idx) => (
                  <input
                    key={`qs-${idx}`}
                    type="number"
                    min={minS}
                    max={maxS}
                    step={isHighlighter ? 1 : 0.2}
                    value={qs}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isNaN(val)) return;
                      const clamped = Math.max(minS, Math.min(maxS, val));
                      const nextSizes = [...quickSizes] as [number, number, number];
                      nextSizes[idx] = clamped;
                      onChange(
                        isHighlighter
                          ? { ...settings, quickHlSizes: nextSizes, highlighterWidth: clamped }
                          : { ...settings, quickInkSizes: nextSizes, width: clamped }
                      );
                    }}
                    className="w-full px-1 py-0.5 text-center font-mono text-[10px] rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 tabular-nums outline-none"
                    title={`Quick size ${idx + 1} (px)`}
                  />
                ))}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export const EraserPopover: React.FC<{
  settings: ToolSettings;
  onChange: (next: ToolSettings) => void;
  onClearPage: () => void;
}> = ({ settings, onChange, onClearPage }) => (
  <div className="w-60 p-4 space-y-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl text-xs">
    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">Eraser</div>
    <div className="space-y-1">
      <div className="flex justify-between text-slate-600 dark:text-slate-300 tabular-nums">
        <span>Radius</span>
        <span className="font-mono">{settings.eraserSize} px</span>
      </div>
      <input
        type="range"
        min={6}
        max={56}
        value={settings.eraserSize}
        onChange={(e) => onChange({ ...settings, eraserSize: Number(e.target.value) })}
        className="w-full studio-slider"
      />
    </div>
    <label className="flex items-center justify-between cursor-pointer text-slate-700 dark:text-slate-200">
      <span>Erase highlighter only</span>
      <input
        type="checkbox"
        checked={settings.eraserHighlighterOnly}
        onChange={(e) => onChange({ ...settings, eraserHighlighterOnly: e.target.checked })}
        className="accent-blue-600 w-4 h-4"
      />
    </label>
    <button
      type="button"
      onClick={onClearPage}
      className="w-full py-1.5 rounded-md border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-medium"
    >
      Clear all ink on page
    </button>
  </div>
);

export const ShapePopover: React.FC<{
  settings: ToolSettings;
  onChange: (next: ToolSettings) => void;
}> = ({ settings, onChange }) => {
  const shapes: Array<{ kind: ShapeKind; label: string; icon: React.ReactNode }> = [
    { kind: 'line', label: 'Line', icon: <Minus className="w-4 h-4" /> },
    { kind: 'arrow', label: 'Arrow', icon: <MoveUpRight className="w-4 h-4" /> },
    { kind: 'curved-arrow', label: 'Curved', icon: <Redo2 className="w-4 h-4" /> },
    { kind: 'double-arrow', label: '2-Way', icon: <MoveHorizontal className="w-4 h-4" /> },
    { kind: 'rectangle', label: 'Box', icon: <Square className="w-4 h-4" /> },
    { kind: 'ellipse', label: 'Oval', icon: <Circle className="w-4 h-4" /> },
    { kind: 'triangle', label: 'Tri', icon: <Triangle className="w-4 h-4" /> },
  ];
  return (
    <div className="w-72 p-3.5 space-y-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl text-xs">
      <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">Shape & Arrow Tool</div>
      <div className="grid grid-cols-4 gap-1">
        {shapes.map((s) => (
          <button
            key={s.kind}
            type="button"
            onClick={() => onChange({ ...settings, shapeKind: s.kind })}
            className={`flex flex-col items-center gap-1 py-2 rounded-md transition-colors ${
              settings.shapeKind === s.kind
                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 ring-1 ring-blue-500/40'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {s.icon}
            <span className="text-[10px]">{s.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

export const TapePopover: React.FC<{
  settings: ToolSettings;
  onChange: (next: ToolSettings) => void;
}> = ({ settings, onChange }) => (
  <div className="w-64 p-4 space-y-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl text-xs">
    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">Study Tape</div>
    <p className="text-[11px] text-slate-500">
      Drag over terms or answers to cover them. Tap any strip to peel and test your recall.
    </p>
    <div className="flex items-center gap-2">
      {TAPE_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange({ ...settings, tapeColor: c })}
          style={{ backgroundColor: c }}
          className={`w-6 h-6 rounded-full ${
            settings.tapeColor === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white' : ''
          }`}
        />
      ))}
    </div>
    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
      {(['solid', 'stripe', 'dots'] as const).map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => onChange({ ...settings, tapePattern: p })}
          className={`py-1 rounded capitalize font-medium ${
            settings.tapePattern === p
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-500'
          }`}
        >
          {p}
        </button>
      ))}
    </div>
  </div>
);

export const TemplatePopover: React.FC<{
  template: PaperTemplate;
  paperColor: PaperColor;
  onChangeTemplate: (t: PaperTemplate, applyAll: boolean) => void;
  onChangeColor: (c: PaperColor, applyAll: boolean) => void;
}> = ({ template, paperColor, onChangeTemplate, onChangeColor }) => (
  <div className="w-72 p-4 space-y-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl text-xs">
    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">Paper Style</div>
    <div className="grid grid-cols-2 gap-1.5">
      {(Object.keys(TEMPLATE_LABELS) as PaperTemplate[]).map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => onChangeTemplate(t, false)}
          className={`px-2.5 py-2 rounded-md text-left font-medium transition-colors ${
            template === t
              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 ring-1 ring-blue-500/40'
              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
          }`}
        >
          {TEMPLATE_LABELS[t]}
        </button>
      ))}
    </div>
    <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
      <div className="text-slate-500 font-medium">Paper Tone</div>
      <div className="grid grid-cols-2 gap-1.5">
        {(Object.keys(PAPER_COLORS) as PaperColor[]).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onChangeColor(c, true)}
            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-left ${
              paperColor === c
                ? 'border-blue-600 ring-1 ring-blue-500/30 font-semibold'
                : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            <span
              className="w-4 h-4 rounded-sm border border-slate-300 shrink-0"
              style={{ backgroundColor: PAPER_COLORS[c].bg }}
            />
            <span className="truncate">{PAPER_COLORS[c].label}</span>
          </button>
        ))}
      </div>
    </div>
  </div>
);
