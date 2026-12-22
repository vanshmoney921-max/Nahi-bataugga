import type { Bookmark, Flashcard, FolioDocument, PageData } from '../types/folio';

/* ─── Types ─────────────────────────────────────────────────────────────── */

export type MoodId = 'focused' | 'calm' | 'inspired' | 'curious' | 'stressed' | 'grateful';

export const MOOD_OPTIONS: Array<{ id: MoodId; label: string; color: string; bg: string }> = [
  { id: 'focused', label: 'Focused', color: '#6D28D9', bg: '#EDE9FE' },
  { id: 'calm', label: 'Calm', color: '#0F766E', bg: '#CCFBF1' },
  { id: 'inspired', label: 'Inspired', color: '#B45309', bg: '#FEF3C7' },
  { id: 'curious', label: 'Curious', color: '#1D4ED8', bg: '#DBEAFE' },
  { id: 'stressed', label: 'Stressed', color: '#BE123C', bg: '#FFE4E6' },
  { id: 'grateful', label: 'Grateful', color: '#7E22CE', bg: '#F3E8FF' },
];

export interface TimeCapsuleNote {
  id: string;
  title: string;
  body: string;
  unlockDate: string; // YYYY-MM-DD
  createdAt: number;
}

export interface ExpiryReminderNote {
  id: string;
  title: string;
  body: string;
  expiresAt: string; // YYYY-MM-DD
  createdAt: number;
  dismissed?: boolean;
}

export interface SecretNote {
  id: string;
  title: string;
  body: string;
  updatedAt: number;
}

export interface ParkedIdea {
  id: string;
  text: string;
  tag: string;
  status: 'parked' | 'developing' | 'promoted';
  createdAt: number;
}

export interface WeatherNote {
  id: string;
  title: string;
  body: string;
  tempC: number;
  condition: string;
  locationLabel: string;
  createdAt: number;
}

export interface HomeStickyNote {
  id: string;
  title: string;
  body: string;
  color: 'lavender' | 'lilac' | 'mint' | 'peach' | 'butter' | 'sky';
  pinned: boolean;
  updatedAt: number;
}

export interface VoiceVisualNote {
  id: string;
  title: string;
  transcript: string;
  nodes: string[];
  createdAt: number;
}

export interface IdeaDraft {
  id: string;
  version: number;
  text: string;
  note?: string;
  createdAt: number;
}

export interface IdeaEvolution {
  id: string;
  title: string;
  drafts: IdeaDraft[];
  updatedAt: number;
}

/* ─── Safe localStorage helpers ─────────────────────────────────────────── */

const KEYS = {
  capsules: 'bookit_fx_capsules_v1',
  moods: 'bookit_fx_moods_v1', // Record<docId, MoodId>
  expiry: 'bookit_fx_expiry_v1',
  secrets: 'bookit_fx_secrets_v1',
  secretPinHash: 'bookit_fx_secret_pin_v1',
  parking: 'bookit_fx_parking_v1',
  weather: 'bookit_fx_weather_v1',
  homeStickies: 'bookit_fx_home_stickies_v1',
  voiceVisuals: 'bookit_fx_voice_visuals_v1',
  evolutions: 'bookit_fx_evolutions_v1',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, val: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore quota
  }
}

export const loadCapsules = () => readJson<TimeCapsuleNote[]>(KEYS.capsules, []);
export const saveCapsules = (v: TimeCapsuleNote[]) => writeJson(KEYS.capsules, v);

export const loadDocMoods = () => readJson<Record<string, MoodId>>(KEYS.moods, {});
export const saveDocMoods = (v: Record<string, MoodId>) => writeJson(KEYS.moods, v);

export const loadExpiryNotes = () => readJson<ExpiryReminderNote[]>(KEYS.expiry, []);
export const saveExpiryNotes = (v: ExpiryReminderNote[]) => writeJson(KEYS.expiry, v);

export const loadSecretNotes = () => readJson<SecretNote[]>(KEYS.secrets, []);
export const saveSecretNotes = (v: SecretNote[]) => writeJson(KEYS.secrets, v);

export const loadParkedIdeas = () => readJson<ParkedIdea[]>(KEYS.parking, []);
export const saveParkedIdeas = (v: ParkedIdea[]) => writeJson(KEYS.parking, v);

export const loadWeatherNotes = () => readJson<WeatherNote[]>(KEYS.weather, []);
export const saveWeatherNotes = (v: WeatherNote[]) => writeJson(KEYS.weather, v);

