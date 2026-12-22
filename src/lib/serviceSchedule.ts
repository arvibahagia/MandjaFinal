const WIB_OFFSET_MS = 7 * 3600 * 1000;

export const SERVICE_ONLINE_START_HOUR = 8;
export const SERVICE_ONLINE_END_HOUR = 15;
export const SERVICE_SCHEDULE_LABEL = 'Senin–Jumat, 08.00–15.00 WIB (Tanggal merah Siap Siaga)';

/**
 * Hari libur nasional tetap (Tanggal Merah setiap tahun di Indonesia).
 * Format: 'MM-DD'
 */
const FIXED_NATIONAL_HOLIDAYS: Record<string, string> = {
  '01-01': 'Tahun Baru Masehi',
  '05-01': 'Hari Buruh Internasional',
  '06-01': 'Hari Lahir Pancasila',
  '08-17': 'Hari Kemerdekaan Republik Indonesia',
  '12-25': 'Hari Raya Natal',
};

/**
 * Daftar Hari Libur Nasional Indonesia (Tanggal Merah resmi SKB 3 Menteri).
 * Format: 'YYYY-MM-DD'
 */
const DATED_NATIONAL_HOLIDAYS: Record<string, string> = {
  // 2025
  '2025-01-01': 'Tahun Baru 2025 Masehi',
  '2025-01-27': 'Isra Mikraj Nabi Muhammad SAW',
  '2025-01-29': 'Tahun Baru Imlek 2576 Kongzili',
  '2025-03-29': 'Hari Suci Nyepi (Tahun Baru Saka 1947)',
  '2025-03-31': 'Hari Raya Idulfitri 1446 H',
  '2025-04-01': 'Hari Raya Idulfitri 1446 H',
  '2025-04-18': 'Wafat Yesus Kristus',
  '2025-04-20': 'Kebangkitan Yesus Kristus (Paskah)',
  '2025-05-01': 'Hari Buruh Internasional',
  '2025-05-12': 'Hari Raya Waisak 2569 BE',
  '2025-05-29': 'Kenaikan Yesus Kristus',
  '2025-06-01': 'Hari Lahir Pancasila',
  '2025-06-06': 'Hari Raya Iduladha 1446 H',
  '2025-06-27': 'Tahun Baru Islam 1447 H',
  '2025-08-17': 'Hari Kemerdekaan Republik Indonesia',
  '2025-09-05': 'Maulid Nabi Muhammad SAW',
  '2025-12-25': 'Hari Raya Natal',

  // 2026 (SKB 3 Menteri)
  '2026-01-01': 'Tahun Baru 2026 Masehi',
  '2026-01-16': 'Isra Mikraj Nabi Muhammad SAW',
  '2026-02-17': 'Tahun Baru Imlek 2577 Kongzili',
  '2026-03-19': 'Hari Suci Nyepi (Tahun Baru Saka 1948)',
  '2026-03-21': 'Hari Raya Idulfitri 1447 H',
  '2026-03-22': 'Hari Raya Idulfitri 1447 H',
  '2026-04-03': 'Wafat Yesus Kristus',
  '2026-04-05': 'Kebangkitan Yesus Kristus (Paskah)',
  '2026-05-01': 'Hari Buruh Internasional',
  '2026-05-14': 'Kenaikan Yesus Kristus',
  '2026-05-27': 'Hari Raya Iduladha 1447 H',
  '2026-05-31': 'Hari Raya Waisak 2570 BE',
  '2026-06-01': 'Hari Lahir Pancasila',
  '2026-06-16': 'Tahun Baru Islam 1448 H',
  '2026-08-17': 'Hari Kemerdekaan Republik Indonesia',
  '2026-08-25': 'Maulid Nabi Muhammad SAW',
  '2026-12-25': 'Hari Raya Natal',

  // 2027 (SKB 3 Menteri)
  '2027-01-01': 'Tahun Baru 2027 Masehi',
  '2027-01-05': 'Isra Mikraj Nabi Muhammad SAW',
  '2027-02-06': 'Tahun Baru Imlek 2578 Kongzili',
  '2027-03-08': 'Hari Suci Nyepi (Tahun Baru Saka 1949)',
  '2027-03-10': 'Hari Raya Idulfitri 1448 H',
  '2027-03-11': 'Hari Raya Idulfitri 1448 H',
  '2027-03-26': 'Wafat Yesus Kristus',
  '2027-03-28': 'Kebangkitan Yesus Kristus (Paskah)',
  '2027-05-01': 'Hari Buruh Internasional',
  '2027-05-06': 'Kenaikan Yesus Kristus',
  '2027-05-17': 'Hari Raya Iduladha 1448 H',
  '2027-05-20': 'Hari Raya Waisak 2571 BE',
  '2027-06-01': 'Hari Lahir Pancasila',
  '2027-06-06': 'Tahun Baru Islam 1449 H',
  '2027-08-15': 'Maulid Nabi Muhammad SAW',
  '2027-08-17': 'Hari Kemerdekaan Republik Indonesia',
  '2027-12-25': 'Hari Raya Natal',
};

