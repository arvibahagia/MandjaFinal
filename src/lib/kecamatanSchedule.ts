import holidays from './nationalHolidays.json';
import type {
  ScheduleMemberRow,
  ShiftCode,
  ShiftLegendMap,
  UnitAbsensi,
  UnitShiftSchedule,
} from '../types';

export type { ShiftCode, ShiftLegendMap };

export function getNonShiftStatus(date: Date = new Date()) {
  const wibDateStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);

  const year = wibDateStr.slice(0, 4) as keyof typeof holidays;
  const dayOfWeek = new Date(`${wibDateStr}T00:00:00+07:00`).getDay(); // 0 = Minggu, 6 = Sabtu

  const nationalHoliday = holidays[year]?.find((h) => h.date === wibDateStr);

  if (nationalHoliday) {
    return { isOff: true, status: 'Libur', reason: nationalHoliday.name };
  }

  if (dayOfWeek === 0 || dayOfWeek === 6) {
    return {
      isOff: true,
      status: 'Libur',
      reason: dayOfWeek === 6 ? 'Libur Akhir Pekan (Sabtu)' : 'Libur Akhir Pekan (Minggu)',
    };
  }

  return { isOff: false, status: 'Masuk', reason: 'Hari Kerja Normal' };
}

export interface ShiftCodeMeta {
  short: string;
  label: string;
  cellClass: string;
  badgeClass: string;
}

export const SHIFT_CODE_META: Record<ShiftCode, ShiftCodeMeta> = {
  P: {
    short: 'P',
    label: 'Masuk Pagi (07:00–19:00 WIB)',
    cellClass: 'bg-lime-500 text-slate-950',
    badgeClass: 'bg-lime-100 text-lime-950 border-lime-400',
  },
  M: {
    short: 'M',
    label: 'Masuk Malam (19:00–07:00 WIB)',
    cellClass: 'bg-red-500 text-white',
    badgeClass: 'bg-red-100 text-red-900 border-red-300',
  },
  L: {
    short: 'L',
    label: 'Lepas Piket / Libur',
    cellClass: 'bg-yellow-300 text-slate-950',
    badgeClass: 'bg-yellow-100 text-yellow-900 border-yellow-300',
  },
  N: {
    short: 'N',
    label: 'Non Shift (08:00–16:00 WIB)',
    cellClass: 'bg-sky-400 text-slate-950',
    badgeClass: 'bg-sky-100 text-sky-950 border-sky-300',
  },
};

export interface ResolvedShiftLegendItem {
  short: ShiftCode;
  color: string;
  textColor: string;
  rgb: [number, number, number];
  textRgb: [number, number, number];
  label: string;
}

export const DEFAULT_SHIFT_LEGEND: Record<ShiftCode, { color: string; label: string }> = {
  P: { color: '#84cc16', label: 'Masuk Pagi (07:00–19:00 WIB)' },
  M: { color: '#ef4444', label: 'Masuk Malam (19:00–07:00 WIB)' },
  L: { color: '#fde047', label: 'Lepas Piket / Libur' },
  N: { color: '#38bdf8', label: 'Non Shift (08:00–16:00 WIB)' },
};

export const SHIFT_COLOR_PRESETS: Array<{ name: string; hex: string }> = [
  { name: 'Hijau Lime', hex: '#84cc16' },
  { name: 'Hijau Zamrud', hex: '#10b981' },
  { name: 'Merah', hex: '#ef4444' },
  { name: 'Kuning', hex: '#fde047' },
  { name: 'Oranye', hex: '#f97316' },
  { name: 'Biru Langit', hex: '#38bdf8' },
  { name: 'Biru Tua', hex: '#2563eb' },
  { name: 'Ungu', hex: '#a855f7' },
  { name: 'Merah Muda', hex: '#ec4899' },
  { name: 'Abu-abu', hex: '#cbd5e1' },
];

export function normalizeHexColor(input: string | undefined, fallback: string): string {
  const cleaned = String(input ?? '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
    return (
      '#' +
      cleaned[1] +
      cleaned[1] +
      cleaned[2] +
      cleaned[2] +
      cleaned[3] +
      cleaned[3]
    ).toLowerCase();
  }
  return fallback;
}

