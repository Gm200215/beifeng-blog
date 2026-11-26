import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';

export type WorkspaceLang = 'zh' | 'en';
export type WorkspaceTheme = 'light' | 'dark';

interface WorkspaceContextValue {
  lang: WorkspaceLang;
  setLang: (next: WorkspaceLang) => void;
  toggleLang: () => void;
  theme: WorkspaceTheme;
  setSiteDefaultTheme: (next: WorkspaceTheme) => void;
  toggleTheme: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

const LANG_KEY = 'beifeng_workspace_lang';
const LEGACY_THEME_KEY = 'beifeng_workspace_theme';
const THEME_KEY = 'beifeng_workspace_theme_preference';

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<WorkspaceLang>(() => {
    if (typeof window === 'undefined') return 'zh';
    const saved = window.localStorage.getItem(LANG_KEY);
    return saved === 'en' ? 'en' : 'zh';
  });

  const [themePreference, setThemePreference] = useState<WorkspaceTheme | null>(() => {
    if (typeof window === 'undefined') return null;
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    // The old default was always light and was stored even without a user selection.
    return window.localStorage.getItem(LEGACY_THEME_KEY) === 'dark' ? 'dark' : null;
  });
  const [siteDefaultTheme, setSiteDefaultTheme] = useState<WorkspaceTheme>(() =>
    typeof document !== 'undefined' && document.documentElement.dataset.siteTheme === 'dark'
      ? 'dark'
      : 'light'
  );
  const theme = themePreference ?? siteDefaultTheme;

  useEffect(() => {
    window.localStorage.setItem(LANG_KEY, lang);
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  }, [lang]);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    if (themePreference) window.localStorage.setItem(THEME_KEY, themePreference);
  }, [themePreference]);

  const setLang = (next: WorkspaceLang) => setLangState(next);
  const toggleLang = () => setLangState((prev) => (prev === 'zh' ? 'en' : 'zh'));
  const toggleTheme = () =>
    setThemePreference((prev) => ((prev ?? siteDefaultTheme) === 'light' ? 'dark' : 'light'));

  return (
    <WorkspaceContext.Provider
      value={{ lang, setLang, toggleLang, theme, setSiteDefaultTheme, toggleTheme }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used within WorkspaceProvider');
  }
  return ctx;
}