const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export interface ScheduledChatStatus {
  adminOnline: boolean;
  statusLabel: 'Online' | 'Siap Siaga Untuk Anda';
  shortLabel: 'Online' | 'Siap Siaga';
  reason: string;
  holidayName?: string;
  scheduleWindow: string;
  wibDateStr: string;
  wibTimeStr: string;
  isWorkday: boolean;
  isHoliday: boolean;
  isWithinHours: boolean;
}

export function getNationalHolidayName(year: number, month: number, day: number): string | undefined {
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const fullKey = `${year}-${mm}-${dd}`;
  if (DATED_NATIONAL_HOLIDAYS[fullKey]) {
    return DATED_NATIONAL_HOLIDAYS[fullKey];
  }
  const fixedKey = `${mm}-${dd}`;
  return FIXED_NATIONAL_HOLIDAYS[fixedKey];
}

export function getScheduledChatStatus(now: Date = new Date()): ScheduledChatStatus {
  const wib = new Date(now.getTime() + WIB_OFFSET_MS);
  const year = wib.getUTCFullYear();
  const month = wib.getUTCMonth() + 1;
  const day = wib.getUTCDate();
  const dayOfWeek = wib.getUTCDay(); // 0 = Minggu, 1 = Senin ... 5 = Jumat, 6 = Sabtu
  const hour = wib.getUTCHours();
  const minute = wib.getUTCMinutes();

  const wibDateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const wibTimeStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} WIB`;

  const holidayName = getNationalHolidayName(year, month, day);
  const isHoliday = Boolean(holidayName);
  const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;
  const isWorkday = isWeekday && !isHoliday;
  const isWithinHours = hour >= SERVICE_ONLINE_START_HOUR && hour < SERVICE_ONLINE_END_HOUR;
  const adminOnline = isWorkday && isWithinHours;

  let reason = '';
  if (isHoliday) {
    reason = `Tanggal Merah (${holidayName}) · Mode Siap Siaga`;
  } else if (!isWeekday) {
    reason = `Hari libur akhir pekan (${HARI_ID[dayOfWeek]}) · Mode Siap Siaga`;
  } else if (adminOnline) {
    reason = `Jam layanan kerja aktif (Senin–Jumat, 08.00–15.00 WIB)`;
  } else {
    reason = `Di luar jam kerja (15.00–08.00 WIB) · Mode Siap Siaga`;
  }

  return {
    adminOnline,
    statusLabel: adminOnline ? 'Online' : 'Siap Siaga Untuk Anda',
    shortLabel: adminOnline ? 'Online' : 'Siap Siaga',
    reason,
    holidayName,
    scheduleWindow: SERVICE_SCHEDULE_LABEL,
    wibDateStr,
    wibTimeStr,
    isWorkday,
    isHoliday,
    isWithinHours,
  };
}
