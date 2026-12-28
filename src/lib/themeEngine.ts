import themeScheduleData from '../data/themeSchedule.json';

export type ThemeId =
  | 'default'
  | 'ramadhan'
  | 'idul-fitri'
  | 'kemerdekaan'
  | 'natal'
  | 'tahun-baru'
  | 'imlek';

export type ThemeMode = 'auto' | 'manual';

export interface ThemeScheduleEntry {
  theme: Exclude<ThemeId, 'default'>;
  start: string; // YYYY-MM-DD (WIB)
  end: string; // YYYY-MM-DD (WIB)
  priority: number;
  greeting: string;
}

export interface ThemeSettings {
  theme_mode: ThemeMode;
  active_manual_theme: ThemeId;
  show_theme_banner: boolean;
  updated_by?: string;
  updated_at?: string;
}

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  shortName: string;
  description: string;
  defaultGreeting: string;
  swatches: [string, string, string];
  badgeText: string;
  themeColor: string;
}

export interface ResolvedThemeInfo {
  theme: ThemeId;
  mode: ThemeMode;
  greeting: string;
  source: 'schedule' | 'manual' | 'default';
  wibDate: string;
  activeScheduleEntry: ThemeScheduleEntry | null;
  nextScheduleEntry: ThemeScheduleEntry | null;
  showBanner: boolean;
}

export const THEME_IDS: ThemeId[] = [
  'default',
  'ramadhan',
  'idul-fitri',
  'kemerdekaan',
  'natal',
  'tahun-baru',
  'imlek',
];

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  theme_mode: 'auto',
  active_manual_theme: 'default',
  show_theme_banner: true,
};

export const THEME_CACHE_STORAGE_KEY = 'simandja_theme_cache_v1';
export const THEME_BANNER_DISMISS_PREFIX = 'simandja_theme_banner_dismissed_';

export const THEME_META: Record<ThemeId, ThemeMeta> = {
  default: {
    id: 'default',
    name: 'Default (Resmi SiMandja)',
    shortName: 'Default',
    description: 'Tema resmi hijau zamrud gelap & mint khas Satgas Linmas Kecamatan Mandalajati.',
    defaultGreeting: '',
    swatches: ['#040b09', '#12b57d', '#5eeab4'],
    badgeText: 'Resmi',
    themeColor: '#040b09',
  },
  ramadhan: {
    id: 'ramadhan',
    name: 'Ramadhan',
    shortName: 'Ramadhan',
    description: 'Nuansa hijau zamrud & emas lembut dengan aksen bulan sabit & lentera minimalis.',
    defaultGreeting: 'Marhaban ya Ramadhan',
    swatches: ['#06241b', '#0f766e', '#e5b95c'],
    badgeText: 'Islami',
    themeColor: '#06241b',
  },
  'idul-fitri': {
    id: 'idul-fitri',
    name: 'Idul Fitri',
    shortName: 'Idul Fitri',
    description: 'Nuansa hijau ketupat, krem bersih, dan aksen emas hangat untuk hari kemenangan.',
    defaultGreeting: 'Selamat Hari Raya Idul Fitri, Mohon Maaf Lahir & Batin',
    swatches: ['#0b3524', '#1f7a4c', '#d4a648'],
    badgeText: 'Lebaran',
    themeColor: '#0b3524',
  },
  kemerdekaan: {
    id: 'kemerdekaan',
    name: 'Kemerdekaan RI (17 Agustus)',
    shortName: 'Kemerdekaan RI',
    description: 'Nuansa merah putih elegan dengan aksen pita tipis penuh semangat kebangsaan.',
    defaultGreeting: 'Dirgahayu Republik Indonesia',
    swatches: ['#4a0c14', '#b91c1c', '#f8fafc'],
    badgeText: 'Nasional',
    themeColor: '#4a0c14',
  },
  natal: {
    id: 'natal',
    name: 'Natal',
    shortName: 'Natal',
    description: 'Nuansa hijau pinus & merah maroon elegan dengan aksen bintang halus.',
    defaultGreeting: 'Selamat Hari Natal',
    swatches: ['#0d2b1f', '#8b1e2d', '#d9b56c'],
    badgeText: 'Perayaan',
    themeColor: '#0d2b1f',
  },
  'tahun-baru': {
    id: 'tahun-baru',
    name: 'Tahun Baru',
    shortName: 'Tahun Baru',
    description: 'Nuansa midnight navy & emas/perak elegan dengan aksen kembang api minimalis.',
    defaultGreeting: 'Selamat Tahun Baru',
    swatches: ['#0b1630', '#1e3a8a', '#f0c363'],
    badgeText: 'Tahunan',
    themeColor: '#0b1630',
  },
  imlek: {
    id: 'imlek',
    name: 'Imlek',
    shortName: 'Imlek',
    description: 'Nuansa merah crimson & emas mewah dengan aksen lampion minimalis.',
    defaultGreeting: 'Gong Xi Fa Cai',
    swatches: ['#450a0a', '#991b1b', '#eab308'],
    badgeText: 'Tradisi',
    themeColor: '#450a0a',
  },
};

export const THEME_SCHEDULE: ThemeScheduleEntry[] = Array.isArray(themeScheduleData)
  ? (themeScheduleData as ThemeScheduleEntry[])
  : [];

const WIB_DATE_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function isValidThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && (THEME_IDS as string[]).includes(value);
}

export function isValidThemeMode(value: unknown): value is ThemeMode {
  return value === 'auto' || value === 'manual';
}