export function hexToRgb(hex: string): [number, number, number] {
  const safe = normalizeHexColor(hex, '#84cc16');
  return [
    parseInt(safe.slice(1, 3), 16),
    parseInt(safe.slice(3, 5), 16),
    parseInt(safe.slice(5, 7), 16),
  ];
}

export function getContrastTextColor(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.58 ? '#0f172a' : '#ffffff';
}

export function resolveShiftLegend(
  custom?: ShiftLegendMap
): Record<ShiftCode, ResolvedShiftLegendItem> {
  const build = (code: ShiftCode): ResolvedShiftLegendItem => {
    const def = DEFAULT_SHIFT_LEGEND[code];
    const entry = custom?.[code];
    const color = normalizeHexColor(entry?.color, def.color);
    const label = entry?.label?.trim() ? entry.label.trim() : def.label;
    const textColor = getContrastTextColor(color);
    return {
      short: code,
      color,
      textColor,
      rgb: hexToRgb(color),
      textRgb: hexToRgb(textColor),
      label,
    };
  };
  return {
    P: build('P'),
    M: build('M'),
    L: build('L'),
    N: build('N'),
  };
}

export const MONTH_NAMES_ID = [
  'JANUARI',
  'FEBRUARI',
  'MARET',
  'APRIL',
  'MEI',
  'JUNI',
  'JULI',
  'AGUSTUS',
  'SEPTEMBER',
  'OKTOBER',
  'NOVEMBER',
  'DESEMBER',
];

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function formatMonthYearIndo(year: number, month: number): string {
  const mName = MONTH_NAMES_ID[Math.max(0, Math.min(11, month - 1))] || 'DESEMBER';
  return `${mName} ${year}`;
}

export function isWeekendDay(year: number, month: number, day: number): boolean {
  const total = daysInMonth(year, month);
  if (day < 1 || day > total) return false;
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return dow === 0 || dow === 6;
}

export function getTanggalMerahDesember2026(day: number): string | null {
  if (day === 25) return 'Hari Raya Natal';
  return null;
}

export function isWeekendDesember2026(day: number): boolean {
  return isWeekendDay(2026, 12, day);
}

export interface KecamatanScheduleMember extends ScheduleMemberRow {
  no: number;
  nama: string;
  pppkPw?: boolean;
  days: ShiftCode[];
}

