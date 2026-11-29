import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Language, QueuedTransactionPayload } from '../types';
import { getTranslation } from '../i18n/translations';
import {
  enqueueOfflineTransaction,
  getOfflineQueue,
  syncOfflineQueue,
} from '../utils/offlineQueue';

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface AppContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  t: ReturnType<typeof getTranslation>;
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
  toggleDarkMode: () => void;
  isOnline: boolean;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  toasts: Toast[];
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  pendingSyncCount: number;
  isSyncing: boolean;
  queueTransactionOffline: (payload: Omit<QueuedTransactionPayload, 'queued_at'>) => void;
  syncNow: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('dukaanvoice_lang');
    return saved === 'hi' ? 'hi' : 'en';
  });

  const [darkMode, setDarkModeState] = useState<boolean>(() => {
    return localStorage.getItem('dukaanvoice_dark') === 'true';
  });

  const [isOnline, setIsOnline] = useState<boolean>(() => navigator.onLine);
  const [globalSearch, setGlobalSearch] = useState('');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => getOfflineQueue().length);
  const [isSyncing, setIsSyncing] = useState(false);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3500);
  }, []);

  const syncNow = useCallback(async () => {
    const current = getOfflineQueue();
    if (current.length === 0 || isSyncing) return;
    setIsSyncing(true);
    try {
      const { synced, remaining } = await syncOfflineQueue();
      setPendingSyncCount(remaining);
      if (synced > 0) {
        showToast(`Synced ${synced} offline transaction${synced > 1 ? 's' : ''}`, 'success');
      }
    } finally {
      setIsSyncing(false);
    }
  }, [isSyncing, showToast]);

  const queueTransactionOffline = useCallback(
    (payload: Omit<QueuedTransactionPayload, 'queued_at'>) => {
      const next = enqueueOfflineTransaction({
        ...payload,
        queued_at: new Date().toISOString(),
      });
      setPendingSyncCount(next.length);
    },
    []
  );

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('dukaanvoice_dark', String(darkMode));
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem('dukaanvoice_lang', language);
  }, [language]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncNow();
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncNow]);

  const setLanguage = (lang: Language) => setLanguageState(lang);
  const toggleLanguage = () => setLanguageState((prev) => (prev === 'en' ? 'hi' : 'en'));
  const setDarkMode = (val: boolean) => setDarkModeState(val);
  const toggleDarkMode = () => setDarkModeState((prev) => !prev);

  return (
    <AppContext.Provider
      value={{
        language,
        setLanguage,
        toggleLanguage,
        t: getTranslation(language),
        darkMode,
        setDarkMode,
        toggleDarkMode,
        isOnline,
        globalSearch,
        setGlobalSearch,
        toasts,
        showToast,
        pendingSyncCount,
        isSyncing,
        queueTransactionOffline,
        syncNow,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
