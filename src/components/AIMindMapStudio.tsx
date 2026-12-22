import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Brain,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Eye,
  FileDown,
  FileText,
  GitBranch,
  Highlighter,
  Layers,
  LayoutGrid,
  LineChart,
  Minus,
  Network,
  PieChart,
  RefreshCw,
  Save,
  Sparkles,
  Square,
  Table2,
  Timer,
  X,
} from 'lucide-react';
import type { Bookmark, Flashcard, FolioDocument, PageData } from '../types/folio';
import { createEmptyPage, saveDocument, savePage } from '../db/storage';
import {
  VISUAL_OPTIONS,
  type AITransformResult,
  type ContentUnitKind,
  type HighlightSnippet,
  type MindMapNode,
  type VisualType,
} from '../types/aiStudio';
import {
  buildSelectableLibrary,
  buildSelectionPayload,
  exportAIResultToPdf,
  exportSvgElementToPng,
  formatResultAsNoteText,
  getTriState,
} from '../utils/contentSelector';
import { InteractiveMindMap } from './InteractiveMindMap';
import { AIVisualRenderer } from './AIVisualRenderer';

type StudioStep = 'select' | 'preview' | 'results';
type ResultTab = 'summary' | 'mindmap' | 'charts' | 'keypoints' | 'concepts';

interface AIMindMapStudioProps {
  docs: FolioDocument[];
  pagesByDoc: Map<string, PageData[]>;
  bookmarks: Bookmark[];
  flashcards: Flashcard[];
  activeDocId?: string;
  onOpenDoc: (docId: string, page?: number) => void;
  onCloseHub?: () => void;
  onSavedToNotes?: (docId: string, pageNumber?: number, isNewDoc?: boolean) => void;
}

const VISUAL_ICON: Record<VisualType, React.ReactNode> = {
  mindmap: <Brain className="w-4 h-4" />,
  flowchart: <GitBranch className="w-4 h-4" />,
  bar: <BarChart3 className="w-4 h-4" />,
  pie: <PieChart className="w-4 h-4" />,
  line: <LineChart className="w-4 h-4" />,
  'concept-map': <Network className="w-4 h-4" />,
  hierarchical: <Layers className="w-4 h-4" />,
  timeline: <Timer className="w-4 h-4" />,
  comparison: <Table2 className="w-4 h-4" />,
  infographic: <LayoutGrid className="w-4 h-4" />,
};

