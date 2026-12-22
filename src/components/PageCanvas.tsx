import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Copy, Eye, EyeOff, GripHorizontal, Trash2, X } from 'lucide-react';
import type {
  FolioDocument,
  ImageItem,
  PageData,
  RulerState,
  StampItem,
  StickyNoteItem,
  Stroke,
  StrokePoint,
  StylusConfig,
  TapeItem,
  TextItem,
  ToolSettings,
  ToolType,
} from '../types/folio';
import {
  drawShapeGeometry,
  drawStroke,
  getStrokeBounds,
  hitTestStroke,
  mapPressure,
  pointInBox,
  recognizeShape,
  simplifyPoints,
  snapPointToRuler,
} from '../utils/strokeMath';
import { detectSingleStrokeShapeOrArrow } from '../utils/localConvert';
import { FONT_OPTIONS, getFontCss } from '../utils/fonts';
import { renderPaperTemplate } from '../utils/templates';
import { getPreloadedPdfPage, renderPdfPageToCanvas } from '../utils/pdfEngine';
import { RulerGuide } from './RulerGuide';
import { emitWritingActivity } from '../utils/studyTimerEvents';

interface PageCanvasProps {
  doc: FolioDocument;
  page: PageData;
  zoom: number;
  activeTool: ToolType;
  toolSettings: ToolSettings;
  stylusConfig: StylusConfig;
  ruler: RulerState;
  onRulerChange: (r: RulerState) => void;
  onUpdatePage: (next: PageData, pushHistory?: boolean) => void;
  onTriggerUndo?: () => void;
  onBarrelSwitchTool?: (tool: ToolType) => void;
  onTapeRevealToggle?: (tapeId: string) => void;
  isCurrentPage: boolean;
  liteMode?: boolean;
  twoFingerRef?: React.MutableRefObject<boolean>;
  cancelToken?: number;
  onFocusPage: (pageNumber: number) => void;
  onTwoFingerUndo?: () => void;
}

