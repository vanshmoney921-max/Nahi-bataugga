import type {
  AudioRecording,
  Bookmark,
  Flashcard,
  FolioDocument,
  PageData,
} from '../types/folio';

const DB_NAME = 'folio_studio_db';
const DB_VERSION = 1;

const STORES = {
  documents: 'documents',
  pages: 'pages',
  blobs: 'blobs',
  bookmarks: 'bookmarks',
  flashcards: 'flashcards',
  recordings: 'recordings',
} as const;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.documents)) {
        db.createObjectStore(STORES.documents, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.pages)) {
        const pageStore = db.createObjectStore(STORES.pages, { keyPath: 'id' });
        pageStore.createIndex('docId', 'docId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.blobs)) {
        db.createObjectStore(STORES.blobs, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.bookmarks)) {
        const bmStore = db.createObjectStore(STORES.bookmarks, { keyPath: 'id' });
        bmStore.createIndex('docId', 'docId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.flashcards)) {
        const fcStore = db.createObjectStore(STORES.flashcards, { keyPath: 'id' });
        fcStore.createIndex('docId', 'docId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.recordings)) {
        const recStore = db.createObjectStore(STORES.recordings, { keyPath: 'id' });
        recStore.createIndex('docId', 'docId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function txDone<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// Lightweight in-memory LRU cache for pages (keeps memory bounded even on 1,000-page docs!)
const PAGE_CACHE_LIMIT = 40;
const pageCache = new Map<string, PageData>();

export function pageKey(docId: string, pageNumber: number): string {
  return `${docId}:${pageNumber}`;
}

function touchCache(key: string, data: PageData) {
  if (pageCache.has(key)) pageCache.delete(key);
  pageCache.set(key, data);
  if (pageCache.size > PAGE_CACHE_LIMIT) {
    const oldest = pageCache.keys().next().value;
    if (oldest) pageCache.delete(oldest);
  }
}

export function clearDocCache(docId: string) {
  for (const key of Array.from(pageCache.keys())) {
    if (key.startsWith(`${docId}:`)) pageCache.delete(key);
  }
}

export function createEmptyPage(docId: string, pageNumber: number): PageData {
  return {
    id: pageKey(docId, pageNumber),
    docId,
    pageNumber,
    strokes: [],
    texts: [],
    tapes: [],
    images: [],
    updatedAt: Date.now(),
  };
}

// --- Documents ---
export async function listDocuments(): Promise<FolioDocument[]> {
  const db = await openDB();
  const tx = db.transaction(STORES.documents, 'readonly');
  const docs = (await txDone(tx.objectStore(STORES.documents).getAll())) as FolioDocument[];
  return docs.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getDocument(id: string): Promise<FolioDocument | undefined> {
  const db = await openDB();
  const tx = db.transaction(STORES.documents, 'readonly');
  return (await txDone(tx.objectStore(STORES.documents).get(id))) as FolioDocument | undefined;
}

export async function saveDocument(doc: FolioDocument): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORES.documents, 'readwrite');
  await txDone(tx.objectStore(STORES.documents).put(doc));
}

export async function deleteDocument(docId: string): Promise<void> {
  const db = await openDB();
  const doc = await getDocument(docId);
  clearDocCache(docId);

  // Delete pages, bookmarks, flashcards, recordings, and blobs tied to doc
  const pages = await getAllPagesForDoc(docId);
  const bookmarks = await listBookmarks(docId);
  const flashcards = await listFlashcards(docId);
  const recordings = await listRecordings(docId);

  const tx = db.transaction(
    [STORES.documents, STORES.pages, STORES.bookmarks, STORES.flashcards, STORES.recordings, STORES.blobs],
    'readwrite'
  );
  tx.objectStore(STORES.documents).delete(docId);
  for (const p of pages) tx.objectStore(STORES.pages).delete(p.id);
  for (const b of bookmarks) tx.objectStore(STORES.bookmarks).delete(b.id);
  for (const f of flashcards) tx.objectStore(STORES.flashcards).delete(f.id);
  for (const r of recordings) {
    tx.objectStore(STORES.recordings).delete(r.id);
    tx.objectStore(STORES.blobs).delete(r.blobId);
  }
  if (doc?.pdfBlobId) {
    tx.objectStore(STORES.blobs).delete(doc.pdfBlobId);
  }

  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// --- Pages (chunked lazy load/save for 1,000+ page zero-lag performance) ---
export async function getPage(docId: string, pageNumber: number): Promise<PageData> {
  const key = pageKey(docId, pageNumber);
  const cached = pageCache.get(key);
  if (cached) {
    touchCache(key, cached);
    return cached;
  }
  const db = await openDB();
  const tx = db.transaction(STORES.pages, 'readonly');
  const existing = (await txDone(tx.objectStore(STORES.pages).get(key))) as PageData | undefined;
  const page = existing || createEmptyPage(docId, pageNumber);
  touchCache(key, page);
  return page;
}

export async function savePage(page: PageData): Promise<void> {
  const updated: PageData = { ...page, updatedAt: Date.now() };
  touchCache(updated.id, updated);

  // Only persist non-empty or overridden pages to keep 1,000-page notebooks tiny in storage!
  const isEmpty =
    updated.strokes.length === 0 &&
    updated.texts.length === 0 &&
    updated.tapes.length === 0 &&
    updated.images.length === 0 &&
    !updated.templateOverride &&
    !updated.colorOverride;

  const db = await openDB();
  const tx = db.transaction(STORES.pages, 'readwrite');
  if (isEmpty) {
    await txDone(tx.objectStore(STORES.pages).delete(updated.id));
  } else {
    await txDone(tx.objectStore(STORES.pages).put(updated));
  }
}

export async function getAllPagesForDoc(docId: string): Promise<PageData[]> {
  const db = await openDB();
  const tx = db.transaction(STORES.pages, 'readonly');
  const idx = tx.objectStore(STORES.pages).index('docId');
  return (await txDone(idx.getAll(docId))) as PageData[];
}

export async function getAnnotatedPageNumbers(docId: string): Promise<Set<number>> {
  const pages = await getAllPagesForDoc(docId);
  const set = new Set<number>();
  for (const p of pages) {
    if (p.strokes.length || p.texts.length || p.tapes.length || p.images.length) {
      set.add(p.pageNumber);
    }
  }
  return set;
}

// --- Blobs (PDF files, audio recordings) ---
export async function saveBlob(id: string, blob: Blob): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORES.blobs, 'readwrite');
  await txDone(tx.objectStore(STORES.blobs).put({ id, blob }));
}

export async function getBlob(id: string): Promise<Blob | undefined> {
  const db = await openDB();
  const tx = db.transaction(STORES.blobs, 'readonly');
  const rec = (await txDone(tx.objectStore(STORES.blobs).get(id))) as { id: string; blob: Blob } | undefined;
  return rec?.blob;
}

export async function deleteBlob(id: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORES.blobs, 'readwrite');
  await txDone(tx.objectStore(STORES.blobs).delete(id));
}

// --- Bookmarks ---
export async function listBookmarks(docId?: string): Promise<Bookmark[]> {
  const db = await openDB();
  const tx = db.transaction(STORES.bookmarks, 'readonly');
  const store = tx.objectStore(STORES.bookmarks);
  const items = docId
    ? ((await txDone(store.index('docId').getAll(docId))) as Bookmark[])
    : ((await txDone(store.getAll())) as Bookmark[]);
  return items.sort((a, b) => a.pageNumber - b.pageNumber);
}

export async function saveBookmark(bm: Bookmark): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORES.bookmarks, 'readwrite');
  await txDone(tx.objectStore(STORES.bookmarks).put(bm));
}