export const KECAMATAN_DESEMBER_2026: KecamatanScheduleMember[] = [
  {
    no: 1,
    nama: 'WAWAN SUWANDA',
    pppkPw: true,
    assignmentType: 'shift',
    days: [
      'P', 'M', 'M', 'L', 'L', 'M', 'M', 'L', 'L', 'P',
      'P', 'M', 'M', 'L', 'L', 'P', 'P', 'M', 'M', 'L',
      'L', 'M', 'M', 'L', 'L', 'P', 'P', 'M', 'M', 'L', 'L',
    ],
  },
  {
    no: 2,
    nama: 'M. SYARIF MAHPUDIN',
    pppkPw: false,
    assignmentType: 'shift',
    days: [
      'M', 'L', 'L', 'P', 'P', 'M', 'M', 'L', 'L', 'P',
      'P', 'M', 'M', 'L', 'L', 'M', 'M', 'L', 'L', 'P',
      'P', 'M', 'M', 'L', 'L', 'P', 'P', 'M', 'M', 'L', 'L',
    ],
  },
  {
    no: 3,
    nama: 'EGI HERMANSAH',
    pppkPw: false,
    assignmentType: 'shift',
    days: [
      'M', 'L', 'L', 'P', 'P', 'M', 'M', 'L', 'L', 'M',
      'M', 'L', 'L', 'P', 'P', 'M', 'M', 'L', 'L', 'P',
      'P', 'M', 'M', 'L', 'L', 'M', 'M', 'L', 'L', 'P', 'P',
    ],
  },
  {
    no: 4,
    nama: 'ENDANG GUMBIRA',
    pppkPw: true,
    assignmentType: 'shift',
    days: [
      'M', 'L', 'L', 'M', 'M', 'L', 'L', 'P', 'P', 'M',
      'M', 'L', 'L', 'P', 'P', 'M', 'M', 'L', 'L', 'M',
      'M', 'L', 'L', 'P', 'P', 'M', 'M', 'L', 'L', 'P', 'P',
    ],
  },
  {
    no: 5,
    nama: 'OHAN ROHANA',
    pppkPw: false,
    assignmentType: 'shift',
    days: [
      'L', 'P', 'P', 'M', 'M', 'L', 'L', 'P', 'P', 'M',
      'M', 'L', 'L', 'M', 'M', 'L', 'L', 'P', 'P', 'M',
      'M', 'L', 'L', 'P', 'P', 'M', 'M', 'L', 'L', 'M', 'M',
    ],
  },
  {
    no: 6,
    nama: 'SIGIT ARDITIO. J',
    pppkPw: false,
    assignmentType: 'shift',
    days: [
      'L', 'P', 'P', 'M', 'M', 'L', 'L', 'M', 'M', 'L',
      'L', 'P', 'P', 'M', 'M', 'L', 'L', 'P', 'P', 'M',
      'M', 'L', 'L', 'M', 'M', 'L', 'L', 'P', 'P', 'M', 'M',
    ],
  },
  {
    no: 7,
    nama: 'YUSUF TAUFIK',
    pppkPw: false,
    assignmentType: 'shift',
    days: [
      'L', 'M', 'M', 'L', 'L', 'P', 'P', 'M', 'M', 'L',
      'L', 'P', 'P', 'M', 'M', 'L', 'L', 'M', 'M', 'L',
      'L', 'P', 'P', 'M', 'M', 'L', 'L', 'P', 'P', 'M', 'M',
    ],
  },
  {
    no: 8,
    nama: 'AA BAHAGIA',
    pppkPw: false,
    assignmentType: 'shift',
    days: [
      'P', 'M', 'M', 'L', 'L', 'P', 'P', 'M', 'M', 'L',
      'L', 'M', 'M', 'L', 'L', 'P', 'P', 'M', 'M', 'L',
      'L', 'P', 'P', 'M', 'M', 'L', 'L', 'M', 'M', 'L', 'L',
    ],
  },
  {
    no: 9,
    nama: 'FITRA AKBAR. N',
    pppkPw: true,
    assignmentType: 'non_shift',
    days: [
      'N', 'N', 'N', 'N', 'L', 'L', 'N', 'N', 'N', 'N',
      'N', 'L', 'L', 'N', 'N', 'N', 'N', 'N', 'L', 'L',
      'N', 'N', 'N', 'N', 'N', 'L', 'L', 'N', 'N', 'N', 'N',
    ],
  },
  {
    no: 10,
    nama: 'REZDI ROHMATULOH',
    pppkPw: true,
    assignmentType: 'non_shift',
    days: [
      'N', 'N', 'N', 'N', 'L', 'L', 'N', 'N', 'N', 'N',
      'N', 'L', 'L', 'N', 'N', 'N', 'N', 'N', 'L', 'L',
      'N', 'N', 'N', 'N', 'N', 'L', 'L', 'N', 'N', 'N', 'N',
    ],
  },
];

export const KECAMATAN_MEMBER_NAMES: string[] = KECAMATAN_DESEMBER_2026.map((m) => m.nama);

export function createDefaultKecamatanDesember2026Schedule(): UnitShiftSchedule {
  return {
    id: 'Satgas Linmas Kecamatan::2026-12',
    unitTugas: 'Satgas Linmas Kecamatan',
    year: 2026,
    month: 12,
    title: 'JADWAL PIKET ANGGOTA SATGAS LINMAS KECAMATAN MANDALAJATI BULAN DESEMBER 2026',
    note: 'Catatan : untuk yg non shift bila mana ada kegiatan di hari sabtu/minggu mohon untuk menyesuaikan',
    signatoryTitle: 'Kasi. Ketentraman dan Ketertiban',
    signatoryName: 'OLEH SOLIHIN, SHI',
    signatoryNip: 'NIP. 19690519 199803 1 004',
    members: KECAMATAN_DESEMBER_2026.map((m) => ({
      no: m.no,
      nama: m.nama,
      pppkPw: Boolean(m.pppkPw),
      assignmentType: m.assignmentType,
      days: [...m.days],
    })),
    sourceType: 'manual',
    updatedBy: 'Sistem SiMandja',
    updatedAt: new Date().toISOString(),
  };
}