/** Zero-latency isolated text editor with 6 font styles, size, bold & italic controls */
const InlineTextEditor: React.FC<{
  item: TextItem;
  onPatch: (id: string, patch: Partial<TextItem>) => void;
  onCommit: (id: string, text: string) => void;
  onDelete: (id: string) => void;
}> = ({ item, onPatch, onCommit, onDelete }) => {
  const [draft, setDraft] = useState(item.text);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  return (
    <div className="relative bg-white dark:bg-slate-900 ring-2 ring-blue-500 rounded-sm p-1 shadow-sm">
      {/* Compact inline font style & formatting toolbar (preventDefault keeps textarea focused!) */}
      <div
        onMouseDown={(e) => e.preventDefault()}
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute -top-9 left-0 flex items-center gap-0.5 px-1 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg whitespace-nowrap z-40"
      >
        {FONT_OPTIONS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onPatch(item.id, { fontFamily: f.id })}
            style={{ fontFamily: f.cssFamily }}
            title={f.label}
            className={`px-1.5 py-0.5 rounded text-[11px] leading-none transition-colors ${
              item.fontFamily === f.id
                ? 'bg-blue-600 text-white'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {f.short}
          </button>
        ))}
        <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />
        <button
          type="button"
          onClick={() => onPatch(item.id, { fontSize: Math.max(10, item.fontSize - 2) })}
          className="px-1 py-0.5 rounded text-[11px] font-mono text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          title="Smaller font"
        >
          A-
        </button>
        <button
          type="button"
          onClick={() => onPatch(item.id, { fontSize: Math.min(64, item.fontSize + 2) })}
          className="px-1 py-0.5 rounded text-[11px] font-mono text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          title="Larger font"
        >
          A+
        </button>
        <button
          type="button"
          onClick={() => onPatch(item.id, { bold: !item.bold })}
          className={`px-1.5 py-0.5 rounded text-[11px] font-bold ${
            item.bold ? 'bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
          title="Bold"
        >
          B
        </button>
        <button
          type="button"
          onClick={() => onPatch(item.id, { italic: !item.italic })}
          className={`px-1.5 py-0.5 rounded text-[11px] italic font-serif ${
            item.italic ? 'bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
          title="Italic"
        >
          I
        </button>
      </div>

      <textarea
        autoFocus
        autoCorrect="off"
        autoCapitalize="off"
        autoComplete="off"
        spellCheck={false}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          const val = draftRef.current;
          if (!val.trim()) onDelete(item.id);
          else onCommit(item.id, val);
        }}
        rows={Math.max(1, draft.split('\n').length)}
        style={{
          color: item.color,
          fontSize: `${item.fontSize}px`,
          fontFamily: getFontCss(item.fontFamily),
          fontWeight: item.bold ? 700 : 400,
          fontStyle: item.italic ? 'italic' : 'normal',
          lineHeight: 1.38,
        }}
        className="w-full bg-transparent outline-none resize-none"
        placeholder="Type note..."
      />
      <button
        type="button"
        onMouseDown={(e) => {
          e.preventDefault();
          onDelete(item.id);
        }}
        className="absolute -top-2.5 -right-2.5 p-1 rounded-full bg-rose-600 text-white shadow z-40"
        title="Delete text box"
      >
        <Trash2 className="w-3 h-3" />
      </button>
    </div>
  );
};

const PageCanvasInner: React.FC<PageCanvasProps> = ({
  doc,
  page,
  zoom,
  activeTool,
  toolSettings,
  stylusConfig,
  ruler,
  onRulerChange,
  onUpdatePage,
  onTriggerUndo,
  onBarrelSwitchTool,
  isCurrentPage,
  liteMode = false,
  twoFingerRef,
  cancelToken = 0,
  onFocusPage,
}) => {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [pdfLoading, setPdfLoading] = useState(doc.kind === 'pdf');
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [selectedStrokeIds, setSelectedStrokeIds] = useState<string[]>([]);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [lassoBox, setLassoBox] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [snapToast, setSnapToast] = useState<string | null>(null);

  // Active drawing refs (avoid React re-renders during 120Hz pen strokes!)
  const drawingRef = useRef<{
    pointerId: number;
    tool: ToolType;
    points: StrokePoint[];
    startX: number;
    startY: number;
    snappedShape: Stroke['shape'] | null;
    erasedAny: boolean;
    workingStrokes: Stroke[] | null;
    lassoDrag: { startX: number; startY: number; origX: number; origY: number } | null;
    tapeDraft: { x1: number; y1: number; x2: number; y2: number } | null;
  } | null>(null);

  const holdTimerRef = useRef<number | null>(null);
  const activeTouchesRef = useRef<Set<number>>(new Set());
  const touchStartTimeRef = useRef<number>(0);

  const width = doc.pageWidth;
  const height = doc.pageHeight;

  // Cache bounding rect, scale multipliers, and 2D contexts so pointermove never forces reflow or ctx lookups
  const cachedRectRef = useRef<DOMRect | null>(null);
  const scaleXRef = useRef<number>(1);
  const scaleYRef = useRef<number>(1);
  const liveCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const liveDprRef = useRef<number>(0);
  const inkCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const inkDprRef = useRef<number>(0);
  const prevStrokesRef = useRef<Stroke[] | null>(null);
  const prevPageNumRef = useRef<number>(page.pageNumber);
  const lastDrawnIdxRef = useRef<number>(0);

  // Render Layer 1: Background (PDF lazy bitmap OR crisp vector paper template)
  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;

    if (doc.kind === 'pdf' && doc.pdfBlobId) {
      // Synchronous zero-flash blit if page was already preloaded!
      const preloaded = getPreloadedPdfPage(doc.pdfBlobId, page.pageNumber);
      if (preloaded && preloaded.width > 0 && preloaded.height > 0) {
        if (canvas.width !== preloaded.width || canvas.height !== preloaded.height) {
          canvas.width = preloaded.width;
          canvas.height = preloaded.height;
        }
        const ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(preloaded, 0, 0);
          setPdfLoading(false);
          return;
        }
      }

      setPdfLoading(true);
      let cancelFn: (() => void) | null = null;
      const scale = liteMode ? 1.0 : Math.min(1.5, Math.max(1.05, (window.devicePixelRatio || 1) * 0.85));
      renderPdfPageToCanvas(doc.pdfBlobId, page.pageNumber, canvas, width, height, scale).then((task) => {
        cancelFn = task.cancel;
        task.done.then((ok) => {
          if (ok) {
            setPdfLoading(false);
          } else if (canvas.width > 0 && canvas.height > 0) {
            // Ensure cancelled/failed PDF render never leaves a black uninitialized bitmap
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
            }
          }
        });
      });
      return () => {
        cancelFn?.();
      };
    }

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      renderPaperTemplate(
        ctx,
        width,
        height,
        page.templateOverride || doc.template,
        page.colorOverride || doc.paperColor
      );
    }
    setPdfLoading(false);
  }, [doc.kind, doc.pdfBlobId, doc.template, doc.paperColor, page.pageNumber, page.templateOverride, page.colorOverride, width, height, liteMode]);

  // Render Layer 2: Committed Strokes (Highlighter behind ink) with O(1) fast-append on single new stroke!
  useEffect(() => {
    const canvas = inkCanvasRef.current;
    if (!canvas) return;
    const dpr = liteMode ? 1 : Math.min(window.devicePixelRatio || 1, 1.35);
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    const sizeChanged = canvas.width !== targetW || canvas.height !== targetH || inkDprRef.current !== dpr;

    if (sizeChanged) {
      canvas.width = targetW;
      canvas.height = targetH;
      inkDprRef.current = dpr;
      inkCtxRef.current = canvas.getContext('2d');
      prevStrokesRef.current = null;
    }

    const ctx = inkCtxRef.current || canvas.getContext('2d');
    if (!ctx) return;
    inkCtxRef.current = ctx;

    const prev = prevStrokesRef.current;
    const samePage = prevPageNumRef.current === page.pageNumber;
    prevPageNumRef.current = page.pageNumber;

    // Ultra-fast single-stroke append path: avoid clearing & redrawing 200+ strokes on every pen lift!
    if (
      !sizeChanged &&
      samePage &&
      prev &&
      page.strokes.length === prev.length + 1 &&
      (prev.length === 0 || (page.strokes[0] === prev[0] && page.strokes[prev.length - 1] === prev[prev.length - 1]))
    ) {
      const added = page.strokes[page.strokes.length - 1];
      if (added.tool !== 'highlighter') {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawStroke(ctx, added);
        prevStrokesRef.current = page.strokes;
        return;
      }
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    for (const s of page.strokes) {
      if (s.tool === 'highlighter') drawStroke(ctx, s);
    }
    for (const s of page.strokes) {
      if (s.tool !== 'highlighter') drawStroke(ctx, s);
    }
    prevStrokesRef.current = page.strokes;
  }, [page.strokes, page.pageNumber, width, height, liteMode]);

  // Clear selection when leaving lasso
  useEffect(() => {
    if (activeTool !== 'lasso') {
      setSelectedStrokeIds([]);
      setLassoBox(null);
    }
    if (activeTool !== 'pan' && activeTool !== 'lasso') {
      setSelectedImageId(null);
    }
  }, [activeTool]);

  const toPageCoords = (clientX: number, clientY: number) => {
    const rect = cachedRectRef.current;
    if (rect) {
      return {
        x: (clientX - rect.left) * scaleXRef.current,
        y: (clientY - rect.top) * scaleYRef.current,
      };
    }
    const r = containerRef.current!.getBoundingClientRect();
    return {
      x: (clientX - r.left) * (width / Math.max(1, r.width)),
      y: (clientY - r.top) * (height / Math.max(1, r.height)),
    };
  };

  const ensureLiveSize = () => {
    const live = liveCanvasRef.current;
    if (!live) return null;
    const dpr = liteMode ? 1 : Math.min(window.devicePixelRatio || 1, 1.35);
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (live.width !== targetW || live.height !== targetH || liveDprRef.current !== dpr || !liveCtxRef.current) {
      if (live.width !== targetW || live.height !== targetH) {
        live.width = targetW;
        live.height = targetH;
      }
      liveDprRef.current = dpr;
      // Standard alpha-composited 2D context (avoids desynchronized swapchain blackout bug on click/zoom!)
      const ctx = live.getContext('2d', { alpha: true }) || live.getContext('2d');
      liveCtxRef.current = ctx;
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
      }
    }
    return liveCtxRef.current;
  };

  const clearLive = () => {
    lastDrawnIdxRef.current = 0;
    const ctx = liveCtxRef.current;
    if (ctx) {
      ctx.clearRect(0, 0, width, height);
    } else {
      const live = liveCanvasRef.current;
      live?.getContext('2d')?.clearRect(0, 0, width, height);
    }
  };

  /** O(1) incremental live ink segment renderer — zero ctx lookup, batched path for low-end tablets! */
  const drawIncrementalSegment = (d: NonNullable<typeof drawingRef.current>) => {
    const ctx = liveCtxRef.current || ensureLiveSize();
    if (!ctx) return;
    const pts = d.points;
    const startIdx = lastDrawnIdxRef.current;
    if (pts.length < 2 || startIdx >= pts.length - 1) return;

    const isHighlighter = d.tool === 'highlighter';
    const isPressure = d.tool === 'fountain' || d.tool === 'brush';
    ctx.strokeStyle = isHighlighter ? toolSettings.highlighterColor : toolSettings.color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = isHighlighter ? toolSettings.highlighterOpacity : toolSettings.opacity;
    const baseW = isHighlighter ? toolSettings.highlighterWidth : toolSettings.width;

    const from = Math.max(1, startIdx + 1);
    if (!isPressure) {
      ctx.lineWidth = baseW;
      ctx.beginPath();
      ctx.moveTo(pts[from - 1].x, pts[from - 1].y);
      for (let i = from; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
    } else {
      const isFountain = d.tool === 'fountain';
      for (let i = from; i < pts.length; i++) {
        const p0 = pts[i - 1];
        const p1 = pts[i];
        const avgP = (p0.p + p1.p) * 0.5;
        ctx.lineWidth = Math.max(0.7, baseW * (isFountain ? 0.4 + avgP * 1.1 : 0.3 + avgP * 1.55));
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    lastDrawnIdxRef.current = pts.length - 1;
  };

  const drawLiveState = (d: NonNullable<typeof drawingRef.current>) => {
    const ctx = ensureLiveSize();
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);

    if (d.tool === 'tape' && d.tapeDraft) {
      const { x1, y1, x2, y2 } = d.tapeDraft;
      const x = Math.min(x1, x2);
      const y = Math.min(y1, y2);
      const w = Math.max(24, Math.abs(x2 - x1));
      const h = Math.max(toolSettings.tapeHeight, Math.abs(y2 - y1));
      ctx.save();
      ctx.fillStyle = toolSettings.tapeColor;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#FFFFFF';
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
      return;
    }

    if (d.tool === 'lasso') {
      const last = d.points[d.points.length - 1];
      if (!last) return;
      ctx.save();
      ctx.strokeStyle = '#2563EB';
      ctx.fillStyle = 'rgba(37, 99, 235, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      const x = Math.min(d.startX, last.x);
      const y = Math.min(d.startY, last.y);
      const w = Math.abs(last.x - d.startX);
      const h = Math.abs(last.y - d.startY);
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
      return;
    }

    if (d.tool === 'shape') {
      const last = d.points[d.points.length - 1];
      if (!last) return;
      ctx.save();
      ctx.strokeStyle = toolSettings.color;
      ctx.globalAlpha = toolSettings.opacity;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      drawShapeGeometry(ctx, toolSettings.shapeKind, d.startX, d.startY, last.x, last.y, toolSettings.width);
      ctx.restore();
      return;
    }

    if (d.tool === 'fountain' || d.tool === 'ballpoint' || d.tool === 'brush' || d.tool === 'highlighter') {
      const stroke: Stroke = {
        id: 'live',
        tool: d.tool,
        color: d.tool === 'highlighter' ? toolSettings.highlighterColor : toolSettings.color,
        width: d.tool === 'highlighter' ? toolSettings.highlighterWidth : toolSettings.width,
        opacity: d.tool === 'highlighter' ? toolSettings.highlighterOpacity : toolSettings.opacity,
        points: d.points,
        shape: d.snappedShape || undefined,
      };
      drawStroke(ctx, stroke);
    }
  };

  // Immediately abort any partial stroke/eraser/tape/shape when two fingers touch the screen
  useEffect(() => {
    if (cancelToken === 0) return;
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (drawingRef.current) {
      // Revert any partial eraser deletion from the first finger before pinch began
      if (drawingRef.current.tool === 'eraser' && drawingRef.current.erasedAny) {
        onUpdatePage({ ...page }, false);
      }
      drawingRef.current = null;
    }
    clearLive();
    activeTouchesRef.current.clear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cancelToken]);

  const canDrawWithPointer = (e: React.PointerEvent) => {
    if (twoFingerRef?.current) return false;
    if (activeTool === 'pan' || activeTool === 'laser') return false;
    if (stylusConfig.stylusOnly && e.pointerType === 'touch') {
      return stylusConfig.touchBehavior === 'draw';
    }
    if (!stylusConfig.allowMouse && e.pointerType === 'mouse') return false;
    return true;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (twoFingerRef?.current) return;
    if (canDrawWithPointer(e)) {
      emitWritingActivity(true);
    }
    if (e.pointerType === 'touch') {
      activeTouchesRef.current.add(e.pointerId);
      if (activeTouchesRef.current.size >= 2) {
        // Cancel any partial mark started by the first finger
        if (drawingRef.current) {
          drawingRef.current = null;
          clearLive();
        }
        return;
      }
    }
    onFocusPage(page.pageNumber);

    // Stylus barrel side button handling! (button 2 or buttons & 32 for Apple/S-Pen/Wacom side button)
    if (e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) === 32)) {
      if (stylusConfig.barrelAction === 'undo') {
        onTriggerUndo?.();
        return;
      }
      onBarrelSwitchTool?.(stylusConfig.barrelAction as ToolType);
    }

    if (!canDrawWithPointer(e)) return;

    // Cache bounding rect, scale factors, and live 2D context once per stroke (0ms overhead per move!)
    const rect = containerRef.current?.getBoundingClientRect() || null;
    cachedRectRef.current = rect;
    if (rect) {
      scaleXRef.current = width / Math.max(1, rect.width);
      scaleYRef.current = height / Math.max(1, rect.height);
    }
    ensureLiveSize();
    lastDrawnIdxRef.current = 0;

    const raw = toPageCoords(e.clientX, e.clientY);
    let { x, y } = raw;

    // Snap onto visible ruler edge if drawing
    if (
      ruler.visible &&
      (activeTool === 'fountain' || activeTool === 'ballpoint' || activeTool === 'brush' || activeTool === 'highlighter')
    ) {
      const snapped = snapPointToRuler(x, y, ruler.x, ruler.y, ruler.angleDeg);
      x = snapped.x;
      y = snapped.y;
    }

    // Text tool: click to place a new editable text box immediately
    if (activeTool === 'text') {
      const newText: TextItem = {
        id: `txt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        x,
        y: Math.max(12, y - 10),
        width: 240,
        text: '',
        color: toolSettings.textColor,
        fontSize: toolSettings.textSize,
        bold: false,
        italic: false,
        fontFamily: toolSettings.textFont,
      };
      onUpdatePage({ ...page, texts: [...page.texts, newText] }, true);
      setEditingTextId(newText.id);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    const p = mapPressure(e.pressure, stylusConfig.pressureCurve, stylusConfig.pressureEnabled);
    const pt: StrokePoint = {
      x,
      y,
      p,
      tx: stylusConfig.tiltEnabled ? e.tiltX : undefined,
      ty: stylusConfig.tiltEnabled ? e.tiltY : undefined,
      t: performance.now(),
    };

    drawingRef.current = {
      pointerId: e.pointerId,
      tool: activeTool,
      points: [pt],
      startX: x,
      startY: y,
      snappedShape: null,
      erasedAny: false,
      workingStrokes: activeTool === 'eraser' ? page.strokes.slice() : null,
      lassoDrag: null,
      tapeDraft: activeTool === 'tape' ? { x1: x, y1: y, x2: x, y2: y } : null,
    };

    if (activeTool === 'eraser') {
      runEraser(drawingRef.current, x, y);
    } else if (activeTool === 'lasso') {
      setSelectedStrokeIds([]);
      setLassoBox(null);
    } else if (activeTool === 'fountain' || activeTool === 'ballpoint' || activeTool === 'brush' || activeTool === 'highlighter') {
      // Paint immediate 0ms nib dot on touch-down so pen feels glued to the screen
      const ctx = liveCtxRef.current || ensureLiveSize();
      if (ctx) {
        const isHl = activeTool === 'highlighter';
        const baseW = isHl ? toolSettings.highlighterWidth : toolSettings.width;
        const r = Math.max(0.8, (activeTool === 'fountain' || activeTool === 'brush' ? baseW * (0.4 + p * 0.9) : baseW) * 0.5);
        ctx.fillStyle = isHl ? toolSettings.highlighterColor : toolSettings.color;
        ctx.globalAlpha = isHl ? toolSettings.highlighterOpacity : toolSettings.opacity;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    } else {
      drawLiveState(drawingRef.current);
    }
  };

  const runEraser = (d: NonNullable<typeof drawingRef.current>, x: number, y: number) => {
    const ctx = ensureLiveSize();
    if (ctx) {
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.strokeStyle = '#64748B';
      ctx.fillStyle = 'rgba(100, 116, 139, 0.14)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(x, y, toolSettings.eraserSize, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (!d.workingStrokes) return;
    const beforeLen = d.workingStrokes.length;
    const nextStrokes = d.workingStrokes.filter((s) => {
      if (toolSettings.eraserHighlighterOnly && s.tool !== 'highlighter') return true;
      return !hitTestStroke(s, x, y, toolSettings.eraserSize);
    });
    if (nextStrokes.length !== beforeLen) {
      if (!d.erasedAny) {
        d.erasedAny = true;
      }
      d.workingStrokes = nextStrokes;
      onUpdatePage({ ...page, strokes: nextStrokes }, false);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingRef.current) emitWritingActivity(false);
    if (twoFingerRef?.current) return;
    const d = drawingRef.current;
    if (!d || d.pointerId !== e.pointerId) {
      // Show subtle eraser ring preview on hover
      if (activeTool === 'eraser' && canDrawWithPointer(e)) {
        const raw = toPageCoords(e.clientX, e.clientY);
        const ctx = ensureLiveSize();
        if (ctx) {
          ctx.clearRect(0, 0, width, height);
          ctx.save();
          ctx.strokeStyle = '#64748B';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(raw.x, raw.y, toolSettings.eraserSize, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
      return;
    }

    // Use coalesced high-frequency events from Apple Pencil / S-Pen / Wacom when available
    const nativeEv = e.nativeEvent as PointerEvent;
    const samples: PointerEvent[] =
      typeof nativeEv.getCoalescedEvents === 'function' ? nativeEv.getCoalescedEvents() : [nativeEv];
    const eventsToUse = samples.length > 0 ? samples : [nativeEv];

    for (const ev of eventsToUse) {
      const raw = toPageCoords(ev.clientX, ev.clientY);
      let { x, y } = raw;

      if (d.tool === 'eraser') {
        runEraser(d, x, y);
        continue;
      }

      if (d.tool === 'tape' && d.tapeDraft) {
        d.tapeDraft.x2 = x;
        d.tapeDraft.y2 = y;
        continue;
      }

      if (
        ruler.visible &&
        (d.tool === 'fountain' || d.tool === 'ballpoint' || d.tool === 'brush' || d.tool === 'highlighter')
      ) {
        const snapped = snapPointToRuler(x, y, ruler.x, ruler.y, ruler.angleDeg);
        x = snapped.x;
        y = snapped.y;
      }

      if (d.tool === 'highlighter' && toolSettings.highlighterStraight) {
        // Lock highlighter smoothly straight along starting Y line
        y = d.startY;
      }

      const last = d.points[d.points.length - 1];
      // Apply gentle optional ink stabilization (ONLY when user moves slider above 0%)
      const isPenInk = d.tool === 'fountain' || d.tool === 'ballpoint' || d.tool === 'brush';
      const stab = isPenInk ? Math.max(0, Math.min(100, toolSettings.inkStabilization ?? 0)) : 0;
      if (last && stab > 0) {
        // 0% = raw exact point; 100% = strong steady pull-weight smoothing
        const alpha = 1 - (stab / 100) * 0.78;
        x = last.x + (x - last.x) * alpha;
        y = last.y + (y - last.y) * alpha;
      }

      const minStep = stab > 0 ? 0.9 : 0.75;
      if (!last || Math.hypot(x - last.x, y - last.y) >= minStep) {
        const p = mapPressure(ev.pressure, stylusConfig.pressureCurve, stylusConfig.pressureEnabled);
        d.points.push({
          x,
          y,
          p,
          tx: stylusConfig.tiltEnabled ? ev.tiltX : undefined,
          ty: stylusConfig.tiltEnabled ? ev.tiltY : undefined,
          t: performance.now(),
        });
      }
    }

    // Smart Shape hold-to-snap timer (OFF by default so letters like D are NEVER altered!)
    if (
      stylusConfig.autoShapeSnap &&
      !d.snappedShape &&
      (d.tool === 'fountain' || d.tool === 'ballpoint' || d.tool === 'brush')
    ) {
      if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = window.setTimeout(() => {
        if (!drawingRef.current || drawingRef.current !== d) return;
        const recognized = recognizeShape(d.points);
        if (recognized) {
          d.snappedShape = recognized;
          drawLiveState(d);
          setSnapToast(`Snapped ${recognized}`);
          window.setTimeout(() => setSnapToast(null), 1100);
        }
      }, 750);
    }

    if (d.tool === 'fountain' || d.tool === 'ballpoint' || d.tool === 'brush' || d.tool === 'highlighter') {
      if (d.snappedShape) {
        drawLiveState(d);
      } else {
        drawIncrementalSegment(d);
      }
    } else if (d.tool !== 'eraser') {
      drawLiveState(d);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activeTouchesRef.current.delete(e.pointerId);
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    const d = drawingRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drawingRef.current = null;
    clearLive();

    if (d.tool === 'eraser') {
      if (d.erasedAny && d.workingStrokes) {
        onUpdatePage({ ...page, strokes: d.workingStrokes }, true);
      }
      return;
    }

    if (d.tool === 'tape' && d.tapeDraft) {
      const { x1, y1, x2, y2 } = d.tapeDraft;
      const x = Math.min(x1, x2);
      const y = Math.min(y1, y2);
      const w = Math.max(48, Math.abs(x2 - x1));
      const h = Math.max(toolSettings.tapeHeight, Math.abs(y2 - y1));
      const newTape: TapeItem = {
        id: `tape_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        x,
        y,
        width: w,
        height: h,
        color: toolSettings.tapeColor,
        pattern: toolSettings.tapePattern,
        label: 'Tap to reveal',
        revealed: false,
      };
      onUpdatePage({ ...page, tapes: [...page.tapes, newTape] }, true);
      return;
    }

    if (d.tool === 'lasso') {
      const last = d.points[d.points.length - 1];
      if (!last) return;
      const x1 = Math.min(d.startX, last.x);
      const y1 = Math.min(d.startY, last.y);
      const x2 = Math.max(d.startX, last.x);
      const y2 = Math.max(d.startY, last.y);
      if (x2 - x1 < 6 && y2 - y1 < 6) return;

      const matched = page.strokes
        .filter((s) => {
          const b = getStrokeBounds(s);
          return pointInBox((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2, x1, y1, x2, y2);
        })
        .map((s) => s.id);
      if (matched.length > 0) {
        setSelectedStrokeIds(matched);
        setLassoBox({ x1, y1, x2, y2 });
      }
      return;
    }

    if (d.tool === 'shape') {
      const last = d.points[d.points.length - 1];
      if (!last || Math.hypot(last.x - d.startX, last.y - d.startY) < 6) return;
      const shapeStroke: Stroke = {
        id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        tool: 'ballpoint',
        color: toolSettings.color,
        width: toolSettings.width,
        opacity: toolSettings.opacity,
        points: [],
        shape: {
          kind: toolSettings.shapeKind,
          x1: d.startX,
          y1: d.startY,
          x2: last.x,
          y2: last.y,
        },
      };
      onUpdatePage({ ...page, strokes: [...page.strokes, shapeStroke] }, true);
      return;
    }

    if (d.tool === 'fountain' || d.tool === 'ballpoint' || d.tool === 'brush' || d.tool === 'highlighter') {
      // Keep raw exact handwriting fidelity (ultra-gentle simplification only to trim sub-pixel duplicates)
      const stab = toolSettings.inkStabilization ?? 0;
      const tol = d.tool === 'highlighter' ? 1.0 : stab > 0 ? 0.45 : 0.18;
      let autoShape = d.snappedShape;
      // Optional zero-API instant offline conversion for arrows, curved arrows & large shapes on pen lift
      if (
        !autoShape &&
        stylusConfig.autoConvertShapes &&
        (d.tool === 'fountain' || d.tool === 'ballpoint' || d.tool === 'brush')
      ) {
        const detected = detectSingleStrokeShapeOrArrow(d.points);
        if (detected) {
          autoShape = detected;
          setSnapToast(`Converted ${detected.kind.replace('-', ' ')}`);
          window.setTimeout(() => setSnapToast(null), 1100);
        }
      }
      const finalPoints = autoShape ? [] : simplifyPoints(d.points, tol);
      const newStroke: Stroke = {
        id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        tool: d.tool,
        color: d.tool === 'highlighter' ? toolSettings.highlighterColor : toolSettings.color,
        width: d.tool === 'highlighter' ? toolSettings.highlighterWidth : toolSettings.width,
        opacity: d.tool === 'highlighter' ? toolSettings.highlighterOpacity : toolSettings.opacity,
        points: finalPoints,
        shape: autoShape || undefined,
      };
      onUpdatePage({ ...page, strokes: [...page.strokes, newStroke] }, true);
    }
  };

  // Selection actions for Lasso
  const deleteSelection = () => {
    const idSet = new Set(selectedStrokeIds);
    onUpdatePage({ ...page, strokes: page.strokes.filter((s) => !idSet.has(s.id)) }, true);
    setSelectedStrokeIds([]);
    setLassoBox(null);
  };

  const duplicateSelection = () => {
    const idSet = new Set(selectedStrokeIds);
    const copies: Stroke[] = page.strokes
      .filter((s) => idSet.has(s.id))
      .map((s) => ({
        ...s,
        id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        points: s.points.map((p) => ({ ...p, x: p.x + 24, y: p.y + 24 })),
        shape: s.shape
          ? {
              ...s.shape,
              x1: s.shape.x1 + 24,
              y1: s.shape.y1 + 24,
              x2: s.shape.x2 + 24,
              y2: s.shape.y2 + 24,
              ...(s.shape.cx !== undefined ? { cx: s.shape.cx + 24 } : {}),
              ...(s.shape.cy !== undefined ? { cy: s.shape.cy + 24 } : {}),
            }
          : undefined,
      }));
    onUpdatePage({ ...page, strokes: [...page.strokes, ...copies] }, true);
    setSelectedStrokeIds(copies.map((c) => c.id));
    if (lassoBox) {
      setLassoBox({
        x1: lassoBox.x1 + 24,
        y1: lassoBox.y1 + 24,
        x2: lassoBox.x2 + 24,
        y2: lassoBox.y2 + 24,
      });
    }
  };

  const recolorSelection = (color: string) => {
    const idSet = new Set(selectedStrokeIds);
    onUpdatePage(
      {
        ...page,
        strokes: page.strokes.map((s) => (idSet.has(s.id) ? { ...s, color } : s)),
      },
      true
    );
  };

  const toggleTape = (tapeId: string) => {
    onUpdatePage(
      {
        ...page,
        tapes: page.tapes.map((t) => (t.id === tapeId ? { ...t, revealed: !t.revealed } : t)),
      },
      false
    );
  };

  const deleteTape = (tapeId: string) => {
    onUpdatePage({ ...page, tapes: page.tapes.filter((t) => t.id !== tapeId) }, true);
  };

  const updateText = (id: string, patch: Partial<TextItem>) => {
    onUpdatePage(
      {
        ...page,
        texts: page.texts.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      },
      false
    );
  };

  const deleteText = (id: string) => {
    onUpdatePage({ ...page, texts: page.texts.filter((t) => t.id !== id) }, true);
    setEditingTextId(null);
  };

  const deleteImage = (id: string) => {
    onUpdatePage({ ...page, images: page.images.filter((i) => i.id !== id) }, true);
    setSelectedImageId(null);
  };

  const updateImage = (id: string, patch: Partial<ImageItem>) => {
    onUpdatePage(
      {
        ...page,
        images: page.images.map((i) => (i.id === id ? { ...i, ...patch } : i)),
      },
      false
    );
  };

  const dragTextStart = (e: React.PointerEvent, item: TextItem) => {
    if (activeTool === 'eraser' || activeTool === 'laser') return;
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = item.x;
    const origY = item.y;
    const onMove = (ev: PointerEvent) => {
      updateText(item.id, {
        x: Math.max(0, Math.min(width - 40, origX + (ev.clientX - startX) / zoom)),
        y: Math.max(0, Math.min(height - 20, origY + (ev.clientY - startY) / zoom)),
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const dragImageStart = (e: React.PointerEvent, item: ImageItem) => {
    e.stopPropagation();
    setSelectedImageId(item.id);
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = item.x;
    const origY = item.y;
    const onMove = (ev: PointerEvent) => {
      updateImage(item.id, {
        x: origX + (ev.clientX - startX) / zoom,
        y: origY + (ev.clientY - startY) / zoom,
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const touchClass =
    activeTool === 'pan' || (stylusConfig.stylusOnly && stylusConfig.touchBehavior === 'pan')
      ? 'canvas-pan-touch'
      : 'canvas-no-touch';

  const cursorClass =
    activeTool === 'pan'
      ? 'cursor-grab active:cursor-grabbing'
      : activeTool === 'text'
      ? 'cursor-text'
      : activeTool === 'eraser'
      ? 'cursor-none'
      : activeTool === 'laser'
      ? 'cursor-none'
      : 'cursor-crosshair';

  const getTapePatternStyle = (tape: TapeItem): React.CSSProperties => {
    if (tape.revealed) return {};
    if (tape.pattern === 'stripe') {
      return {
        backgroundColor: tape.color,
        backgroundImage:
          'repeating-linear-gradient(45deg, rgba(255,255,255,0.16) 0, rgba(255,255,255,0.16) 6px, transparent 6px, transparent 12px)',
      };
    }
    if (tape.pattern === 'dots') {
      return {
        backgroundColor: tape.color,
        backgroundImage: 'radial-gradient(rgba(255,255,255,0.28) 1.5px, transparent 1.5px)',
        backgroundSize: '10px 10px',
      };
    }
    return { backgroundColor: tape.color };
  };

  return (
    <div
      ref={containerRef}
      style={{
        width: `${width}px`,
        height: `${height}px`,
        transform: `scale(${zoom})`,
        transformOrigin: 'top left',
        backgroundColor: '#FFFFFF',
        isolation: 'isolate',
      }}
      className={`relative bg-white shadow-[0_4px_18px_rgba(15,23,42,0.09)] dark:shadow-[0_6px_24px_rgba(0,0,0,0.4)] ring-1 ring-slate-200/80 dark:ring-slate-700/80 ${
        isCurrentPage ? 'ring-blue-500/40' : ''
      }`}
    >
      {/* Clipped page surface (paper, images, ink, live strokes, text, tape) */}
      <div className="absolute inset-0 overflow-hidden bg-white">
      {/* Layer 1: Paper template or PDF bitmap */}
      <canvas
        ref={bgCanvasRef}
        style={{ backgroundColor: '#FFFFFF' }}
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {pdfLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-50/70 dark:bg-slate-900/70 pointer-events-none">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Rendering page {page.pageNumber.toLocaleString()}...
          </div>
        </div>
      )}

      {/* Images Layer */}
      {page.images.map((img) => (
        <div
          key={img.id}
          style={{
            left: `${img.x}px`,
            top: `${img.y}px`,
            width: `${img.width}px`,
            height: `${img.height}px`,
          }}
          onPointerDown={(e) => dragImageStart(e, img)}
          className={`absolute z-10 group ${
            selectedImageId === img.id ? 'ring-2 ring-blue-500' : ''
          } ${activeTool === 'pan' || activeTool === 'lasso' ? 'pointer-events-auto cursor-move' : 'pointer-events-none'}`}
        >
          <img
            src={img.dataUrl}
            alt="Inserted diagram"
            draggable={false}
            className="w-full h-full object-contain pointer-events-none select-none"
          />
          {selectedImageId === img.id && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                deleteImage(img.id);
              }}
              className="absolute -top-3 -right-3 p-1 rounded-full bg-rose-600 text-white shadow hover:bg-rose-700"
              title="Remove image"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ))}

      {/* Layer 2: Committed Vector Ink */}
      <canvas
        ref={inkCanvasRef}
        style={{ backgroundColor: 'transparent' }}
        className="absolute inset-0 w-full h-full z-10 pointer-events-none"
      />

      {/* Layer 3: Active Live Stroke / Eraser / Shape Capture */}
      <canvas
        ref={liveCanvasRef}
        style={{ backgroundColor: 'transparent' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          if (activeTool === 'eraser' && !drawingRef.current) clearLive();
        }}
        className={`absolute inset-0 w-full h-full z-20 ${touchClass} ${cursorClass} ${
          activeTool === 'pan' || activeTool === 'laser' ? 'pointer-events-none' : 'pointer-events-auto'
        }`}
      />

      {/* Interactive Text Items Layer */}
      {page.texts.map((item) => {
        const isEditing = editingTextId === item.id;
        return (
          <div
            key={item.id}
            style={{
              left: `${item.x}px`,
              top: `${item.y}px`,
              width: `${item.width}px`,
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              setEditingTextId(item.id);
            }}
            onPointerDown={(e) => {
              if (!isEditing && (activeTool === 'pan' || activeTool === 'text' || activeTool === 'lasso')) {
                dragTextStart(e, item);
              }
            }}
            className={`absolute z-25 group ${
              isEditing ? 'pointer-events-auto z-30' : activeTool === 'pan' || activeTool === 'text' ? 'pointer-events-auto cursor-move' : 'pointer-events-none'
            }`}
          >
            {isEditing ? (
              <InlineTextEditor
                item={item}
                onPatch={updateText}
                onCommit={(id, text) => {
                  updateText(id, { text });
                  setEditingTextId(null);
                }}
                onDelete={deleteText}
              />
            ) : (
              <div
                style={{
                  color: item.color,
                  fontSize: `${item.fontSize}px`,
                  fontFamily: getFontCss(item.fontFamily),
                  fontWeight: item.bold ? 700 : 400,
                  fontStyle: item.italic ? 'italic' : 'normal',
                  lineHeight: 1.38,
                  backgroundColor: item.background || 'transparent',
                }}
                className="whitespace-pre-wrap break-words"
              >
                {item.text}
              </div>
            )}
          </div>
        );
      })}

      {/* Interactive Study Occlusion Tape Layer */}
      {page.tapes.map((tape) => (
        <div
          key={tape.id}
          style={{
            left: `${tape.x}px`,
            top: `${tape.y}px`,
            width: `${tape.width}px`,
            height: `${tape.height}px`,
            ...getTapePatternStyle(tape),
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (activeTool === 'eraser') deleteTape(tape.id);
            else toggleTape(tape.id);
          }}
          className={`absolute z-25 rounded-[3px] flex items-center justify-center transition-all cursor-pointer select-none pointer-events-auto group ${
            tape.revealed
              ? 'border border-dashed border-slate-400/70 bg-transparent opacity-45 hover:opacity-85'
              : 'shadow-sm hover:brightness-105'
          }`}
          title={tape.revealed ? 'Click to hide answer again' : 'Tap to peel & reveal'}
        >
          {!tape.revealed ? (
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-white/95 drop-shadow-sm px-2 truncate">
              <Eye className="w-3 h-3 shrink-0" />
              {tape.label || 'Tap to reveal'}
            </span>
          ) : (
            <span className="opacity-0 group-hover:opacity-100 flex items-center gap-1 text-[10px] font-medium text-slate-600 dark:text-slate-300 bg-white/80 dark:bg-slate-800/80 px-1.5 py-0.5 rounded">
              <EyeOff className="w-3 h-3" />
              Hide
            </span>
          )}
          {activeTool === 'tape' && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                deleteTape(tape.id);
              }}
              className="opacity-0 group-hover:opacity-100 absolute -top-2.5 -right-2.5 p-1 rounded-full bg-rose-600 text-white shadow"
              title="Remove tape"
            >
              <Trash2 className="w-2.5 h-2.5" />
            </button>
          )}
        </div>
      ))}

      {/* Persistent Draggable Sticky Notes Layer */}
      {(page.stickyNotes || []).map((note) => {
        const theme =
          note.color === 'mint'
            ? 'bg-emerald-100 border-emerald-300 text-emerald-950'
            : note.color === 'sky'
            ? 'bg-sky-100 border-sky-300 text-sky-950'
            : note.color === 'rose'
            ? 'bg-rose-100 border-rose-300 text-rose-950'
            : 'bg-amber-100 border-amber-300 text-amber-950';
        const headerTone =
          note.color === 'mint'
            ? 'bg-emerald-200/80 border-emerald-300/70'
            : note.color === 'sky'
            ? 'bg-sky-200/80 border-sky-300/70'
            : note.color === 'rose'
            ? 'bg-rose-200/80 border-rose-300/70'
            : 'bg-amber-200/80 border-amber-300/70';
        const patchNote = (patch: Partial<StickyNoteItem>) => {
          const next = (page.stickyNotes || []).map((n) => (n.id === note.id ? { ...n, ...patch } : n));
          onUpdatePage({ ...page, stickyNotes: next }, true);
        };
        const removeNote = () => {
          const next = (page.stickyNotes || []).filter((n) => n.id !== note.id);
          onUpdatePage({ ...page, stickyNotes: next }, true);
        };
        const startDrag = (e: React.PointerEvent) => {
          e.stopPropagation();
          const sx = e.clientX;
          const sy = e.clientY;
          const ox = note.x;
          const oy = note.y;
          const scale = Math.max(0.2, zoom);
          const onMove = (ev: PointerEvent) => {
            const nx = Math.max(4, Math.min(doc.pageWidth - 120, ox + (ev.clientX - sx) / scale));
            const ny = Math.max(4, Math.min(doc.pageHeight - 36, oy + (ev.clientY - sy) / scale));
            const next = (page.stickyNotes || []).map((n) => (n.id === note.id ? { ...n, x: nx, y: ny } : n));
            onUpdatePage({ ...page, stickyNotes: next }, false);
          };
          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        };
        return (
          <div
            key={note.id}
            style={{ left: `${note.x}px`, top: `${note.y}px`, width: `${note.width || 190}px` }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className={`absolute z-28 rounded-lg border shadow-md overflow-hidden pointer-events-auto ${theme}`}
          >
            <div
              onPointerDown={startDrag}
              style={{ touchAction: 'none' }}
              className={`flex items-center justify-between gap-1 px-2 py-1 border-b cursor-grab active:cursor-grabbing ${headerTone}`}
            >
              <div className="flex items-center gap-1">
                <GripHorizontal className="w-3 h-3 opacity-60" />
                {(['yellow', 'mint', 'sky', 'rose'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => patchNote({ color: c })}
                    title={`Switch to ${c}`}
                    className={`w-2.5 h-2.5 rounded-full border ${
                      c === 'yellow'
                        ? 'bg-amber-300 border-amber-500'
                        : c === 'mint'
                        ? 'bg-emerald-300 border-emerald-500'
                        : c === 'sky'
                        ? 'bg-sky-300 border-sky-500'
                        : 'bg-rose-300 border-rose-500'
                    } ${note.color === c ? 'ring-1 ring-slate-700' : 'opacity-70'}`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => patchNote({ collapsed: !note.collapsed })}
                  className="p-0.5 rounded hover:bg-black/10"
                  title={note.collapsed ? 'Expand note' : 'Collapse note'}
                >
                  {note.collapsed ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={removeNote}
                  className="p-0.5 rounded hover:bg-rose-500/20 hover:text-rose-700"
                  title="Delete sticky note"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
            {!note.collapsed && (
              <textarea
                value={note.text}
                onChange={(e) => patchNote({ text: e.target.value })}
                placeholder="Quick note..."
                rows={4}
                className="w-full px-2.5 py-2 text-xs leading-snug bg-transparent resize-none focus:outline-none placeholder:text-black/40"
              />
            )}
          </div>
        );
      })}

      {/* Persistent Draggable Study Stamps / Stickers Layer */}
      {(page.stamps || []).map((st: StampItem) => {
        const toneCls =
          st.tone === 'emerald'
            ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
            : st.tone === 'rose'
            ? 'bg-rose-50 border-rose-400 text-rose-800'
            : st.tone === 'blue'
            ? 'bg-blue-50 border-blue-400 text-blue-800'
            : st.tone === 'purple'
            ? 'bg-violet-50 border-violet-400 text-violet-800'
            : st.tone === 'slate'
            ? 'bg-slate-100 border-slate-400 text-slate-800'
            : 'bg-amber-50 border-amber-400 text-amber-800';
        const startStampDrag = (e: React.PointerEvent) => {
          e.stopPropagation();
          const sx = e.clientX;
          const sy = e.clientY;
          const ox = st.x;
          const oy = st.y;
          const scale = Math.max(0.2, zoom);
          const onMove = (ev: PointerEvent) => {
            const nx = Math.max(4, Math.min(doc.pageWidth - 80, ox + (ev.clientX - sx) / scale));
            const ny = Math.max(4, Math.min(doc.pageHeight - 36, oy + (ev.clientY - sy) / scale));
            const next = (page.stamps || []).map((item) => (item.id === st.id ? { ...item, x: nx, y: ny } : item));
            onUpdatePage({ ...page, stamps: next }, false);
          };
          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        };
        const removeStamp = () => {
          const next = (page.stamps || []).filter((item) => item.id !== st.id);
          onUpdatePage({ ...page, stamps: next }, true);
        };
        return (
          <div
            key={st.id}
            style={{ left: `${st.x}px`, top: `${st.y}px`, touchAction: 'none' }}
            onPointerDown={startStampDrag}
            onClick={(e) => e.stopPropagation()}
            className={`absolute z-27 group flex items-center gap-1.5 px-2.5 py-1 rounded-full border-2 shadow-sm text-xs font-bold select-none cursor-grab active:cursor-grabbing pointer-events-auto ${toneCls}`}
            title="Drag to move stamp"
          >
            <span className="text-sm leading-none">{st.emoji}</span>
            <span className="uppercase tracking-wide text-[11px]">{st.label}</span>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={removeStamp}
              className="opacity-0 group-hover:opacity-100 -mr-1 p-0.5 rounded-full hover:bg-rose-500 hover:text-white transition-opacity"
              title="Remove stamp"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          </div>
        );
      })}
      </div>

      {/* Lasso Selection Floating Bar */}
      {lassoBox && selectedStrokeIds.length > 0 && (
        <div
          style={{
            left: `${lassoBox.x1}px`,
            top: `${lassoBox.y1}px`,
            width: `${Math.max(40, lassoBox.x2 - lassoBox.x1)}px`,
            height: `${Math.max(40, lassoBox.y2 - lassoBox.y1)}px`,
          }}
          className="absolute z-30 border-2 border-dashed border-blue-500 bg-blue-500/5 pointer-events-none"
        >
          <div className="pointer-events-auto absolute -top-10 left-0 flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-md px-1.5 py-1 whitespace-nowrap">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 px-1 tabular-nums">
              {selectedStrokeIds.length} selected
            </span>
            {['#0F172A', '#2563EB', '#DC2626', '#059669'].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => recolorSelection(c)}
                style={{ backgroundColor: c }}
                className="w-4 h-4 rounded-full border border-white dark:border-slate-700 shadow-sm hover:scale-110 transition-transform"
                title="Recolor selection"
              />
            ))}
            <button
              type="button"
              onClick={duplicateSelection}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
              title="Duplicate"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={deleteSelection}
              className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600"
              title="Delete"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* On-screen Ruler Guide (rendered on currently active page) */}
      {isCurrentPage && <RulerGuide ruler={ruler} zoom={zoom} onChange={onRulerChange} />}

      {/* Smart Shape snap confirmation toast */}
      {snapToast && (
        <div className="pointer-events-none absolute top-3 right-3 z-40 px-2.5 py-1 rounded bg-slate-900/90 text-white text-xs font-medium shadow">
          {snapToast}
        </div>
      )}

      {/* Quiet bottom-right page folio marker */}
      <div className="pointer-events-none absolute bottom-3 right-4 z-10 font-mono text-[10px] text-slate-400/80 dark:text-slate-500/80 tabular-nums select-none">
        {page.pageNumber.toLocaleString()} / {doc.pageCount.toLocaleString()}
      </div>
    </div>
  );
};

export const PageCanvas = React.memo(PageCanvasInner);
