import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Brain,
  CalendarClock,
  CheckCircle2,
  Clock,
  CloudSun,
  GitBranch,
  GitCompare,
  HelpCircle,
  Lightbulb,
  Link2,
  Lock,
  Mic,
  MicOff,
  Network,
  Plus,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  Smile,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type { Bookmark, Flashcard, FolioDocument, PageData } from '../types/folio';
import { getAllPagesForDoc, saveFlashcard } from '../db/storage';
import {
  MOOD_OPTIONS,
  buildRelationshipGraph,
  computeSmartLinks,
  detectIncompleteThoughts,
  diffWords,
  fetchCurrentWeather,
  generateQuizFromDoc,
  hasSecretPin,
  loadCapsules,
  loadDocMoods,
  loadEvolutions,
  loadExpiryNotes,
  loadParkedIdeas,
  loadSecretNotes,
  loadVoiceVisuals,
  loadWeatherNotes,
  saveCapsules,
  saveDocMoods,
  saveEvolutions,
  saveExpiryNotes,
  saveParkedIdeas,
  saveSecretNotes,
  saveVoiceVisuals,
  saveWeatherNotes,
  setSecretPin,
  transcriptToVisualNodes,
  verifySecretPin,
  type ExpiryReminderNote,
  type IdeaEvolution,
  type MoodId,
  type ParkedIdea,
  type SecretNote,
  type TimeCapsuleNote,
  type VoiceVisualNote,
  type WeatherNote,
} from '../utils/smartNoteFeatures';
import { AIMindMapStudio } from './AIMindMapStudio';

export type SmartFeatureTab =
  | 'mindmap'
  | 'capsule'
  | 'mood'
  | 'linking'
  | 'timeline'
  | 'expiry'
  | 'revival'
  | 'voice'
  | 'secret'
  | 'parking'
  | 'weather'
  | 'graph'
  | 'incomplete'
  | 'quiz'
  | 'evolution';

const FEATURE_TABS: Array<{
  id: SmartFeatureTab;
  label: string;
  group: 'Visual & AI' | 'Organize & Protect' | 'Capture & Quiz';
  icon: React.ReactNode;
}> = [
  { id: 'mindmap', label: 'Mind Map', group: 'Visual & AI', icon: <Brain className="w-3.5 h-3.5" /> },
  { id: 'graph', label: 'Relation Graph', group: 'Visual & AI', icon: <Network className="w-3.5 h-3.5" /> },
  { id: 'voice', label: 'Voice to Visual', group: 'Visual & AI', icon: <Mic className="w-3.5 h-3.5" /> },
  { id: 'evolution', label: 'Idea Evolution', group: 'Visual & AI', icon: <GitCompare className="w-3.5 h-3.5" /> },
  { id: 'linking', label: 'Smart Linking', group: 'Organize & Protect', icon: <Link2 className="w-3.5 h-3.5" /> },
  { id: 'timeline', label: 'Memory Timeline', group: 'Organize & Protect', icon: <Clock className="w-3.5 h-3.5" /> },
  { id: 'mood', label: 'Mood Notes', group: 'Organize & Protect', icon: <Smile className="w-3.5 h-3.5" /> },
  { id: 'capsule', label: 'Time Capsule', group: 'Organize & Protect', icon: <CalendarClock className="w-3.5 h-3.5" /> },
  { id: 'expiry', label: 'Expiry Reminder', group: 'Organize & Protect', icon: <AlertCircle className="w-3.5 h-3.5" /> },
  { id: 'secret', label: 'Secret Vault', group: 'Organize & Protect', icon: <Lock className="w-3.5 h-3.5" /> },
  { id: 'parking', label: 'Idea Parking Lot', group: 'Capture & Quiz', icon: <Lightbulb className="w-3.5 h-3.5" /> },
  { id: 'weather', label: 'Note Weather', group: 'Capture & Quiz', icon: <CloudSun className="w-3.5 h-3.5" /> },
  { id: 'revival', label: 'Random Revival', group: 'Capture & Quiz', icon: <Shuffle className="w-3.5 h-3.5" /> },
  { id: 'incomplete', label: 'Unfinished Finder', group: 'Capture & Quiz', icon: <HelpCircle className="w-3.5 h-3.5" /> },
  { id: 'quiz', label: 'Note to Quiz', group: 'Capture & Quiz', icon: <Sparkles className="w-3.5 h-3.5" /> },
];

interface SmartFeaturesHubProps {
  open: boolean;
  initialTab?: SmartFeatureTab;
  docs: FolioDocument[];
  bookmarks: Bookmark[];
  flashcards: Flashcard[];
  activeDocId?: string;
  onClose: () => void;
  onOpenDoc: (docId: string, page?: number) => void;
  onFlashcardCreated?: (fc: Flashcard) => void;
  onSavedToNotes?: (docId: string, pageNumber?: number, isNewDoc?: boolean) => void;
}