function detectRepeatingCyclePeriod(days: ShiftCode[]): { period: number; template: ShiftCode[] } | null {
  const n = days.length;
  if (n < 2) return null;
  if (new Set(days).size === 1) {
    return { period: 1, template: [days[0]] };
  }

  let best: { period: number; ratio: number } | null = null;
  const maxPeriod = Math.floor(n * 0.6);

  for (let p = 2; p <= maxPeriod; p++) {
    const overlap = n - p;
    if (overlap < 3) continue;
    let matches = 0;
    for (let i = p; i < n; i++) {
      if (days[i] === days[i - p]) matches++;
    }
    const ratio = matches / overlap;
    if (ratio === 1) {
      best = { period: p, ratio: 1 };
      break;
    }
    if (ratio >= 0.85) {
      if (!best || ratio > best.ratio) {
        best = { period: p, ratio };
      }
    }
  }

  if (!best) return null;

  // Majority-vote template per phase so 1-2 manual swaps in the previous month don't corrupt the cycle
  const template: ShiftCode[] = [];
  for (let phase = 0; phase < best.period; phase++) {
    const counts: Record<ShiftCode, number> = { P: 0, M: 0, L: 0, N: 0 };
    for (let i = phase; i < n; i += best.period) {
      counts[days[i]]++;
    }
    let chosen: ShiftCode = days[phase];
    let maxCount = -1;
    for (const code of ['P', 'M', 'L', 'N'] as ShiftCode[]) {
      if (counts[code] > maxCount) {
        maxCount = counts[code];
        chosen = code;
      }
    }
    template.push(chosen);
  }

  return { period: best.period, template };
}

function continueNonShiftByWeekday(
  prevDays: ShiftCode[],
  sourceYear: number,
  sourceMonth: number,
  nextYear: number,
  nextMonth: number
): ShiftCode[] {
  const totalNextDays = daysInMonth(nextYear, nextMonth);
  const weekdayCounts: Record<number, Record<ShiftCode, number>> = {
    0: { P: 0, M: 0, L: 0, N: 0 },
    1: { P: 0, M: 0, L: 0, N: 0 },
    2: { P: 0, M: 0, L: 0, N: 0 },
    3: { P: 0, M: 0, L: 0, N: 0 },
    4: { P: 0, M: 0, L: 0, N: 0 },
    5: { P: 0, M: 0, L: 0, N: 0 },
    6: { P: 0, M: 0, L: 0, N: 0 },
  };

  for (let i = 0; i < prevDays.length; i++) {
    const dow = new Date(Date.UTC(sourceYear, sourceMonth - 1, i + 1)).getUTCDay();
    const code = prevDays[i] || 'L';
    weekdayCounts[dow][code]++;
  }

  const weekdayTemplate: Record<number, ShiftCode> = {};
  for (let dow = 0; dow <= 6; dow++) {
    const c = weekdayCounts[dow];
    let bestCode: ShiftCode = dow === 0 || dow === 6 ? 'L' : 'N';
    let bestCount = 0;
    for (const code of ['N', 'L', 'P', 'M'] as ShiftCode[]) {
      if (c[code] > bestCount) {
        bestCount = c[code];
        bestCode = code;
      }
    }
    weekdayTemplate[dow] = bestCode;
  }

  return Array.from({ length: totalNextDays }, (_, i) => {
    const dow = new Date(Date.UTC(nextYear, nextMonth - 1, i + 1)).getUTCDay();
    return weekdayTemplate[dow];
  });
}

