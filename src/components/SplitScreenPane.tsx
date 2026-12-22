import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  ClipboardPaste,
  Copy,
  Eraser,
  ExternalLink,
  FileText,
  Globe,
  Highlighter,
  MessageSquare,
  PenTool,
  RefreshCw,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { FolioDocument, PageData, Stroke, StrokePoint, ToolSettings, ToolType } from '../types/folio';
import { createEmptyPage, getPage, savePage } from '../db/storage';
import { drawStroke } from '../utils/strokeMath';
import { renderPaperTemplate } from '../utils/templates';
import { getPreloadedPdfPage, renderPdfPageToCanvas } from '../utils/pdfEngine';

export type SplitTab = 'chatgpt' | 'doc' | 'web';

interface SavedQa {
  id: string;
  q: string;
  a: string;
  ts: number;
}

const PROMPT_TEMPLATES = [
  { label: 'Explain simply', prefix: 'Explain this simply with an example:\n' },
  { label: 'Step-by-step', prefix: 'Solve step-by-step and show formulas:\n' },
  { label: 'Summarize', prefix: 'Summarize into short bullet points:\n' },
  { label: 'Quiz me', prefix: 'Make 3 quick practice questions about:\n' },
  { label: 'Key takeaways', prefix: 'List the most important exam points from:\n' },
];

const QUICK_WEB_SITES = [
  { label: 'Wikipedia', url: 'https://en.m.wikipedia.org' },
  { label: 'Desmos Calc', url: 'https://www.desmos.com/calculator' },
  { label: 'GeoGebra', url: 'https://www.geogebra.org/calculator' },
];

interface SplitScreenPaneProps {
  doc: FolioDocument;
  allDocs: FolioDocument[];
  currentPage: number;
  tab: SplitTab;
  onTabChange: (t: SplitTab) => void;
  splitPct: number;
  onSplitPctChange: (pct: number) => void;
  swapped: boolean;
  onToggleSwap: () => void;
  stacked: boolean;
  onToggleStacked: () => void;
  onClose: () => void;
  onDropTextToPage: (text: string) => void;
  onDropStickyToPage: (text: string) => void;
  activeTool?: ToolType;
  toolSettings?: ToolSettings;
  onSecondPageUpdated?: (page: PageData) => void;
}