const KIND_BADGE: Record<ContentUnitKind, { label: string; cls: string }> = {
  heading: { label: 'Heading', cls: 'bg-violet-100 dark:bg-violet-900/60 text-violet-700 dark:text-violet-200' },
  subheading: { label: 'Subheading', cls: 'bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-200' },
  paragraph: { label: 'Paragraph', cls: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300' },
  bullet: { label: 'Bullet', cls: 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-200' },
  bookmark: { label: 'Bookmark', cls: 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-200' },
  flashcard: { label: 'Flashcard', cls: 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-200' },
  sticky: { label: 'Sticky', cls: 'bg-yellow-100 dark:bg-yellow-900/50 text-yellow-700 dark:text-yellow-200' },
  scratchpad: { label: 'Scratchpad', cls: 'bg-pink-100 dark:bg-pink-900/50 text-pink-700 dark:text-pink-200' },
};

const TriCheckbox: React.FC<{
  state: 'all' | 'some' | 'none';
  onClick: (e: React.MouseEvent) => void;
  ariaLabel: string;
}> = ({ state, onClick, ariaLabel }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={ariaLabel}
    aria-checked={state === 'all' ? true : state === 'some' ? 'mixed' : false}
    role="checkbox"
    className={`w-4 h-4 rounded shrink-0 flex items-center justify-center border transition-all ${
      state === 'all'
        ? 'bg-violet-600 border-violet-600 text-white'
        : state === 'some'
        ? 'bg-violet-100 dark:bg-violet-900/60 border-violet-500 text-violet-700 dark:text-violet-200'
        : 'bg-white dark:bg-[#231A38] border-violet-300 dark:border-violet-700 hover:border-violet-500'
    }`}
  >
    {state === 'all' && <Check className="w-3 h-3 stroke-[3]" />}
    {state === 'some' && <Minus className="w-3 h-3 stroke-[3]" />}
  </button>
);

export const AIMindMapStudio: React.FC<AIMindMapStudioProps> = ({
  docs,
  pagesByDoc,
  bookmarks,
  flashcards,
  activeDocId,
  onOpenDoc,
  onCloseHub,
  onSavedToNotes,
}) => {
  const library = useMemo(
    () => buildSelectableLibrary(docs, pagesByDoc, bookmarks, flashcards),
    [docs, pagesByDoc, bookmarks, flashcards]
  );

  const [step, setStep] = useState<StudioStep>('select');
  const [selectMultiple, setSelectMultiple] = useState(true);
  const [focusedDocId, setFocusedDocId] = useState<string>(activeDocId || docs[0]?.id || '');
  const [expandedDocIds, setExpandedDocIds] = useState<Set<string>>(() => new Set(activeDocId ? [activeDocId] : docs[0] ? [docs[0].id] : []));
  const [focusedPageKey, setFocusedPageKey] = useState<string>('all'); // 'all' or `${docId}:${pageNumber}`
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [highlights, setHighlights] = useState<HighlightSnippet[]>([]);
  const [filterKind, setFilterKind] = useState<'all' | 'heading' | 'paragraph' | 'bullet'>('all');
  const [highlightNotice, setHighlightNotice] = useState('');

  // Generation & Results State
  const [chosenVisual, setChosenVisual] = useState<VisualType>('mindmap');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const [result, setResult] = useState<AITransformResult | null>(null);
  const [resultTab, setResultTab] = useState<ResultTab>('summary');
  const [chartVisual, setChartVisual] = useState<VisualType>('flowchart');
  const [regenerateHint, setRegenerateHint] = useState('');
  const [editingResult, setEditingResult] = useState(false);
  const [saveTargetId, setSaveTargetId] = useState<string>('new');
  const [statusMsg, setStatusMsg] = useState('');
  const [copyDone, setCopyDone] = useState(false);

  const mindMapSvgRef = useRef<SVGSVGElement | null>(null);
  const chartSvgRef = useRef<SVGSVGElement | null>(null);

  // Sync focused doc when activeDocId or docs list loads
  useEffect(() => {
    if (!focusedDocId && (activeDocId || docs[0]?.id)) {
      const id = activeDocId || docs[0].id;
      setFocusedDocId(id);
      setExpandedDocIds(new Set([id]));
    }
  }, [activeDocId, docs, focusedDocId]);

  const focusedDoc = useMemo(
    () => library.find((d) => d.docId === focusedDocId) || library[0] || null,
    [library, focusedDocId]
  );

  const allUnitIds = useMemo(
    () => library.flatMap((d) => d.pages.flatMap((p) => p.units.map((u) => u.id))),
    [library]
  );

  const payload = useMemo(
    () => buildSelectionPayload(library, selectedIds, highlights),
    [library, selectedIds, highlights]
  );

  const flashNotice = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), 3200);
  };

  // --- REAL WORKING SELECTION HANDLERS ---
  const toggleUnit = (unitId: string, docId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (!selectMultiple) {
        // Keep only units from this doc if single-note mode
        for (const id of Array.from(next)) {
          if (!id.startsWith(`u:${docId}:`)) next.delete(id);
        }
      }
      if (next.has(unitId)) next.delete(unitId);
      else next.add(unitId);
      return next;
    });
  };

  const toggleIdsBatch = (ids: string[], docId?: string) => {
    if (ids.length === 0) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (!selectMultiple && docId) {
        for (const id of Array.from(next)) {
          if (!id.startsWith(`u:${docId}:`)) next.delete(id);
        }
      }
      const state = getTriState(ids, prev);
      if (state === 'all') {
        ids.forEach((id) => next.delete(id));
      } else {
        ids.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    setSelectMultiple(true);
    setSelectedIds(new Set(allUnitIds));
  };

  const handleDeselectAll = () => {
    setSelectedIds(new Set());
    setHighlights([]);
  };

  const handleAddHighlightedText = () => {
    const sel = window.getSelection()?.toString().trim() || '';
    if (!sel || sel.length < 3) {
      setHighlightNotice('Highlight any text inside the reader pane below, then tap this button.');
      setTimeout(() => setHighlightNotice(''), 3000);
      return;
    }
    if (!focusedDoc) return;
    const pageNum = focusedPageKey === 'all' ? (focusedDoc.pages[0]?.pageNumber ?? 1) : Number(focusedPageKey.split(':')[1] || 1);
    const snippet: HighlightSnippet = {
      id: `hl_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      docId: focusedDoc.docId,
      docTitle: focusedDoc.title,
      pageNumber: pageNum,
      text: sel,
      createdAt: Date.now(),
    };
    setHighlights((prev) => [snippet, ...prev]);
    window.getSelection()?.removeAllRanges();
    setHighlightNotice('Added highlighted excerpt to selection!');
    setTimeout(() => setHighlightNotice(''), 2500);
  };

  // --- REAL AI TRANSFORMATION ---
  const handleGenerate = async (overrideVisual?: VisualType, hint?: string) => {
    const targetVisual = overrideVisual || chosenVisual;
    if (payload.totalItems === 0 || !payload.compiledText) {
      setGenError('Select at least one note, page, paragraph, heading, bullet, or highlighted snippet first.');
      return;
    }

    setGenerating(true);
    setGenError('');
    try {
      const resp = await fetch('/api/ai/transform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          selectedText: payload.compiledText,
          requestedVisual: targetVisual,
          regenerateHint: hint || undefined,
          stats: {
            notesCount: payload.notesCount,
            pagesCount: payload.pagesCount,
            paragraphsCount: payload.paragraphsCount,
            headingsCount: payload.headingsCount,
            bulletsCount: payload.bulletsCount,
            highlightsCount: payload.highlightsCount,
          },
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || `Request failed (${resp.status}).`);
      }
      const generated = data.result as AITransformResult;
      if (!generated?.summary || !generated?.mindMap) {
        throw new Error('The AI response was incomplete. Please try regenerating.');
      }
      setResult(generated);
      // Set chart sub-view intelligently
      if (targetVisual !== 'mindmap') {
        setChartVisual(targetVisual);
        setResultTab('charts');
      } else {
        setChartVisual(generated.chartAnalysis?.recommendedVisual || 'flowchart');
        setResultTab('summary');
      }
      setStep('results');
      setRegenerateHint('');
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Unable to generate right now.');
    } finally {
      setGenerating(false);
    }
  };

  // --- SAVE GENERATED RESULT DIRECTLY INTO EXISTING OR NEW NOTE ---
  const handleSaveToNotes = async () => {
    if (!result) return;
    const content = formatResultAsNoteText(result);
    const now = Date.now();

    if (saveTargetId === 'new') {
      const newDoc: FolioDocument = {
        id: `doc_${now}_${Math.random().toString(36).slice(2, 6)}`,
        title: `AI Summary · ${result.summary.mainTopic}`.slice(0, 64),
        folder: focusedDoc?.folder || 'General',
        kind: 'notebook',
        pageCount: 1,
        pageWidth: 816,
        pageHeight: 1056,
        template: 'ruled',
        paperColor: 'white',
        coverColor: '#4C1D95',
        coverAccent: '#C4B5FD',
        lastPage: 1,
        createdAt: now,
        updatedAt: now,
        tags: ['AI Summary', 'Mind Map'],
        favorite: false,
      };
      const page = createEmptyPage(newDoc.id, 1);
      page.texts.push({
        id: `txt_${now}`,
        x: 48,
        y: 52,
        width: 720,
        text: content,
        color: '#1E1633',
        fontSize: 13,
        bold: false,
        italic: false,
        fontFamily: 'sans',
      });
      await saveDocument(newDoc);
      await savePage(page);
      flashNotice('Saved new notebook to your library!');
      onSavedToNotes?.(newDoc.id, 1, true);
    } else {
      const targetDoc = docs.find((d) => d.id === saveTargetId);
      if (!targetDoc) return;
      const newPageNum = targetDoc.pageCount + 1;
      const page = createEmptyPage(targetDoc.id, newPageNum);
      page.texts.push({
        id: `txt_${now}`,
        x: 48,
        y: 52,
        width: 720,
        text: content,
        color: '#1E1633',
        fontSize: 13,
        bold: false,
        italic: false,
        fontFamily: 'sans',
      });
      await savePage(page);
      await saveDocument({ ...targetDoc, pageCount: newPageNum, lastPage: newPageNum, updatedAt: now });
      flashNotice(`Saved as Page ${newPageNum} in "${targetDoc.title}"!`);
      onSavedToNotes?.(targetDoc.id, newPageNum, false);
    }
  };

  const handleCopySummary = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(formatResultAsNoteText(result));
    setCopyDone(true);
    setTimeout(() => setCopyDone(false), 2000);
  };

  const handleDownloadPdf = async () => {
    if (!result) return;
    const svgEl = resultTab === 'charts' ? chartSvgRef.current : mindMapSvgRef.current;
    await exportAIResultToPdf(result, svgEl);
    flashNotice('Downloaded PDF study report!');
  };

  const handleExportActivePng = async () => {
    if (!result) return;
    const el = resultTab === 'charts' && chartSvgRef.current ? chartSvgRef.current : mindMapSvgRef.current;
    if (!el) {
      flashNotice('Open the Mind Map or Charts tab to export an image.');
      return;
    }
    await exportSvgElementToPng(
      el,
      `${result.summary.mainTopic.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'bookit-visual'}.png`
    );
    flashNotice('Exported diagram PNG!');
  };

  const visiblePages = useMemo(() => {
    if (!focusedDoc) return [];
    if (focusedPageKey === 'all') return focusedDoc.pages;
    const [, pStr] = focusedPageKey.split(':');
    const pNum = Number(pStr);
    return focusedDoc.pages.filter((p) => p.pageNumber === pNum);
  }, [focusedDoc, focusedPageKey]);

  const totalLibraryUnits = allUnitIds.length;

  return (
    <div className="space-y-4">
      {/* Studio Header + 3-Step Workflow Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-violet-200/70 dark:border-violet-900/60">
        <div>
          <h3 className="text-base font-bold text-[#1E1633] dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-violet-600" />
            AI Mind Map &amp; Visual Studio
          </h3>
          <p className="text-xs text-[#6B5D8E] dark:text-[#B3A5D4]">
            Select exact notes, pages, headings, paragraphs, bullets, or highlights — AI transforms strictly what you choose.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-violet-50 dark:bg-[#221A36] border border-violet-200/70 dark:border-violet-800/60 text-[11px] font-semibold">
          {(
            [
              { id: 'select', label: '1. Select Content' },
              { id: 'preview', label: '2. Preview & Visual' },
              { id: 'results', label: '3. Results', disabled: !result },
            ] as Array<{ id: StudioStep; label: string; disabled?: boolean }>
          ).map((s) => (
            <button
              key={s.id}
              type="button"
              disabled={s.disabled}
              onClick={() => setStep(s.id)}
              className={`px-3 py-1.5 rounded-xl transition-all whitespace-nowrap ${
                step === s.id
                  ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-sm'
                  : s.disabled
                  ? 'text-purple-300 dark:text-purple-700 cursor-not-allowed'
                  : 'text-purple-800 dark:text-purple-200 hover:bg-violet-100 dark:hover:bg-violet-900/40'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Selection Counter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-[#F4EEFF] via-[#FAF7FF] to-[#EFE8FC] dark:from-[#23193B] dark:via-[#1C152F] dark:to-[#241A3B] border border-violet-200/80 dark:border-violet-800/60 text-xs">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#3B2C5E] dark:text-[#DDD3F3] font-medium tabular-nums">
          <span className="font-bold text-violet-700 dark:text-violet-300">
            {payload.totalItems} selected
          </span>
          <span>{payload.notesCount} notes</span>
          <span>{payload.pagesCount} pages</span>
          <span>{payload.headingsCount} headings</span>
          <span>{payload.paragraphsCount} paragraphs</span>
          <span>{payload.bulletsCount} bullets</span>
          {payload.highlightsCount > 0 && (
            <span className="text-amber-700 dark:text-amber-300">{payload.highlightsCount} highlights</span>
          )}
          <span className="text-purple-500">({payload.wordCount} words)</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectMultiple((m) => !m)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
              selectMultiple
                ? 'bg-violet-600 text-white border-violet-600'
                : 'bg-white dark:bg-[#2A2044] text-purple-800 dark:text-purple-200 border-violet-200 dark:border-violet-700'
            }`}
          >
            {selectMultiple ? 'Multi-Select ON' : 'Select Multiple'}
          </button>
          <button
            type="button"
            onClick={handleSelectAll}
            disabled={totalLibraryUnits === 0}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-[#2A2044] border border-violet-200 dark:border-violet-700 text-purple-800 dark:text-purple-200 hover:bg-violet-50 disabled:opacity-40 flex items-center gap-1"
          >
            <CheckSquare className="w-3 h-3" /> Select All
          </button>
          <button
            type="button"
            onClick={handleDeselectAll}
            disabled={payload.totalItems === 0}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-[#2A2044] border border-violet-200 dark:border-violet-700 text-purple-800 dark:text-purple-200 hover:bg-violet-50 disabled:opacity-40 flex items-center gap-1"
          >
            <Square className="w-3 h-3" /> Deselect All
          </button>
          <button
            type="button"
            onClick={handleDeselectAll}
            disabled={payload.totalItems === 0}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40"
          >
            Clear Selection
          </button>
          {step === 'select' && (
            <button
              type="button"
              disabled={payload.totalItems === 0}
              onClick={() => setStep('preview')}
              className="px-3.5 py-1 rounded-lg text-[11px] font-semibold bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-sm disabled:opacity-40 flex items-center gap-1"
            >
              <Eye className="w-3 h-3" /> Preview Selected ({payload.totalItems})
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {statusMsg}
        </div>
      )}

      {genError && (
        <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{genError}</span>
        </div>
      )}

      {/* ==================== STEP 1: GRANULAR CONTENT SELECTION ==================== */}
      {step === 'select' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[420px]">
          {/* Left Tree: Notes & Pages with real tri-state checkboxes */}
          <div className="lg:col-span-4 rounded-2xl border border-violet-200/80 dark:border-violet-800/60 bg-[#FAF8FE] dark:bg-[#140F22] p-3 space-y-2 max-h-[500px] overflow-y-auto studio-scroll">
            <div className="text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-300 px-1 pb-1">
              Notes &amp; Pages ({library.length})
            </div>

            {library.length === 0 ? (
              <p className="text-xs text-slate-500 p-2">Create a notebook first to select content.</p>
            ) : (
              library.map((doc) => {
                const docUnitIds = doc.pages.flatMap((p) => p.units.map((u) => u.id));
                const docState = getTriState(docUnitIds, selectedIds);
                const isExpanded = expandedDocIds.has(doc.docId);
                const isFocused = focusedDoc?.docId === doc.docId;

                return (
                  <div
                    key={doc.docId}
                    className={`rounded-xl border transition-all ${
                      isFocused
                        ? 'bg-white dark:bg-[#221938] border-violet-400 dark:border-violet-600 shadow-sm'
                        : 'bg-white/60 dark:bg-[#1A132B] border-violet-100 dark:border-violet-900/50'
                    }`}
                  >
                    <div className="flex items-center gap-2 px-2.5 py-2">
                      <TriCheckbox
                        state={docState}
                        ariaLabel={`Select entire note ${doc.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleIdsBatch(docUnitIds, doc.docId);
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setFocusedDocId(doc.docId);
                          setFocusedPageKey('all');
                          setExpandedDocIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(doc.docId)) next.delete(doc.docId);
                            else next.add(doc.docId);
                            return next;
                          });
                        }}
                        className="flex-1 min-w-0 flex items-center justify-between gap-1 text-left"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#1E1633] dark:text-white truncate">
                            {doc.title}
                          </div>
                          <div className="text-[10px] text-purple-500 dark:text-purple-300/80">
                            {doc.pages.length} {doc.pages.length === 1 ? 'page' : 'pages'} · {doc.totalUnits} items
                          </div>
                        </div>
                        {doc.pages.length > 0 &&
                          (isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                          ))}
                      </button>
                    </div>

                    {isExpanded && doc.pages.length > 0 && (
                      <div className="px-2.5 pb-2 pt-0.5 space-y-1 border-t border-violet-100/80 dark:border-violet-900/40">
                        {doc.pages.map((pg) => {
                          const pIds = pg.units.map((u) => u.id);
                          const pState = getTriState(pIds, selectedIds);
                          const pKey = `${doc.docId}:${pg.pageNumber}`;
                          const pFocused = isFocused && focusedPageKey === pKey;

                          return (
                            <div
                              key={pKey}
                              className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-[11px] transition-colors ${
                                pFocused
                                  ? 'bg-violet-100/80 dark:bg-violet-900/50 text-violet-900 dark:text-white font-semibold'
                                  : 'hover:bg-violet-50 dark:hover:bg-violet-950/40 text-[#4A3D6B] dark:text-[#CFC4EA]'
                              }`}
                            >
                              <TriCheckbox
                                state={pState}
                                ariaLabel={`Select ${pg.pageNumber === 0 ? 'Scratchpad' : `Page ${pg.pageNumber}`} of ${doc.title}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleIdsBatch(pIds, doc.docId);
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setFocusedDocId(doc.docId);
                                  setFocusedPageKey(pKey);
                                }}
                                className="flex-1 text-left flex items-center justify-between gap-1 truncate"
                              >
                                <span className="truncate">
                                  {pg.pageNumber === 0 ? 'Scratchpad' : `Page ${pg.pageNumber}`}
                                </span>
                                <span className="font-mono text-[10px] opacity-70">{pg.units.length}</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Right Reader: Headings, Subheadings, Paragraphs, Bullets + Text Highlighter */}
          <div className="lg:col-span-8 rounded-2xl border border-violet-200/80 dark:border-violet-800/60 bg-white dark:bg-[#19122A] p-4 flex flex-col max-h-[500px]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-violet-100 dark:border-violet-900/50 shrink-0">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#1E1633] dark:text-white truncate">
                  {focusedDoc?.title || 'Select a note'}
                  {focusedPageKey !== 'all' && ` · ${focusedPageKey.endsWith(':0') ? 'Scratchpad' : `Page ${focusedPageKey.split(':')[1]}`}`}
                </div>
                <div className="text-[11px] text-[#6B5D8E] dark:text-[#B3A5D4]">
                  Check specific lines across any pages, or highlight words and click Add Highlighted Text.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'heading', 'paragraph', 'bullet'] as const).map((fk) => (
                  <button
                    key={fk}
                    type="button"
                    onClick={() => setFilterKind(fk)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-semibold capitalize ${
                      filterKind === fk
                        ? 'bg-violet-600 text-white'
                        : 'bg-violet-50 dark:bg-[#241B3A] text-purple-800 dark:text-purple-200'
                    }`}
                  >
                    {fk === 'all' ? 'All Items' : `${fk}s`}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleAddHighlightedText}
                  className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-900/50 hover:bg-amber-200 text-amber-900 dark:text-amber-100 text-[10px] font-semibold flex items-center gap-1"
                  title="Select/highlight any text below, then click to add only that phrase"
                >
                  <Highlighter className="w-3 h-3" /> Add Highlighted Text
                </button>
              </div>
            </div>

            {highlightNotice && (
              <div className="mt-2 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-[11px] font-medium shrink-0">
                {highlightNotice}
              </div>
            )}

            <div className="flex-1 overflow-y-auto studio-scroll py-3 space-y-3 select-text">
              {!focusedDoc || focusedDoc.totalUnits === 0 ? (
                <div className="py-12 text-center space-y-2 text-xs text-slate-500">
                  <FileText className="w-7 h-7 mx-auto text-violet-400" />
                  <p className="font-semibold text-[#24193D] dark:text-purple-100">
                    No typed text, bookmarks, or flashcards found in this note yet.
                  </p>
                  <p>Add text boxes, bookmarks, sticky notes, or flashcards in the Studio, or pick another note on the left.</p>
                </div>
              ) : (
                visiblePages.map((pg) => {
                  const filteredUnits = pg.units.filter((u) => {
                    if (filterKind === 'all') return true;
                    if (filterKind === 'heading') return u.kind === 'heading' || u.kind === 'subheading';
                    return u.kind === filterKind;
                  });
                  if (filteredUnits.length === 0) return null;
                  const pIds = filteredUnits.map((u) => u.id);
                  const pState = getTriState(pIds, selectedIds);

                  return (
                    <div key={`${pg.docId}_${pg.pageNumber}`} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-violet-50/80 dark:bg-[#221938] text-[11px] font-semibold text-purple-800 dark:text-purple-200">
                        <div className="flex items-center gap-2">
                          <TriCheckbox
                            state={pState}
                            ariaLabel={`Toggle visible items on page ${pg.pageNumber}`}
                            onClick={() => toggleIdsBatch(pIds, pg.docId)}
                          />
                          <span>{pg.pageNumber === 0 ? 'Scratchpad' : `Page ${pg.pageNumber}`}</span>
                        </div>
                        <span className="font-mono text-[10px] opacity-75">{filteredUnits.length} items</span>
                      </div>

                      <div className="space-y-1 pl-2">
                        {filteredUnits.map((u) => {
                          const checked = selectedIds.has(u.id);
                          const badge = KIND_BADGE[u.kind];
                          return (
                            <div
                              key={u.id}
                              className={`flex items-start gap-2.5 px-2.5 py-2 rounded-xl border transition-all ${
                                checked
                                  ? 'bg-violet-50/95 dark:bg-violet-950/55 border-violet-400 dark:border-violet-600'
                                  : 'bg-white dark:bg-[#1C1430] border-violet-100/80 dark:border-violet-900/40 hover:border-violet-300'
                              }`}
                            >
                              <div className="pt-0.5">
                                <TriCheckbox
                                  state={checked ? 'all' : 'none'}
                                  ariaLabel={`Select ${u.kind}`}
                                  onClick={() => toggleUnit(u.id, u.docId)}
                                />
                              </div>
                              <div className="flex-1 min-w-0 space-y-0.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${badge.cls}`}>
                                    {badge.label}
                                  </span>
                                  {u.headingContext && (
                                    <span className="text-[10px] text-purple-400 truncate">
                                      under {u.headingContext}
                                    </span>
                                  )}
                                </div>
                                <div
                                  className={`text-xs leading-relaxed break-words ${
                                    u.kind === 'heading'
                                      ? 'font-bold text-[#1E1633] dark:text-white'
                                      : u.kind === 'subheading'
                                      ? 'font-semibold text-[#3B2667] dark:text-purple-100'
                                      : 'text-[#3D315B] dark:text-[#DDD3F3]'
                                  }`}
                                >
                                  {u.text}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}

              {/* Saved Highlighted Excerpts */}
              {highlights.length > 0 && (
                <div className="pt-2 border-t border-amber-200 dark:border-amber-900/50 space-y-1.5">
                  <div className="text-[11px] font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1">
                    <Highlighter className="w-3 h-3" /> Highlighted Excerpts ({highlights.length})
                  </div>
                  {highlights.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-start justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/50 text-xs"
                    >
                      <div>
                        <p className="text-amber-950 dark:text-amber-100 italic">&ldquo;{h.text}&rdquo;</p>
                        <div className="text-[10px] text-amber-700/80 dark:text-amber-300/70 mt-0.5">
                          {h.docTitle} · {h.pageNumber === 0 ? 'Scratchpad' : `Page ${h.pageNumber}`}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setHighlights((prev) => prev.filter((x) => x.id !== h.id))}
                        className="p-1 text-amber-700 hover:text-rose-600"
                        aria-label="Remove highlight"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== STEP 2: SELECTION PREVIEW & AI TRANSFORMATION PANEL ==================== */}
      {step === 'preview' && (
        <div className="space-y-4">
          {/* Selection Preview Card */}
          <div className="rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF8FE] dark:bg-[#19122A] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-[#1E1633] dark:text-white">Selection Preview</h4>
                <p className="text-[11px] text-[#6B5D8E] dark:text-[#B3A5D4]">
                  Only the exact text shown below will be sent to the AI generator. No unselected content is included.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep('select')}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#261C3E] border border-violet-200 dark:border-violet-700 text-xs font-semibold text-purple-800 dark:text-purple-100 hover:bg-violet-50 flex items-center gap-1"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit Selection
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {[
                { label: 'Selected Notes', val: payload.notesCount },
                { label: 'Selected Pages', val: payload.pagesCount },
                { label: 'Paragraphs & Items', val: payload.paragraphsCount + payload.bulletsCount + payload.highlightsCount },
                { label: 'Headings', val: payload.headingsCount },
              ].map((s) => (
                <div key={s.label} className="p-2.5 rounded-xl bg-white dark:bg-[#221938] border border-violet-100 dark:border-violet-800/50">
                  <div className="text-lg font-bold text-violet-700 dark:text-violet-300 tabular-nums">{s.val}</div>
                  <div className="text-[10px] text-[#6B5D8E] dark:text-[#B3A5D4]">{s.label}</div>
                </div>
              ))}
            </div>

            {payload.selectedHeadings.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {payload.selectedHeadings.slice(0, 12).map((h, i) => (
                  <span
                    key={i}
                    className="px-2 py-0.5 rounded-lg bg-violet-100 dark:bg-violet-900/50 text-violet-800 dark:text-violet-200 text-[10px] font-semibold"
                  >
                    {h}
                  </span>
                ))}
              </div>
            )}

            <pre className="max-h-44 overflow-y-auto studio-scroll p-3 rounded-xl bg-white dark:bg-[#130E20] border border-violet-100 dark:border-violet-900/50 text-[11px] whitespace-pre-wrap font-sans text-[#3D315B] dark:text-[#DDD3F3] leading-relaxed">
              {payload.previewText || 'No content selected.'}
            </pre>
          </div>

          {/* AI Transformation Panel — 10 Visual Options */}
          <div className="rounded-2xl border border-violet-200 dark:border-violet-800 bg-gradient-to-br from-[#F4EEFF] via-white to-[#EFE7FC] dark:from-[#211738] dark:via-[#171127] dark:to-[#241A3B] p-4 sm:p-5 space-y-4">
            <div>
              <h4 className="text-sm font-bold text-[#1E1633] dark:text-white">
                Choose Your AI Visualisation
              </h4>
              <p className="text-[11px] text-[#6B5D8E] dark:text-[#B3A5D4]">
                Every generation produces a complete AI summary + interactive Mind Map + intelligent chart check (never invents numbers).
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {VISUAL_OPTIONS.map((opt) => {
                const active = chosenVisual === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setChosenVisual(opt.id)}
                    className={`p-3 rounded-2xl border text-left transition-all space-y-1.5 ${
                      active
                        ? 'bg-gradient-to-br from-violet-600 to-purple-600 text-white border-violet-600 shadow-md shadow-purple-500/25 scale-[1.01]'
                        : 'bg-white/90 dark:bg-[#221938] border-violet-200/80 dark:border-violet-800/60 text-[#21153B] dark:text-purple-100 hover:border-violet-400'
                    }`}
                  >
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${active ? 'bg-white/20 text-white' : 'bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-300'}`}>
                      {VISUAL_ICON[opt.id]}
                    </div>
                    <div className="text-xs font-bold leading-tight">{opt.label}</div>
                    <div className={`text-[10px] leading-snug ${active ? 'text-purple-100' : 'text-[#6B5D8E] dark:text-[#B3A5D4]'}`}>
                      {opt.shortDesc}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-[11px] text-purple-800/75 dark:text-purple-200/75">
                Ready to transform <strong>{payload.wordCount}</strong> selected words into <strong>{VISUAL_OPTIONS.find((v) => v.id === chosenVisual)?.label}</strong> + complete summary.
              </div>
              <button
                type="button"
                disabled={generating || payload.totalItems === 0}
                onClick={() => handleGenerate()}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white text-xs font-bold shadow-md shadow-purple-500/25 disabled:opacity-50 flex items-center gap-2"
              >
                {generating ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Analysing &amp; Generating...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Generate with AI
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== STEP 3: FINAL RESULTS DASHBOARD ==================== */}
      {step === 'results' && result && (
        <div className="space-y-4">
          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-[#FAF8FE] dark:bg-[#1E1632] border border-violet-200/80 dark:border-violet-800/60">
            <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-xl bg-white dark:bg-[#150F24] border border-violet-100 dark:border-violet-900/50 text-xs font-semibold">
              {(
                [
                  { id: 'summary', label: 'Summary' },
                  { id: 'mindmap', label: 'Mind Map' },
                  { id: 'charts', label: 'Charts' },
                  { id: 'keypoints', label: 'Key Points' },
                  { id: 'concepts', label: 'Important Concepts' },
                ] as Array<{ id: ResultTab; label: string }>
              ).map((rt) => (
                <button
                  key={rt.id}
                  type="button"
                  onClick={() => setResultTab(rt.id)}
                  className={`px-3 py-1.5 rounded-lg transition-all whitespace-nowrap ${
                    resultTab === rt.id
                      ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-sm'
                      : 'text-purple-800 dark:text-purple-200 hover:bg-violet-50 dark:hover:bg-violet-950/40'
                  }`}
                >
                  {rt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={handleCopySummary}
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#2A2044] border border-violet-200 dark:border-violet-700 font-semibold flex items-center gap-1 text-purple-900 dark:text-purple-100"
              >
                <Copy className="w-3 h-3" /> {copyDone ? 'Copied!' : 'Copy Summary'}
              </button>
              <button
                type="button"
                onClick={handleExportActivePng}
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#2A2044] border border-violet-200 dark:border-violet-700 font-semibold flex items-center gap-1 text-purple-900 dark:text-purple-100"
              >
                <Download className="w-3 h-3" /> PNG
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#2A2044] border border-violet-200 dark:border-violet-700 font-semibold flex items-center gap-1 text-purple-900 dark:text-purple-100"
              >
                <FileDown className="w-3 h-3" /> PDF
              </button>
              <button
                type="button"
                onClick={() => setEditingResult((e) => !e)}
                className={`px-2.5 py-1.5 rounded-lg border font-semibold flex items-center gap-1 ${
                  editingResult
                    ? 'bg-violet-600 text-white border-violet-600'
                    : 'bg-white dark:bg-[#2A2044] border-violet-200 dark:border-violet-700 text-purple-900 dark:text-purple-100'
                }`}
              >
                <Edit3 className="w-3 h-3" /> {editingResult ? 'Done Editing' : 'Edit Result'}
              </button>
            </div>
          </div>

          {/* Save to Notes + Regenerate Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-2xl bg-white dark:bg-[#19122A] border border-violet-200/70 dark:border-violet-800/60 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={saveTargetId}
                onChange={(e) => setSaveTargetId(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-violet-50 dark:bg-[#241B3A] border border-violet-200 dark:border-violet-700 text-[11px] font-medium"
              >
                <option value="new">+ Create New Summary Notebook</option>
                {docs.filter((d) => d.kind === 'notebook').map((d) => (
                  <option key={d.id} value={d.id}>
                    Append page to: {d.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleSaveToNotes}
                className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-purple-600 text-white text-[11px] font-semibold flex items-center gap-1 hover:from-violet-700 hover:to-purple-700"
              >
                <Save className="w-3 h-3" /> Save to Notes
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="text"
                value={regenerateHint}
                onChange={(e) => setRegenerateHint(e.target.value)}
                placeholder="Optional refinement (e.g. deeper examples)..."
                className="px-2.5 py-1.5 rounded-lg bg-violet-50 dark:bg-[#241B3A] border border-violet-200 dark:border-violet-700 text-[11px] w-56 outline-none"
              />
              <button
                type="button"
                disabled={generating}
                onClick={() => handleGenerate(chosenVisual, regenerateHint)}
                className="px-3 py-1.5 rounded-lg bg-violet-100 dark:bg-violet-900/60 hover:bg-violet-200 text-violet-800 dark:text-violet-100 text-[11px] font-semibold flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${generating ? 'animate-spin' : ''}`} /> Regenerate
              </button>
            </div>
          </div>

          {/* Inline Result Editor */}
          {editingResult && (
            <div className="p-4 rounded-2xl border border-violet-300 dark:border-violet-700 bg-violet-50/70 dark:bg-[#211838] space-y-2.5 text-xs">
              <div className="font-bold text-violet-800 dark:text-violet-200">Edit Generated Result</div>
              <input
                type="text"
                value={result.summary.mainTopic}
                onChange={(e) =>
                  setResult({ ...result, summary: { ...result.summary, mainTopic: e.target.value } })
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#171127] border border-violet-200 dark:border-violet-700 font-semibold"
              />
              <textarea
                rows={4}
                value={result.summary.overallSummary}
                onChange={(e) =>
                  setResult({ ...result, summary: { ...result.summary, overallSummary: e.target.value } })
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#171127] border border-violet-200 dark:border-violet-700 leading-relaxed"
              />
            </div>
          )}

          {/* TAB: SUMMARY */}
          {resultTab === 'summary' && (
            <div className="space-y-4">
              <div className="p-5 rounded-2xl bg-gradient-to-br from-[#F4EEFF] via-white to-[#EFE8FC] dark:from-[#211738] dark:via-[#191229] dark:to-[#241A3B] border border-violet-200/80 dark:border-violet-800/60 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-widest text-violet-600 dark:text-violet-300">
                  Main Topic
                </div>
                <h4 className="text-lg font-bold text-[#1E1633] dark:text-white">{result.summary.mainTopic}</h4>
                <p className="text-xs sm:text-sm leading-relaxed text-[#3D315B] dark:text-[#DDD3F3]">
                  {result.summary.overallSummary}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                {result.summary.importantHeadings.length > 0 && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-[#1B142D] border border-violet-200/70 dark:border-violet-800/60 space-y-2">
                    <h5 className="font-bold text-purple-900 dark:text-purple-100">Important Headings</h5>
                    <ul className="space-y-1 list-disc list-inside text-[#4A3D6B] dark:text-[#D1C6EA]">
                      {result.summary.importantHeadings.map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {result.summary.factsAndFigures.length > 0 && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-[#1B142D] border border-violet-200/70 dark:border-violet-800/60 space-y-2">
                    <h5 className="font-bold text-purple-900 dark:text-purple-100">Important Facts &amp; Figures</h5>
                    <ul className="space-y-1 list-disc list-inside text-[#4A3D6B] dark:text-[#D1C6EA]">
                      {result.summary.factsAndFigures.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {result.summary.conclusions.length > 0 && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-[#1B142D] border border-violet-200/70 dark:border-violet-800/60 space-y-2">
                    <h5 className="font-bold text-purple-900 dark:text-purple-100">Important Conclusions</h5>
                    <ul className="space-y-1 list-disc list-inside text-[#4A3D6B] dark:text-[#D1C6EA]">
                      {result.summary.conclusions.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {result.summary.relationships.length > 0 && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-[#1B142D] border border-violet-200/70 dark:border-violet-800/60 space-y-2">
                    <h5 className="font-bold text-purple-900 dark:text-purple-100">Relationships Between Concepts</h5>
                    <div className="space-y-1.5">
                      {result.summary.relationships.map((r, i) => (
                        <div key={i} className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="font-semibold text-[#1E1633] dark:text-white">{r.from}</span>
                          <span className="px-1.5 py-0.5 rounded bg-violet-100 dark:bg-violet-900/60 text-violet-700 dark:text-violet-200 text-[10px]">
                            {r.label}
                          </span>
                          <span className="font-semibold text-[#1E1633] dark:text-white">{r.to}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: INTERACTIVE MIND MAP */}
          {resultTab === 'mindmap' && (
            <InteractiveMindMap
              root={result.mindMap}
              svgRef={mindMapSvgRef}
              onChangeRoot={(next: MindMapNode) => setResult({ ...result, mindMap: next })}
            />
          )}

          {/* TAB: CHARTS & DIAGRAMS */}
          {resultTab === 'charts' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {VISUAL_OPTIONS.filter((v) => v.id !== 'mindmap').map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setChartVisual(opt.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 border transition-all ${
                      chartVisual === opt.id
                        ? 'bg-violet-600 text-white border-violet-600'
                        : 'bg-white dark:bg-[#221938] border-violet-200/80 dark:border-violet-800/60 text-purple-800 dark:text-purple-200 hover:bg-violet-50'
                    }`}
                  >
                    {VISUAL_ICON[opt.id]}
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
              <AIVisualRenderer
                result={result}
                visualType={chartVisual}
                chartSvgRef={chartSvgRef}
                onSelectVisual={(v) => {
                  if (v === 'mindmap') setResultTab('mindmap');
                  else setChartVisual(v);
                }}
              />
            </div>
          )}

          {/* TAB: KEY POINTS */}
          {resultTab === 'keypoints' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-2xl bg-white dark:bg-[#1B142D] border border-violet-200/70 dark:border-violet-800/60 space-y-2.5">
                <h5 className="font-bold text-purple-900 dark:text-purple-100">Supporting Points</h5>
                <ul className="space-y-2">
                  {result.summary.supportingPoints.map((p, i) => (
                    <li key={i} className="flex items-start gap-2 text-[#3D315B] dark:text-[#DDD3F3]">
                      <span className="w-5 h-5 rounded-full bg-violet-100 dark:bg-violet-900/60 text-violet-700 dark:text-violet-200 font-bold text-[10px] flex items-center justify-center shrink-0">
                        {i + 1}
                      </span>
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="p-4 rounded-2xl bg-gradient-to-br from-[#F4EEFF] to-white dark:from-[#23193B] dark:to-[#19122A] border border-violet-200/70 dark:border-violet-800/60 space-y-2.5">
                <h5 className="font-bold text-purple-900 dark:text-purple-100">Key Takeaways</h5>
                <ul className="space-y-2">
                  {result.summary.keyTakeaways.map((t, i) => (
                    <li key={i} className="p-2.5 rounded-xl bg-white/90 dark:bg-[#1E1632] border border-violet-100 dark:border-violet-900/50 text-[#3D315B] dark:text-[#DDD3F3]">
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* TAB: IMPORTANT CONCEPTS */}
          {resultTab === 'concepts' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {result.summary.keyConcepts.map((c, i) => (
                <div
                  key={i}
                  className="p-4 rounded-2xl bg-white dark:bg-[#1B142D] border border-violet-200/70 dark:border-violet-800/60 space-y-1.5"
                >
                  <div className="text-sm font-bold text-violet-700 dark:text-violet-300 flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    {c.term}
                  </div>
                  <p className="text-[#3D315B] dark:text-[#DDD3F3] leading-relaxed">{c.definition}</p>
                  {c.detail && (
                    <p className="text-[11px] text-[#6B5D8E] dark:text-[#B3A5D4] italic">{c.detail}</p>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Quick Jump back to source note if user wants */}
          {focusedDoc && (
            <div className="flex items-center justify-between pt-2 text-[11px] text-purple-600 dark:text-purple-300">
              <button
                type="button"
                onClick={() => setStep('preview')}
                className="hover:underline font-medium"
              >
                ← Back to Selection Preview
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenDoc(focusedDoc.docId, 1);
                  onCloseHub?.();
                }}
                className="hover:underline font-medium"
              >
                Open &ldquo;{focusedDoc.title}&rdquo; →
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
