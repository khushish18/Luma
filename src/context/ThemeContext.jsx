import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export const THEME_STORAGE_KEY = 'luma_appearance_theme';

export const APPEARANCE_THEMES = [
  {
    id: 'light',
    label: 'Light Mode',
    description: 'Cream & lavender',
    previewBg: '#FFF9EF',
    previewAccent: '#53359B',
    previewBorder: '#EAE1D3'
  },
  {
    id: 'peach-rose',
    label: 'Peach & Rose',
    description: 'Soft pastel',
    previewBg: '#F8EAE4',
    previewAccent: '#C77F83',
    previewBorder: '#E8D1CC'
  }
];

const ThemeContext = createContext(null);

export function sanitizeAppearanceTheme(value) {
  return value === 'peach-rose' ? 'peach-rose' : 'light';
}

export function readStoredAppearanceTheme() {
  try {
    if (typeof localStorage === 'undefined') return 'light';
    return sanitizeAppearanceTheme(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'light';
  }
}

export function persistAppearanceTheme(theme) {
  const normalized = sanitizeAppearanceTheme(theme);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(THEME_STORAGE_KEY, normalized);
    }
  } catch {
    // Ignore storage quota or private browsing errors
  }
  return normalized;
}

export function applyAppearanceThemeToDom(theme) {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const normalized = sanitizeAppearanceTheme(theme);
  const root = document.documentElement;
  if (typeof root.setAttribute === 'function') {
    root.setAttribute('data-luma-appearance', normalized);
  }
  if (root.classList) {
    if (normalized === 'peach-rose') {
      root.classList.add('theme-peach-rose');
    } else {
      root.classList.remove('theme-peach-rose');
    }
  }
}

// Apply stored preference synchronously before initial paint when available
if (typeof document !== 'undefined') {
  applyAppearanceThemeToDom(readStoredAppearanceTheme());
}

export function ThemeProvider({ children }) {
  const [appearanceTheme, setAppearanceThemeState] = useState(() => readStoredAppearanceTheme());

  useEffect(() => {
    applyAppearanceThemeToDom(appearanceTheme);
  }, [appearanceTheme]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onStorage = (e) => {
      if (e.key === THEME_STORAGE_KEY) {
        setAppearanceThemeState(sanitizeAppearanceTheme(e.newValue));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setAppearanceTheme = useCallback((nextTheme) => {
    const normalized = persistAppearanceTheme(nextTheme);
    applyAppearanceThemeToDom(normalized);
    setAppearanceThemeState(normalized);
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        appearanceTheme,
        isPeachRose: appearanceTheme === 'peach-rose',
        setAppearanceTheme,
        themes: APPEARANCE_THEMES
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  const [fallbackTheme, setFallbackTheme] = useState(() => readStoredAppearanceTheme());

  const setFallbackThemeSafe = useCallback((nextTheme) => {
    const normalized = persistAppearanceTheme(nextTheme);
    applyAppearanceThemeToDom(normalized);
    setFallbackTheme(normalized);
  }, []);

  if (ctx) {
    return ctx;
  }

  return {
    appearanceTheme: fallbackTheme,
    isPeachRose: fallbackTheme === 'peach-rose',
    setAppearanceTheme: setFallbackThemeSafe,
    themes: APPEARANCE_THEMES
  };
}
