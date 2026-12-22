import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { Bookmark, Flashcard, FolioDocument, PageData } from '../types/folio';
import {
  getAllPagesForDoc,
  listBookmarks,
  listDocuments,
  listFlashcards,
  saveBookmark,
  saveDocument,
  saveFlashcard,
  savePage,
} from './storage';

export interface StudyStats {
  todayDate: string;
  todayMinutes: number;
  dailyGoalMinutes: number;
  totalSessions: number;
  streakDays: number;
  lastActiveDate: string;
  pagesEditedToday: number;
  weeklyHistory?: Record<string, number>;
}

const STATS_KEY = 'folio_study_stats_v1';

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function yesterdayIso(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function isoDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const HOURLY_KEY = 'bookit_hourly_study_v1';

export type HourlyStudyMap = Record<string, number[]>;

export function loadHourlyStudy(): HourlyStudyMap {
  try {
    const raw = localStorage.getItem(HOURLY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: HourlyStudyMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (Array.isArray(v) && v.length === 24) {
        clean[k] = v.map((n) => Math.max(0, Math.min(60, Number(n) || 0)));
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function recordHourlyStudyMinute(dateIsoStr?: string, hour?: number): void {
  try {
    const day = dateIsoStr || todayIso();
    const h = typeof hour === 'number' ? Math.max(0, Math.min(23, hour)) : new Date().getHours();
    const all = loadHourlyStudy();
    const arr = Array.isArray(all[day]) && all[day].length === 24 ? [...all[day]] : new Array(24).fill(0);
    arr[h] = Math.min(60, (Number(arr[h]) || 0) + 1);
    all[day] = arr;
    // Keep last 45 days so localStorage stays tiny
    const keys = Object.keys(all).sort();
    while (keys.length > 45) {
      const oldest = keys.shift();
      if (oldest) delete all[oldest];
    }
    localStorage.setItem(HOURLY_KEY, JSON.stringify(all));
  } catch {
    // ignore quota
  }
}

export function getPreviousDayMinutes(stats: StudyStats): number {
  const y = yesterdayIso();
  const hist = stats.weeklyHistory || {};
  return Math.max(0, Number(hist[y]) || 0);
}

export function loadLocalStudyStats(): StudyStats {
  const today = todayIso();
  const base: StudyStats = {
    todayDate: today,
    todayMinutes: 0,
    dailyGoalMinutes: 30,
    totalSessions: 0,
    streakDays: 0,
    lastActiveDate: '',
    pagesEditedToday: 0,
    weeklyHistory: {},
  };
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return base;
    const p = JSON.parse(raw) as Partial<StudyStats>;
    const sameDay = p.todayDate === today;
    const history =
      p.weeklyHistory && typeof p.weeklyHistory === 'object' ? { ...p.weeklyHistory } : {};
    if (sameDay && Number(p.todayMinutes) > 0 && !history[today]) {
      history[today] = Math.min(1440, Number(p.todayMinutes) || 0);
    }
    return {
      todayDate: today,
      todayMinutes: sameDay ? Math.min(1440, Number(p.todayMinutes) || 0) : 0,
      dailyGoalMinutes: Math.max(5, Math.min(1440, Number(p.dailyGoalMinutes) || 60)),
      totalSessions: Math.max(0, Number(p.totalSessions) || 0),
      streakDays:
        p.lastActiveDate === today || p.lastActiveDate === yesterdayIso()
          ? Math.max(0, Number(p.streakDays) || 0)
          : 0,
      lastActiveDate: typeof p.lastActiveDate === 'string' ? p.lastActiveDate.slice(0, 16) : '',
      pagesEditedToday: sameDay ? Math.min(5000, Number(p.pagesEditedToday) || 0) : 0,
      weeklyHistory: history,
    };
  } catch {
    return base;
  }
}

export function saveLocalStudyStats(stats: StudyStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore quota
  }
}

export function recordFocusMinutes(minutes: number): StudyStats {
  const current = loadLocalStudyStats();
  const today = todayIso();
  const streak =
    current.lastActiveDate === today
      ? Math.max(1, current.streakDays)
      : current.lastActiveDate === yesterdayIso()
      ? current.streakDays + 1
      : 1;
  const added = Math.max(1, Math.round(minutes));
  const nextToday = Math.min(1440, current.todayMinutes + added);
  const next: StudyStats = {
    ...current,
    todayDate: today,
    todayMinutes: nextToday,
    totalSessions: current.totalSessions + 1,
    streakDays: streak,
    lastActiveDate: today,
    weeklyHistory: { ...(current.weeklyHistory || {}), [today]: nextToday },
  };
  saveLocalStudyStats(next);
  return next;
}

/** Increment real active study time by 1 minute (without inflating completed Pomodoro session count) */
export function recordActiveStudyMinute(): StudyStats {
  const current = loadLocalStudyStats();
  const today = todayIso();
  const streak =
    current.lastActiveDate === today
      ? Math.max(1, current.streakDays)
      : current.lastActiveDate === yesterdayIso()
      ? current.streakDays + 1
      : 1;
  const nextToday = Math.min(1440, current.todayMinutes + 1);
  const next: StudyStats = {
    ...current,
    todayDate: today,
    todayMinutes: nextToday,
    streakDays: streak,
    lastActiveDate: today,
    weeklyHistory: { ...(current.weeklyHistory || {}), [today]: nextToday },
  };
  saveLocalStudyStats(next);
  recordHourlyStudyMinute(today);
  return next;
}

export function formatStudyDuration(minutes: number): string {
  const m = Math.max(0, Math.floor(minutes));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem === 0 ? `${h}h` : `${h}h ${rem}m`;
}

export function formatStudyClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function recordPageActivity(): StudyStats {
  const current = loadLocalStudyStats();
  const today = todayIso();
  const streak =
    current.lastActiveDate === today
      ? Math.max(1, current.streakDays)
      : current.lastActiveDate === yesterdayIso()
      ? current.streakDays + 1
      : 1;
  const next: StudyStats = {
    ...current,
    todayDate: today,
    pagesEditedToday: Math.min(5000, current.pagesEditedToday + 1),
    streakDays: streak,
    lastActiveDate: today,
  };
  saveLocalStudyStats(next);
  return next;
}

const VALID_ID = (s: string) => /^[a-zA-Z0-9_-]{1,128}$/.test(s);
const sanitizeId = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'item';

function clip(val: string | undefined, max: number): string {
  return (val || '').slice(0, max);
}

/** Strip undefined values recursively so Firestore never rejects payloads */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((v) => stripUndefined(v)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) out[k] = stripUndefined(v);
    }
    return out as T;
  }
  return value;
}

