import { useCallback, useEffect, useState } from 'react';

function safeGet(key, fallback) {
  try {
    if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.getItem === 'function') {
      return window.localStorage.getItem(key) || fallback;
    }
  } catch {
    // Ignore storage access errors
  }
  return fallback;
}

function safeSet(key, value) {
  try {
    if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.setItem === 'function') {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage access errors
  }
}

function getDefaultGlassMode() {
  if (typeof window === 'undefined') return 'full';
  const saved = safeGet('stepprep_glass', '');
  if (saved === 'full' || saved === 'reduced' || saved === 'off') {
    return saved;
  }
  const narrow = window.innerWidth < 768;
  const lowMem = typeof navigator !== 'undefined' && navigator.deviceMemory && navigator.deviceMemory <= 4;
  return narrow || lowMem ? 'reduced' : 'full';
}

/** Smooth ~300 ms cross-fade of colours instead of an instant flip (skipped for reduced motion). */
function fadeThemeChange() {
  if (typeof document === "undefined") return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const root = document.documentElement;
  root.classList.add("sp-theme-fade");
  clearTimeout(fadeThemeChange.timer);
  fadeThemeChange.timer = setTimeout(() => root.classList.remove("sp-theme-fade"), 360);
}

export function useTheme() {
  const [theme, setThemeState] = useState(() => safeGet('stepprep_theme', 'light'));
  const [density, setDensityState] = useState(() => safeGet('stepprep_density', 'comfortable'));
  const [glassMode, setGlassModeState] = useState(getDefaultGlassMode);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    safeSet('stepprep_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-density', density);
    safeSet('stepprep_density', density);
  }, [density]);

  useEffect(() => {
    document.documentElement.setAttribute('data-glass', glassMode);
    safeSet('stepprep_glass', glassMode);
  }, [glassMode]);

  const toggleTheme = useCallback(() => {
    fadeThemeChange();
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const setTheme = useCallback((nextTheme) => {
    fadeThemeChange();
    setThemeState(nextTheme === 'dark' ? 'dark' : 'light');
  }, []);

  const setDensity = useCallback((nextDensity) => {
    setDensityState(nextDensity === 'compact' ? 'compact' : 'comfortable');
  }, []);

  const setGlassMode = useCallback((nextMode) => {
    if (nextMode === 'full' || nextMode === 'reduced' || nextMode === 'off') {
      setGlassModeState(nextMode);
    }
  }, []);

  return { theme, setTheme, toggleTheme, density, setDensity, glassMode, setGlassMode };
}
