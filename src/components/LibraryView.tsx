import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bookmark as BookmarkIcon,
  CalendarClock,
  CalendarDays,
  CheckSquare,
  Cloud,
  Copy,
  Download,
  FileText,
  FileUp,
  Flame,
  Folder,
  GraduationCap,
  HardDrive,
  Home,
  Layers,
  Moon,
  Music2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
  Star,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from './FirebaseProvider';
import { ExamCountdownModal } from './ExamCountdownModal';
import { MusicLibraryModal } from './MusicLibraryModal';
import { QuickInboxModal } from './QuickInboxModal';
import { CADictionaryWidget, CASelectionLookupBar } from './CADictionaryWidget';
import { SyllabusTrackerModal } from './SyllabusTrackerModal';
import { StudyPlannerModal } from './StudyPlannerModal';
import { ErrorLogModal } from './ErrorLogModal';
import { HomeStickyBoard } from './HomeStickyBoard';
import { SmartFeaturesHub, type SmartFeatureTab } from './SmartFeaturesHub';
import { PWAInstallButton } from './PWAInstallButton';
import { PWAInstallButton } from './PWAInstallButton';
import {
  StudyGoalBar,
  loadGoalBarConfig,
  saveGoalBarConfig,
  type GoalBarConfig,
} from './StudyGoalBar';
import { StudyStatsModal } from './StudyStatsModal';
import {
  BUILTIN_AMBIENT_IDS,
  isCustomAmbient,
  setAmbientVolume as setEngineAmbientVolume,
  startAmbientSound,
  stopAmbientSound,
  type AmbientKind,
} from '../utils/ambientSound';
import { formatStudyDuration, type StudyStats } from '../db/cloudSync';
import { exportFlashcardsCsv } from '../utils/studyExport';
import type {
  Bookmark,
  Flashcard,
  FolioDocument,
  PaperColor,
  PaperTemplate,
} from '../types/folio';
import {
  deleteDocument,
  duplicateDocument,
  exportFullLibraryBackup,
  getStorageEstimate,
  importDocumentBundle,
  listBookmarks,
  listFlashcards,
  saveBlob,
  saveDocument,
  saveFlashcard,
  searchLibraryContent,
  type LibrarySearchHit,
} from '../db/storage';
import { evictPdfProxy, inspectPdfFile } from '../utils/pdfEngine';
import { PAPER_COLORS, TEMPLATE_LABELS } from '../utils/templates';

type LibrarySection = 'all' | 'storage' | 'bookmarks' | 'flashcards' | 'templates';
type SortMode = 'recent' | 'title' | 'pages' | 'favorites';

const COVER_SWATCHES = [
  { bg: '#1E3A5F', accent: '#60A5FA', label: 'Navy' },
  { bg: '#14532D', accent: '#86EFAC', label: 'Forest' },
  { bg: '#312E81', accent: '#C4B5FD', label: 'Indigo' },
  { bg: '#7C2D12', accent: '#FDBA74', label: 'Sienna' },
  { bg: '#334155', accent: '#CBD5E1', label: 'Slate' },
  { bg: '#831843', accent: '#F9A8D4', label: 'Burgundy' },
];