export const loadHomeStickies = () => readJson<HomeStickyNote[]>(KEYS.homeStickies, []);
export const saveHomeStickies = (v: HomeStickyNote[]) => writeJson(KEYS.homeStickies, v);

export const loadVoiceVisuals = () => readJson<VoiceVisualNote[]>(KEYS.voiceVisuals, []);
export const saveVoiceVisuals = (v: VoiceVisualNote[]) => writeJson(KEYS.voiceVisuals, v);

export const loadEvolutions = () => readJson<IdeaEvolution[]>(KEYS.evolutions, []);
export const saveEvolutions = (v: IdeaEvolution[]) => writeJson(KEYS.evolutions, v);

/* ─── Secret Notes SHA-256 PIN Hashing ──────────────────────────────────── */

export function hasSecretPin(): boolean {
  try {
    return Boolean(localStorage.getItem(KEYS.secretPinHash));
  } catch {
    return false;
  }
}

export async function hashPin(pin: string): Promise<string> {
  const clean = `bookit_vault_salt:${pin.trim()}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clean));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Minimal deterministic fallback if subtle unavailable
  let h = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    h ^= clean.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

export async function setSecretPin(pin: string): Promise<void> {
  const hashed = await hashPin(pin);
  try {
    localStorage.setItem(KEYS.secretPinHash, hashed);
  } catch {
    // ignore
  }
}

export async function verifySecretPin(pin: string): Promise<boolean> {
  try {
    const saved = localStorage.getItem(KEYS.secretPinHash);
    if (!saved) return false;
    return (await hashPin(pin)) === saved;
  } catch {
    return false;
  }
}

/* ─── Real Weather Snapshot (Open-Meteo — no API key needed) ────────────── */

function describeWmoCode(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy';
  if (code <= 48) return 'Foggy / misty';
  if (code <= 57) return 'Light drizzle';
  if (code <= 67) return 'Rainy';
  if (code <= 77) return 'Snowfall';
  if (code <= 82) return 'Rain showers';
  if (code <= 99) return 'Thunderstorm';
  return 'Mild';
}

export async function fetchCurrentWeather(): Promise<{
  tempC: number;
  condition: string;
  locationLabel: string;
}> {
  const coords = await new Promise<{ lat: number; lon: number; label: string }>((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Location is not available in this browser.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          label: `${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)}`,
        }),
      () => reject(new Error('Location permission denied — allow location to tag live weather.')),
      { timeout: 8000 }
    );
  });

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,weather_code`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Weather service unavailable right now.');
  const json = (await res.json()) as {
    current?: { temperature_2m?: number; weather_code?: number };
  };
  const tempC = Math.round(Number(json.current?.temperature_2m ?? 0));
  const condition = describeWmoCode(Number(json.current?.weather_code ?? 0));
  return { tempC, condition, locationLabel: coords.label };
}

/* ─── Text extraction helpers across real documents ─────────────────────── */

const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'your', 'have', 'more', 'will',
  'about', 'into', 'also', 'when', 'where', 'which', 'their', 'there', 'they', 'them',
  'then', 'than', 'only', 'just', 'some', 'such', 'been', 'were', 'was', 'are', 'not',
  'but', 'can', 'has', 'had', 'its', 'our', 'out', 'all', 'any', 'one', 'two', 'page',
  'note', 'notes', 'study', 'book', 'chapter', 'unit', 'untitled', 'notebook',
]);

export function extractDocText(doc: FolioDocument, pages: PageData[], bookmarks: Bookmark[]): string {
  const parts: string[] = [doc.title, doc.folder, ...(doc.tags || [])];
  if (doc.scratchpadText) parts.push(doc.scratchpadText);
  for (const bm of bookmarks) {
    if (bm.docId === doc.id) parts.push(bm.label, bm.note || '');
  }
  for (const p of pages) {
    if (p.docId !== doc.id) continue;
    for (const t of p.texts || []) parts.push(t.text);
    for (const s of p.stickyNotes || []) parts.push(s.text);
  }
  return parts.filter(Boolean).join('\n');
}

