import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './AuthContext';
import { SessionService } from '../firebase/sessions';

const AccessibilityContext = createContext();

export function getDefaultPreferences() {
  const prefersReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return {
    reducedMotion: Boolean(prefersReduced),
    fontSize: 'normal', // 'normal' | 'large' | 'xl'
    soundEnabled: true,
    volume: 0.4,
    calmTheme: 'sage', // 'sage' | 'lavender' | 'sky'
    visualStimulation: 'standard', // 'standard' | 'calm'
    highContrast: false
  };
}

export function sanitizePreferences(raw, fallback) {
  if (!raw || typeof raw !== 'object') return fallback;
  return {
    reducedMotion:
      typeof raw.reducedMotion === 'boolean' ? raw.reducedMotion : fallback.reducedMotion,
    fontSize: ['normal', 'large', 'xl'].includes(raw.fontSize) ? raw.fontSize : fallback.fontSize,
    soundEnabled:
      typeof raw.soundEnabled === 'boolean' ? raw.soundEnabled : fallback.soundEnabled,
    volume:
      Number.isFinite(Number(raw.volume)) && Number(raw.volume) >= 0.05 && Number(raw.volume) <= 1
        ? Number(raw.volume)
        : fallback.volume,
    calmTheme: ['sage', 'lavender', 'sky'].includes(raw.calmTheme)
      ? raw.calmTheme
      : fallback.calmTheme,
    visualStimulation: ['standard', 'calm'].includes(raw.visualStimulation)
      ? raw.visualStimulation
      : fallback.visualStimulation,
    highContrast:
      typeof raw.highContrast === 'boolean' ? raw.highContrast : fallback.highContrast
  };
}

export function AccessibilityProvider({ children }) {
  const authContext = useAuth();
  const activeUid = authContext?.currentUser?.uid || null;

  const [prefs, setPrefs] = useState(() => getDefaultPreferences());
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const loadedUidRef = useRef('__initial__');

  // Load user-scoped preferences when active account changes; reset cleanly on sign-out
  useEffect(() => {
    let cancelled = false;

    async function loadForUser() {
      const defaults = getDefaultPreferences();
      if (!activeUid) {
        loadedUidRef.current = null;
        if (!cancelled) {
          prefsRef.current = defaults;
          setPrefs(defaults);
        }
        return;
      }

      try {
        const saved = await SessionService.getUserPreferences(activeUid);
        if (!cancelled) {
          loadedUidRef.current = activeUid;
          const next = sanitizePreferences(saved, defaults);
          prefsRef.current = next;
          setPrefs(next);
        }
      } catch {
        if (!cancelled) {
          loadedUidRef.current = activeUid;
          prefsRef.current = defaults;
          setPrefs(defaults);
        }
      }
    }

    loadForUser();
    return () => {
      cancelled = true;
    };
  }, [activeUid]);

  // Apply DOM accessibility attributes & classes immediately
  useEffect(() => {
    if (typeof document === 'undefined' || !document.documentElement) return;
    const root = document.documentElement;

    if (prefs.reducedMotion) root.classList.add('reduced-motion');
    else root.classList.remove('reduced-motion');

    if (prefs.visualStimulation === 'calm') root.classList.add('calm-visuals');
    else root.classList.remove('calm-visuals');

    if (prefs.highContrast) root.classList.add('high-contrast');
    else root.classList.remove('high-contrast');

    root.classList.remove('text-base', 'text-lg', 'text-xl');
    if (prefs.fontSize === 'large') root.classList.add('text-lg');
    else if (prefs.fontSize === 'xl') root.classList.add('text-xl');
    else root.classList.add('text-base');

    if (typeof root.setAttribute === 'function') {
      root.setAttribute('data-luma-theme', prefs.calmTheme);
    }
  }, [prefs]);

  const updatePreference = useCallback(
    (patch) => {
      const current = prefsRef.current;
      const next = sanitizePreferences({ ...current, ...patch }, current);
      prefsRef.current = next;
      setPrefs(next);
      if (activeUid) {
        SessionService.saveUserPreferences(activeUid, next).catch(() => {});
      }
    },
    [activeUid]
  );

  const resetPreferences = useCallback(() => {
    const defaults = getDefaultPreferences();
    prefsRef.current = defaults;
    setPrefs(defaults);
    if (activeUid) {
      SessionService.saveUserPreferences(activeUid, defaults).catch(() => {});
    }
  }, [activeUid]);

  return (
    <AccessibilityContext.Provider
      value={{
        reducedMotion: prefs.reducedMotion,
        setReducedMotion: (v) => updatePreference({ reducedMotion: Boolean(v) }),
        fontSize: prefs.fontSize,
        setFontSize: (v) => updatePreference({ fontSize: v }),
        soundEnabled: prefs.soundEnabled,
        setSoundEnabled: (v) => updatePreference({ soundEnabled: Boolean(v) }),
        volume: prefs.volume,
        setVolume: (v) => updatePreference({ volume: Number(v) }),
        calmTheme: prefs.calmTheme,
        setCalmTheme: (v) => updatePreference({ calmTheme: v }),
        visualStimulation: prefs.visualStimulation,
        setVisualStimulation: (v) => updatePreference({ visualStimulation: v }),
        highContrast: prefs.highContrast,
        setHighContrast: (v) => updatePreference({ highContrast: Boolean(v) }),
        resetPreferences
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

export const useAccessibility = () => useContext(AccessibilityContext);