/** Interactive scaled page canvas for the Split Screen "2nd Page" viewer — supports live pen, highlighter & eraser! */
const SplitPagePreview: React.FC<{
  targetDoc: FolioDocument;
  pageNumber: number;
  drawMode: 'pen' | 'highlighter' | 'eraser' | 'view';
  toolSettings?: ToolSettings;
  undoSignal: number;
  onSaved?: (page: PageData) => void;
}> = ({ targetDoc, pageNumber, drawMode, toolSettings, undoSignal, onSaved }) => {
  const bgRef = useRef<HTMLCanvasElement | null>(null);
  const inkRef = useRef<HTMLCanvasElement | null>(null);
  const [pageData, setPageData] = useState<PageData | null>(null);
  const liveStrokeRef = useRef<Stroke | null>(null);
  const undoStackRef = useRef<PageData[]>([]);

  useEffect(() => {
    let alive = true;
    undoStackRef.current = [];
    getPage(targetDoc.id, pageNumber).then((pd) => {
      if (alive) setPageData(pd || createEmptyPage(targetDoc.id, pageNumber));
    });
    return () => {
      alive = false;
    };
  }, [targetDoc.id, pageNumber]);

  const redrawInk = (data: PageData | null, live?: Stroke | null) => {
    const ink = inkRef.current;
    if (!ink) return;
    if (ink.width !== targetDoc.pageWidth) ink.width = targetDoc.pageWidth;
    if (ink.height !== targetDoc.pageHeight) ink.height = targetDoc.pageHeight;
    const ctx = ink.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, ink.width, ink.height);
    if (data) {
      for (const s of data.strokes) drawStroke(ctx, s);
    }
    if (live) drawStroke(ctx, live);
  };

  useEffect(() => {
    const bg = bgRef.current;
    if (!bg) return;
    bg.width = targetDoc.pageWidth;
    bg.height = targetDoc.pageHeight;
    const ctx = bg.getContext('2d');
    if (!ctx) return;

    if (targetDoc.kind === 'pdf' && targetDoc.pdfBlobId) {
      const pre = getPreloadedPdfPage(targetDoc.pdfBlobId, pageNumber);
      if (pre && pre.width > 0 && pre.height > 0) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, bg.width, bg.height);
        ctx.drawImage(pre, 0, 0, bg.width, bg.height);
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, bg.width, bg.height);
        renderPdfPageToCanvas(targetDoc.pdfBlobId, pageNumber, bg, bg.width, bg.height, 1).catch(() => {});
      }
    } else {
      renderPaperTemplate(
        ctx,
        bg.width,
        bg.height,
        pageData?.templateOverride || targetDoc.template,
        pageData?.colorOverride || targetDoc.paperColor
      );
    }
  }, [targetDoc, pageNumber, pageData?.templateOverride, pageData?.colorOverride]);

  useEffect(() => {
    redrawInk(pageData, liveStrokeRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetDoc.pageWidth, targetDoc.pageHeight, pageData]);

  // Handle undo trigger from mini bar
  const prevUndoRef = useRef(undoSignal);
  useEffect(() => {
    if (undoSignal === prevUndoRef.current) return;
    prevUndoRef.current = undoSignal;
    const prev = undoStackRef.current.pop();
    if (!prev) return;
    setPageData(prev);
    savePage(prev).catch(() => {});
    onSaved?.(prev);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [undoSignal]);

  const toLogical = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * targetDoc.pageWidth,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * targetDoc.pageHeight,
      p: e.pressure && e.pressure > 0 ? e.pressure : 0.55,
      t: Date.now(),
    };
  };

  const eraseAt = (pt: StrokePoint) => {
    if (!pageData) return;
    const r = Math.max(16, (toolSettings?.eraserSize || 20));
    const filtered = pageData.strokes.filter(
      (s) => !s.points.some((sp) => Math.hypot(sp.x - pt.x, sp.y - pt.y) < r)
    );
    if (filtered.length !== pageData.strokes.length) {
      undoStackRef.current.push(pageData);
      if (undoStackRef.current.length > 25) undoStackRef.current.shift();
      const updated: PageData = { ...pageData, strokes: filtered, updatedAt: Date.now() };
      setPageData(updated);
      savePage(updated).catch(() => {});
      onSaved?.(updated);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawMode === 'view' || !pageData) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toLogical(e);
    if (drawMode === 'eraser') {
      eraseAt(pt);
      return;
    }
    const isHl = drawMode === 'highlighter';
    const stroke: Stroke = {
      id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tool: isHl ? 'highlighter' : 'fountain',
      color: isHl ? toolSettings?.highlighterColor || '#FACC15' : toolSettings?.color || '#1D4ED8',
      width: isHl ? toolSettings?.highlighterWidth || 18 : toolSettings?.width || 2.8,
      opacity: isHl ? toolSettings?.highlighterOpacity || 0.35 : toolSettings?.opacity || 1,
      points: [pt],
      highlighterBehind: isHl,
    };
    liveStrokeRef.current = stroke;
    redrawInk(pageData, stroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawMode === 'view') return;
    if (drawMode === 'eraser' && e.buttons === 1) {
      e.preventDefault();
      eraseAt(toLogical(e));
      return;
    }
    const live = liveStrokeRef.current;
    if (!live) return;
    e.preventDefault();
    live.points.push(toLogical(e));
    redrawInk(pageData, live);
  };

  const handlePointerUp = () => {
    const live = liveStrokeRef.current;
    if (!live || !pageData) return;
    liveStrokeRef.current = null;
    if (live.points.length < 1) return;
    undoStackRef.current.push(pageData);
    if (undoStackRef.current.length > 25) undoStackRef.current.shift();
    const updated: PageData = {
      ...pageData,
      strokes: [...pageData.strokes, live],
      updatedAt: Date.now(),
    };
    setPageData(updated);
    savePage(updated).catch(() => {});
    onSaved?.(updated);
  };

  return (
    <div
      style={{ aspectRatio: `${targetDoc.pageWidth} / ${targetDoc.pageHeight}` }}
      className="relative w-full bg-white rounded-lg border border-slate-300 dark:border-slate-700 shadow-sm overflow-hidden"
    >
      <canvas ref={bgRef} className="absolute inset-0 w-full h-full object-contain pointer-events-none" />
      <canvas
        ref={inkRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`absolute inset-0 w-full h-full object-contain touch-none ${
          drawMode === 'view' ? 'cursor-default' : drawMode === 'eraser' ? 'cursor-cell' : 'cursor-crosshair'
        }`}
      />
      {pageData && pageData.texts.length > 0 && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {pageData.texts.map((t) => (
            <div
              key={t.id}
              style={{
                left: `${(t.x / targetDoc.pageWidth) * 100}%`,
                top: `${(t.y / targetDoc.pageHeight) * 100}%`,
                color: t.color,
                fontSize: `${Math.max(5, (t.fontSize / targetDoc.pageWidth) * 320)}px`,
                fontWeight: t.bold ? 700 : 400,
              }}
              className="absolute whitespace-pre-wrap leading-tight max-w-[80%]"
            >
              {t.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const SplitScreenPane: React.FC<SplitScreenPaneProps> = ({
  doc,
  allDocs,
  currentPage,
  tab,
  onTabChange,
  splitPct,
  onSplitPctChange,
  swapped,
  onToggleSwap,
  stacked,
  onToggleStacked,
  onClose,
  onDropTextToPage,
  onDropStickyToPage,
  activeTool,
  toolSettings,
  onSecondPageUpdated,
}) => {
  const [splitDrawMode, setSplitDrawMode] = useState<'pen' | 'highlighter' | 'eraser' | 'view'>('pen');
  const [splitUndoSignal, setSplitUndoSignal] = useState(0);

  useEffect(() => {
    if (activeTool === 'highlighter') setSplitDrawMode('highlighter');
    else if (activeTool === 'eraser') setSplitDrawMode('eraser');
    else if (activeTool === 'fountain' || activeTool === 'ballpoint' || activeTool === 'brush') setSplitDrawMode('pen');
    else if (activeTool === 'pan') setSplitDrawMode('view');
  }, [activeTool]);

  // ChatGPT Companion state
  const qaStorageKey = `folio_chatgpt_qa_${doc.id}`;
  const [question, setQuestion] = useState('');
  const [answerDraft, setAnswerDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const [savedQas, setSavedQas] = useState<SavedQa[]>(() => {
    try {
      const raw = localStorage.getItem(qaStorageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(qaStorageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      setSavedQas(Array.isArray(parsed) ? parsed : []);
    } catch {
      setSavedQas([]);
    }
  }, [qaStorageKey]);

  const persistQas = (next: SavedQa[]) => {
    setSavedQas(next);
    try {
      localStorage.setItem(qaStorageKey, JSON.stringify(next));
    } catch {
      // ignore quota
    }
  };

  // 2nd Page Viewer state
  const [refDocId, setRefDocId] = useState<string>(doc.id);
  const [refPageNum, setRefPageNum] = useState<number>(Math.min(doc.pageCount, currentPage + 1 <= doc.pageCount ? currentPage + 1 : 1));
  const refDoc = useMemo(
    () => allDocs.find((d) => d.id === refDocId) || doc,
    [allDocs, refDocId, doc]
  );

  // Web Embed state
  const [webInput, setWebInput] = useState('https://en.m.wikipedia.org');
  const [webUrl, setWebUrl] = useState('https://en.m.wikipedia.org');
  const [webReloadKey, setWebReloadKey] = useState(0);

  const handleCopyPrompt = async () => {
    const text = question.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // fallback silently
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleSaveQa = () => {
    const q = question.trim();
    const a = answerDraft.trim();
    if (!q && !a) return;
    const item: SavedQa = {
      id: `qa_${Date.now()}`,
      q: q || 'ChatGPT Note',
      a,
      ts: Date.now(),
    };
    persistQas([item, ...savedQas].slice(0, 30));
    setAnswerDraft('');
    setQuestion('');
  };

  const handleGoWeb = (e: React.FormEvent) => {
    e.preventDefault();
    let target = webInput.trim();
    if (!target) return;
    if (!/^https?:\/\//i.test(target)) target = `https://${target}`;
    setWebInput(target);
    setWebUrl(target);
    setWebReloadKey((k) => k + 1);
  };

  const handlePasteAnswer = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip && clip.trim()) {
        setAnswerDraft((prev) => (prev.trim() ? `${prev.trim()}\n${clip.trim()}` : clip.trim()));
      }
    } catch {
      // Clipboard permission may require manual Ctrl+V
    }
  };

  const isFrameBlockedUrl = /(^https?:\/\/)?(www\.)?(chatgpt\.com|chat\.openai\.com|openai\.com|claude\.ai|gemini\.google\.com|google\.com\/search)(\/|$|\?)/i.test(
    webUrl.trim()
  );

  return (
    <aside
      style={
        stacked
          ? { height: `${splitPct}%`, width: '100%' }
          : { width: `${splitPct}%`, minWidth: '240px', maxWidth: '75%' }
      }
      className="shrink-0 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden z-20"
    >
      {/* Top Bar: Mode Tabs + Resize / Swap / Close */}
      <div className="shrink-0 px-2.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-2">
        <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => onTabChange('chatgpt')}
            className={`px-2 py-1 rounded-md flex items-center gap-1 whitespace-nowrap ${
              tab === 'chatgpt'
                ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <MessageSquare className="w-3 h-3" />
            ChatGPT
          </button>
          <button
            type="button"
            onClick={() => onTabChange('doc')}
            className={`px-2 py-1 rounded-md flex items-center gap-1 whitespace-nowrap ${
              tab === 'doc'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <BookOpen className="w-3 h-3" />
            2nd Page
          </button>
          <button
            type="button"
            onClick={() => onTabChange('web')}
            className={`px-2 py-1 rounded-md flex items-center gap-1 whitespace-nowrap ${
              tab === 'web'
                ? 'bg-white dark:bg-slate-900 text-violet-600 dark:text-violet-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Globe className="w-3 h-3" />
            Web
          </button>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onToggleStacked}
            title={stacked ? 'Switch to left/right split' : 'Switch to top/bottom split'}
            className="px-1.5 py-1 rounded text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
          >
            {stacked ? 'H' : 'V'}
          </button>
          <button
            type="button"
            onClick={onToggleSwap}
            title={swapped ? 'Move pane right/bottom' : 'Move pane left/top'}
            className="p-1 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close split screen"
            className="p-1 rounded text-slate-500 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/60"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Quick Size Presets */}
      <div className="shrink-0 px-2.5 py-1 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[10px] text-slate-500">
        <span>Drag border to resize</span>
        <div className="flex items-center gap-1">
          {[30, 42, 50, 65].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onSplitPctChange(p)}
              className={`px-1.5 py-0.5 rounded font-mono ${
                Math.abs(splitPct - p) <= 2
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {p}%
            </button>
          ))}
        </div>
      </div>

      {/* Body Content */}
      {tab === 'chatgpt' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
          {/* Direct Logged-In ChatGPT Launcher Card */}
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2">
            <div>
              <div className="font-bold text-emerald-900 dark:text-emerald-200 text-sm">
                ChatGPT Side-by-Side
              </div>
              <p className="text-[11px] text-emerald-800/90 dark:text-emerald-300/90 leading-snug mt-1">
                OpenAI blocks <span className="font-mono">chatgpt.com</span> from loading inside any website&apos;s iframe for login security (browsers show &ldquo;refused to connect&rdquo;). Keep both open together in one step:
              </p>
              <div className="mt-1.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-emerald-200/80 dark:border-emerald-800/70 px-2.5 py-1.5 text-[10px] text-emerald-900 dark:text-emerald-200 space-y-0.5 leading-snug">
                <div><span className="font-semibold">Edge / Chrome / Arc:</span> Open ChatGPT in Split Tab or Sidebar</div>
                <div><span className="font-semibold">iPad / Tablet:</span> Drag ChatGPT beside Bookit in Split View</div>
                <div><span className="font-semibold">Windows / Mac:</span> Snap side-by-side (<span className="font-mono">Win+←/→</span>)</div>
              </div>
            </div>
            <a
              href="https://chatgpt.com/"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                if (question.trim()) {
                  navigator.clipboard?.writeText(question.trim()).catch(() => {});
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1800);
                }
              }}
              className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-sm"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {question.trim() ? 'Copy Question & Open ChatGPT' : 'Open ChatGPT (Login)'}
            </a>
          </div>

          {/* Prompt Templates */}
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-700 dark:text-slate-200 text-[11px]">
              Ask ChatGPT
            </div>
            <div className="flex flex-wrap gap-1">
              {PROMPT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() =>
                    setQuestion((prev) =>
                      prev.startsWith(tpl.prefix) ? prev : `${tpl.prefix}${prev}`
                    )
                  }
                  className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[10px] font-medium text-slate-700 dark:text-slate-200"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              rows={3}
              placeholder="Type your question for ChatGPT here..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 resize-none"
            />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!question.trim()}
                onClick={handleCopyPrompt}
                className="flex-1 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 disabled:opacity-40 font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied!' : 'Copy Prompt'}
              </button>
              <a
                href="https://chatgpt.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold flex items-center gap-1"
              >
                Go
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Paste Answer -> Drop directly onto Notebook Page */}
          <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold text-slate-700 dark:text-slate-200 text-[11px]">
                Paste ChatGPT Answer → Notebook
              </div>
              <button
                type="button"
                onClick={handlePasteAnswer}
                className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                title="Paste answer straight from your clipboard"
              >
                <ClipboardPaste className="w-3 h-3" />
                Paste
              </button>
            </div>
            <textarea
              value={answerDraft}
              onChange={(e) => setAnswerDraft(e.target.value)}
              rows={4}
              placeholder="Paste the answer from ChatGPT here to save or drop right onto your page..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 resize-none"
            />
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={!answerDraft.trim()}
                onClick={() => {
                  onDropTextToPage(answerDraft.trim());
                  handleSaveQa();
                }}
                className="py-1.5 px-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-semibold flex items-center justify-center gap-1 text-[11px]"
              >
                <Type className="w-3 h-3" />
                Text
              </button>
              <button
                type="button"
                disabled={!answerDraft.trim()}
                onClick={() => {
                  onDropStickyToPage(answerDraft.trim());
                  handleSaveQa();
                }}
                className="py-1.5 px-2 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white font-semibold flex items-center justify-center gap-1 text-[11px]"
              >
                <StickyNote className="w-3 h-3" />
                Sticky
              </button>
              <button
                type="button"
                disabled={!answerDraft.trim() && !question.trim()}
                onClick={handleSaveQa}
                className="py-1.5 px-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 font-semibold text-slate-700 dark:text-slate-200 text-[11px]"
              >
                Save Q&amp;A
              </button>
            </div>
          </div>

          {/* Saved Q&As */}
          {savedQas.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <span>Saved Q&amp;As ({savedQas.length})</span>
                <button
                  type="button"
                  onClick={() => persistQas([])}
                  className="text-[10px] text-rose-500 hover:underline"
                >
                  Clear all
                </button>
              </div>
              <div className="space-y-2">
                {savedQas.map((qa) => (
                  <div
                    key={qa.id}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 space-y-1"
                  >
                    <div className="flex items-start justify-between gap-1">
                      <div className="font-semibold text-slate-800 dark:text-slate-100 text-[11px] leading-snug">
                        {qa.q}
                      </div>
                      <button
                        type="button"
                        onClick={() => persistQas(savedQas.filter((item) => item.id !== qa.id))}
                        className="text-slate-400 hover:text-rose-500 p-0.5 shrink-0"
                        title="Delete Q&A"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    {qa.a && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-snug">
                        {qa.a}
                      </div>
                    )}
                    {qa.a && (
                      <div className="flex items-center gap-1 pt-1">
                        <button
                          type="button"
                          onClick={() => onDropTextToPage(qa.a)}
                          className="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-[10px] font-medium"
                        >
                          + Text
                        </button>
                        <button
                          type="button"
                          onClick={() => onDropStickyToPage(qa.a)}
                          className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-[10px] font-medium"
                        >
                          + Sticky
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'doc' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs flex flex-col">
          <div className="flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <select
              value={refDocId}
              onChange={(e) => {
                setRefDocId(e.target.value);
                setRefPageNum(1);
              }}
              className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            >
              {allDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.id === doc.id ? `${d.title} (this doc)` : d.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800 rounded-lg px-2 py-1.5">
            <button
              type="button"
              disabled={refPageNum <= 1}
              onClick={() => setRefPageNum((p) => Math.max(1, p - 1))}
              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-35"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200">
              Page {refPageNum} / {refDoc.pageCount}
            </span>
            <button
              type="button"
              disabled={refPageNum >= refDoc.pageCount}
              onClick={() => setRefPageNum((p) => Math.min(refDoc.pageCount, p + 1))}
              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-35"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg px-2 py-1 text-[11px]">
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setSplitDrawMode('pen')}
                className={`px-2 py-1 rounded-md font-semibold flex items-center gap-1 ${
                  splitDrawMode === 'pen'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                }`}
                title="Write on 2nd screen with active pen color"
              >
                <PenTool className="w-3 h-3" /> Pen
              </button>
              <button
                type="button"
                onClick={() => setSplitDrawMode('highlighter')}
                className={`px-2 py-1 rounded-md font-semibold flex items-center gap-1 ${
                  splitDrawMode === 'highlighter'
                    ? 'bg-amber-400 text-slate-900'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                }`}
                title="Highlight on 2nd screen"
              >
                <Highlighter className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setSplitDrawMode('eraser')}
                className={`px-2 py-1 rounded-md font-semibold flex items-center gap-1 ${
                  splitDrawMode === 'eraser'
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                }`}
                title="Erase on 2nd screen"
              >
                <Eraser className="w-3 h-3" />
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSplitUndoSignal((u) => u + 1)}
                className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                title="Undo on 2nd screen"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSplitDrawMode(splitDrawMode === 'view' ? 'pen' : 'view')}
                className="px-1.5 py-0.5 rounded text-[10px] font-medium text-slate-500 hover:bg-white dark:hover:bg-slate-700"
              >
                {splitDrawMode === 'view' ? 'Read' : 'Draw'}
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-[240px]">
            <SplitPagePreview
              targetDoc={refDoc}
              pageNumber={refPageNum}
              drawMode={splitDrawMode}
              toolSettings={toolSettings}
              undoSignal={splitUndoSignal}
              onSaved={onSecondPageUpdated}
            />
          </div>
        </div>
      )}

      {tab === 'web' && (
        <div className="flex-1 flex flex-col min-h-0">
          <form
            onSubmit={handleGoWeb}
            className="shrink-0 p-2 border-b border-slate-200 dark:border-slate-800 space-y-1.5"
          >
            <div className="flex items-center gap-1">
              <input
                value={webInput}
                onChange={(e) => setWebInput(e.target.value)}
                placeholder="https://en.m.wikipedia.org"
                className="flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-violet-500"
              />
              <button
                type="button"
                onClick={() => setWebReloadKey((k) => k + 1)}
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Reload"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
              <a
                href={webUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Open in new tab"
              >
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="flex flex-wrap gap-1">
              {QUICK_WEB_SITES.map((site) => (
                <button
                  key={site.label}
                  type="button"
                  onClick={() => {
                    setWebInput(site.url);
                    setWebUrl(site.url);
                    setWebReloadKey((k) => k + 1);
                  }}
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-violet-100 dark:hover:bg-violet-950/60 text-[10px] font-medium text-slate-700 dark:text-slate-200"
                >
                  {site.label}
                </button>
              ))}
            </div>
          </form>
          {isFrameBlockedUrl ? (
            <div className="flex-1 p-5 flex flex-col items-center justify-center text-center gap-3 bg-slate-50 dark:bg-slate-950/50">
              <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-950/60 flex items-center justify-center text-amber-700 dark:text-amber-300">
                <Globe className="w-5 h-5" />
              </div>
              <div className="space-y-1 max-w-xs">
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  This site blocks side-panel embedding
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  Sites like ChatGPT, Claude, Gemini, and Google block iframe embedding in browsers for login security. Open it beside Bookit using your browser&apos;s Split View / Sidebar, or use embeddable sites like Wikipedia, Desmos, and GeoGebra here.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={webUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Site
                </a>
                <button
                  type="button"
                  onClick={() => onTabChange('chatgpt')}
                  className="px-3.5 py-2 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 text-xs font-semibold"
                >
                  ChatGPT Companion
                </button>
              </div>
            </div>
          ) : (
            <iframe
              key={webReloadKey}
              src={webUrl}
              title="Study web reference"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              className="flex-1 w-full border-0 bg-white"
            />
          )}
        </div>
      )}
    </aside>
  );
};
