import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bluetooth,
  BluetoothConnected,
  BookOpen,
  Bookmark as BookmarkIcon,
  Brush,
  Calculator,
  CalendarClock,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  Cloud,
  Columns2,
  CopyPlus,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileDown,
  FilePlus2,
  FileText,
  Flame,
  FolderOpen,
  Grid,
  Hand,
  Highlighter,
  Image as ImageIcon,
  Keyboard,
  Lasso,
  Layers,
  ListTree,
  Maximize2,
  MessageSquare,
  Moon,
  MoreHorizontal,
  MousePointerClick,
  Music2,
  Network,
  PanelLeft,
  PanelRight,
  Pen,
  PenTool,
  Plus,
  Radio,
  Redo2,
  RefreshCw,
  Rows3,
  Ruler,
  Search,
  Shapes,
  Sigma,
  SlidersHorizontal,
  Sparkles,
  SplitSquareHorizontal,
  StickyNote,
  Sun,
  Target,
  Timer,
  Trash2,
  Type,
  Undo2,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AudioRecording,
  Bookmark,
  Flashcard,
  FolioDocument,
  LaserConfig,
  PageData,
  PaperColor,
  PaperTemplate,
  RulerState,
  ScrollDirection,
  StampItem,
  StickyNoteItem,
  StylusConfig,
  ToolSettings,
  ToolType,
} from '../types/folio';
import {
  createEmptyPage,
  deleteBookmark,
  exportDocumentBundle,
  getAllPagesForDoc,
  getAnnotatedPageNumbers,
  getPage,
  listBookmarks,
  listFlashcards,
  listRecordings,
  saveBookmark,
  saveDocument,
  saveFlashcard,
  savePage,
} from '../db/storage';
import {
  compositePageToCanvas,
  exportPagesToPdf,
  getPreloadedPdfPage,
  hasPreloadedPdf,
  preloadAllPdfPages,
} from '../utils/pdfEngine';
import { FONT_OPTIONS } from '../utils/fonts';
import { PAPER_COLORS } from '../utils/templates';
import { useBluetoothStylus } from '../hooks/useBluetoothStylus';
import { usePageHistory } from '../hooks/useHistory';
import { PageCanvas } from './PageCanvas';
import { LaserOverlay } from './LaserOverlay';
import { ZoomBox } from './ZoomBox';
import { StudyDrawer, type StudyDrawerTab } from './StudyDrawer';
import { PageGridModal } from './PageGridModal';
import { CommandPalette } from './CommandPalette';
import { FocusTimerWidget } from './FocusTimerWidget';
import { QuickCalcWidget } from './QuickCalcWidget';
import { SplitScreenPane, type SplitTab } from './SplitScreenPane';
import { DEFAULT_ZEN_FEATURES, ZEN_FEATURE_CATALOG, ZenDock, type ZenFeatureId } from './ZenDock';
import { ReadingFocusBand } from './ReadingFocusBand';
import { SmartOutlineModal } from './SmartOutlineModal';
import { StudyStatsModal } from './StudyStatsModal';
import { ShortcutsModal } from './ShortcutsModal';
import { PinboardModal } from './PinboardModal';
import { ExamCountdownModal } from './ExamCountdownModal';
import { FormulaPadWidget } from './FormulaPadWidget';
import { MusicLibraryModal } from './MusicLibraryModal';
import { PresentationModal } from './PresentationModal';
import { QuickInboxModal } from './QuickInboxModal';
import { CADictionaryWidget, CASelectionLookupBar } from './CADictionaryWidget';
import { SyllabusTrackerModal } from './SyllabusTrackerModal';
import { StudyPlannerModal } from './StudyPlannerModal';
import { ErrorLogModal } from './ErrorLogModal';
import { SmartFeaturesHub, type SmartFeatureTab } from './SmartFeaturesHub';
import { useAuth } from './FirebaseProvider';
import { exportStudySummaryHtml, exportStudySummaryMarkdown } from '../utils/studyExport';
import {
  formatStudyClock,
  formatStudyDuration,
  recordActiveStudyMinute,
  recordFocusMinutes,
  recordPageActivity,
  syncDocumentMeta,
  syncPageToCloud,
  type StudyStats,
} from '../db/cloudSync';
import { useViewportLayout } from '../hooks/useViewportLayout';
import { WRITING_ACTIVITY_EVENT, emitWritingActivity } from '../utils/studyTimerEvents';
import {
  StudyGoalBar,
  loadGoalBarConfig,
  saveGoalBarConfig,
  type AutoTimerStatus,
  type GoalBarConfig,
} from './StudyGoalBar';
import {
  BUILTIN_AMBIENT_IDS,
  isCustomAmbient,
  playSmoothChime,
  setAmbientVolume as setEngineAmbientVolume,
  startAmbientSound,
  stopAmbientSound,
  type AmbientKind,
} from '../utils/ambientSound';
import {
  EraserPopover,
  LaserPopover,
  PenPopover,
  ShapePopover,
  StylusBluetoothPopover,
  TapePopover,
  TemplatePopover,
} from './ToolPopovers';

const PAGE_GAP = 28;
const THUMB_ITEM_H = 112;

const CUSTOMIZABLE_TOOLS: Array<{ id: string; label: string; group: 'Writing' | 'Study' }> = [
  { id: 'fountain', label: 'Fountain Pen', group: 'Writing' },
  { id: 'ballpoint', label: 'Ballpoint Pen', group: 'Writing' },
  { id: 'brush', label: 'Tilt Brush', group: 'Writing' },
  { id: 'highlighter', label: 'Highlighter', group: 'Writing' },
  { id: 'eraser', label: 'Eraser', group: 'Writing' },
  { id: 'lasso', label: 'Lasso Select', group: 'Writing' },
  { id: 'laser', label: 'Laser Pointer', group: 'Writing' },
  { id: 'tape', label: 'Occlusion Tape', group: 'Writing' },
  { id: 'shape', label: 'Shapes & Arrows', group: 'Writing' },
  { id: 'text', label: 'Text Box', group: 'Writing' },
  { id: 'stickyNote', label: 'Sticky Note', group: 'Study' },
  { id: 'stamps', label: 'Study Stamps', group: 'Study' },
  { id: 'timer', label: 'Focus Timer', group: 'Study' },
  { id: 'calc', label: 'Calculator', group: 'Study' },
  { id: 'pageActions', label: 'Page Actions', group: 'Study' },
  { id: 'chatgpt', label: 'ChatGPT Side', group: 'Study' },
  { id: 'split', label: 'Split Screen', group: 'Study' },
  { id: 'zen', label: 'Zen Mode', group: 'Study' },
  { id: 'focusBand', label: 'Focus Band', group: 'Study' },
  { id: 'outline', label: 'Smart Outline', group: 'Study' },
  { id: 'pinboard', label: 'Concept Pinboard', group: 'Study' },
  { id: 'exams', label: 'Exam Countdown', group: 'Study' },
  { id: 'formulaPad', label: 'Equation Pad', group: 'Study' },
  { id: 'caDict', label: 'CA Dictionary', group: 'Study' },
  { id: 'smartLab', label: 'Smart Notes Lab', group: 'Study' },
  { id: 'music', label: 'Study Music', group: 'Study' },
  { id: 'insertImage', label: 'Insert Image', group: 'Study' },
  { id: 'ruler', label: 'Ruler Guide', group: 'Study' },
];

interface StudioViewProps {
  doc: FolioDocument;
  allDocs: FolioDocument[];
  darkMode: boolean;
  onToggleDark: () => void;
  onBack: () => void;
  onUpdateDoc: (next: FolioDocument) => void;
  onOpenDoc: (docId: string) => void;
  onNewNotebook: () => Promise<void>;
  onDeleteDoc: (docId: string) => Promise<void>;
  onOpenAuth: () => void;
  syncing: boolean;
  onSyncNow: () => Promise<void>;
  studyStats: StudyStats;
  onStudyStatsChange: (next: StudyStats) => void;
}

