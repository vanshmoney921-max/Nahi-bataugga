import React, { useState } from 'react';
import { Check, Cloud, CloudOff, LogOut, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useAuth } from './FirebaseProvider';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  syncing: boolean;
  lastSyncedAt: number | null;
  onSyncNow: () => Promise<void>;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  syncing,
  lastSyncedAt,
  onSyncNow,
}) => {
  const { user, keepSignedIn, setKeepSignedIn, loginWithGoogle, logout, authError, clearAuthError } = useAuth();
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleLogin = async () => {
    setBusy(true);
    try {
      const signedUser = await loginWithGoogle(keepSignedIn);
      if (signedUser) {
        await onSyncNow();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-950/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden text-sm"
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100">
            <Cloud className="w-4.5 h-4.5 text-blue-600" />
            <span>{user ? 'Account & Cloud Sync' : 'Sign In to Sync Across Browsers'}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              clearAuthError();
              onClose();
            }}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {authError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {authError}
            </div>
          )}

          {!user ? (
            <>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Sign in with Google to save your notebooks, handwritten strokes, sticky notes, stamps, bookmarks, flashcards, toolbar settings, and study streak to the cloud. Open Bookit on any browser or device and your work stays intact.
              </p>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={keepSignedIn}
                  onChange={(e) => setKeepSignedIn(e.target.checked)}
                  className="accent-blue-600 w-4 h-4 shrink-0"
                />
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">Keep me signed in</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Stay logged in automatically on this browser across restarts
                  </div>
                </div>
              </label>

              <button
                type="button"
                disabled={busy}
                onClick={handleLogin}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold text-xs flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                {busy ? 'Signing in...' : 'Continue with Google'}
              </button>

              <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <CloudOff className="w-3.5 h-3.5 shrink-0" />
                <span>Large imported PDF files stay stored locally on-device for fast loading; all annotations sync.</span>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Profile'}
                    className="w-11 h-11 rounded-full border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center shrink-0">
                    {(user.displayName || user.email || 'U')[0].toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                    {user.displayName || 'Student'}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</div>
                  <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1 mt-0.5">
                    <Check className="w-3 h-3" />
                    Cloud sync active {keepSignedIn ? '· Staying signed in' : '· This session only'}
                  </div>
                </div>
              </div>

              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200">Keep me signed in on this browser</span>
                <input
                  type="checkbox"
                  checked={keepSignedIn}
                  onChange={(e) => setKeepSignedIn(e.target.checked)}
                  className="accent-blue-600 w-4 h-4 shrink-0"
                />
              </label>

              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 px-1">
                <span>
                  {lastSyncedAt
                    ? `Last synced ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                    : 'Ready to sync'}
                </span>
                <span className="font-mono text-[10px]">All browsers</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={syncing}
                  onClick={onSyncNow}
                  className="py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? 'Syncing...' : 'Sync Now'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    onClose();
                  }}
                  className="py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