export async function deleteBookmark(id: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORES.bookmarks, 'readwrite');
  await txDone(tx.objectStore(STORES.bookmarks).delete(id));
}

// --- Flashcards ---
export async function listFlashcards(docId?: string): Promise<Flashcard[]> {
  const db = await openDB();
  const tx = db.transaction(STORES.flashcards, 'readonly');
  const store = tx.objectStore(STORES.flashcards);
  const items = docId
    ? ((await txDone(store.index('docId').getAll(docId))) as Flashcard[])
    : ((await txDone(store.getAll())) as Flashcard[]);
  return items.sort((a, b) => a.dueAt - b.dueAt);
}

export async function saveFlashcard(card: Flashcard): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORES.flashcards, 'readwrite');
  await txDone(tx.objectStore(STORES.flashcards).put(card));
}

export async function deleteFlashcard(id: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORES.flashcards, 'readwrite');
  await txDone(tx.objectStore(STORES.flashcards).delete(id));
}

// --- Recordings ---
export async function listRecordings(docId: string): Promise<AudioRecording[]> {
  const db = await openDB();
  const tx = db.transaction(STORES.recordings, 'readonly');
  const items = (await txDone(tx.objectStore(STORES.recordings).index('docId').getAll(docId))) as AudioRecording[];
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveRecording(rec: AudioRecording): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORES.recordings, 'readwrite');
  await txDone(tx.objectStore(STORES.recordings).put(rec));
}