interface LibraryViewProps {
  docs: FolioDocument[];
  darkMode: boolean;
  onToggleDark: () => void;
  onOpenDoc: (docId: string, page?: number) => void;
  onRefreshDocs: () => Promise<void>;
  onOpenAuth: () => void;
  syncing: boolean;
  onSyncNow: () => Promise<void>;
  studyStats: StudyStats;
  onStudyStatsChange: (next: StudyStats) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  docs,
  darkMode,
  onToggleDark,
  onOpenDoc,
  onRefreshDocs,
  onOpenAuth,
  syncing,
  onSyncNow,
  studyStats,
  onStudyStatsChange,
}) => {
  const { user } = useAuth();
  const [section, setSection] = useState<LibrarySection>('all');
  const [selectedFolder, setSelectedFolder] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [importing, setImporting] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [storageInfo, setStorageInfo] = useState<{ usedMB: number; quotaMB: number }>({
    usedMB: 0,
    quotaMB: 0,
  });

  const [allBookmarks, setAllBookmarks] = useState<Bookmark[]>([]);
  const [allCards, setAllCards] = useState<Flashcard[]>([]);
  const [reviewCardIdx, setReviewCardIdx] = useState<number>(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [pendingDeleteDoc, setPendingDeleteDoc] = useState<FolioDocument | null>(null);
  const [showExams, setShowExams] = useState(false);
  const [showMusic, setShowMusic] = useState(false);
  const [showInbox, setShowInbox] = useState(false);
  const [showCADict, setShowCADict] = useState(false);
  const [caDictQuery, setCaDictQuery] = useState('');
  const [showSyllabus, setShowSyllabus] = useState(false);
  const [showPlanner, setShowPlanner] = useState(false);
  const [showErrorLog, setShowErrorLog] = useState(false);
  const [showSmartHub, setShowSmartHub] = useState(false);
  const [smartHubTab, setSmartHubTab] = useState<SmartFeatureTab>('mindmap');
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [goalBarCfg, setGoalBarCfg] = useState<GoalBarConfig>(() => loadGoalBarConfig());
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [selectedTag, setSelectedTag] = useState<string>('All');
  const [contentHits, setContentHits] = useState<LibrarySearchHit[]>([]);
  const [editingDoc, setEditingDoc] = useState<FolioDocument | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editFolder, setEditFolder] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editCoverIdx, setEditCoverIdx] = useState(0);
  const [deckFilter, setDeckFilter] = useState<'all' | 'due'>('all');
  const [deckDocId, setDeckDocId] = useState<string>('all');
  const [deckShuffleSeed, setDeckShuffleSeed] = useState(0);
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
      return 0.35;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('folio_ambient_kind_v1', ambientKind);
      localStorage.setItem('folio_ambient_vol_v1', String(ambientVolume));
    } catch {
      // ignore
    }
    if (ambientKind === 'off') stopAmbientSound();
    else startAmbientSound(ambientKind, ambientVolume);
  }, [ambientKind, ambientVolume]);

  useEffect(() => {
    setEngineAmbientVolume(ambientVolume);
  }, [ambientVolume]);

  // New Notebook Modal form state
  const [newTitle, setNewTitle] = useState('');
  const [newFolder, setNewFolder] = useState('General');
  const [newPageCount, setNewPageCount] = useState(200);
  const [newTemplate, setNewTemplate] = useState<PaperTemplate>('ruled');
  const [newPaperColor, setNewPaperColor] = useState<PaperColor>('white');
  const [newCoverIdx, setNewCoverIdx] = useState(0);

  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    getStorageEstimate().then(setStorageInfo);
    listBookmarks().then(setAllBookmarks);
    listFlashcards().then(setAllCards);
  }, [docs]);

  // Cross-library content search (bookmarks, flashcards, stickies, typed text, scratchpad)
  useEffect(() => {
    const q = search.trim();
    if (q.length < 2) {
      setContentHits([]);
      return;
    }
    let active = true;
    const t = window.setTimeout(() => {
      searchLibraryContent(q, docs)
        .then((hits) => {
          if (active) setContentHits(hits);
        })
        .catch(() => {});
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [search, docs]);

  const folders = useMemo(() => {
    const set = new Set<string>(docs.map((d) => d.folder).filter(Boolean));
    return ['All', 'Favorites', 'PDFs', ...Array.from(set).sort()];
  }, [docs]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const d of docs) {
      for (const t of d.tags || []) {
        if (t.trim()) set.add(t.trim());
      }
    }
    return ['All', ...Array.from(set).sort()];
  }, [docs]);

  const recentDocs = useMemo(
    () => [...docs].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3),
    [docs]
  );

  const dueCardsCount = useMemo(
    () => allCards.filter((c) => c.dueAt <= Date.now()).length,
    [allCards]
  );

  const deckCards = useMemo(() => {
    const now = Date.now();
    const list = allCards.filter((c) => {
      if (deckFilter === 'due' && c.dueAt > now) return false;
      if (deckDocId !== 'all' && c.docId !== deckDocId) return false;
      return true;
    });
    if (deckShuffleSeed > 0) {
      const copy = [...list];
      let s = deckShuffleSeed;
      for (let i = copy.length - 1; i > 0; i--) {
        s = (s * 1664525 + 1013904223) % 4294967296;
        const j = s % (i + 1);
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    }
    return list;
  }, [allCards, deckFilter, deckDocId, deckShuffleSeed]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = docs.filter((d) => {
      if (selectedFolder === 'Favorites' && !d.favorite) return false;
      if (selectedFolder === 'PDFs' && d.kind !== 'pdf') return false;
      if (selectedFolder !== 'All' && selectedFolder !== 'Favorites' && selectedFolder !== 'PDFs') {
        if (d.folder !== selectedFolder) return false;
      }
      if (selectedTag !== 'All' && !(d.tags || []).includes(selectedTag)) return false;
      if (q) {
        return (
          d.title.toLowerCase().includes(q) ||
          d.folder.toLowerCase().includes(q) ||
          d.tags.some((t) => t.toLowerCase().includes(q))
        );
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortMode === 'title') return a.title.localeCompare(b.title);
      if (sortMode === 'pages') return b.pageCount - a.pageCount;
      if (sortMode === 'favorites') {
        if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      }
      return b.updatedAt - a.updatedAt;
    });
  }, [docs, selectedFolder, selectedTag, search, sortMode]);

  const handleCreateNotebook = async (e?: React.FormEvent, presetTemplate?: PaperTemplate) => {
    e?.preventDefault();
    const cover = COVER_SWATCHES[newCoverIdx] || COVER_SWATCHES[0];
    const count = Math.max(1, Math.min(1000, Number(newPageCount) || 100));
    const doc: FolioDocument = {
      id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: newTitle.trim() || `${TEMPLATE_LABELS[presetTemplate || newTemplate]} Notebook`,
      folder: newFolder.trim() || 'General',
      kind: 'notebook',
      pageCount: count,
      pageWidth: 816,
      pageHeight: 1056,
      template: presetTemplate || newTemplate,
      paperColor: newPaperColor,
      coverColor: cover.bg,
      coverAccent: cover.accent,
      lastPage: 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      tags: count >= 500 ? [`${count} Pages`] : [],
      favorite: false,
    };
    await saveDocument(doc);
    await onRefreshDocs();
    setShowNewModal(false);
    setNewTitle('');
    onOpenDoc(doc.id, 1);
  };

  const [storagePersisted, setStoragePersisted] = useState<boolean>(false);

  useEffect(() => {
    if (navigator.storage?.persisted) {
      navigator.storage.persisted().then(setStoragePersisted).catch(() => {});
    }
  }, []);

  const requestPersist = async () => {
    if (navigator.storage?.persist) {
      const ok = await navigator.storage.persist();
      setStoragePersisted(ok);
    }
  };

  const handleImportPdfFiles = async (files: FileList | null, openAfter = true) => {
    if (!files || files.length === 0) return;
    const valid = Array.from(files).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (valid.length === 0) {
      setImporting('Please select valid PDF files.');
      window.setTimeout(() => setImporting(null), 2200);
      return;
    }

    let lastCreated: FolioDocument | null = null;
    for (let i = 0; i < valid.length; i++) {
      const file = valid[i];
      setImporting(`Storing PDF ${i + 1} of ${valid.length}: ${file.name}...`);
      try {
        const meta = await inspectPdfFile(file);
        const blobId = `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        await saveBlob(blobId, file);
        const cover = COVER_SWATCHES[Math.floor(Math.random() * COVER_SWATCHES.length)];
        const doc: FolioDocument = {
          id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          title: file.name.replace(/\.pdf$/i, ''),
          folder: 'Textbooks',
          kind: 'pdf',
          pageCount: meta.pageCount,
          pageWidth: meta.width,
          pageHeight: meta.height,
          template: 'blank',
          paperColor: 'white',
          coverColor: cover.bg,
          coverAccent: cover.accent,
          lastPage: 1,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          tags: ['PDF'],
          favorite: false,
          pdfBlobId: blobId,
          pdfFileName: file.name,
          pdfFileSize: file.size,
        };
        await saveDocument(doc);
        lastCreated = doc;
      } catch {
        setImporting(`Could not read ${file.name}.`);
        window.setTimeout(() => setImporting(null), 2600);
        return;
      }
    }

    await onRefreshDocs();
    getStorageEstimate().then(setStorageInfo);
    setImporting(`Saved ${valid.length} PDF${valid.length > 1 ? 's' : ''} to local storage.`);
    window.setTimeout(() => setImporting(null), 2200);

    if (openAfter && valid.length === 1 && lastCreated) {
      onOpenDoc(lastCreated.id, 1);
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = await importDocumentBundle(text);
      await onRefreshDocs();
      onOpenDoc(imported.id, 1);
    } catch {
      setImporting('Invalid backup file.');
      window.setTimeout(() => setImporting(null), 2200);
    }
    e.target.value = '';
  };

  const toggleFav = async (e: React.MouseEvent, doc: FolioDocument) => {
    e.stopPropagation();
    await saveDocument({ ...doc, favorite: !doc.favorite });
    await onRefreshDocs();
  };

  const handleDuplicateDoc = async (e: React.MouseEvent, doc: FolioDocument) => {
    e.stopPropagation();
    const copy = await duplicateDocument(doc.id);
    await onRefreshDocs();
    setImporting(`Duplicated "${copy.title}".`);
    window.setTimeout(() => setImporting(null), 2000);
  };

  const openEditDocModal = (e: React.MouseEvent, doc: FolioDocument) => {
    e.stopPropagation();
    setEditingDoc(doc);
    setEditTitle(doc.title);
    setEditFolder(doc.folder);
    setEditTags((doc.tags || []).join(', '));
    const idx = COVER_SWATCHES.findIndex((c) => c.bg.toLowerCase() === doc.coverColor.toLowerCase());
    setEditCoverIdx(idx >= 0 ? idx : 0);
  };

  const saveEditedDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc) return;
    const cover = COVER_SWATCHES[editCoverIdx] || COVER_SWATCHES[0];
    const tags = editTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 12);
    await saveDocument({
      ...editingDoc,
      title: editTitle.trim() || editingDoc.title,
      folder: editFolder.trim() || 'General',
      tags,
      coverColor: cover.bg,
      coverAccent: cover.accent,
      updatedAt: Date.now(),
    });
    setEditingDoc(null);
    await onRefreshDocs();
  };

  const handleExportFullBackup = async () => {
    try {
      const { docCount, json } = await exportFullLibraryBackup();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bookit_full_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setImporting(`Exported full backup (${docCount} documents).`);
      window.setTimeout(() => setImporting(null), 2400);
    } catch {
      setImporting('Could not create full backup.');
      window.setTimeout(() => setImporting(null), 2200);
    }
  };

  const removeDoc = (e: React.MouseEvent, doc: FolioDocument) => {
    e.stopPropagation();
    setPendingDeleteDoc(doc);
  };

  const confirmDeleteDoc = async () => {
    if (!pendingDeleteDoc) return;
    const target = pendingDeleteDoc;
    setPendingDeleteDoc(null);
    if (target.pdfBlobId) {
      evictPdfProxy(target.pdfBlobId);
    }
    await deleteDocument(target.id);
    await onRefreshDocs();
    getStorageEstimate().then(setStorageInfo);
    setImporting(`Deleted "${target.title}".`);
    window.setTimeout(() => setImporting(null), 2000);
  };

  const relTime = (ts: number) => {
    const mins = Math.max(0, Math.round((Date.now() - ts) / 60000));
    if (mins < 2) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.round(hrs / 24);
    return `${days}d ago`;
  };

  const rateGlobalCard = async (card: Flashcard, quality: 'again' | 'hard' | 'good' | 'easy') => {
    const mult = quality === 'again' ? 0.2 : quality === 'hard' ? 1.2 : quality === 'good' ? 2.0 : 3.2;
    const nextInterval = quality === 'again' ? 0.01 : Math.max(1, Math.round(card.intervalDays * mult));
    const updated: Flashcard = {
      ...card,
      intervalDays: nextInterval,
      dueAt: Date.now() + nextInterval * 86400000,
      reviews: card.reviews + 1,
    };
    await saveFlashcard(updated);
    setAllCards((prev) => prev.map((c) => (c.id === card.id ? updated : c)));
    setCardFlipped(false);
    setReviewCardIdx((i) => (i + 1) % Math.max(1, deckCards.length));
  };

  const docMap = useMemo(() => new Map(docs.map((d) => [d.id, d])), [docs]);

  return (
    <div
      className="h-screen w-screen flex flex-col bg-gradient-to-br from-[#F8F6FD] via-[#FCFBFF] to-[#EFE9FC] dark:from-[#0F0B19] dark:via-[#140F23] dark:to-[#1C1432] text-[#211A35] dark:text-[#F4F1FC] overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        handleImportPdfFiles(e.dataTransfer.files);
      }}
    >
      {/* Clean 3-Zone Top Bar — Frosted Lavender Glass */}
      <header className="h-16 shrink-0 bg-white/85 dark:bg-[#171127]/88 backdrop-blur-md border-b border-purple-200/70 dark:border-purple-900/50 px-4 sm:px-6 md:px-8 flex items-center justify-between gap-4 md:gap-8 shadow-[0_2px_18px_rgba(124,58,237,0.05)] z-20">
        {/* Zone 1: Brand Emblem + Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setSection('all');
          }}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 group"
        >
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 to-purple-700 text-white shadow-md shadow-purple-500/25 flex items-center justify-center font-serif text-base font-bold group-hover:scale-105 transition-transform">
            B
          </span>
          <span className="text-xl font-bold tracking-tight bg-gradient-to-r from-[#2D1A4D] to-[#6D28D9] dark:from-white dark:to-purple-300 bg-clip-text text-transparent font-serif">
            Bookit
          </span>
        </a>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-1 p-1 rounded-2xl bg-purple-50/80 dark:bg-purple-950/40 border border-purple-100/80 dark:border-purple-900/40 text-xs font-semibold">
          {(
            [
              { id: 'all', label: 'All Notes' },
              { id: 'storage', label: 'PDF Storage' },
              { id: 'bookmarks', label: 'Bookmarks' },
              { id: 'flashcards', label: 'Flashcards' },
              { id: 'templates', label: 'Templates' },
            ] as Array<{ id: LibrarySection; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`px-3.5 py-1.5 rounded-xl transition-all whitespace-nowrap shrink-0 ${
                section === item.id
                  ? 'bg-white dark:bg-[#2B2046] text-purple-800 dark:text-purple-100 shadow-sm shadow-purple-500/10'
                  : 'text-purple-900/60 dark:text-purple-200/65 hover:text-purple-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton variant="header" />
          <button
            type="button"
            onClick={() => {
              setSmartHubTab('mindmap');
              setShowSmartHub(true);
            }}
            className="hidden sm:flex px-3 py-2 text-xs font-semibold text-purple-700 dark:text-purple-200 bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-900/60 border border-purple-200/80 dark:border-purple-800/60 rounded-xl transition-all items-center gap-1.5 whitespace-nowrap shrink-0"
            title="Smart Notes Lab — 15 Unique Features & Idea Evolution Tracker"
          >
            <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
            <span className="hidden lg:inline">Smart Lab</span>
          </button>
          <button
            type="button"
            onClick={() => setShowMusic(true)}
            className={`px-3 py-2 text-xs font-semibold rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 border ${
              ambientKind !== 'off'
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : 'text-purple-900/80 dark:text-purple-100 bg-white/80 dark:bg-purple-950/40 border-purple-200/70 dark:border-purple-900/50 hover:bg-purple-50 dark:hover:bg-purple-900/50'
            }`}
            title="Upload songs & play smooth study music"
          >
            <Music2 className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
            <span className="hidden sm:inline">Music</span>
          </button>
          <button
            type="button"
            onClick={() => setShowExams(true)}
            className="px-3 py-2 text-xs font-semibold text-purple-900/80 dark:text-purple-100 bg-white/80 dark:bg-purple-950/40 border border-purple-200/70 dark:border-purple-900/50 hover:bg-purple-50 dark:hover:bg-purple-900/50 rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0"
            title="Exam Countdown & Study Planner"
          >
            <CalendarClock className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
            <span className="hidden sm:inline">Exams</span>
          </button>
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 rounded-xl shadow-md shadow-purple-500/25 hover:shadow-lg hover:shadow-purple-500/30 transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Notebook</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Sidebar — Desktop */}
        <aside className="hidden md:flex w-64 shrink-0 flex-col bg-white/75 dark:bg-[#161024]/75 backdrop-blur-md border-r border-purple-200/60 dark:border-purple-900/45 p-4 justify-between">
          <div className="space-y-5 overflow-y-auto studio-scroll pr-0.5">
            <div className="space-y-1">
              <div className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-purple-500/80 dark:text-purple-300/70">
                Collections
              </div>
              {folders.map((folder) => {
                const count =
                  folder === 'All'
                    ? docs.length
                    : folder === 'Favorites'
                    ? docs.filter((d) => d.favorite).length
                    : folder === 'PDFs'
                    ? docs.filter((d) => d.kind === 'pdf').length
                    : docs.filter((d) => d.folder === folder).length;
                const active = section === 'all' && selectedFolder === folder;
                return (
                  <button
                    key={folder}
                    type="button"
                    onClick={() => {
                      setSection('all');
                      setSelectedFolder(folder);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm transition-all ${
                      active
                        ? 'bg-gradient-to-r from-violet-100 to-purple-50 dark:from-purple-900/60 dark:to-violet-950/40 text-purple-900 dark:text-purple-100 font-semibold shadow-sm shadow-purple-500/5 border border-purple-200/70 dark:border-purple-800/50'
                        : 'text-slate-700 dark:text-purple-100/75 hover:bg-purple-50/70 dark:hover:bg-purple-950/40 border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      {folder === 'Favorites' ? (
                        <Star className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Folder className="w-3.5 h-3.5 shrink-0 opacity-70" />
                      )}
                      <span className="truncate">{folder}</span>
                    </span>
                    <span className="font-mono text-xs text-slate-400 tabular-nums">{count}</span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5 pt-4 border-t border-purple-100 dark:border-purple-900/45">
              <button
                type="button"
                onClick={() => {
                  setSmartHubTab('mindmap');
                  setShowSmartHub(true);
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white text-xs font-semibold shadow-md shadow-purple-500/20 flex items-center gap-2 whitespace-nowrap transition-all"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                Smart Notes Lab
              </button>
              <button
                type="button"
                onClick={() => setShowInbox(true)}
                className="w-full px-3 py-2 rounded-xl border border-purple-200/70 dark:border-purple-900/50 bg-white/90 dark:bg-[#1E1632] text-xs font-medium text-purple-900 dark:text-purple-100 hover:bg-purple-50 dark:hover:bg-purple-950/60 flex items-center gap-2 whitespace-nowrap transition-colors"
              >
                <CheckSquare className="w-3.5 h-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
                Quick Notes &amp; Tasks
              </button>
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 whitespace-nowrap"
              >
                <FileUp className="w-3.5 h-3.5 shrink-0" />
                Import PDF File
              </button>
              <button
                type="button"
                onClick={handleExportFullBackup}
                className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                Backup All Notes
              </button>
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" />
                Restore Backup
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-purple-100 dark:border-purple-900/45 space-y-2">
            <PWAInstallButton variant="sidebar" />
            <button
              type="button"
              onClick={onOpenAuth}
              className={`w-full px-2.5 py-2 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors ${
                user
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              title={user ? `Signed in as ${user.email} — click to manage sync` : 'Sign in to sync across browsers'}
            >
              {user?.photoURL ? (
                <img src={user.photoURL} alt="" className="w-5 h-5 rounded-full shrink-0" />
              ) : (
                <Cloud className="w-4 h-4 shrink-0 text-blue-600" />
              )}
              <span className="truncate flex-1 text-left">
                {user ? user.displayName || user.email || 'Synced' : 'Sign In & Sync'}
              </span>
              {user && (
                <RefreshCw
                  className={`w-3.5 h-3.5 shrink-0 opacity-70 ${syncing ? 'animate-spin' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSyncNow();
                  }}
                />
              )}
            </button>

            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <span className="tabular-nums font-mono">{storageInfo.usedMB} MB</span>
                {studyStats.streakDays > 0 && (
                  <span className="flex items-center gap-0.5 font-semibold text-amber-600 dark:text-amber-400">
                    <Flame className="w-3 h-3" />
                    {studyStats.streakDays}d
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onToggleDark}
                className="p-1.5 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                title="Toggle theme"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </aside>

        {/* Main Viewport */}
        <main className="flex-1 overflow-y-auto studio-scroll p-4 sm:p-6 md:p-8 pb-24 md:pb-8">
          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf"
            multiple
            onChange={(e) => handleImportPdfFiles(e.target.files)}
            className="hidden"
          />
          <input
            ref={backupInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportBackup}
            className="hidden"
          />

          {section === 'all' && (
            <div className="max-w-6xl mx-auto space-y-6">
              {/* Header + Search */}
              <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-purple-200/60 dark:border-purple-900/45">
                <div className="animate-fade-up">
                  <div className="text-[11px] font-semibold uppercase tracking-widest text-purple-600 dark:text-purple-400 mb-1">
                    Personal Study Studio
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight bg-gradient-to-r from-[#21153B] to-[#6D28D9] dark:from-white dark:to-purple-300 bg-clip-text text-transparent">
                    {selectedFolder === 'All' ? 'Your Library' : selectedFolder}
                  </h1>
                  <p className="text-sm text-purple-900/60 dark:text-purple-200/65 mt-0.5 tabular-nums">
                    {filteredDocs.length} {filteredDocs.length === 1 ? 'file' : 'files'} · Unlimited local notebooks up to 1,000 pages each
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search titles, notes & cards..."
                      className="pl-9 pr-3 py-2 w-60 text-sm rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500/30"
                    />
                  </div>
                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    aria-label="Sort library"
                    className="px-2.5 py-2 text-xs font-medium rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 outline-none"
                  >
                    <option value="recent">Recent first</option>
                    <option value="favorites">Favorites first</option>
                    <option value="title">Title (A–Z)</option>
                    <option value="pages">Most pages</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => pdfInputRef.current?.click()}
                    className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-500 text-slate-800 dark:text-slate-100 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <FileUp className="w-3.5 h-3.5 text-blue-600" />
                    Add PDF
                  </button>
                </div>
              </div>

              {/* Study Pulse, Top Daily Goal Bar & Recently Opened Strip */}
              {!search.trim() && (
                <div className="space-y-4">
                  <StudyGoalBar
                    todayMinutes={studyStats.todayMinutes}
                    dailyGoalMinutes={studyStats.dailyGoalMinutes}
                    onChangeGoalMinutes={(mins) =>
                      onStudyStatsChange({ ...studyStats, dailyGoalMinutes: Math.max(5, Math.min(1440, mins)) })
                    }
                    config={goalBarCfg}
                    onChangeConfig={(next) => {
                      saveGoalBarConfig(next);
                      setGoalBarCfg(next);
                    }}
                    onOpenAnalytics={() => setShowAnalytics(true)}
                    variant="library"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-4 py-3 border-b border-slate-200/80 dark:border-slate-800 text-xs">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 dark:text-slate-300 tabular-nums">
                      <span>
                        Today: <strong className="text-slate-900 dark:text-white font-semibold">{formatStudyDuration(studyStats.todayMinutes)}</strong> / {formatStudyDuration(studyStats.dailyGoalMinutes)}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                      <span>
                        Streak: <strong className="text-slate-900 dark:text-white font-semibold">{studyStats.streakDays}d</strong>
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                      <button
                        type="button"
                        onClick={() => {
                          setDeckFilter('due');
                          setSection('flashcards');
                        }}
                        className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                      >
                        Due flashcards: <strong className="text-slate-900 dark:text-white font-semibold">{dueCardsCount}</strong>
                      </button>
                    </div>
                    {recentDocs.length > 0 && (
                      <div className="flex items-center gap-2 overflow-x-auto max-w-full">
                        <span className="text-slate-400 shrink-0">Jump back:</span>
                        {recentDocs.map((rd) => (
                          <button
                            key={rd.id}
                            type="button"
                            onClick={() => onOpenDoc(rd.id, rd.lastPage || 1)}
                            className="text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 font-medium truncate max-w-[160px] underline decoration-slate-300 dark:decoration-slate-700 underline-offset-4 whitespace-nowrap"
                          >
                            {rd.title}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Interactive Tag Filter Bar */}
                  {allTags.length > 1 && (
                    <div className="flex items-center gap-1.5 flex-wrap text-xs">
                      {allTags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setSelectedTag(tag)}
                          className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                            selectedTag === tag
                              ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                              : 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Cross-Library Content Search Matches */}
              {search.trim().length >= 2 && contentHits.length > 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                    Matches inside notes, bookmarks &amp; flashcards ({contentHits.length})
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto studio-scroll">
                    {contentHits.map((hit, idx) => (
                      <button
                        key={`${hit.docId}_${hit.kind}_${idx}`}
                        type="button"
                        onClick={() => onOpenDoc(hit.docId, hit.pageNumber)}
                        className="w-full px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between gap-4 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="text-slate-900 dark:text-slate-100 truncate font-medium">
                            {hit.snippet}
                          </div>
                          <div className="text-slate-500 mt-0.5 truncate">
                            {hit.docTitle} · {hit.kind}
                          </div>
                        </div>
                        <span className="font-mono text-slate-500 tabular-nums shrink-0">
                          p.{hit.pageNumber}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {importing && (
                <div className="px-4 py-3 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-sm text-blue-700 dark:text-blue-200 font-medium">
                  {importing}
                </div>
              )}

              {/* Separate Section 1: Study & Reference Hub (Major Non-Tool Features) */}
              {selectedFolder === 'All' && !search.trim() && (
                <section className="space-y-3" aria-label="Study and Reference Hub">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white tracking-tight">
                      Study &amp; Reference Hub
                    </h2>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Select any word anywhere for CA India meaning
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    {([
                      {
                        label: 'CA Dictionary',
                        sub: 'ICAI · Ind AS · Tax · GST',
                        icon: BookOpen,
                        tone: 'text-blue-600 dark:text-blue-400',
                        onClick: () => {
                          setCaDictQuery('');
                          setShowCADict(true);
                        },
                      },
                      {
                        label: 'Revision Tracker',
                        sub: 'R1 / R2 / R3 Syllabus',
                        icon: GraduationCap,
                        tone: 'text-indigo-600 dark:text-indigo-400',
                        onClick: () => setShowSyllabus(true),
                      },
                      {
                        label: 'Daily Schedule',
                        sub: 'Time-block planner',
                        icon: CalendarDays,
                        tone: 'text-emerald-600 dark:text-emerald-400',
                        onClick: () => setShowPlanner(true),
                      },
                      {
                        label: 'Mistake Log',
                        sub: 'Exam traps & fixes',
                        icon: AlertTriangle,
                        tone: 'text-amber-600 dark:text-amber-400',
                        onClick: () => setShowErrorLog(true),
                      },
                      {
                        label: 'Exam Countdown',
                        sub: 'Dates & targets',
                        icon: CalendarClock,
                        tone: 'text-rose-600 dark:text-rose-400',
                        onClick: () => setShowExams(true),
                      },
                      {
                        label: 'Quick Notes',
                        sub: 'Checklist & pad',
                        icon: CheckSquare,
                        tone: 'text-teal-600 dark:text-teal-400',
                        onClick: () => setShowInbox(true),
                      },
                    ] as const).map((card) => {
                      const Icon = card.icon;
                      return (
                        <button
                          key={card.label}
                          type="button"
                          onClick={card.onClick}
                          className="p-3.5 rounded-2xl bg-white/90 dark:bg-[#191229]/90 border border-purple-200/70 dark:border-purple-900/50 hover:border-violet-400 dark:hover:border-violet-500 text-left transition-all bookit-card-hover space-y-1.5 shadow-[0_2px_12px_rgba(124,58,237,0.05)]"
                        >
                          <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 flex items-center justify-center">
                            <Icon className={`w-4 h-4 ${card.tone}`} />
                          </div>
                          <div className="text-xs font-semibold text-[#23193B] dark:text-purple-50 leading-tight truncate">
                            {card.label}
                          </div>
                          <div className="text-[11px] text-purple-900/55 dark:text-purple-200/60 truncate">
                            {card.sub}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Separate Section 1B: Smart Notes Lab (15 Unique Features + Bonus Idea Evolution Tracker) */}
              {selectedFolder === 'All' && !search.trim() && (
                <section className="space-y-3" aria-label="Smart Notes Lab">
                  <div className="rounded-3xl bg-gradient-to-br from-[#F4EEFF] via-white to-[#EFE7FC] dark:from-[#211738] dark:via-[#191229] dark:to-[#271A42] border border-purple-200/80 dark:border-purple-800/50 p-4 sm:p-5 shadow-[0_6px_28px_rgba(124,58,237,0.08)] space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-600 to-purple-700 text-white shadow-md shadow-purple-500/25 flex items-center justify-center shrink-0">
                          <Sparkles className="w-5 h-5" />
                        </div>
                        <div>
                          <h2 className="text-sm sm:text-base font-bold text-[#21153B] dark:text-white tracking-tight">
                            Smart Notes Lab · 15 Unique Features + Evolution Tracker
                          </h2>
                          <p className="text-xs text-purple-900/65 dark:text-purple-200/70">
                            Mind maps, time capsules, mood tags, voice-to-visual, SHA-256 vault, weather, quizzes &amp; draft diffs
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSmartHubTab('mindmap');
                          setShowSmartHub(true);
                        }}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white text-xs font-semibold shadow-sm shadow-purple-500/25 transition-all whitespace-nowrap"
                      >
                        Open Smart Lab
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'mindmap', label: 'Mind Map' },
                          { id: 'capsule', label: 'Time Capsule' },
                          { id: 'mood', label: 'Mood Notes' },
                          { id: 'linking', label: 'Smart Linking' },
                          { id: 'timeline', label: 'Memory Timeline' },
                          { id: 'expiry', label: 'Expiry Alerts' },
                          { id: 'revival', label: 'Random Revival' },
                          { id: 'voice', label: 'Voice to Visual' },
                          { id: 'secret', label: 'Secret Vault' },
                          { id: 'parking', label: 'Idea Parking Lot' },
                          { id: 'weather', label: 'Note Weather' },
                          { id: 'graph', label: 'Relation Graph' },
                          { id: 'incomplete', label: 'Unfinished Finder' },
                          { id: 'quiz', label: 'Note to Quiz' },
                          { id: 'evolution', label: 'Evolution Tracker' },
                        ] as Array<{ id: SmartFeatureTab; label: string }>
                      ).map((chip) => (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => {
                            setSmartHubTab(chip.id);
                            setShowSmartHub(true);
                          }}
                          className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-white/90 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-900/70 text-purple-800 dark:text-purple-200 border border-purple-200/70 dark:border-purple-800/60 transition-all hover:-translate-y-0.5"
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Feature #12: Digital Sticky Notes pinned directly on Home dashboard */}
                  <HomeStickyBoard />
                </section>
              )}

              {/* Separate Section 2: Dedicated PDF Library (all PDFs shown clearly with progress) */}
              {selectedFolder === 'All' && !search.trim() && (() => {
                const pdfList = docs
                  .filter((d) => d.kind === 'pdf')
                  .sort((a, b) => b.updatedAt - a.updatedAt);
                return (
                  <section className="space-y-3 pt-2" aria-label="PDF Library">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900 dark:text-white tracking-tight">
                          All PDFs ({pdfList.length})
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Every uploaded textbook, RTP, MTP &amp; lecture deck with live reading progress
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSection('storage')}
                          className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400"
                        >
                          Manage Storage
                        </button>
                        <button
                          type="button"
                          onClick={() => pdfInputRef.current?.click()}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <FileUp className="w-3.5 h-3.5" />
                          Upload PDF
                        </button>
                      </div>
                    </div>

                    {pdfList.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => pdfInputRef.current?.click()}
                        className="w-full py-8 px-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 bg-white/60 dark:bg-slate-900/40 flex flex-col items-center gap-1.5 text-slate-500 dark:text-slate-400 transition-colors"
                      >
                        <FileText className="w-5 h-5 text-blue-600" />
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          No PDFs uploaded yet — click or drop any PDF here
                        </span>
                      </button>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        {pdfList.map((pdf) => {
                          const lastPg = Math.max(1, Math.min(pdf.pageCount, pdf.lastPage || 1));
                          const pct = Math.round((lastPg / Math.max(1, pdf.pageCount)) * 100);
                          return (
                            <article
                              key={pdf.id}
                              onClick={() => onOpenDoc(pdf.id, lastPg)}
                              className="group cursor-pointer bg-white/92 dark:bg-[#191229]/90 border border-purple-200/70 dark:border-purple-900/50 hover:border-violet-400 dark:hover:border-violet-500 rounded-2xl p-4 flex flex-col gap-3 transition-all bookit-card-hover shadow-[0_2px_14px_rgba(124,58,237,0.05)]"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <div
                                    style={{ backgroundColor: pdf.coverColor }}
                                    className="w-9 h-11 rounded-md shrink-0 flex items-center justify-center text-[10px] font-bold text-white/90 tracking-wider"
                                  >
                                    PDF
                                  </div>
                                  <div className="min-w-0">
                                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug line-clamp-2">
                                      {pdf.title}
                                    </h3>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums truncate">
                                      {pdf.pageCount.toLocaleString()} pages
                                      {pdf.pdfFileSize ? ` · ${(pdf.pdfFileSize / (1024 * 1024)).toFixed(1)} MB` : ''}
                                      {` · ${relTime(pdf.updatedAt)}`}
                                    </div>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => toggleFav(e, pdf)}
                                  className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 shrink-0"
                                  aria-label="Favorite PDF"
                                >
                                  <Star className={`w-3.5 h-3.5 ${pdf.favorite ? 'fill-amber-400 text-amber-400' : ''}`} />
                                </button>
                              </div>

                              {/* Reading Progress Bar */}
                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                  <span>Page {lastPg} of {pdf.pageCount}</span>
                                  <span className="font-mono font-medium text-slate-700 dark:text-slate-300">{pct}%</span>
                                </div>
                                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                  <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${Math.max(2, pct)}%` }} />
                                </div>
                              </div>

                              <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800/80 text-xs">
                                <span className="font-medium text-blue-600 dark:text-blue-400">
                                  {lastPg > 1 ? `Resume p.${lastPg}` : 'Start reading'}
                                </span>
                                <div className="flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    onClick={(e) => openEditDocModal(e, pdf)}
                                    className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                    title="Edit PDF details"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => removeDoc(e, pdf)}
                                    className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-600"
                                    title="Delete PDF"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* Section 3 Header: Notebooks */}
              <div className="flex items-center justify-between pt-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white tracking-tight">
                  {selectedFolder === 'All' && !search.trim() ? 'All Notebooks & Files' : 'Matching Items'}
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {filteredDocs.length} shown
                </span>
              </div>

              {/* Grid of Unlimited Notebooks & PDFs */}
              {filteredDocs.length === 0 ? (
                <div className="py-20 text-center space-y-3 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
                  <Layers className="w-8 h-8 mx-auto text-slate-400" />
                  <div className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    No matching notebooks yet
                  </div>
                  <p className="text-sm text-slate-500 max-w-sm mx-auto">
                    Create a notebook up to 1,000 pages or drop any PDF textbook onto this window to start annotating.
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowNewModal(true)}
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                    >
                      Create Notebook
                    </button>
                    <button
                      type="button"
                      onClick={() => pdfInputRef.current?.click()}
                      className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      Import PDF
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                  {filteredDocs.map((doc) => (
                    <article
                      key={doc.id}
                      onClick={() => onOpenDoc(doc.id, doc.lastPage || 1)}
                      className="group cursor-pointer bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 rounded-xl overflow-hidden transition-colors flex flex-col"
                    >
                      {/* Clean Notebook Cover Art */}
                      <div
                        style={{ backgroundColor: doc.coverColor }}
                        className="relative h-40 p-5 flex flex-col justify-between overflow-hidden"
                      >
                        {/* Book spine hairline */}
                        <div className="absolute left-4 inset-y-0 w-px bg-white/15" />
                        <div className="flex items-start justify-between pl-2">
                          <span className="text-[11px] font-medium text-white/75">
                            {doc.kind === 'pdf' ? 'PDF Textbook' : TEMPLATE_LABELS[doc.template]}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => toggleFav(e, doc)}
                            className="p-1 rounded hover:bg-white/15 text-white/80"
                            aria-label="Favorite notebook"
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                doc.favorite ? 'fill-amber-400 text-amber-400' : ''
                              }`}
                            />
                          </button>
                        </div>

                        <div className="pl-2 space-y-2">
                          <div
                            className="w-8 h-1 rounded-full"
                            style={{ backgroundColor: doc.coverAccent }}
                          />
                          <h3 className="text-base font-semibold text-white leading-snug line-clamp-2 font-serif">
                            {doc.title}
                          </h3>
                        </div>
                      </div>

                      {/* Unboxed Metadata Row (Zero-Pill Discipline) */}
                      <div className="px-4 py-3 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <div className="truncate tabular-nums">
                          <span>{doc.pageCount.toLocaleString()} pages</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{doc.folder}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{relTime(doc.updatedAt)}</span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => openEditDocModal(e, doc)}
                            className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                            title={`Edit details for ${doc.title}`}
                            aria-label={`Edit details for ${doc.title}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDuplicateDoc(e, doc)}
                            className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-blue-600 transition-colors"
                            title={`Duplicate ${doc.title}`}
                            aria-label={`Duplicate ${doc.title}`}
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => removeDoc(e, doc)}
                            className="p-1.5 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-600 transition-colors"
                            title={`Delete ${doc.title}`}
                            aria-label={`Delete ${doc.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}

                  {/* Quick PDF Import Tile */}
                  <button
                    type="button"
                    onClick={() => pdfInputRef.current?.click()}
                    className="h-[210px] rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 hover:bg-white/70 dark:hover:bg-slate-900/60 transition-colors flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400"
                  >
                    <FileUp className="w-6 h-6" />
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      Drop or Import PDF
                    </span>
                    <span className="text-xs">Instant lazy load up to 1,000+ pages</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {section === 'storage' && (
            <div className="max-w-5xl mx-auto space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight">PDF Storage</h1>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    Store textbooks and lecture slides locally in your browser with lazy page loading up to 1,000+ pages.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  Upload PDF to Storage
                </button>
              </div>

              {importing && (
                <div className="px-4 py-3 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-sm text-blue-700 dark:text-blue-200 font-medium">
                  {importing}
                </div>
              )}

              {/* Storage Usage Card */}
              <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <HardDrive className="w-5 h-5 text-blue-600" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {storageInfo.usedMB.toFixed(1)} MB used
                        {storageInfo.quotaMB > 0 ? ` of ${(storageInfo.quotaMB / 1024).toFixed(1)} GB available` : ''}
                      </div>
                      <div className="text-xs text-slate-500">
                        {storagePersisted
                          ? 'Persistent storage enabled — browser will keep your PDFs'
                          : 'Stored in IndexedDB on this device'}
                      </div>
                    </div>
                  </div>
                  {!storagePersisted && (
                    <button
                      type="button"
                      onClick={requestPersist}
                      className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      Keep PDFs Permanently
                    </button>
                  )}
                </div>
                {storageInfo.quotaMB > 0 && (
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, Math.max(1.5, (storageInfo.usedMB / storageInfo.quotaMB) * 100))}%`,
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Dropzone */}
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className="w-full py-10 px-6 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 bg-white/60 dark:bg-slate-900/40 transition-colors flex flex-col items-center gap-2 text-center"
              >
                <FileUp className="w-7 h-7 text-blue-600" />
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Click to select or drop one or more PDF files
                </span>
                <span className="text-xs text-slate-500">
                  Supports large textbooks & multi-hundred page lecture decks. Files stay private on your device.
                </span>
              </button>

              {/* Stored PDFs List */}
              {(() => {
                const pdfDocs = docs.filter((d) => d.kind === 'pdf');
                if (pdfDocs.length === 0) {
                  return (
                    <div className="py-8 text-center text-sm text-slate-500">
                      No PDFs stored yet. Upload a PDF above to add it to your offline storage.
                    </div>
                  );
                }
                return (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="text-left font-medium px-4 py-2.5">File</th>
                          <th className="text-right font-medium px-4 py-2.5">Pages</th>
                          <th className="text-right font-medium px-4 py-2.5">Size</th>
                          <th className="text-right font-medium px-4 py-2.5">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {pdfDocs.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                                <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                  {p.pdfFileName || p.title}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                              {p.pageCount.toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                              {p.pdfFileSize ? `${(p.pdfFileSize / (1024 * 1024)).toFixed(2)} MB` : '—'}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onOpenDoc(p.id, p.lastPage || 1)}
                                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                                >
                                  Open
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => removeDoc(e, p)}
                                  className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-600"
                                  title="Delete PDF from storage"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
          )}

          {section === 'bookmarks' && (
            <div className="max-w-4xl mx-auto space-y-5">
              <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
                <h1 className="text-2xl font-bold tracking-tight">Saved Bookmarks</h1>
                <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
                  {allBookmarks.length} pinned sections across your library
                </p>
              </div>
              {allBookmarks.length === 0 ? (
                <p className="text-sm text-slate-500">No bookmarks saved yet.</p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  {allBookmarks.map((b) => {
                    const parent = docMap.get(b.docId);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => onOpenDoc(b.docId, b.pageNumber)}
                        className="w-full px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left transition-colors"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <BookmarkIcon
                            className="w-4 h-4 shrink-0 mt-0.5"
                            style={{ color: b.color, fill: b.color }}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {b.label}
                            </div>
                            {b.note && (
                              <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2 whitespace-pre-wrap">
                                {b.note}
                              </div>
                            )}
                            <div className="text-xs text-slate-500 truncate mt-0.5">
                              {parent?.title || 'Notebook'}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                          Page {b.pageNumber.toLocaleString()}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {section === 'flashcards' && (
            <div className="max-w-xl mx-auto space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight">Study Deck</h1>
                  <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
                    {allCards.length} total · {dueCardsCount} due now
                  </p>
                </div>
                {allCards.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDeckShuffleSeed(Date.now());
                        setReviewCardIdx(0);
                        setCardFlipped(false);
                      }}
                      className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      Shuffle
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const titleMap = new Map(docs.map((d) => [d.id, d.title]));
                        const count = exportFlashcardsCsv(deckCards.length ? deckCards : allCards, titleMap);
                        setImporting(`Exported ${count} flashcards as CSV (Anki/Quizlet ready).`);
                        window.setTimeout(() => setImporting(null), 2400);
                      }}
                      className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export CSV
                    </button>
                  </div>
                )}
              </div>

              {allCards.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-md">
                    {([
                      { id: 'all', label: `All (${allCards.length})` },
                      { id: 'due', label: `Due Now (${dueCardsCount})` },
                    ] as const).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setDeckFilter(t.id);
                          setReviewCardIdx(0);
                          setCardFlipped(false);
                        }}
                        className={`px-2.5 py-1 rounded font-medium tabular-nums whitespace-nowrap ${
                          deckFilter === t.id
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <select
                    value={deckDocId}
                    onChange={(e) => {
                      setDeckDocId(e.target.value);
                      setReviewCardIdx(0);
                      setCardFlipped(false);
                    }}
                    className="px-2.5 py-1.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 outline-none max-w-[200px]"
                  >
                    <option value="all">All notebooks</option>
                    {docs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {allCards.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Open any notebook and add flashcards from the Study Panel.
                </p>
              ) : deckCards.length === 0 ? (
                <div className="p-8 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2 text-sm text-slate-500">
                  <p>No flashcards due for this filter right now.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setDeckFilter('all');
                      setDeckDocId('all');
                    }}
                    className="px-3 py-1.5 rounded-md bg-slate-200 dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    Show all flashcards
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {(() => {
                    const card = deckCards[reviewCardIdx % deckCards.length];
                    const parent = docMap.get(card.docId);
                    return (
                      <>
                        <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                          <span>Card {(reviewCardIdx % deckCards.length) + 1} of {deckCards.length}</span>
                          <button
                            type="button"
                            onClick={() => onOpenDoc(card.docId, card.pageNumber)}
                            className="hover:text-blue-600 dark:hover:text-blue-400 underline underline-offset-4"
                          >
                            Open {parent?.title || 'Notebook'} · p.{card.pageNumber}
                          </button>
                        </div>
                        <div
                          onClick={() => setCardFlipped((f) => !f)}
                          className="min-h-64 p-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm cursor-pointer flex flex-col justify-between"
                        >
                          <div className="flex items-center justify-between text-xs text-slate-500">
                            <span>{cardFlipped ? 'Answer' : 'Question'}</span>
                            <span className="tabular-nums">
                              {parent?.title || 'Notebook'} · p.{card.pageNumber}
                            </span>
                          </div>
                          <div className="py-6 text-lg font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                            {cardFlipped ? card.back : card.front}
                          </div>
                          <div className="text-xs text-slate-400">
                            {cardFlipped ? 'How well did you recall this?' : 'Click anywhere to reveal answer'}
                          </div>
                        </div>
                        {cardFlipped && (
                          <div className="grid grid-cols-4 gap-2">
                            {(['again', 'hard', 'good', 'easy'] as const).map((r) => (
                              <button
                                key={r}
                                type="button"
                                onClick={() => rateGlobalCard(card, r)}
                                className={`py-2.5 rounded-lg text-sm font-medium capitalize ${
                                  r === 'again'
                                    ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                                    : r === 'hard'
                                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                                    : r === 'good'
                                    ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                                    : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {r}
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {section === 'templates' && (
            <div className="max-w-5xl mx-auto space-y-6">
              <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
                <h1 className="text-2xl font-bold tracking-tight">Paper Templates</h1>
                <p className="text-sm text-slate-500 mt-0.5">
                  Start a 200-page notebook instantly with any layout.
                </p>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {(Object.keys(TEMPLATE_LABELS) as PaperTemplate[]).map((tpl) => (
                  <button
                    key={tpl}
                    type="button"
                    onClick={() => handleCreateNotebook(undefined, tpl)}
                    className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 text-left space-y-3 transition-colors"
                  >
                    <div className="h-28 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center relative overflow-hidden">
                      {tpl === 'ruled' || tpl === 'narrow' ? (
                        <div className="absolute inset-3 flex flex-col justify-between opacity-50">
                          {Array.from({ length: tpl === 'ruled' ? 6 : 9 }).map((_, i) => (
                            <div key={i} className="h-px bg-slate-400 w-full" />
                          ))}
                        </div>
                      ) : tpl === 'grid' || tpl === 'isometric' ? (
                        <div
                          className="absolute inset-0 opacity-40"
                          style={{
                            backgroundImage:
                              'linear-gradient(#94a3b8 1px, transparent 1px), linear-gradient(90deg, #94a3b8 1px, transparent 1px)',
                            backgroundSize: '14px 14px',
                          }}
                        />
                      ) : tpl === 'dot' ? (
                        <div
                          className="absolute inset-0 opacity-60"
                          style={{
                            backgroundImage: 'radial-gradient(#64748b 1.2px, transparent 1.2px)',
                            backgroundSize: '14px 14px',
                          }}
                        />
                      ) : tpl === 'cornell' ? (
                        <div className="absolute inset-3 border-t border-slate-400 opacity-60">
                          <div className="absolute left-6 inset-y-0 border-l border-slate-400" />
                          <div className="absolute inset-x-0 bottom-4 border-t border-slate-400" />
                        </div>
                      ) : tpl === 'music' ? (
                        <div className="absolute inset-x-3 top-6 flex flex-col gap-1.5 opacity-60">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <div key={i} className="h-px bg-slate-500 w-full" />
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Clean sheet</span>
                      )}
                    </div>
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {TEMPLATE_LABELS[tpl]}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Drag-and-drop PDF overlay */}
      {dragOver && (
        <div className="fixed inset-0 z-50 bg-blue-600/20 border-4 border-dashed border-blue-600 flex items-center justify-center pointer-events-none">
          <div className="px-6 py-4 rounded-xl bg-white dark:bg-slate-900 shadow-2xl text-base font-semibold text-blue-700 dark:text-blue-300">
            Drop PDF to import into Bookit
          </div>
        </div>
      )}

      {/* Create New Notebook Modal (1 to 1,000 pages!) */}
      {showNewModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
          onClick={() => setShowNewModal(false)}
        >
          <form
            onSubmit={handleCreateNotebook}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold">New Notebook</h2>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Title</label>
                  <input
                    autoFocus
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. Calculus III Notes"
                    className="w-full px-3 py-2 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Subject / Folder</label>
                  <input
                    type="text"
                    value={newFolder}
                    onChange={(e) => setNewFolder(e.target.value)}
                    placeholder="General"
                    className="w-full px-3 py-2 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                </div>
              </div>

              {/* Page Count (up to 1,000!) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Page Count (up to 1,000)
                  </label>
                  <span className="font-mono text-xs font-semibold text-blue-600 tabular-nums">
                    {newPageCount.toLocaleString()} pages
                  </span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[20, 100, 250, 500, 1000].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setNewPageCount(n)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium tabular-nums ${
                        newPageCount === n
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {n.toLocaleString()}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={newPageCount}
                    onChange={(e) => setNewPageCount(Math.max(1, Math.min(1000, Number(e.target.value) || 1)))}
                    className="w-20 ml-auto px-2 py-1.5 text-xs font-mono rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 tabular-nums outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Template</label>
                  <select
                    value={newTemplate}
                    onChange={(e) => setNewTemplate(e.target.value as PaperTemplate)}
                    className="w-full px-3 py-2 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
                  >
                    {(Object.keys(TEMPLATE_LABELS) as PaperTemplate[]).map((t) => (
                      <option key={t} value={t}>
                        {TEMPLATE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Paper Tone</label>
                  <select
                    value={newPaperColor}
                    onChange={(e) => setNewPaperColor(e.target.value as PaperColor)}
                    className="w-full px-3 py-2 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
                  >
                    {(Object.keys(PAPER_COLORS) as PaperColor[]).map((c) => (
                      <option key={c} value={c}>
                        {PAPER_COLORS[c].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Cover Color</label>
                <div className="flex items-center gap-2.5">
                  {COVER_SWATCHES.map((sw, idx) => (
                    <button
                      key={sw.label}
                      type="button"
                      onClick={() => setNewCoverIdx(idx)}
                      style={{ backgroundColor: sw.bg }}
                      className={`w-8 h-8 rounded-md transition-transform ${
                        newCoverIdx === idx ? 'ring-2 ring-offset-2 ring-blue-600 scale-105' : ''
                      }`}
                      title={sw.label}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
              >
                Create {newPageCount.toLocaleString()}-Page Notebook
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Clean In-App Delete Confirmation Modal (works smoothly on touch tablets — no native alerts) */}
      {pendingDeleteDoc && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setPendingDeleteDoc(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-5 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Delete {pendingDeleteDoc.kind === 'pdf' ? 'PDF' : 'notebook'}?
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                "{pendingDeleteDoc.title}" and its saved annotations will be removed from this device. It will not come back on reload.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteDoc(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteDoc}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Exam Countdown & Study Planner */}
      <ExamCountdownModal
        open={showExams}
        onClose={() => setShowExams(false)}
        allDocs={docs}
        onOpenDoc={(id) => onOpenDoc(id)}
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
            docId: docs[0]?.id || 'library',
            pageNumber: 1,
            front,
            back,
            intervalDays: 1,
            ease: 2.5,
            dueAt: Date.now(),
            reviews: 0,
            createdAt: Date.now(),
          };
          await saveFlashcard(card);
          setAllCards((prev) => [card, ...prev]);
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
        allDocs={docs}
        onOpenDoc={(id) => onOpenDoc(id)}
      />

      {/* Daily Study Schedule / Time-Block Planner */}
      <StudyPlannerModal
        open={showPlanner}
        onClose={() => setShowPlanner(false)}
        allDocs={docs}
        onOpenDoc={(id) => onOpenDoc(id)}
      />

      {/* Mistake Notebook (Error Log) */}
      <ErrorLogModal
        open={showErrorLog}
        onClose={() => setShowErrorLog(false)}
        onCreateFlashcard={async (front, back) => {
          const card: Flashcard = {
            id: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            docId: docs[0]?.id || 'library',
            pageNumber: 1,
            front,
            back,
            intervalDays: 1,
            ease: 2.5,
            dueAt: Date.now(),
            reviews: 0,
            createdAt: Date.now(),
          };
          await saveFlashcard(card);
          setAllCards((prev) => [card, ...prev]);
        }}
      />

      {/* Edit Notebook Details Modal (Rename, Folder, Tags, Cover Color) */}
      {editingDoc && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setEditingDoc(null)}
        >
          <form
            onSubmit={saveEditedDoc}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden text-sm"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-semibold">Edit Details</h2>
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Title</label>
                <input
                  autoFocus
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Folder / Subject</label>
                <input
                  type="text"
                  value={editFolder}
                  onChange={(e) => setEditFolder(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Tags (comma separated)</label>
                <input
                  type="text"
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                  placeholder="e.g. Midterm, Physics, Ch 3"
                  className="w-full px-3 py-2 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Cover Color</label>
                <div className="flex items-center gap-2.5">
                  {COVER_SWATCHES.map((sw, idx) => (
                    <button
                      key={sw.label}
                      type="button"
                      onClick={() => setEditCoverIdx(idx)}
                      style={{ backgroundColor: sw.bg }}
                      className={`w-7 h-7 rounded-md transition-transform ${
                        editCoverIdx === idx ? 'ring-2 ring-offset-2 ring-blue-600 scale-105' : ''
                      }`}
                      title={sw.label}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Full Study Analytics & Comparison Chart (accessible from Library Goal Bar) */}
      {docs[0] && (
        <StudyStatsModal
          open={showAnalytics}
          onClose={() => setShowAnalytics(false)}
          stats={studyStats}
          onChangeGoal={(mins) =>
            onStudyStatsChange({ ...studyStats, dailyGoalMinutes: Math.max(5, Math.min(1440, mins)) })
          }
          doc={docs[0]}
          bookmarksCount={allBookmarks.length}
          flashcardsCount={allCards.length}
        />
      )}

      {/* Smart Notes Lab — 15 Unique Features + Bonus Idea Evolution Tracker */}
      <SmartFeaturesHub
        open={showSmartHub}
        initialTab={smartHubTab}
        docs={docs}
        bookmarks={allBookmarks}
        flashcards={allCards}
        onClose={() => setShowSmartHub(false)}
        onOpenDoc={(id, page) => {
          setShowSmartHub(false);
          onOpenDoc(id, page);
        }}
        onFlashcardCreated={(fc) => {
          setAllCards((prev) => [fc, ...prev]);
          setImporting('Added quiz question to Flashcards!');
        }}
        onSavedToNotes={() => {
          onRefreshDocs();
          setImporting('Saved AI summary to your notes library!');
        }}
      />

      {/* Intuitive Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-white/92 dark:bg-[#171127]/94 backdrop-blur-lg border-t border-purple-200/70 dark:border-purple-900/50 px-2 flex items-center justify-around shadow-[0_-4px_20px_rgba(124,58,237,0.08)]"
      >
        {(
          [
            { id: 'home', label: 'Home', icon: Home, active: section === 'all', onClick: () => setSection('all') },
            { id: 'pdfs', label: 'PDFs', icon: FileText, active: section === 'storage', onClick: () => setSection('storage') },
            {
              id: 'lab',
              label: 'Lab',
              icon: Sparkles,
              active: showSmartHub,
              onClick: () => {
                setSmartHubTab('mindmap');
                setShowSmartHub(true);
              },
            },
            { id: 'cards', label: 'Cards', icon: Layers, active: section === 'flashcards', onClick: () => setSection('flashcards') },
            { id: 'new', label: 'New', icon: Plus, active: false, onClick: () => setShowNewModal(true) },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const isNew = item.id === 'new';
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-2xl transition-all ${
                isNew
                  ? 'bg-gradient-to-br from-violet-600 to-purple-600 text-white shadow-md shadow-purple-500/30 -mt-3 px-4 py-2'
                  : item.active
                  ? 'bg-purple-100/90 dark:bg-purple-900/60 text-purple-800 dark:text-purple-100'
                  : 'text-purple-900/55 dark:text-purple-200/60'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-semibold leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