export function continueMemberShiftDays(
  prevDays: ShiftCode[],
  nextYear: number,
  nextMonth: number,
  sourceYear?: number,
  sourceMonth?: number
): ShiftCode[] {
  const totalNextDays = daysInMonth(nextYear, nextMonth);
  if (prevDays.length === 0) {
    return Array.from({ length: totalNextDays }, () => 'L');
  }

  const nonShiftCount = prevDays.filter((c) => c === 'N').length;
  const shiftWorkCount = prevDays.filter((c) => c === 'P' || c === 'M').length;
  if (nonShiftCount >= 5 && shiftWorkCount === 0) {
    if (sourceYear && sourceMonth) {
      return continueNonShiftByWeekday(prevDays, sourceYear, sourceMonth, nextYear, nextMonth);
    }
    return Array.from({ length: totalNextDays }, (_, i) =>
      isWeekendDay(nextYear, nextMonth, i + 1) ? 'L' : 'N'
    );
  }

  // 1) Prioritize exact repeating cycle detection from previous month (supports ANY cycle length: 2, 3, 4, 6, 7, 8, 10, 12, 16, ...)
  const detected = detectRepeatingCyclePeriod(prevDays);
  if (detected) {
    return Array.from({ length: totalNextDays }, (_, i) => {
      return detected.template[(prevDays.length + i) % detected.period];
    });
  }

  // 2) Fallback: continue dominant run-block pattern from end of previous month
  const runLengths: number[] = [];
  let rLen = 1;
  for (let i = 1; i < prevDays.length; i++) {
    if (prevDays[i] === prevDays[i - 1]) rLen++;
    else {
      runLengths.push(rLen);
      rLen = 1;
    }
  }
  const blockSize =
    runLengths.length > 0
      ? Math.max(1, Math.min(4, Math.round(runLengths.reduce((a, b) => a + b, 0) / runLengths.length)))
      : 2;

  const last = prevDays[prevDays.length - 1];
  let trailingRun = 0;
  for (let i = prevDays.length - 1; i >= 0; i--) {
    if (prevDays[i] === last) trailingRun++;
    else break;
  }

  const out: ShiftCode[] = [];
  let idx = 0;
  const rem = trailingRun % blockSize;
  if (rem > 0) {
    for (let k = 0; k < blockSize - rem && idx < totalNextDays; k++) {
      out.push(last);
      idx++;
    }
  }

  const recentWindow = prevDays.slice(-16);
  const nextAfter = (code: ShiftCode): ShiftCode => {
    if (code === 'P') return 'M';
    if (code === 'M') return 'L';
    if (code === 'N') return 'L';
    let toP = 0;
    let toM = 0;
    for (let i = 0; i < recentWindow.length - 1; i++) {
      if (recentWindow[i] === 'L' && recentWindow[i + 1] === 'P') toP++;
      if (recentWindow[i] === 'L' && recentWindow[i + 1] === 'M') toM++;
    }
    return toM > toP ? 'M' : 'P';
  };

  let currentCode = nextAfter(last);
  while (idx < totalNextDays) {
    for (let k = 0; k < blockSize && idx < totalNextDays; k++) {
      out.push(currentCode);
      idx++;
    }
    currentCode = nextAfter(currentCode);
  }

  return out;
}

export function buildNextMonthSchedule(
  source: UnitShiftSchedule,
  updatedBy = 'Sistem SiMandja'
): UnitShiftSchedule {
  const nextMonth = source.month === 12 ? 1 : source.month + 1;
  const nextYear = source.month === 12 ? source.year + 1 : source.year;
  const unitLabel =
    source.unitTugas === 'Satgas Linmas Kecamatan'
      ? 'SATGAS LINMAS KECAMATAN MANDALAJATI'
      : `SATLINMAS KELURAHAN ${source.unitTugas.toUpperCase()}`;

  return {
    id: `${source.unitTugas}::${nextYear}-${String(nextMonth).padStart(2, '0')}`,
    unitTugas: source.unitTugas,
    year: nextYear,
    month: nextMonth,
    title: `JADWAL PIKET ANGGOTA ${unitLabel} BULAN ${formatMonthYearIndo(nextYear, nextMonth)}`,
    note: source.note,
    signatoryTitle: source.signatoryTitle,
    signatoryName: source.signatoryName,
    signatoryNip: source.signatoryNip,
    ...(source.shiftLegend ? { shiftLegend: source.shiftLegend } : {}),
    members: source.members.map((m, idx) => ({
      no: m.no || idx + 1,
      nama: m.nama,
      pppkPw: Boolean(m.pppkPw),
      ...(m.assignmentType ? { assignmentType: m.assignmentType } : {}),
      days: continueMemberShiftDays(m.days, nextYear, nextMonth, source.year, source.month),
    })),
    sourceType: 'auto',
    updatedBy,
    updatedAt: new Date().toISOString(),
  };
}

