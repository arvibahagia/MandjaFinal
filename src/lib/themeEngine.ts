import themeScheduleData from '../data/themeSchedule.json';

export type ThemeId =
  | 'default'
  | 'ramadhan'
  | 'idul-fitri'
  | 'kemerdekaan'
  | 'natal'
  | 'tahun-baru'
  | 'imlek'
  | 'linmas-mendagri';

export type ThemeMode = 'auto' | 'manual';
export type ThemeDecorationLevel = 'full' | 'minimal' | 'colors';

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
  theme_decoration_level?: ThemeDecorationLevel;
  theme_greetings?: Partial<Record<Exclude<ThemeId, 'default'>, string>>;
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
  decorationLevel: ThemeDecorationLevel;
}

export const THEME_IDS: ThemeId[] = [
  'default',
  'ramadhan',
  'idul-fitri',
  'kemerdekaan',
  'natal',
  'tahun-baru',
  'imlek',
  'linmas-mendagri',
];

export const THEME_DECORATION_LEVELS: ThemeDecorationLevel[] = ['full', 'minimal', 'colors'];

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  theme_mode: 'auto',
  active_manual_theme: 'default',
  show_theme_banner: true,
  theme_decoration_level: 'full',
};

export const THEME_CACHE_STORAGE_KEY = 'simandja_theme_cache_v1';
export const THEME_BANNER_DISMISS_PREFIX = 'simandja_theme_banner_dismissed_';

