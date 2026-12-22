import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { applyAuthPersistence, auth, signInWithGoogle, signOutUser } from '../firebase';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  keepSignedIn: boolean;
  setKeepSignedIn: (keep: boolean) => void;
  loginWithGoogle: (keep?: boolean) => Promise<User | null>;
  logout: () => Promise<void>;
  authError: string | null;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  authReady: false,
  keepSignedIn: true,
  setKeepSignedIn: () => {},
  loginWithGoogle: async () => null,
  logout: async () => {},
  authError: null,
  clearAuthError: () => {},
});

const KEEP_KEY = 'folio_keep_signed_in_v1';

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [keepSignedIn, setKeepSignedInState] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem(KEEP_KEY);
      return v === null ? true : v === 'true';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    applyAuthPersistence(keepSignedIn);
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setKeepSignedIn = useCallback((keep: boolean) => {
    setKeepSignedInState(keep);
    try {
      localStorage.setItem(KEEP_KEY, String(keep));
    } catch {
      // ignore
    }
    applyAuthPersistence(keep);
  }, []);

  const loginWithGoogle = useCallback(
    async (keep?: boolean) => {
      setAuthError(null);
      const shouldKeep = keep ?? keepSignedIn;
      setKeepSignedIn(shouldKeep);
      try {
        const res = await signInWithGoogle(shouldKeep);
        return res.user;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Sign-in failed.';
        if (msg.includes('popup-closed-by-user')) {
          setAuthError('Sign-in popup was closed before finishing.');
        } else if (msg.includes('popup-blocked')) {
          setAuthError('Popup was blocked by your browser. Please allow popups and try again.');
        } else {
          setAuthError(msg);
        }
        return null;
      }
    },
    [keepSignedIn, setKeepSignedIn]
  );

  const logout = useCallback(async () => {
    setAuthError(null);
    await signOutUser();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        keepSignedIn,
        setKeepSignedIn,
        loginWithGoogle,
        logout,
        authError,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  return useContext(AuthContext);
}

interface EBState {
  hasError: boolean;
  message: string;
}

export class FirebaseErrorBoundary extends React.Component<{ children: React.ReactNode }, EBState> {
  state: EBState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): EBState {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-6 shadow-xl space-y-3">
            <h2 className="text-lg font-bold">Something went wrong</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
            >
              Reload Bookit
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