/** Keep page payloads safely under Firestore size & array count caps */
function packPagePayload(uid: string, page: PageData) {
  const docId = sanitizeId(page.docId);
  const strokes = (page.strokes || []).slice(0, 500).map((st) => ({
    id: clip(st.id, 64),
    tool: st.tool,
    color: clip(st.color, 32),
    width: Number(st.width) || 2,
    opacity: Number(st.opacity) || 1,
    points: (st.points || []).slice(0, 400).map((pt) => ({
      x: Math.round(pt.x * 10) / 10,
      y: Math.round(pt.y * 10) / 10,
      p: Math.round((pt.p ?? 0.5) * 100) / 100,
      t: Math.round(pt.t || 0),
    })),
    ...(st.shape ? { shape: stripUndefined(st.shape) } : {}),
    ...(st.highlighterBehind !== undefined ? { highlighterBehind: Boolean(st.highlighterBehind) } : {}),
  }));

  const texts = (page.texts || []).slice(0, 200).map((t) => stripUndefined(t));
  const tapes = (page.tapes || []).slice(0, 150).map((t) => stripUndefined(t));
  const stickyNotes = (page.stickyNotes || []).slice(0, 100).map((s) => stripUndefined(s));
  const stamps = (page.stamps || []).slice(0, 100).map((s) => stripUndefined(s));

  const payload: Record<string, unknown> = {
    ownerId: uid,
    docId,
    pageNumber: Math.max(1, Math.min(5000, Math.round(page.pageNumber))),
    strokes,
    texts,
    tapes,
    stickyNotes,
    stamps,
    clientUpdatedAt: page.updatedAt || Date.now(),
  };
  if (page.templateOverride) payload.templateOverride = page.templateOverride;
  if (page.colorOverride) payload.colorOverride = page.colorOverride;
  return payload;
}

