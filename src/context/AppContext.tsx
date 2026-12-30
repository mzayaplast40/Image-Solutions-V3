import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  UI_STRINGS,
  getLanguageMeta,
  isSupportedLanguage,
  type UiStrings,
} from '../i18n/languages.ts';
import { POLISH_STRINGS } from '../i18n/polishStrings.ts';
import { getLocalizedTool } from '../i18n/toolCatalogTranslations.ts';
import { TOOLS } from '../registry/tools.ts';
import { emitToast } from '../lib/toastBus.ts';
import { incrementLocalImpact } from '../lib/localImpactStore.ts';
import type { Language, ThemeMode } from '../types/tools.ts';
import {
  clearChainOutput,
  clearPendingChainFile,
  getLatestChainOutput,
  getPendingChainFile,
  installDownloadOutputObserver,
  makeChainOutput,
  saveChainOutput,
  savePendingChainFile,
  type ChainedToolOutput,
} from '../lib/toolChainStore.ts';

interface AppContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  t: (ar: string, en: string) => string;
  ui: UiStrings;
  favoriteToolIds: string[];
  recentToolIds: string[];
  toggleFavorite: (toolId: string) => void;
  isFavorite: (toolId: string) => boolean;
  recordRecentTool: (toolId: string) => void;
  clearRecentTools: () => void;
  pendingDroppedFile: File | null;
  setPendingDroppedFile: (file: File | null) => void;
  consumePendingDroppedFile: () => File | null;
  lastToolOutput: ChainedToolOutput | null;
  setActiveToolId: (toolId: string | null) => void;
  recordToolOutput: (file: File, sourceToolId: string) => void;
  clearToolOutput: () => void;
  stageChainFile: (file: File, sourceToolId: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const LANG_KEY = 'image_solutions_lang';
const THEME_KEY = 'image_solutions_theme';
const FAVORITES_KEY = 'image_solutions_favorites_v1';
const RECENT_KEY = 'image_solutions_recent_v1';
const MAX_RECENT_TOOLS = 8;

function readStringArrayStorage(key: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && item.length > 0);
  } catch {
    return [];
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    if (typeof window === 'undefined') return 'ar';
    const saved = window.localStorage.getItem(LANG_KEY);
    return isSupportedLanguage(saved) ? saved : 'ar';
  });

  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'dark';
    const saved = window.localStorage.getItem(THEME_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });

  const [favoriteToolIds, setFavoriteToolIds] = useState<string[]>(() =>
    readStringArrayStorage(FAVORITES_KEY)
  );

  const [recentToolIds, setRecentToolIds] = useState<string[]>(() =>
    readStringArrayStorage(RECENT_KEY).slice(0, MAX_RECENT_TOOLS)
  );

  const [pendingDroppedFile, setPendingDroppedFileState] = useState<File | null>(null);
  const pendingDroppedFileRef = useRef<File | null>(null);

  const [lastToolOutput, setLastToolOutput] = useState<ChainedToolOutput | null>(null);
  const activeToolIdRef = useRef<string | null>(null);

  useEffect(() => {
    const html = document.documentElement;
    const meta = getLanguageMeta(lang);
    html.lang = meta.code;
    html.dir = meta.dir;
    window.localStorage.setItem(LANG_KEY, lang);
  }, [lang]);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle('dark', theme === 'dark');
    window.localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(favoriteToolIds));
    } catch {
      // Ignore storage quota issues
    }
  }, [favoriteToolIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(recentToolIds));
    } catch {
      // Ignore storage quota issues
    }
  }, [recentToolIds]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === FAVORITES_KEY) {
        setFavoriteToolIds(readStringArrayStorage(FAVORITES_KEY));
      } else if (event.key === RECENT_KEY) {
        setRecentToolIds(readStringArrayStorage(RECENT_KEY).slice(0, MAX_RECENT_TOOLS));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setLang = useCallback((next: Language) => setLangState(next), []);
  const toggleLang = useCallback(() => setLangState((prev) => (prev === 'ar' ? 'en' : 'ar')), []);

  const setTheme = useCallback((next: ThemeMode) => setThemeState(next), []);
  const toggleTheme = useCallback(() => setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark')), []);

  const t = useCallback((ar: string, en: string) => (lang === 'ar' ? ar : en), [lang]);

  const langRef = useRef<Language>(lang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  const favoriteIdsRef = useRef<string[]>(favoriteToolIds);
  useEffect(() => {
    favoriteIdsRef.current = favoriteToolIds;
  }, [favoriteToolIds]);

  const toggleFavorite = useCallback((toolId: string) => {
    const exists = favoriteIdsRef.current.includes(toolId);
    setFavoriteToolIds((prev) =>
      exists ? prev.filter((id) => id !== toolId) : [toolId, ...prev]
    );
    const activeLang = langRef.current;
    const toolDef = TOOLS.find((item) => item.id === toolId);
    const toolName = toolDef ? getLocalizedTool(toolDef, activeLang).name : toolId;
    const copy = POLISH_STRINGS[activeLang];
    emitToast(
      exists ? copy.toastFavRemoved(toolName) : copy.toastFavAdded(toolName),
      exists ? 'accent' : 'amber'
    );
  }, []);

  const favoriteToolSet = useMemo(() => new Set(favoriteToolIds), [favoriteToolIds]);

  const isFavorite = useCallback(
    (toolId: string) => favoriteToolSet.has(toolId),
    [favoriteToolSet]
  );

  const recordRecentTool = useCallback((toolId: string) => {
    setRecentToolIds((prev) => {
      if (prev[0] === toolId) return prev;
      return [toolId, ...prev.filter((id) => id !== toolId)].slice(0, MAX_RECENT_TOOLS);
    });
  }, []);

  const clearRecentTools = useCallback(() => {
    setRecentToolIds([]);
    emitToast(POLISH_STRINGS[langRef.current].toastHistoryCleared, 'accent');
  }, []);

  const setPendingDroppedFile = useCallback((file: File | null) => {
    pendingDroppedFileRef.current = file;
    setPendingDroppedFileState(file);
    if (!file) {
      void clearPendingChainFile();
    }
  }, []);

  const consumePendingDroppedFile = useCallback(() => {
    const file = pendingDroppedFileRef.current;
    if (!file) return null;
    pendingDroppedFileRef.current = null;
    setPendingDroppedFileState(null);
    void clearPendingChainFile();
    return file;
  }, []);

  const setActiveToolId = useCallback((toolId: string | null) => {
    activeToolIdRef.current = toolId;
  }, []);

  const recordToolOutput = useCallback((file: File, sourceToolId: string) => {
    const entry = makeChainOutput(file, sourceToolId);
    setLastToolOutput(entry);
    void saveChainOutput(entry.file, sourceToolId);
    incrementLocalImpact(entry.size, sourceToolId);
    emitToast(POLISH_STRINGS[langRef.current].toastChainSaved(entry.fileName), 'success', 3800);
  }, []);

  const clearToolOutput = useCallback(() => {
    setLastToolOutput(null);
    void clearChainOutput();
  }, []);

  const stageChainFile = useCallback((file: File, sourceToolId: string) => {
    pendingDroppedFileRef.current = file;
    setPendingDroppedFileState(file);
    void savePendingChainFile(file, sourceToolId);
  }, []);

  useEffect(() => {
    let active = true;
    void getPendingChainFile().then((pending) => {
      if (!active || !pending || pendingDroppedFileRef.current) return;
      pendingDroppedFileRef.current = pending.file;
      setPendingDroppedFileState(pending.file);
    });
    void getLatestChainOutput().then((latest) => {
      if (!active || !latest) return;
      setLastToolOutput((prev) => prev ?? latest);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return installDownloadOutputObserver(
      () => activeToolIdRef.current,
      (file, sourceToolId) => {
        recordToolOutput(file, sourceToolId);
      }
    );
  }, [recordToolOutput]);

  const ui = UI_STRINGS[lang] ?? UI_STRINGS.en;

  const contextValue = useMemo<AppContextValue>(
    () => ({
      lang,
      setLang,
      toggleLang,
      theme,
      setTheme,
      toggleTheme,
      t,
      ui,
      favoriteToolIds,
      recentToolIds,
      toggleFavorite,
      isFavorite,
      recordRecentTool,
      clearRecentTools,
      pendingDroppedFile,
      setPendingDroppedFile,
      consumePendingDroppedFile,
      lastToolOutput,
      setActiveToolId,
      recordToolOutput,
      clearToolOutput,
      stageChainFile,
    }),
    [
      lang,
      setLang,
      toggleLang,
      theme,
      setTheme,
      toggleTheme,
      t,
      ui,
      favoriteToolIds,
      recentToolIds,
      toggleFavorite,
      isFavorite,
      recordRecentTool,
      clearRecentTools,
      pendingDroppedFile,
      setPendingDroppedFile,
      consumePendingDroppedFile,
      lastToolOutput,
      setActiveToolId,
      recordToolOutput,
      clearToolOutput,
      stageChainFile,
    ]
  );

  return <AppContext.Provider value={contextValue}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