export async function deleteRecording(rec: AudioRecording): Promise<void> {
  const db = await openDB();
  const tx = db.transaction([STORES.recordings, STORES.blobs], 'readwrite');
  tx.objectStore(STORES.recordings).delete(rec.id);
  tx.objectStore(STORES.blobs).delete(rec.blobId);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// --- Full JSON Export / Import for a document ---
export async function exportDocumentBundle(docId: string): Promise<string> {
  const doc = await getDocument(docId);
  if (!doc) throw new Error('Document not found');
  const pages = await getAllPagesForDoc(docId);
  const bookmarks = await listBookmarks(docId);
  const flashcards = await listFlashcards(docId);
  return JSON.stringify(
    {
      format: 'folio-backup-v1',
      exportedAt: Date.now(),
      document: { ...doc, pdfBlobId: undefined },
      pages,
      bookmarks,
      flashcards,
    },
    null,
    2
  );
}

export async function importDocumentBundle(jsonText: string): Promise<FolioDocument> {
  const parsed = JSON.parse(jsonText);
  if (parsed?.format === 'bookit-library-backup-v1' && Array.isArray(parsed.items)) {
    let lastDoc: FolioDocument | null = null;
    for (const entry of parsed.items) {
      if (!entry?.document) continue;
      const newId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const doc: FolioDocument = {
        ...entry.document,
        id: newId,
        kind: 'notebook',
        pdfBlobId: undefined,
        updatedAt: Date.now(),
      };
      await saveDocument(doc);
      if (Array.isArray(entry.pages)) {
        for (const p of entry.pages) {
          await savePage({ ...p, id: pageKey(newId, p.pageNumber), docId: newId });
        }
      }
      if (Array.isArray(entry.bookmarks)) {
        for (const b of entry.bookmarks) {
          await saveBookmark({ ...b, id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, docId: newId });
        }
      }
      if (Array.isArray(entry.flashcards)) {
        for (const f of entry.flashcards) {
          await saveFlashcard({ ...f, id: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, docId: newId });
        }
      }
      lastDoc = doc;
    }
    if (!lastDoc) throw new Error('Backup file contained no documents.');
    return lastDoc;
  }
  if (parsed?.format !== 'folio-backup-v1' || !parsed.document) {
    throw new Error('Invalid Bookit backup file.');
  }
  const newId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const doc: FolioDocument = {
    ...parsed.document,
    id: newId,
    kind: 'notebook',
    pdfBlobId: undefined,
    updatedAt: Date.now(),
  };
  await saveDocument(doc);
  if (Array.isArray(parsed.pages)) {
    for (const p of parsed.pages) {
      await savePage({
        ...p,
        id: pageKey(newId, p.pageNumber),
        docId: newId,
      });
    }
  }
  if (Array.isArray(parsed.bookmarks)) {
    for (const b of parsed.bookmarks) {
      await saveBookmark({ ...b, id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, docId: newId });
    }
  }
  if (Array.isArray(parsed.flashcards)) {
    for (const f of parsed.flashcards) {
      await saveFlashcard({ ...f, id: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, docId: newId });
    }
  }
  return doc;
}

export async function duplicateDocument(sourceDocId: string): Promise<FolioDocument> {
  const source = await getDocument(sourceDocId);
  if (!source) throw new Error('Document not found');
  const newId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const copy: FolioDocument = {
    ...source,
    id: newId,
    title: `${source.title} (Copy)`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    favorite: false,
  };
  await saveDocument(copy);

  const pages = await getAllPagesForDoc(sourceDocId);
  for (const p of pages) {
    await savePage({ ...p, id: pageKey(newId, p.pageNumber), docId: newId, updatedAt: Date.now() });
  }
  const bookmarks = await listBookmarks(sourceDocId);
  for (const b of bookmarks) {
    await saveBookmark({
      ...b,
      id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      docId: newId,
    });
  }
  const flashcards = await listFlashcards(sourceDocId);
  for (const f of flashcards) {
    await saveFlashcard({
      ...f,
      id: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      docId: newId,
    });
  }
  return copy;
}

export async function exportFullLibraryBackup(): Promise<{ docCount: number; json: string }> {
  const docs = await listDocuments();
  const items = [];
  for (const doc of docs) {
    const pages = await getAllPagesForDoc(doc.id);
    const bookmarks = await listBookmarks(doc.id);
    const flashcards = await listFlashcards(doc.id);
    items.push({
      document: { ...doc, pdfBlobId: undefined },
      pages,
      bookmarks,
      flashcards,
    });
  }
  return {
    docCount: docs.length,
    json: JSON.stringify(
      {
        format: 'bookit-library-backup-v1',
        exportedAt: Date.now(),
        items,
      },
      null,
      2
    ),
  };
}

export interface LibrarySearchHit {
  kind: 'bookmark' | 'flashcard' | 'sticky' | 'text' | 'scratchpad';
  docId: string;
  docTitle: string;
  pageNumber: number;
  snippet: string;
}

export async function searchLibraryContent(queryText: string, docs: FolioDocument[]): Promise<LibrarySearchHit[]> {
  const q = queryText.trim().toLowerCase();
  if (q.length < 2) return [];
  const docMap = new Map(docs.map((d) => [d.id, d]));
  const hits: LibrarySearchHit[] = [];

  for (const d of docs) {
    if (d.scratchpadText && d.scratchpadText.toLowerCase().includes(q)) {
      hits.push({
        kind: 'scratchpad',
        docId: d.id,
        docTitle: d.title,
        pageNumber: d.lastPage || 1,
        snippet: d.scratchpadText.trim().slice(0, 120),
      });
    }
  }

  const [bookmarks, flashcards] = await Promise.all([listBookmarks(), listFlashcards()]);
  for (const b of bookmarks) {
    const parent = docMap.get(b.docId);
    if (!parent) continue;
    if ((b.label || '').toLowerCase().includes(q) || (b.note || '').toLowerCase().includes(q)) {
      hits.push({
        kind: 'bookmark',
        docId: b.docId,
        docTitle: parent.title,
        pageNumber: b.pageNumber,
        snippet: [b.label, b.note].filter(Boolean).join(' — ').slice(0, 120),
      });
    }
  }

  for (const c of flashcards) {
    const parent = docMap.get(c.docId);
    if (!parent) continue;
    if (c.front.toLowerCase().includes(q) || c.back.toLowerCase().includes(q)) {
      hits.push({
        kind: 'flashcard',
        docId: c.docId,
        docTitle: parent.title,
        pageNumber: c.pageNumber,
        snippet: `${c.front} → ${c.back}`.slice(0, 120),
      });
    }
  }

  // Search stored pages across all documents
  const db = await openDB();
  const tx = db.transaction(STORES.pages, 'readonly');
  const allPages = (await txDone(tx.objectStore(STORES.pages).getAll())) as PageData[];
  for (const p of allPages) {
    const parent = docMap.get(p.docId);
    if (!parent) continue;
    for (const sn of p.stickyNotes || []) {
      if (sn.text && sn.text.toLowerCase().includes(q)) {
        hits.push({
          kind: 'sticky',
          docId: p.docId,
          docTitle: parent.title,
          pageNumber: p.pageNumber,
          snippet: sn.text.trim().slice(0, 120),
        });
      }
    }
    for (const t of p.texts || []) {
      if (t.text && t.text.toLowerCase().includes(q)) {
        hits.push({
          kind: 'text',
          docId: p.docId,
          docTitle: parent.title,
          pageNumber: p.pageNumber,
          snippet: t.text.trim().slice(0, 120),
        });
      }
    }
    if (hits.length >= 60) break;
  }

  return hits.slice(0, 60);
}

export async function getStorageEstimate(): Promise<{ usedMB: number; quotaMB: number }> {
  if (navigator.storage && navigator.storage.estimate) {
    const est = await navigator.storage.estimate();
    return {
      usedMB: Math.round(((est.usage || 0) / (1024 * 1024)) * 10) / 10,
      quotaMB: Math.round((est.quota || 0) / (1024 * 1024)),
    };
  }
  return { usedMB: 0, quotaMB: 0 };
}