export function getScheduleKey(unitTugas: UnitAbsensi, year: number, month: number): string {
  return `${unitTugas}::${year}-${String(month).padStart(2, '0')}`;
}

export function normalizeScheduleMemberName(name: string): string {
  return String(name || '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isSameScheduleMemberName(a: string, b: string): boolean {
  const na = normalizeScheduleMemberName(a);
  const nb = normalizeScheduleMemberName(b);
  if (!na || !nb) return false;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;
  const compactA = na.replace(/\s+/g, '');
  const compactB = nb.replace(/\s+/g, '');
  return compactA === compactB || compactA.includes(compactB) || compactB.includes(compactA);
}

/**
 * Memilih jadwal piket default berdasarkan bulan saat ini (WIB):
 * 1. Prioritas utama: jadwal bulan saat ini (currentYear, currentMonth).
 * 2. Jika belum ada jadwal bulan saat ini: pilih jadwal terdekat yang sudah berjalan (<= bulan ini),
 *    JANGAN melompat ke jadwal bulan depan yang baru di-generate admin jika belum memasuki bulan tersebut.
 * 3. Fallback terakhir: jadwal paling awal jika hanya ada jadwal bulan mendatang.
 */
export function pickDefaultScheduleForMonth(
  schedules: UnitShiftSchedule[],
  currentYear: number,
  currentMonth: number
): UnitShiftSchedule | null {
  if (!Array.isArray(schedules) || schedules.length === 0) return null;

  const exactCurrent = schedules.find(
    (s) => s.year === currentYear && s.month === currentMonth
  );
  if (exactCurrent) return exactCurrent;

  const currentMonthKey = currentYear * 12 + currentMonth;
  const pastOrCurrent = schedules
    .filter((s) => s.year * 12 + s.month <= currentMonthKey)
    .sort((a, b) => (b.year !== a.year ? b.year - a.year : b.month - a.month));
  if (pastOrCurrent.length > 0) return pastOrCurrent[0];

  const earliestUpcoming = schedules
    .slice()
    .sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));
  return earliestUpcoming[0] || null;
}

export interface ClockInWindowStatus {
  allowed: boolean;
  openLabel: string;
  reason?: string;
}

export interface ShiftWindowOptions {
  kegiatanFleksibel?: boolean;
  isWfh?: boolean;
  isDinasLuar?: boolean;
  shiftHours?: import('../types').ShiftHoursConfig;
}

const FALLBACK_SHIFT_HOURS: import('../types').ShiftHoursConfig = {
  pagiStart: '07:00',
  pagiEnd: '19:00',
  malamStart: '19:00',
  malamEnd: '07:00',
  nonShiftStart: '08:00',
  nonShiftEnd: '16:00',
  earlyClockInMinutes: 60,
  reminderBeforeMinutes: 60,
};

function parseHmToMinutes(raw: string | undefined, fallback: string): number {
  const value = /^([01]\d|2[0-3]):([0-5]\d)$/.test(String(raw || '').trim())
    ? String(raw).trim()
    : fallback;
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}

