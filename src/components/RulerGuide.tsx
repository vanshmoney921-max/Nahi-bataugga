import React, { useEffect, useRef } from 'react';
import { GripVertical, RotateCw, X } from 'lucide-react';
import type { RulerState } from '../types/folio';

interface RulerGuideProps {
  ruler: RulerState;
  zoom: number;
  onChange: (next: RulerState) => void;
}

const MIN_LENGTH = 220;
const MAX_LENGTH = 900;
const DEFAULT_LENGTH = 540;

export const RulerGuide: React.FC<RulerGuideProps> = ({ ruler, zoom, onChange }) => {
  const rulerElRef = useRef<HTMLDivElement | null>(null);
  const rulerRef = useRef(ruler);
  rulerRef.current = ruler;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  if (!ruler.visible) return null;

  const length = Math.max(MIN_LENGTH, Math.min(MAX_LENGTH, ruler.length ?? DEFAULT_LENGTH));
  const tickCount = Math.max(11, Math.round(length / 20));

  const startDrag = (
    e: React.PointerEvent,
    mode: 'move' | 'rotate' | 'resize-left' | 'resize-right'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    cleanupRef.current?.();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const init = rulerRef.current;
    const origX = init.x;
    const origY = init.y;
    const origAngle = init.angleDeg;
    const origLen = Math.max(MIN_LENGTH, Math.min(MAX_LENGTH, init.length ?? DEFAULT_LENGTH));
    const pointerId = e.pointerId;

    // For natural 1:1 rotation around ruler center
    const rect = rulerElRef.current?.getBoundingClientRect();
    const centerX = rect ? rect.left + rect.width / 2 : startClientX;
    const centerY = rect ? rect.top + rect.height / 2 : startClientY;
    const startPointerAngle = (Math.atan2(startClientY - centerY, startClientX - centerX) * 180) / Math.PI;

    const rad = (origAngle * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      ev.preventDefault();
      ev.stopPropagation();
      const z = Math.max(0.25, zoomRef.current);

      if (mode === 'move') {
        const dx = (ev.clientX - startClientX) / z;
        const dy = (ev.clientY - startClientY) / z;
        onChangeRef.current({
          ...rulerRef.current,
          x: origX + dx,
          y: origY + dy,
        });
      } else if (mode === 'rotate') {
        const curAngle = (Math.atan2(ev.clientY - centerY, ev.clientX - centerX) * 180) / Math.PI;
        let nextAngle = Math.round(origAngle + (curAngle - startPointerAngle));
        // Normalize to -180..180
        while (nextAngle > 180) nextAngle -= 360;
        while (nextAngle < -180) nextAngle += 360;
        // Soft snap to common drafting angles
        for (const snap of [-180, -135, -90, -45, 0, 45, 90, 135, 180]) {
          if (Math.abs(nextAngle - snap) <= 3) {
            nextAngle = snap === -180 ? 180 : snap;
            break;
          }
        }
        onChangeRef.current({ ...rulerRef.current, angleDeg: nextAngle });
      } else {
        // Project drag delta along the ruler's rotated axis so resizing feels exact at any angle
        const dx = (ev.clientX - startClientX) / z;
        const dy = (ev.clientY - startClientY) / z;
        const along = dx * cosA + dy * sinA;
        const delta = mode === 'resize-right' ? along : -along;
        const nextLen = Math.max(MIN_LENGTH, Math.min(MAX_LENGTH, Math.round(origLen + delta)));
        const actualDelta = nextLen - origLen;
        const shift = (mode === 'resize-right' ? actualDelta : -actualDelta) * 0.5;
        onChangeRef.current({
          ...rulerRef.current,
          length: nextLen,
          x: origX + shift * cosA,
          y: origY + shift * sinA,
        });
      }
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove, { capture: true });
      window.removeEventListener('pointerup', onUp, { capture: true });
      window.removeEventListener('pointercancel', onUp, { capture: true });
      cleanupRef.current = null;
    };

    cleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove, { capture: true, passive: false });
    window.addEventListener('pointerup', onUp, { capture: true });
    window.addEventListener('pointercancel', onUp, { capture: true });
  };

  return (
    <div
      ref={rulerElRef}
      style={{
        left: `${ruler.x}px`,
        top: `${ruler.y}px`,
        width: `${length}px`,
        height: '54px',
        transform: `translate(-50%, -50%) rotate(${ruler.angleDeg}deg)`,
        touchAction: 'none',
      }}
      onPointerDown={(e) => startDrag(e, 'move')}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      className="absolute z-40 select-none pointer-events-auto cursor-grab active:cursor-grabbing rounded-sm bg-white/95 dark:bg-slate-800/95 border border-slate-400 dark:border-slate-500 shadow-lg flex items-center justify-between px-3"
    >
      {/* Left resize handle */}
      <button
        type="button"
        onPointerDown={(e) => startDrag(e, 'resize-left')}
        onClick={(e) => e.stopPropagation()}
        style={{ touchAction: 'none' }}
        title="Drag to resize ruler length"
        aria-label="Resize ruler from left"
        className="absolute -left-2 top-1 bottom-1 w-4 flex items-center justify-center rounded-sm bg-slate-200/90 dark:bg-slate-700/90 hover:bg-blue-500 hover:text-white text-slate-600 dark:text-slate-300 cursor-ew-resize transition-colors shadow-sm"
      >
        <GripVertical className="w-3 h-3 pointer-events-none" />
      </button>

      {/* Top & bottom ruler tick marks */}
      <div className="pointer-events-none absolute inset-x-4 top-0 h-3 flex items-start justify-between">
        {Array.from({ length: tickCount }).map((_, i) => (
          <div
            key={`t-${i}`}
            className={`w-px bg-slate-600/75 dark:bg-slate-300/75 ${i % 5 === 0 ? 'h-3' : 'h-1.5'}`}
          />
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-4 bottom-0 h-3 flex items-end justify-between">
        {Array.from({ length: tickCount }).map((_, i) => (
          <div
            key={`b-${i}`}
            className={`w-px bg-slate-600/75 dark:bg-slate-300/75 ${i % 5 === 0 ? 'h-3' : 'h-1.5'}`}
          />
        ))}
      </div>

      <span className="font-mono text-xs font-medium text-slate-700 dark:text-slate-200 tabular-nums pointer-events-none pl-2">
        {ruler.angleDeg}° · {Math.round(length)}px
      </span>

      <div className="flex items-center gap-1 z-10 pr-2">
        <button
          type="button"
          onPointerDown={(e) => startDrag(e, 'rotate')}
          onClick={(e) => e.stopPropagation()}
          style={{ touchAction: 'none' }}
          title="Drag to rotate ruler freely"
          aria-label="Rotate ruler"
          className="p-1.5 rounded hover:bg-blue-100 dark:hover:bg-blue-900/50 text-slate-700 dark:text-slate-200 cursor-grab active:cursor-grabbing"
        >
          <RotateCw className="w-3.5 h-3.5 pointer-events-none" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onChange({ ...ruler, visible: false });
          }}
          title="Hide ruler"
          aria-label="Hide ruler"
          className="p-1.5 rounded hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
        >
          <X className="w-3.5 h-3.5 pointer-events-none" />
        </button>
      </div>

      {/* Right resize handle */}
      <button
        type="button"
        onPointerDown={(e) => startDrag(e, 'resize-right')}
        onClick={(e) => e.stopPropagation()}
        style={{ touchAction: 'none' }}
        title="Drag to resize ruler length"
        aria-label="Resize ruler from right"
        className="absolute -right-2 top-1 bottom-1 w-4 flex items-center justify-center rounded-sm bg-slate-200/90 dark:bg-slate-700/90 hover:bg-blue-500 hover:text-white text-slate-600 dark:text-slate-300 cursor-ew-resize transition-colors shadow-sm"
      >
        <GripVertical className="w-3 h-3 pointer-events-none" />
      </button>
    </div>
  );
};