export const SmartFeaturesHub: React.FC<SmartFeaturesHubProps> = ({
  open,
  initialTab = 'mindmap',
  docs,
  bookmarks,
  flashcards,
  activeDocId,
  onClose,
  onOpenDoc,
  onFlashcardCreated,
  onSavedToNotes,
}) => {
  const [tab, setTab] = useState<SmartFeatureTab>(initialTab);
  const [selectedDocId, setSelectedDocId] = useState<string>(activeDocId || docs[0]?.id || '');
  const [pagesByDoc, setPagesByDoc] = useState<Map<string, PageData[]>>(() => new Map());
  const [loadingPages, setLoadingPages] = useState(false);

  // Feature states
  const [capsules, setCapsules] = useState<TimeCapsuleNote[]>(() => loadCapsules());
  const [capTitle, setCapTitle] = useState('');
  const [capBody, setCapBody] = useState('');
  const [capDate, setCapDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });

  const [moods, setMoods] = useState<Record<string, MoodId>>(() => loadDocMoods());
  const [moodFilter, setMoodFilter] = useState<'all' | MoodId>('all');

  const [expiryList, setExpiryList] = useState<ExpiryReminderNote[]>(() => loadExpiryNotes());
  const [expTitle, setExpTitle] = useState('');
  const [expBody, setExpBody] = useState('');
  const [expDate, setExpDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });

  // Secret Vault
  const [pinConfigured, setPinConfigured] = useState(() => hasSecretPin());
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [pinError, setPinError] = useState('');
  const [secrets, setSecrets] = useState<SecretNote[]>(() => loadSecretNotes());
  const [secTitle, setSecTitle] = useState('');
  const [secBody, setSecBody] = useState('');

  // Parking lot
  const [parked, setParked] = useState<ParkedIdea[]>(() => loadParkedIdeas());
  const [parkText, setParkText] = useState('');
  const [parkTag, setParkTag] = useState('Idea');

  // Weather notes
  const [weatherNotes, setWeatherNotes] = useState<WeatherNote[]>(() => loadWeatherNotes());
  const [wTitle, setWTitle] = useState('');
  const [wBody, setWBody] = useState('');
  const [wBusy, setWBusy] = useState(false);
  const [wErr, setWErr] = useState('');

  // Voice to Visual
  const [voiceNotes, setVoiceNotes] = useState<VoiceVisualNote[]>(() => loadVoiceVisuals());
  const [voiceTitle, setVoiceTitle] = useState('');
  const [voiceDraft, setVoiceDraft] = useState('');
  const [recording, setRecording] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState('');
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  // Revival
  const [revivalSeed, setRevivalSeed] = useState(0);

  // Quiz
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [quizSavedMsg, setQuizSavedMsg] = useState('');

  // Idea Evolution Tracker (Bonus)
  const [evolutions, setEvolutions] = useState<IdeaEvolution[]>(() => loadEvolutions());
  const [evoTitle, setEvoTitle] = useState('');
  const [evoText, setEvoText] = useState('');
  const [activeEvoId, setActiveEvoId] = useState<string>('');
  const [evoDraftText, setEvoDraftText] = useState('');
  const [evoDraftNote, setEvoDraftNote] = useState('');
  const [compareFrom, setCompareFrom] = useState<number>(0);

  // Graph hover
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      if (activeDocId) setSelectedDocId(activeDocId);
      else if (!selectedDocId && docs[0]) setSelectedDocId(docs[0].id);
      setVaultUnlocked(false);
      setPinConfigured(hasSecretPin());
      setPinDraft('');
      setPinError('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTab, activeDocId]);

  // Load real page data across documents when hub opens
  useEffect(() => {
    if (!open || docs.length === 0) return;
    let active = true;
    setLoadingPages(true);
    Promise.all(docs.slice(0, 30).map((d) => getAllPagesForDoc(d.id).then((pgs) => [d.id, pgs] as const)))
      .then((entries) => {
        if (!active) return;
        const map = new Map<string, PageData[]>();
        for (const [id, pgs] of entries) map.set(id, pgs);
        setPagesByDoc(map);
      })
      .finally(() => {
        if (active) setLoadingPages(false);
      });
    return () => {
      active = false;
    };
  }, [open, docs]);

  const currentDoc = useMemo(
    () => docs.find((d) => d.id === selectedDocId) || docs[0] || null,
    [docs, selectedDocId]
  );

  const smartLinks = useMemo(
    () => computeSmartLinks(docs, pagesByDoc, bookmarks),
    [docs, pagesByDoc, bookmarks]
  );

  const graph = useMemo(() => buildRelationshipGraph(docs, smartLinks), [docs, smartLinks]);

  const incompleteHits = useMemo(
    () => detectIncompleteThoughts(docs, pagesByDoc, parked),
    [docs, pagesByDoc, parked]
  );

  const quizQuestions = useMemo(() => {
    if (!currentDoc) return [];
    return generateQuizFromDoc(
      currentDoc,
      pagesByDoc.get(currentDoc.id) || [],
      bookmarks,
      flashcards
    );
  }, [currentDoc, pagesByDoc, bookmarks, flashcards]);

  const revivalCandidate = useMemo(() => {
    const pool: Array<{ title: string; body: string; meta: string; docId?: string; page?: number }> = [];
    for (const d of docs) {
      pool.push({
        title: d.title,
        body: d.scratchpadText?.trim() || `${d.pageCount} pages in ${d.folder}. Last opened ${new Date(d.updatedAt).toLocaleDateString()}.`,
        meta: `${d.folder} · ${new Date(d.createdAt).toLocaleDateString()}`,
        docId: d.id,
        page: d.lastPage,
      });
    }
    for (const bm of bookmarks) {
      const parent = docs.find((d) => d.id === bm.docId);
      pool.push({
        title: bm.label,
        body: bm.note || `Bookmark saved on page ${bm.pageNumber}.`,
        meta: `${parent?.title || 'Notebook'} · Page ${bm.pageNumber}`,
        docId: bm.docId,
        page: bm.pageNumber,
      });
    }
    for (const p of parked) {
      pool.push({
        title: `Parked · ${p.tag}`,
        body: p.text,
        meta: new Date(p.createdAt).toLocaleDateString(),
      });
    }
    if (pool.length === 0) return null;
    const idx = Math.abs(revivalSeed * 7 + pool.length - 1) % pool.length;
    return pool[idx];
  }, [docs, bookmarks, parked, revivalSeed]);

  const timelineItems = useMemo(() => {
    const items: Array<{ ts: number; kind: string; title: string; sub: string; docId?: string; page?: number }> = [];
    for (const d of docs) {
      items.push({
        ts: d.updatedAt || d.createdAt,
        kind: d.kind === 'pdf' ? 'PDF' : 'Notebook',
        title: d.title,
        sub: `${d.folder} · ${d.pageCount} pages`,
        docId: d.id,
        page: d.lastPage,
      });
    }
    for (const bm of bookmarks) {
      items.push({
        ts: bm.createdAt,
        kind: 'Bookmark',
        title: bm.label,
        sub: bm.note || `Page ${bm.pageNumber}`,
        docId: bm.docId,
        page: bm.pageNumber,
      });
    }
    for (const c of capsules) {
      items.push({
        ts: c.createdAt,
        kind: 'Capsule',
        title: c.title,
        sub: `Unlocks ${c.unlockDate}`,
      });
    }
    for (const w of weatherNotes) {
      items.push({
        ts: w.createdAt,
        kind: 'Weather Note',
        title: w.title,
        sub: `${w.tempC}°C · ${w.condition}`,
      });
    }
    return items.sort((a, b) => b.ts - a.ts);
  }, [docs, bookmarks, capsules, weatherNotes]);

  if (!open) return null;

  const todayStr = new Date().toISOString().slice(0, 10);
  const daysBetween = (targetIso: string) => {
    const ms = new Date(`${targetIso}T00:00:00`).getTime() - new Date(`${todayStr}T00:00:00`).getTime();
    return Math.ceil(ms / 86400000);
  };

  const toggleVoiceRecording = () => {
    if (recording && recognitionRef.current) {
      recognitionRef.current.stop();
      setRecording(false);
      return;
    }
    const SR =
      (window as unknown as { SpeechRecognition?: new () => Record<string, unknown> }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => Record<string, unknown> }).webkitSpeechRecognition;
    if (!SR) {
      setVoiceNotice('Voice dictation is not supported in this browser — type or paste a transcript below to generate a visual diagram.');
      return;
    }
    setVoiceNotice('Listening... speak clearly, then tap Stop.');
    const rec = new SR() as {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';
    rec.onresult = (e) => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) {
        text += `${e.results[i][0].transcript} `;
      }
      setVoiceDraft(text.trim());
    };
    rec.onerror = () => {
      setVoiceNotice('Microphone blocked or unavailable — type a transcript below.');
      setRecording(false);
    };
    rec.onend = () => setRecording(false);
    recognitionRef.current = rec;
    setRecording(true);
    rec.start();
  };

  const activeEvo = evolutions.find((e) => e.id === activeEvoId) || evolutions[0] || null;
  const quizScore = quizQuestions.reduce(
    (sum, q) => sum + (quizAnswers[q.id] === q.answer ? 1 : 0),
    0
  );

  const inputCls =
    'w-full px-3 py-2 rounded-xl text-xs bg-violet-50/60 dark:bg-[#231B38] border border-violet-200/80 dark:border-violet-800/70 text-[#1E1633] dark:text-[#F3EFFC] outline-none focus:ring-2 focus:ring-violet-400/40';
  const primaryBtnCls =
    'px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 shadow-sm transition-all whitespace-nowrap';

  return (
    <div
      className="fixed inset-0 z-[95] bg-[#140F22]/55 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${tab === 'mindmap' ? 'max-w-7xl h-[min(92vh,880px)]' : 'max-w-5xl h-[min(88vh,780px)]'} rounded-2xl bg-white dark:bg-[#171226] border border-violet-200/80 dark:border-violet-800/70 shadow-2xl flex flex-col overflow-hidden animate-fade-up transition-all`}
        role="dialog"
        aria-label="Smart Note Features Studio"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-violet-100 dark:border-violet-900/60 bg-gradient-to-r from-[#F6F2FE] via-white to-[#EFE8FC] dark:from-[#211936] dark:via-[#171226] dark:to-[#241A3B] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-purple-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#1E1633] dark:text-[#F4EFFC] truncate">
                Smart Notes Lab
              </h2>
              <p className="text-[11px] text-[#6B5D8E] dark:text-[#B3A5D4] truncate">
                15 unique tools plus Idea Evolution Tracker
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-violet-100 dark:hover:bg-violet-900/40 text-[#5B4D7C] dark:text-[#C5B8E3]"
            aria-label="Close Smart Notes Lab"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body: Responsive Left Feature Rail + Right Feature Stage */}
        <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
          {/* Desktop Sidebar / Mobile Scrollable Tabs */}
          <nav className="md:w-56 shrink-0 border-b md:border-b-0 md:border-r border-violet-100 dark:border-violet-900/60 bg-[#FAF8FE] dark:bg-[#130E20] overflow-x-auto md:overflow-y-auto studio-scroll p-2 md:p-3 flex md:flex-col gap-1 md:gap-4">
            {(['Visual & AI', 'Organize & Protect', 'Capture & Quiz'] as const).map((group) => (
              <div key={group} className="flex md:flex-col gap-1 shrink-0">
                <div className="hidden md:block px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#8C7DAE] dark:text-[#8E7DB3]">
                  {group}
                </div>
                {FEATURE_TABS.filter((t) => t.group === group).map((ft) => {
                  const active = tab === ft.id;
                  return (
                    <button
                      key={ft.id}
                      type="button"
                      onClick={() => setTab(ft.id)}
                      className={`px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-2 transition-all whitespace-nowrap shrink-0 text-left ${
                        active
                          ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-sm'
                          : 'text-[#4A3D6B] dark:text-[#C9BFE4] hover:bg-violet-100/80 dark:hover:bg-violet-900/35'
                      }`}
                    >
                      {ft.icon}
                      <span>{ft.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Main Feature Stage */}
          <div className="flex-1 overflow-y-auto studio-scroll p-4 sm:p-6 bg-white/70 dark:bg-[#171226]">
            {loadingPages && (tab === 'mindmap' || tab === 'linking' || tab === 'incomplete' || tab === 'quiz') && (
              <div className="mb-3 text-[11px] text-violet-600 dark:text-violet-300 flex items-center gap-1.5">
                <RefreshCw className="w-3 h-3 animate-spin" />
                Scanning your notebooks...
              </div>
            )}

            {/* 1. AI MIND MAP & VISUALISATION STUDIO */}
            {tab === 'mindmap' && (
              <AIMindMapStudio
                docs={docs}
                pagesByDoc={pagesByDoc}
                bookmarks={bookmarks}
                flashcards={flashcards}
                activeDocId={selectedDocId}
                onOpenDoc={onOpenDoc}
                onCloseHub={onClose}
                onSavedToNotes={(savedDocId, savedPage, isNew) => {
                  // Refresh pages cache so newly saved page is immediately selectable too
                  getAllPagesForDoc(savedDocId).then((pgs) => {
                    setPagesByDoc((prev) => new Map(prev).set(savedDocId, pgs));
                  });
                  onSavedToNotes?.(savedDocId, savedPage, isNew);
                }}
              />
            )}

            {/* 2. TIME CAPSULE NOTES */}
            {tab === 'capsule' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#1E1633] dark:text-white">Time Capsule Notes</h3>
                  <p className="text-xs text-[#6B5D8E] dark:text-[#B3A5D4]">
                    Seal a message or reflection until a future unlock date.
                  </p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!capTitle.trim() || !capBody.trim()) return;
                    const next: TimeCapsuleNote[] = [
                      {
                        id: `cap_${Date.now()}`,
                        title: capTitle.trim(),
                        body: capBody.trim(),
                        unlockDate: capDate,
                        createdAt: Date.now(),
                      },
                      ...capsules,
                    ];
                    setCapsules(next);
                    saveCapsules(next);
                    setCapTitle('');
                    setCapBody('');
                  }}
                  className="p-4 rounded-2xl bg-violet-50/70 dark:bg-[#201834] border border-violet-200/70 dark:border-violet-800/60 space-y-2.5"
                >
                  <div className="grid sm:grid-cols-[1fr_170px] gap-2">
                    <input value={capTitle} onChange={(e) => setCapTitle(e.target.value)} placeholder="Capsule title" required className={inputCls} />
                    <input type="date" value={capDate} onChange={(e) => setCapDate(e.target.value)} required className={inputCls} />
                  </div>
                  <textarea value={capBody} onChange={(e) => setCapBody(e.target.value)} placeholder="Write to your future self..." rows={3} required className={`${inputCls} resize-none`} />
                  <button type="submit" className={primaryBtnCls}>Seal Time Capsule</button>
                </form>
                <div className="grid sm:grid-cols-2 gap-3">
                  {capsules.map((c) => {
                    const left = daysBetween(c.unlockDate);
                    const unlocked = left <= 0;
                    return (
                      <div key={c.id} className="p-4 rounded-2xl border border-violet-200/70 dark:border-violet-800/60 bg-white dark:bg-[#1E1730] space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-semibold text-[#1E1633] dark:text-white">{c.title}</div>
                            <div className="text-[11px] font-mono tabular-nums text-violet-600 dark:text-violet-300">
                              {unlocked ? `Unlocked on ${c.unlockDate}` : `Locked · opens in ${left} day${left === 1 ? '' : 's'} (${c.unlockDate})`}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const next = capsules.filter((x) => x.id !== c.id);
                              setCapsules(next);
                              saveCapsules(next);
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {unlocked ? (
                          <p className="text-xs text-[#3D315B] dark:text-[#D9CEEF] whitespace-pre-wrap">{c.body}</p>
                        ) : (
                          <div className="p-3 rounded-xl bg-violet-50 dark:bg-[#271F3D] text-xs text-violet-700 dark:text-violet-300 flex items-center gap-2">
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                            Sealed until {c.unlockDate}.
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {capsules.length === 0 && (
                    <p className="text-xs text-slate-500">No capsules sealed yet.</p>
                  )}
                </div>
              </div>
            )}

            {/* 3. MOOD-BASED NOTES */}
            {tab === 'mood' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#1E1633] dark:text-white">Mood-Based Notes</h3>
                  <p className="text-xs text-[#6B5D8E] dark:text-[#B3A5D4]">
                    Tag your notebooks with how you felt while studying and filter by mindset.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMoodFilter('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium ${moodFilter === 'all' ? 'bg-violet-600 text-white' : 'bg-violet-50 dark:bg-[#241C38] text-[#4A3D6B] dark:text-[#C9BFE4]'}`}
                  >
                    All ({docs.length})
                  </button>
                  {MOOD_OPTIONS.map((m) => {
                    const count = docs.filter((d) => moods[d.id] === m.id).length;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMoodFilter(m.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${moodFilter === m.id ? 'ring-2 ring-violet-500' : ''}`}
                        style={{ backgroundColor: m.bg, color: m.color }}
                      >
                        {m.label} · {count}
                      </button>
                    );
                  })}
                </div>
                <div className="space-y-2">
                  {docs
                    .filter((d) => moodFilter === 'all' || moods[d.id] === moodFilter)
                    .map((d) => (
                      <div key={d.id} className="p-3.5 rounded-2xl border border-violet-200/70 dark:border-violet-800/60 bg-white dark:bg-[#1E1730] flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            onOpenDoc(d.id);
                            onClose();
                          }}
                          className="text-left min-w-0"
                        >
                          <div className="text-sm font-semibold text-[#1E1633] dark:text-white truncate">{d.title}</div>
                          <div className="text-[11px] text-[#6B5D8E] dark:text-[#B3A5D4]">{d.folder} · {d.pageCount} pages</div>
                        </button>
                        <div className="flex flex-wrap gap-1">
                          {MOOD_OPTIONS.map((m) => {
                            const active = moods[d.id] === m.id;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  const next = { ...moods };
                                  if (active) delete next[d.id];
                                  else next[d.id] = m.id;
                                  setMoods(next);
                                  saveDocMoods(next);
                                }}
                                className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition-all ${active ? 'ring-2 ring-offset-1 ring-violet-500' : 'opacity-65 hover:opacity-100'}`}
                                style={{ backgroundColor: m.bg, color: m.color }}
                              >
                                {m.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* 4. SMART NOTE LINKING */}
            {tab === 'linking' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#1E1633] dark:text-white">Smart Note Linking</h3>
                  <p className="text-xs text-[#6B5D8E] dark:text-[#B3A5D4]">
                    Automatically discovers related notes across different folders based on shared concepts and tags.
                  </p>
                </div>
                {smartLinks.length === 0 ? (
                  <p className="text-xs text-slate-500">Add more text, tags, or bookmarks across your notebooks to discover automatic links.</p>
                ) : (
                  <div className="space-y-2.5">
                    {smartLinks.map((lk, idx) => (
                      <div key={idx} className="p-4 rounded-2xl border border-violet-200/70 dark:border-violet-800/60 bg-white dark:bg-[#1E1730] space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                          <button type="button" onClick={() => { onOpenDoc(lk.a.id); onClose(); }} className="text-violet-700 dark:text-violet-300 hover:underline">
                            {lk.a.title}
                          </button>
                          <Link2 className="w-3.5 h-3.5 text-violet-400" />
                          <button type="button" onClick={() => { onOpenDoc(lk.b.id); onClose(); }} className="text-violet-700 dark:text-violet-300 hover:underline">
                            {lk.b.title}
                          </button>
                        </div>
                        <div className="text-[11px] text-[#6B5D8E] dark:text-[#B3A5D4]">
                          {lk.crossFolder ? `Cross-folder link (${lk.a.folder} ↔ ${lk.b.folder})` : `Same folder (${lk.a.folder})`} · Shared: {lk.sharedKeywords.join(', ')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 5. MEMORY TIMELINE */}
            {tab === 'timeline' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#1E1633] dark:text-white">Memory Timeline</h3>
                  <p className="text-xs text-[#6B5D8E] dark:text-[#B3A5D4]">
                    Chronological journey of your notebooks, bookmarks, capsules, and weather moments.
                  </p>
                </div>
                <div className="space-y-3 relative pl-5 border-l border-violet-200 dark:border-violet-800">
                  {timelineItems.map((it, idx) => (
                    <div key={idx} className="relative">
                      <span className="w-2.5 h-2.5 rounded-full bg-violet-500 absolute -left-[25px] top-2 ring-4 ring-white dark:ring-[#171226]" />
                      <div className="p-3.5 rounded-2xl border border-violet-200/70 dark:border-violet-800/60 bg-white dark:bg-[#1E1730] flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-mono tabular-nums text-violet-600 dark:text-violet-300">
                            {new Date(it.ts).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} · {it.kind}
                          </div>
                          <div className="text-sm font-semibold text-[#1E1633] dark:text-white truncate">{it.title}</div>
                          <div className="text-xs text-[#6B5D8E] dark:text-[#B3A5D4] truncate">{it.sub}</div>
                        </div>
                        {it.docId && (
                          <button
                            type="button"
                            onClick={() => {
                              onOpenDoc(it.docId!, it.page);
                              onClose();
                            }}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 hover:bg-violet-100 shrink-0"
                          >
                            Open
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 6. NOTE EXPIRY REMINDER */}
            {tab === 'expiry' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#1E1633] dark:text-white">Note Expiry Reminders</h3>
                  <p className="text-xs text-[#6B5D8E] dark:text-[#B3A5D4]">
                    Keep temporary notes clean with automatic countdown alerts before expiry.
                  </p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!expTitle.trim()) return;
                    const next: ExpiryReminderNote[] = [
                      {
                        id: `exp_${Date.now()}`,
                        title: expTitle.trim(),
                        body: expBody.trim(),
                        expiresAt: expDate,
                        createdAt: Date.now(),
                      },
                      ...expiryList,
                    ];
                    setExpiryList(next);
                    saveExpiryNotes(next);
                    setExpTitle('');
                    setExpBody('');
                  }}
                  className="p-4 rounded-2xl bg-violet-50/70 dark:bg-[#201834] border border-violet-200/70 dark:border-violet-800/60 space-y-2.5"
                >
                  <div className="grid sm:grid-cols-[1fr_170px] gap-2">
                    <input value={expTitle} onChange={(e) => setExpTitle(e.target.value)} placeholder="Temporary note title" required className={inputCls} />
                    <input type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} required className={inputCls} />
                  </div>
                  <textarea value={expBody} onChange={(e) => setExpBody(e.target.value)} placeholder="Details (e.g. exam hall ticket, temporary revision sheet)..." rows={2} className={`${inputCls} resize-none`} />
                  <button type="submit" className={primaryBtnCls}>Set Expiry Reminder</button>
                </form>
                <div className="space-y-2">
                  {expiryList.map((item) => {
                    const left = daysBetween(item.expiresAt);
                    const statusLabel = left < 0 ? `Expired ${Math.abs(left)}d ago` : left === 0 ? 'Expires today' : `Expires in ${left}d`;
                    return (
                      <div key={item.id} className="p-3.5 rounded-2xl border border-violet-200/70 dark:border-violet-800/60 bg-white dark:bg-[#1E1730] flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="text-sm font-semibold text-[#1E1633] dark:text-white">{item.title}</div>
                          {item.body && <p className="text-xs text-[#5B4D7C] dark:text-[#C5B8E3]">{item.body}</p>}
                          <div className={`text-[11px] font-mono tabular-nums font-medium ${left <= 1 ? 'text-rose-600 dark:text-rose-400' : left <= 3 ? 'text-amber-600 dark:text-amber-400' : 'text-violet-600 dark:text-violet-300'}`}>
                            {statusLabel} · {item.expiresAt}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const next = expiryList.filter((x) => x.id !== item.id);
                            setExpiryList(next);
                            saveExpiryNotes(next);
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                  {expiryList.length === 0 && <p className="text-xs text-slate-500">No expiring notes added.</p>}
                </div>
              </div>
            )}

            {/* 7. RANDOM NOTE REVIVAL */}
            {tab === 'revival' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-[#1E1633] dark:text-white">Random Note Revival</h3>
                    <p className="text-xs text-[#6B5D8E] dark:text-[#B3A5D4]">
                      Rediscover forgotten thoughts, bookmarks, and ideas from your archive.
                    </p>
                  </div>
                  <button type="button" onClick={() => setRevivalSeed((s) => s + 1)} className={`${primaryBtnCls} flex items-center gap-1.5`}>
                    <Shuffle className="w-3.5 h-3.5" />
                    Revive Another
                  </button>
                </div>
                {revivalCandidate ? (
                  <div className="p-6 rounded-2xl bg-gradient-to-br from-[#F4EEFE] via-white to-[#EFE8FC] dark:from-[#261D3E] dark:via-[#1C152F] dark:to-[#271C42] border border-violet-200 dark:border-violet-800 space-y-3 shadow-sm">
                    <div className="text-xs font-mono text-violet-600 dark:text-violet-300">{revivalCandidate.meta}</div>
                    <h4 className="text-lg font-bold text-[#1E1633] dark:text-white font-serif">{revivalCandidate.title}</h4>
                    <p className="text-sm text-[#4A3D6B] dark:text-[#D5C9EE] leading-relaxed whitespace-pre-wrap">{revivalCandidate.body}</p>
                    {revivalCandidate.docId && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenDoc(revivalCandidate.docId!, revivalCandidate.page);
                          onClose();
                        }}
                        className="px-4 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-[#2F244A] border border-violet-200 dark:border-violet-700 text-violet-700 dark:text-violet-200 hover:bg-violet-50"
                      >
                        Open Note
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">Add a notebook or bookmark to revive ideas.</p>
                )}
              </div>
            )}

            {/* 8. VOICE-TO-VISUAL NOTES */}
            {tab === 'voice' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#1E1633] dark:text-white">Voice-to-Visual Notes</h3>
                  <p className="text-xs text-[#6B5D8E] dark:text-[#B3A5D4]">
                    Dictate or paste a spoken thought and turn it into a structured visual flow diagram.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-violet-50/70 dark:bg-[#201834] border border-violet-200/70 dark:border-violet-800/60 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <input value={voiceTitle} onChange={(e) => setVoiceTitle(e.target.value)} placeholder="Diagram title" className={`${inputCls} flex-1 min-w-[180px]`} />
                    <button
                      type="button"
                      onClick={toggleVoiceRecording}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                        recording ? 'bg-rose-600 text-white' : 'bg-white dark:bg-[#2B2242] border border-violet-200 dark:border-violet-700 text-violet-700 dark:text-violet-200'
                      }`}
                    >
                      {recording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                      {recording ? 'Stop' : 'Record Voice'}
                    </button>
                  </div>
                  {voiceNotice && <div className="text-[11px] text-violet-700 dark:text-violet-300">{voiceNotice}</div>}
                  <textarea
                    value={voiceDraft}
                    onChange={(e) => setVoiceDraft(e.target.value)}
                    placeholder="First define revenue. Then check performance obligation. Next calculate transaction price. Finally recognize over time..."
                    rows={3}
                    className={`${inputCls} resize-none`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const nodes = transcriptToVisualNodes(voiceDraft);
                      if (nodes.length === 0) return;
                      const entry: VoiceVisualNote = {
                        id: `vv_${Date.now()}`,
                        title: voiceTitle.trim() || 'Voice Summary',
                        transcript: voiceDraft.trim(),
                        nodes,
                        createdAt: Date.now(),
                      };
                      const next = [entry, ...voiceNotes];
                      setVoiceNotes(next);
                      saveVoiceVisuals(next);
                      setVoiceTitle('');
                      setVoiceDraft('');
                    }}
                    className={primaryBtnCls}
                  >
                    Generate Visual Diagram
                  </button>
                </div>
                <div className="space-y-3">
                  {voiceNotes.map((vn) => (
                    <div key={vn.id} className="p-4 rounded-2xl border border-violet-200/70 dark:border-violet-800/60 bg-white dark:bg-[#1E1730] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-sm font-semibold text-[#1E1633] dark:text-white">{vn.title}</div>
                        <button
                          type="button"
                          onClick={() => {
                            const next = voiceNotes.filter((x) => x.id !== vn.id);
                            setVoiceNotes(next);
                            saveVoiceVisuals(next);
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {vn.nodes.map((node, i) => (
                          <React.Fragment key={i}>
                            <div className="px-3 py-2 rounded-xl bg-gradient-to-br from-violet-100 to-purple-50 dark:from-[#2C2147] dark:to-[#22183A] border border-violet-200 dark:border-violet-700 text-xs font-medium text-[#2A1E47] dark:text-[#EAE3FA]">
                              <span className="font-mono text-[10px] text-violet-600 dark:text-violet-300 mr-1.5">{i + 1}.</span>
                              {node}
                            </div>
                            {i < vn.nodes.length - 1 && (
                              <span className="text-violet-400 font-bold">→</span>
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 9. SECRET NOTES (SHA-256 PIN LOCK) */}
            {tab === 'secret' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#1E1633] dark:text-white">Secret Vault</h3>
                    <p className="text-xs text-[#6B5D8E] dark:text-[#B3A5D4]">
                      Private notes protected behind a local SHA-256 passcode lock.
                    </p>
                  </div>
                  {vaultUnlocked && (
                    <button
                      type="button"
                      onClick={() => setVaultUnlocked(false)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-violet-200 dark:border-violet-700 flex items-center gap-1.5"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      Lock Vault
                    </button>
                  )}
                </div>

                {!vaultUnlocked ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (pinDraft.trim().length < 4) {
                        setPinError('Use at least 4 characters for your passcode.');
                        return;
                      }
                      if (!pinConfigured) {
                        await setSecretPin(pinDraft);
                        setPinConfigured(true);
                        setVaultUnlocked(true);
                        setPinDraft('');
                        setPinError('');
                      } else {
                        const ok = await verifySecretPin(pinDraft);
                        if (ok) {
                          setVaultUnlocked(true);
                          setPinDraft('');
                          setPinError('');
                        } else {
                          setPinError('Incorrect passcode.');
                        }
                      }
                    }}
                    className="max-w-sm mx-auto p-6 rounded-2xl bg-violet-50/70 dark:bg-[#201834] border border-violet-200 dark:border-violet-800 space-y-3 text-center"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-violet-600 text-white mx-auto flex items-center justify-center">
                      <ShieldCheck className="w-6 h-6" />
                    </div>
                    <div className="font-semibold text-sm text-[#1E1633] dark:text-white">
                      {pinConfigured ? 'Enter passcode to unlock' : 'Create a vault passcode'}
                    </div>
                    <input
                      type="password"
                      value={pinDraft}
                      onChange={(e) => setPinDraft(e.target.value)}
                      placeholder="4+ digit PIN or password"
                      className={`${inputCls} text-center tracking-widest`}
                    />
                    {pinError && <div className="text-xs text-rose-600 dark:text-rose-400">{pinError}</div>}
                    <button type="submit" className={`${primaryBtnCls} w-full flex items-center justify-center gap-1.5`}>
                      <Unlock className="w-3.5 h-3.5" />
                      {pinConfigured ? 'Unlock' : 'Set Passcode & Open'}
                    </button>
                  </form>
                ) : (
                  <div className="space-y-4">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!secTitle.trim() || !secBody.trim()) return;
                        const next: SecretNote[] = [
                          { id: `sec_${Date.now()}`, title: secTitle.trim(), body: secBody.trim(), updatedAt: Date.now() },
                          ...secrets,
                        ];
                        setSecrets(next);
                        saveSecretNotes(next);
                        setSecTitle('');
                        setSecBody('');
                      }}
                      className="p-4 rounded-2xl bg-violet-50/70 dark:bg-[#201834] border border-violet-200/70 dark:border-violet-800/60 space-y-2.5"
                    >
                      <input value={secTitle} onChange={(e) => setSecTitle(e.target.value)} placeholder="Private note title" required className={inputCls} />
                      <textarea value={secBody} onChange={(e) => setSecBody(e.target.value)} placeholder="Confidential content..." rows={3} required className={`${inputCls} resize-none`} />
                      <button type="submit" className={primaryBtnCls}>Save to Vault</button>
                    </form>
                    <div className="space-y-2">
                      {secrets.map((s) => (
                        <div key={s.id} className="p-4 rounded-2xl border border-violet-200/70 dark:border-violet-800/60 bg-white dark:bg-[#1E1730] space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-sm font-semibold text-[#1E1633] dark:text-white">{s.title}</div>
                            <button
                              type="button"
                              onClick={() => {
                                const next = secrets.filter((x) => x.id !== s.id);
                                setSecrets(next);
                                saveSecretNotes(next);
                              }}
                              className="p-1 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <p className="text-xs text-[#3D315B] dark:text-[#D9CEEF] whitespace-pre-wrap">{s.body}</p>
                        </div>
                      ))}
                      {secrets.length === 0 && <p className="text-xs text-slate-500">Your vault is empty.</p>}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 10. IDEA PARKING LOT */}
            {tab === 'parking' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#1E1633] dark:text-white">Idea Parking Lot</h3>
                  <p className="text-xs text-[#6B5D8E] dark:text-[#B3A5D4]">
                    Park half-baked ideas quickly and promote them whenever you are ready.
                  </p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!parkText.trim()) return;
                    const next: ParkedIdea[] = [
                      {
                        id: `pk_${Date.now()}`,
                        text: parkText.trim(),
                        tag: parkTag.trim() || 'Idea',
                        status: 'parked',
                        createdAt: Date.now(),
                      },
                      ...parked,
                    ];
                    setParked(next);
                    saveParkedIdeas(next);
                    setParkText('');
                  }}
                  className="flex flex-wrap gap-2"
                >
                  <input value={parkText} onChange={(e) => setParkText(e.target.value)} placeholder="Park an unfinished thought..." required className={`${inputCls} flex-1 min-w-[200px]`} />
                  <input value={parkTag} onChange={(e) => setParkTag(e.target.value)} placeholder="Tag" className={`${inputCls} w-28`} />
                  <button type="submit" className={primaryBtnCls}>Park</button>
                </form>
                <div className="space-y-2">
                  {parked.map((p) => (
                    <div key={p.id} className="p-3.5 rounded-2xl border border-violet-200/70 dark:border-violet-800/60 bg-white dark:bg-[#1E1730] flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-[#1E1633] dark:text-white">{p.text}</div>
                        <div className="text-[11px] text-violet-600 dark:text-violet-300 mt-0.5">{p.tag} · {p.status}</div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {(['parked', 'developing', 'promoted'] as ParkedIdea['status'][]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => {
                              const next = parked.map((x) => (x.id === p.id ? { ...x, status: st } : x));
                              setParked(next);
                              saveParkedIdeas(next);
                            }}
                            className={`px-2 py-1 rounded-lg text-[10px] font-medium capitalize ${
                              p.status === st ? 'bg-violet-600 text-white' : 'bg-violet-50 dark:bg-[#271F3D] text-[#5B4D7C] dark:text-[#C9BFE4]'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            const next = parked.filter((x) => x.id !== p.id);
                            setParked(next);
                            saveParkedIdeas(next);
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {parked.length === 0 && <p className="text-xs text-slate-500">Nothing parked yet.</p>}
                </div>
              </div>
            )}

            {/* 11. NOTE WEATHER */}
            {tab === 'weather' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#1E1633] dark:text-white">Note Weather</h3>
                  <p className="text-xs text-[#6B5D8E] dark:text-[#B3A5D4]">
                    Capture a live weather snapshot from your current location when saving a note.
                  </p>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!wTitle.trim()) return;
                    setWBusy(true);
                    setWErr('');
                    try {
                      const wx = await fetchCurrentWeather();
                      const next: WeatherNote[] = [
                        {
                          id: `wx_${Date.now()}`,
                          title: wTitle.trim(),
                          body: wBody.trim(),
                          ...wx,
                          createdAt: Date.now(),
                        },
                        ...weatherNotes,
                      ];
                      setWeatherNotes(next);
                      saveWeatherNotes(next);
                      setWTitle('');
                      setWBody('');
                    } catch (err) {
                      setWErr(err instanceof Error ? err.message : 'Could not fetch weather.');
                    } finally {
                      setWBusy(false);
                    }
                  }}
                  className="p-4 rounded-2xl bg-violet-50/70 dark:bg-[#201834] border border-violet-200/70 dark:border-violet-800/60 space-y-2.5"
                >
                  <input value={wTitle} onChange={(e) => setWTitle(e.target.value)} placeholder="Moment / note title" required className={inputCls} />
                  <textarea value={wBody} onChange={(e) => setWBody(e.target.value)} placeholder="What are you working on right now?" rows={2} className={`${inputCls} resize-none`} />
                  {wErr && <div className="text-xs text-rose-600 dark:text-rose-400">{wErr}</div>}
                  <button type="submit" disabled={wBusy} className={`${primaryBtnCls} disabled:opacity-60`}>
                    {wBusy ? 'Capturing live weather...' : 'Save Note with Live Weather'}
                  </button>
                </form>
                <div className="grid sm:grid-cols-2 gap-3">
                  {weatherNotes.map((w) => (
                    <div key={w.id} className="p-4 rounded-2xl border border-violet-200/70 dark:border-violet-800/60 bg-white dark:bg-[#1E1730] space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-[#1E1633] dark:text-white">{w.title}</div>
                          <div className="text-xs font-mono text-violet-600 dark:text-violet-300">
                            {w.tempC}°C · {w.condition}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const next = weatherNotes.filter((x) => x.id !== w.id);
                            setWeatherNotes(next);
                            saveWeatherNotes(next);
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {w.body && <p className="text-xs text-[#4A3D6B] dark:text-[#D5C9EE]">{w.body}</p>}
                      <div className="text-[10px] text-slate-400 font-mono">
                        {new Date(w.createdAt).toLocaleString()} · {w.locationLabel}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 13. NOTE RELATIONSHIP GRAPH */}
            {tab === 'graph' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#1E1633] dark:text-white">Note Relationship Graph</h3>
                  <p className="text-xs text-[#6B5D8E] dark:text-[#B3A5D4]">
                    Visual network connecting notebooks, folders, and shared study topics. Click any note node to open it.
                  </p>
                </div>
                <div className="rounded-2xl border border-violet-200/80 dark:border-violet-800/70 bg-gradient-to-br from-[#FBF9FF] to-[#F1EBFC] dark:from-[#1D162F] dark:to-[#150F24] p-3 overflow-x-auto">
                  <svg viewBox="0 0 620 380" className="w-full min-w-[460px] h-[360px]">
                    {graph.edges.map((e, i) => {
                      const from = graph.nodes.find((n) => n.id === e.from);
                      const to = graph.nodes.find((n) => n.id === e.to);
                      if (!from || !to) return null;
                      const hi = hoveredNodeId === e.from || hoveredNodeId === e.to;
                      return (
                        <line
                          key={i}
                          x1={from.x}
                          y1={from.y}
                          x2={to.x}
                          y2={to.y}
                          stroke={e.kind === 'topic' ? '#9333EA' : '#B396E6'}
                          strokeWidth={hi ? 2.5 : e.kind === 'topic' ? 1.8 : 1.1}
                          strokeDasharray={e.kind === 'topic' ? '4 4' : undefined}
                          opacity={hoveredNodeId && !hi ? 0.2 : 0.85}
                        />
                      );
                    })}
                    {graph.nodes.map((n) => {
                      const isFolder = n.kind === 'folder';
                      return (
                        <g
                          key={n.id}
                          onMouseEnter={() => setHoveredNodeId(n.id)}
                          onMouseLeave={() => setHoveredNodeId(null)}
                          onClick={() => {
                            if (n.docId) {
                              onOpenDoc(n.docId);
                              onClose();
                            }
                          }}
                          className={n.docId ? 'cursor-pointer' : ''}
                        >
                          <circle
                            cx={n.x}
                            cy={n.y}
                            r={isFolder ? 24 : 18}
                            fill={isFolder ? '#5B21B6' : '#8B5CF6'}
                            opacity={hoveredNodeId && hoveredNodeId !== n.id ? 0.5 : 1}
                          />
                          <text
                            x={n.x}
                            y={n.y + (isFolder ? 36 : 30)}
                            textAnchor="middle"
                            className="text-[9.5px] fill-[#2B2046] dark:fill-[#EAE3FA] font-medium"
                          >
                            {n.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>
            )}

            {/* 14. INCOMPLETE THOUGHT DETECTOR */}
            {tab === 'incomplete' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#1E1633] dark:text-white">Incomplete Thought Detector</h3>
                  <p className="text-xs text-[#6B5D8E] dark:text-[#B3A5D4]">
                    Scans your notebooks and parking lot for TODOs, trailing ellipses, questions, and unfinished fragments.
                  </p>
                </div>
                {incompleteHits.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    No unfinished thoughts detected right now.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {incompleteHits.map((h) => (
                      <div key={h.id} className="p-3.5 rounded-2xl border border-violet-200/70 dark:border-violet-800/60 bg-white dark:bg-[#1E1730] flex items-center justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                            {h.reason} · {h.source}
                          </div>
                          <div className="text-xs text-[#1E1633] dark:text-white truncate">{h.snippet}</div>
                        </div>
                        {h.docId && (
                          <button
                            type="button"
                            onClick={() => {
                              onOpenDoc(h.docId!, h.pageNumber);
                              onClose();
                            }}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 shrink-0"
                          >
                            Finish
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 15. NOTE-TO-QUIZ GENERATOR */}
            {tab === 'quiz' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-[#1E1633] dark:text-white">Note-to-Quiz Generator</h3>
                    <p className="text-xs text-[#6B5D8E] dark:text-[#B3A5D4]">
                      Practice with questions built directly from your flashcards, bookmarks, and typed notes.
                    </p>
                  </div>
                  <select
                    value={selectedDocId}
                    onChange={(e) => {
                      setSelectedDocId(e.target.value);
                      setQuizAnswers({});
                    }}
                    className="px-3 py-2 rounded-xl text-xs bg-violet-50 dark:bg-[#231B38] border border-violet-200 dark:border-violet-800 font-medium"
                  >
                    {docs.map((d) => (
                      <option key={d.id} value={d.id}>{d.title}</option>
                    ))}
                  </select>
                </div>

                {quizSavedMsg && (
                  <div className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
                    {quizSavedMsg}
                  </div>
                )}

                {quizQuestions.length === 0 ? (
                  <p className="text-xs text-slate-500">Add a few text notes, bookmark notes, or flashcards to this document to generate quiz questions.</p>
                ) : (
                  <div className="space-y-3">
                    <div className="text-xs font-mono tabular-nums text-violet-700 dark:text-violet-300 font-semibold">
                      Score: {quizScore} / {quizQuestions.length}
                    </div>
                    {quizQuestions.map((q, idx) => {
                      const picked = quizAnswers[q.id];
                      return (
                        <div key={q.id} className="p-4 rounded-2xl border border-violet-200/70 dark:border-violet-800/60 bg-white dark:bg-[#1E1730] space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="text-xs font-semibold text-[#1E1633] dark:text-white leading-relaxed">
                              {idx + 1}. {q.prompt}
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!currentDoc) return;
                                const fc: Flashcard = {
                                  id: `fc_qz_${Date.now()}`,
                                  docId: currentDoc.id,
                                  pageNumber: currentDoc.lastPage || 1,
                                  front: q.prompt,
                                  back: q.answer,
                                  intervalDays: 1,
                                  ease: 2.5,
                                  dueAt: Date.now(),
                                  reviews: 0,
                                  createdAt: Date.now(),
                                };
                                await saveFlashcard(fc);
                                onFlashcardCreated?.(fc);
                                setQuizSavedMsg('Saved question to flashcards.');
                                window.setTimeout(() => setQuizSavedMsg(''), 2000);
                              }}
                              className="text-[11px] font-medium text-violet-600 dark:text-violet-300 hover:underline shrink-0"
                            >
                              + Card
                            </button>
                          </div>
                          <div className="grid sm:grid-cols-2 gap-1.5">
                            {q.options.map((opt) => {
                              const isPicked = picked === opt;
                              const isRight = opt === q.answer;
                              const cls = !picked
                                ? 'bg-violet-50/60 dark:bg-[#261D3D] hover:bg-violet-100/80 border-violet-200/70 dark:border-violet-800/60 text-[#2E224A] dark:text-[#EAE3FA]'
                                : isRight
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 text-emerald-800 dark:text-emerald-200'
                                : isPicked
                                ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-400 text-rose-800 dark:text-rose-200'
                                : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400';
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                                  className={`px-3 py-2 rounded-xl border text-left text-xs transition-colors ${cls}`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* BONUS: IDEA EVOLUTION TRACKER */}
            {tab === 'evolution' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#1E1633] dark:text-white flex items-center gap-2">
                    <GitBranch className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                    Idea Evolution Tracker
                  </h3>
                  <p className="text-xs text-[#6B5D8E] dark:text-[#B3A5D4]">
                    Save versions of an idea from first draft to latest revision and inspect word-by-word changes.
                  </p>
                </div>

                {/* Create new idea */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!evoTitle.trim() || !evoText.trim()) return;
                    const created: IdeaEvolution = {
                      id: `ev_${Date.now()}`,
                      title: evoTitle.trim(),
                      drafts: [{ id: `d_${Date.now()}`, version: 1, text: evoText.trim(), note: 'Initial draft', createdAt: Date.now() }],
                      updatedAt: Date.now(),
                    };
                    const next = [created, ...evolutions];
                    setEvolutions(next);
                    saveEvolutions(next);
                    setActiveEvoId(created.id);
                    setEvoTitle('');
                    setEvoText('');
                    setEvoDraftText(created.drafts[0].text);
                  }}
                  className="p-4 rounded-2xl bg-violet-50/70 dark:bg-[#201834] border border-violet-200/70 dark:border-violet-800/60 space-y-2.5"
                >
                  <input value={evoTitle} onChange={(e) => setEvoTitle(e.target.value)} placeholder="New idea title (e.g. Audit Thesis / Business Concept)" required className={inputCls} />
                  <textarea value={evoText} onChange={(e) => setEvoText(e.target.value)} placeholder="Write draft v1..." rows={2} required className={`${inputCls} resize-none`} />
                  <button type="submit" className={primaryBtnCls}>Start Tracking Idea</button>
                </form>

                {evolutions.length > 0 && activeEvo && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-1.5">
                      {evolutions.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => {
                            setActiveEvoId(ev.id);
                            setEvoDraftText(ev.drafts[ev.drafts.length - 1]?.text || '');
                            setCompareFrom(0);
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-medium ${activeEvo.id === ev.id ? 'bg-violet-600 text-white' : 'bg-violet-50 dark:bg-[#241C38] text-[#4A3D6B] dark:text-[#C9BFE4]'}`}
                        >
                          {ev.title} (v{ev.drafts.length})
                        </button>
                      ))}
                    </div>

                    {/* Add new version */}
                    <div className="p-4 rounded-2xl border border-violet-200/70 dark:border-violet-800/60 bg-white dark:bg-[#1E1730] space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#1E1633] dark:text-white">
                          Save Draft v{activeEvo.drafts.length + 1} for &ldquo;{activeEvo.title}&rdquo;
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = evolutions.filter((x) => x.id !== activeEvo.id);
                            setEvolutions(next);
                            saveEvolutions(next);
                            setActiveEvoId(next[0]?.id || '');
                          }}
                          className="text-[11px] text-rose-600 hover:underline"
                        >
                          Delete Idea
                        </button>
                      </div>
                      <textarea
                        value={evoDraftText || activeEvo.drafts[activeEvo.drafts.length - 1]?.text || ''}
                        onChange={(e) => setEvoDraftText(e.target.value)}
                        rows={3}
                        className={`${inputCls} resize-none`}
                      />
                      <div className="flex flex-wrap gap-2">
                        <input value={evoDraftNote} onChange={(e) => setEvoDraftNote(e.target.value)} placeholder="What changed? (optional)" className={`${inputCls} flex-1 min-w-[180px]`} />
                        <button
                          type="button"
                          onClick={() => {
                            const body = evoDraftText.trim();
                            if (!body) return;
                            const next = evolutions.map((ev) =>
                              ev.id === activeEvo.id
                                ? {
                                    ...ev,
                                    drafts: [
                                      ...ev.drafts,
                                      {
                                        id: `d_${Date.now()}`,
                                        version: ev.drafts.length + 1,
                                        text: body,
                                        note: evoDraftNote.trim() || undefined,
                                        createdAt: Date.now(),
                                      },
                                    ],
                                    updatedAt: Date.now(),
                                  }
                                : ev
                            );
                            setEvolutions(next);
                            saveEvolutions(next);
                            setEvoDraftNote('');
                          }}
                          className={`${primaryBtnCls} flex items-center gap-1`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Commit v{activeEvo.drafts.length + 1}
                        </button>
                      </div>
                    </div>

                    {/* Visual Word Diff */}
                    {activeEvo.drafts.length >= 2 && (
                      <div className="p-4 rounded-2xl border border-violet-200/70 dark:border-violet-800/60 bg-[#FAF8FE] dark:bg-[#1C152F] space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#1E1633] dark:text-white">
                            Changes from v{activeEvo.drafts[Math.min(compareFrom, activeEvo.drafts.length - 2)].version} → v{activeEvo.drafts[activeEvo.drafts.length - 1].version}
                          </span>
                          <select
                            value={compareFrom}
                            onChange={(e) => setCompareFrom(Number(e.target.value))}
                            className="px-2 py-1 rounded-lg bg-white dark:bg-[#261D3D] border border-violet-200 dark:border-violet-700 text-[11px]"
                          >
                            {activeEvo.drafts.slice(0, -1).map((d, i) => (
                              <option key={d.id} value={i}>Compare from v{d.version}</option>
                            ))}
                          </select>
                        </div>
                        <p className="text-xs leading-relaxed">
                          {diffWords(
                            activeEvo.drafts[Math.min(compareFrom, activeEvo.drafts.length - 2)].text,
                            activeEvo.drafts[activeEvo.drafts.length - 1].text
                          ).map((tok, idx) => (
                            <span
                              key={idx}
                              className={
                                tok.kind === 'added'
                                  ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 px-0.5 rounded mr-1'
                                  : tok.kind === 'removed'
                                  ? 'bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300 line-through px-0.5 rounded mr-1'
                                  : 'text-[#3D315B] dark:text-[#D9CEEF] mr-1'
                              }
                            >
                              {tok.word}
                            </span>
                          ))}
                        </p>
                      </div>
                    )}

                    {/* Draft History */}
                    <div className="space-y-1.5">
                      {[...activeEvo.drafts].reverse().map((d) => (
                        <div key={d.id} className="px-3.5 py-2.5 rounded-xl border border-violet-100 dark:border-violet-900/60 bg-white dark:bg-[#1E1730] text-xs space-y-0.5">
                          <div className="font-mono text-[10px] text-violet-600 dark:text-violet-300">
                            v{d.version} · {new Date(d.createdAt).toLocaleString()}{d.note ? ` · ${d.note}` : ''}
                          </div>
                          <div className="text-[#3D315B] dark:text-[#D9CEEF]">{d.text}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