export function extractKeywords(text: string, limit = 10): string[] {
  const counts = new Map<string, number>();
  const words = text.toLowerCase().match(/[a-z]{4,}/g) || [];
  for (const w of words) {
    if (STOPWORDS.has(w)) continue;
    counts.set(w, (counts.get(w) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([w]) => w);
}

/* ─── 1. Mind Map Generator ─────────────────────────────────────────────── */

export interface MindMapBranch {
  label: string;
  pageNumber?: number;
  children: string[];
}

export function generateMindMap(
  doc: FolioDocument,
  pages: PageData[],
  bookmarks: Bookmark[]
): { center: string; branches: MindMapBranch[] } {
  const branches: MindMapBranch[] = [];
  const docBookmarks = bookmarks.filter((b) => b.docId === doc.id).slice(0, 6);

  for (const bm of docBookmarks) {
    const kids = (bm.note || '')
      .split(/[\n•;\-–]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 3)
      .slice(0, 3);
    branches.push({
      label: bm.label.slice(0, 30),
      pageNumber: bm.pageNumber,
      children: kids.length ? kids.map((k) => k.slice(0, 34)) : [`Page ${bm.pageNumber}`],
    });
  }

  for (const p of pages) {
    if (branches.length >= 8) break;
    const textBlocks = [
      ...(p.texts || []).map((t) => t.text.trim()),
      ...(p.stickyNotes || []).map((s) => s.text.trim()),
    ].filter((t) => t.length >= 3);
    if (textBlocks.length === 0) continue;
    const lines = textBlocks
      .flatMap((b) => b.split(/\n+/))
      .map((l) => l.replace(/^[•\-*\d.)\s]+/, '').trim())
      .filter((l) => l.length >= 3);
    if (lines.length === 0) continue;
    branches.push({
      label: lines[0].slice(0, 28),
      pageNumber: p.pageNumber,
      children: lines.slice(1, 4).map((c) => c.slice(0, 32)),
    });
  }

  if (branches.length === 0 && doc.scratchpadText?.trim()) {
    const lines = doc.scratchpadText
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of lines.slice(0, 6)) {
      const [head, ...rest] = line.split(/[:\-–,]/).map((s) => s.trim()).filter(Boolean);
      branches.push({
        label: (head || line).slice(0, 28),
        children: rest.slice(0, 3).map((r) => r.slice(0, 32)),
      });
    }
  }

  if (branches.length === 0) {
    branches.push(
      { label: doc.folder || 'Subject', children: [`${doc.pageCount} pages`, doc.kind.toUpperCase()] },
      { label: 'Key Tags', children: doc.tags?.length ? doc.tags.slice(0, 3) : ['Add tags or text'] }
    );
  }

  return { center: doc.title.slice(0, 28), branches: branches.slice(0, 8) };
}

/* ─── 4. Smart Note Linking (cross-folder) ──────────────────────────────── */

export interface SmartLinkPair {
  a: FolioDocument;
  b: FolioDocument;
  sharedKeywords: string[];
  crossFolder: boolean;
  score: number;
}

export function computeSmartLinks(
  docs: FolioDocument[],
  pagesByDoc: Map<string, PageData[]>,
  bookmarks: Bookmark[]
): SmartLinkPair[] {
  const kwByDoc = new Map<string, Set<string>>();
  for (const d of docs) {
    const text = extractDocText(d, pagesByDoc.get(d.id) || [], bookmarks);
    kwByDoc.set(d.id, new Set(extractKeywords(text, 20)));
  }

  const pairs: SmartLinkPair[] = [];
  for (let i = 0; i < docs.length; i++) {
    for (let j = i + 1; j < docs.length; j++) {
      const a = docs[i];
      const b = docs[j];
      const ka = kwByDoc.get(a.id) || new Set();
      const kb = kwByDoc.get(b.id) || new Set();
      const shared: string[] = [];
      ka.forEach((k) => {
        if (kb.has(k)) shared.push(k);
      });
      const sameTag = (a.tags || []).filter((t) => (b.tags || []).includes(t));
      const allShared = Array.from(new Set([...sameTag, ...shared]));
      if (allShared.length > 0) {
        pairs.push({
          a,
          b,
          sharedKeywords: allShared.slice(0, 5),
          crossFolder: a.folder !== b.folder,
          score: allShared.length + (sameTag.length * 2),
        });
      }
    }
  }
  return pairs.sort((x, y) => Number(y.crossFolder) - Number(x.crossFolder) || y.score - x.score).slice(0, 20);
}

/* ─── 8. Voice-to-Visual Structure Parser ───────────────────────────────── */

