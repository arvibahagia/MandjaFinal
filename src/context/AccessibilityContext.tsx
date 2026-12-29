import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type ColorMode = 'light' | 'dark';
export type CvdMode = 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia';
export type FontScaleMode = 'normal' | 'large' | 'xlarge';

export interface AccessibilitySettings {
  colorMode: ColorMode;
  cvdMode: CvdMode;
  fontScale: FontScaleMode;
  highContrast: boolean;
  readableSpacing: boolean;
  underlineLinks: boolean;
  reduceMotion: boolean;
  focusHighlight: boolean;
}

export const DEFAULT_A11Y_SETTINGS: AccessibilitySettings = {
  colorMode: 'light',
  cvdMode: 'none',
  fontScale: 'normal',
  highContrast: false,
  readableSpacing: false,
  underlineLinks: false,
  reduceMotion: false,
  focusHighlight: false,
};

const STORAGE_KEY = 'simandja_a11y_v1';

const VALID_CVD: CvdMode[] = ['none', 'protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'];
const VALID_SCALE: FontScaleMode[] = ['normal', 'large', 'xlarge'];

function normalizeSettings(raw: Partial<AccessibilitySettings> | null | undefined): AccessibilitySettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_A11Y_SETTINGS;
  return {
    colorMode: raw.colorMode === 'dark' ? 'dark' : 'light',
    cvdMode: VALID_CVD.includes(raw.cvdMode as CvdMode) ? (raw.cvdMode as CvdMode) : 'none',
    fontScale: VALID_SCALE.includes(raw.fontScale as FontScaleMode)
      ? (raw.fontScale as FontScaleMode)
      : 'normal',
    highContrast: Boolean(raw.highContrast),
    readableSpacing: Boolean(raw.readableSpacing),
    underlineLinks: Boolean(raw.underlineLinks),
    reduceMotion: Boolean(raw.reduceMotion),
    focusHighlight: Boolean(raw.focusHighlight),
  };
}

function loadSettings(): AccessibilitySettings {
  if (typeof window === 'undefined') return DEFAULT_A11Y_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_A11Y_SETTINGS;
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_A11Y_SETTINGS;
  }
}

function applyToDocument(s: AccessibilitySettings) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-color-mode', s.colorMode);
  if (s.cvdMode !== 'none') root.setAttribute('data-cvd', s.cvdMode);
  else root.removeAttribute('data-cvd');
  if (s.fontScale !== 'normal') root.setAttribute('data-a11y-text', s.fontScale);
  else root.removeAttribute('data-a11y-text');
  if (s.highContrast) root.setAttribute('data-a11y-contrast', 'high');
  else root.removeAttribute('data-a11y-contrast');
  if (s.readableSpacing) root.setAttribute('data-a11y-spacing', 'wide');
  else root.removeAttribute('data-a11y-spacing');
  if (s.underlineLinks) root.setAttribute('data-a11y-links', 'underline');
  else root.removeAttribute('data-a11y-links');
  if (s.reduceMotion) root.setAttribute('data-a11y-motion', 'reduce');
  else root.removeAttribute('data-a11y-motion');
  if (s.focusHighlight) root.setAttribute('data-a11y-focus', 'strong');
  else root.removeAttribute('data-a11y-focus');
}

interface AccessibilityContextValue {
  settings: AccessibilitySettings;
  isPanelOpen: boolean;
  setPanelOpen: (open: boolean) => void;
  togglePanel: () => void;
  setColorMode: (mode: ColorMode) => void;
  toggleColorMode: () => void;
  updateSettings: (patch: Partial<AccessibilitySettings>) => void;
  resetAccessibility: () => void;
  activeA11yCount: number;
}

const AccessibilityContext = createContext<AccessibilityContextValue | null>(null);

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AccessibilitySettings>(() => loadSettings());
  const [isPanelOpen, setPanelOpen] = useState(false);

  useEffect(() => {
    applyToDocument(settings);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  const setColorMode = useCallback((mode: ColorMode) => {
    setSettings((prev) => ({ ...prev, colorMode: mode }));
  }, []);

  const toggleColorMode = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      colorMode: prev.colorMode === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const updateSettings = useCallback((patch: Partial<AccessibilitySettings>) => {
    setSettings((prev) => normalizeSettings({ ...prev, ...patch }));
  }, []);

  const resetAccessibility = useCallback(() => {
    setSettings((prev) => ({
      ...DEFAULT_A11Y_SETTINGS,
      colorMode: prev.colorMode,
    }));
  }, []);

  const togglePanel = useCallback(() => {
    setPanelOpen((prev) => !prev);
  }, []);

  const activeA11yCount = useMemo(() => {
    let count = 0;
    if (settings.cvdMode !== 'none') count++;
    if (settings.fontScale !== 'normal') count++;
    if (settings.highContrast) count++;
    if (settings.readableSpacing) count++;
    if (settings.underlineLinks) count++;
    if (settings.reduceMotion) count++;
    if (settings.focusHighlight) count++;
    return count;
  }, [settings]);

  const value = useMemo<AccessibilityContextValue>(
    () => ({
      settings,
      isPanelOpen,
      setPanelOpen,
      togglePanel,
      setColorMode,
      toggleColorMode,
      updateSettings,
      resetAccessibility,
      activeA11yCount,
    }),
    [
      settings,
      isPanelOpen,
      togglePanel,
      setColorMode,
      toggleColorMode,
      updateSettings,
      resetAccessibility,
      activeA11yCount,
    ]
  );

  return (
    <AccessibilityContext.Provider value={value}>{children}</AccessibilityContext.Provider>
  );
}

export function useAccessibility(): AccessibilityContextValue {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error('useAccessibility must be used within AccessibilityProvider');
  }
  return ctx;
}
