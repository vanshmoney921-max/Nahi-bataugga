import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CornerDownLeft, X } from 'lucide-react';
import type { FolioDocument, PageData, Stroke, StrokePoint, StylusConfig, ToolSettings, ToolType } from '../types/folio';
import { drawStroke, mapPressure, simplifyPoints } from '../utils/strokeMath';
import { renderPaperTemplate } from '../utils/templates';

interface ZoomBoxProps {
  doc: FolioDocument;
  page: PageData;
  activeTool: ToolType;
  toolSettings: ToolSettings;
  stylusConfig: StylusConfig;
  onUpdatePage: (next: PageData, pushHistory?: boolean) => void;
  onClose: () => void;
}

/** GoodNotes-style magnified writing box that auto-advances across the line */
export const ZoomBox: React.FC<ZoomBoxProps> = ({
  doc,
  page,
  activeTool,
  toolSettings,
  stylusConfig,
  onUpdatePage,
  onClose,
}) => {
  const [regionX, setRegionX] = useState(48);
  const [regionY, setRegionY] = useState(140);
  const regionW = 320;
  const regionH = 128;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const livePtsRef = useRef<StrokePoint[]>([]);
  const drawingRef = useRef(false);

  const render = (livePoints?: StrokePoint[]) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const scaleX = rect.width / regionW;
    const scaleY = rect.height / regionH;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    ctx.save();
    ctx.scale(scaleX, scaleY);
    ctx.translate(-regionX, -regionY);

    renderPaperTemplate(
      ctx,
      doc.pageWidth,
      doc.pageHeight,
      page.templateOverride || doc.template,
      page.colorOverride || doc.paperColor
    );

    for (const s of page.strokes) {
      drawStroke(ctx, s);
    }

    if (livePoints && livePoints.length > 0) {
      drawStroke(ctx, {
        id: 'zoom-live',
        tool: activeTool === 'highlighter' ? 'highlighter' : activeTool === 'brush' ? 'brush' : activeTool === 'ballpoint' ? 'ballpoint' : 'fountain',
        color: activeTool === 'highlighter' ? toolSettings.highlighterColor : toolSettings.color,
        width: activeTool === 'highlighter' ? toolSettings.highlighterWidth : toolSettings.width,
        opacity: activeTool === 'highlighter' ? toolSettings.highlighterOpacity : toolSettings.opacity,
        points: livePoints,
      });
    }

    ctx.restore();
  };

  useEffect(() => {
    render();
  });

  const toDocCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: regionX + ((e.clientX - rect.left) / rect.width) * regionW,
      y: regionY + ((e.clientY - rect.top) / rect.height) * regionH,
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stylusConfig.stylusOnly && e.pointerType === 'touch') return;
    if (!stylusConfig.allowMouse && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = toDocCoords(e);
    livePtsRef.current = [
      { x, y, p: mapPressure(e.pressure, stylusConfig.pressureCurve, stylusConfig.pressureEnabled), t: performance.now() },
    ];
    render(livePtsRef.current);
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const { x, y } = toDocCoords(e);
    livePtsRef.current.push({
      x,
      y,
      p: mapPressure(e.pressure, stylusConfig.pressureCurve, stylusConfig.pressureEnabled),
      t: performance.now(),
    });
    render(livePtsRef.current);
  };

  const handleUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const pts = simplifyPoints(livePtsRef.current, 0.55);
    livePtsRef.current = [];
    if (pts.length > 0) {
      const stroke: Stroke = {
        id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        tool:
          activeTool === 'highlighter'
            ? 'highlighter'
            : activeTool === 'brush'
            ? 'brush'
            : activeTool === 'ballpoint'
            ? 'ballpoint'
            : 'fountain',
        color: activeTool === 'highlighter' ? toolSettings.highlighterColor : toolSettings.color,
        width: activeTool === 'highlighter' ? toolSettings.highlighterWidth : toolSettings.width,
        opacity: activeTool === 'highlighter' ? toolSettings.highlighterOpacity : toolSettings.opacity,
        points: pts,
      };
      onUpdatePage({ ...page, strokes: [...page.strokes, stroke] }, true);

      // Auto-advance window smoothly if writing reached right 25% of zoom box
      const maxX = Math.max(...pts.map((p) => p.x));
      if (maxX > regionX + regionW * 0.78 && regionX + regionW < doc.pageWidth - 20) {
        setRegionX((prev) => Math.min(doc.pageWidth - regionW, prev + Math.round(regionW * 0.55)));
      }
    }
  };

  return (
    <div className="fixed bottom-14 left-1/2 -translate-x-1/2 z-40 w-[min(92vw,760px)] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 text-xs">
        <span className="font-medium text-slate-700 dark:text-slate-200">
          Zoom Writing Box · Page {page.pageNumber.toLocaleString()}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setRegionX((x) => Math.max(0, x - 140))}
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            title="Shift left"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setRegionX((x) => Math.min(doc.pageWidth - regionW, x + 140))}
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            title="Shift right"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setRegionX(48);
              setRegionY((y) => Math.min(doc.pageHeight - regionH, y + 60));
            }}
            className="px-2 py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-1 whitespace-nowrap"
            title="New line"
          >
            <CornerDownLeft className="w-3.5 h-3.5" />
            New line
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 ml-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500"
            title="Close zoom box"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div className="relative h-44 w-full bg-white">
        <canvas
          ref={canvasRef}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleUp}
          className="w-full h-full canvas-no-touch cursor-crosshair"
        />
        {/* Subtle auto-advance guide margin on right */}
        <div className="pointer-events-none absolute inset-y-0 right-0 w-[22%] bg-blue-500/5 border-l border-dashed border-blue-400/40" />
      </div>
    </div>
  );
};