export function normalizeThemeSettings(raw: unknown): ThemeSettings {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const mode: ThemeMode = isValidThemeMode(src.theme_mode) ? src.theme_mode : 'auto';
  const manual: ThemeId = isValidThemeId(src.active_manual_theme)
    ? src.active_manual_theme
    : 'default';
  const showBanner =
    typeof src.show_theme_banner === 'boolean' ? src.show_theme_banner : true;
  const result: ThemeSettings = {
    theme_mode: mode,
    active_manual_theme: manual,
    show_theme_banner: showBanner,
  };
  if (typeof src.updated_by === 'string' && src.updated_by.trim()) {
    result.updated_by = src.updated_by.trim();
  }
  if (typeof src.updated_at === 'string' && src.updated_at.trim()) {
    result.updated_at = src.updated_at.trim();
  }
  return result;
}

/**
 * Returns YYYY-MM-DD in WIB (Asia/Jakarta).
 */
export function getWibDateString(date: Date = new Date()): string {
  const formatted = WIB_DATE_FMT.format(date);
  if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) return formatted;
  const parts = WIB_DATE_FMT.formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${d}`;
}

function getDateSpanDays(start: string, end: string): number {
  const s = Date.parse(`${start}T00:00:00Z`);
  const e = Date.parse(`${end}T00:00:00Z`);
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return Number.MAX_SAFE_INTEGER;
  return Math.round((e - s) / 86_400_000) + 1;
}

/**
 * Resolves the highest-priority active holiday entry for a given YYYY-MM-DD WIB date.
 * Overlap rule: higher `priority` wins; tie-breaker: shorter (more specific) date span wins.
 */
export function getActiveScheduleEntry(
  wibDate: string = getWibDateString(),
  schedule: ThemeScheduleEntry[] = THEME_SCHEDULE
): ThemeScheduleEntry | null {
  const matches = schedule.filter(
    (entry) =>
      entry &&
      isValidThemeId(entry.theme) &&
      (entry.theme as string) !== 'default' &&
      wibDate >= entry.start &&
      wibDate <= entry.end
  );
  if (matches.length === 0) return null;
  matches.sort((a, b) => {
    const prioDiff = (Number(b.priority) || 0) - (Number(a.priority) || 0);
    if (prioDiff !== 0) return prioDiff;
    return getDateSpanDays(a.start, a.end) - getDateSpanDays(b.start, b.end);
  });
  return matches[0];
}

export function getNextScheduleEntry(
  wibDate: string = getWibDateString(),
  schedule: ThemeScheduleEntry[] = THEME_SCHEDULE
): ThemeScheduleEntry | null {
  const upcoming = schedule
    .filter((entry) => entry && isValidThemeId(entry.theme) && entry.start > wibDate)
    .sort((a, b) => a.start.localeCompare(b.start));
  return upcoming[0] ?? null;
}

export function resolveEffectiveTheme(
  settings: ThemeSettings,
  date: Date = new Date(),
  schedule: ThemeScheduleEntry[] = THEME_SCHEDULE
): ResolvedThemeInfo {
  const wibDate = getWibDateString(date);
  const activeScheduleEntry = getActiveScheduleEntry(wibDate, schedule);
  const nextScheduleEntry = getNextScheduleEntry(wibDate, schedule);

  if (settings.theme_mode === 'manual') {
    const manualTheme = isValidThemeId(settings.active_manual_theme)
      ? settings.active_manual_theme
      : 'default';
    const meta = THEME_META[manualTheme];
    return {
      theme: manualTheme,
      mode: 'manual',
      greeting:
        manualTheme === 'default'
          ? ''
          : activeScheduleEntry?.theme === manualTheme
            ? activeScheduleEntry.greeting
            : meta.defaultGreeting,
      source: manualTheme === 'default' ? 'default' : 'manual',
      wibDate,
      activeScheduleEntry,
      nextScheduleEntry,
      showBanner: Boolean(settings.show_theme_banner && manualTheme !== 'default'),
    };
  }

  // Auto mode
  if (activeScheduleEntry) {
    return {
      theme: activeScheduleEntry.theme,
      mode: 'auto',
      greeting: activeScheduleEntry.greeting || THEME_META[activeScheduleEntry.theme].defaultGreeting,
      source: 'schedule',
      wibDate,
      activeScheduleEntry,
      nextScheduleEntry,
      showBanner: Boolean(settings.show_theme_banner),
    };
  }

  return {
    theme: 'default',
    mode: 'auto',
    greeting: '',
    source: 'default',
    wibDate,
    activeScheduleEntry: null,
    nextScheduleEntry,
    showBanner: false,
  };
}

export function applyThemeToDocument(theme: ThemeId): void {
  if (typeof document === 'undefined') return;
  const safeTheme = isValidThemeId(theme) ? theme : 'default';
  document.documentElement.setAttribute('data-theme', safeTheme);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', THEME_META[safeTheme].themeColor);
  }
}

export function saveThemeCache(theme: ThemeId, settings: ThemeSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      THEME_CACHE_STORAGE_KEY,
      JSON.stringify({ theme, settings, cachedAt: Date.now() })
    );
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export function loadThemeCache(): { theme: ThemeId; settings: ThemeSettings } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(THEME_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { theme?: unknown; settings?: unknown };
    const theme = isValidThemeId(parsed?.theme) ? parsed.theme : 'default';
    const settings = normalizeThemeSettings(parsed?.settings);
    return { theme, settings };
  } catch {
    return null;
  }
}

export function formatScheduleDateRange(start: string, end: string): string {
  const fmt = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  });
  const s = new Date(`${start}T12:00:00+07:00`);
  const e = new Date(`${end}T12:00:00+07:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return `${start} – ${end}`;
  return `${fmt.format(s)} – ${fmt.format(e)}`;
}