export const THEME_META: Record<ThemeId, ThemeMeta> = {
  default: {
    id: 'default',
    name: 'Default (Resmi SiMandja)',
    shortName: 'Default',
    description: 'Tema resmi hijau emerald & mint khas Satgas Linmas Kecamatan Mandalajati.',
    defaultGreeting: '',
    swatches: ['#0f4635', '#12b57d', '#5eeab4'],
    badgeText: 'Resmi',
    themeColor: '#0f4635',
  },
  ramadhan: {
    id: 'ramadhan',
    name: 'Ramadhan',
    shortName: 'Ramadhan',
    description: 'Nuansa zamrud jernih & emas sampanye dengan ornamen lentera fanous dan bintang 8-sudut.',
    defaultGreeting: 'Marhaban ya Ramadhan',
    swatches: ['#0a382b', '#115744', '#ecc66b'],
    badgeText: 'Islami',
    themeColor: '#0a382b',
  },
  'idul-fitri': {
    id: 'idul-fitri',
    name: 'Idul Fitri',
    shortName: 'Idul Fitri',
    description: 'Nuansa hijau ketupat segar, krem hangat, dan emas lembut untuk hari kemenangan.',
    defaultGreeting: 'Selamat Hari Raya Idul Fitri, Mohon Maaf Lahir & Batin',
    swatches: ['#0d4630', '#176846', '#eab949'],
    badgeText: 'Lebaran',
    themeColor: '#0d4630',
  },
  kemerdekaan: {
    id: 'kemerdekaan',
    name: 'Kemerdekaan RI (17 Agustus)',
    shortName: 'Kemerdekaan RI',
    description: 'Nuansa merah marun merdeka berwibawa, putih mutiara, dan aksen emas Garuda halus.',
    defaultGreeting: 'Dirgahayu Republik Indonesia',
    swatches: ['#7a111d', '#a61b29', '#f3c969'],
    badgeText: 'Nasional',
    themeColor: '#7a111d',
  },
  natal: {
    id: 'natal',
    name: 'Natal',
    shortName: 'Natal',
    description: 'Nuansa hijau pinus Nordik, velvet burgundy, dan emas antik dengan salju 3-lapis halus.',
    defaultGreeting: 'Selamat Hari Natal',
    swatches: ['#0f3b2a', '#8f1f30', '#e8c274'],
    badgeText: 'Perayaan',
    themeColor: '#0f3b2a',
  },
  'tahun-baru': {
    id: 'tahun-baru',
    name: 'Tahun Baru',
    shortName: 'Tahun Baru',
    description: 'Nuansa midnight sapphire modern & emas sampanye dengan kembang api garis halus.',
    defaultGreeting: 'Selamat Tahun Baru',
    swatches: ['#0c1e4a', '#163478', '#f3ca5e'],
    badgeText: 'Tahunan',
    themeColor: '#0c1e4a',
  },
  imlek: {
    id: 'imlek',
    name: 'Imlek',
    shortName: 'Imlek',
    description: 'Nuansa imperial crimson kaya & emas berkilau dengan lampion dan kelopak bunga mei.',
    defaultGreeting: 'Gong Xi Fa Cai',
    swatches: ['#7d1111', '#a81a1a', '#f7c948'],
    badgeText: 'Tradisi',
    themeColor: '#7d1111',
  },
  'linmas-mendagri': {
    id: 'linmas-mendagri',
    name: 'Linmas Mendagri (Permendagri 11/2023)',
    shortName: 'Linmas Mendagri',
    description: 'Seragam abu-abu resmi Satlinmas Permendagri No. 11/2023 dengan bordir emas, aksen perisai merah, dan gelembung chat petugas Linmas.',
    defaultGreeting: 'Siaga Melindungi Masyarakat · Permendagri 11/2023',
    swatches: ['#3c424a', '#5c646e', '#f5c43d'],
    badgeText: 'Resmi RI',
    themeColor: '#3c424a',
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

export function isValidDecorationLevel(value: unknown): value is ThemeDecorationLevel {
  return typeof value === 'string' && (THEME_DECORATION_LEVELS as string[]).includes(value);
}

export function normalizeThemeGreetings(
  raw: unknown
): Partial<Record<Exclude<ThemeId, 'default'>, string>> {
  const result: Partial<Record<Exclude<ThemeId, 'default'>, string>> = {};
  if (!raw || typeof raw !== 'object') return result;
  const src = raw as Record<string, unknown>;
  for (const id of THEME_IDS) {
    if (id === 'default') continue;
    const val = src[id];
    if (typeof val === 'string') {
      const cleaned = val.trim().slice(0, 140);
      if (cleaned) result[id] = cleaned;
    }
  }
  return result;
}

export function normalizeThemeSettings(raw: unknown): ThemeSettings {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const mode: ThemeMode = isValidThemeMode(src.theme_mode) ? src.theme_mode : 'auto';
  const manual: ThemeId = isValidThemeId(src.active_manual_theme)
    ? src.active_manual_theme
    : 'default';
  const showBanner =
    typeof src.show_theme_banner === 'boolean' ? src.show_theme_banner : true;
  const decorationLevel: ThemeDecorationLevel = isValidDecorationLevel(src.theme_decoration_level)
    ? src.theme_decoration_level
    : 'full';
  const greetings = normalizeThemeGreetings(src.theme_greetings);
  const result: ThemeSettings = {
    theme_mode: mode,
    active_manual_theme: manual,
    show_theme_banner: showBanner,
    theme_decoration_level: decorationLevel,
    theme_greetings: greetings,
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
  const decorationLevel: ThemeDecorationLevel = isValidDecorationLevel(
    settings.theme_decoration_level
  )
    ? settings.theme_decoration_level
    : 'full';
  const customGreetings = normalizeThemeGreetings(settings.theme_greetings);

  if (settings.theme_mode === 'manual') {
    const manualTheme = isValidThemeId(settings.active_manual_theme)
      ? settings.active_manual_theme
      : 'default';
    const meta = THEME_META[manualTheme];
    const customGreeting = manualTheme !== 'default' ? customGreetings[manualTheme] : '';
    return {
      theme: manualTheme,
      mode: 'manual',
      greeting:
        manualTheme === 'default'
          ? ''
          : customGreeting ||
            (activeScheduleEntry?.theme === manualTheme
              ? activeScheduleEntry.greeting
              : meta.defaultGreeting),
      source: manualTheme === 'default' ? 'default' : 'manual',
      wibDate,
      activeScheduleEntry,
      nextScheduleEntry,
      showBanner: Boolean(
        settings.show_theme_banner && manualTheme !== 'default' && decorationLevel !== 'colors'
      ),
      decorationLevel,
    };
  }

  // Auto mode
  if (activeScheduleEntry) {
    const customGreeting = customGreetings[activeScheduleEntry.theme];
    return {
      theme: activeScheduleEntry.theme,
      mode: 'auto',
      greeting:
        customGreeting ||
        activeScheduleEntry.greeting ||
        THEME_META[activeScheduleEntry.theme].defaultGreeting,
      source: 'schedule',
      wibDate,
      activeScheduleEntry,
      nextScheduleEntry,
      showBanner: Boolean(settings.show_theme_banner && decorationLevel !== 'colors'),
      decorationLevel,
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
    decorationLevel,
  };
}

export function applyThemeToDocument(
  theme: ThemeId,
  decorationLevel: ThemeDecorationLevel = 'full'
): void {
  if (typeof document === 'undefined') return;
  const safeTheme = isValidThemeId(theme) ? theme : 'default';
  const safeLevel = isValidDecorationLevel(decorationLevel) ? decorationLevel : 'full';
  document.documentElement.setAttribute('data-theme', safeTheme);
  document.documentElement.setAttribute('data-theme-decor', safeLevel);
  const themeColor = THEME_META[safeTheme].themeColor;
  document.documentElement.style.backgroundColor = themeColor;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', themeColor);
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
