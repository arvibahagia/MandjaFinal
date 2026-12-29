import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../lib/api';
import {
  DEFAULT_THEME_SETTINGS,
  THEME_SCHEDULE,
  applyThemeToDocument,
  loadThemeCache,
  normalizeThemeSettings,
  resolveEffectiveTheme,
  saveThemeCache,
  type ResolvedThemeInfo,
  type ThemeScheduleEntry,
  type ThemeSettings,
} from '../lib/themeEngine';
import { useAuth } from './AuthContext';

interface ThemeApiResponse {
  settings: ThemeSettings;
  resolved: ResolvedThemeInfo;
  schedule?: ThemeScheduleEntry[];
}

interface ThemeContextValue {
  /** Persisted server settings */
  settings: ThemeSettings;
  /** Server-resolved effective theme info (ignores local preview) */
  serverResolved: ResolvedThemeInfo;
  /** Active display info (reflects local preview when Superadmin previews) */
  activeResolved: ResolvedThemeInfo;
  schedule: ThemeScheduleEntry[];
  loading: boolean;
  isPreviewActive: boolean;
  startPreview: (previewDraft: ThemeSettings) => void;
  clearPreview: () => void;
  refreshTheme: () => Promise<void>;
  saveThemeSettings: (next: Partial<ThemeSettings>) => Promise<ThemeApiResponse>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { subscribeWsEvent } = useAuth();

  const cached = useMemo(() => loadThemeCache(), []);
  const [settings, setSettings] = useState<ThemeSettings>(
    cached?.settings ?? DEFAULT_THEME_SETTINGS
  );
  const [schedule, setSchedule] = useState<ThemeScheduleEntry[]>(THEME_SCHEDULE);
  const [previewDraft, setPreviewDraft] = useState<ThemeSettings | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [tickDate, setTickDate] = useState<Date>(() => new Date());

  const serverResolved = useMemo(
    () => resolveEffectiveTheme(settings, tickDate, schedule),
    [settings, tickDate, schedule]
  );

  const activeResolved = useMemo(() => {
    if (previewDraft) {
      return resolveEffectiveTheme(previewDraft, tickDate, schedule);
    }
    return serverResolved;
  }, [previewDraft, tickDate, schedule, serverResolved]);

  // Apply data-theme and data-theme-decor attributes to <html> whenever active theme changes
  useEffect(() => {
    applyThemeToDocument(activeResolved.theme, activeResolved.decorationLevel);
  }, [activeResolved.theme, activeResolved.decorationLevel]);

  // Keep localStorage FOUC cache synced only to persisted server settings (never preview!)
  useEffect(() => {
    saveThemeCache(serverResolved.theme, settings);
  }, [serverResolved.theme, settings]);

  // Periodically check WIB date rollover (every 5 minutes)
  useEffect(() => {
    const timer = window.setInterval(() => {
      setTickDate(new Date());
    }, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  const refreshTheme = useCallback(async () => {
    try {
      const res = await apiFetch<ThemeApiResponse>('/api/settings/theme');
      if (res?.settings) {
        const normalized = normalizeThemeSettings(res.settings);
        setSettings(normalized);
        if (Array.isArray(res.schedule) && res.schedule.length > 0) {
          setSchedule(res.schedule);
        }
        setTickDate(new Date());
      }
    } catch {
      // Keep current/cached theme gracefully if offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshTheme();
  }, [refreshTheme]);

  // Real-time update across all visitors via WebSocket broadcast
  useEffect(() => {
    return subscribeWsEvent((evt) => {
      if (evt.type === 'theme_settings:updated') {
        const payload = evt.payload as { settings?: ThemeSettings } | undefined;
        if (payload?.settings) {
          setSettings(normalizeThemeSettings(payload.settings));
          setTickDate(new Date());
        } else {
          void refreshTheme();
        }
      }
    });
  }, [subscribeWsEvent, refreshTheme]);

  const startPreview = useCallback((draft: ThemeSettings) => {
    setPreviewDraft(normalizeThemeSettings(draft));
  }, []);

  const clearPreview = useCallback(() => {
    setPreviewDraft(null);
  }, []);

  const saveThemeSettings = useCallback(
    async (next: Partial<ThemeSettings>): Promise<ThemeApiResponse> => {
      const res = await apiFetch<ThemeApiResponse>('/api/settings/theme', {
        method: 'PUT',
        body: JSON.stringify(next),
      });
      if (res?.settings) {
        const normalized = normalizeThemeSettings(res.settings);
        setSettings(normalized);
        setPreviewDraft(null);
        if (Array.isArray(res.schedule) && res.schedule.length > 0) {
          setSchedule(res.schedule);
        }
        setTickDate(new Date());
      }
      return res;
    },
    []
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      settings,
      serverResolved,
      activeResolved,
      schedule,
      loading,
      isPreviewActive: previewDraft !== null,
      startPreview,
      clearPreview,
      refreshTheme,
      saveThemeSettings,
    }),
    [
      settings,
      serverResolved,
      activeResolved,
      schedule,
      loading,
      previewDraft,
      startPreview,
      clearPreview,
      refreshTheme,
      saveThemeSettings,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
