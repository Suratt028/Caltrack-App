// Light/dark choice for the web build. Colours come from the CSS variables in
// src/global.css under :root[data-theme]; native apps stay light.
import { useCallback, useState } from 'react';
import { Platform } from 'react-native';

// Dark values live in src/global.css; set to false to hide the switch.
export const DARK_MODE_READY = true;

export const darkModeAvailable = DARK_MODE_READY && Platform.OS === 'web' && typeof document !== 'undefined';

const STORAGE_KEY = 'caltrack-theme';
// Page background in each theme (--ct-bg). An installed iPhone app paints its status bar with it.
const BAR_COLORS = { light: '#F7F5F0', dark: '#12201A' };

function applyScheme(scheme) {
  document.documentElement.dataset.theme = scheme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR_COLORS[scheme]);
}

function savedOrSystemScheme() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Storage blocked: fall back to the system setting.
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Call once before the first render so the page never flashes the wrong theme. */
export function initColorScheme() {
  if (darkModeAvailable) applyScheme(savedOrSystemScheme());
}

/** @returns {[boolean, () => void]} whether dark mode is on, and a toggle that remembers the choice */
export function useDarkMode() {
  const [dark, setDark] = useState(() => darkModeAvailable && document.documentElement.dataset.theme === 'dark');
  const toggle = useCallback(() => {
    if (!darkModeAvailable) return;
    // Read the page, not local state: Profile and the account menu both have a switch.
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyScheme(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Not remembered; the switch still works for this visit.
    }
    setDark(next === 'dark');
  }, []);
  return [dark, toggle];
}