export const StudioView: React.FC<StudioViewProps> = ({
  doc,
  allDocs,
  darkMode,
  onToggleDark,
  onBack,
  onUpdateDoc,
  onOpenDoc,
  onNewNotebook,
  onDeleteDoc,
  onOpenAuth,
  syncing,
  onSyncNow,
  studyStats,
  onStudyStatsChange,
}) => {
  const { user } = useAuth();
  const [currentPage, setCurrentPage] = useState(Math.min(doc.lastPage || 1, doc.pageCount));
  const [pageInput, setPageInput] = useState(String(Math.min(doc.lastPage || 1, doc.pageCount)));
  const [zoom, setZoom] = useState(0.95);
  const [activeTool, setActiveTool] = useState<ToolType>('fountain');
  const [openPopover, setOpenPopover] = useState<string | null>(null);
  const [showSidebar, setShowSidebar] = useState(false);
  const [showDrawer, setShowDrawer] = useState(false);
  const [drawerTab, setDrawerTab] = useState<StudyDrawerTab>('bookmarks');
  const [showGrid, setShowGrid] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [showZoomBox, setShowZoomBox] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [exportProgress, setExportProgress] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(doc.title);
  const [toast, setToast] = useState<string | null>(null);
  const [showTimer, setShowTimer] = useState(false);
  const [showCalc, setShowCalc] = useState(false);
  const [showFocusBand, setShowFocusBand] = useState(false);
  const [showOutline, setShowOutline] = useState(false);
  const [showStatsModal, setShowStatsModal] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showPinboard, setShowPinboard] = useState(false);
  const [showExams, setShowExams] = useState(false);
  const [showFormulaPad, setShowFormulaPad] = useState(false);
  const [showMusic, setShowMusic] = useState(false);
  const [showPresentation, setShowPresentation] = useState(false);
  const [showInbox, setShowInbox] = useState(false);
  const [showCADict, setShowCADict] = useState(false);
  const [caDictQuery, setCaDictQuery] = useState('');
  const [showSyllabus, setShowSyllabus] = useState(false);
  const [showPlanner, setShowPlanner] = useState(false);
  const [showErrorLog, setShowErrorLog] = useState(false);
  const [showSmartHub, setShowSmartHub] = useState(false);
  const [smartHubTab, setSmartHubTab] = useState<SmartFeatureTab>('mindmap');
  const [readingFilter, setReadingFilter] = useState<'none' | 'warm' | 'contrast' | 'invert'>(() => {
    try {
      const s = localStorage.getItem('bookit_reading_filter_v1');
      return s === 'warm' || s === 'contrast' || s === 'invert' ? s : 'none';
    } catch {
      return 'none';
    }
  });
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [extraMinuteSeconds, setExtraMinuteSeconds] = useState(0);
  const [autoTimerStatus, setAutoTimerStatus] = useState<AutoTimerStatus>('ready');
  const [idleSecondsLeft, setIdleSecondsLeft] = useState(300);
  const [goalBarCfg, setGoalBarCfg] = useState<GoalBarConfig>(() => loadGoalBarConfig());
  const [toolbarLayer2Collapsed, setToolbarLayer2Collapsed] = useState(false);
  const viewport = useViewportLayout();
  const [showFileMenu, setShowFileMenu] = useState(false);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [warmDim, setWarmDim] = useState(false);
  const [ambientKind, setAmbientKind] = useState<AmbientKind>(() => {
    try {
      const saved = localStorage.getItem('folio_ambient_kind_v1') as AmbientKind | null;
      return saved && (BUILTIN_AMBIENT_IDS.includes(saved) || isCustomAmbient(saved)) ? saved : 'off';
    } catch {
      return 'off';
    }
  });
  const [ambientVolume, setAmbientVolume] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('folio_ambient_vol_v1'));
      return Number.isFinite(saved) && saved >= 0.05 && saved <= 1 ? saved : 0.35;
    } catch {
      return 0.4;
    }
  });
  const [zenFeatures, setZenFeatures] = useState<ZenFeatureId[]>(() => {
    try {
      const raw = localStorage.getItem('folio_zen_items_v1');
      const parsed = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed)) return parsed as ZenFeatureId[];
    } catch {
      // ignore
    }
    return DEFAULT_ZEN_FEATURES;
  });
  const [hiddenTools, setHiddenTools] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('folio_hidden_tools_v1');
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [zenTimerSync, setZenTimerSync] = useState<{
    secondsLeft: number;
    running: boolean;
    tone: 'focus' | 'break';
    toggle: () => void;
  }>({
    secondsLeft: 25 * 60,
    running: false,
    tone: 'focus',
    toggle: () => {},
  });

  const isToolShown = useCallback((id: string) => !hiddenTools.includes(id), [hiddenTools]);
  const toggleHiddenTool = useCallback((id: string) => {
    setHiddenTools((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem('folio_hidden_tools_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);
  const resetHiddenTools = useCallback(() => {
    setHiddenTools([]);
    try {
      localStorage.removeItem('folio_hidden_tools_v1');
    } catch {
      // ignore
    }
  }, []);
  const toggleZenFeature = useCallback((id: ZenFeatureId) => {
    setZenFeatures((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem('folio_zen_items_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);
  const resetZenFeatures = useCallback(() => {
    setZenFeatures([]);
    try {
      localStorage.setItem('folio_zen_items_v1', JSON.stringify([]));
    } catch {
      // ignore
    }
  }, []);
  const selectAllZenFeatures = useCallback(() => {
    const all = ZEN_FEATURE_CATALOG.map((f) => f.id);
    setZenFeatures(all);
    try {
      localStorage.setItem('folio_zen_items_v1', JSON.stringify(all));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('folio_ambient_kind_v1', ambientKind);
    } catch {
      // ignore
    }
    if (ambientKind === 'off') {
      stopAmbientSound();
    } else {
      startAmbientSound(ambientKind, ambientVolume);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ambientKind]);

  // Writing-triggered background auto-study timer:
  // Starts automatically when writing/typing, stops after 5 minutes (300s) of inactivity.
  // Uses Date.now() delta ticks so background throttling never causes drift or runtime issues.
  const IDLE_LIMIT_MS = 5 * 60 * 1000;
  const lastActivityTsRef = useRef<number>(0);
  const lastTickWallRef = useRef<number>(Date.now());
  const accumSecRef = useRef<number>(0);
  const autoTimerStatusRef = useRef<AutoTimerStatus>('ready');
  autoTimerStatusRef.current = autoTimerStatus;

  const updateGoalBarCfg = useCallback((next: GoalBarConfig) => {
    saveGoalBarConfig(next);
    setGoalBarCfg(next);
  }, []);

  const wakeAutoTimer = useCallback(() => {
    const now = Date.now();
    lastActivityTsRef.current = now;
    setIdleSecondsLeft(300);
    if (autoTimerStatusRef.current !== 'running') {
      lastTickWallRef.current = now;
      autoTimerStatusRef.current = 'running';
      setAutoTimerStatus('running');
    }
  }, []);

  const handleToggleAutoTimer = useCallback(() => {
    if (autoTimerStatusRef.current === 'running') {
      autoTimerStatusRef.current = 'manual-paused';
      setAutoTimerStatus('manual-paused');
    } else {
      wakeAutoTimer();
    }
  }, [wakeAutoTimer]);

  // Listen to throttled canvas writing events and typing inside notes/inputs
  useEffect(() => {
    const onWriting = () => wakeAutoTimer();
    const onKeyInput = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT' || target.isContentEditable)
      ) {
        if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter') {
          wakeAutoTimer();
        }
      }
    };
    window.addEventListener(WRITING_ACTIVITY_EVENT, onWriting);
    window.addEventListener('keydown', onKeyInput, { passive: true });
    return () => {
      window.removeEventListener(WRITING_ACTIVITY_EVENT, onWriting);
      window.removeEventListener('keydown', onKeyInput);
    };
  }, [wakeAutoTimer]);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (autoTimerStatusRef.current !== 'running') return;
      const now = Date.now();
      const idleElapsedMs = now - lastActivityTsRef.current;

      // Stop cleanly after 5 minutes of inactivity
      if (lastActivityTsRef.current > 0 && idleElapsedMs >= IDLE_LIMIT_MS) {
        autoTimerStatusRef.current = 'idle-paused';
        setAutoTimerStatus('idle-paused');
        setIdleSecondsLeft(0);
        return;
      }

      const rawDeltaSec = Math.round((now - lastTickWallRef.current) / 1000);
      if (rawDeltaSec <= 0) return;
      lastTickWallRef.current = now;

      // Cap single jump (e.g. device sleep) to 60s max for safe, accurate background accounting
      const deltaSec = Math.min(rawDeltaSec, 60);
      setSessionSeconds((s) => s + deltaSec);
      setIdleSecondsLeft(Math.max(0, Math.ceil((IDLE_LIMIT_MS - idleElapsedMs) / 1000)));

      accumSecRef.current += deltaSec;
      while (accumSecRef.current >= 60) {
        accumSecRef.current -= 60;
        const next = recordActiveStudyMinute();
        onStudyStatsChange(next);
      }
      setExtraMinuteSeconds(accumSecRef.current);
    }, 1000);
    return () => window.clearInterval(id);
  }, [onStudyStatsChange]);

  useEffect(() => {
    try {
      localStorage.setItem('folio_ambient_vol_v1', String(ambientVolume));
    } catch {
      // ignore
    }
    setEngineAmbientVolume(ambientVolume);
  }, [ambientVolume]);

  useEffect(() => {
    return () => {
      stopAmbientSound();
    };
  }, []);

  const [splitOpen, setSplitOpen] = useState(false);
  const [splitTab, setSplitTab] = useState<SplitTab>('chatgpt');
  const [splitSwapped, setSplitSwapped] = useState(false);
  const [splitStacked, setSplitStacked] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth || window.innerWidth < 768 : false
  );
  // Adapt split-screen direction automatically when rotating tablet between vertical and horizontal
  useEffect(() => {
    setSplitStacked(viewport.isPortrait || viewport.width < 768);
  }, [viewport.isPortrait, viewport.width]);
  const [splitPct, setSplitPct] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('folio_split_ratio_v1'));
      return Number.isFinite(saved) && saved >= 22 && saved <= 75 ? saved : 38;
    } catch {
      return 38;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('folio_split_ratio_v1', String(Math.round(splitPct)));
    } catch {
      // ignore
    }
  }, [splitPct]);
  const studioBodyRef = useRef<HTMLDivElement | null>(null);

  const handleStartSplitResize = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      const body = studioBodyRef.current;
      if (!body) return;
      const rect = body.getBoundingClientRect();
      const onMove = (ev: PointerEvent) => {
        if (splitStacked) {
          const frac = splitSwapped
            ? (ev.clientY - rect.top) / Math.max(1, rect.height)
            : (rect.bottom - ev.clientY) / Math.max(1, rect.height);
          setSplitPct(Math.max(22, Math.min(75, Math.round(frac * 100))));
        } else {
          const frac = splitSwapped
            ? (ev.clientX - rect.left) / Math.max(1, rect.width)
            : (rect.right - ev.clientX) / Math.max(1, rect.width);
          setSplitPct(Math.max(22, Math.min(75, Math.round(frac * 100))));
        }
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [splitStacked, splitSwapped]
  );
  const [liteMode, setLiteMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('folio_lite_mode');
      if (saved !== null) return saved === '1';
      const cores = navigator.hardwareConcurrency || 8;
      const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory || 8;
      return cores <= 4 || mem <= 4;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('folio_lite_mode', liteMode ? '1' : '0');
    } catch {
      // ignore
    }
  }, [liteMode]);

  const [scrollDirection, setScrollDirection] = useState<ScrollDirection>(() => {
    try {
      const saved = localStorage.getItem('folio_scroll_dir');
      return saved === 'horizontal' ? 'horizontal' : 'vertical';
    } catch {
      return 'vertical';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('folio_scroll_dir', scrollDirection);
    } catch {
      // ignore
    }
  }, [scrollDirection]);

  // Quick bookmark popover state
  const [bmDraftLabel, setBmDraftLabel] = useState('');
  const [bmDraftNote, setBmDraftNote] = useState('');
  const [bmDraftColor, setBmDraftColor] = useState('#2563EB');
  const [editingQuickBmId, setEditingQuickBmId] = useState<string | null>(null);

  // Per-page loaded cache for active rendered window + lightweight preloaded map for instant thumbnail text previews
  const [pagesMap, setPagesMap] = useState<Map<number, PageData>>(() => new Map());
  const [overviewPages, setOverviewPages] = useState<Map<number, PageData>>(() => new Map());
  const [annotatedPages, setAnnotatedPages] = useState<Set<number>>(() => new Set());
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [recordings, setRecordings] = useState<AudioRecording[]>([]);

  // Tool & Stylus & Laser configs (persisted in localStorage)
  const [toolSettings, setToolSettings] = useState<ToolSettings>(() => {
    let quick: Partial<Pick<ToolSettings, 'quickInkColors' | 'quickInkSizes' | 'quickHlColors' | 'quickHlSizes'>> = {};
    try {
      const saved = localStorage.getItem('folio_quick_ink_v1');
      if (saved) quick = JSON.parse(saved);
    } catch {
      // ignore
    }
    return {
      color: '#0F172A',
      width: 2.8,
      opacity: 1,
      inkStabilization: 0,
      quickInkColors: quick.quickInkColors || ['#0F172A', '#2563EB', '#DC2626'],
      quickInkSizes: quick.quickInkSizes || [1.8, 3.2, 6],
      quickHlColors: quick.quickHlColors || ['#FACC15', '#4ADE80', '#38BDF8'],
      quickHlSizes: quick.quickHlSizes || [14, 22, 32],
      highlighterColor: '#FACC15',
      highlighterWidth: 22,
      highlighterOpacity: 0.4,
      highlighterStraight: false,
      eraserMode: 'stroke',
      eraserSize: 18,
      eraserHighlighterOnly: false,
      shapeKind: 'arrow',
      tapeColor: '#2563EB',
      tapePattern: 'stripe',
      tapeHeight: 30,
      textColor: doc.paperColor === 'midnight' ? '#F1F5F9' : '#0F172A',
      textSize: 16,
      textFont: 'sans',
    };
  });

  const [laserConfig, setLaserConfig] = useState<LaserConfig>(() => {
    try {
      const saved = localStorage.getItem('folio_laser_cfg');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return {
      color: '#EF4444',
      size: 10,
      glow: 85,
      opacity: 0.95,
      mode: 'ribbon',
      fadeDurationMs: 1800,
      showRing: true,
      spotlight: false,
      spotlightDim: 0.42,
      smoothness: 32,
    };
  });

  const [stylusConfig, setStylusConfig] = useState<StylusConfig>(() => {
    try {
      const saved = localStorage.getItem('folio_stylus_cfg');
      if (saved) {
        const parsed = JSON.parse(saved) as StylusConfig;
        if (!localStorage.getItem('folio_shape_snap_v2')) {
          localStorage.setItem('folio_shape_snap_v2', '1');
          return { ...parsed, autoShapeSnap: false };
        }
        return parsed;
      }
      localStorage.setItem('folio_shape_snap_v2', '1');
    } catch {
      // ignore
    }
    return {
      stylusOnly: false,
      touchBehavior: 'pan',
      allowMouse: true,
      pressureEnabled: true,
      pressureCurve: 'linear',
      tiltEnabled: true,
      barrelAction: 'eraser',
      autoShapeSnap: false,
      autoConvertShapes: false,
      twoFingerUndo: true,
    };
  });

  // PDF Preload state: load & rasterize all pages first so scrolling has zero buffer/lag!
  const [pdfPreload, setPdfPreload] = useState<{
    ready: boolean;
    loaded: number;
    total: number;
    error: string | null;
  }>(() => ({
    ready: doc.kind !== 'pdf' || !doc.pdfBlobId || hasPreloadedPdf(doc.pdfBlobId),
    loaded: 0,
    total: Math.min(doc.pageCount, 220),
    error: null,
  }));
  const preloadCancelledRef = useRef(false);

  useEffect(() => {
    if (doc.kind !== 'pdf' || !doc.pdfBlobId) {
      setPdfPreload({ ready: true, loaded: 0, total: 0, error: null });
      return;
    }
    if (hasPreloadedPdf(doc.pdfBlobId)) {
      setPdfPreload({ ready: true, loaded: doc.pageCount, total: doc.pageCount, error: null });
      return;
    }
    preloadCancelledRef.current = false;
    setPdfPreload({
      ready: false,
      loaded: 0,
      total: Math.min(doc.pageCount, 220),
      error: null,
    });
    const scale = liteMode ? 0.95 : 1.15;
    preloadAllPdfPages(
      doc.pdfBlobId,
      doc.pageWidth,
      doc.pageHeight,
      scale,
      (loaded, total) => {
        if (!preloadCancelledRef.current) {
          setPdfPreload({ ready: false, loaded, total, error: null });
        }
      },
      () => preloadCancelledRef.current
    )
      .then(() => {
        if (!preloadCancelledRef.current) {
          setPdfPreload((prev) => ({ ...prev, ready: true }));
        }
      })
      .catch(() => {
        if (!preloadCancelledRef.current) {
          setPdfPreload((prev) => ({ ...prev, ready: true, error: 'Could not preload all pages' }));
        }
      });

    return () => {
      preloadCancelledRef.current = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id, doc.kind, doc.pdfBlobId]);

  const [ruler, setRuler] = useState<RulerState>({ visible: false, x: 408, y: 340, angleDeg: 0, length: 540 });

  useEffect(() => {
    try {
      localStorage.setItem(
        'folio_quick_ink_v1',
        JSON.stringify({
          quickInkColors: toolSettings.quickInkColors,
          quickInkSizes: toolSettings.quickInkSizes,
          quickHlColors: toolSettings.quickHlColors,
          quickHlSizes: toolSettings.quickHlSizes,
        })
      );
    } catch {
      // ignore
    }
  }, [toolSettings.quickInkColors, toolSettings.quickInkSizes, toolSettings.quickHlColors, toolSettings.quickHlSizes]);

  useEffect(() => {
    localStorage.setItem('folio_laser_cfg', JSON.stringify(laserConfig));
  }, [laserConfig]);

  useEffect(() => {
    localStorage.setItem('folio_stylus_cfg', JSON.stringify(stylusConfig));
  }, [stylusConfig]);

  const bt = useBluetoothStylus();
  const history = usePageHistory();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const thumbScrollRef = useRef<HTMLDivElement | null>(null);
  const [pageRange, setPageRange] = useState<[number, number]>([1, 3]);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 900, h: 800 });
  const [thumbScrollTop, setThumbScrollTop] = useState(0);
  const scrollRafRef = useRef<number | null>(null);
  const pagesMapRef = useRef(pagesMap);
  pagesMapRef.current = pagesMap;
  const emptyPageCacheRef = useRef<Map<number, PageData>>(new Map());

  // Two-finger gesture camera state (simultaneous smooth pinch-zoom + free pan in all directions — zero flicker!)
  const viewportHostRef = useRef<HTMLDivElement | null>(null);
  const contentPreviewRef = useRef<HTMLDivElement | null>(null);
  const twoFingerRef = useRef(false);
  const [cancelToken, setCancelToken] = useState(0);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const scrollDirRef = useRef<ScrollDirection>(scrollDirection);
  scrollDirRef.current = scrollDirection;
  const viewportSizeRef = useRef(viewportSize);
  viewportSizeRef.current = viewportSize;
  const pendingScrollCommitRef = useRef<{ scrollLeft: number; scrollTop: number } | null>(null);
  const gestureRafRef = useRef<number | null>(null);
  const gestureRef = useRef<{
    startDist: number;
    startZoom: number;
    currentZoom: number;
    startMidX: number;
    startMidY: number;
    lastMidX: number;
    lastMidY: number;
    vpLeft: number;
    vpTop: number;
    startScrollLeft: number;
    startScrollTop: number;
    anchorX: number;
    anchorY: number;
    startContentW: number;
    startContentH: number;
    pageWidth: number;
    pageHeight: number;
    scrollDir: ScrollDirection;
    hasPinched: boolean;
    lastTx: number;
    lastTy: number;
    lastRatio: number;
  } | null>(null);

  const getStableEmptyPage = useCallback(
    (pNum: number): PageData => {
      const existing = emptyPageCacheRef.current.get(pNum);
      if (existing && existing.docId === doc.id) return existing;
      const fresh = createEmptyPage(doc.id, pNum);
      emptyPageCacheRef.current.set(pNum, fresh);
      return fresh;
    },
    [doc.id]
  );

  const showNotice = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 2200);
  }, []);

  // Load metadata & annotated set ONLY when document ID changes
  useEffect(() => {
    emptyPageCacheRef.current.clear();
    setTitleDraft(doc.title);
    const startPage = Math.min(doc.lastPage || 1, doc.pageCount);
    setCurrentPage(startPage);
    setPageInput(String(startPage));
    setPagesMap(new Map());
    setPageRange([Math.max(1, startPage - 1), Math.min(doc.pageCount, startPage + 2)]);
    setToolSettings((prev) => ({
      ...prev,
      color: doc.paperColor === 'midnight' && prev.color === '#0F172A' ? '#F8FAFC' : prev.color,
      textColor: doc.paperColor === 'midnight' ? '#F1F5F9' : '#0F172A',
    }));

    listBookmarks(doc.id).then(setBookmarks);
    listFlashcards(doc.id).then(setFlashcards);
    listRecordings(doc.id).then(setRecordings);
    getAnnotatedPageNumbers(doc.id).then(setAnnotatedPages);
    // Preload all stored page records in background so thumbnail rail & surfing show real page text instantly
    getAllPagesForDoc(doc.id).then((all) => {
      const m = new Map<number, PageData>();
      for (const p of all) m.set(p.pageNumber, p);
      setOverviewPages(m);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id]);

  // Measure viewport width & height dynamically
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, Math.round(entry.contentRect.width));
        const h = Math.max(1, Math.round(entry.contentRect.height));
        setViewportSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Compute virtualized page stride for both Vertical and Horizontal scrolling
  const scaledW = Math.round(doc.pageWidth * zoom);
  const scaledH = Math.round(doc.pageHeight * zoom);
  const stride = (scrollDirection === 'horizontal' ? scaledW : scaledH) + PAGE_GAP;
  const totalContentWidth =
    scrollDirection === 'horizontal'
      ? Math.max(viewportSize.w, doc.pageCount * stride + PAGE_GAP)
      : Math.max(viewportSize.w, scaledW + 48);
  const totalContentHeight =
    scrollDirection === 'vertical'
      ? Math.max(viewportSize.h, doc.pageCount * stride + PAGE_GAP)
      : Math.max(viewportSize.h, scaledH + 48);

  // Continuous virtualization in BOTH Standard and Lite Mode (Lite caps overscan tighter for low-end tablets)
  const visiblePageNumbers = useMemo(() => {
    const arr: number[] = [];
    const maxEnd = Math.min(doc.pageCount, pageRange[1]);
    for (let i = Math.max(1, pageRange[0]); i <= maxEnd; i++) arr.push(i);
    return arr;
  }, [pageRange, doc.pageCount]);

  // Lazily load visible pages from IndexedDB (never depends on pagesMap to prevent loops)
  useEffect(() => {
    let active = true;
    const toFetch = visiblePageNumbers.filter((p) => !pagesMapRef.current.has(p));
    if (toFetch.length === 0) return;

    Promise.all(toFetch.map((pNum) => getPage(doc.id, pNum).then((data) => [pNum, data] as const))).then(
      (results) => {
        if (!active) return;
        setPagesMap((prev) => {
          let changed = false;
          const next = new Map(prev);
          for (const [pNum, data] of results) {
            if (!next.has(pNum)) {
              next.set(pNum, data);
              changed = true;
            }
          }
          if (!changed) return prev;
          const maxKeep = liteMode ? 8 : 16;
          if (next.size > maxKeep) {
            for (const key of Array.from(next.keys())) {
              if (!visiblePageNumbers.includes(key) && next.size > maxKeep - 4) {
                next.delete(key);
              }
            }
          }
          return next;
        });
      }
    );
    return () => {
      active = false;
    };
  }, [doc.id, visiblePageNumbers, liteMode]);

  // rAF-throttled scroll handler (silky smooth 120fps scrolling vertically or horizontally even on 1,000 pages!)
  const saveLastPageTimer = useRef<number | null>(null);
  const currentPageRef = useRef(currentPage);
  currentPageRef.current = currentPage;
  const pageRangeRef = useRef(pageRange);
  pageRangeRef.current = pageRange;
  const docRef = useRef(doc);
  docRef.current = doc;

  const updateViewportWindow = useCallback(
    (scrollLeft: number, scrollTop: number) => {
      const isHoriz = scrollDirRef.current === 'horizontal';
      const offset = isHoriz ? scrollLeft : scrollTop;
      const vpSpan = isHoriz ? viewportSizeRef.current.w : viewportSizeRef.current.h;
      const overscan = liteMode ? 0 : 1;
      const first = Math.max(1, Math.floor(offset / stride) + 1 - overscan);
      const last = Math.min(docRef.current.pageCount, Math.ceil((offset + vpSpan) / stride) + overscan);
      if (first !== pageRangeRef.current[0] || last !== pageRangeRef.current[1]) {
        setPageRange([first, last]);
      }
      const approxPage = Math.max(
        1,
        Math.min(docRef.current.pageCount, Math.floor((offset + vpSpan * 0.4) / stride) + 1)
      );
      if (approxPage !== currentPageRef.current) {
        setCurrentPage(approxPage);
        setPageInput(String(approxPage));
        if (saveLastPageTimer.current) window.clearTimeout(saveLastPageTimer.current);
        saveLastPageTimer.current = window.setTimeout(() => {
          saveDocument({ ...docRef.current, lastPage: approxPage });
        }, 550);
      }
    },
    [stride, liteMode]
  );

  const handleScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      // Ignore native scroll events while a two-finger GPU camera transform is active
      if (twoFingerRef.current) return;
      const left = e.currentTarget.scrollLeft;
      const top = e.currentTarget.scrollTop;
      if (scrollRafRef.current !== null) return;
      scrollRafRef.current = requestAnimationFrame(() => {
        scrollRafRef.current = null;
        updateViewportWindow(left, top);
      });
    },
    [updateViewportWindow]
  );

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) cancelAnimationFrame(scrollRafRef.current);
      if (gestureRafRef.current !== null) cancelAnimationFrame(gestureRafRef.current);
    };
  }, []);

  const jumpToPage = useCallback(
    (pageNum: number) => {
      const clamped = Math.max(1, Math.min(doc.pageCount, pageNum));
      setCurrentPage(clamped);
      setPageInput(String(clamped));
      const targetOffset = Math.max(0, (clamped - 1) * stride);
      const overscan = liteMode ? 0 : 1;
      setPageRange([
        Math.max(1, clamped - overscan),
        Math.min(doc.pageCount, clamped + (liteMode ? 1 : 2)),
      ]);
      const el = viewportRef.current;
      if (el) {
        if (scrollDirRef.current === 'horizontal') {
          el.scrollTo({ left: targetOffset, top: 0, behavior: 'auto' });
        } else {
          el.scrollTo({ top: targetOffset, behavior: 'auto' });
        }
      }
      if (thumbScrollRef.current && showSidebar) {
        thumbScrollRef.current.scrollTop = Math.max(0, (clamped - 3) * THUMB_ITEM_H);
      }
    },
    [doc.pageCount, stride, showSidebar, liteMode]
  );

  // When switching between Vertical and Horizontal scroll, stay right on the current page!
  const prevScrollDirRef = useRef<ScrollDirection>(scrollDirection);
  useLayoutEffect(() => {
    if (prevScrollDirRef.current === scrollDirection) return;
    prevScrollDirRef.current = scrollDirection;
    const el = viewportRef.current;
    const clamped = Math.max(1, Math.min(docRef.current.pageCount, currentPageRef.current));
    const newScaled =
      scrollDirection === 'horizontal'
        ? Math.round(docRef.current.pageWidth * zoomRef.current)
        : Math.round(docRef.current.pageHeight * zoomRef.current);
    const newOffset = Math.max(0, (clamped - 1) * (newScaled + PAGE_GAP));
    if (el) {
      if (scrollDirection === 'horizontal') {
        el.scrollLeft = newOffset;
        el.scrollTop = 0;
      } else {
        el.scrollTop = newOffset;
        el.scrollLeft = 0;
      }
    }
    const overscan = liteMode ? 0 : 1;
    setPageRange([
      Math.max(1, clamped - overscan),
      Math.min(docRef.current.pageCount, clamped + (liteMode ? 1 : 2)),
    ]);
  }, [scrollDirection, liteMode]);

  // Synchronously clear the GPU pinch preview transform & apply the final scroll coordinates
  // in the EXACT same paint frame as React committing the new zoom -> ZERO flicker / snap!
  useLayoutEffect(() => {
    const pending = pendingScrollCommitRef.current;
    if (!pending) return;
    pendingScrollCommitRef.current = null;
    const preview = contentPreviewRef.current;
    if (preview) {
      preview.style.transform = '';
      preview.style.transformOrigin = '';
    }
    const vp = viewportRef.current;
    if (vp) {
      vp.scrollLeft = pending.scrollLeft;
      vp.scrollTop = pending.scrollTop;
      updateViewportWindow(pending.scrollLeft, pending.scrollTop);
    }
  }, [zoom, updateViewportWindow]);

  // Native wheel mapping in Horizontal Scroll mode so mouse wheel scrolls smoothly left/right
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      if (scrollDirRef.current === 'horizontal' && !e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        vp.scrollLeft += e.deltaY;
      }
    };
    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => vp.removeEventListener('wheel', onWheel);
  }, []);

  // Native non-passive two-finger gesture controller:
  // Placing 2 fingers cancels any active stroke/eraser/laser dot and drives a pure GPU affine camera
  // (simultaneous smooth pinch-zoom + free panning left, right, up, and down with ZERO flicker!).
  useEffect(() => {
    const host = viewportHostRef.current;
    if (!host) return;

    const dist = (t1: Touch, t2: Touch) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
    const mid = (t1: Touch, t2: Touch) => ({
      x: (t1.clientX + t2.clientX) / 2,
      y: (t1.clientY + t2.clientY) / 2,
    });

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
        if (!twoFingerRef.current) {
          twoFingerRef.current = true;
          // Immediately cancel any ink/erase/laser dot started by the first finger
          setCancelToken((t) => t + 1);
        }
        const vp = viewportRef.current;
        const preview = contentPreviewRef.current;
        if (!vp || !preview) return;

        // If continuing from an active gesture (e.g. lifting & re-placing), commit current transform cleanly first
        const vpRect = vp.getBoundingClientRect();
        const m = mid(e.touches[0], e.touches[1]);
        const startScrollLeft = vp.scrollLeft;
        const startScrollTop = vp.scrollTop;
        const startZoom = zoomRef.current;
        const dir = scrollDirRef.current;
        const d = docRef.current;

        gestureRef.current = {
          startDist: Math.max(12, dist(e.touches[0], e.touches[1])),
          startZoom,
          currentZoom: startZoom,
          startMidX: m.x,
          startMidY: m.y,
          lastMidX: m.x,
          lastMidY: m.y,
          vpLeft: vpRect.left,
          vpTop: vpRect.top,
          startScrollLeft,
          startScrollTop,
          anchorX: m.x - vpRect.left + startScrollLeft,
          anchorY: m.y - vpRect.top + startScrollTop,
          startContentW: preview.offsetWidth || vpRect.width,
          startContentH: preview.offsetHeight || vpRect.height,
          pageWidth: d.pageWidth,
          pageHeight: d.pageHeight,
          scrollDir: dir,
          hasPinched: false,
          lastTx: 0,
          lastTy: 0,
          lastRatio: 1,
        };
      }
    };

    const flushGestureFrame = () => {
      gestureRafRef.current = null;
      const g = gestureRef.current;
      const preview = contentPreviewRef.current;
      if (!g || !preview) return;
      preview.style.willChange = 'transform';
      preview.style.transformOrigin = '0 0';
      preview.style.transform = `translate3d(${g.lastTx.toFixed(2)}px, ${g.lastTy.toFixed(2)}px, 0) scale(${g.lastRatio.toFixed(4)})`;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length >= 2 && gestureRef.current) {
        e.preventDefault();
        const g = gestureRef.current;
        const d = Math.max(12, dist(e.touches[0], e.touches[1]));
        const m = mid(e.touches[0], e.touches[1]);

        // Ignore small natural finger spread while two-finger panning so scrolling NEVER triggers auto-zoom!
        const distDelta = Math.abs(d - g.startDist);
        const relScaleDelta = Math.abs(d / g.startDist - 1);
        if (!g.hasPinched && distDelta > 20 && relScaleDelta > 0.1) {
          g.hasPinched = true;
        }

        const nextZoom = g.hasPinched
          ? Math.min(2.6, Math.max(0.45, g.startZoom * (d / g.startDist)))
          : g.startZoom;
        const ratio = nextZoom / g.startZoom;

        g.currentZoom = nextZoom;
        g.lastMidX = m.x;
        g.lastMidY = m.y;
        g.lastRatio = ratio;

        const relMidX = m.x - g.vpLeft;
        const relMidY = m.y - g.vpTop;

        // Pure GPU affine transform: NO scrollLeft/scrollTop mutation during drag -> zero flicker & exact placement!
        g.lastTx = relMidX + g.startScrollLeft - g.anchorX * ratio;
        g.lastTy = relMidY + g.startScrollTop - g.anchorY * ratio;

        if (gestureRafRef.current === null) {
          gestureRafRef.current = requestAnimationFrame(flushGestureFrame);
        }
      } else if (twoFingerRef.current) {
        // Keep blocking accidental single-finger stroke while lifting remaining finger
        e.preventDefault();
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2 && gestureRef.current) {
        if (gestureRafRef.current !== null) {
          cancelAnimationFrame(gestureRafRef.current);
          gestureRafRef.current = null;
        }
        const g = gestureRef.current;
        const vp = viewportRef.current;
        const preview = contentPreviewRef.current;

        if (vp && preview) {
          const committedZoom = g.hasPinched ? Math.round(g.currentZoom * 100) / 100 : g.startZoom;
          const zoomChanged = g.hasPinched && Math.abs(committedZoom - g.startZoom) >= 0.02;
          const relMidX = g.lastMidX - g.vpLeft;
          const relMidY = g.lastMidY - g.vpTop;

          if (!zoomChanged) {
            // Pure two-finger pan: exact 1:1 drop where your fingers stopped — ZERO zoom, ZERO shift!
            const targetLeft = Math.max(0, g.startScrollLeft - (g.lastMidX - g.startMidX));
            const targetTop = Math.max(0, g.startScrollTop - (g.lastMidY - g.startMidY));
            preview.style.transform = '';
            preview.style.transformOrigin = '';
            preview.style.willChange = '';
            vp.scrollLeft = targetLeft;
            vp.scrollTop = targetTop;
            updateViewportWindow(vp.scrollLeft, vp.scrollTop);
          } else {
            // Exact PAGE-ANCHORED zoom commit: accounts for fixed PAGE_GAP so page 100 or 1,000 has 0px drift!
            const ratio = committedZoom / g.startZoom;
            const vpW = viewportSizeRef.current.w;
            const vpH = viewportSizeRef.current.h;
            const maxPages = docRef.current.pageCount;
            let newAnchorX: number;
            let newAnchorY: number;

            if (g.scrollDir === 'vertical') {
              const oldScaledW = Math.round(g.pageWidth * g.startZoom);
              const oldScaledH = Math.round(g.pageHeight * g.startZoom);
              const newScaledW = Math.round(g.pageWidth * committedZoom);
              const newScaledH = Math.round(g.pageHeight * committedZoom);
              const oldStride = oldScaledH + PAGE_GAP;
              const newStride = newScaledH + PAGE_GAP;

              const pageIdx = Math.max(
                0,
                Math.min(maxPages - 1, Math.floor(Math.max(0, g.anchorY - PAGE_GAP / 2) / oldStride))
              );
              const localYNorm = (g.anchorY - (pageIdx * oldStride + PAGE_GAP / 2)) / Math.max(1, oldScaledH);
              newAnchorY = pageIdx * newStride + PAGE_GAP / 2 + localYNorm * newScaledH;

              const newContentW = Math.max(vpW, newScaledW + 48);
              const oldContentW = Math.max(vpW, oldScaledW + 48);
              newAnchorX = newContentW / 2 + (g.anchorX - oldContentW / 2) * ratio;
            } else {
              const oldScaledW = Math.round(g.pageWidth * g.startZoom);
              const oldScaledH = Math.round(g.pageHeight * g.startZoom);
              const newScaledW = Math.round(g.pageWidth * committedZoom);
              const newScaledH = Math.round(g.pageHeight * committedZoom);
              const oldStride = oldScaledW + PAGE_GAP;
              const newStride = newScaledW + PAGE_GAP;

              const pageIdx = Math.max(
                0,
                Math.min(maxPages - 1, Math.floor(Math.max(0, g.anchorX - PAGE_GAP / 2) / oldStride))
              );
              const localXNorm = (g.anchorX - (pageIdx * oldStride + PAGE_GAP / 2)) / Math.max(1, oldScaledW);
              newAnchorX = pageIdx * newStride + PAGE_GAP / 2 + localXNorm * newScaledW;

              const newContentH = Math.max(vpH, newScaledH + 48);
              const oldContentH = Math.max(vpH, oldScaledH + 48);
              newAnchorY = newContentH / 2 + (g.anchorY - oldContentH / 2) * ratio;
            }

            preview.style.willChange = '';
            pendingScrollCommitRef.current = {
              scrollLeft: Math.max(0, newAnchorX - relMidX),
              scrollTop: Math.max(0, newAnchorY - relMidY),
            };
            setZoom(committedZoom);
          }
        }
        gestureRef.current = null;
      }
      if (e.touches.length === 0) {
        // Release tool lock only once ALL fingers have lifted
        twoFingerRef.current = false;
      }
    };

    host.addEventListener('touchstart', onTouchStart, { passive: false, capture: true });
    host.addEventListener('touchmove', onTouchMove, { passive: false, capture: true });
    host.addEventListener('touchend', onTouchEnd, { passive: true, capture: true });
    host.addEventListener('touchcancel', onTouchEnd, { passive: true, capture: true });

    return () => {
      host.removeEventListener('touchstart', onTouchStart, { capture: true });
      host.removeEventListener('touchmove', onTouchMove, { capture: true });
      host.removeEventListener('touchend', onTouchEnd, { capture: true });
      host.removeEventListener('touchcancel', onTouchEnd, { capture: true });
    };
  }, [updateViewportWindow]);

  // Jump to initial lastPage on load
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || doc.lastPage <= 1) return;
    const offset = (doc.lastPage - 1) * stride;
    if (scrollDirRef.current === 'horizontal') {
      el.scrollLeft = offset;
    } else {
      el.scrollTop = offset;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id]);

  // Debounced IndexedDB persistence (never blocks main thread mid-stroke or forces App/doc re-render!)
  const pendingPageSavesRef = useRef<Map<string, PageData>>(new Map());
  const saveFlushTimerRef = useRef<number | null>(null);

  const cloudSyncTimerRef = useRef<number | null>(null);
  const scheduleSavePage = useCallback((pageData: PageData) => {
    pendingPageSavesRef.current.set(pageData.id, pageData);
    if (saveFlushTimerRef.current !== null) return;
    saveFlushTimerRef.current = window.setTimeout(() => {
      saveFlushTimerRef.current = null;
      const batch = Array.from(pendingPageSavesRef.current.values());
      pendingPageSavesRef.current.clear();
      for (const p of batch) savePage(p);
      const updatedDoc = { ...docRef.current, updatedAt: Date.now() };
      saveDocument(updatedDoc);

      // Debounced cloud sync if signed in
      if (user) {
        if (cloudSyncTimerRef.current !== null) window.clearTimeout(cloudSyncTimerRef.current);
        cloudSyncTimerRef.current = window.setTimeout(() => {
          cloudSyncTimerRef.current = null;
          syncDocumentMeta(updatedDoc)
            .then(() => Promise.all(batch.map((p) => syncPageToCloud(p).catch(() => {}))))
            .catch(() => {});
        }, 1600);
      }
    }, 350);
  }, [user]);

  useEffect(() => {
    return () => {
      if (saveFlushTimerRef.current !== null) {
        window.clearTimeout(saveFlushTimerRef.current);
        for (const p of Array.from(pendingPageSavesRef.current.values())) savePage(p);
        pendingPageSavesRef.current.clear();
      }
    };
  }, []);

  const updatePage = useCallback(
    (next: PageData, pushHistory = true) => {
      setPagesMap((prev) => {
        const existing = prev.get(next.pageNumber);
        if (pushHistory && existing) {
          history.pushSnapshot(existing);
        }
        const map = new Map(prev);
        map.set(next.pageNumber, next);
        return map;
      });
      setOverviewPages((prev) => {
        const map = new Map(prev);
        map.set(next.pageNumber, next);
        return map;
      });
      scheduleSavePage(next);
      if (pushHistory) {
        emitWritingActivity(false);
        const nextStats = recordPageActivity();
        onStudyStatsChange(nextStats);
      }
      setAnnotatedPages((prev) => {
        const hasContent =
          next.strokes.length > 0 || next.texts.length > 0 || next.tapes.length > 0 || next.images.length > 0;
        const already = prev.has(next.pageNumber);
        if (hasContent === already) return prev;
        const copy = new Set(prev);
        if (hasContent) copy.add(next.pageNumber);
        else copy.delete(next.pageNumber);
        return copy;
      });
    },
    [history, scheduleSavePage, onStudyStatsChange]
  );

  /** Add a draggable pastel sticky note right on top of the current page */
  const handleAddStickyNote = useCallback(
    (color: StickyNoteItem['color'] = 'yellow') => {
      const active = pagesMapRef.current.get(currentPageRef.current);
      if (!active) return;
      const existingCount = (active.stickyNotes || []).length;
      const note: StickyNoteItem = {
        id: `sn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        x: Math.min(doc.pageWidth - 210, 64 + (existingCount % 5) * 28),
        y: Math.min(doc.pageHeight - 140, 88 + (existingCount % 5) * 26),
        width: 196,
        text: '',
        color,
        collapsed: false,
      };
      updatePage({ ...active, stickyNotes: [...(active.stickyNotes || []), note] }, true);
      showNotice('Added sticky note — drag header to move');
    },
    [doc.pageWidth, doc.pageHeight, showNotice, updatePage]
  );

  /** Add a crisp draggable study stamp badge onto the current page */
  const handleAddStamp = useCallback(
    (emoji: string, label: string, tone: StampItem['tone']) => {
      const active = pagesMapRef.current.get(currentPageRef.current);
      if (!active) return;
      const existingCount = (active.stamps || []).length;
      const stamp: StampItem = {
        id: `smp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        x: Math.min(doc.pageWidth - 150, 72 + (existingCount % 4) * 22),
        y: Math.min(doc.pageHeight - 60, 72 + (existingCount % 5) * 32),
        emoji,
        label,
        tone,
      };
      updatePage({ ...active, stamps: [...(active.stamps || []), stamp] }, true);
      setOpenPopover(null);
      showNotice(`Stamped "${label}" on page ${currentPageRef.current}`);
    },
    [doc.pageWidth, doc.pageHeight, showNotice, updatePage]
  );

  /** Insert today's date neatly onto the top of the current page */
  const handleInsertDateStamp = useCallback(() => {
    const active = pagesMapRef.current.get(currentPageRef.current);
    if (!active) return;
    const formatted = new Date().toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    updatePage(
      {
        ...active,
        texts: [
          ...active.texts,
          {
            id: `txt_date_${Date.now()}`,
            x: 48,
            y: 34,
            width: 220,
            text: formatted,
            color: toolSettings.textColor,
            fontSize: 15,
            bold: true,
            italic: false,
            fontFamily: toolSettings.textFont,
          },
        ],
      },
      true
    );
    setOpenPopover(null);
    showNotice(`Inserted date: ${formatted}`);
  }, [showNotice, toolSettings.textColor, toolSettings.textFont, updatePage]);

  /** Paste ChatGPT answer as clean text onto the current page */
  const handleDropTextToPage = useCallback(
    (text: string) => {
      const active = pagesMapRef.current.get(currentPageRef.current);
      if (!active) return;
      updatePage(
        {
          ...active,
          texts: [
            ...active.texts,
            {
              id: `txt_gpt_${Date.now()}`,
              x: 48,
              y: Math.min(doc.pageHeight - 120, 80 + (active.texts.length % 5) * 44),
              width: Math.min(460, doc.pageWidth - 96),
              text,
              color: toolSettings.textColor,
              fontSize: 15,
              bold: false,
              italic: false,
              fontFamily: toolSettings.textFont,
            },
          ],
        },
        true
      );
      showNotice('Added answer as text on page');
    },
    [doc.pageHeight, doc.pageWidth, showNotice, toolSettings.textColor, toolSettings.textFont, updatePage]
  );

  /** Paste ChatGPT answer as a draggable mint sticky note on the current page */
  const handleDropStickyToPage = useCallback(
    (text: string) => {
      const active = pagesMapRef.current.get(currentPageRef.current);
      if (!active) return;
      const existingCount = (active.stickyNotes || []).length;
      const note: StickyNoteItem = {
        id: `sn_gpt_${Date.now()}`,
        x: Math.min(doc.pageWidth - 220, 64 + (existingCount % 4) * 26),
        y: Math.min(doc.pageHeight - 160, 88 + (existingCount % 4) * 26),
        width: 220,
        text,
        color: 'mint',
        collapsed: false,
      };
      updatePage({ ...active, stickyNotes: [...(active.stickyNotes || []), note] }, true);
      showNotice('Added answer as sticky note on page');
    },
    [doc.pageHeight, doc.pageWidth, showNotice, updatePage]
  );

  /** Paste scientific calculator result directly onto the current page */
  const handleInsertCalcResult = useCallback(
    (resultText: string) => {
      const active = pagesMapRef.current.get(currentPageRef.current);
      if (!active) return;
      updatePage(
        {
          ...active,
          texts: [
            ...active.texts,
            {
              id: `txt_calc_${Date.now()}`,
              x: Math.round(doc.pageWidth * 0.14),
              y: Math.round(doc.pageHeight * 0.18) + ((active.texts.length % 6) * 28),
              width: 260,
              text: resultText,
              color: '#0F172A',
              fontSize: 18,
              bold: true,
              italic: false,
              fontFamily: 'mono',
            },
          ],
        },
        true
      );
      showNotice(`Pasted "${resultText}" on page`);
    },
    [doc.pageHeight, doc.pageWidth, showNotice, updatePage]
  );

  /** Hide or reveal all occlusion tapes on the active page (Active Recall Quiz Mode) */
  const handleSetAllTapesRevealed = useCallback(
    (revealed: boolean) => {
      const active = pagesMapRef.current.get(currentPageRef.current);
      if (!active || active.tapes.length === 0) return;
      updatePage(
        {
          ...active,
          tapes: active.tapes.map((t) => ({ ...t, revealed })),
        },
        true
      );
      showNotice(revealed ? 'Revealed all occlusion tapes' : 'Masked all tapes — tap to recall!');
    },
    [showNotice, updatePage]
  );

  /** Step-quiz: reveal the next hidden occlusion tape on the current page */
  const handleRevealNextTape = useCallback(() => {
    const active = pagesMapRef.current.get(currentPageRef.current);
    if (!active || active.tapes.length === 0) return;
    const nextHidden = active.tapes.find((t) => !t.revealed);
    if (!nextHidden) {
      showNotice('All tapes revealed! Tap Hide All to restart.');
      return;
    }
    updatePage(
      {
        ...active,
        tapes: active.tapes.map((t) => (t.id === nextHidden.id ? { ...t, revealed: true } : t)),
      },
      true
    );
  }, [showNotice, updatePage]);

  /** Convert occlusion tapes on the active page into study flashcards */
  const handleTapesToFlashcards = useCallback(async () => {
    const active = pagesMapRef.current.get(currentPageRef.current);
    if (!active || active.tapes.length === 0) return;
    const created: Flashcard[] = [];
    for (let i = 0; i < active.tapes.length; i++) {
      const t = active.tapes[i];
      const fc: Flashcard = {
        id: `fc_tape_${Date.now()}_${i}`,
        docId: doc.id,
        pageNumber: active.pageNumber,
        front: `Hidden term #${i + 1} on page ${active.pageNumber}`,
        back: t.label?.trim() || `Review covered area on page ${active.pageNumber}`,
        intervalDays: 1,
        ease: 2.5,
        dueAt: Date.now(),
        reviews: 0,
        createdAt: Date.now(),
      };
      await saveFlashcard(fc);
      created.push(fc);
    }
    setFlashcards((prev) => [...created, ...prev]);
    showNotice(`Added ${created.length} flashcard${created.length === 1 ? '' : 's'} from page tapes`);
  }, [doc.id, showNotice]);

  /** Duplicate current page right at the end of the notebook with all ink, notes & stamps */
  const handleDuplicatePage = useCallback(async () => {
    const active = pagesMapRef.current.get(currentPageRef.current);
    if (!active) return;
    const newPageNum = doc.pageCount + 1;
    const copy: PageData = {
      ...active,
      id: `${doc.id}:${newPageNum}`,
      pageNumber: newPageNum,
      strokes: active.strokes.map((s) => ({ ...s, id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` })),
      texts: active.texts.map((t) => ({ ...t, id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` })),
      tapes: active.tapes.map((tp) => ({ ...tp, id: `tp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` })),
      images: active.images.map((im) => ({ ...im, id: `im_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` })),
      stickyNotes: (active.stickyNotes || []).map((n) => ({
        ...n,
        id: `sn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      })),
      stamps: (active.stamps || []).map((st) => ({
        ...st,
        id: `smp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      })),
      updatedAt: Date.now(),
    };
    await savePage(copy);
    setPagesMap((prev) => new Map(prev).set(newPageNum, copy));
    const updatedDoc = { ...doc, pageCount: newPageNum, updatedAt: Date.now() };
    await saveDocument(updatedDoc);
    onUpdateDoc(updatedDoc);
    setOpenPopover(null);
    showNotice(`Duplicated page ${active.pageNumber} → page ${newPageNum}`);
  }, [doc, onUpdateDoc, showNotice]);

  /** Clear all ink strokes on current page (keeps texts/notes/PDF, undoable!) */
  const handleClearPageInk = useCallback(() => {
    const active = pagesMapRef.current.get(currentPageRef.current);
    if (!active || active.strokes.length === 0) {
      showNotice('No ink strokes to clear on this page');
      return;
    }
    updatePage({ ...active, strokes: [] }, true);
    setOpenPopover(null);
    showNotice('Cleared ink strokes — press Ctrl+Z to undo');
  }, [showNotice, updatePage]);

  // Toggle Zen Fullscreen Mode with 'F' shortcut when not typing in an input
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        if (!e.metaKey && !e.ctrlKey && !e.altKey) {
          e.preventDefault();
          setZenMode((z) => {
            const next = !z;
            if (next) playSmoothChime('zen');
            return next;
          });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleBarrelSwitchTool = useCallback(
    (t: ToolType) => {
      setActiveTool(t);
      showNotice(`Stylus button → ${t}`);
    },
    [showNotice]
  );

  const handleFocusPage = useCallback((n: number) => {
    if (n !== currentPageRef.current) {
      setCurrentPage(n);
      setPageInput(String(n));
    }
  }, []);

  const handleUndo = useCallback(() => {
    const active = pagesMap.get(currentPage);
    if (!active) return;
    const prev = history.undo(active);
    if (prev) {
      setPagesMap((m) => new Map(m).set(currentPage, prev));
      savePage(prev);
      showNotice('Undid action');
    }
  }, [currentPage, history, pagesMap, showNotice]);

  const handleRedo = useCallback(() => {
    const active = pagesMap.get(currentPage);
    if (!active) return;
    const next = history.redo(active);
    if (next) {
      setPagesMap((m) => new Map(m).set(currentPage, next));
      savePage(next);
      showNotice('Redid action');
    }
  }, [currentPage, history, pagesMap, showNotice]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowPalette((p) => !p);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (typing) return;
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (typing) return;

      const k = e.key.toLowerCase();
      if (k === 'v') setActiveTool('pan');
      else if (k === 'p') setActiveTool('fountain');
      else if (k === 'b') setActiveTool('brush');
      else if (k === 'h') setActiveTool('highlighter');
      else if (k === 'e') setActiveTool('eraser');
      else if (k === 'l') setActiveTool('laser');
      else if (k === 's') setActiveTool('lasso');
      else if (k === 'a') setActiveTool('tape');
      else if (k === 't') setActiveTool('text');
      else if (k === 'r') setRuler((r) => ({ ...r, visible: !r.visible }));
      else if (k === 'g') setShowFocusBand((b) => !b);
      else if (e.key === '?') setShowShortcuts((s) => !s);
      else if (k === 'escape') {
        setOpenPopover(null);
        setShowFileMenu(false);
        setShowShortcuts(false);
      }
      else if (e.key === 'ArrowRight' || e.key === 'PageDown') jumpToPage(currentPage + 1);
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') jumpToPage(currentPage - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentPage, handleRedo, handleUndo, jumpToPage]);

  const handleInsertImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const img = new Image();
      img.onload = () => {
        const ratio = img.width / Math.max(1, img.height);
        const w = Math.min(420, Math.max(140, img.width));
        const h = w / ratio;
        const active = pagesMap.get(currentPage) || createEmptyPage(doc.id, currentPage);
        updatePage(
          {
            ...active,
            images: [
              ...active.images,
              {
                id: `img_${Date.now()}`,
                x: (doc.pageWidth - w) / 2,
                y: 160,
                width: w,
                height: h,
                dataUrl,
              },
            ],
          },
          true
        );
        setActiveTool('pan');
        showNotice('Image inserted');
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAddPages = async (count: number) => {
    const updated = { ...doc, pageCount: doc.pageCount + count, updatedAt: Date.now() };
    await saveDocument(updated);
    onUpdateDoc(updated);
    showNotice(`Added ${count} pages (${updated.pageCount.toLocaleString()} total)`);
  };

  const handleExportPng = async () => {
    setShowExportMenu(false);
    const active = pagesMap.get(currentPage) || (await getPage(doc.id, currentPage));
    const canvas = await compositePageToCanvas(doc, active, 2, true);
    const link = document.createElement('a');
    link.download = `${doc.title.replace(/[^a-z0-9-_]+/gi, '_')}_p${currentPage}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showNotice(`Exported page ${currentPage} as PNG`);
  };

  const handleExportPdf = async () => {
    setShowExportMenu(false);
    const rangeEnd = Math.min(doc.pageCount, currentPage + (doc.pageCount > 25 ? 0 : doc.pageCount - 1));
    const from = doc.pageCount > 25 ? currentPage : 1;
    setExportProgress(`Exporting PDF (${from}–${rangeEnd})...`);
    try {
      const bytes = await exportPagesToPdf(doc, from, rangeEnd, (cur, tot) => {
        setExportProgress(`Rendering ${cur} / ${tot}...`);
      });
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${doc.title.replace(/[^a-z0-9-_]+/gi, '_')}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      showNotice('PDF exported');
    } catch {
      showNotice('Export failed — try exporting fewer pages');
    } finally {
      setExportProgress(null);
    }
  };

  const handleExportBackup = async () => {
    setShowExportMenu(false);
    const json = await exportDocumentBundle(doc.id);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.title.replace(/[^a-z0-9-_]+/gi, '_')}.folio.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Backup downloaded (.folio.json)');
  };

  const handleToggleBookmarkCurrent = () => {
    if (openPopover === 'bookmark') {
      setOpenPopover(null);
      return;
    }
    const existing = bookmarks.find((b) => b.pageNumber === currentPage);
    if (existing) {
      setEditingQuickBmId(existing.id);
      setBmDraftLabel(existing.label);
      setBmDraftNote(existing.note || '');
      setBmDraftColor(existing.color);
    } else {
      setEditingQuickBmId(null);
      setBmDraftLabel(`Page ${currentPage.toLocaleString()}`);
      setBmDraftNote('');
      setBmDraftColor('#2563EB');
    }
    setOpenPopover('bookmark');
  };

  const handleSaveQuickBookmark = async () => {
    const label = bmDraftLabel.trim() || `Page ${currentPage.toLocaleString()}`;
    const note = bmDraftNote.trim() || undefined;
    if (editingQuickBmId) {
      const existing = bookmarks.find((b) => b.id === editingQuickBmId);
      if (existing) {
        const updated: Bookmark = { ...existing, label, note, color: bmDraftColor };
        await saveBookmark(updated);
        setBookmarks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
        showNotice('Bookmark note updated');
      }
    } else {
      const bm: Bookmark = {
        id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        docId: doc.id,
        pageNumber: currentPage,
        label,
        note,
        color: bmDraftColor,
        createdAt: Date.now(),
      };
      await saveBookmark(bm);
      setBookmarks((prev) => [...prev, bm].sort((a, b) => a.pageNumber - b.pageNumber));
      showNotice(`Bookmarked page ${currentPage.toLocaleString()}`);
    }
    setOpenPopover(null);
  };

  const handleDeleteQuickBookmark = async () => {
    if (!editingQuickBmId) return;
    await deleteBookmark(editingQuickBmId);
    setBookmarks((prev) => prev.filter((b) => b.id !== editingQuickBmId));
    setOpenPopover(null);
    showNotice('Bookmark removed');
  };

  const activePageData = pagesMap.get(currentPage) || createEmptyPage(doc.id, currentPage);
  const currentIsBookmarked = bookmarks.some((b) => b.pageNumber === currentPage);

  // Virtualized left thumbnail rail slice
  const thumbStart = Math.max(1, Math.floor(thumbScrollTop / THUMB_ITEM_H) + 1 - 2);
  const thumbEnd = Math.min(doc.pageCount, thumbStart + 16);
  const thumbNumbers = useMemo(() => {
    const a: number[] = [];
    for (let i = thumbStart; i <= thumbEnd; i++) a.push(i);
    return a;
  }, [thumbStart, thumbEnd]);

  const isCompactBar = viewport.useTwoLayerToolbar;
  const toolBtnSize = isCompactBar ? 'w-8 h-8' : 'w-9 h-9';

  const toolButton = (id: ToolType, label: string, icon: React.ReactNode, hasPopover = false) => {
    const active = activeTool === id;
    return (
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => {
            if (active && hasPopover) {
              setOpenPopover((p) => (p === id ? null : id));
            } else {
              setActiveTool(id);
              // Keep Laser Options closed when choosing Laser so user can present immediately without popup blocking view
              setOpenPopover(null);
            }
          }}
          title={label}
          aria-label={label}
          className={`flex items-center justify-center ${toolBtnSize} rounded-xl transition-all shrink-0 ${
            active
              ? id === 'laser'
                ? 'bg-rose-600 text-white shadow-sm shadow-rose-500/30'
                : 'bg-gradient-to-br from-violet-600 to-purple-600 text-white shadow-sm shadow-purple-500/30'
              : 'text-slate-700 dark:text-purple-100/80 hover:bg-purple-50 dark:hover:bg-purple-950/50 hover:text-purple-700 dark:hover:text-purple-200'
          }`}
        >
          {icon}
        </button>

        {openPopover === id && hasPopover && (
          <div className="absolute top-10 left-0 sm:left-1/2 sm:-translate-x-1/2 z-50 max-w-[calc(100vw-16px)]">
            {id === 'laser' && (
              <LaserPopover
                config={laserConfig}
                onChange={setLaserConfig}
                onClose={() => setOpenPopover(null)}
              />
            )}
            {(id === 'fountain' || id === 'ballpoint' || id === 'brush') && (
              <PenPopover settings={toolSettings} onChange={setToolSettings} />
            )}
            {id === 'highlighter' && (
              <PenPopover settings={toolSettings} isHighlighter onChange={setToolSettings} />
            )}
            {id === 'eraser' && (
              <EraserPopover
                settings={toolSettings}
                onChange={setToolSettings}
                onClearPage={() => {
                  updatePage({ ...activePageData, strokes: [] }, true);
                  setOpenPopover(null);
                  showNotice('Cleared ink on page');
                }}
              />
            )}
            {id === 'shape' && <ShapePopover settings={toolSettings} onChange={setToolSettings} />}
            {id === 'tape' && <TapePopover settings={toolSettings} onChange={setToolSettings} />}
          </div>
        )}
      </div>
    );
  };

  const commitTitle = () => {
    setEditingTitle(false);
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== doc.title) {
      const next = { ...doc, title: trimmed, updatedAt: Date.now() };
      saveDocument(next);
      onUpdateDoc(next);
    } else {
      setTitleDraft(doc.title);
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-gradient-to-br from-[#F3EFFB] via-[#F7F4FD] to-[#ECE5FA] dark:from-[#0F0B19] dark:via-[#140E22] dark:to-[#1B1330] overflow-hidden select-none">
      {/* Row 1: Studio Top Navigation Bar */}
      {!zenMode && (
      <header className={`${isCompactBar ? 'h-11 px-2 gap-1.5' : 'h-12 px-3 gap-3'} shrink-0 bg-white/90 dark:bg-[#161024]/92 backdrop-blur-md border-b border-purple-200/70 dark:border-purple-900/50 flex items-center justify-between relative z-50 shadow-[0_1px_12px_rgba(124,58,237,0.06)]`}>
        {/* Left: Back, Sidebar, Title */}
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-1.5 rounded-lg hover:bg-purple-50 dark:hover:bg-purple-950/60 text-purple-900 dark:text-purple-100 shrink-0 transition-colors"
            title="Back to Library"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowSidebar((s) => !s)}
            className={`p-1.5 rounded-md shrink-0 ${
              showSidebar
                ? 'bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
            title="Toggle page thumbnails"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowGrid(true)}
            className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0"
            title="All pages grid"
          >
            <Grid className="w-4 h-4" />
          </button>

          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1 shrink-0" />

          {/* Desktop-Grade File Menu */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowFileMenu((m) => !m);
                setShowExportMenu(false);
                setOpenPopover(null);
              }}
              className={`h-8 px-2.5 rounded-md text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                showFileMenu
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100'
              }`}
              title="File options"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              File
            </button>
            {showFileMenu && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute left-0 top-10 w-60 p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl z-50 text-xs space-y-0.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    onNewNotebook();
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <FilePlus2 className="w-3.5 h-3.5 text-blue-600" />
                  New Notebook
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setEditingTitle(true);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <Pen className="w-3.5 h-3.5 text-slate-500" />
                  Rename File
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    handleDuplicatePage();
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <CopyPlus className="w-3.5 h-3.5 text-emerald-600" />
                  Duplicate Current Page
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setShowOutline(true);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <ListTree className="w-3.5 h-3.5 text-violet-600" />
                  Smart Outline
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setShowPinboard(true);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <Network className="w-3.5 h-3.5 text-indigo-600" />
                  Concept Pinboard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setShowExams(true);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <CalendarClock className="w-3.5 h-3.5 text-blue-600" />
                  Exam Countdown
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setShowMusic(true);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <Music2 className="w-3.5 h-3.5 text-emerald-600" />
                  Study Music &amp; Uploads
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setShowPresentation(true);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-rose-600" />
                  Present Slideshow
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setShowInbox(true);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <ListTree className="w-3.5 h-3.5 text-emerald-600" />
                  Quick Notes &amp; Tasks
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setCaDictQuery('');
                    setShowCADict(true);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-600" />
                  CA India Dictionary
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setShowSyllabus(true);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <Layers className="w-3.5 h-3.5 text-indigo-600" />
                  Revision Tracker (R1–R3)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setShowPlanner(true);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <CalendarPlus className="w-3.5 h-3.5 text-emerald-600" />
                  Daily Study Schedule
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setShowErrorLog(true);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-600" />
                  Mistake Log (Error Book)
                </button>
                <div className="my-1 h-px bg-slate-100 dark:bg-slate-800" />
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    handleExportPdf();
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <FileDown className="w-3.5 h-3.5 text-slate-500" />
                  Export as PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    handleExportPng();
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
                  Export Page as PNG
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setShowFileMenu(false);
                    const n = await exportStudySummaryMarkdown(doc, bookmarks);
                    showNotice(`Exported study sheet (${n} items) as .md`);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <FileText className="w-3.5 h-3.5 text-amber-600" />
                  Export Study Sheet (.md)
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setShowFileMenu(false);
                    const n = await exportStudySummaryHtml(doc, bookmarks);
                    showNotice(`Downloaded printable study guide (${n} items)`);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-600" />
                  Printable Study Guide (.html)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    handleExportBackup();
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  Backup (.folio.json)
                </button>
                <div className="my-1 h-px bg-slate-100 dark:bg-slate-800" />
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    if (user) {
                      onSyncNow().then(() => showNotice('Synced with cloud!'));
                    } else {
                      onOpenAuth();
                    }
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-blue-600 dark:text-blue-400 font-medium"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  {user ? 'Sync to Cloud Now' : 'Sign In to Cloud Sync'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setShowShortcuts(true);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <Keyboard className="w-3.5 h-3.5 text-slate-500" />
                  Keyboard Shortcuts (?)
                </button>
                <div className="my-1 h-px bg-slate-100 dark:bg-slate-800" />
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setConfirmDeleteDoc(true);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center gap-2 text-rose-600 dark:text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Document
                </button>
              </div>
            )}
          </div>

          {editingTitle ? (
            <input
              autoFocus
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => e.key === 'Enter' && commitTitle()}
              className="text-sm font-semibold bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded outline-none text-slate-900 dark:text-slate-100 max-w-[220px]"
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditingTitle(true)}
              className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[220px] hover:text-blue-600 text-left"
              title="Click to rename notebook"
            >
              {doc.title}
            </button>
          )}
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            disabled={!history.canUndo(activePageData.id)}
            className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-35"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={!history.canRedo(activePageData.id)}
            className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-35"
            title="Redo (Ctrl+Shift+Z)"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowPalette(true)}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs text-slate-600 dark:text-slate-300 mx-1 whitespace-nowrap"
            title="Quick jump (Ctrl+K)"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Jump</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={handleToggleBookmarkCurrent}
              className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              title="Add or edit bookmark note"
            >
              <BookmarkIcon
                className={`w-4 h-4 ${currentIsBookmarked ? 'text-amber-500 fill-amber-500' : ''}`}
              />
            </button>

            {openPopover === 'bookmark' && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                className="absolute right-0 top-10 w-80 p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {editingQuickBmId ? 'Edit Bookmark' : 'Bookmark Page'} {currentPage.toLocaleString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenPopover(null);
                      setDrawerTab('bookmarks');
                      setShowDrawer(true);
                    }}
                    className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                  >
                    View all ({bookmarks.length})
                  </button>
                </div>
                <input
                  type="text"
                  autoFocus
                  value={bmDraftLabel}
                  onChange={(e) => setBmDraftLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) handleSaveQuickBookmark();
                  }}
                  placeholder="Title, e.g. Key formula"
                  className="w-full px-2.5 py-1.5 text-sm rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500/40"
                />
                <textarea
                  value={bmDraftNote}
                  onChange={(e) => setBmDraftNote(e.target.value)}
                  rows={3}
                  placeholder="Write any important information, exam tip, or summary to remember..."
                  className="w-full px-2.5 py-1.5 text-xs leading-relaxed rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500/40 resize-none"
                />
                <div className="flex items-center justify-between pt-0.5">
                  <div className="flex items-center gap-1.5">
                    {['#2563EB', '#059669', '#D97706', '#DC2626', '#7C3AED'].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setBmDraftColor(c)}
                        style={{ backgroundColor: c }}
                        className={`w-4 h-4 rounded-full ${
                          bmDraftColor === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white' : ''
                        }`}
                        aria-label={`Select color ${c}`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {editingQuickBmId && (
                      <button
                        type="button"
                        onClick={handleDeleteQuickBookmark}
                        className="px-2 py-1 rounded-md text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                      >
                        Remove
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSaveQuickBookmark}
                      className="px-3 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium whitespace-nowrap"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenPopover((p) => (p === 'template' ? null : 'template'))}
              className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              title="Paper template & color"
            >
              <Layers className="w-4 h-4" />
            </button>
            {openPopover === 'template' && (
              <div className="absolute right-0 top-10 z-50">
                <TemplatePopover
                  template={activePageData.templateOverride || doc.template}
                  paperColor={activePageData.colorOverride || doc.paperColor}
                  onChangeTemplate={(t: PaperTemplate) => {
                    updatePage({ ...activePageData, templateOverride: t }, false);
                    setOpenPopover(null);
                  }}
                  onChangeColor={(c: PaperColor) => {
                    const updatedDoc = { ...doc, paperColor: c, updatedAt: Date.now() };
                    saveDocument(updatedDoc);
                    onUpdateDoc(updatedDoc);
                    setOpenPopover(null);
                  }}
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowZoomBox((z) => !z)}
            className={`p-1.5 rounded-md ${
              showZoomBox
                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
            title="Zoom Writing Box"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowExportMenu((e) => !e)}
              className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              title="Export"
            >
              <Download className="w-4 h-4" />
            </button>
            {showExportMenu && (
              <div className="absolute right-0 top-10 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl py-1.5 z-50 text-xs">
                <button
                  type="button"
                  onClick={handleExportPng}
                  className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-200"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-slate-400" />
                  Current page as PNG
                </button>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-200"
                >
                  <FileDown className="w-3.5 h-3.5 text-slate-400" />
                  {doc.pageCount > 25 ? 'Current page as PDF' : 'Full notebook as PDF'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setShowExportMenu(false);
                    const n = await exportStudySummaryHtml(doc, bookmarks);
                    showNotice(`Downloaded printable study guide (${n} items)`);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-200"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-500" />
                  Printable study guide (.html)
                </button>
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-200"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                  Backup (.folio.json)
                </button>
              </div>
            )}
          </div>

          {/* Live Study Time & Daily Streak Button */}
          <button
            type="button"
            onClick={() => setShowStatsModal(true)}
            className="h-8 px-2.5 rounded-lg bg-purple-50 dark:bg-purple-950/50 border border-purple-200/80 dark:border-purple-800/60 text-purple-900 dark:text-purple-100 text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-purple-100 dark:hover:bg-purple-900/60 transition-colors"
            title="Live Study Time, Analytics Chart & Daily Streak"
          >
            <span className="font-mono tabular-nums">
              {formatStudyClock(studyStats.todayMinutes * 60 + extraMinuteSeconds)}
            </span>
            <span className="hidden sm:inline text-purple-300 dark:text-purple-600 font-normal">·</span>
            <Flame className="w-3.5 h-3.5 text-amber-500 hidden sm:inline" />
            <span className="hidden sm:inline font-mono tabular-nums">{studyStats.streakDays}d</span>
          </button>

          {/* One-Click Restore Button when Top Daily Goal Bar is Hidden */}
          {!goalBarCfg.visible && (
            <button
              type="button"
              onClick={() => {
                updateGoalBarCfg({ ...goalBarCfg, visible: true });
                showNotice('Daily Goal Bar restored');
              }}
              className="h-8 px-2.5 rounded-lg bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm shadow-purple-500/25 transition-all"
              title="Show the hidden Top Daily Goal Bar"
            >
              <Target className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Show Goal Bar</span>
            </button>
          )}

          {/* Account / Cross-Browser Sync Button */}
          <button
            type="button"
            onClick={onOpenAuth}
            className={`h-8 px-2 rounded-md border text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
              user
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100'
            }`}
            title={user ? `Synced (${user.email})` : 'Sign in to keep work synced across browsers'}
          >
            {syncing ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : user?.photoURL ? (
              <img src={user.photoURL} alt="" className="w-4 h-4 rounded-full" />
            ) : (
              <Cloud className="w-3.5 h-3.5 text-blue-600" />
            )}
            <span className="hidden xl:inline">{user ? 'Synced' : 'Sign In'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleDark}
            className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            title="Toggle light/dark mode"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowDrawer((d) => !d)}
            className={`p-1.5 rounded-md ${
              showDrawer
                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
            title="Study Panel (Bookmarks, Cards, Audio, Timer)"
          >
            <PanelRight className="w-4 h-4" />
          </button>
        </div>
      </header>
      )}

      {/* Custom Animated Top Daily Goal Bar (supports up to 24h target, skins, animations, captions & auto-timer state) */}
      {!zenMode && (
        <StudyGoalBar
          todayMinutes={studyStats.todayMinutes}
          extraSeconds={extraMinuteSeconds}
          dailyGoalMinutes={studyStats.dailyGoalMinutes}
          onChangeGoalMinutes={(mins) => {
            onStudyStatsChange({ ...studyStats, dailyGoalMinutes: Math.max(5, Math.min(1440, mins)) });
          }}
          config={goalBarCfg}
          onChangeConfig={updateGoalBarCfg}
          onOpenAnalytics={() => setShowStatsModal(true)}
          autoTimerStatus={autoTimerStatus}
          idleSecondsLeft={idleSecondsLeft}
          onToggleTimer={handleToggleAutoTimer}
          compactWidth={isCompactBar}
          variant="studio"
        />
      )}

      {/* Row 2: Adaptive Drawing & Study Toolbar
          - Vertical / Portrait / Compact: cleanly splits into 2 compact balanced layers with minimize chevron!
          - Horizontal / Landscape / Desktop: maximizes into a single spacious full-width row. */}
      {!zenMode && (
      <div
        className={`shrink-0 bg-white/88 dark:bg-[#191229]/92 backdrop-blur-md border-b border-purple-200/70 dark:border-purple-900/50 relative z-50 overflow-visible ${
          isCompactBar
            ? 'px-2 py-1 flex flex-col gap-1'
            : 'min-h-12 px-3 py-1 flex flex-wrap items-center justify-center gap-1'
        }`}
      >
        {/* Layer 1: Primary Writing Tools */}
        <div
          className={`flex items-center gap-0.5 flex-wrap ${
            isCompactBar ? 'justify-center w-full' : 'justify-center gap-1'
          }`}
        >
          {toolButton('pan', 'Pan / Select (V)', <Hand className="w-4 h-4" />)}
          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />
          {isToolShown('fountain') && toolButton('fountain', 'Fountain Pen (P)', <PenTool className="w-4 h-4" />, true)}
          {isToolShown('ballpoint') && toolButton('ballpoint', 'Ballpoint Pen', <Pen className="w-4 h-4" />, true)}
          {isToolShown('brush') && toolButton('brush', 'Tilt Brush (B)', <Brush className="w-4 h-4" />, true)}
          {isToolShown('highlighter') && toolButton('highlighter', 'Highlighter (H)', <Highlighter className="w-4 h-4" />, true)}
          {isToolShown('eraser') && toolButton('eraser', 'Eraser (E)', <Eraser className="w-4 h-4" />, true)}
          {isToolShown('lasso') && toolButton('lasso', 'Lasso Select (S)', <Lasso className="w-4 h-4" />)}
          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />
          {isToolShown('laser') && toolButton('laser', 'Laser Pointer & Customizer (L)', <Radio className="w-4 h-4" />, true)}
          {isToolShown('tape') && toolButton('tape', 'Study Occlusion Tape (A)', <StickyNote className="w-4 h-4" />, true)}
          {isToolShown('shape') && toolButton('shape', 'Shapes & Arrows', <Shapes className="w-4 h-4" />, true)}
          {isToolShown('text') && toolButton('text', 'Text Box (T)', <Type className="w-4 h-4" />)}
          {isCompactBar && (
            <button
              type="button"
              onClick={() => setToolbarLayer2Collapsed((c) => !c)}
              title={toolbarLayer2Collapsed ? 'Show second toolbar layer' : 'Minimize second toolbar layer'}
              aria-label={toolbarLayer2Collapsed ? 'Expand study tools' : 'Minimize study tools'}
              className="ml-0.5 flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0"
            >
              {toolbarLayer2Collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>
          )}
        </div>

        {/* Layer 2: Study, AI & Hardware Controls (collapsible in portrait, inline in landscape) */}
        {(!isCompactBar || !toolbarLayer2Collapsed) && (
        <div
          className={`flex items-center flex-wrap ${
            isCompactBar
              ? 'justify-center gap-0.5 pt-1 border-t border-slate-100 dark:border-slate-800/80 w-full'
              : 'justify-center gap-1'
          }`}
        >
          {!isCompactBar && <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />}

          {/* 1. Sticky Note button */}
          {isToolShown('stickyNote') && (
          <button
            type="button"
            onClick={() => handleAddStickyNote('yellow')}
            title="Add draggable sticky note"
            className="flex items-center justify-center w-9 h-9 rounded-lg text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 shrink-0"
          >
            <StickyNote className="w-4 h-4" />
          </button>
          )}

          {/* 2. Study Stamps popover */}
          {isToolShown('stamps') && (
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setOpenPopover((p) => (p === 'stamps' ? null : 'stamps'))}
              title="Add study stamp / badge"
              className={`flex items-center justify-center w-9 h-9 rounded-lg shrink-0 ${
                openPopover === 'stamps'
                  ? 'bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </button>
            {openPopover === 'stamps' && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="absolute top-11 left-1/2 -translate-x-1/2 w-60 p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl z-50 space-y-2 text-xs"
              >
                <div className="font-semibold text-slate-900 dark:text-slate-100">Study Stamps</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { emoji: '★', label: 'Important', tone: 'amber' },
                      { emoji: '✓', label: 'Done', tone: 'emerald' },
                      { emoji: '⚠', label: 'Exam', tone: 'rose' },
                      { emoji: '?', label: 'Review', tone: 'blue' },
                      { emoji: '💡', label: 'Key Idea', tone: 'amber' },
                      { emoji: '📌', label: 'Remember', tone: 'purple' },
                      { emoji: '🔥', label: 'Priority', tone: 'rose' },
                      { emoji: '🎯', label: 'Goal', tone: 'blue' },
                      { emoji: 'A+', label: 'Mastered', tone: 'emerald' },
                      { emoji: '✓', label: 'Verified', tone: 'slate' },
                    ] as Array<{ emoji: string; label: string; tone: StampItem['tone'] }>
                  ).map((st) => (
                    <button
                      key={st.label}
                      type="button"
                      onClick={() => handleAddStamp(st.emoji, st.label, st.tone)}
                      className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5"
                    >
                      <span>{st.emoji}</span>
                      <span className="truncate">{st.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          )}

          {/* 3. Focus Pomodoro Timer toggle */}
          {isToolShown('timer') && (
          <button
            type="button"
            onClick={() => setShowTimer((t) => !t)}
            title="Floating Focus / Pomodoro Timer"
            className={`flex items-center justify-center w-9 h-9 rounded-lg shrink-0 ${
              showTimer
                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Timer className="w-4 h-4" />
          </button>
          )}

          {/* 4. Scientific Calculator toggle */}
          {isToolShown('calc') && (
          <button
            type="button"
            onClick={() => setShowCalc((c) => !c)}
            title="Floating Scientific Calculator"
            className={`flex items-center justify-center w-9 h-9 rounded-lg shrink-0 ${
              showCalc
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Calculator className="w-4 h-4" />
          </button>
          )}

          {/* 5. Quick Page Actions + Stats popover */}
          {isToolShown('pageActions') && (
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setOpenPopover((p) => (p === 'pageActions' ? null : 'pageActions'))}
              title="Page Actions (Duplicate, Date, Clear, Stats)"
              className={`flex items-center justify-center w-9 h-9 rounded-lg shrink-0 ${
                openPopover === 'pageActions'
                  ? 'bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
            {openPopover === 'pageActions' && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="absolute top-11 right-0 w-56 p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl z-50 space-y-1 text-xs"
              >
                <div className="px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300 flex items-center justify-between">
                  <span>Page {currentPage} stats</span>
                  <span className="font-mono font-semibold">
                    {activePageData.strokes.length} ink · {activePageData.texts.length} txt
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleInsertDateStamp}
                  className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-left flex items-center gap-2 text-slate-800 dark:text-slate-200"
                >
                  <CalendarPlus className="w-3.5 h-3.5 text-blue-500" />
                  Insert Today&apos;s Date
                </button>
                <button
                  type="button"
                  onClick={handleDuplicatePage}
                  className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-left flex items-center gap-2 text-slate-800 dark:text-slate-200"
                >
                  <CopyPlus className="w-3.5 h-3.5 text-emerald-500" />
                  Duplicate Current Page
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    handleExportPng();
                  }}
                  className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-left flex items-center gap-2 text-slate-800 dark:text-slate-200"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-violet-500" />
                  Save Page as PNG
                </button>
                <button
                  type="button"
                  onClick={handleClearPageInk}
                  className="w-full px-2.5 py-2 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-left flex items-center gap-2 text-rose-600 dark:text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear Ink on Page
                </button>
              </div>
            )}
          </div>
          )}

          {/* 6. Split Screen & ChatGPT Companion */}
          {isToolShown('chatgpt') && (
          <button
            type="button"
            onClick={() => {
              if (splitOpen && splitTab === 'chatgpt') setSplitOpen(false);
              else {
                setSplitTab('chatgpt');
                setSplitOpen(true);
              }
            }}
            title="Open ChatGPT side-by-side companion"
            className={`h-8 px-2 rounded-lg text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 border transition-colors ${
              splitOpen && splitTab === 'chatgpt'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">ChatGPT</span>
          </button>
          )}

          {isToolShown('split') && (
          <button
            type="button"
            onClick={() => {
              if (splitOpen && splitTab === 'doc') setSplitOpen(false);
              else {
                setSplitTab('doc');
                setSplitOpen(true);
              }
            }}
            title="Split Screen — view 2nd PDF/notebook or Web side-by-side"
            className={`flex items-center justify-center w-9 h-9 rounded-lg shrink-0 ${
              splitOpen && splitTab !== 'chatgpt'
                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <SplitSquareHorizontal className="w-4 h-4" />
          </button>
          )}

          {/* 7. Zen / Fullscreen Focus Mode */}
          {isToolShown('zen') && (
          <button
            type="button"
            onClick={() => {
              playSmoothChime('zen');
              setZenMode(true);
            }}
            title="Zen Fullscreen Mode (F)"
            className="flex items-center justify-center w-9 h-9 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          )}

          {isToolShown('focusBand') && (
          <button
            type="button"
            onClick={() => setShowFocusBand((b) => !b)}
            title="Reading Focus Band / Line Spotlight (G)"
            className={`flex items-center justify-center w-9 h-9 rounded-lg shrink-0 ${
              showFocusBand
                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Eye className="w-4 h-4" />
          </button>
          )}

          {isToolShown('outline') && (
          <button
            type="button"
            onClick={() => setShowOutline(true)}
            title="Smart Auto-Outline (Bookmarks, Sticky Notes, Headings)"
            className="flex items-center justify-center w-9 h-9 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <ListTree className="w-4 h-4" />
          </button>
          )}

          {isToolShown('pinboard') && (
          <button
            type="button"
            onClick={() => setShowPinboard(true)}
            title="Concept Pinboard & Mind Map"
            className="flex items-center justify-center w-9 h-9 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <Network className="w-4 h-4" />
          </button>
          )}

          {isToolShown('exams') && (
          <button
            type="button"
            onClick={() => setShowExams(true)}
            title="Exam Countdown & Study Planner"
            className="flex items-center justify-center w-9 h-9 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <CalendarClock className="w-4 h-4" />
          </button>
          )}

          {isToolShown('formulaPad') && (
          <button
            type="button"
            onClick={() => setShowFormulaPad((f) => !f)}
            title="Equation & STEM Symbol Pad"
            className={`flex items-center justify-center w-9 h-9 rounded-lg shrink-0 ${
              showFormulaPad
                ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Sigma className="w-4 h-4" />
          </button>
          )}

          {isToolShown('caDict') && (
          <button
            type="button"
            onClick={() => {
              setCaDictQuery('');
              setShowCADict((v) => !v);
            }}
            title="CA India & English Dictionary — Search & Define any term"
            className={`flex items-center justify-center w-9 h-9 rounded-xl shrink-0 transition-colors ${
              showCADict
                ? 'bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-200'
                : 'text-slate-700 dark:text-purple-100/80 hover:bg-purple-50 dark:hover:bg-purple-950/50'
            }`}
          >
            <BookOpen className="w-4 h-4" />
          </button>
          )}

          {isToolShown('smartLab') && (
          <button
            type="button"
            onClick={() => {
              setSmartHubTab('mindmap');
              setShowSmartHub(true);
            }}
            title="Smart Notes Lab — 15 Unique Features & Idea Evolution Tracker"
            className={`flex items-center justify-center w-9 h-9 rounded-xl shrink-0 transition-colors ${
              showSmartHub
                ? 'bg-gradient-to-br from-violet-600 to-purple-600 text-white shadow-sm'
                : 'text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/60 border border-purple-200/60 dark:border-purple-800/50'
            }`}
          >
            <Sparkles className="w-4 h-4" />
          </button>
          )}

          {isToolShown('music') && (
          <button
            type="button"
            onClick={() => setShowMusic(true)}
            title="Study Music & Upload Songs"
            className={`flex items-center justify-center w-9 h-9 rounded-lg shrink-0 ${
              ambientKind !== 'off'
                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Music2 className="w-4 h-4" />
          </button>
          )}

          {isToolShown('insertImage') && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Insert image / diagram"
            className="flex items-center justify-center w-9 h-9 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <ImageIcon className="w-4 h-4" />
          </button>
          )}
          <input ref={fileInputRef} type="file" accept="image/*" onChange={handleInsertImage} className="hidden" />

          {isToolShown('ruler') && (
          <button
            type="button"
            onClick={() => setRuler((r) => ({ ...r, visible: !r.visible }))}
            title="Toggle Ruler Guide (R)"
            className={`flex items-center justify-center w-9 h-9 rounded-lg shrink-0 transition-colors ${
              ruler.visible
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Ruler className="w-4 h-4" />
          </button>
          )}

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

          {/* Quick Laser Customizer Trigger (only opens on explicit click, stays closed when choosing Laser) */}
          {activeTool === 'laser' && (
            <button
              type="button"
              onClick={() => setOpenPopover((p) => (p === 'laser' ? null : 'laser'))}
              className="px-2.5 h-8 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: laserConfig.color }}
              />
              Laser Options
            </button>
          )}

          {/* Stylus-Only / Bluetooth / Palm Rejection Control */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenPopover((p) => (p === 'stylus' ? null : 'stylus'))}
              className={`h-8 px-2.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border ${
                stylusConfig.stylusOnly || bt.state.connected
                  ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
              }`}
              title="Stylus-only palm rejection & Bluetooth settings"
            >
              {bt.state.connected ? (
                <BluetoothConnected className="w-3.5 h-3.5" />
              ) : (
                <Bluetooth className="w-3.5 h-3.5" />
              )}
              <span className={isCompactBar ? 'hidden' : 'inline'}>
                {stylusConfig.stylusOnly ? 'Stylus Only' : 'Stylus & Touch'}
              </span>
            </button>
            {openPopover === 'stylus' && (
              <div className="absolute top-10 right-0 z-50">
                <StylusBluetoothPopover
                  config={stylusConfig}
                  btState={bt.state}
                  onChange={setStylusConfig}
                  onConnectBT={bt.connect}
                  onDisconnectBT={bt.disconnect}
                />
              </div>
            )}
          </div>

          {/* Scroll Direction Toggle: Continuous Vertical or Horizontal Scrolling */}
          <div className="flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setScrollDirection('vertical');
                showNotice('Vertical continuous scroll');
              }}
              title="Scroll pages vertically"
              className={`h-7 px-2 rounded text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap ${
                scrollDirection === 'vertical'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Rows3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setScrollDirection('horizontal');
                showNotice('Horizontal continuous scroll');
              }}
              title="Scroll pages horizontally"
              className={`h-7 px-2 rounded text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap ${
                scrollDirection === 'horizontal'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Low-End Tablet Lite Mode Toggle (Continuous Scroll + DPR 1 + Tight Overscan) */}
          <button
            type="button"
            onClick={() => {
              setLiteMode((m) => {
                const next = !m;
                showNotice(next ? 'Lite Mode on (fast DPR, fewer buffered pages)' : 'Standard Mode');
                return next;
              });
            }}
            title="Toggle Lite Mode for low-end tablets (lightweight ink, laser, and tighter page buffer)"
            className={`h-8 px-2.5 rounded-md text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 border ${
              liteMode
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span className={isCompactBar ? 'hidden' : 'inline'}>{liteMode ? 'Lite' : 'Fast'}</span>
          </button>

          {/* Permanent Customize Top Toolbar Manager */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setOpenPopover((p) => (p === 'customizeBar' ? null : 'customizeBar'))}
              title="Customize top toolbar — remove or restore tools permanently"
              className={`flex items-center justify-center w-8 h-8 rounded-md border transition-colors shrink-0 ${
                openPopover === 'customizeBar' || hiddenTools.length > 0
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
            {openPopover === 'customizeBar' && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="absolute top-10 right-0 w-72 p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl z-50 text-xs space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-slate-100">Customize Toolbar</div>
                    <div className="text-[10px] text-slate-500">
                      {CUSTOMIZABLE_TOOLS.length - hiddenTools.length} of {CUSTOMIZABLE_TOOLS.length} shown (saved permanently)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={resetHiddenTools}
                    className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                  >
                    Show All
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                  {(['Writing', 'Study'] as const).map((grp) => (
                    <div key={grp} className="space-y-1">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        {grp} Tools
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {CUSTOMIZABLE_TOOLS.filter((t) => t.group === grp).map((tool) => {
                          const shown = isToolShown(tool.id);
                          return (
                            <label
                              key={tool.id}
                              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border cursor-pointer text-[11px] font-medium ${
                                shown
                                  ? 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                                  : 'bg-white dark:bg-slate-950 border-dashed border-slate-200 dark:border-slate-800 text-slate-400'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={shown}
                                onChange={() => toggleHiddenTool(tool.id)}
                                className="accent-blue-600 w-3.5 h-3.5 shrink-0"
                              />
                              <span className="truncate">{tool.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-purple-100 dark:border-purple-900/50 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-700 dark:text-purple-100 flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                    Top Daily Goal Bar
                  </span>
                  <button
                    type="button"
                    onClick={() => updateGoalBarCfg({ ...goalBarCfg, visible: !goalBarCfg.visible })}
                    className={`px-2.5 py-0.5 rounded-lg text-[10px] font-semibold border transition-colors ${
                      goalBarCfg.visible
                        ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300'
                        : 'bg-purple-600 text-white border-purple-600 hover:bg-purple-700'
                    }`}
                  >
                    {goalBarCfg.visible ? 'Shown' : 'Restore'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
        )}
      </div>
      )}

      {/* Main Studio Body (supports resizable side-by-side OR stacked Split Screen!) */}
      <div
        ref={studioBodyRef}
        className={`flex-1 flex min-h-0 relative overflow-hidden ${
          splitOpen && splitStacked
            ? splitSwapped
              ? 'flex-col-reverse'
              : 'flex-col'
            : splitOpen && splitSwapped
            ? 'flex-row-reverse'
            : 'flex-row'
        }`}
      >
        {/* Virtualized Left Thumbnail Rail */}
        {!zenMode && showSidebar && !splitStacked && (
          <aside
            ref={thumbScrollRef}
            onScroll={(e) => setThumbScrollTop(e.currentTarget.scrollTop)}
            className="w-36 shrink-0 bg-white/90 dark:bg-[#161024]/92 backdrop-blur-sm border-r border-purple-200/70 dark:border-purple-900/50 overflow-y-auto studio-scroll relative"
          >
            <div style={{ height: `${doc.pageCount * THUMB_ITEM_H + 16}px`, position: 'relative' }}>
              {thumbNumbers.map((pNum) => {
                const isActive = pNum === currentPage;
                const isMarked = bookmarks.some((b) => b.pageNumber === pNum);
                const hasInk = annotatedPages.has(pNum);
                const pData = pagesMap.get(pNum) || overviewPages.get(pNum);
                const palette =
                  pData?.colorOverride && PAPER_COLORS[pData.colorOverride]
                    ? PAPER_COLORS[pData.colorOverride]
                    : PAPER_COLORS[doc.paperColor] || PAPER_COLORS.white;
                const snippet = pData?.texts
                  ? pData.texts
                      .filter((t) => t.text.trim())
                      .sort((a, b) => a.y - b.y)
                      .map((t) => t.text.trim())
                      .join(' · ')
                      .slice(0, 72)
                  : '';
                const hasPreloaded =
                  doc.kind === 'pdf' && doc.pdfBlobId ? Boolean(getPreloadedPdfPage(doc.pdfBlobId, pNum)) : false;
                const isDarkThumb =
                  doc.kind !== 'pdf' &&
                  (pData?.colorOverride === 'midnight' || (!pData?.colorOverride && doc.paperColor === 'midnight'));
                return (
                  <button
                    key={pNum}
                    type="button"
                    onClick={() => jumpToPage(pNum)}
                    style={{
                      position: 'absolute',
                      top: `${(pNum - 1) * THUMB_ITEM_H + 8}px`,
                      left: '12px',
                      right: '12px',
                      height: `${THUMB_ITEM_H - 12}px`,
                    }}
                    className="flex flex-col items-center gap-1 focus:outline-none group"
                  >
                    <div
                      style={{ backgroundColor: doc.kind === 'pdf' ? '#FFFFFF' : palette.bg }}
                      className={`w-full flex-1 rounded-sm border relative transition-all overflow-hidden text-left p-1.5 ${
                        isActive
                          ? 'border-blue-600 ring-2 ring-blue-500/30'
                          : 'border-slate-300 dark:border-slate-700 group-hover:border-blue-400'
                      }`}
                    >
                      {snippet ? (
                        <div
                          className={`text-[6.5px] leading-[1.25] line-clamp-5 break-words pointer-events-none ${
                            isDarkThumb ? 'text-slate-200' : 'text-slate-700'
                          }`}
                        >
                          {snippet}
                        </div>
                      ) : hasInk || hasPreloaded ? (
                        <div className="w-full h-full flex flex-col justify-center gap-1 opacity-45 pointer-events-none">
                          <div className="h-0.5 bg-slate-500 w-3/4 rounded" />
                          <div className="h-0.5 bg-slate-400 w-full rounded" />
                          <div className="h-0.5 bg-slate-400 w-2/3 rounded" />
                        </div>
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                            {pNum.toLocaleString()}
                          </span>
                        </div>
                      )}
                      {hasInk && (
                        <span className="absolute bottom-1 left-1 w-1.5 h-1.5 rounded-full bg-blue-500" />
                      )}
                      {isMarked && (
                        <BookmarkIcon className="w-3 h-3 text-amber-500 fill-amber-500 absolute top-1 right-1" />
                      )}
                    </div>
                    <span className={`font-mono text-[10px] tabular-nums ${isActive ? 'text-blue-600 font-semibold' : 'text-slate-500'}`}>
                      {pNum.toLocaleString()}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>
        )}

        {/* Center Virtualized Document Viewport (Continuous Vertical OR Horizontal scrolling in all modes!) */}
        <div ref={viewportHostRef} className="flex-1 relative isolate z-10 min-w-0 h-full overflow-hidden">
          {/* Floating 6-Font-Style Bar when Text tool is active */}
          {pdfPreload.ready && activeTool === 'text' && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 px-2 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-md"
            >
              {FONT_OPTIONS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setToolSettings((prev) => ({ ...prev, textFont: f.id }))}
                  style={{ fontFamily: f.cssFamily }}
                  title={f.label}
                  className={`px-2 py-0.5 rounded-full text-xs leading-tight transition-colors whitespace-nowrap ${
                    toolSettings.textFont === f.id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {f.short}
                </button>
              ))}
            </div>
          )}

          {/* Compact 3-Color & 3-Size Floating Strip (always visible on tablet & desktop when writing) */}
          {pdfPreload.ready &&
            (activeTool === 'fountain' ||
              activeTool === 'ballpoint' ||
              activeTool === 'brush' ||
              activeTool === 'highlighter' ||
              activeTool === 'shape') &&
            (() => {
              const isHl = activeTool === 'highlighter';
              const colors = isHl
                ? toolSettings.quickHlColors || ['#FACC15', '#4ADE80', '#38BDF8']
                : toolSettings.quickInkColors || ['#0F172A', '#2563EB', '#DC2626'];
              const sizes = isHl
                ? toolSettings.quickHlSizes || [14, 22, 32]
                : toolSettings.quickInkSizes || [1.8, 3.2, 6];
              const activeColor = isHl ? toolSettings.highlighterColor : toolSettings.color;
              const activeSize = isHl ? toolSettings.highlighterWidth : toolSettings.width;

              return (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                  className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-md"
                >
                  <div className="flex items-center gap-1.5">
                    {colors.map((c, idx) => {
                      const selected = activeColor.toLowerCase() === c.toLowerCase();
                      return (
                        <button
                          key={`qcol-${idx}`}
                          type="button"
                          onClick={() =>
                            setToolSettings((prev) =>
                              isHl ? { ...prev, highlighterColor: c } : { ...prev, color: c }
                            )
                          }
                          title={`Color ${idx + 1} (tap active tool icon to customize 3-set)`}
                          aria-label={`Quick color ${idx + 1}`}
                          className={`w-5 h-5 rounded-full border border-slate-300 dark:border-slate-600 transition-transform ${
                            selected ? 'ring-2 ring-offset-1 ring-blue-600 scale-110' : 'hover:scale-105'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      );
                    })}
                  </div>
                  <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
                  <div className="flex items-center gap-1">
                    {sizes.map((s, idx) => {
                      const selected = Math.abs(activeSize - s) < 0.25;
                      const dotPx = isHl
                        ? Math.max(7, Math.min(13, s * 0.36))
                        : Math.max(4, Math.min(12, s * 1.65));
                      return (
                        <button
                          key={`qsz-${idx}`}
                          type="button"
                          onClick={() =>
                            setToolSettings((prev) =>
                              isHl ? { ...prev, highlighterWidth: s } : { ...prev, width: s }
                            )
                          }
                          title={`Size ${s} px (tap active tool icon to customize 3-set)`}
                          aria-label={`Quick size ${s} pixels`}
                          className={`h-6 min-w-[26px] px-1 rounded-full flex items-center justify-center transition-colors ${
                            selected
                              ? 'bg-blue-50 dark:bg-blue-950/70 ring-1 ring-blue-500/60'
                              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span
                            className="rounded-full bg-slate-800 dark:bg-slate-100"
                            style={{ width: `${dotPx}px`, height: `${dotPx}px` }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

          {/* Active Recall Occlusion Tape Quiz Bar (appears when current page has tapes) */}
          {!zenMode && activePageData.tapes.length > 0 && (() => {
            const total = activePageData.tapes.length;
            const revealedCount = activePageData.tapes.filter((t) => t.revealed).length;
            return (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/95 dark:bg-slate-900/95 border border-amber-300 dark:border-amber-700 shadow-lg text-[11px] font-semibold"
              >
                <span className="flex items-center gap-1 text-amber-700 dark:text-amber-300 pr-1">
                  <EyeOff className="w-3.5 h-3.5" />
                  Tape Quiz {revealedCount}/{total}
                </span>
                <button
                  type="button"
                  onClick={() => handleSetAllTapesRevealed(false)}
                  className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                >
                  Hide All
                </button>
                <button
                  type="button"
                  onClick={handleRevealNextTape}
                  className="px-2 py-0.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white"
                >
                  Next
                </button>
                <button
                  type="button"
                  onClick={() => handleSetAllTapesRevealed(true)}
                  className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                >
                  Show All
                </button>
                <button
                  type="button"
                  onClick={handleTapesToFlashcards}
                  className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                  title="Save these hidden tapes as flashcards"
                >
                  → Cards
                </button>
              </div>
            );
          })()}

          {!pdfPreload.ready && (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#EDF0F5] dark:bg-[#0B1120] p-6">
              <div className="w-full max-w-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-6 space-y-4">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    Preparing {doc.title}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Loading pages into memory so scrolling stays smooth with zero buffering.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                    <span>
                      Page {pdfPreload.loaded.toLocaleString()} / {Math.max(1, pdfPreload.total).toLocaleString()}
                    </span>
                    <span>
                      {Math.min(100, Math.round((pdfPreload.loaded / Math.max(1, pdfPreload.total)) * 100))}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full transition-all duration-150"
                      style={{
                        width: `${Math.min(100, Math.max(2, (pdfPreload.loaded / Math.max(1, pdfPreload.total)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={onBack}
                    className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      preloadCancelledRef.current = true;
                      setPdfPreload((prev) => ({ ...prev, ready: true }));
                    }}
                    className="px-3 py-1.5 rounded-md text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50"
                  >
                    Open now
                  </button>
                </div>
              </div>
            </div>
          )}

          <div
            ref={viewportRef}
            onScroll={handleScroll}
            onPointerDown={() => {
              if (openPopover) setOpenPopover(null);
              if (showExportMenu) setShowExportMenu(false);
            }}
            className="w-full h-full overflow-auto studio-scroll relative overscroll-contain"
            style={{
              overflowAnchor: 'none',
              visibility: pdfPreload.ready ? 'visible' : 'hidden',
            }}
          >
            <div
              ref={contentPreviewRef}
              style={{
                width: `${totalContentWidth}px`,
                height: `${totalContentHeight}px`,
                position: 'relative',
              }}
            >
              {visiblePageNumbers.map((pNum) => {
                const pageData = pagesMap.get(pNum) || getStableEmptyPage(pNum);
                const pageBm = bookmarks.find((b) => b.pageNumber === pNum);
                const pageFilter =
                  readingFilter === 'warm'
                    ? 'sepia(0.24) brightness(0.97)'
                    : readingFilter === 'contrast'
                    ? 'contrast(1.18) brightness(0.98)'
                    : readingFilter === 'invert'
                    ? 'invert(0.92) hue-rotate(180deg)'
                    : undefined;
                const posStyle: React.CSSProperties =
                  scrollDirection === 'horizontal'
                    ? {
                        position: 'absolute',
                        left: `${(pNum - 1) * stride + PAGE_GAP / 2}px`,
                        top: `${Math.max(PAGE_GAP / 2, (totalContentHeight - scaledH) / 2)}px`,
                        width: `${scaledW}px`,
                        height: `${scaledH}px`,
                        ...(pageFilter ? { filter: pageFilter } : {}),
                      }
                    : {
                        position: 'absolute',
                        top: `${(pNum - 1) * stride + PAGE_GAP / 2}px`,
                        left: `${Math.max(24, (totalContentWidth - scaledW) / 2)}px`,
                        width: `${scaledW}px`,
                        height: `${scaledH}px`,
                        ...(pageFilter ? { filter: pageFilter } : {}),
                      };

                return (
                  <div key={pNum} style={posStyle}>
                    <PageCanvas
                      doc={doc}
                      page={pageData}
                      zoom={zoom}
                      activeTool={activeTool}
                      toolSettings={toolSettings}
                      stylusConfig={stylusConfig}
                      ruler={ruler}
                      onRulerChange={setRuler}
                      onUpdatePage={updatePage}
                      onTriggerUndo={handleUndo}
                      onBarrelSwitchTool={handleBarrelSwitchTool}
                      isCurrentPage={pNum === currentPage}
                      liteMode={liteMode}
                      twoFingerRef={twoFingerRef}
                      cancelToken={cancelToken}
                      onFocusPage={handleFocusPage}
                    />
                    {pageBm && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingQuickBmId(pageBm.id);
                          setBmDraftLabel(pageBm.label);
                          setBmDraftNote(pageBm.note || '');
                          setBmDraftColor(pageBm.color);
                          setDrawerTab('bookmarks');
                          setShowDrawer(true);
                        }}
                        title={pageBm.note ? `${pageBm.label}: ${pageBm.note}` : pageBm.label}
                        className="absolute top-2.5 right-2.5 z-20 p-1 rounded-md bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 shadow-sm hover:scale-105 transition-transform"
                      >
                        <BookmarkIcon
                          className="w-3.5 h-3.5"
                          style={{ color: pageBm.color, fill: pageBm.color }}
                        />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Dedicated ultra-light Laser Pointer Overlay */}
          <LaserOverlay
            active={activeTool === 'laser'}
            suspended={openPopover !== null || showExportMenu || showGrid || showPalette}
            liteMode={liteMode}
            twoFingerRef={twoFingerRef}
            cancelToken={cancelToken}
            config={laserConfig}
            stylusConfig={stylusConfig}
          />
        </div>

        {/* Draggable Split-Screen Resize Handle + Companion Pane (ChatGPT / 2nd Page / Web) */}
        {splitOpen && (
          <>
            <div
              onPointerDown={handleStartSplitResize}
              style={{ touchAction: 'none' }}
              title="Drag to resize split screen"
              className={`shrink-0 z-30 flex items-center justify-center bg-slate-200 dark:bg-slate-800 hover:bg-blue-500 active:bg-blue-600 transition-colors ${
                splitStacked
                  ? 'h-2 w-full cursor-row-resize'
                  : 'w-2 h-full cursor-col-resize'
              }`}
            >
              <div
                className={`rounded-full bg-slate-400 dark:bg-slate-500 ${
                  splitStacked ? 'w-10 h-0.5' : 'w-0.5 h-10'
                }`}
              />
            </div>
            <SplitScreenPane
              doc={doc}
              allDocs={allDocs}
              currentPage={currentPage}
              tab={splitTab}
              onTabChange={setSplitTab}
              splitPct={splitPct}
              onSplitPctChange={setSplitPct}
              swapped={splitSwapped}
              onToggleSwap={() => setSplitSwapped((s) => !s)}
              stacked={splitStacked}
              onToggleStacked={() => setSplitStacked((s) => !s)}
              onClose={() => setSplitOpen(false)}
              onDropTextToPage={handleDropTextToPage}
              onDropStickyToPage={handleDropStickyToPage}
              activeTool={activeTool}
              toolSettings={toolSettings}
              onSecondPageUpdated={(updated) => {
                if (updated.docId === doc.id) {
                  setPagesMap((prev) => {
                    const next = new Map(prev);
                    next.set(updated.pageNumber, updated);
                    return next;
                  });
                }
              }}
            />
          </>
        )}

        {/* Right Study Panel Drawer */}
        <StudyDrawer
          open={showDrawer}
          tab={drawerTab}
          onTabChange={setDrawerTab}
          onClose={() => setShowDrawer(false)}
          doc={doc}
          currentPage={currentPage}
          bookmarks={bookmarks}
          flashcards={flashcards}
          recordings={recordings}
          onBookmarksChange={setBookmarks}
          onFlashcardsChange={setFlashcards}
          onRecordingsChange={setRecordings}
          onJumpToPage={jumpToPage}
          onUpdateScratchpad={(text) => {
            const next = { ...doc, scratchpadText: text, updatedAt: Date.now() };
            saveDocument(next);
            onUpdateDoc(next);
          }}
        />
      </div>

      {/* Bottom Scrubber & Zoom Bar (Instant 1–1,000 jump while scrolling freely horizontally or vertically) */}
      {!zenMode && (
      <footer className="h-11 shrink-0 bg-white/92 dark:bg-[#161024]/94 backdrop-blur-md border-t border-purple-200/70 dark:border-purple-900/50 px-3 flex items-center justify-between gap-4 z-30 text-xs">
        {/* Numeric Page Indicator & Jump */}
        <div className="flex items-center gap-2 shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const n = parseInt(pageInput, 10);
              if (!isNaN(n)) jumpToPage(n);
            }}
            className="flex items-center gap-1"
          >
            <input
              type="text"
              inputMode="numeric"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={() => {
                const n = parseInt(pageInput, 10);
                if (!isNaN(n)) jumpToPage(n);
                else setPageInput(String(currentPage));
              }}
              aria-label="Jump to page number"
              className="w-12 px-1.5 py-0.5 text-center font-mono rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 tabular-nums outline-none"
            />
            <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              / {doc.pageCount.toLocaleString()}
            </span>
          </form>
        </div>

        {/* Center Instant Page Scrubber + Progress % */}
        <div className="flex-1 max-w-xl flex items-center gap-3">
          <input
            type="range"
            min={1}
            max={Math.max(1, doc.pageCount)}
            value={currentPage}
            onChange={(e) => jumpToPage(Number(e.target.value))}
            className="w-full studio-slider"
            aria-label="Page scrubber"
          />
          <span
            className="hidden md:inline font-mono text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums"
            title="Document progress"
          >
            {Math.round((currentPage / Math.max(1, doc.pageCount)) * 100)}% · ~{Math.max(1, Math.round((doc.pageCount - currentPage) * 1.5))}m left
          </span>
          {doc.kind === 'notebook' && (
            <select
              value={activePageData.templateOverride || doc.template}
              onChange={(e) =>
                updatePage(
                  { ...activePageData, templateOverride: e.target.value as PaperTemplate },
                  true
                )
              }
              title="Quickly switch template for this page"
              className="hidden lg:inline-block px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-medium text-slate-700 dark:text-slate-200"
            >
              <option value="ruled">Ruled</option>
              <option value="cornell">Cornell</option>
              <option value="grid">Grid</option>
              <option value="dot">Dot</option>
              <option value="blank">Blank</option>
              <option value="music">Music</option>
            </select>
          )}
          <select
            value={readingFilter}
            onChange={(e) => {
              const v = e.target.value as 'none' | 'warm' | 'contrast' | 'invert';
              setReadingFilter(v);
              try {
                localStorage.setItem('bookit_reading_filter_v1', v);
              } catch {
                // ignore
              }
            }}
            title="Eye-comfort reading filter"
            aria-label="Reading filter"
            className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="none">Normal View</option>
            <option value="warm">Warm Paper</option>
            <option value="contrast">High Contrast</option>
            <option value="invert">Night Invert PDF</option>
          </select>
        </div>

        {/* Right: Zoom controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.45, Math.round((z - 0.12) * 100) / 100))}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            title="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(0.95)}
            className="font-mono w-12 text-center text-slate-700 dark:text-slate-200 hover:text-blue-600 tabular-nums"
            title="Reset zoom"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Math.round((z + 0.12) * 100) / 100))}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            title="Zoom in"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </footer>
      )}

      {/* Optional Zoom Writing Box */}
      {showZoomBox && (
        <ZoomBox
          doc={doc}
          page={activePageData}
          activeTool={activeTool}
          toolSettings={toolSettings}
          stylusConfig={stylusConfig}
          onUpdatePage={updatePage}
          onClose={() => setShowZoomBox(false)}
        />
      )}

      {/* Virtualized Page Grid Modal */}
      <PageGridModal
        open={showGrid}
        doc={doc}
        currentPage={currentPage}
        annotatedPages={annotatedPages}
        bookmarks={bookmarks}
        onClose={() => setShowGrid(false)}
        onJumpToPage={jumpToPage}
        onAddPages={handleAddPages}
      />

      {/* Command Palette (Ctrl+K) */}
      <CommandPalette
        open={showPalette}
        onClose={() => setShowPalette(false)}
        doc={doc}
        bookmarks={bookmarks}
        flashcards={flashcards}
        allDocs={allDocs}
        onJumpToPage={jumpToPage}
        onSelectTool={setActiveTool}
        onToggleStylusOnly={() => {
          setStylusConfig((prev) => {
            const next = !prev.stylusOnly;
            showNotice(next ? 'Stylus-Only mode enabled' : 'Touch drawing allowed');
            return { ...prev, stylusOnly: next };
          });
        }}
        onOpenDoc={onOpenDoc}
        onOpenPinboard={() => setShowPinboard(true)}
        onOpenExams={() => setShowExams(true)}
        onToggleFormulaPad={() => setShowFormulaPad((f) => !f)}
        onMaskAllTapes={activePageData.tapes.length > 0 ? () => handleSetAllTapesRevealed(false) : undefined}
      />

      {/* Floating Pomodoro Focus Timer */}
      <FocusTimerWidget
        open={showTimer}
        onClose={() => setShowTimer(false)}
        ambientKind={ambientKind}
        ambientVolume={ambientVolume}
        onAmbientChange={setAmbientKind}
        onVolumeChange={setAmbientVolume}
        onOpenMusicLibrary={() => setShowMusic(true)}
        onTickState={setZenTimerSync}
        todayMinutes={studyStats.todayMinutes}
        dailyGoalMinutes={studyStats.dailyGoalMinutes}
        streakDays={studyStats.streakDays}
        onComplete={(mins, tone) => {
          if (tone === 'focus') {
            const next = recordFocusMinutes(mins);
            onStudyStatsChange(next);
          }
          showNotice(tone === 'focus' ? `${mins}m focus session complete! Great work.` : `Break finished — ready to focus!`);
        }}
      />

      {/* Floating Scientific Calculator */}
      <QuickCalcWidget
        open={showCalc}
        onClose={() => setShowCalc(false)}
        onInsertResult={handleInsertCalcResult}
      />

      {/* Reading Focus Band (Line Spotlight) */}
      <ReadingFocusBand open={showFocusBand} onClose={() => setShowFocusBand(false)} />

      {/* Smart Auto-Outline / Table of Contents */}
      <SmartOutlineModal
        open={showOutline}
        onClose={() => setShowOutline(false)}
        doc={doc}
        bookmarks={bookmarks}
        onJumpToPage={jumpToPage}
      />

      {/* Daily Study Analytics, Comparison Chart & 24h Goal Setter */}
      <StudyStatsModal
        open={showStatsModal}
        onClose={() => setShowStatsModal(false)}
        stats={studyStats}
        sessionSeconds={sessionSeconds}
        extraMinuteSeconds={extraMinuteSeconds}
        onChangeGoal={(mins) => {
          const next = { ...studyStats, dailyGoalMinutes: Math.max(5, Math.min(1440, mins)) };
          onStudyStatsChange(next);
        }}
        doc={doc}
        bookmarksCount={bookmarks.length}
        flashcardsCount={flashcards.length}
      />

      {/* Keyboard Shortcuts Guide */}
      <ShortcutsModal open={showShortcuts} onClose={() => setShowShortcuts(false)} />

      {/* Spatial Concept Pinboard & Mind Map */}
      <PinboardModal
        open={showPinboard}
        onClose={() => setShowPinboard(false)}
        doc={doc}
        bookmarks={bookmarks}
        currentPage={currentPage}
        onJumpToPage={jumpToPage}
      />

      {/* Exam Countdown & Study Planner */}
      <ExamCountdownModal
        open={showExams}
        onClose={() => setShowExams(false)}
        allDocs={allDocs}
        onOpenDoc={onOpenDoc}
      />

      {/* Floating Equation & Symbol Pad */}
      <FormulaPadWidget
        open={showFormulaPad}
        onClose={() => setShowFormulaPad(false)}
        onInsertText={handleInsertCalcResult}
      />

      {/* Study Music & Custom Song Upload Library */}
      <MusicLibraryModal
        open={showMusic}
        onClose={() => setShowMusic(false)}
        ambientKind={ambientKind}
        ambientVolume={ambientVolume}
        onAmbientChange={setAmbientKind}
        onVolumeChange={setAmbientVolume}
      />

      {/* Full-Screen Live Presentation / Lecture Mode */}
      <PresentationModal
        open={showPresentation}
        doc={doc}
        initialPage={currentPage}
        bookmarks={bookmarks}
        laserConfig={laserConfig}
        stylusConfig={stylusConfig}
        onClose={() => setShowPresentation(false)}
        onPageChange={(p) => jumpToPage(p)}
      />

      {/* Global Quick Notes & Study Checklist Drawer */}
      <QuickInboxModal open={showInbox} onClose={() => setShowInbox(false)} />

      {/* CA India Dictionary (ICAI / Ind AS / Income Tax / GST / Audit / Law) */}
      <CADictionaryWidget
        open={showCADict}
        initialQuery={caDictQuery}
        onClose={() => setShowCADict(false)}
        onCreateFlashcard={async (front, back) => {
          const card: Flashcard = {
            id: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            docId: doc.id,
            pageNumber: currentPage,
            front,
            back,
            intervalDays: 1,
            ease: 2.5,
            dueAt: Date.now(),
            reviews: 0,
            createdAt: Date.now(),
          };
          await saveFlashcard(card);
          setFlashcards((prev) => [card, ...prev]);
          showNotice('Saved CA term to flashcards!');
        }}
      />

      {/* Select-Text-Anywhere CA India Meaning Lookup Bar */}
      <CASelectionLookupBar
        onLookup={(term) => {
          setCaDictQuery(term);
          setShowCADict(true);
        }}
      />

      {/* Syllabus & Revision Progress Tracker */}
      <SyllabusTrackerModal
        open={showSyllabus}
        onClose={() => setShowSyllabus(false)}
        allDocs={allDocs}
        onOpenDoc={(id) => onOpenDoc(id)}
      />

      {/* Daily Study Schedule / Time-Block Planner */}
      <StudyPlannerModal
        open={showPlanner}
        onClose={() => setShowPlanner(false)}
        allDocs={allDocs}
        onOpenDoc={(id) => onOpenDoc(id)}
      />

      {/* Mistake Notebook (Error Log) */}
      <ErrorLogModal
        open={showErrorLog}
        onClose={() => setShowErrorLog(false)}
        onCreateFlashcard={async (front, back) => {
          const card: Flashcard = {
            id: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            docId: doc.id,
            pageNumber: currentPage,
            front,
            back,
            intervalDays: 1,
            ease: 2.5,
            dueAt: Date.now(),
            reviews: 0,
            createdAt: Date.now(),
          };
          await saveFlashcard(card);
          setFlashcards((prev) => [card, ...prev]);
          showNotice('Converted mistake to flashcard!');
        }}
      />

      {/* Smart Notes Lab — 15 Unique Features + Bonus Idea Evolution Tracker */}
      <SmartFeaturesHub
        open={showSmartHub}
        initialTab={smartHubTab}
        docs={allDocs}
        bookmarks={bookmarks}
        flashcards={flashcards}
        activeDocId={doc.id}
        onClose={() => setShowSmartHub(false)}
        onOpenDoc={(id, page) => {
          setShowSmartHub(false);
          if (id === doc.id && page) jumpToPage(page);
          else onOpenDoc(id);
        }}
        onFlashcardCreated={(fc) => {
          setFlashcards((prev) => [fc, ...prev]);
          showNotice('Added quiz question to Flashcards!');
        }}
        onSavedToNotes={async (savedDocId, savedPage, isNew) => {
          showNotice(isNew ? 'Created new AI summary notebook!' : `Saved AI summary as Page ${savedPage}!`);
          if (savedDocId === doc.id && savedPage) {
            onUpdateDoc({ ...doc, pageCount: Math.max(doc.pageCount, savedPage), updatedAt: Date.now() });
            const newPg = await getPage(savedDocId, savedPage);
            if (newPg) setPagesMap((prev) => new Map(prev).set(savedPage, newPg));
          }
        }}
      />

      {/* In-App Delete Document Confirmation */}
      {confirmDeleteDoc && (
        <div
          className="fixed inset-0 z-[100] bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setConfirmDeleteDoc(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-3 text-xs"
          >
            <div className="font-bold text-sm text-slate-900 dark:text-slate-100">Delete &ldquo;{doc.title}&rdquo;?</div>
            <p className="text-slate-600 dark:text-slate-400">
              This will remove this document and its pages from this device{user ? ' and your synced cloud library' : ''}.
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDeleteDoc(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setConfirmDeleteDoc(false);
                  await onDeleteDoc(doc.id);
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Warm Eye-Comfort Reading Tint in Zen Mode */}
      {zenMode && warmDim && (
        <div className="pointer-events-none fixed inset-0 z-40 bg-amber-400/12" />
      )}

      {/* Customizable 10-Feature Floating Zen Mode Bar */}
      {zenMode && (
        <ZenDock
          enabledFeatures={zenFeatures}
          onToggleFeature={toggleZenFeature}
          onSelectAllFeatures={selectAllZenFeatures}
          onResetFeatures={resetZenFeatures}
          laserColor={laserConfig.color}
          laserConfig={laserConfig}
          onLaserConfigChange={setLaserConfig}
          timerSeconds={zenTimerSync.secondsLeft}
          timerRunning={zenTimerSync.running}
          onToggleTimer={zenTimerSync.toggle}
          ambientKind={ambientKind}
          ambientVolume={ambientVolume}
          onAmbientChange={setAmbientKind}
          onVolumeChange={setAmbientVolume}
          onOpenMusicLibrary={() => setShowMusic(true)}
          activeTool={activeTool}
          onSelectTool={setActiveTool}
          currentPage={currentPage}
          pageCount={doc.pageCount}
          onJumpPage={jumpToPage}
          zoom={zoom}
          onZoomChange={setZoom}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onAddSticky={() => handleAddStickyNote('yellow')}
          onToggleCalc={() => setShowCalc((c) => !c)}
          darkMode={darkMode}
          onToggleDark={onToggleDark}
          warmDim={warmDim}
          onToggleWarmDim={() => setWarmDim((d) => !d)}
          onExitZen={() => setZenMode(false)}
        />
      )}

      {/* Subtle Floating Toast */}
      {(toast || exportProgress) && (
        <div className="fixed bottom-14 right-5 z-50 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#24163C] to-[#3B2163] dark:from-purple-100 dark:to-white text-white dark:text-purple-950 text-xs font-semibold shadow-xl shadow-purple-900/20 border border-purple-500/20 animate-fade-up">
          {exportProgress || toast}
        </div>
      )}

      {/* Subtle Stylus-only hint icon (non-intrusive) */}
      {activeTool === 'laser' && (
        <div className="pointer-events-none fixed bottom-14 left-5 z-30 flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 shadow-sm">
          <MousePointerClick className="w-3.5 h-3.5 text-rose-500" />
          <span>Laser active ({laserConfig.mode}) · Press Esc or V to exit</span>
        </div>
      )}
    </div>
  );
};
