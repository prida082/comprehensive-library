import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { translations } from '../i18n.js';

const AppSettingsContext = createContext(null);

/**
 * App-wide appearance settings: dark/light theme + TH/EN language.
 * Both persist to localStorage; the theme is applied as a `dark` class
 * on <html> (Tailwind `darkMode: 'class'`).
 */
export function AppSettingsProvider({ children }) {
  const [theme, setThemeState] = useState(() => localStorage.getItem('lib_theme') || 'light');
  const [lang, setLangState] = useState(() => localStorage.getItem('lib_lang') || 'th');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('lib_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem('lib_lang', lang);
  }, [lang]);

  const t = useCallback(
    (key, params) => {
      const dict = translations[lang] || translations.th;
      let s = dict[key] ?? translations.th[key] ?? key;
      if (params) {
        for (const [k, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, String(v));
      }
      return s;
    },
    [lang]
  );

  const setTheme = useCallback((v) => setThemeState(v === 'dark' ? 'dark' : 'light'), []);
  const setLang = useCallback((v) => setLangState(v === 'en' ? 'en' : 'th'), []);

  return (
    <AppSettingsContext.Provider value={{ theme, setTheme, lang, setLang, t }}>
      {children}
    </AppSettingsContext.Provider>
  );
}

export const useSettings = () => useContext(AppSettingsContext);