function formatMinutesToHm(mins: number): string {
  const wrapped = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getClockInWindowStatus(
  shift: 'Pagi' | 'Malam' | 'Non Shift',
  wibHour: number,
  wibMinute: number,
  options?: ShiftWindowOptions
): ClockInWindowStatus {
  if (options?.isDinasLuar || options?.isWfh) {
    return { allowed: true, openLabel: 'Jadwal Sendiri' };
  }
  const cfg = { ...FALLBACK_SHIFT_HOURS, ...(options?.shiftHours || {}) };
  const earlyMins = Math.min(180, Math.max(0, Number(cfg.earlyClockInMinutes ?? 60)));
  const totalMins = wibHour * 60 + wibMinute;

  if (shift === 'Pagi') {
    const startMins = parseHmToMinutes(cfg.pagiStart, '07:00');
    const endMins = parseHmToMinutes(cfg.pagiEnd, '19:00');
    const openMins = Math.max(0, startMins - earlyMins);
    const openLabel = `${formatMinutesToHm(openMins)} WIB`;
    const startLabel = formatMinutesToHm(startMins);
    const endLabel = formatMinutesToHm(endMins);
    if (totalMins < openMins) {
      return {
        allowed: false,
        openLabel,
        reason: `Absensi Shift Pagi (${startLabel}–${endLabel} WIB) baru dibuka mulai pukul ${openLabel}.`,
      };
    }
    if (endMins > startMins && totalMins >= endMins) {
      return {
        allowed: false,
        openLabel: `${formatMinutesToHm(openMins)}–${endLabel} WIB`,
        reason: `Waktu Shift Pagi (${startLabel}–${endLabel} WIB) telah berakhir pada pukul ${endLabel} WIB.`,
      };
    }
    return { allowed: true, openLabel };
  }

  if (shift === 'Malam') {
    const startMins = parseHmToMinutes(cfg.malamStart, '19:00');
    const endMins = parseHmToMinutes(cfg.malamEnd, '07:00');
    const openMins = ((startMins - earlyMins) % 1440 + 1440) % 1440;
    const openLabel = `${formatMinutesToHm(openMins)} WIB`;
    const startLabel = formatMinutesToHm(startMins);
    const endLabel = formatMinutesToHm(endMins);
    // Shift malam lintas tengah malam: tertutup di antara endMins s.d. openMins
    if (openMins > endMins && totalMins >= endMins && totalMins < openMins) {
      return {
        allowed: false,
        openLabel,
        reason: `Absensi Shift Malam (${startLabel}–${endLabel} WIB) baru dibuka mulai pukul ${openLabel}.`,
      };
    }
    return { allowed: true, openLabel };
  }

  // Non Shift atau fleksibel saat mode Kegiatan Fleksibel / WFH P3K aktif
  if (options?.kegiatanFleksibel || options?.isWfh) {
    return { allowed: true, openLabel: 'Fleksibel' };
  }
  const nsStart = parseHmToMinutes(cfg.nonShiftStart, '08:00');
  const nsEnd = parseHmToMinutes(cfg.nonShiftEnd, '16:00');
  const nsOpen = Math.max(0, nsStart - earlyMins);
  const nsOpenLabel = `${formatMinutesToHm(nsOpen)} WIB`;
  if (totalMins < nsOpen) {
    return {
      allowed: false,
      openLabel: nsOpenLabel,
      reason: `Absensi Non Shift (${formatMinutesToHm(nsStart)}–${formatMinutesToHm(nsEnd)} WIB) dibuka mulai pukul ${nsOpenLabel} (atau aktifkan Mode Kegiatan/Pulang Fleksibel).`,
    };
  }
  return { allowed: true, openLabel: nsOpenLabel };
}

export interface ClockOutLockStatus {
  canClockOut: boolean;
  unlockLabel: string;
  reason?: string;
  /** True untuk Non Shift standar sebelum jam pulang: masih bisa pulang fleksibel jika menyertakan alasan */
  allowFlexibleExit?: boolean;
}

export function getClockOutLockStatus(
  shift: 'Pagi' | 'Malam' | 'Non Shift',
  waktuMasukIso: string,
  now: Date = new Date(),
  options?: ShiftWindowOptions
): ClockOutLockStatus {
  if (options?.isDinasLuar || options?.isWfh) {
    return {
      canClockOut: true,
      unlockLabel: options.isDinasLuar ? 'Jadwal Dinas Luar' : 'Jadwal WFH',
      allowFlexibleExit: true,
    };
  }
  const cfg = { ...FALLBACK_SHIFT_HOURS, ...(options?.shiftHours || {}) };
  const pagiStart = parseHmToMinutes(cfg.pagiStart, '07:00');
  const pagiEnd = parseHmToMinutes(cfg.pagiEnd, '19:00');
  const malamStart = parseHmToMinutes(cfg.malamStart, '19:00');
  const malamEnd = parseHmToMinutes(cfg.malamEnd, '07:00');
  const nsStart = parseHmToMinutes(cfg.nonShiftStart, '08:00');
  const nsEnd = parseHmToMinutes(cfg.nonShiftEnd, '16:00');

  const inMs = new Date(waktuMasukIso).getTime();
  if (Number.isNaN(inMs)) {
    return {
      canClockOut: true,
      unlockLabel:
        shift === 'Pagi'
          ? `${formatMinutesToHm(pagiEnd)} WIB`
          : shift === 'Malam'
            ? `${formatMinutesToHm(malamEnd)} WIB`
            : `${formatMinutesToHm(nsEnd)} WIB`,
    };
  }

  const WIB_OFFSET_MS = 7 * 3600 * 1000;
  const nowWibMs = now.getTime() + WIB_OFFSET_MS;
  const inWib = new Date(inMs + WIB_OFFSET_MS);
  const y = inWib.getUTCFullYear();
  const m = inWib.getUTCMonth();
  const d = inWib.getUTCDate();
  const h = inWib.getUTCHours();

  if (shift === 'Non Shift') {
    if (options?.kegiatanFleksibel || options?.isWfh) {
      return {
        canClockOut: true,
        unlockLabel: 'Fleksibel (Non Shift)',
        allowFlexibleExit: true,
      };
    }
    const unlockWibMs = Date.UTC(y, m, d, Math.floor(nsEnd / 60), nsEnd % 60, 0);
    const unlockLabel = `${formatMinutesToHm(nsEnd)} WIB`;
    if (nowWibMs < unlockWibMs) {
      return {
        canClockOut: false,
        unlockLabel,
        allowFlexibleExit: true,
        reason: `Non Shift standar (${formatMinutesToHm(nsStart)}–${formatMinutesToHm(nsEnd)} WIB) pulang pukul ${unlockLabel}. Jika tugas selesai lebih awal, gunakan Pulang Fleksibel dengan mengisi alasan.`,
      };
    }
    return { canClockOut: true, unlockLabel };
  }

  if (shift === 'Pagi') {
    const unlockWibMs = Date.UTC(y, m, d, Math.floor(pagiEnd / 60), pagiEnd % 60, 0);
    const unlockLabel = `${formatMinutesToHm(pagiEnd)} WIB`;
    if (nowWibMs < unlockWibMs) {
      return {
        canClockOut: false,
        unlockLabel,
        reason: `Shift Pagi (${formatMinutesToHm(pagiStart)}–${formatMinutesToHm(pagiEnd)} WIB) pulang pukul ${unlockLabel}. Sebelum pukul ${unlockLabel} belum bisa absen pulang.`,
      };
    }
    return { canClockOut: true, unlockLabel };
  }

  const unlockWibMs =
    h >= 12
      ? Date.UTC(y, m, d + 1, Math.floor(malamEnd / 60), malamEnd % 60, 0)
      : Date.UTC(y, m, d, Math.floor(malamEnd / 60), malamEnd % 60, 0);
  const unlockLabel = `${formatMinutesToHm(malamEnd)} WIB`;
  if (nowWibMs < unlockWibMs) {
    return {
      canClockOut: false,
      unlockLabel,
      reason: `Shift Malam (${formatMinutesToHm(malamStart)}–${formatMinutesToHm(malamEnd)} WIB) pulang pukul ${unlockLabel}. Sebelum pukul ${unlockLabel} belum bisa absen pulang.`,
    };
  }
  return { canClockOut: true, unlockLabel };
}
