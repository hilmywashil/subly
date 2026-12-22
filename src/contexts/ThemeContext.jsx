import { createContext, useContext, useState, useEffect, useCallback } from 'react';

const ThemeContext = createContext(null);

function resolveIsDark(mode) {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function ThemeProvider({ children, userTheme }) {
  const [theme, setThemeState] = useState(() => {
    try {
      return localStorage.getItem('subly_theme') || 'light';
    } catch {
      return 'light';
    }
  });
  const [isDark, setIsDark] = useState(() => resolveIsDark(theme));

  useEffect(() => {
    if (userTheme && ['light', 'dark', 'system'].includes(userTheme)) {
      setThemeState(userTheme);
      try {
        localStorage.setItem('subly_theme', userTheme);
      } catch {
        // Ignore storage restrictions
      }
    }
  }, [userTheme]);

  useEffect(() => {
    const apply = () => {
      const dark = resolveIsDark(theme);
      setIsDark(dark);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();

    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const handler = () => apply();
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
    return undefined;
  }, [theme]);

  const setTheme = useCallback((nextTheme) => {
    if (!['light', 'dark', 'system'].includes(nextTheme)) return;
    setThemeState(nextTheme);
    try {
      localStorage.setItem('subly_theme', nextTheme);
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(isDark ? 'light' : 'dark');
  }, [isDark, setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, isDark, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
