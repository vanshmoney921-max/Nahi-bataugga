import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark as BookmarkIcon,
  Check,
  Clock,
  FileText,
  Layers,
  Mic,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { AudioRecording, Bookmark, Flashcard, FolioDocument } from '../types/folio';
import {
  deleteBookmark,
  deleteFlashcard,
  deleteRecording,
  getBlob,
  saveBlob,
  saveBookmark,
  saveFlashcard,
  saveRecording,
} from '../db/storage';

export type StudyDrawerTab = 'bookmarks' | 'flashcards' | 'audio' | 'scratchpad' | 'timer';

interface StudyDrawerProps {
  open: boolean;
  tab: StudyDrawerTab;
  onTabChange: (t: StudyDrawerTab) => void;
  onClose: () => void;
  doc: FolioDocument;
  currentPage: number;
  bookmarks: Bookmark[];
  flashcards: Flashcard[];
  recordings: AudioRecording[];
  onBookmarksChange: (next: Bookmark[]) => void;
  onFlashcardsChange: (next: Flashcard[]) => void;
  onRecordingsChange: (next: AudioRecording[]) => void;
  onJumpToPage: (pageNum: number) => void;
  onUpdateScratchpad: (text: string) => void;
}

export const StudyDrawer: React.FC<StudyDrawerProps> = ({
  open,
  tab,
  onTabChange,
  onClose,
  doc,
  currentPage,
  bookmarks,
  flashcards,
  recordings,
  onBookmarksChange,
  onFlashcardsChange,
  onRecordingsChange,
  onJumpToPage,
  onUpdateScratchpad,
}) => {
  // Bookmark form & inline editing
  const [bmLabel, setBmLabel] = useState('');
  const [bmNote, setBmNote] = useState('');
  const [bmColor, setBmColor] = useState('#2563EB');
  const [editingBmId, setEditingBmId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editColor, setEditColor] = useState('#2563EB');

  // Flashcard form & review
  const [fcFront, setFcFront] = useState('');
  const [fcBack, setFcBack] = useState('');
  const [showBulkFc, setShowBulkFc] = useState(false);
  const [bulkFcText, setBulkFcText] = useState('');
  const [reviewIdx, setReviewIdx] = useState<number | null>(null);
  const [flipped, setFlipped] = useState(false);

  // Audio recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [recError, setRecError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recMarkersRef = useRef<Array<{ timeSec: number; pageNumber: number; label: string }>>([]);
  const recIntervalRef = useRef<number | null>(null);

  // Focus Timer (Pomodoro)
  const [timerMin, setTimerMin] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    return () => {
      if (recIntervalRef.current) window.clearInterval(recIntervalRef.current);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  if (!open) return null;

  const addBookmark = async () => {
    const bm: Bookmark = {
      id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      docId: doc.id,
      pageNumber: currentPage,
      label: bmLabel.trim() || `Page ${currentPage.toLocaleString()}`,
      note: bmNote.trim() || undefined,
      color: bmColor,
      createdAt: Date.now(),
    };
    await saveBookmark(bm);
    onBookmarksChange([...bookmarks, bm].sort((a, b) => a.pageNumber - b.pageNumber));
    setBmLabel('');
    setBmNote('');
  };

  const startEditBookmark = (b: Bookmark) => {
    setEditingBmId(b.id);
    setEditLabel(b.label);
    setEditNote(b.note || '');
    setEditColor(b.color);
  };

  const commitEditBookmark = async (b: Bookmark) => {
    const updated: Bookmark = {
      ...b,
      label: editLabel.trim() || `Page ${b.pageNumber.toLocaleString()}`,
      note: editNote.trim() || undefined,
      color: editColor,
    };
    await saveBookmark(updated);
    onBookmarksChange(bookmarks.map((item) => (item.id === b.id ? updated : item)));
    setEditingBmId(null);
  };

  const removeBookmark = async (id: string) => {
    await deleteBookmark(id);
    if (editingBmId === id) setEditingBmId(null);
    onBookmarksChange(bookmarks.filter((b) => b.id !== id));
  };

  const addFlashcard = async () => {
    if (!fcFront.trim() || !fcBack.trim()) return;
    const card: Flashcard = {
      id: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      docId: doc.id,
      pageNumber: currentPage,
      front: fcFront.trim(),
      back: fcBack.trim(),
      intervalDays: 1,
      ease: 2.5,
      dueAt: Date.now(),
      reviews: 0,
      createdAt: Date.now(),
    };
    await saveFlashcard(card);
    onFlashcardsChange([...flashcards, card]);
    setFcFront('');
    setFcBack('');
  };

  const rateCard = async (card: Flashcard, quality: 'again' | 'hard' | 'good' | 'easy') => {
    const mult = quality === 'again' ? 0.2 : quality === 'hard' ? 1.2 : quality === 'good' ? 2.0 : 3.2;
    const nextInterval = quality === 'again' ? 0.01 : Math.max(1, Math.round(card.intervalDays * mult));
    const updated: Flashcard = {
      ...card,
      intervalDays: nextInterval,
      ease: Math.max(1.3, card.ease + (quality === 'easy' ? 0.15 : quality === 'again' ? -0.2 : 0)),
      dueAt: Date.now() + nextInterval * 86400000,
      reviews: card.reviews + 1,
    };
    await saveFlashcard(updated);
    onFlashcardsChange(flashcards.map((c) => (c.id === card.id ? updated : c)));
    setFlipped(false);
    setReviewIdx((idx) => (idx === null ? null : idx + 1 >= flashcards.length ? null : idx + 1));
  };

  const removeCard = async (id: string) => {
    await deleteFlashcard(id);
    onFlashcardsChange(flashcards.filter((c) => c.id !== id));
  };

  const startRecording = async () => {
    setRecError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setRecError('Audio recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      recMarkersRef.current = [{ timeSec: 0, pageNumber: currentPage, label: `Start p.${currentPage}` }];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const blobId = `aud_${Date.now()}`;
        await saveBlob(blobId, blob);
        const entry: AudioRecording = {
          id: `rec_${Date.now()}`,
          docId: doc.id,
          blobId,
          title: `Lecture — Page ${currentPage.toLocaleString()}`,
          durationSec: recSec,
          pageNumber: currentPage,
          markers: recMarkersRef.current,
          createdAt: Date.now(),
        };
        await saveRecording(entry);
        onRecordingsChange([entry, ...recordings]);
        setRecSec(0);
      };
      mediaRecRef.current = rec;
      rec.start();
      setIsRecording(true);
      setRecSec(0);
      recIntervalRef.current = window.setInterval(() => {
        setRecSec((s) => s + 1);
      }, 1000);
    } catch {
      setRecError('Microphone access was denied. Enable mic permissions to record lectures.');
    }
  };

  const addRecMarker = () => {
    recMarkersRef.current.push({
      timeSec: recSec,
      pageNumber: currentPage,
      label: `Page ${currentPage.toLocaleString()}`,
    });
  };

  const stopRecording = () => {
    if (recIntervalRef.current) {
      window.clearInterval(recIntervalRef.current);
      recIntervalRef.current = null;
    }
    mediaRecRef.current?.stop();
    setIsRecording(false);
  };

  const playRecording = async (rec: AudioRecording) => {
    const blob = await getBlob(rec.blobId);
    if (!blob) return;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    const url = URL.createObjectURL(blob);
    setAudioUrl(url);
    setPlayingId(rec.id);
  };

  const removeRecording = async (rec: AudioRecording) => {
    await deleteRecording(rec);
    if (playingId === rec.id) {
      setPlayingId(null);
      setAudioUrl(null);
    }
    onRecordingsChange(recordings.filter((r) => r.id !== rec.id));
  };

  const formatSec = (s: number) => {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const tabs: Array<{ id: StudyDrawerTab; label: string; icon: React.ReactNode }> = [
    { id: 'bookmarks', label: 'Marks', icon: <BookmarkIcon className="w-3.5 h-3.5" /> },
    { id: 'flashcards', label: 'Cards', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'audio', label: 'Audio', icon: <Mic className="w-3.5 h-3.5" /> },
    { id: 'scratchpad', label: 'Pad', icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'timer', label: 'Focus', icon: <Clock className="w-3.5 h-3.5" /> },
  ];

  return (
    <aside className="w-80 shrink-0 h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col z-30">
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200 dark:border-slate-800">
        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">Study Panel</span>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
          aria-label="Close study panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Segmented Tabs */}
      <div className="grid grid-cols-5 gap-0.5 p-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onTabChange(t.id)}
            className={`flex flex-col items-center gap-0.5 py-1.5 px-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-4">
        {tab === 'bookmarks' && (
          <div className="space-y-4">
            <div className="space-y-2 pb-4 border-b border-slate-200 dark:border-slate-800">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Bookmark page {currentPage.toLocaleString()}
              </label>
              <input
                type="text"
                value={bmLabel}
                onChange={(e) => setBmLabel(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addBookmark()}
                placeholder="Title, e.g. Exam formula summary"
                className="w-full px-3 py-2 text-sm rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500/40"
              />
              <textarea
                value={bmNote}
                onChange={(e) => setBmNote(e.target.value)}
                placeholder="Important notes, key formula, or reminder to remember..."
                rows={3}
                className="w-full px-3 py-2 text-xs leading-relaxed rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500/40 resize-none"
              />
              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-1.5">
                  {['#2563EB', '#059669', '#D97706', '#DC2626', '#7C3AED'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setBmColor(c)}
                      style={{ backgroundColor: c }}
                      className={`w-5 h-5 rounded-full transition-transform ${
                        bmColor === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-105' : ''
                      }`}
                      aria-label={`Select color ${c}`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={addBookmark}
                  className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium flex items-center gap-1 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save
                </button>
              </div>
            </div>

            {bookmarks.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No bookmarks yet. Save important pages with notes so key formulas and reminders stay one tap away.
              </p>
            ) : (
              <div className="space-y-2">
                {bookmarks.map((b) =>
                  editingBmId === b.id ? (
                    <div
                      key={b.id}
                      className="p-2.5 rounded-md border border-blue-300 dark:border-blue-700 bg-slate-50 dark:bg-slate-800/70 space-y-2"
                    >
                      <input
                        type="text"
                        value={editLabel}
                        onChange={(e) => setEditLabel(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-medium rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500/40"
                      />
                      <textarea
                        value={editNote}
                        onChange={(e) => setEditNote(e.target.value)}
                        rows={3}
                        placeholder="Add important details..."
                        className="w-full px-2.5 py-1.5 text-xs leading-relaxed rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500/40 resize-none"
                      />
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          {['#2563EB', '#059669', '#D97706', '#DC2626', '#7C3AED'].map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setEditColor(c)}
                              style={{ backgroundColor: c }}
                              className={`w-4 h-4 rounded-full ${
                                editColor === c ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white' : ''
                              }`}
                              aria-label={`Select color ${c}`}
                            />
                          ))}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingBmId(null)}
                            className="px-2 py-1 text-[11px] rounded text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => commitEditBookmark(b)}
                            className="px-2 py-1 text-[11px] font-medium rounded bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1"
                          >
                            <Check className="w-3 h-3" />
                            Save
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div
                      key={b.id}
                      className="group p-2.5 rounded-md border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onJumpToPage(b.pageNumber)}
                          className="flex-1 text-left min-w-0"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: b.color }}
                            />
                            <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {b.label}
                            </span>
                          </div>
                          {b.note && (
                            <p className="pl-4 pt-1 text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                              {b.note}
                            </p>
                          )}
                          <div className="pl-4 pt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            Page {b.pageNumber.toLocaleString()}
                          </div>
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0 opacity-70 group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => startEditBookmark(b)}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                            title="Edit bookmark note"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeBookmark(b.id)}
                            className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-600"
                            title="Delete bookmark"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'flashcards' && (
          <div className="space-y-4">
            {reviewIdx !== null && flashcards[reviewIdx] ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                  <span>
                    Card {reviewIdx + 1} of {flashcards.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setReviewIdx(null);
                      setFlipped(false);
                    }}
                    className="text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Done
                  </button>
                </div>
                <div
                  onClick={() => setFlipped((f) => !f)}
                  className="min-h-40 p-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 cursor-pointer flex flex-col justify-between"
                >
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {flipped ? 'Answer' : 'Question'} · p.{flashcards[reviewIdx].pageNumber}
                  </div>
                  <div className="py-3 text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                    {flipped ? flashcards[reviewIdx].back : flashcards[reviewIdx].front}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {flipped ? 'Rate recall below' : 'Click card to reveal answer'}
                  </div>
                </div>
                {flipped && (
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['again', 'hard', 'good', 'easy'] as const).map((rating) => (
                      <button
                        key={rating}
                        type="button"
                        onClick={() => rateCard(flashcards[reviewIdx], rating)}
                        className={`py-2 rounded-md text-xs font-medium capitalize transition-colors ${
                          rating === 'again'
                            ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 hover:bg-rose-100'
                            : rating === 'hard'
                            ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 hover:bg-amber-100'
                            : rating === 'good'
                            ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 hover:bg-blue-100'
                            : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                        }`}
                      >
                        {rating}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="space-y-2 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    New card linked to page {currentPage.toLocaleString()}
                  </div>
                  <input
                    type="text"
                    value={fcFront}
                    onChange={(e) => setFcFront(e.target.value)}
                    placeholder="Question / Prompt"
                    className="w-full px-3 py-2 text-sm rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                  <textarea
                    value={fcBack}
                    onChange={(e) => setFcBack(e.target.value)}
                    placeholder="Answer"
                    rows={2}
                    className="w-full px-3 py-2 text-sm rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500/40 resize-none"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      {flashcards.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setReviewIdx(0);
                            setFlipped(false);
                          }}
                          className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          Review ({flashcards.length})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowBulkFc((b) => !b)}
                        className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                      >
                        {showBulkFc ? 'Hide Bulk' : 'Bulk Import'}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={addFlashcard}
                      className="ml-auto px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
                    >
                      Save card
                    </button>
                  </div>
                  {showBulkFc && (
                    <div className="p-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 space-y-2">
                      <div className="text-[10px] font-medium text-emerald-800 dark:text-emerald-300">
                        Paste one card per line using <strong>Term : Definition</strong>
                      </div>
                      <textarea
                        rows={4}
                        value={bulkFcText}
                        onChange={(e) => setBulkFcText(e.target.value)}
                        placeholder={`Photosynthesis : Light energy to glucose\nMitosis : Cell division into 2 identical cells`}
                        className="w-full px-2.5 py-1.5 text-xs rounded-md bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 outline-none resize-none"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const lines = bulkFcText
                            .split('\n')
                            .map((l) => l.trim())
                            .filter((l) => l.includes(':'));
                          if (lines.length === 0) return;
                          const created: Flashcard[] = [];
                          for (let i = 0; i < lines.length; i++) {
                            const sep = lines[i].indexOf(':');
                            const front = lines[i].slice(0, sep).trim();
                            const back = lines[i].slice(sep + 1).trim();
                            if (!front || !back) continue;
                            const fc: Flashcard = {
                              id: `fc_bulk_${Date.now()}_${i}`,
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
                            await saveFlashcard(fc);
                            created.push(fc);
                          }
                          if (created.length > 0) {
                            onFlashcardsChange([...created, ...flashcards]);
                            setBulkFcText('');
                            setShowBulkFc(false);
                          }
                        }}
                        className="w-full py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                      >
                        Import Lines as Flashcards
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  {flashcards.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Turn key concepts into spaced-repetition flashcards right as you read.
                    </p>
                  ) : (
                    flashcards.map((c) => (
                      <div
                        key={c.id}
                        className="group p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-1"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                            {c.front}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeCard(c.id)}
                            className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-600 shrink-0"
                            title="Delete card"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">{c.back}</p>
                        <button
                          type="button"
                          onClick={() => onJumpToPage(c.pageNumber)}
                          className="text-[11px] font-mono text-blue-600 dark:text-blue-400 hover:underline tabular-nums"
                        >
                          Page {c.pageNumber.toLocaleString()}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'audio' && (
          <div className="space-y-4">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Lecture Audio Note
                </span>
                <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  {formatSec(recSec)}
                </span>
              </div>
              {!isRecording ? (
                <button
                  type="button"
                  onClick={startRecording}
                  className="w-full py-2 px-3 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium flex items-center justify-center gap-2"
                >
                  <Mic className="w-3.5 h-3.5" />
                  Record from page {currentPage.toLocaleString()}
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={addRecMarker}
                    className="flex-1 py-2 px-2 rounded-md border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Pin p.{currentPage}
                  </button>
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="flex-1 py-2 px-2 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium flex items-center justify-center gap-1.5"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    Stop & Save
                  </button>
                </div>
              )}
              {recError && <p className="text-xs text-rose-600 dark:text-rose-400">{recError}</p>}
            </div>

            {audioUrl && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-slate-500">Now playing</div>
                <audio controls src={audioUrl} autoPlay className="w-full h-9" />
              </div>
            )}

            <div className="space-y-2">
              {recordings.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No lecture recordings yet. Record audio synced to the pages you are annotating.
                </p>
              ) : (
                recordings.map((r) => (
                  <div
                    key={r.id}
                    className="p-2.5 rounded-md border border-slate-200 dark:border-slate-800 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => playRecording(r)}
                        className="flex items-center gap-2 text-xs font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 truncate"
                      >
                        <Play className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{r.title}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeRecording(r)}
                        className="text-slate-400 hover:text-rose-600"
                        title="Delete recording"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {formatSec(r.durationSec)} · Page {r.pageNumber.toLocaleString()}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'scratchpad' && (
          <div className="h-full flex flex-col gap-2">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Persistent quick notes attached to this document. Ideal for formula lists while scrolling through long textbooks.
            </div>
            <textarea
              value={doc.scratchpadText || ''}
              onChange={(e) => onUpdateScratchpad(e.target.value)}
              placeholder="Write formulas, summaries, or exam reminders..."
              className="flex-1 min-h-[360px] w-full p-3 text-sm leading-relaxed rounded-md bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-sans outline-none focus:ring-2 focus:ring-blue-500/40 resize-none"
            />
          </div>
        )}

        {tab === 'timer' && (
          <div className="space-y-5 text-center py-4">
            <div className="font-mono text-5xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums tracking-tight">
              {formatSec(secondsLeft)}
            </div>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                className="px-5 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium flex items-center gap-2"
              >
                {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {timerRunning ? 'Pause' : 'Start Focus'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setSecondsLeft(timerMin * 60);
                }}
                className="p-2 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Reset timer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-center gap-1.5 pt-2">
              {[15, 25, 45, 60].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setTimerMin(m);
                    setSecondsLeft(m * 60);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium tabular-nums transition-colors ${
                    timerMin === m
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