export async function syncUserProfile(
  keepSignedIn: boolean,
  hiddenTools: string[],
  zenFeatures: string[],
  studyStats: StudyStats
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const uid = user.uid;
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  try {
    const snap = await getDoc(ref);
    const base = {
      uid,
      displayName: clip(user.displayName || 'Student', 120),
      email: clip(user.email || '', 254),
      photoURL: clip(user.photoURL || '', 1000),
      keepSignedIn: Boolean(keepSignedIn),
      hiddenTools: hiddenTools.filter((x) => typeof x === 'string').slice(0, 30),
      zenFeatures: zenFeatures.filter((x) => typeof x === 'string').slice(0, 12),
      studyStats: {
        todayDate: clip(studyStats.todayDate, 16),
        todayMinutes: Math.max(0, Math.min(1440, Math.round(studyStats.todayMinutes))),
        dailyGoalMinutes: Math.max(5, Math.min(1440, Math.round(studyStats.dailyGoalMinutes))),
        totalSessions: Math.max(0, Math.min(100000, Math.round(studyStats.totalSessions))),
        streakDays: Math.max(0, Math.min(10000, Math.round(studyStats.streakDays))),
        lastActiveDate: clip(studyStats.lastActiveDate, 16),
        pagesEditedToday: Math.max(0, Math.min(5000, Math.round(studyStats.pagesEditedToday))),
      },
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      const { uid: _u, ...updateFields } = base;
      void _u;
      await updateDoc(ref, updateFields);
    } else {
      await setDoc(ref, { ...base, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function pullUserPreferences(): Promise<{
  hiddenTools?: string[];
  zenFeatures?: string[];
  studyStats?: StudyStats;
  keepSignedIn?: boolean;
} | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const path = `users/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    return {
      hiddenTools: Array.isArray(d.hiddenTools) ? (d.hiddenTools as string[]) : undefined,
      zenFeatures: Array.isArray(d.zenFeatures) ? (d.zenFeatures as string[]) : undefined,
      studyStats: d.studyStats && typeof d.studyStats === 'object' ? (d.studyStats as StudyStats) : undefined,
      keepSignedIn: typeof d.keepSignedIn === 'boolean' ? d.keepSignedIn : undefined,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function syncDocumentMeta(fdoc: FolioDocument): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const uid = user.uid;
  const docId = sanitizeId(fdoc.id);
  if (!VALID_ID(docId)) return;
  const path = `users/${uid}/documents/${docId}`;
  const ref = doc(db, 'users', uid, 'documents', docId);

  try {
    const snap = await getDoc(ref);
    const fields = {
      title: clip(fdoc.title || 'Untitled Notebook', 200),
      folder: clip(fdoc.folder || 'General', 100),
      pageCount: Math.max(1, Math.min(5000, Math.round(fdoc.pageCount || 1))),
      pageWidth: Math.max(100, Math.min(5000, Math.round(fdoc.pageWidth || 816))),
      pageHeight: Math.max(100, Math.min(5000, Math.round(fdoc.pageHeight || 1056))),
      template: fdoc.template,
      paperColor: fdoc.paperColor,
      coverColor: clip(fdoc.coverColor || '#1E3A5F', 32),
      coverAccent: clip(fdoc.coverAccent || '#60A5FA', 32),
      lastPage: Math.max(1, Math.min(5000, Math.round(fdoc.lastPage || 1))),
      tags: (fdoc.tags || []).filter((t) => typeof t === 'string').slice(0, 20),
      favorite: Boolean(fdoc.favorite),
      scratchpadText: clip(fdoc.scratchpadText || '', 20000),
      clientUpdatedAt: fdoc.updatedAt || Date.now(),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, fields);
    } else {
      await setDoc(ref, {
        id: docId,
        ownerId: uid,
        kind: fdoc.kind,
        ...fields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncPageToCloud(page: PageData): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const uid = user.uid;
  const docId = sanitizeId(page.docId);
  const pageId = `p_${Math.max(1, Math.round(page.pageNumber))}`;
  const path = `users/${uid}/documents/${docId}/pages/${pageId}`;
  const ref = doc(db, 'users', uid, 'documents', docId, 'pages', pageId);

  try {
    // Check parent doc exists first (Master Gate)
    const parentSnap = await getDoc(doc(db, 'users', uid, 'documents', docId));
    if (!parentSnap.exists()) return;

    const isEmpty =
      page.strokes.length === 0 &&
      page.texts.length === 0 &&
      page.tapes.length === 0 &&
      (!page.stickyNotes || page.stickyNotes.length === 0) &&
      (!page.stamps || page.stamps.length === 0) &&
      !page.templateOverride &&
      !page.colorOverride;

    const existingSnap = await getDoc(ref);
    if (isEmpty) {
      if (existingSnap.exists()) await deleteDoc(ref);
      return;
    }

    const payload = packPagePayload(uid, page);
    if (JSON.stringify(payload).length > 850000) {
      // Skip oversized single page rather than failing Firestore's 1MB limit
      return;
    }

    if (existingSnap.exists()) {
      const { ownerId: _o, docId: _d, pageNumber: _p, ...updateFields } = payload;
      void _o; void _d; void _p;
      await updateDoc(ref, { ...updateFields, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncBookmarkToCloud(bm: Bookmark): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const uid = user.uid;
  const docId = sanitizeId(bm.docId);
  const bmId = sanitizeId(bm.id);
  const path = `users/${uid}/documents/${docId}/bookmarks/${bmId}`;
  const ref = doc(db, 'users', uid, 'documents', docId, 'bookmarks', bmId);
  try {
    const parentSnap = await getDoc(doc(db, 'users', uid, 'documents', docId));
    if (!parentSnap.exists()) return;
    const snap = await getDoc(ref);
    const fields = {
      pageNumber: Math.max(1, Math.min(5000, Math.round(bm.pageNumber))),
      label: clip(bm.label || `Page ${bm.pageNumber}`, 200),
      note: clip(bm.note || '', 2000),
      color: clip(bm.color || '#2563EB', 32),
      clientUpdatedAt: bm.createdAt || Date.now(),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, fields);
    } else {
      await setDoc(ref, {
        id: bmId,
        ownerId: uid,
        docId,
        ...fields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteBookmarkFromCloud(docIdRaw: string, bmIdRaw: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const uid = user.uid;
  const docId = sanitizeId(docIdRaw);
  const bmId = sanitizeId(bmIdRaw);
  const path = `users/${uid}/documents/${docId}/bookmarks/${bmId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'documents', docId, 'bookmarks', bmId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteDocumentFromCloud(docIdRaw: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const uid = user.uid;
  const docId = sanitizeId(docIdRaw);
  const path = `users/${uid}/documents/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'documents', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncFlashcardToCloud(fc: Flashcard): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const uid = user.uid;
  const fcId = sanitizeId(fc.id);
  const path = `users/${uid}/flashcards/${fcId}`;
  const ref = doc(db, 'users', uid, 'flashcards', fcId);
  try {
    const snap = await getDoc(ref);
    const fields = {
      pageNumber: Math.max(1, Math.min(5000, Math.round(fc.pageNumber || 1))),
      front: clip(fc.front, 2000),
      back: clip(fc.back, 4000),
      intervalDays: Math.max(0, Math.min(36500, Number(fc.intervalDays) || 1)),
      ease: Math.max(1, Math.min(10, Number(fc.ease) || 2.5)),
      dueAt: Number(fc.dueAt) || Date.now(),
      reviews: Math.max(0, Math.min(100000, Math.round(fc.reviews || 0))),
      clientUpdatedAt: fc.createdAt || Date.now(),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, fields);
    } else {
      await setDoc(ref, {
        id: fcId,
        ownerId: uid,
        docId: sanitizeId(fc.docId),
        ...fields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/**
 * Full two-way merge sync between local IndexedDB and Firestore for the signed-in user.
 * Ensures opening Folio from any other browser restores all notebooks, notes, sticky notes,
 * stamps, bookmarks, flashcards, preferences, and study streak!
 */
export async function syncAllNow(opts?: {
  keepSignedIn?: boolean;
  hiddenTools?: string[];
  zenFeatures?: string[];
  studyStats?: StudyStats;
}): Promise<{ pushed: number; pulled: number }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return { pushed: 0, pulled: 0 };
  const uid = user.uid;
  let pushed = 0;
  let pulled = 0;

  // 1. Sync user profile / prefs
  const localStats = opts?.studyStats || loadLocalStudyStats();
  await syncUserProfile(
    opts?.keepSignedIn ?? true,
    opts?.hiddenTools || [],
    opts?.zenFeatures || [],
    localStats
  );

  // 2. Pull remote documents list (bounded to 100)
  const localDocs = await listDocuments();
  const localDocMap = new Map(localDocs.map((d) => [sanitizeId(d.id), d]));
  const docsPath = `users/${uid}/documents`;
  const remoteDocsSnap = await getDocs(
    query(collection(db, 'users', uid, 'documents'), where('ownerId', '==', uid), limit(100))
  ).catch((err) => handleFirestoreError(err, OperationType.LIST, docsPath));

  const remoteDocMap = new Map<string, Record<string, unknown>>();
  remoteDocsSnap.forEach((ds) => {
    remoteDocMap.set(ds.id, ds.data() as Record<string, unknown>);
  });

  // Merge remote -> local (newer clientUpdatedAt wins)
  for (const [docId, r] of remoteDocMap.entries()) {
    const local = localDocMap.get(docId);
    const remoteTs = Number(r.clientUpdatedAt) || 0;
    if (!local || remoteTs > (local.updatedAt || 0)) {
      const merged: FolioDocument = {
        id: local?.id || String(r.id || docId),
        title: String(r.title || 'Untitled Notebook'),
        folder: String(r.folder || 'General'),
        kind: (r.kind === 'pdf' ? 'pdf' : 'notebook') as FolioDocument['kind'],
        pageCount: Number(r.pageCount) || 1,
        pageWidth: Number(r.pageWidth) || 816,
        pageHeight: Number(r.pageHeight) || 1056,
        template: (r.template || 'ruled') as FolioDocument['template'],
        paperColor: (r.paperColor || 'white') as FolioDocument['paperColor'],
        coverColor: String(r.coverColor || '#1E3A5F'),
        coverAccent: String(r.coverAccent || '#60A5FA'),
        lastPage: Number(r.lastPage) || 1,
        createdAt: local?.createdAt || remoteTs || Date.now(),
        updatedAt: remoteTs || Date.now(),
        tags: Array.isArray(r.tags) ? (r.tags as string[]) : [],
        favorite: Boolean(r.favorite),
        scratchpadText: typeof r.scratchpadText === 'string' ? r.scratchpadText : local?.scratchpadText,
        pdfBlobId: local?.pdfBlobId,
        pdfFileName: local?.pdfFileName,
        pdfFileSize: local?.pdfFileSize,
      };
      await saveDocument(merged);
      localDocMap.set(docId, merged);
      pulled++;
    }
  }

  // Push local -> remote (only missing or strictly newer)
  for (const [docId, l] of localDocMap.entries()) {
    const remote = remoteDocMap.get(docId);
    const remoteTs = Number(remote?.clientUpdatedAt) || 0;
    if (!remote || (l.updatedAt || 0) > remoteTs) {
      await syncDocumentMeta(l);
      pushed++;
    }

    // Sync pages for this document (max 60 per doc per sync to stay quota-friendly)
    const localPages = await getAllPagesForDoc(l.id);
    const localPageMap = new Map(localPages.map((p) => [p.pageNumber, p]));
    const pagesPath = `users/${uid}/documents/${docId}/pages`;
    const remotePagesSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'documents', docId, 'pages'),
        where('ownerId', '==', uid),
        where('docId', '==', docId),
        limit(60)
      )
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, pagesPath));

    const remotePageMap = new Map<number, Record<string, unknown>>();
    remotePagesSnap.forEach((ps) => {
      const data = ps.data() as Record<string, unknown>;
      const pn = Number(data.pageNumber);
      if (pn >= 1) remotePageMap.set(pn, data);
    });

    for (const [pn, rp] of remotePageMap.entries()) {
      const lp = localPageMap.get(pn);
      const rTs = Number(rp.clientUpdatedAt) || 0;
      if (!lp || rTs > (lp.updatedAt || 0)) {
        const mergedPage: PageData = {
          id: `${l.id}:${pn}`,
          docId: l.id,
          pageNumber: pn,
          templateOverride: rp.templateOverride as PageData['templateOverride'],
          colorOverride: rp.colorOverride as PageData['colorOverride'],
          strokes: Array.isArray(rp.strokes) ? (rp.strokes as PageData['strokes']) : [],
          texts: Array.isArray(rp.texts) ? (rp.texts as PageData['texts']) : [],
          tapes: Array.isArray(rp.tapes) ? (rp.tapes as PageData['tapes']) : [],
          images: lp?.images || [],
          stickyNotes: Array.isArray(rp.stickyNotes) ? (rp.stickyNotes as PageData['stickyNotes']) : [],
          stamps: Array.isArray(rp.stamps) ? (rp.stamps as PageData['stamps']) : [],
          updatedAt: rTs || Date.now(),
        };
        await savePage(mergedPage);
        pulled++;
      }
    }

    for (const [pn, lp] of localPageMap.entries()) {
      const rp = remotePageMap.get(pn);
      const rTs = Number(rp?.clientUpdatedAt) || 0;
      if (!rp || (lp.updatedAt || 0) > rTs) {
        await syncPageToCloud(lp);
        pushed++;
      }
    }

    // Sync bookmarks
    const localBms = await listBookmarks(l.id);
    const localBmMap = new Map(localBms.map((b) => [sanitizeId(b.id), b]));
    const bmPath = `users/${uid}/documents/${docId}/bookmarks`;
    const remoteBmSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'documents', docId, 'bookmarks'),
        where('ownerId', '==', uid),
        where('docId', '==', docId),
        limit(100)
      )
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, bmPath));

    remoteBmSnap.forEach((bs) => {
      const b = bs.data() as Record<string, unknown>;
      if (!localBmMap.has(bs.id)) {
        saveBookmark({
          id: String(b.id || bs.id),
          docId: l.id,
          pageNumber: Number(b.pageNumber) || 1,
          label: String(b.label || ''),
          note: typeof b.note === 'string' ? b.note : '',
          color: String(b.color || '#2563EB'),
          createdAt: Number(b.clientUpdatedAt) || Date.now(),
        }).catch(() => {});
        pulled++;
      }
    });

    for (const bm of localBms) {
      await syncBookmarkToCloud(bm);
    }
  }

  // 3. Sync flashcards
  const localCards = await listFlashcards();
  const localCardMap = new Map(localCards.map((c) => [sanitizeId(c.id), c]));
  const fcPath = `users/${uid}/flashcards`;
  const remoteCardsSnap = await getDocs(
    query(collection(db, 'users', uid, 'flashcards'), where('ownerId', '==', uid), limit(200))
  ).catch((err) => handleFirestoreError(err, OperationType.LIST, fcPath));

  const remoteCardIds = new Set<string>();
  for (const cs of remoteCardsSnap.docs) {
    remoteCardIds.add(cs.id);
    if (!localCardMap.has(cs.id)) {
      const c = cs.data() as Record<string, unknown>;
      await saveFlashcard({
        id: String(c.id || cs.id),
        docId: String(c.docId || ''),
        pageNumber: Number(c.pageNumber) || 1,
        front: String(c.front || ''),
        back: String(c.back || ''),
        intervalDays: Number(c.intervalDays) || 1,
        ease: Number(c.ease) || 2.5,
        dueAt: Number(c.dueAt) || Date.now(),
        reviews: Number(c.reviews) || 0,
        createdAt: Number(c.clientUpdatedAt) || Date.now(),
      });
      pulled++;
    }
  }
  for (const [cid, fc] of localCardMap.entries()) {
    if (!remoteCardIds.has(cid)) {
      await syncFlashcardToCloud(fc);
      pushed++;
    }
  }

  return { pushed, pulled };
}