export function transcriptToVisualNodes(transcript: string): string[] {
  const cleaned = transcript.trim();
  if (!cleaned) return [];
  const parts = cleaned
    .split(/(?:[.!?;]|\b(?:then|next|first|second|third|finally|because|therefore|also)\b)/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);
  if (parts.length > 0) return parts.slice(0, 7).map((p) => p.slice(0, 72));
  return [cleaned.slice(0, 72)];
}

/* ─── 13. Relationship Graph Builder ────────────────────────────────────── */

export interface GraphNode {
  id: string;
  label: string;
  kind: 'doc' | 'folder';
  docId?: string;
  x: number;
  y: number;
}

export interface GraphEdge {
  from: string;
  to: string;
  label?: string;
  kind: 'folder' | 'topic';
}

export function buildRelationshipGraph(
  docs: FolioDocument[],
  links: SmartLinkPair[]
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const limitedDocs = docs.slice(0, 14);
  const folders = Array.from(new Set(limitedDocs.map((d) => d.folder || 'General')));

  const cx = 310;
  const cy = 190;

  // Inner ring: folders
  folders.forEach((f, idx) => {
    const angle = (idx / Math.max(1, folders.length)) * Math.PI * 2 - Math.PI / 2;
    const r = folders.length === 1 ? 0 : 74;
    nodes.push({
      id: `folder:${f}`,
      label: f,
      kind: 'folder',
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    });
  });

  // Outer ring: documents
  limitedDocs.forEach((d, idx) => {
    const angle = (idx / Math.max(1, limitedDocs.length)) * Math.PI * 2 - Math.PI / 2;
    const r = 148;
    const nodeId = `doc:${d.id}`;
    nodes.push({
      id: nodeId,
      label: d.title.length > 18 ? `${d.title.slice(0, 17)}…` : d.title,
      kind: 'doc',
      docId: d.id,
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    });
    edges.push({
      from: `folder:${d.folder || 'General'}`,
      to: nodeId,
      kind: 'folder',
    });
  });

  const visibleIds = new Set(limitedDocs.map((d) => d.id));
  for (const lk of links.slice(0, 12)) {
    if (visibleIds.has(lk.a.id) && visibleIds.has(lk.b.id)) {
      edges.push({
        from: `doc:${lk.a.id}`,
        to: `doc:${lk.b.id}`,
        label: lk.sharedKeywords[0],
        kind: 'topic',
      });
    }
  }

  return { nodes, edges };
}

/* ─── 14. Incomplete Thought Detector ───────────────────────────────────── */

export interface IncompleteThought {
  id: string;
  source: string;
  snippet: string;
  reason: string;
  docId?: string;
  pageNumber?: number;
}

export function detectIncompleteThoughts(
  docs: FolioDocument[],
  pagesByDoc: Map<string, PageData[]>,
  parked: ParkedIdea[]
): IncompleteThought[] {
  const hits: IncompleteThought[] = [];
  const docMap = new Map(docs.map((d) => [d.id, d]));

  const checkText = (text: string, source: string, docId?: string, pageNumber?: number) => {
    const clean = text.trim();
    if (!clean) return;
    let reason = '';
    if (/\b(todo|tbd|fixme|wip|finish later|check later|pending)\b/i.test(clean)) {
      reason = 'Marked to finish later';
    } else if (/(\.\.\.|…)\s*$/.test(clean)) {
      reason = 'Trailing ellipsis';
    } else if (/\?\s*$/.test(clean)) {
      reason = 'Unanswered question';
    } else if ((clean.match(/\(/g) || []).length > (clean.match(/\)/g) || []).length) {
      reason = 'Unclosed parenthesis';
    } else if (clean.length < 24 && !/[.!]$/.test(clean)) {
      reason = 'Short fragment';
    }
    if (reason) {
      hits.push({
        id: `inc_${hits.length}_${source}`,
        source,
        snippet: clean.slice(0, 110),
        reason,
        docId,
        pageNumber,
      });
    }
  };

  for (const p of parked) {
    if (p.status === 'parked') {
      hits.push({
        id: `park_${p.id}`,
        source: 'Idea Parking Lot',
        snippet: p.text.slice(0, 110),
        reason: 'Parked unfinished idea',
      });
    }
  }

  for (const d of docs) {
    if (d.scratchpadText) {
      for (const line of d.scratchpadText.split(/\n+/)) {
        checkText(line, `${d.title} · Scratchpad`, d.id, d.lastPage);
      }
    }
    for (const pg of pagesByDoc.get(d.id) || []) {
      for (const t of pg.texts || []) checkText(t.text, `${docMap.get(d.id)?.title || 'Note'} · p.${pg.pageNumber}`, d.id, pg.pageNumber);
      for (const s of pg.stickyNotes || []) checkText(s.text, `${docMap.get(d.id)?.title || 'Note'} · Sticky p.${pg.pageNumber}`, d.id, pg.pageNumber);
    }
  }

  return hits.slice(0, 25);
}

