import React, { useEffect, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';

interface ReadingFocusBandProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Translucent Reading Focus Band (Line Spotlight)
 * Dims everything above and below a movable horizontal reading window
 * so dense textbooks and PDFs are much easier to scan without losing your line.
 */
export const ReadingFocusBand: React.FC<ReadingFocusBandProps> = ({ open, onClose }) => {
  const [y, setY] = useState(() => (typeof window !== 'undefined' ? Math.round(window.innerHeight * 0.42) : 320));
  const [bandH, setBandH] = useState(92);
  const [dim, setDim] = useState(0.42);
  const [followMouse, setFollowMouse] = useState(true);

  useEffect(() => {
    if (!open || !followMouse) return;
    const onMove = (e: PointerEvent) => {
      if (e.clientY < 96) return;
      setY(e.clientY);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [open, followMouse]);

  if (!open) return null;

  const topEdge = Math.max(0, y - bandH / 2);
  const bottomEdge = Math.max(0, y + bandH / 2);

  return (
    <>
      {/* Top dim mask */}
      <div
        className="pointer-events-none fixed left-0 right-0 top-0 z-30 transition-[background-color] duration-150"
        style={{ height: `${topEdge}px`, backgroundColor: `rgba(15, 23, 42, ${dim})` }}
      />
      {/* Highlight strip border */}
      <div
        className="pointer-events-none fixed left-0 right-0 z-30 border-y-2 border-amber-400/70"
        style={{ top: `${topEdge}px`, height: `${bandH}px` }}
      />
      {/* Bottom dim mask */}
      <div
        className="pointer-events-none fixed left-0 right-0 bottom-0 z-30 transition-[background-color] duration-150"
        style={{ top: `${bottomEdge}px`, backgroundColor: `rgba(15, 23, 42, ${dim})` }}
      />

      {/* Compact Control Pill */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="fixed bottom-4 right-5 z-50 flex items-center gap-2 px-3 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl text-[11px] font-medium text-slate-700 dark:text-slate-200"
      >
        <span className="font-bold text-amber-600 dark:text-amber-400">Focus Band</span>
        <button
          type="button"
          onClick={() => setFollowMouse((f) => !f)}
          className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
            followMouse
              ? 'bg-amber-100 dark:bg-amber-950/60 border-amber-400 text-amber-800 dark:text-amber-200'
              : 'border-slate-300 dark:border-slate-700 text-slate-500'
          }`}
          title="Lock or unlock cursor tracking"
        >
          {followMouse ? 'Follow' : 'Locked'}
        </button>
        <button
          type="button"
          onClick={() => setBandH((h) => Math.max(40, h - 18))}
          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
          title="Narrower band"
        >
          <Minus className="w-3 h-3" />
        </button>
        <span className="font-mono text-[10px] w-7 text-center">{bandH}</span>
        <button
          type="button"
          onClick={() => setBandH((h) => Math.min(260, h + 18))}
          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
          title="Taller band"
        >
          <Plus className="w-3 h-3" />
        </button>
        <input
          type="range"
          min={0.18}
          max={0.72}
          step={0.04}
          value={dim}
          onChange={(e) => setDim(Number(e.target.value))}
          title="Dim intensity"
          className="w-16 h-1.5 accent-amber-500"
        />
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-full hover:bg-rose-100 dark:hover:bg-rose-950/50 text-slate-500 hover:text-rose-600"
          title="Close Reading Focus Band (G)"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </>
  );
};
