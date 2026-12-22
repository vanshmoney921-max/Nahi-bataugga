import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteDocument, getDocument, listDocuments, saveDocument } from './db/storage';
import { seedInitialLibrary } from './utils/seedData';
import {
  deleteDocumentFromCloud,
  loadLocalStudyStats,
  pullUserPreferences,
  saveLocalStudyStats,
  syncAllNow,
  type StudyStats,
} from './db/cloudSync';
import type { FolioDocument } from './types/folio';
import { LibraryView } from './components/LibraryView';
import { StudioView } from './components/StudioView';
import { AuthModal } from './components/AuthModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { useAuth } from './components/FirebaseProvider';

export function App() {
  const { user, authReady, keepSignedIn } = useAuth();
  const [docs, setDocs] = useState<FolioDocument[]>([]);
  const [activeDoc, setActiveDoc] = useState<FolioDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [studyStats, setStudyStats] = useState<StudyStats>(() => loadLocalStudyStats());
  const syncedUidRef = useRef<string | null>(null);
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('folio_theme') === 'dark';
    } catch {
      return false;
    }
  });

  // Sync Tailwind v4 class-based dark mode on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('folio_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  const refreshDocs = useCallback(async () => {
    const list = await listDocuments();
    setDocs(list);
  }, []);

  useEffect(() => {
    (async () => {
      await seedInitialLibrary();
      await refreshDocs();
      setLoading(false);
    })();
  }, [refreshDocs]);

  const handleSyncNow = useCallback(async () => {
    if (!user || syncing) return;
    setSyncing(true);
    try {
      let hiddenTools: string[] = [];
      let zenFeatures: string[] = [];
      try {
        const h = localStorage.getItem('folio_hidden_tools_v1');
        if (h) hiddenTools = JSON.parse(h);
        const z = localStorage.getItem('folio_zen_items_v1');
        if (z) zenFeatures = JSON.parse(z);
      } catch {
        // ignore
      }

      // Pull remote prefs first if we haven't synced this login yet
      if (syncedUidRef.current !== user.uid) {
        const remotePrefs = await pullUserPreferences().catch(() => null);
        if (remotePrefs?.hiddenTools?.length) {
          hiddenTools = remotePrefs.hiddenTools;
          try {
            localStorage.setItem('folio_hidden_tools_v1', JSON.stringify(hiddenTools));
          } catch {
            // ignore
          }
        }
        if (Array.isArray(remotePrefs?.zenFeatures)) {
          zenFeatures = remotePrefs.zenFeatures;
          try {
            localStorage.setItem('folio_zen_items_v1', JSON.stringify(zenFeatures));
          } catch {
            // ignore
          }
        }
        if (remotePrefs?.studyStats) {
          const mergedStats: StudyStats = {
            ...loadLocalStudyStats(),
            ...remotePrefs.studyStats,
            totalSessions: Math.max(
              loadLocalStudyStats().totalSessions,
              remotePrefs.studyStats.totalSessions || 0
            ),
            streakDays: Math.max(
              loadLocalStudyStats().streakDays,
              remotePrefs.studyStats.streakDays || 0
            ),
          };
          saveLocalStudyStats(mergedStats);
          setStudyStats(mergedStats);
        }
      }

      await syncAllNow({
        keepSignedIn,
        hiddenTools,
        zenFeatures,
        studyStats: loadLocalStudyStats(),
      });
      await refreshDocs();
      setLastSyncedAt(Date.now());
      syncedUidRef.current = user.uid;
    } catch (err) {
      console.error('Cloud sync failed:', err);
    } finally {
      setSyncing(false);
    }
  }, [user, syncing, keepSignedIn, refreshDocs]);

  // Auto-sync once auth resolves on any browser / device when user is signed in
  useEffect(() => {
    if (!authReady || !user) {
      syncedUidRef.current = null;
      return;
    }
    if (syncedUidRef.current === user.uid) return;
    handleSyncNow();
  }, [authReady, user, handleSyncNow]);

  const handleOpenDoc = useCallback(async (docId: string, targetPage?: number) => {
    const found = await getDocument(docId);
    if (!found) return;
    if (targetPage && targetPage >= 1 && targetPage <= found.pageCount) {
      const updated = { ...found, lastPage: targetPage, updatedAt: Date.now() };
      await saveDocument(updated);
      setActiveDoc(updated);
    } else {
      setActiveDoc(found);
    }
  }, []);

  const handleUpdateDoc = useCallback((next: FolioDocument) => {
    setActiveDoc(next);
    setDocs((prev) => prev.map((d) => (d.id === next.id ? next : d)));
  }, []);

  const handleQuickNewNotebook = useCallback(async () => {
    const newDoc: FolioDocument = {
      id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: 'Untitled Notebook',
      folder: 'General',
      kind: 'notebook',
      pageCount: 20,
      pageWidth: 816,
      pageHeight: 1056,
      template: 'ruled',
      paperColor: 'white',
      coverColor: '#1E3A5F',
      coverAccent: '#60A5FA',
      lastPage: 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      tags: [],
      favorite: false,
    };
    await saveDocument(newDoc);
    await refreshDocs();
    setActiveDoc(newDoc);
  }, [refreshDocs]);

  const handleDeleteDocFromStudio = useCallback(
    async (docId: string) => {
      await deleteDocument(docId);
      if (user) deleteDocumentFromCloud(docId).catch(() => {});
      setActiveDoc(null);
      await refreshDocs();
    },
    [user, refreshDocs]
  );

  const handleBack = useCallback(async () => {
    setActiveDoc(null);
    await refreshDocs();
  }, [refreshDocs]);

  const handleStudyStatsChange = useCallback((next: StudyStats) => {
    saveLocalStudyStats(next);
    setStudyStats(next);
  }, []);

  if (loading) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-gradient-to-br from-[#F8F6FD] via-[#FCFBFF] to-[#EFE8FC] dark:from-[#0F0B19] dark:via-[#151024] dark:to-[#1E1635] text-purple-900 dark:text-purple-100 gap-4">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-700 text-white shadow-xl shadow-purple-500/25 flex items-center justify-center font-serif text-2xl font-bold animate-pulse">
          B
        </div>
        <div className="text-center space-y-1">
          <div className="text-sm font-semibold tracking-tight">Loading Bookit workspace…</div>
          <div className="text-xs text-purple-500/80 dark:text-purple-300/70">Preparing your notes, PDFs &amp; smart study tools</div>
        </div>
      </div>
    );
  }

  return (
    <>
      {activeDoc ? (
        <StudioView
          doc={activeDoc}
          allDocs={docs}
          darkMode={darkMode}
          onToggleDark={() => setDarkMode((d) => !d)}
          onBack={handleBack}
          onUpdateDoc={handleUpdateDoc}
          onOpenDoc={(id) => handleOpenDoc(id)}
          onNewNotebook={handleQuickNewNotebook}
          onDeleteDoc={handleDeleteDocFromStudio}
          onOpenAuth={() => setShowAuthModal(true)}
          syncing={syncing}
          onSyncNow={handleSyncNow}
          studyStats={studyStats}
          onStudyStatsChange={handleStudyStatsChange}
        />
      ) : (
        <LibraryView
          docs={docs}
          darkMode={darkMode}
          onToggleDark={() => setDarkMode((d) => !d)}
          onOpenDoc={handleOpenDoc}
          onRefreshDocs={refreshDocs}
          onOpenAuth={() => setShowAuthModal(true)}
          syncing={syncing}
          onSyncNow={handleSyncNow}
          studyStats={studyStats}
          onStudyStatsChange={handleStudyStatsChange}
        />
      )}

      <AuthModal
        open={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        syncing={syncing}
        lastSyncedAt={lastSyncedAt}
        onSyncNow={handleSyncNow}
      />

      <OfflineIndicator />
    </>
  );
}

export default App;