/* ─── 15. Note-to-Quiz Generator ────────────────────────────────────────── */

export interface QuizQuestion {
  id: string;
  prompt: string;
  answer: string;
  options: string[];
  source: string;
}

export function generateQuizFromDoc(
  doc: FolioDocument,
  pages: PageData[],
  bookmarks: Bookmark[],
  flashcards: Flashcard[]
): QuizQuestion[] {
  const qs: QuizQuestion[] = [];
  const docCards = flashcards.filter((c) => c.docId === doc.id);
  const allBacks = docCards.map((c) => c.back.trim()).filter(Boolean);

  for (const c of docCards.slice(0, 5)) {
    const distractors = allBacks.filter((b) => b !== c.back.trim()).slice(0, 3);
    while (distractors.length < 3) {
      distractors.push(
        ['Review source page', 'Not specified in this note', 'Alternative concept'][distractors.length]
      );
    }
    const opts = [c.back.trim(), ...distractors].sort((a, b) => a.localeCompare(b));
    qs.push({
      id: `q_fc_${c.id}`,
      prompt: c.front,
      answer: c.back.trim(),
      options: opts,
      source: `Flashcard · p.${c.pageNumber}`,
    });
  }

  // Generate fill-in-the-blank from real text/bookmarks
  const sentences: Array<{ text: string; source: string }> = [];
  for (const bm of bookmarks.filter((b) => b.docId === doc.id)) {
    if (bm.note && bm.note.trim().length > 18) {
      sentences.push({ text: bm.note.trim(), source: `Bookmark · p.${bm.pageNumber}` });
    }
  }
  for (const p of pages) {
    if (p.docId !== doc.id) continue;
    for (const t of p.texts || []) {
      if (t.text.trim().length > 22) sentences.push({ text: t.text.trim(), source: `Text · p.${p.pageNumber}` });
    }
  }

  const vocabPool = extractKeywords(extractDocText(doc, pages, bookmarks), 20);
  for (const s of sentences) {
    if (qs.length >= 8) break;
    const words = s.text.match(/[A-Za-z]{5,}/g) || [];
    const target = words.find((w) => !STOPWORDS.has(w.toLowerCase()));
    if (!target) continue;
    const blanked = s.text.replace(new RegExp(`\\b${target}\\b`), '_____').slice(0, 140);
    const distractors = vocabPool
      .filter((w) => w.toLowerCase() !== target.toLowerCase())
      .slice(0, 3);
    while (distractors.length < 3) {
      distractors.push(['concept', 'principle', 'clause'][distractors.length]);
    }
    const opts = [target, ...distractors].sort((a, b) => a.localeCompare(b));
    qs.push({
      id: `q_txt_${qs.length}`,
      prompt: `Fill in the blank: ${blanked}`,
      answer: target,
      options: opts,
      source: s.source,
    });
  }

  return qs;
}

/* ─── Bonus: Word-level Diff for Idea Evolution Tracker ─────────────────── */

export interface DiffToken {
  word: string;
  kind: 'same' | 'added' | 'removed';
}

export function diffWords(oldText: string, newText: string): DiffToken[] {
  const a = oldText.trim() ? oldText.trim().split(/\s+/) : [];
  const b = newText.trim() ? newText.trim().split(/\s+/) : [];
  const m = a.length;
  const n = b.length;

  // Guard size so diff always runs instantaneously
  if (m > 220 || n > 220) {
    return b.map((w) => ({ word: w, kind: a.includes(w) ? 'same' : 'added' }));
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const out: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ word: a[i], kind: 'same' });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ word: a[i], kind: 'removed' });
      i++;
    } else {
      out.push({ word: b[j], kind: 'added' });
      j++;
    }
  }
  while (i < m) out.push({ word: a[i++], kind: 'removed' });
  while (j < n) out.push({ word: b[j++], kind: 'added' });
  return out;
}
