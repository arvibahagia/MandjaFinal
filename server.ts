import 'dotenv/config';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import nodemailer from 'nodemailer';
import os from 'os';
import path from 'path';
import tls from 'tls';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import * as webpushNamespace from 'web-push';
import {
  buildCorporateEmailHtml,
  buildPasswordResetEmailTemplate,
  buildSmtpTestEmailTemplate,
  buildVerifyEmailTemplate,
  buildReportReceiptEmailTemplate,
  buildReportStatusUpdateEmailTemplate,
} from './server/emailTemplates';
import { createHonoExpressBridge, createHonoLightweightApp } from './server/honoApp';
import {
  DEFAULT_THEME_SETTINGS,
  THEME_SCHEDULE,
  isValidThemeId,
  isValidThemeMode,
  normalizeThemeSettings,
  resolveEffectiveTheme,
  type ThemeSettings,
} from './src/lib/themeEngine';
const webpush = (
  (webpushNamespace as unknown as { default?: typeof webpushNamespace }).default || webpushNamespace
) as typeof webpushNamespace;
import { WebSocket, WebSocketServer } from 'ws';
import {
  DatabaseManager,
  DEFAULT_FACE_VERIFICATION_SETTINGS,
  DEFAULT_HAZARD_ZONES,
  DEFAULT_MAINTENANCE_CONFIG,
  DEFAULT_SHIFT_HOURS,
  DEFAULT_TTE_SETTINGS,
  generateMysqlDumpSql,
  normalizeFaceVerificationSettings,
  normalizeHazardZoneItem,
  normalizeHazardZones,
  normalizeTteSettings,
  type HazardZone,
  type AccountStatus,
  type ActivityReport,
  type AdminAuditLog,
  type AnnouncementTargetScope,
  type AttendanceRecord,
  type AuditLogCategory,
  type ChatMessage,
  type ChatSession,
  type CustomPageItem,
  type DatabaseSchema,
  type EmergencyAlert,
  type EmergencyPhoneCategory,
  type EmergencyPhoneItem,
  type EncryptedApiKeyRecord,
  type EventDutyType,
  type EventStatus,
  type EventTargetScope,
  type FaceVerificationSettings,
  type HomePopupAnnouncement,
  type HomePopupFrequency,
  type HomePopupTheme,
  type InternalChatChannelType,
  type InternalChatMessage,
  type InternalChatThreadMeta,
  type JenisIzin,
  type Kelurahan,
  type KtaCard,
  type LeaveRequest,
  type MaintenanceConfig,
  type MemberCategory,
  type OfficerStage,
  type OfficialChannelItem,
  type OperationalHourItem,
  type PatrolReport,
  type PostCommentRecord,
  type PublicPost,
  type Report,
  type ReportNotification,
  type ReportProgress,
  type ReportReview,
  type ScheduleElectronicSignature,
  type ScheduleMemberRow,
  type ShiftCode,
  type ShiftHoursConfig,
  type ShiftLegendMap,
  type SiteConfig,
  type SocialLinkItem,
  type SpecialAnnouncement,
  type SpecialEventAssignment,
  type SpecialEventAttendance,
  type StatusIzin,
  type StoredPushSubscription,
  type StoredUser,
  type TteSettings,
  type TteSignatory,
  type TahapLaporan,
  type UnitAbsensi,
  type UnitShiftSchedule,
  type Urgensi,
  type UserRole,
  type DispositionResponse,
} from './server/db.ts';
import { getScheduledChatStatus } from './src/lib/serviceSchedule.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface AnggotaDutyStatus {
  isOnDuty: boolean;
  dutyType:
    | 'Piket Pagi'
    | 'Piket Malam'
    | 'Non Shift'
    | 'Acara Besar'
    | 'Acara'
    | 'Izin'
    | 'Tidak Bertugas';
  label: string;
  eventId?: string;
  eventTitle?: string;
  eventTimeRange?: string;
  eventLocation?: string;
}

const dbManager = new DatabaseManager(__dirname);

const KELURAHAN_LIST: Kelurahan[] = [
  'Jatihandap',
  'Pasir Impun',
  'Sindangjaya',
  'Karangpamulang',
];

const UNIT_ABSENSI_LIST: UnitAbsensi[] = [
  'Satgas Linmas Kecamatan',
  'Jatihandap',
  'Pasir Impun',
  'Sindangjaya',
  'Karangpamulang',
];

const JENIS_LAPORAN_LIST: string[] = [
  'Keributan / Perkelahian / Tawuran',
  'Banjir atau Luapan Saluran Air',
  'Tanah Longsor atau Pergerakan Tanah',
  'Pohon Tumbang atau Tiang/Kabel Listrik Berbahaya',
  'Kebakaran Rumah atau Lahan',
  'Laporan Pencurian atau Tindak Kriminal Lingkungan',
  'Praktik Korupsi',
  'Penanganan ODGJ Meresahkan',
  'Gangguan Trantibum & Bantuan Sosial',
  'Lainnya (Sebutkan)',
];

const JENIS_KEGIATAN_LIST: string[] = [
  'Monitoring PKL',
  'Penertiban PKL',
  'Monitoring Pasar',
  'Penertiban Sepanduk',
  'Lainnya',
];

const JENIS_IZIN_LIST: JenisIzin[] = ['Izin Sakit', 'Izin Cuti', 'Izin Lainnya'];

function normalizeDynamicCategoryList(
  raw: unknown,
  defaults: string[],
  requiredLast: string
): string[] {
  const source = Array.isArray(raw) ? raw : defaults;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of source) {
    const clean = String(item ?? '').trim().replace(/\s+/g, ' ').slice(0, 100);
    if (clean.length < 2) continue;
    const key = clean.toLowerCase();
    if (key === requiredLast.toLowerCase() || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  if (out.length === 0) {
    for (const def of defaults) {
      const key = def.toLowerCase();
      if (key === requiredLast.toLowerCase() || seen.has(key)) continue;
      seen.add(key);
      out.push(def);
    }
  }
  out.push(requiredLast);
  return out;
}

function getEffectiveJenisLaporanList(): string[] {
  return normalizeDynamicCategoryList(
    db?.siteConfig?.jenisLaporanList,
    JENIS_LAPORAN_LIST,
    'Lainnya (Sebutkan)'
  );
}

function getEffectiveJenisKegiatanList(): string[] {
  return normalizeDynamicCategoryList(
    db?.siteConfig?.jenisKegiatanList,
    JENIS_KEGIATAN_LIST,
    'Lainnya'
  );
}

const POLA_JADWAL_PIKET: ('PAGI' | 'MALAM' | 'LIBUR')[] = [
  'PAGI',
  'PAGI',
  'MALAM',
  'MALAM',
  'LIBUR',
  'LIBUR',
  'PAGI',
  'PAGI',
  'MALAM',
  'MALAM',
  'LIBUR',
  'LIBUR',
  'MALAM',
  'MALAM',
  'LIBUR',
  'LIBUR',
];

const MONTH_NAMES_ID = [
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

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function formatMonthYearId(year: number, month: number): string {
  const mName = MONTH_NAMES_ID[Math.max(0, Math.min(11, month - 1))] || 'DESEMBER';
  return `${mName} ${year}`;
}

function isWeekendDayServer(year: number, month: number, day: number): boolean {
  const total = getDaysInMonth(year, month);
  if (day < 1 || day > total) return false;
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return dow === 0 || dow === 6;
}

function normalizeShiftCode(raw: unknown): ShiftCode {
  const sVal = String(raw ?? '').trim().toUpperCase();
  if (sVal === 'P' || sVal.includes('PAGI')) return 'P';
  if (sVal === 'M' || sVal.includes('MALAM')) return 'M';
  if (sVal === 'N' || sVal.includes('NON')) return 'N';
  return 'L';
}

const SATGAS_KECAMATAN_DES2026_MIGRATION_ID = 'satgas_kecamatan_des2026_v2';
const CORE_ADMINS_RESTORE_MIGRATION_ID = 'restore_core_admins_v1';
const SYNC_STAFF_ADMIN_PASSWORD_MIGRATION_ID = 'sync_admin_staff_password_v2';
const CLEAR_DEMO_CONTENT_MIGRATION_ID = 'clear_demo_content_v1';
const DAILY_REPORT_LIMIT_PER_ACCOUNT = 5;

function createDefaultKecamatanScheduleSeed(): UnitShiftSchedule {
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
    sourceType: 'manual',
    updatedBy: 'Sistem SiMandja',
    updatedAt: new Date().toISOString(),
    members: [
      {
        no: 1,
        nama: 'WAWAN SUWANDA',
        pppkPw: true,
        assignmentType: 'shift',
        days: ['P','M','M','L','L','M','M','L','L','P','P','M','M','L','L','P','P','M','M','L','L','M','M','L','L','P','P','M','M','L','L'],
      },
      {
        no: 2,
        nama: 'M. SYARIF MAHPUDIN',
        pppkPw: false,
        assignmentType: 'shift',
        days: ['M','L','L','P','P','M','M','L','L','P','P','M','M','L','L','M','M','L','L','P','P','M','M','L','L','P','P','M','M','L','L'],
      },
      {
        no: 3,
        nama: 'EGI HERMANSAH',
        pppkPw: false,
        assignmentType: 'shift',
        days: ['M','L','L','P','P','M','M','L','L','M','M','L','L','P','P','M','M','L','L','P','P','M','M','L','L','M','M','L','L','P','P'],
      },
      {
        no: 4,
        nama: 'ENDANG GUMBIRA',
        pppkPw: true,
        assignmentType: 'shift',
        days: ['M','L','L','M','M','L','L','P','P','M','M','L','L','P','P','M','M','L','L','M','M','L','L','P','P','M','M','L','L','P','P'],
      },
      {
        no: 5,
        nama: 'OHAN ROHANA',
        pppkPw: false,
        assignmentType: 'shift',
        days: ['L','P','P','M','M','L','L','P','P','M','M','L','L','M','M','L','L','P','P','M','M','L','L','P','P','M','M','L','L','M','M'],
      },
      {
        no: 6,
        nama: 'SIGIT ARDITIO. J',
        pppkPw: false,
        assignmentType: 'shift',
        days: ['L','P','P','M','M','L','L','M','M','L','L','P','P','M','M','L','L','P','P','M','M','L','L','M','M','L','L','P','P','M','M'],
      },
      {
        no: 7,
        nama: 'YUSUF TAUFIK',
        pppkPw: false,
        assignmentType: 'shift',
        days: ['L','M','M','L','L','P','P','M','M','L','L','P','P','M','M','L','L','M','M','L','L','P','P','M','M','L','L','P','P','M','M'],
      },
      {
        no: 8,
        nama: 'AA BAHAGIA',
        pppkPw: false,
        assignmentType: 'shift',
        days: ['P','M','M','L','L','P','P','M','M','L','L','M','M','L','L','P','P','M','M','L','L','P','P','M','M','L','L','M','M','L','L'],
      },
      {
        no: 9,
        nama: 'FITRA AKBAR. N',
        pppkPw: true,
        assignmentType: 'non_shift',
        days: ['N','N','N','N','L','L','N','N','N','N','N','L','L','N','N','N','N','N','L','L','N','N','N','N','N','L','L','N','N','N','N'],
      },
      {
        no: 10,
        nama: 'REZDI ROHMATULOH',
        pppkPw: true,
        assignmentType: 'non_shift',
        days: ['N','N','N','N','L','L','N','N','N','N','N','L','L','N','N','N','N','N','L','L','N','N','N','N','N','L','L','N','N','N','N'],
      },
    ],
  };
}

function detectRepeatingCyclePeriodServer(
  days: ShiftCode[]
): { period: number; template: ShiftCode[] } | null {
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

function continueNonShiftByWeekdayServer(
  prevDays: ShiftCode[],
  sourceYear: number,
  sourceMonth: number,
  nextYear: number,
  nextMonth: number
): ShiftCode[] {
  const totalNextDays = getDaysInMonth(nextYear, nextMonth);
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

function continueMemberShiftDaysServer(
  prevDays: ShiftCode[],
  nextYear: number,
  nextMonth: number,
  sourceYear?: number,
  sourceMonth?: number
): ShiftCode[] {
  const totalNextDays = getDaysInMonth(nextYear, nextMonth);
  if (prevDays.length === 0) {
    return Array.from({ length: totalNextDays }, () => 'L');
  }

  const nonShiftCount = prevDays.filter((c) => c === 'N').length;
  const shiftWorkCount = prevDays.filter((c) => c === 'P' || c === 'M').length;
  if (nonShiftCount >= 5 && shiftWorkCount === 0) {
    if (sourceYear && sourceMonth) {
      return continueNonShiftByWeekdayServer(prevDays, sourceYear, sourceMonth, nextYear, nextMonth);
    }
    return Array.from({ length: totalNextDays }, (_, i) =>
      isWeekendDayServer(nextYear, nextMonth, i + 1) ? 'L' : 'N'
    );
  }

  const detected = detectRepeatingCyclePeriodServer(prevDays);
  if (detected) {
    return Array.from({ length: totalNextDays }, (_, i) => {
      return detected.template[(prevDays.length + i) % detected.period];
    });
  }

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

const SATGAS_KECAMATAN_SEED_ACCOUNTS: Array<{
  id: string;
  username: string;
  namaLengkap: string;
  email: string;
}> = [
  {
    id: 'usr-anggota-kec',
    username: 'anggota_kecamatan',
    namaLengkap: 'WAWAN SUWANDA',
    email: 'wawan.kecamatan@mandalajati.go.id',
  },
  {
    id: 'usr-satgas-2',
    username: 'm_syarif',
    namaLengkap: 'M. SYARIF MAHPUDIN',
    email: 'msyarif.satgas@mandalajati.go.id',
  },
  {
    id: 'usr-satgas-3',
    username: 'egi_hermansah',
    namaLengkap: 'EGI HERMANSAH',
    email: 'egi.satgas@mandalajati.go.id',
  },
  {
    id: 'usr-satgas-4',
    username: 'endang_gumbira',
    namaLengkap: 'ENDANG GUMBIRA',
    email: 'endang.satgas@mandalajati.go.id',
  },
  {
    id: 'usr-satgas-5',
    username: 'ohan_rohana',
    namaLengkap: 'OHAN ROHANA',
    email: 'ohan.satgas@mandalajati.go.id',
  },
  {
    id: 'usr-satgas-6',
    username: 'sigit_arditio',
    namaLengkap: 'SIGIT ARDITIO. J',
    email: 'sigit.satgas@mandalajati.go.id',
  },
  {
    id: 'usr-satgas-7',
    username: 'yusuf_taufik',
    namaLengkap: 'YUSUF TAUFIK',
    email: 'yusuf.satgas@mandalajati.go.id',
  },
  {
    id: 'usr-satgas-8',
    username: 'aa_bahagia',
    namaLengkap: 'AA BAHAGIA',
    email: 'aabahagia.satgas@mandalajati.go.id',
  },
  {
    id: 'usr-anggota-nonsif',
    username: 'anggota_nonsif',
    namaLengkap: 'FITRA AKBAR. N',
    email: 'fitra.nonsif@mandalajati.go.id',
  },
  {
    id: 'usr-satgas-10',
    username: 'rezdi_rohmatuloh',
    namaLengkap: 'REZDI ROHMATULOH',
    email: 'rezdi.satgas@mandalajati.go.id',
  },
];

let cachedEphemeralSuperHash: string | null = null;
let cachedEphemeralStaffHash: string | null = null;

function getSuperAdminPasswordHash(): string {
  const envPw = process.env.SUPER_ADMIN_PASSWORD?.trim();
  if (envPw) return bcrypt.hashSync(envPw, 10);
  if (!cachedEphemeralSuperHash) {
    console.warn(
      '[SiMandja] SUPER_ADMIN_PASSWORD belum diset. Menggunakan hash acak sementara untuk akun seed baru (set SUPER_ADMIN_PASSWORD di .env untuk login seed).'
    );
    cachedEphemeralSuperHash = bcrypt.hashSync(crypto.randomBytes(24).toString('base64url'), 10);
  }
  return cachedEphemeralSuperHash;
}

function getSatgasDefaultPasswordHash(): string {
  const envPw = process.env.DEFAULT_STAFF_PASSWORD?.trim();
  if (envPw) return bcrypt.hashSync(envPw, 10);
  if (!cachedEphemeralStaffHash) {
    console.warn(
      '[SiMandja] DEFAULT_STAFF_PASSWORD belum diset. Menggunakan hash acak sementara untuk akun staf seed baru (set DEFAULT_STAFF_PASSWORD di .env untuk login seed).'
    );
    cachedEphemeralStaffHash = bcrypt.hashSync(crypto.randomBytes(24).toString('base64url'), 10);
  }
  return cachedEphemeralStaffHash;
}

function getCoreAdminSeedAccounts(createdAtSuper: string, createdAtKel: string): StoredUser[] {
  const staffAdminHash = getSatgasDefaultPasswordHash();
  return [
    {
      id: 'usr-superadmin',
      username: 'admin',
      namaLengkap: 'Oleh Solihin (Kasi Trantib)',
      email: 'laporsimandja@gmail.com',
      passwordHash: getSuperAdminPasswordHash(),
      role: 'super_admin',
      status: 'Aktif',
      emailVerified: true,
      createdAt: createdAtSuper,
    },
    {
      id: 'usr-cs-layanan',
      username: 'cs_simandja',
      namaLengkap: 'CS Layanan Pengaduan Langsung',
      email: 'cs@mandalajati.go.id',
      passwordHash: staffAdminHash,
      role: 'cs',
      status: 'Aktif',
      emailVerified: true,
      createdAt: createdAtKel,
    },
    {
      id: 'usr-adm-jatihandap',
      username: 'admin_jatihandap',
      namaLengkap: 'Admin Kelurahan Jatihandap',
      email: 'admin.jatihandap@mandalajati.go.id',
      passwordHash: staffAdminHash,
      role: 'admin_kelurahan',
      kelurahan: 'Jatihandap',
      status: 'Aktif',
      emailVerified: true,
      createdAt: createdAtKel,
    },
    {
      id: 'usr-adm-pasirimpun',
      username: 'admin_pasirimpun',
      namaLengkap: 'Admin Kelurahan Pasir Impun',
      email: 'admin.pasirimpun@mandalajati.go.id',
      passwordHash: staffAdminHash,
      role: 'admin_kelurahan',
      kelurahan: 'Pasir Impun',
      status: 'Aktif',
      emailVerified: true,
      createdAt: createdAtKel,
    },
    {
      id: 'usr-adm-sindangjaya',
      username: 'admin_sindangjaya',
      namaLengkap: 'Admin Kelurahan Sindangjaya',
      email: 'admin.sindangjaya@mandalajati.go.id',
      passwordHash: staffAdminHash,
      role: 'admin_kelurahan',
      kelurahan: 'Sindangjaya',
      status: 'Aktif',
      emailVerified: true,
      createdAt: createdAtKel,
    },
    {
      id: 'usr-adm-karangpamulang',
      username: 'admin_karangpamulang',
      namaLengkap: 'Admin Kelurahan Karangpamulang',
      email: 'admin.karangpamulang@mandalajati.go.id',
      passwordHash: staffAdminHash,
      role: 'admin_kelurahan',
      kelurahan: 'Karangpamulang',
      status: 'Aktif',
      emailVerified: true,
      createdAt: createdAtKel,
    },
  ];
}

function createSeedDatabase(): DatabaseSchema {
  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86400 * 1000).toISOString();
  const staffHash = getSatgasDefaultPasswordHash();

  const users: StoredUser[] = [
    ...getCoreAdminSeedAccounts(daysAgo(60), daysAgo(55)),
    ...SATGAS_KECAMATAN_SEED_ACCOUNTS.map((acc) => ({
      id: acc.id,
      username: acc.username,
      namaLengkap: acc.namaLengkap,
      email: acc.email,
      passwordHash: staffHash,
      role: 'anggota' as const,
      unitTugas: 'Satgas Linmas Kecamatan' as const,
      memberCategory: 'satgas' as const,
      status: 'Aktif' as const,
      emailVerified: true,
      createdAt: daysAgo(48),
    })),
  ];

  const posts: PublicPost[] = [];

  return {
    users,
    sessions: [],
    reports: [],
    posts,
    postComments: [],
    chatSessions: [],
    chatMessages: [],
    attendance: [],
    activityReports: [],
    leaveRequests: [],
    notifications: [],
    schedules: [createDefaultKecamatanScheduleSeed()],
    emergencyAlerts: [],
    patrolReports: [],
    ktaCards: [],
    deletedKtaUserIds: [],
    appliedMigrations: [
      SATGAS_KECAMATAN_DES2026_MIGRATION_ID,
      CORE_ADMINS_RESTORE_MIGRATION_ID,
      SYNC_STAFF_ADMIN_PASSWORD_MIGRATION_ID,
      CLEAR_DEMO_CONTENT_MIGRATION_ID,
    ],
    specialAnnouncements: [],
    homePopups: [],
    internalChatMessages: [],
    internalChatThreads: [],
    customPages: [],
    apiKeyVault: [],
    ticketCounter: 0,
    maintenance: { ...DEFAULT_MAINTENANCE_CONFIG },
  };
}

function migrateDatabase(parsed: DatabaseSchema): DatabaseSchema {
  const superUsr = parsed.users.find(
    (u) => u.id === 'usr-superadmin' || u.username === 'admin' || u.username === 'superadmin'
  );
  if (superUsr) {
    if (superUsr.namaLengkap === 'Komandan Mako Kec. Mandalajati') {
      superUsr.namaLengkap = 'Oleh Solihin (Kasi Trantib)';
    }
    if (superUsr.username === 'superadmin') {
      superUsr.username = 'admin';
      superUsr.passwordHash = getSuperAdminPasswordHash();
    } else if (
      !superUsr.passwordHash ||
      (process.env.RESET_SUPER_ADMIN_PASSWORD === 'true' && process.env.SUPER_ADMIN_PASSWORD?.trim())
    ) {
      superUsr.passwordHash = getSuperAdminPasswordHash();
    }
    superUsr.emailVerified = true;
    superUsr.status = 'Aktif';
  }
  const builtInStaffUsernames = new Set([
    'admin',
    'cs_simandja',
    'admin_jatihandap',
    'admin_pasirimpun',
    'admin_sindangjaya',
    'admin_karangpamulang',
    ...SATGAS_KECAMATAN_SEED_ACCOUNTS.map((a) => a.username.toLowerCase()),
  ]);
  if (!parsed.users.some((u) => u.id === 'usr-cs-layanan' || u.username.toLowerCase() === 'cs_simandja')) {
    parsed.users.push({
      id: 'usr-cs-layanan',
      username: 'cs_simandja',
      namaLengkap: 'CS Layanan Pengaduan Langsung',
      email: 'cs@mandalajati.go.id',
      passwordHash: getSatgasDefaultPasswordHash(),
      role: 'cs',
      status: 'Aktif',
      emailVerified: true,
      createdAt: new Date().toISOString(),
    });
  }
  for (const u of parsed.users) {
    if (!u.status) u.status = 'Aktif';
    if (builtInStaffUsernames.has(u.username.toLowerCase())) {
      u.emailVerified = true;
    }
  }
  if (!Array.isArray(parsed.reports)) parsed.reports = [];
  if (!Array.isArray(parsed.attendance)) parsed.attendance = [];
  if (!Array.isArray(parsed.emergencyAlerts)) parsed.emergencyAlerts = [];
  if (!Array.isArray(parsed.patrolReports)) parsed.patrolReports = [];
  if (!Array.isArray(parsed.activityReports)) parsed.activityReports = [];
  if (!Array.isArray(parsed.leaveRequests)) parsed.leaveRequests = [];
  if (!Array.isArray(parsed.notifications)) parsed.notifications = [];
  if (!Array.isArray(parsed.postComments)) parsed.postComments = [];

  if (!Array.isArray(parsed.schedules)) {
    parsed.schedules = [];
  }
  if (!Array.isArray(parsed.ktaCards)) {
    parsed.ktaCards = [];
  }
  if (!Array.isArray(parsed.appliedMigrations)) {
    parsed.appliedMigrations = [];
  }

  // One-time migration: restore Super Admin and all 4 Admin Kelurahan accounts if missing or deactivated.
  // Once recorded in appliedMigrations, future manual edits remain preserved permanently.
  if (!parsed.appliedMigrations.includes(CORE_ADMINS_RESTORE_MIGRATION_ID)) {
    const nowIso = new Date().toISOString();
    const coreSeeds = getCoreAdminSeedAccounts(nowIso, nowIso);
    for (const seed of coreSeeds) {
      const existing =
        seed.role === 'super_admin'
          ? parsed.users.find(
              (u) =>
                u.id === seed.id ||
                u.username.toLowerCase() === 'admin' ||
                u.username.toLowerCase() === 'superadmin' ||
                u.role === 'super_admin'
            )
          : parsed.users.find(
              (u) =>
                u.id === seed.id ||
                u.username.toLowerCase() === seed.username.toLowerCase() ||
                (u.role === 'admin_kelurahan' && u.kelurahan === seed.kelurahan)
            );
      if (!existing) {
        if (seed.role === 'super_admin') {
          parsed.users.unshift(seed);
        } else {
          parsed.users.push(seed);
        }
      } else {
        existing.role = seed.role;
        if (seed.kelurahan) {
          existing.kelurahan = seed.kelurahan;
          existing.unitTugas = undefined;
          existing.memberCategory = undefined;
          existing.rw = undefined;
        }
        if (seed.role === 'super_admin' && existing.username.toLowerCase() === 'superadmin') {
          existing.username = 'admin';
        }
        existing.status = 'Aktif';
        existing.emailVerified = true;
      }
    }
    parsed.appliedMigrations.push(CORE_ADMINS_RESTORE_MIGRATION_ID);
  }

  // One-time migration: synchronize Super Admin, Admin Kelurahan, and Staff password hashes
  if (!parsed.appliedMigrations.includes(SYNC_STAFF_ADMIN_PASSWORD_MIGRATION_ID)) {
    const superHash = getSuperAdminPasswordHash();
    const staffHash = getSatgasDefaultPasswordHash();
    for (const u of parsed.users) {
      if (u.role === 'super_admin') {
        u.passwordHash = superHash;
      } else if (u.role === 'admin_kelurahan' || u.role === 'anggota') {
        u.passwordHash = staffHash;
      }
    }
    parsed.appliedMigrations.push(SYNC_STAFF_ADMIN_PASSWORD_MIGRATION_ID);
  }

  // Permanent lockout safeguard: always ensure at least one active super_admin exists
  const activeSuperAdmin = parsed.users.find(
    (u) => u.role === 'super_admin' && (u.status || 'Aktif') === 'Aktif'
  );
  if (!activeSuperAdmin) {
    const anySuperAdmin = parsed.users.find((u) => u.role === 'super_admin');
    if (anySuperAdmin) {
      anySuperAdmin.status = 'Aktif';
      anySuperAdmin.emailVerified = true;
    } else {
      const nowIso = new Date().toISOString();
      const [superSeed] = getCoreAdminSeedAccounts(nowIso, nowIso);
      const conflictUser = parsed.users.find(
        (u) => u.username.toLowerCase() === superSeed.username.toLowerCase()
      );
      if (conflictUser) {
        conflictUser.role = 'super_admin';
        conflictUser.status = 'Aktif';
        conflictUser.emailVerified = true;
      } else {
        parsed.users.unshift(superSeed);
      }
    }
  }

  // One-time migration: apply December 2026 schedule strictly for Satgas Linmas Kecamatan
  // and ensure all 10 names in the schedule are configured as Satgas Linmas Kecamatan accounts.
  // Once applied, future edits or deletions to accounts/schedules are preserved permanently.
  if (!parsed.appliedMigrations.includes(SATGAS_KECAMATAN_DES2026_MIGRATION_ID)) {
    const nowIso = new Date().toISOString();
    const staffHash = getSatgasDefaultPasswordHash();
    const normalizePersonName = (val: string) =>
      val.trim().toUpperCase().replace(/\s+/g, ' ');
    const scheduleNameSet = new Set(
      SATGAS_KECAMATAN_SEED_ACCOUNTS.map((acc) => normalizePersonName(acc.namaLengkap))
    );

    const promoteToSatgasKecamatan = (u: StoredUser) => {
      if (u.role === 'super_admin' || u.role === 'admin_kelurahan') return;
      u.role = 'anggota';
      u.unitTugas = 'Satgas Linmas Kecamatan';
      u.memberCategory = 'satgas';
      u.kelurahan = undefined;
      u.rw = undefined;
      u.emailVerified = true;
      if (!u.status) u.status = 'Aktif';

      const kta = parsed.ktaCards?.find((k) => k.userId === u.id);
      if (kta) {
        kta.namaLengkap = u.namaLengkap;
        kta.unitTugas = 'Satgas Linmas Kecamatan';
        kta.memberCategory = 'satgas';
        kta.kelurahan = undefined;
        kta.rw = undefined;
        kta.jabatan = 'Anggota Satgas Linmas Kecamatan';
        kta.updatedAt = nowIso;
      }
    };

    for (const acc of SATGAS_KECAMATAN_SEED_ACCOUNTS) {
      const targetNormName = normalizePersonName(acc.namaLengkap);
      const existing = parsed.users.find(
        (u) =>
          u.id === acc.id ||
          u.username.toLowerCase() === acc.username.toLowerCase() ||
          normalizePersonName(u.namaLengkap) === targetNormName
      );
      if (!existing) {
        parsed.users.push({
          id: acc.id,
          username: acc.username,
          namaLengkap: acc.namaLengkap,
          email: acc.email,
          passwordHash: staffHash,
          role: 'anggota',
          unitTugas: 'Satgas Linmas Kecamatan',
          memberCategory: 'satgas',
          status: 'Aktif',
          emailVerified: true,
          createdAt: nowIso,
        });
      } else {
        existing.namaLengkap = acc.namaLengkap;
        promoteToSatgasKecamatan(existing);
      }
    }

    // Also convert any other existing user account whose name matches a name in the schedule
    for (const u of parsed.users) {
      if (scheduleNameSet.has(normalizePersonName(u.namaLengkap))) {
        promoteToSatgasKecamatan(u);
      }
    }

    // Apply exact December 2026 schedule strictly for Satgas Linmas Kecamatan only
    const seedKecDes26 = createDefaultKecamatanScheduleSeed();
    const existingKecDesIdx = parsed.schedules.findIndex((s) => s.id === seedKecDes26.id);
    if (existingKecDesIdx === -1) {
      parsed.schedules.unshift(seedKecDes26);
    } else {
      parsed.schedules[existingKecDesIdx] = {
        ...seedKecDes26,
        tte: parsed.schedules[existingKecDesIdx].tte,
      };
    }

    parsed.appliedMigrations.push(SATGAS_KECAMATAN_DES2026_MIGRATION_ID);
  }

  // One-time migration: retire legacy WhatsApp verification so existing registered accounts can log in directly
  const RETIRE_WA_VERIFY_MIGRATION_ID = 'retire_wa_verification_v1';
  if (!parsed.appliedMigrations.includes(RETIRE_WA_VERIFY_MIGRATION_ID)) {
    for (const u of parsed.users) {
      if (!u.emailVerified) {
        u.emailVerified = true;
      }
      if (u.verificationToken) {
        u.verificationToken = undefined;
      }
    }
    parsed.appliedMigrations.push(RETIRE_WA_VERIFY_MIGRATION_ID);
  }

  parsed.attendance = parsed.attendance.map((rec) => ({
    ...rec,
    unitTugas: rec.unitTugas || rec.kelurahan || 'Satgas Linmas Kecamatan',
    ketepatan: rec.ketepatan || 'Tepat Waktu',
  }));

  if (!Array.isArray(parsed.posts)) {
    parsed.posts = [];
  }

  // One-time cleanup: remove seeded demo posts, demo test chat, and reset counter to 0 while keeping all accounts intact.
  if (!parsed.appliedMigrations.includes(CLEAR_DEMO_CONTENT_MIGRATION_ID)) {
    const demoPostIds = new Set(['post-1', 'post-2', 'post-3']);
    const demoPostSlugs = new Set([
      'kesiapsiagaan-satgas-linmas-mandalajati-musim-penghujan-2026',
      'sosialisasi-pelindungan-identitas-pelapor-anonim-uu-pdp',
      'jadwal-patroli-trantibum-malam-minggu-wilayah-mandalajati',
    ]);
    const removedPostIds = new Set<string>();
    parsed.posts = parsed.posts.filter((p) => {
      if (demoPostIds.has(p.id) || demoPostSlugs.has(p.slug)) {
        removedPostIds.add(p.id);
        return false;
      }
      return true;
    });
    if (removedPostIds.size > 0 && Array.isArray(parsed.postComments)) {
      parsed.postComments = parsed.postComments.filter((c) => !removedPostIds.has(c.postId));
    }
    if (Array.isArray(parsed.chatSessions)) {
      const demoChatSessionIds = new Set<string>();
      parsed.chatSessions = parsed.chatSessions.filter((cs) => {
        if (String(cs.wargaName || '').trim().toLowerCase() === 'uji foto') {
          demoChatSessionIds.add(cs.sessionId);
          return false;
        }
        return true;
      });
      if (demoChatSessionIds.size > 0 && Array.isArray(parsed.chatMessages)) {
        parsed.chatMessages = parsed.chatMessages.filter(
          (cm) => !demoChatSessionIds.has(cm.sessionId)
        );
      }
    }
    if (parsed.reports.length === 0) {
      parsed.ticketCounter = 0;
    }
    parsed.appliedMigrations.push(CLEAR_DEMO_CONTENT_MIGRATION_ID);
  }
  if (!parsed.maintenance || typeof parsed.maintenance !== 'object') {
    parsed.maintenance = { ...DEFAULT_MAINTENANCE_CONFIG };
  }
  if (parsed.chatPresenceMode !== 'online' && parsed.chatPresenceMode !== 'standby') {
    parsed.chatPresenceMode = 'auto';
  }
  if (!Array.isArray(parsed.ktaCards)) {
    parsed.ktaCards = [];
  }
  if (!Array.isArray(parsed.deletedKtaUserIds)) {
    parsed.deletedKtaUserIds = [];
  }
  if (!Array.isArray(parsed.specialAnnouncements)) {
    parsed.specialAnnouncements = [];
  }
  if (!Array.isArray(parsed.homePopups)) {
    parsed.homePopups = [];
  }
  if (!Array.isArray(parsed.internalChatMessages)) {
    parsed.internalChatMessages = [];
  }
  if (!Array.isArray(parsed.internalChatThreads)) {
    parsed.internalChatThreads = [];
  }
  if (!Array.isArray(parsed.customPages)) {
    parsed.customPages = [];
  }
  if (!Array.isArray(parsed.apiKeyVault)) {
    parsed.apiKeyVault = [];
  }
  refreshExistingKtaCards(parsed);
  return parsed;
}

let db: DatabaseSchema = createSeedDatabase();

interface CachedPublicPayload {
  jsonBuf: Buffer;
  brBuf: Buffer | null;
  gzBuf: Buffer | null;
  etag: string;
  expiresAt: number;
}

const publicResponseCache = new Map<string, CachedPublicPayload>();

function invalidatePublicResponseCache() {
  if (publicResponseCache.size > 0) {
    publicResponseCache.clear();
  }
}

function getCachedPublicJsonEntry(
  cacheKey: string,
  ttlSeconds: number,
  swrSeconds: number,
  computePayload: () => unknown
) {
  const now = Date.now();
  let entry = publicResponseCache.get(cacheKey);
  if (!entry || entry.expiresAt <= now) {
    const jsonBuf = Buffer.from(JSON.stringify(computePayload()), 'utf8');
    const etag = `W/"${crypto.createHash('sha1').update(jsonBuf).digest('base64url').slice(0, 16)}"`;
    const shouldCompress = jsonBuf.length >= 512;
    const brBuf = shouldCompress
      ? zlib.brotliCompressSync(jsonBuf, {
          params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 },
        })
      : null;
    const gzBuf = shouldCompress ? zlib.gzipSync(jsonBuf, { level: 6 }) : null;
    entry = {
      jsonBuf,
      brBuf,
      gzBuf,
      etag,
      expiresAt: now + ttlSeconds * 1000,
    };
    while (publicResponseCache.size >= 128) {
      const oldestKey = publicResponseCache.keys().next().value;
      if (oldestKey === undefined) break;
      publicResponseCache.delete(oldestKey);
    }
    publicResponseCache.set(cacheKey, entry);
  }
  return {
    jsonBuf: entry.jsonBuf,
    brBuf: entry.brBuf,
    gzBuf: entry.gzBuf,
    etag: entry.etag,
    ttlSeconds,
    swrSeconds,
  };
}

function sendCachedPublicJson(
  req: Request,
  res: Response,
  cacheKey: string,
  ttlSeconds: number,
  swrSeconds: number,
  computePayload: () => unknown
) {
  const entry = getCachedPublicJsonEntry(cacheKey, ttlSeconds, swrSeconds, computePayload);

  res.removeHeader('Pragma');
  res.setHeader(
    'Cache-Control',
    `public, max-age=${ttlSeconds}, stale-while-revalidate=${swrSeconds}`
  );
  res.setHeader('ETag', entry.etag);
  res.setHeader('Vary', 'Accept-Encoding');

  const ifNoneMatch = String(req.headers['if-none-match'] || '').trim();
  if (ifNoneMatch && ifNoneMatch === entry.etag) {
    res.status(304).end();
    return;
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (entry.brBuf && /\bbr\b/i.test(acceptEncoding)) {
    res.setHeader('Content-Encoding', 'br');
    res.setHeader('Content-Length', String(entry.brBuf.length));
    res.end(entry.brBuf);
    return;
  }
  if (entry.gzBuf && /\bgzip\b/i.test(acceptEncoding)) {
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Content-Length', String(entry.gzBuf.length));
    res.end(entry.gzBuf);
    return;
  }
  res.setHeader('Content-Length', String(entry.jsonBuf.length));
  res.end(entry.jsonBuf);
}

const MAX_NOTIFICATIONS_CAP = 2000;
const MAX_CHAT_MESSAGES_CAP = 5000;

function pruneUnboundedCollections() {
  if (Array.isArray(db.notifications) && db.notifications.length > MAX_NOTIFICATIONS_CAP) {
    // Keep unread notifications first, then most recent read notifications
    const unread = db.notifications.filter((n) => !n.read);
    const read = db.notifications.filter((n) => n.read);
    const keepReadCount = Math.max(0, MAX_NOTIFICATIONS_CAP - unread.length);
    db.notifications = [...unread.slice(0, MAX_NOTIFICATIONS_CAP), ...read.slice(0, keepReadCount)];
  }
  if (Array.isArray(db.chatMessages) && db.chatMessages.length > MAX_CHAT_MESSAGES_CAP) {
    db.chatMessages = db.chatMessages.slice(-MAX_CHAT_MESSAGES_CAP);
  }
}

function saveDatabase() {
  pruneUnboundedCollections();
  invalidatePublicResponseCache();
  dbManager.save(db);
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MATH_CHALLENGE_TTL_MS = 10 * 60 * 1000;
const MAX_RATE_STORE_SIZE = 5000;

const AUTH_COOKIE_NAME = 'simandja_sid';
const CHAT_SID_COOKIE_NAME = 'simandja_chat_sid';
const CHAT_KEY_COOKIE_NAME = 'simandja_chat_key';

// Security rate-limit, brute-force & server-side math challenge stores
const LOGIN_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ACTIVE_SESSIONS_PER_USER = 10;
const RESERVED_REGISTER_USERNAMES = new Set([
  'admin',
  'superadmin',
  'super_admin',
  'administrator',
  'root',
  'system',
  'sysadmin',
  'moderator',
  'operator',
  'operator_mako',
  'simandja',
  'linmas',
  'satgas',
  'satgas_admin',
  'admin_kecamatan',
]);

interface LoginAttemptState {
  count: number;
  lockUntil: number;
  windowResetAt: number;
}
interface MathChallengeRecord {
  a: number;
  b: number;
  answer: number;
  expiresAt: number;
  attempts: number;
  ip: string;
}
const loginAttemptStore = new Map<string, LoginAttemptState>();
const registerAttemptStore = new Map<string, { timestamps: number[] }>();
const commentAttemptStore = new Map<string, { timestamps: number[] }>();
const mathChallengeStore = new Map<string, MathChallengeRecord>();
const mathChallengeRateStore = new Map<string, { count: number; resetAt: number }>();
const apiRateStore = new Map<string, { count: number; resetAt: number }>();
const trackRateStore = new Map<string, { count: number; resetAt: number }>();
const checkAvailabilityRateStore = new Map<string, { count: number; resetAt: number }>();
const forgotPasswordRateStore = new Map<string, { count: number; resetAt: number }>();
const forgotPasswordEmailRateStore = new Map<string, { count: number; lastAt: number; resetAt: number }>();
const resetPasswordRateStore = new Map<string, { count: number; resetAt: number }>();
const verifyEmailRateStore = new Map<string, { count: number; resetAt: number }>();
const resendVerifyRateStore = new Map<string, { count: number; resetAt: number }>();
const resendVerifyEmailRateStore = new Map<string, { count: number; lastAt: number; resetAt: number }>();
const pendingAuthEmails = new Set<string>();
const pendingAuthUsernames = new Set<string>();
const usedGoogleOAuthNonces = new Map<string, number>();

function pruneStore<K, V>(store: Map<K, V>, maxEntries = MAX_RATE_STORE_SIZE) {
  if (store.size <= maxEntries) return;
  const toDelete = store.size - maxEntries;
  let removed = 0;
  for (const key of store.keys()) {
    store.delete(key);
    removed += 1;
    if (removed >= toDelete) break;
  }
}

let cachedChatSecret: string | null = null;
function getChatSecret(): string {
  if (cachedChatSecret) return cachedChatSecret;
  // Clean up any legacy plaintext secret file on disk if present
  try {
    const legacySecretFile = path.join(path.resolve(__dirname, 'data'), '.chat-secret');
    if (fs.existsSync(legacySecretFile)) {
      fs.unlinkSync(legacySecretFile);
    }
  } catch {
    // Ignore cleanup errors
  }
  const envSecret = process.env.CHAT_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    cachedChatSecret = envSecret;
    return cachedChatSecret;
  }
  cachedChatSecret = crypto.randomBytes(32).toString('hex');
  return cachedChatSecret;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

function isSecureRequest(req: Request | http.IncomingMessage): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  if (xfProto.includes('https')) return true;
  if ('secure' in req && Boolean((req as Request).secure)) return true;
  return false;
}

function formatCookieHeader(
  name: string,
  value: string,
  req: Request,
  options?: { maxAgeSec?: number; clear?: boolean }
): string {
  const secure = isSecureRequest(req);
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
  ];
  if (secure) {
    if (process.env.ALLOW_CROSS_SITE_COOKIE === 'true') {
      parts.push('Secure', 'SameSite=None', 'Partitioned');
    } else {
      parts.push('Secure', 'SameSite=Lax');
    }
  } else {
    parts.push('SameSite=Lax');
  }
  if (options?.clear) {
    parts.push('Max-Age=0', 'Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  } else if (typeof options?.maxAgeSec === 'number') {
    parts.push(`Max-Age=${options.maxAgeSec}`);
  }
  return parts.join('; ');
}

function appendSetCookie(res: Response, cookieStr: string) {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookieStr);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieStr]);
  }
}

function setAuthCookie(res: Response, req: Request, token: string, persist = true) {
  const maxAgeSec = persist ? Math.floor(SESSION_TTL_MS / 1000) : undefined;
  appendSetCookie(res, formatCookieHeader(AUTH_COOKIE_NAME, token, req, { maxAgeSec }));
}

function clearAuthCookie(res: Response, req: Request) {
  appendSetCookie(res, formatCookieHeader(AUTH_COOKIE_NAME, '', req, { clear: true }));
}

function setChatCookies(res: Response, req: Request, sessionId: string, sessionKey: string) {
  const maxAgeSec = 7 * 24 * 60 * 60;
  appendSetCookie(res, formatCookieHeader(CHAT_SID_COOKIE_NAME, sessionId, req, { maxAgeSec }));
  appendSetCookie(res, formatCookieHeader(CHAT_KEY_COOKIE_NAME, sessionKey, req, { maxAgeSec }));
}

function isValidChatSessionId(sessionId: string): boolean {
  return /^chat-[a-zA-Z0-9_-]{8,64}$/.test(sessionId);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signChatSession(sessionId: string): string {
  return crypto.createHmac('sha256', getChatSecret()).update(sessionId).digest('hex');
}

function verifyChatSessionKey(sessionId: string, providedKey?: string): boolean {
  if (!sessionId || !providedKey || !isValidChatSessionId(sessionId)) return false;
  const expected = signChatSession(sessionId);
  return timingSafeStringEqual(expected, String(providedKey).trim());
}

function sanitizeImageUrl(raw: unknown): { valid: boolean; value?: string } {
  if (raw === undefined || raw === null) return { valid: true, value: undefined };
  const s = String(raw).trim();
  if (!s) return { valid: true, value: undefined };
  if (s.startsWith('/assets/') && !/[<>"'\s\\]/.test(s)) {
    return { valid: true, value: s };
  }
  if (/^https?:\/\//i.test(s) && s.length <= 2048 && !/[<>"'\s]/.test(s)) {
    return { valid: true, value: s };
  }
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(s) && s.length <= 5_500_000) {
    return { valid: true, value: s };
  }
  return { valid: false };
}

function getClientIp(req: Request): string {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function isStrongPassword(pw: string): boolean {
  if (pw.length < 8) return false;
  if (Buffer.byteLength(pw, 'utf8') > 72) return false;
  if (!/[A-Z]/.test(pw)) return false;
  if (!/[a-z]/.test(pw)) return false;
  if (!/[0-9]/.test(pw)) return false;
  return true;
}

function getMathChallengeSecret(): string {
  return (
    process.env.CHAT_SECRET?.trim() ||
    process.env.CONFIG_ENCRYPTION_KEY?.trim() ||
    db.vapidKeys?.privateKey ||
    getChatSecret()
  );
}

function hashPhotoDataUrl(photo: string): string {
  return crypto.createHash('sha256').update(photo.trim()).digest('hex');
}

function isReusedAttendancePhoto(userId: string, candidatePhoto: string): boolean {
  const targetHash = hashPhotoDataUrl(candidatePhoto);
  for (const rec of db.attendance) {
    if (rec.userId !== userId) continue;
    const existingPhotos = [rec.foto_bukti, rec.fotoUrl, rec.foto_bukti_pulang];
    for (const p of existingPhotos) {
      if (typeof p === 'string' && p.length > 0 && hashPhotoDataUrl(p) === targetHash) {
        return true;
      }
    }
  }
  return false;
}

function getServerClockOutLock(
  shift: 'Pagi' | 'Malam' | 'Non Shift',
  waktuMasukIso: string,
  now = new Date(),
  options?: {
    kegiatanFleksibel?: boolean;
    isWfh?: boolean;
    isDinasLuar?: boolean;
    alasanPulangFleksibel?: string;
  }
): { allowed: boolean; reason?: string; usedFlexibleExit?: boolean } {
  if (options?.isWfh || options?.isDinasLuar) {
    return { allowed: true };
  }
  const inMs = new Date(waktuMasukIso).getTime();
  if (Number.isNaN(inMs)) return { allowed: true };

  const WIB_OFFSET_MS = 7 * 3600 * 1000;
  const nowWibMs = now.getTime() + WIB_OFFSET_MS;
  const inWib = new Date(inMs + WIB_OFFSET_MS);
  const y = inWib.getUTCFullYear();
  const m = inWib.getUTCMonth();
  const d = inWib.getUTCDate();
  const h = inWib.getUTCHours();

  if (shift === 'Non Shift') {
    if (options?.kegiatanFleksibel || options?.isWfh) {
      return { allowed: true };
    }
    const unlockWibMs = Date.UTC(y, m, d, 16, 0, 0);
    if (nowWibMs < unlockWibMs) {
      const cleanFlexReason = String(options?.alasanPulangFleksibel ?? '').trim();
      if (cleanFlexReason.length >= 5) {
        return { allowed: true, usedFlexibleExit: true };
      }
      return {
        allowed: false,
        reason:
          'Non Shift standar 8 jam (08:00–16:00 WIB) pulang pukul 16:00 WIB. Jika tugas selesai lebih awal/fleksibel, wajib isi alasan pulang fleksibel (minimal 5 karakter).',
      };
    }
    return { allowed: true };
  }

  if (shift === 'Pagi') {
    const unlockWibMs = Date.UTC(y, m, d, 19, 0, 0);
    if (nowWibMs < unlockWibMs) {
      return {
        allowed: false,
        reason:
          'Absensi Shift Pagi (07:00–19:00 WIB · 12 jam) pulang pukul 19:00 WIB. Sebelum pukul 19:00 WIB belum bisa absen pulang.',
      };
    }
    return { allowed: true };
  }

  const unlockWibMs = h >= 12 ? Date.UTC(y, m, d + 1, 7, 0, 0) : Date.UTC(y, m, d, 7, 0, 0);
  if (nowWibMs < unlockWibMs) {
    return {
      allowed: false,
      reason:
        'Absensi Shift Malam (19:00–07:00 WIB · 12 jam) pulang pukul 07:00 WIB. Sebelum pukul 07:00 WIB belum bisa absen pulang.',
    };
  }
  return { allowed: true };
}

function getServerWibDateParts(now = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const getPart = (t: string) => parts.find((p) => p.type === t)?.value || '0';
  return {
    year: Number(getPart('year')) || now.getUTCFullYear(),
    month: Number(getPart('month')) || now.getUTCMonth() + 1,
    day: Number(getPart('day')) || now.getUTCDate(),
    hour: Number(getPart('hour')) % 24,
    minute: Number(getPart('minute')) % 60,
  };
}

function normalizeServerScheduleName(name: string): string {
  return String(name || '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isSameServerScheduleName(a: string, b: string): boolean {
  const na = normalizeServerScheduleName(a);
  const nb = normalizeServerScheduleName(b);
  if (!na || !nb) return false;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;
  const compactA = na.replace(/\s+/g, '');
  const compactB = nb.replace(/\s+/g, '');
  return compactA === compactB || compactA.includes(compactB) || compactB.includes(compactA);
}

function getScheduledShiftForUserToday(user: StoredUser): {
  todayCode: ShiftCode | null;
  prevCode: ShiftCode | null;
  nextCode: ShiftCode | null;
  isNightShiftCarryover: boolean;
} {
  const wib = getServerWibDateParts();
  const targetUnits = Array.from(
    new Set(
      [user.unitTugas, user.kelurahan].filter((u): u is UnitAbsensi => Boolean(u))
    )
  );
  const unitSchedules = (db.schedules || []).filter((s) =>
    targetUnits.length > 0 ? targetUnits.includes(s.unitTugas) : true
  );

  const findCodeOnDate = (year: number, month: number, day: number): ShiftCode | null => {
    const candidateSchedules = unitSchedules.filter((s) => s.year === year && s.month === month);
    for (const sched of candidateSchedules) {
      const member = sched.members.find((m) => isSameServerScheduleName(user.namaLengkap, m.nama));
      if (member) {
        const idx = Math.min((member.days.length || 31) - 1, Math.max(0, day - 1));
        return (member.days[idx] || 'L') as ShiftCode;
      }
    }
    return null;
  };

  const todayCode = findCodeOnDate(wib.year, wib.month, wib.day);
  const prevDate = new Date(Date.UTC(wib.year, wib.month - 1, wib.day - 1));
  const prevCode = findCodeOnDate(
    prevDate.getUTCFullYear(),
    prevDate.getUTCMonth() + 1,
    prevDate.getUTCDate()
  );
  const nextDate = new Date(Date.UTC(wib.year, wib.month - 1, wib.day + 1));
  const nextCode = findCodeOnDate(
    nextDate.getUTCFullYear(),
    nextDate.getUTCMonth() + 1,
    nextDate.getUTCDate()
  );
  // Lanjutan Piket Malam (19:00–07:00 WIB) tetap aktif hingga pukul 06:59 WIB
  const isNightShiftCarryover =
    (!todayCode || todayCode === 'L') && prevCode === 'M' && wib.hour < 7;

  return { todayCode, prevCode, nextCode, isNightShiftCarryover };
}

function getWibIsoDateFromDate(d: Date): string {
  const wib = getServerWibDateParts(d);
  return `${wib.year}-${String(wib.month).padStart(2, '0')}-${String(wib.day).padStart(2, '0')}`;
}

function getTodayWibIsoDate(): string {
  return getWibIsoDateFromDate(new Date());
}

/**
 * Mengembalikan catatan absensi yang SUDAH diklik "Akhiri Piket" (status === 'Selesai')
 * untuk siklus shift berjalan (absen hari ini atau shift malam kemarin yang baru diakhiri hari ini).
 */
function getCompletedAttendanceForCurrentCycle(
  userId: string,
  schedInfo: { todayCode: ShiftCode | null; prevCode: ShiftCode | null; nextCode: ShiftCode | null } | null
): AttendanceRecord | undefined {
  const wib = getServerWibDateParts();
  const todayWib = `${wib.year}-${String(wib.month).padStart(2, '0')}-${String(wib.day).padStart(2, '0')}`;

  const completed = db.attendance
    .filter((a) => {
      if (a.userId !== userId || a.status !== 'Selesai') return false;
      if (a.tanggal === todayWib) return true;
      if (a.waktuKeluar) {
        const outDate = new Date(a.waktuKeluar);
        if (!Number.isNaN(outDate.getTime()) && getWibIsoDateFromDate(outDate) === todayWib) {
          return true;
        }
      }
      return false;
    })
    .sort((a, b) => {
      const ta = new Date(a.waktuKeluar || a.waktuMasuk).getTime();
      const tb = new Date(b.waktuKeluar || b.waktuMasuk).getTime();
      return tb - ta;
    })[0];

  if (!completed) return undefined;

  // Jika yang baru diakhiri pagi ini adalah Piket Malam kemarin (termasuk telat masuk lewat tengah malam < 07:00 WIB),
  // sedangkan malam ini (mulai 18:00 WIB) anggota terjadwal Piket Malam lagi (Malam 2), buka kembali status Piket Malam.
  const wasCarryoverMalam1 =
    completed.tanggal !== todayWib ||
    (completed.shift === 'Malam' && Boolean(completed.jamMasukWib) && completed.jamMasukWib! < '07:00');
  if (wasCarryoverMalam1 && schedInfo?.todayCode === 'M' && wib.hour >= 18) {
    return undefined;
  }

  return completed;
}

function getApprovedLeaveForUserToday(userId: string): LeaveRequest | undefined {
  const todayWib = getTodayWibIsoDate();
  return (db.leaveRequests || []).find(
    (l) =>
      l.userId === userId &&
      l.status === 'Disetujui' &&
      l.tanggalMulai <= todayWib &&
      todayWib <= l.tanggalSelesai
  );
}

function formatApprovedLeaveLabel(leave: LeaveRequest): string {
  const leaveKind =
    leave.jenisIzin === 'Izin Lainnya' && leave.jenisLainnya
      ? leave.jenisLainnya
      : leave.jenisIzin;
  const rangeText =
    leave.tanggalMulai === leave.tanggalSelesai
      ? leave.tanggalMulai
      : `${leave.tanggalMulai} s/d ${leave.tanggalSelesai}`;
  return `${leaveKind} (Disetujui · ${rangeText})`;
}

function hasActiveDisposisiForUser(userId: string): boolean {
  return db.reports.some(
    (r) =>
      !r.kasusDitutup &&
      !r.isSpam &&
      r.tahap !== 'Selesai' &&
      Array.isArray(r.assignedUserIds) &&
      r.assignedUserIds.includes(userId)
  );
}

function parseTimeHmToMinutes(hm: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hm || '').trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function formatMinutesToHm(totalMin: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.floor(totalMin)));
  const hh = Math.floor(clamped / 60);
  const mm = clamped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function isUserTargetedByEvent(user: StoredUser, ev: SpecialEventAssignment): boolean {
  if (user.role !== 'anggota') return false;
  if ((user.status || 'Aktif') !== 'Aktif') return false;
  if (ev.targetScope === 'semua') return true;
  if (ev.targetScope === 'kecamatan') {
    return (
      user.unitTugas === 'Satgas Linmas Kecamatan' ||
      user.memberCategory === 'satgas' ||
      (!user.unitTugas && !user.kelurahan)
    );
  }
  if (ev.targetScope === 'kelurahan') {
    if (ev.targetKelurahan) {
      return user.kelurahan === ev.targetKelurahan || user.unitTugas === ev.targetKelurahan;
    }
    // Semua Kelurahan (4 Kelurahan, di luar Satgas Kecamatan)
    const isKecamatan =
      user.unitTugas === 'Satgas Linmas Kecamatan' ||
      (user.memberCategory === 'satgas' && !user.kelurahan);
    if (isKecamatan) return false;
    return Boolean(
      user.kelurahan ||
        (user.unitTugas && KELURAHAN_LIST.includes(user.unitTugas as Kelurahan))
    );
  }
  if (ev.targetScope === 'perorangan') {
    return Array.isArray(ev.targetUserIds) && ev.targetUserIds.includes(user.id);
  }
  return false;
}

function getTargetedUsersForEvent(ev: SpecialEventAssignment): StoredUser[] {
  return db.users.filter((u) => isUserTargetedByEvent(u, ev));
}

function getActiveEventForUserToday(user: StoredUser): SpecialEventAssignment | null {
  const todayWib = getTodayWibIsoDate();
  const matches = (db.specialEvents || []).filter(
    (ev) => ev.status === 'Aktif' && ev.tanggal === todayWib && isUserTargetedByEvent(user, ev)
  );
  if (matches.length === 0) return null;
  matches.sort((a, b) => {
    const typeRankA = a.eventType === 'Acara Besar' ? 0 : 1;
    const typeRankB = b.eventType === 'Acara Besar' ? 0 : 1;
    if (typeRankA !== typeRankB) return typeRankA - typeRankB;
    const timeCmp = a.startTime.localeCompare(b.startTime);
    if (timeCmp !== 0) return timeCmp;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
  return matches[0];
}

function isAnggotaScheduledOrClockedIn(userId: string): boolean {
  if (getApprovedLeaveForUserToday(userId)) return false;
  const user = db.users.find((u) => u.id === userId);
  if (user && getActiveEventForUserToday(user)) return true;
  const active = db.attendance.some((a) => a.userId === userId && a.status === 'Bertugas');
  if (active) return true;
  if (!user) return false;
  const schedInfo = getScheduledShiftForUserToday(user);
  // Jika sudah klik "Akhiri Piket" untuk siklus shift berjalan, anggota tidak lagi aktif piket
  if (getCompletedAttendanceForCurrentCycle(userId, schedInfo)) return false;
  if (!schedInfo) return false;
  return (
    schedInfo.todayCode === 'P' ||
    schedInfo.todayCode === 'M' ||
    schedInfo.todayCode === 'N' ||
    schedInfo.isNightShiftCarryover
  );
}

function canUserViewReport(user: StoredUser, report: Report): boolean {
  if (user.role === 'super_admin' || user.role === 'cs') return true;
  if (user.role === 'pelapor') return report.userId === user.id;
  if (user.role === 'admin_kelurahan') {
    return Boolean(user.kelurahan) && report.kelurahan === user.kelurahan;
  }
  if (user.role === 'anggota') {
    const isAssigned =
      Array.isArray(report.assignedUserIds) && report.assignedUserIds.includes(user.id);
    if (isLinmasRwUser(user)) {
      return Boolean(user.kelurahan) && report.kelurahan === user.kelurahan && isAssigned;
    }
    if (isAssigned) return true;
    // Anggota Satgas Linmas Kecamatan / Satlinmas Kelurahan yang sedang piket/bertugas dapat memantau
    // semua kejadian laporan non-spam di wilayah tugasnya; anggota yang sedang libur/lepas piket/izin tidak.
    if (!report.isSpam && isAnggotaScheduledOrClockedIn(user.id)) {
      const isSatgasKecamatan =
        user.memberCategory === 'satgas' ||
        user.unitTugas === 'Satgas Linmas Kecamatan' ||
        (!user.kelurahan && user.memberCategory !== 'satlinmas');
      if (isSatgasKecamatan) return true;
      return Boolean(user.kelurahan || user.unitTugas) && report.kelurahan === (user.kelurahan || user.unitTugas);
    }
    return false;
  }
  return false;
}

function getAnggotaDutyStatus(userId: string): AnggotaDutyStatus {
  // 1. Prioritas utama: izin resmi yang sudah disetujui Admin untuk tanggal hari ini (WIB)
  const approvedLeaveToday = getApprovedLeaveForUserToday(userId);
  if (approvedLeaveToday) {
    return {
      isOnDuty: false,
      dutyType: 'Izin',
      label: formatApprovedLeaveLabel(approvedLeaveToday),
    };
  }

  // 2. Prioritas penugasan Acara Besar / Acara dari Admin Kecamatan untuk tanggal hari ini (WIB)
  const userObj = db.users.find((u) => u.id === userId);
  const activeEventToday = userObj ? getActiveEventForUserToday(userObj) : null;
  if (activeEventToday) {
    const myEventAtt = (db.eventAttendances || []).find(
      (a) => a.eventId === activeEventToday.id && a.userId === userId
    );
    const timeRange = `${activeEventToday.startTime}–${activeEventToday.endTime} WIB`;
    const attSuffix = myEventAtt
      ? myEventAtt.status === 'Selesai'
        ? ` · Selesai (${myEventAtt.jamMasukWib}–${myEventAtt.jamKeluarWib || ''})`
        : ` · Hadir ${myEventAtt.jamMasukWib} WIB`
      : ' · Belum Absen';
    return {
      isOnDuty: true,
      dutyType: activeEventToday.eventType,
      label: `${activeEventToday.eventType}: ${activeEventToday.title} (${timeRange})${attSuffix}`,
      eventId: activeEventToday.id,
      eventTitle: activeEventToday.title,
      eventTimeRange: timeRange,
      eventLocation: activeEventToday.lokasi,
    };
  }

  // 3. Cek absensi aktif (sudah clock-in / sedang bertugas & BELUM klik Akhiri Piket)
  // Status WAJIB tetap Piket hingga jadwal pulang dan baru berubah setelah klik "Akhiri Piket".
  const active = db.attendance
    .filter((a) => a.userId === userId && a.status === 'Bertugas')
    .sort((a, b) => new Date(b.waktuMasuk).getTime() - new Date(a.waktuMasuk).getTime())[0];

  if (active) {
    if (active.shift === 'Non Shift') {
      return {
        isOnDuty: true,
        dutyType: 'Non Shift',
        label: active.isWfh
          ? 'Sedang Non Shift · WFH P3K (08:00–16:00 WIB)'
          : 'Sedang Non Shift (08:00–16:00 WIB / Fleksibel)',
      };
    }
    if (active.shift === 'Malam') {
      return {
        isOnDuty: true,
        dutyType: 'Piket Malam',
        label: 'Sedang Piket Malam (19:00–07:00 WIB)',
      };
    }
    return {
      isOnDuty: true,
      dutyType: 'Piket Pagi',
      label: 'Sedang Piket Pagi (07:00–19:00 WIB)',
    };
  }

  // 4. Cek jadwal piket resmi bulan berjalan (WIB)
  const user = db.users.find((u) => u.id === userId);
  const schedInfo = user ? getScheduledShiftForUserToday(user) : null;

  // 4b. Jika anggota SUDAH klik "Akhiri Piket" pada siklus shift berjalan,
  // langsung ubah status menjadi Lepas Piket atau Libur sesuai jadwalnya.
  const completedCurrentCycle = getCompletedAttendanceForCurrentCycle(userId, schedInfo);
  if (completedCurrentCycle) {
    if (schedInfo?.todayCode === 'L' && schedInfo?.prevCode === 'M') {
      return {
        isOnDuty: false,
        dutyType: 'Tidak Bertugas',
        label: 'Lepas Piket (Selesai Piket Malam)',
      };
    }
    if (schedInfo?.todayCode === 'L') {
      return {
        isOnDuty: false,
        dutyType: 'Tidak Bertugas',
        label: 'Libur (Sesuai Jadwal Piket)',
      };
    }
    if (completedCurrentCycle.shift === 'Malam') {
      return {
        isOnDuty: false,
        dutyType: 'Tidak Bertugas',
        label: 'Lepas Piket (Selesai Piket Malam)',
      };
    }
    if (schedInfo?.nextCode === 'L') {
      return {
        isOnDuty: false,
        dutyType: 'Tidak Bertugas',
        label: 'Libur (Selesai Piket)',
      };
    }
    return {
      isOnDuty: false,
      dutyType: 'Tidak Bertugas',
      label: 'Lepas Piket (Selesai Piket)',
    };
  }

  if (schedInfo) {
    if (schedInfo.todayCode === 'P') {
      return {
        isOnDuty: true,
        dutyType: 'Piket Pagi',
        label: 'Jadwal Piket Pagi (07:00–19:00 WIB)',
      };
    }
    if (schedInfo.todayCode === 'M' || schedInfo.isNightShiftCarryover) {
      return {
        isOnDuty: true,
        dutyType: 'Piket Malam',
        label: 'Jadwal Piket Malam (19:00–07:00 WIB)',
      };
    }
    if (schedInfo.todayCode === 'N') {
      const wibDateStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
      const yearKey = wibDateStr.slice(0, 4);
      const dayOfWeek = new Date(`${wibDateStr}T00:00:00+07:00`).getDay();
      let holidayName: string | undefined;
      try {
        const rawHolidays = JSON.parse(
          fs.readFileSync(path.join(process.cwd(), 'src', 'lib', 'nationalHolidays.json'), 'utf8')
        ) as Record<string, Array<{ date: string; name: string }>>;
        holidayName = rawHolidays[yearKey]?.find((h) => h.date === wibDateStr)?.name;
      } catch {
        holidayName = undefined;
      }
      if (holidayName) {
        return {
          isOnDuty: false,
          dutyType: 'Tidak Bertugas',
          label: `Libur — ${holidayName}`,
        };
      }
      if (dayOfWeek === 0 || dayOfWeek === 6) {
        return {
          isOnDuty: false,
          dutyType: 'Tidak Bertugas',
          label:
            dayOfWeek === 6
              ? 'Libur — Libur Akhir Pekan (Sabtu)'
              : 'Libur — Libur Akhir Pekan (Minggu)',
        };
      }
      return {
        isOnDuty: true,
        dutyType: 'Non Shift',
        label: 'Jadwal Non Shift (08:00–16:00 WIB / Fleksibel)',
      };
    }
  }

  // 5. Cek disposisi aktif dari Admin Kecamatan / Kelurahan
  if (hasActiveDisposisiForUser(userId)) {
    return {
      isOnDuty: true,
      dutyType: 'Non Shift',
      label: 'Bertugas · Disposisi Admin Kecamatan / Kelurahan',
    };
  }

  // 6. Status tidak piket / lepas piket / libur sesuai jadwal hari ini
  if (schedInfo?.todayCode === 'L' && schedInfo.prevCode === 'M') {
    return {
      isOnDuty: false,
      dutyType: 'Tidak Bertugas',
      label: 'Lepas Piket (Selesai Piket Malam)',
    };
  }
  if (schedInfo?.todayCode === 'L') {
    return {
      isOnDuty: false,
      dutyType: 'Tidak Bertugas',
      label: 'Libur (Sesuai Jadwal Piket)',
    };
  }

  return {
    isOnDuty: false,
    dutyType: 'Tidak Bertugas',
    label: 'Tidak Sedang Piket / Libur',
  };
}

function isSessionExpired(createdAt: string): boolean {
  const ts = new Date(createdAt).getTime();
  if (Number.isNaN(ts)) return true;
  return Date.now() - ts > SESSION_TTL_MS;
}

const URGENCY_PRIORITY_RANK: Record<Urgensi, number> = {
  Darurat: 0,
  Tinggi: 1,
  Sedang: 2,
  Rendah: 3,
};

function sortReportsByPriority(list: Report[]): Report[] {
  return list.sort((a, b) => {
    const aDone = a.tahap === 'Selesai' || Boolean(a.kasusDitutup) || Boolean(a.isSpam) ? 1 : 0;
    const bDone = b.tahap === 'Selesai' || Boolean(b.kasusDitutup) || Boolean(b.isSpam) ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    if (aDone === 0 && bDone === 0) {
      const aFollow = a.lastFollowUpAt ? new Date(a.lastFollowUpAt).getTime() : 0;
      const bFollow = b.lastFollowUpAt ? new Date(b.lastFollowUpAt).getTime() : 0;
      if (aFollow !== bFollow) return bFollow - aFollow;
    }
    const rankDiff =
      (URGENCY_PRIORITY_RANK[a.urgensi] ?? 9) - (URGENCY_PRIORITY_RANK[b.urgensi] ?? 9);
    if (rankDiff !== 0) return rankDiff;
    const createdDiff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    if (createdDiff !== 0) return createdDiff;
    return (
      new Date(b.updatedAt || b.createdAt).getTime() -
      new Date(a.updatedAt || a.createdAt).getTime()
    );
  });
}

const OFFICE_GEOFENCE_RADIUS_METERS = 100;
const MAX_GPS_ACCURACY_BUFFER_METERS = 25;
const MAX_ALLOWED_GPS_ACCURACY_METERS = 100;

const MANDALAJATI_OFFICE_POINTS: Array<{
  id: string;
  officeName: string;
  kelurahan: Kelurahan;
  lat: number;
  lng: number;
  radiusMeters: number;
}> = [
  {
    id: 'kantor-kecamatan-mandalajati',
    officeName: 'Kantor Kecamatan Mandalajati',
    kelurahan: 'Karangpamulang',
    lat: -6.895217,
    lng: 107.677077,
    radiusMeters: OFFICE_GEOFENCE_RADIUS_METERS,
  },
  {
    id: 'kantor-kelurahan-pasir-impun',
    officeName: 'Kantor Kelurahan Pasir Impun',
    kelurahan: 'Pasir Impun',
    lat: -6.894955,
    lng: 107.677378,
    radiusMeters: OFFICE_GEOFENCE_RADIUS_METERS,
  },
  {
    id: 'kantor-kelurahan-karangpamulang',
    officeName: 'Kantor Kelurahan Karangpamulang',
    kelurahan: 'Karangpamulang',
    lat: -6.8984,
    lng: 107.6742,
    radiusMeters: OFFICE_GEOFENCE_RADIUS_METERS,
  },
  {
    id: 'kantor-kelurahan-jatihandap',
    officeName: 'Kantor Kelurahan Jatihandap',
    kelurahan: 'Jatihandap',
    lat: -6.89397,
    lng: 107.66537,
    radiusMeters: OFFICE_GEOFENCE_RADIUS_METERS,
  },
  {
    id: 'kantor-kelurahan-sindangjaya',
    officeName: 'Kantor Kelurahan Sindangjaya',
    kelurahan: 'Sindangjaya',
    lat: -6.90033,
    lng: 107.68362,
    radiusMeters: OFFICE_GEOFENCE_RADIUS_METERS,
  },
];

interface ServerGpsSample {
  lat: number;
  lng: number;
  accuracy: number | null;
  altitude: number | null;
  altitudeAccuracy: number | null;
  speed: number | null;
  heading: number | null;
  timestamp: number;
}

const attendanceGeoHistoryStore = new Map<string, { lat: number; lng: number; at: number }>();

function haversineDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function formatDistanceServer(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '0 m';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

function countDecimalPlacesServer(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const str = String(value);
  if (str.includes('e') || str.includes('E')) return 6;
  const idx = str.indexOf('.');
  return idx === -1 ? 0 : str.length - idx - 1;
}

function checkMandalajatiGeofenceServer(
  lat: number,
  lng: number,
  accuracyMeters?: number,
  bounds?: { minRadiusMeters?: number; maxRadiusMeters?: number }
): {
  inside: boolean;
  nearestKelurahan: Kelurahan;
  nearestOfficeName: string;
  distanceMeters: number;
  distanceKm: number;
  minRadiusMeters: number;
  maxRadiusMeters: number;
  tooClose: boolean;
  accuracyTooLow: boolean;
} {
  const validAccuracy =
    typeof accuracyMeters === 'number' && Number.isFinite(accuracyMeters) && accuracyMeters >= 0
      ? accuracyMeters
      : undefined;
  const accuracyTooLow =
    validAccuracy !== undefined && validAccuracy > MAX_ALLOWED_GPS_ACCURACY_METERS;
  const accuracyBufferMeters =
    validAccuracy !== undefined && !accuracyTooLow
      ? Math.min(MAX_GPS_ACCURACY_BUFFER_METERS, validAccuracy)
      : 0;

  const effectiveMinRadius =
    typeof bounds?.minRadiusMeters === 'number' && Number.isFinite(bounds.minRadiusMeters)
      ? Math.max(0, Math.round(bounds.minRadiusMeters))
      : 0;
  const overrideMaxRadius =
    typeof bounds?.maxRadiusMeters === 'number' && Number.isFinite(bounds.maxRadiusMeters)
      ? Math.max(10, Math.round(bounds.maxRadiusMeters))
      : undefined;

  let nearestOffice = MANDALAJATI_OFFICE_POINTS[0];
  let minDistMeters = Infinity;
  let insideAnyOffice = false;
  let tooCloseAnyOffice = false;

  for (const office of MANDALAJATI_OFFICE_POINTS) {
    const officeMaxRadius = overrideMaxRadius ?? office.radiusMeters;
    const distMeters = haversineDistanceMeters(lat, lng, office.lat, office.lng);
    if (distMeters < minDistMeters) {
      minDistMeters = distMeters;
      nearestOffice = office;
    }
    if (!accuracyTooLow && distMeters <= officeMaxRadius + accuracyBufferMeters) {
      if (effectiveMinRadius > 0 && distMeters < effectiveMinRadius) {
        tooCloseAnyOffice = true;
      } else {
        insideAnyOffice = true;
      }
    }
  }

  const roundedMeters = Number.isFinite(minDistMeters) ? Math.round(minDistMeters) : 999999;

  return {
    inside: insideAnyOffice,
    nearestKelurahan: nearestOffice.kelurahan,
    nearestOfficeName: nearestOffice.officeName,
    distanceMeters: roundedMeters,
    distanceKm: Math.round((roundedMeters / 1000) * 100) / 100,
    minRadiusMeters: effectiveMinRadius,
    maxRadiusMeters: overrideMaxRadius ?? nearestOffice.radiusMeters,
    tooClose: !insideAnyOffice && tooCloseAnyOffice,
    accuracyTooLow,
  };
}

function parseServerGpsSamples(raw: unknown): ServerGpsSample[] {
  if (!Array.isArray(raw)) return [];
  const parsed: ServerGpsSample[] = [];
  for (const item of raw.slice(0, 6)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const lat = typeof obj.lat === 'number' && Number.isFinite(obj.lat) ? obj.lat : NaN;
    const lng = typeof obj.lng === 'number' && Number.isFinite(obj.lng) ? obj.lng : NaN;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      continue;
    }
    parsed.push({
      lat,
      lng,
      accuracy: typeof obj.accuracy === 'number' && Number.isFinite(obj.accuracy) ? obj.accuracy : null,
      altitude: typeof obj.altitude === 'number' && Number.isFinite(obj.altitude) ? obj.altitude : null,
      altitudeAccuracy:
        typeof obj.altitudeAccuracy === 'number' && Number.isFinite(obj.altitudeAccuracy)
          ? obj.altitudeAccuracy
          : null,
      speed: typeof obj.speed === 'number' && Number.isFinite(obj.speed) ? obj.speed : null,
      heading: typeof obj.heading === 'number' && Number.isFinite(obj.heading) ? obj.heading : null,
      timestamp: typeof obj.timestamp === 'number' && Number.isFinite(obj.timestamp) ? obj.timestamp : Date.now(),
    });
  }
  return parsed;
}

function detectFakeGpsServer(params: {
  userId: string;
  lat?: number;
  lng?: number;
  accuracyMeters?: number;
  geoSamples: ServerGpsSample[];
  geoTampered: boolean;
}): { suspected: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const now = Date.now();

  if (params.geoTampered) {
    reasons.push('API lokasi perangkat terdeteksi dimodifikasi (ekstensi/script Fake GPS).');
  }

  if (params.lat !== undefined && params.lng !== undefined) {
    if (params.accuracyMeters !== undefined && params.accuracyMeters <= 1) {
      reasons.push(
        `Akurasi GPS tidak wajar (${params.accuracyMeters} m), terindikasi Fake GPS / Mock Location.`
      );
    }
    if (
      countDecimalPlacesServer(params.lat) <= 3 &&
      countDecimalPlacesServer(params.lng) <= 3
    ) {
      reasons.push('Koordinat GPS terlalu bulat seperti hasil input manual Fake GPS.');
    }

    const prevRecord = attendanceGeoHistoryStore.get(params.userId);
    if (prevRecord) {
      const elapsedSec = Math.max(1, (now - prevRecord.at) / 1000);
      if (elapsedSec <= 20 * 60) {
        const jumpMeters = haversineDistanceMeters(
          prevRecord.lat,
          prevRecord.lng,
          params.lat,
          params.lng
        );
        const speedMps = jumpMeters / elapsedSec;
        if (jumpMeters > 500 && speedMps > 33.3) {
          reasons.push(
            `Perpindahan lokasi tidak masuk akal (${formatDistanceServer(
              jumpMeters
            )} dalam ${Math.round(elapsedSec)} dtk — indikasi Fake GPS).`
          );
        }
      }
    }
  }

  const samples = params.geoSamples;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (s.accuracy === null || s.accuracy <= 1) {
      reasons.push(
        `Akurasi sampel GPS tidak wajar (${s.accuracy ?? 0} m), terindikasi aplikasi Fake GPS.`
      );
      break;
    }
    if (Math.abs(now - s.timestamp) > 120_000) {
      reasons.push('Timestamp GPS tidak sinkron dengan waktu server (indikasi lokasi palsu/basi).');
      break;
    }
    if (
      s.altitude !== null &&
      Math.abs(s.altitude) < 10 &&
      (s.altitudeAccuracy === null || s.altitudeAccuracy === 0)
    ) {
      reasons.push(
        'Data elevasi GPS tidak wajar (0 mdpl untuk wilayah Bandung), terindikasi Mock Location / Fake GPS.'
      );
      break;
    }
    if (s.speed !== null && s.speed > 45) {
      reasons.push('Kecepatan pergerakan GPS tidak wajar saat absensi (indikasi spoofing).');
      break;
    }
    if (countDecimalPlacesServer(s.lat) <= 3 && countDecimalPlacesServer(s.lng) <= 3) {
      reasons.push('Koordinat sampel GPS terlalu bulat seperti hasil input manual Fake GPS.');
      break;
    }
  }

  if (samples.length >= 2) {
    let identicalCoordsCount = 0;
    for (let i = 1; i < samples.length; i++) {
      const prev = samples[i - 1];
      const curr = samples[i];
      const dtMs = curr.timestamp - prev.timestamp;
      if (dtMs < -1000) {
        reasons.push('Urutan waktu sampel GPS tidak konsisten (indikasi manipulasi lokasi).');
        break;
      }
      const distMeters = haversineDistanceMeters(prev.lat, prev.lng, curr.lat, curr.lng);
      const dtSec = Math.max(0.25, Math.abs(dtMs) / 1000);
      if (distMeters > 80 && distMeters / dtSec > 40) {
        reasons.push(
          `Lompatan lokasi GPS tidak wajar (${Math.round(distMeters)} m dalam ${dtSec.toFixed(
            1
          )} dtk — indikasi Fake GPS).`
        );
        break;
      }
      if (
        prev.lat === curr.lat &&
        prev.lng === curr.lng &&
        prev.accuracy === curr.accuracy &&
        dtMs >= 400
      ) {
        identicalCoordsCount++;
      }
    }

    const latest = samples[samples.length - 1];
    if (
      samples.length >= 3 &&
      identicalCoordsCount >= 2 &&
      latest.accuracy !== null &&
      latest.accuracy <= 5 &&
      (latest.altitude === 0 || (latest.speed === 0 && latest.heading === 0))
    ) {
      reasons.push(
        'Koordinat GPS statis sempurna tanpa fluktuasi sinyal satelit (indikasi aplikasi Fake GPS).'
      );
    }
  }

  return { suspected: reasons.length > 0, reasons };
}

function isLinmasRwUser(user: Pick<StoredUser, 'role' | 'memberCategory'>): boolean {
  return user.role === 'anggota' && user.memberCategory === 'linmas_rw';
}

function normalizeRwValue(raw?: unknown): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  const cleaned = String(raw)
    .trim()
    .toUpperCase()
    .replace(/^RW\.?\s*/i, '')
    .replace(/[^0-9A-Z]/g, '');
  if (!cleaned) return undefined;
  if (/^\d{1,2}$/.test(cleaned)) return cleaned.padStart(2, '0');
  return cleaned.slice(0, 6);
}

function getKtaKemendagriCode(unit: UnitAbsensi, kelurahan?: Kelurahan): string {
  const target = kelurahan || (KELURAHAN_LIST.includes(unit as Kelurahan) ? (unit as Kelurahan) : undefined);
  switch (target) {
    case 'Jatihandap':
      return '32.73.30.1001';
    case 'Karangpamulang':
      return '32.73.30.1002';
    case 'Pasir Impun':
      return '32.73.30.1003';
    case 'Sindangjaya':
      return '32.73.30.1004';
    default:
      return '32.73.30';
  }
}

function getWibDateIso(dateInput: Date | string | number): string {
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(dt);
  const y = parts.find((p) => p.type === 'year')?.value || String(dt.getFullYear());
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${d}`;
}

function getWibTodayIso(): string {
  return getWibDateIso(new Date());
}

function computeAutoRenewingKtaExpiry(tanggalTerbit: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(tanggalTerbit || '').trim());
  const todayStr = getWibTodayIso();
  if (!match) {
    const yr = Number(todayStr.slice(0, 4)) || new Date().getFullYear();
    return `${yr + 1}-${todayStr.slice(5)}`;
  }
  let expYear = Number(match[1]) + 1;
  const month = match[2];
  const day = match[3];
  const safeDay = month === '02' && day === '29' ? '28' : day;
  let candidate = `${expYear}-${month}-${safeDay}`;
  while (todayStr > candidate) {
    expYear += 1;
    candidate = `${expYear}-${month}-${safeDay}`;
  }
  return candidate;
}

function generatePermendagriKtaNumber(
  unit: UnitAbsensi,
  issueDateStr: string,
  cards: KtaCard[],
  excludeCardId?: string,
  kelurahan?: Kelurahan,
  tahunPengangkatan?: string
): string {
  const regionCode = getKtaKemendagriCode(unit, kelurahan);
  const yearMatch = /^(\d{4})/.exec(tahunPengangkatan || issueDateStr || '');
  const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  const basePrefix = `${regionCode}.${year}.`;
  const usedNumbers = new Set(
    cards.filter((k) => k.id !== excludeCardId).map((k) => k.nomorKta.toUpperCase())
  );
  let seq = 1;
  let candidate = `${basePrefix}${String(seq).padStart(3, '0')}`;
  while (usedNumbers.has(candidate.toUpperCase())) {
    seq += 1;
    candidate = `${basePrefix}${String(seq).padStart(3, '0')}`;
  }
  return candidate;
}

function syncKtaNumberWithYear(
  card: KtaCard,
  cards: KtaCard[],
  targetYear: string
): boolean {
  const cleanYear = String(targetYear || '').trim();
  if (!/^(19|20)\d{2}$/.test(cleanYear)) return false;
  const m = /^(.+)\.(\d{4})\.(\d+)$/.exec((card.nomorKta || '').trim());
  if (m && m[2] === cleanYear) return false;
  if (m) {
    const candidate = `${m[1]}.${cleanYear}.${m[3]}`;
    const conflict = cards.some(
      (k) => k.id !== card.id && k.nomorKta.toUpperCase() === candidate.toUpperCase()
    );
    card.nomorKta = conflict
      ? generatePermendagriKtaNumber(
          card.unitTugas,
          card.tanggalTerbit,
          cards,
          card.id,
          card.kelurahan,
          cleanYear
        )
      : candidate;
    return true;
  }
  card.nomorKta = generatePermendagriKtaNumber(
    card.unitTugas,
    card.tanggalTerbit,
    cards,
    card.id,
    card.kelurahan,
    cleanYear
  );
  return true;
}

function getDatabaseTteSettings(schema?: DatabaseSchema): TteSettings {
  return normalizeTteSettings(schema?.tteSettings ?? DEFAULT_TTE_SETTINGS);
}

function resolveKelurahanForKta(card: Pick<KtaCard, 'unitTugas' | 'kelurahan' | 'memberCategory'>): Kelurahan | null {
  if (card.kelurahan && KELURAHAN_LIST.includes(card.kelurahan)) {
    return card.kelurahan;
  }
  if (KELURAHAN_LIST.includes(card.unitTugas as Kelurahan)) {
    return card.unitTugas as Kelurahan;
  }
  return null;
}

function resolveSignatoryForScope(
  schema: DatabaseSchema | undefined,
  unitTugas: UnitAbsensi,
  kelurahan?: Kelurahan | null
): { signatory: TteSignatory; issuerUnit: string; isKecamatan: boolean } {
  const settings = getDatabaseTteSettings(schema);
  const resolvedKel =
    kelurahan && KELURAHAN_LIST.includes(kelurahan)
      ? kelurahan
      : KELURAHAN_LIST.includes(unitTugas as Kelurahan)
        ? (unitTugas as Kelurahan)
        : null;
  if (unitTugas === 'Satgas Linmas Kecamatan' || !resolvedKel) {
    return {
      signatory: settings.kecamatan,
      issuerUnit: 'Kecamatan Mandalajati',
      isKecamatan: true,
    };
  }
  const kelSig = settings.kelurahan[resolvedKel];
  let effectiveName = kelSig.name;
  if (!effectiveName && schema?.users) {
    const adminKelUser = schema.users.find(
      (u) => u.role === 'admin_kelurahan' && u.kelurahan === resolvedKel
    );
    if (adminKelUser?.namaLengkap) {
      effectiveName = adminKelUser.namaLengkap;
    }
  }
  return {
    signatory: {
      ...kelSig,
      name: effectiveName || `Kasi. Pemerintahan Kel. ${resolvedKel}`,
      title: kelSig.title || `Kasi. Pemerintahan Kel. ${resolvedKel}`,
    },
    issuerUnit: `Kelurahan ${resolvedKel}`,
    isKecamatan: false,
  };
}

function ensureKtaAutomaticTte(card: KtaCard, schema?: DatabaseSchema, forceSyncSigner = false): boolean {
  const activeSchema = schema;
  const resolvedKel = resolveKelurahanForKta(card);
  const { signatory, issuerUnit } = resolveSignatoryForScope(
    activeSchema,
    card.unitTugas,
    resolvedKel
  );
  const hasExisting = Boolean(card.tte?.signatureCode);
  if (
    !forceSyncSigner &&
    hasExisting &&
    card.tte?.enabled === signatory.enabled &&
    card.tte?.signerName === signatory.name &&
    card.tte?.signerTitle === signatory.title &&
    (card.tte?.signerNip || '') === (signatory.nip || '') &&
    card.tte?.issuerUnit === issuerUnit
  ) {
    return false;
  }
  const nowIso = new Date().toISOString();
  const digest = crypto
    .createHash('sha256')
    .update(`${card.id}|${card.nomorKta}|${card.namaLengkap}|${card.tanggalTerbit}|${issuerUnit}`)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();
  const yearMatch = /^(\d{4})/.exec(card.tanggalTerbit || '');
  const yr = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  card.tte = {
    enabled: signatory.enabled,
    signerName: signatory.name,
    signerTitle: signatory.title,
    signerNip: signatory.nip || undefined,
    signatureCode: card.tte?.signatureCode || `TTE-KTA-${yr}-${digest}`,
    signedAt: card.tte?.signedAt || card.createdAt || nowIso,
    issuerUnit,
  };
  return true;
}

function buildScheduleAutomaticTte(params: {
  scheduleId: string;
  unitTugas: UnitAbsensi;
  year: number;
  month: number;
  memberCount: number;
  signerName?: string;
  signerTitle?: string;
  signerNip?: string;
  existing?: ScheduleElectronicSignature;
  fallbackSignerName?: string;
  schema?: DatabaseSchema;
}): ScheduleElectronicSignature {
  const { signatory, issuerUnit } = resolveSignatoryForScope(
    params.schema,
    params.unitTugas
  );
  const tteSignerName = String(
    params.signerName || signatory.name || params.fallbackSignerName || 'Pejabat Penandatangan'
  ).trim();
  const tteSignerTitle = String(params.signerTitle || signatory.title).trim();
  const tteSignerNip = String(params.signerNip ?? signatory.nip ?? '').trim() || undefined;

  const sameSignerAsExisting =
    params.existing?.enabled &&
    params.existing.signatureCode &&
    params.existing.signerName === tteSignerName &&
    params.existing.signerTitle === tteSignerTitle &&
    (params.existing.signerNip || '') === (tteSignerNip || '');

  const nowIso = new Date().toISOString();
  const digest = crypto
    .createHash('sha256')
    .update(
      `${params.scheduleId}|${tteSignerName}|${tteSignerTitle}|${params.memberCount}|${nowIso}`
    )
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();

  return {
    enabled: signatory.enabled,
    signerName: tteSignerName,
    signerTitle: tteSignerTitle,
    signerNip: tteSignerNip,
    signatureCode:
      sameSignerAsExisting && params.existing?.signatureCode
        ? params.existing.signatureCode
        : `TTE-SMJ-${params.year}${String(params.month).padStart(2, '0')}-${digest}`,
    signedAt:
      sameSignerAsExisting && params.existing?.signedAt
        ? params.existing.signedAt
        : nowIso,
    issuerUnit,
  };
}

function buildDefaultJabatanForUser(user: StoredUser, resolvedUnit: UnitAbsensi): string {
  if (user.memberCategory === 'linmas_rw') {
    const rwStr = user.rw ? ` RW ${user.rw}` : ' RW';
    const kelStr = user.kelurahan ? ` Kel. ${user.kelurahan}` : '';
    return `Linmas${rwStr}${kelStr}`;
  }
  if (resolvedUnit === 'Satgas Linmas Kecamatan') {
    return 'Anggota Satgas Linmas Kecamatan';
  }
  return `Anggota Satlinmas Kel. ${resolvedUnit}`;
}

function syncExistingKtaWithUser(card: KtaCard, user?: StoredUser, schema?: DatabaseSchema): boolean {
  let changed = false;
  if (!card.berlakuHingga) {
    card.berlakuHingga = computeAutoRenewingKtaExpiry(card.tanggalTerbit);
    changed = true;
  }
  if (!card.tahunPengangkatan) {
    const ym = /^(\d{4})/.exec(user?.tahunPengangkatan || card.tanggalTerbit || '');
    card.tahunPengangkatan = ym ? ym[1] : String(new Date().getFullYear());
    changed = true;
  }
  if (user) {
    const expectedCategory: MemberCategory =
      user.memberCategory ||
      ((user.unitTugas || user.kelurahan) === 'Satgas Linmas Kecamatan' || !user.kelurahan
        ? 'satgas'
        : 'satlinmas');
    if (card.memberCategory !== expectedCategory) {
      card.memberCategory = expectedCategory;
      changed = true;
    }
    if ((user.rw || undefined) !== (card.rw || undefined)) {
      card.rw = user.rw;
      changed = true;
    }
    if (user.kelurahan && card.kelurahan !== user.kelurahan) {
      card.kelurahan = user.kelurahan;
      changed = true;
    }
    // Foto KTA mengacu pada foto profil (avatarUrl), bukan foto absensi (faceSampleUrl)
    if (user.avatarUrl && card.fotoUrl !== user.avatarUrl) {
      card.fotoUrl = user.avatarUrl;
      changed = true;
    } else if (!user.avatarUrl && user.faceSampleUrl && card.fotoUrl === user.faceSampleUrl) {
      card.fotoUrl = undefined;
      changed = true;
    }
  }
  if (card.tahunPengangkatan && syncKtaNumberWithYear(card, schema?.ktaCards || [], card.tahunPengangkatan)) {
    changed = true;
  }
  if (ensureKtaAutomaticTte(card, schema)) {
    changed = true;
  }
  if (changed) {
    card.updatedAt = new Date().toISOString();
  }
  return changed;
}

function refreshExistingKtaCards(schema: DatabaseSchema): boolean {
  if (!Array.isArray(schema.ktaCards)) schema.ktaCards = [];
  if (!Array.isArray(schema.deletedKtaUserIds)) schema.deletedKtaUserIds = [];
  let anyChanged = false;
  for (const card of schema.ktaCards) {
    const owner = schema.users.find((u) => u.id === card.userId);
    if (syncExistingKtaWithUser(card, owner, schema)) {
      anyChanged = true;
    }
  }
  return anyChanged;
}

function ensureKtaForUser(
  schema: DatabaseSchema,
  user: StoredUser,
  options?: { forceRecreate?: boolean }
): KtaCard | null {
  if (!Array.isArray(schema.ktaCards)) schema.ktaCards = [];
  if (!Array.isArray(schema.deletedKtaUserIds)) schema.deletedKtaUserIds = [];
  const existing = schema.ktaCards.find((k) => k.userId === user.id);
  const resolvedUnit: UnitAbsensi =
    user.unitTugas || user.kelurahan || 'Satgas Linmas Kecamatan';
  if (existing) {
    syncExistingKtaWithUser(existing, user, schema);
    return existing;
  }

  if (!options?.forceRecreate && schema.deletedKtaUserIds.includes(user.id)) {
    return null;
  }

  schema.deletedKtaUserIds = schema.deletedKtaUserIds.filter((id) => id !== user.id);

  const now = new Date();
  const issueDate = getWibTodayIso();
  const expiryDate = computeAutoRenewingKtaExpiry(issueDate);
  const nowIso = now.toISOString();
  const resolvedKelurahan =
    user.kelurahan ||
    (KELURAHAN_LIST.includes(resolvedUnit as Kelurahan) ? (resolvedUnit as Kelurahan) : undefined);
  const resolvedCategory: MemberCategory =
    user.memberCategory ||
    (resolvedUnit === 'Satgas Linmas Kecamatan' ? 'satgas' : 'satlinmas');
  const tahunAngkat = user.tahunPengangkatan || issueDate.slice(0, 4);
  const nomorKta = generatePermendagriKtaNumber(
    resolvedUnit,
    issueDate,
    schema.ktaCards,
    undefined,
    resolvedKelurahan,
    tahunAngkat
  );

  const created: KtaCard = {
    id: `kta-${crypto.randomUUID().slice(0, 8)}`,
    userId: user.id,
    nomorKta,
    namaLengkap: user.namaLengkap,
    jabatan: buildDefaultJabatanForUser(user, resolvedUnit),
    unitTugas: resolvedUnit,
    kelurahan: resolvedKelurahan,
    memberCategory: resolvedCategory,
    rw: resolvedCategory === 'linmas_rw' ? user.rw : undefined,
    tahunPengangkatan: tahunAngkat,
    alamat:
      resolvedCategory === 'linmas_rw'
        ? `${user.rw ? `RW ${user.rw}, ` : ''}Kelurahan ${resolvedKelurahan || resolvedUnit}, Kec. Mandalajati, Kota Bandung`
        : resolvedUnit === 'Satgas Linmas Kecamatan'
          ? 'Mako Kec. Mandalajati, Jl. Pasir Impun No. 33, Kota Bandung'
          : `Kelurahan ${resolvedUnit}, Kec. Mandalajati, Kota Bandung`,
    fotoUrl: user.avatarUrl,
    tanggalTerbit: issueDate,
    berlakuHingga: expiryDate,
    status: (user.status || 'Aktif') === 'Aktif' ? 'Aktif' : 'Nonaktif',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  ensureKtaAutomaticTte(created);
  schema.ktaCards.push(created);
  return created;
}

function ensureAllAnggotaKta(
  schema: DatabaseSchema,
  options?: { forceRecreateDeleted?: boolean }
) {
  refreshExistingKtaCards(schema);
  for (const u of schema.users) {
    if (u.role === 'anggota') {
      ensureKtaForUser(schema, u, { forceRecreate: Boolean(options?.forceRecreateDeleted) });
    }
  }
}

function isUserP3kEligible(u: StoredUser): boolean {
  if (u.role !== 'anggota') return false;
  if (u.isP3k === true) return true;
  const normName = u.namaLengkap.trim().toUpperCase();
  if (!normName) return false;
  const userUnit = u.unitTugas || u.kelurahan || 'Satgas Linmas Kecamatan';
  const unitSchedules = (db.schedules || []).filter((sch) => sch.unitTugas === userUnit);
  const candidates = unitSchedules.length > 0 ? unitSchedules : db.schedules || [];
  for (const sch of candidates) {
    const matched = (sch.members || []).some((m) => {
      if (!m.pppkPw) return false;
      const mName = String(m.nama || '').trim().toUpperCase();
      return Boolean(
        mName && (mName === normName || normName.includes(mName) || mName.includes(normName))
      );
    });
    if (matched) return true;
  }
  return false;
}

function computeHumanSimilarityServer(d1: number[], d2: number[]): {
  similarity: number;
  exactCopy: boolean;
} {
  if (!Array.isArray(d1) || !Array.isArray(d2) || d1.length < 64 || d1.length !== d2.length) {
    return { similarity: 0, exactCopy: false };
  }
  let sum = 0;
  for (let i = 0; i < d1.length; i++) {
    const a = Number(d1[i]);
    const b = Number(d2[i]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) {
      return { similarity: 0, exactCopy: false };
    }
    const diff = a - b;
    sum += diff * diff;
  }
  const exactCopy = sum < 1e-10;
  const dist = Math.round(100 * 25 * sum) / 100;
  if (dist === 0) return { similarity: 1, exactCopy };
  const root = Math.sqrt(dist);
  const norm = (1 - root / 100 - 0.2) / (0.8 - 0.2);
  const similarity = Math.round(100 * Math.max(Math.min(norm, 1), 0)) / 100;
  return { similarity, exactCopy };
}

function verifyLiveFaceEmbeddingOnServer(
  rawLiveEmbedding: unknown,
  storedEmbeddings: number[][] | undefined
): {
  valid: boolean;
  similarityPct: number;
  exactReplay: boolean;
  error?: string;
} {
  if (!Array.isArray(storedEmbeddings) || storedEmbeddings.length < 3) {
    return {
      valid: false,
      similarityPct: 0,
      exactReplay: false,
      error: 'Data wajah Anda belum lengkap (minimal 3 sampel). Silakan daftarkan wajah terlebih dahulu.',
    };
  }
  if (
    !Array.isArray(rawLiveEmbedding) ||
    rawLiveEmbedding.length < 64 ||
    rawLiveEmbedding.length > 2048
  ) {
    return {
      valid: false,
      similarityPct: 0,
      exactReplay: false,
      error: 'Data verifikasi vektor wajah tidak valid. Silakan ulangi pemindaian wajah langsung.',
    };
  }
  const liveVec = rawLiveEmbedding.map((v) => Number(v));
  if (!liveVec.every((v) => Number.isFinite(v))) {
    return {
      valid: false,
      similarityPct: 0,
      exactReplay: false,
      error: 'Vektor wajah mengandung nilai tidak valid. Silakan ulangi pemindaian wajah.',
    };
  }
  let bestSim = 0;
  let exactReplay = false;
  for (const sample of storedEmbeddings) {
    if (!Array.isArray(sample) || sample.length !== liveVec.length) continue;
    const { similarity, exactCopy } = computeHumanSimilarityServer(liveVec, sample);
    if (exactCopy) exactReplay = true;
    if (similarity > bestSim) bestSim = similarity;
  }
  if (exactReplay) {
    return {
      valid: false,
      similarityPct: 0,
      exactReplay: true,
      error: 'Terdeteksi duplikasi data vektor wajah (indikasi manipulasi). Lakukan pemindaian wajah langsung.',
    };
  }
  return {
    valid: true,
    similarityPct: Math.round(bestSim * 1000) / 10,
    exactReplay: false,
  };
}

interface FaceScanChallengeEntry {
  userId: string;
  purpose: 'clock_in' | 'clock_out';
  expiresAt: number;
  used: boolean;
}

const FACE_CHALLENGE_TTL_MS = 90_000;
const faceScanChallenges = new Map<string, FaceScanChallengeEntry>();
const recordClockInEmbeddings = new Map<string, number[]>();

function pruneExpiredFaceChallenges(): void {
  const now = Date.now();
  for (const [token, entry] of faceScanChallenges.entries()) {
    if (entry.used || entry.expiresAt <= now) {
      faceScanChallenges.delete(token);
    }
  }
  if (recordClockInEmbeddings.size > 500) {
    const keys = Array.from(recordClockInEmbeddings.keys());
    for (let i = 0; i < keys.length - 300; i++) {
      recordClockInEmbeddings.delete(keys[i]);
    }
  }
}

const FACE_CHALLENGE_POOL = ['blink', 'turn_left', 'turn_right', 'smile'] as const;
type FaceChallengeAction = (typeof FACE_CHALLENGE_POOL)[number];

function pickRandomFaceChallenges(count: 1 | 2): FaceChallengeAction[] {
  const pool: FaceChallengeAction[] = [...FACE_CHALLENGE_POOL];
  const picked: FaceChallengeAction[] = [];
  while (picked.length < count && pool.length > 0) {
    const idx = crypto.randomInt(0, pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}

function issueFaceScanChallenge(
  userId: string,
  purpose: 'clock_in' | 'clock_out',
  challengeCount: 1 | 2 = 1
): {
  challengeToken: string;
  expiresAt: number;
  ttlSeconds: number;
  challenges: FaceChallengeAction[];
} {
  pruneExpiredFaceChallenges();
  // Limit active challenges per user to avoid memory bloat
  for (const [tok, entry] of faceScanChallenges.entries()) {
    if (entry.userId === userId && entry.purpose === purpose) {
      faceScanChallenges.delete(tok);
    }
  }
  const challengeToken = crypto.randomBytes(24).toString('hex');
  const expiresAt = Date.now() + FACE_CHALLENGE_TTL_MS;
  const challenges = pickRandomFaceChallenges(challengeCount);
  faceScanChallenges.set(challengeToken, {
    userId,
    purpose,
    expiresAt,
    used: false,
  });
  return {
    challengeToken,
    expiresAt,
    ttlSeconds: Math.round(FACE_CHALLENGE_TTL_MS / 1000),
    challenges,
  };
}

function consumeFaceScanChallenge(
  rawToken: unknown,
  userId: string,
  purpose: 'clock_in' | 'clock_out'
): { ok: boolean; error?: string } {
  pruneExpiredFaceChallenges();
  const token = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (!token) {
    return {
      ok: false,
      error: 'Sesi verifikasi wajah tidak ditemukan. Tutup kamera lalu buka kembali Verifikasi Wajah.',
    };
  }
  const entry = faceScanChallenges.get(token);
  if (!entry) {
    return {
      ok: false,
      error: 'Sesi verifikasi wajah sudah kedaluwarsa atau sudah digunakan. Ulangi pemindaian wajah.',
    };
  }
  if (entry.used || entry.expiresAt < Date.now()) {
    faceScanChallenges.delete(token);
    return {
      ok: false,
      error: 'Waktu sesi pemindaian wajah habis (maks. 90 detik). Ulangi pemindaian wajah.',
    };
  }
  if (entry.userId !== userId || entry.purpose !== purpose) {
    return {
      ok: false,
      error: 'Token sesi verifikasi wajah tidak sesuai dengan aksi absensi Anda.',
    };
  }
  entry.used = true;
  faceScanChallenges.delete(token);
  return { ok: true };
}

function sanitizeUser(u: StoredUser, opts?: { includeFaceSample?: boolean }) {
  const resolvedUnit = u.unitTugas || u.kelurahan;
  const resolvedCategory: MemberCategory | undefined =
    u.role === 'anggota'
      ? u.memberCategory ||
        (resolvedUnit === 'Satgas Linmas Kecamatan' || !u.kelurahan ? 'satgas' : 'satlinmas')
      : undefined;
  const faceSampleCount = Array.isArray(u.faceEmbeddings)
    ? u.faceEmbeddings.length
    : u.faceRegistered
      ? 1
      : 0;
  return {
    id: u.id,
    username: u.username,
    namaLengkap: u.namaLengkap,
    email: u.email,
    noHp: u.noHp,
    nik: u.nik,
    role: u.role,
    status: u.status || 'Aktif',
    kelurahan: u.kelurahan,
    unitTugas: resolvedUnit,
    memberCategory: resolvedCategory,
    rw: resolvedCategory === 'linmas_rw' ? u.rw : undefined,
    tahunPengangkatan: u.tahunPengangkatan,
    avatarUrl: u.avatarUrl,
    emailVerified: u.emailVerified,
    googleLinked: u.googleLinked,
    faceRegistered: Boolean(u.faceRegistered || faceSampleCount > 0),
    faceSampleCount,
    ...(opts?.includeFaceSample ? { faceSampleUrl: u.faceSampleUrl } : {}),
    faceRegisteredAt: u.faceRegisteredAt,
    allowFaceReenroll: Boolean(u.allowFaceReenroll),
    deviceLockEnabled: Boolean((u as any).deviceLockEnabled),
    allowDeviceChange: Boolean((u as any).allowDeviceChange),
    registeredDeviceCount: Array.isArray((u as any).registeredDevices)
      ? (u as any).registeredDevices.filter((d: any) => d && d.isActive !== false).length
      : 0,
    isP3k: isUserP3kEligible(u),
    dutyStatus: u.role === 'anggota' ? getAnggotaDutyStatus(u.id) : undefined,
    activeSessionCount: db.sessions.filter(
      (s) => s.userId === u.id && !isSessionExpired(s.createdAt)
    ).length,
    createdAt: u.createdAt,
  };
}

function attachDispositionResponses<T extends { id: string }>(r: T): T & { dispositionResponses?: Record<string, DispositionResponse> } {
  const map = db.reportDispositionResponses?.[r.id];
  if (!map || Object.keys(map).length === 0) return r;
  return { ...r, dispositionResponses: map };
}

function sanitizeReportForPublic(r: Report) {
  return {
    id: r.id,
    ticketNumber: r.ticketNumber,
    userId: r.userId,
    namaPelapor: r.isAnonim ? 'Anonim (Identitas Dilindungi)' : r.namaPelapor,
    isAnonim: r.isAnonim,
    judul: r.judul,
    kelurahan: r.kelurahan,
    tanggalKejadian: r.tanggalKejadian,
    jamKejadian: r.jamKejadian,
    jenisLaporan: r.jenisLaporan,
    jenisLainnya: r.jenisLainnya,
    isiLaporan: r.isiLaporan,
    fotoUrl: r.fotoUrl || r.fotoUrls?.[0],
    fotoUrls:
      Array.isArray(r.fotoUrls) && r.fotoUrls.length > 0
        ? r.fotoUrls.slice(0, 3)
        : r.fotoUrl
          ? [r.fotoUrl]
          : undefined,
    lokasi: r.lokasi,
    latitude: r.latitude,
    longitude: r.longitude,
    urgensi: r.urgensi,
    tahap: r.tahap,
    officerStage: r.officerStage,
    isSpam: Boolean(r.isSpam),
    spamReason: r.spamReason,
    escalationStatus: r.escalationStatus,
    escalationReason: r.escalationReason,
    escalationRequestedBy: r.escalationRequestedBy,
    escalationRequestedAt: r.escalationRequestedAt,
    escalationDecisionBy: r.escalationDecisionBy,
    escalationDecisionNote: r.escalationDecisionNote,
    escalationDecisionAt: r.escalationDecisionAt,
    assignedUserIds: r.assignedUserIds,
    assignedNames: r.assignedNames,
    assignedBy: r.assignedBy,
    assignedAt: r.assignedAt,
    reviews: (r.reviews || []).map((rev) => ({
      ...rev,
      authorName: rev.authorRole === 'pelapor' && r.isAnonim ? 'Anonim (Pelapor)' : rev.authorName,
    })),
    kasusDitutup: Boolean(r.kasusDitutup),
    kasusDitutupAt: r.kasusDitutupAt,
    kasusDitutupOleh: r.kasusDitutupOleh,
    progressHistory: r.progressHistory,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

function sanitizeReportForTracking(r: Report) {
  const pub = sanitizeReportForPublic(r);
  const { userId: _userId, ...trackingSafe } = pub;
  return trackingSafe;
}

function sanitizePostComment(pc: PostCommentRecord) {
  return {
    id: pc.id,
    postId: pc.postId,
    authorName: pc.authorName,
    text: pc.text,
    createdAt: pc.createdAt,
  };
}

function normalizeWaNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('62')) return '0' + digits.slice(2);
  if (digits.startsWith('8')) return '0' + digits;
  return digits;
}

interface AuthedRequest extends Request {
  currentUser?: StoredUser;
  sessionToken?: string;
}

function extractAuthToken(req: Request | http.IncomingMessage): string | undefined {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[AUTH_COOKIE_NAME]?.trim();
  return cookieToken || undefined;
}

function getUserFromRequest(req: Request): { user?: StoredUser; token?: string } {
  const token = extractAuthToken(req);
  if (!token) return {};
  const session = db.sessions.find((s) => s.token === token);
  if (!session) return {};
  if (isSessionExpired(session.createdAt)) {
    db.sessions = db.sessions.filter((s) => s.token !== token);
    saveDatabase();
    return {};
  }
  const user = db.users.find((u) => u.id === session.userId);
  if (!user || !user.emailVerified || (user.status && user.status !== 'Aktif')) return {};
  return { user, token };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const { user, token } = getUserFromRequest(req);
  if (!user) {
    res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk mengakses layanan ini.' });
    return;
  }
  if (db.maintenance?.enabled && user.role !== 'super_admin') {
    res.status(503).json({
      error:
        'Portal sedang dalam pemeliharaan (Mode Maintenance). Saat ini hanya Super Admin yang dapat mengakses sistem.',
      maintenance: true,
    });
    return;
  }
  req.currentUser = user;
  req.sessionToken = token;
  next();
}

// WebSocket state tracking
interface WsClientMeta {
  ws: WebSocket;
  role: string;
  userId?: string;
  sessionId?: string;
  trackedTicket?: string;
  name?: string;
  email?: string;
  chatPanelOpen?: boolean;
  msgTimestamps: number[];
}

const wsClients = new Set<WsClientMeta>();

function getPresencePayload() {
  let connectedAdmins = 0;
  let openChatStaff = 0;
  for (const client of wsClients) {
    if (
      client.ws.readyState === WebSocket.OPEN &&
      (client.role === 'super_admin' || client.role === 'admin_kelurahan' || client.role === 'cs')
    ) {
      connectedAdmins += 1;
      if (client.chatPanelOpen) {
        openChatStaff += 1;
      }
    }
  }
  const scheduled = getScheduledChatStatus();
  const mode = db.chatPresenceMode || 'auto';
  // Aturan: jika mode 'auto', otomatis Online (walaupun hari libur/di luar jam kerja)
  // HANYA saat ada Admin Kec / Admin Kel / CS yang sedang membuka halaman/tab Live Chat.
  // Jika tidak ada yang membuka Live Chat, otomatis Siap Siaga.
  const adminOnline =
    mode === 'online'
      ? true
      : mode === 'standby'
        ? false
        : openChatStaff > 0;
  const reason =
    mode === 'online'
      ? 'Mode Online manual diaktifkan oleh petugas'
      : mode === 'standby'
        ? 'Mode Siap Siaga manual diaktifkan oleh petugas'
        : openChatStaff > 0
          ? `${openChatStaff} petugas (CS / Admin) sedang membuka Live Chat`
          : 'Belum ada petugas yang membuka Live Chat — pesan Anda tetap tersimpan';
  return {
    adminOnline,
    statusLabel: adminOnline ? 'Online' : 'Siap Siaga',
    connectedAdmins: openChatStaff,
    totalConnectedStaff: connectedAdmins,
    manualStandby: !adminOnline,
    mode,
    reason,
    scheduleWindow: scheduled.scheduleWindow,
  };
}

function broadcastAll(event: Record<string, unknown>) {
  const data = JSON.stringify(event);
  for (const client of wsClients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  }
}

function broadcastToRoles(
  roles: UserRole[],
  event: Record<string, unknown>,
  options?: { excludeLinmasRw?: boolean }
) {
  const data = JSON.stringify(event);
  for (const client of wsClients) {
    if (client.ws.readyState === WebSocket.OPEN && roles.includes(client.role as UserRole)) {
      if (options?.excludeLinmasRw && client.userId) {
        const usr = db.users.find((u) => u.id === client.userId);
        if (usr && isLinmasRwUser(usr)) continue;
      }
      client.ws.send(data);
    }
  }
}

let vapidInitialized = false;

function ensureVapidConfigured(): { publicKey: string; subject: string } | null {
  try {
    const envPub = process.env.VAPID_PUBLIC_KEY?.trim();
    const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
    const envSub = process.env.VAPID_SUBJECT?.trim() || 'mailto:laporsimandja@gmail.com';
    let keys =
      envPub && envPriv
        ? { publicKey: envPub, privateKey: envPriv, subject: envSub }
        : db.vapidKeys;
    if (!keys || !keys.publicKey || !keys.privateKey) {
      const generated = webpush.generateVAPIDKeys();
      keys = {
        publicKey: generated.publicKey,
        privateKey: generated.privateKey,
        subject: envSub,
      };
      db.vapidKeys = keys;
      saveDatabase();
    }
    if (!vapidInitialized) {
      webpush.setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);
      vapidInitialized = true;
    }
    return { publicKey: keys.publicKey, subject: keys.subject };
  } catch (err) {
    console.warn('[WebPush] Gagal menginisialisasi VAPID:', (err as Error)?.message || err);
    return null;
  }
}

function resolvePushTargetUrl(notif: Partial<ReportNotification>, role?: UserRole): string {
  const type = notif.type;
  if (type === 'leave') {
    return role === 'anggota' ? '/anggota?tab=izin' : '/admin?tab=izin';
  }
  if (type === 'event') {
    return role === 'anggota' ? '/anggota?tab=absensi' : '/admin?tab=acara';
  }
  if (type === 'internal_chat') {
    return role === 'anggota' ? '/anggota?tab=chat' : '/admin?tab=koordinasi';
  }
  if (type === 'emergency') {
    if (role === 'super_admin') return '/admin?tab=darurat';
    if (role === 'admin_kelurahan') return '/admin?tab=laporan';
    return '/anggota?tab=pengaduan';
  }
  if (role === 'pelapor') {
    return notif.reportId
      ? `/dashboard?reportId=${encodeURIComponent(notif.reportId)}`
      : '/dashboard';
  }
  if (role === 'anggota') {
    return notif.reportId
      ? `/anggota?tab=pengaduan&reportId=${encodeURIComponent(notif.reportId)}`
      : '/anggota?tab=pengaduan';
  }
  if (role === 'super_admin' || role === 'admin_kelurahan') {
    return notif.reportId
      ? `/admin?tab=laporan&reportId=${encodeURIComponent(notif.reportId)}`
      : '/admin?tab=laporan';
  }
  return notif.ticketNumber ? `/cek-status/${encodeURIComponent(notif.ticketNumber)}` : '/';
}

async function sendWebPushToUser(
  userId: string,
  payload: {
    title: string;
    body: string;
    url?: string;
    tag?: string;
    urgent?: boolean;
    sound?: 'default' | 'emergency';
  }
): Promise<{ sent: number; failed: number; subscriptionCount: number; lastError?: string }> {
  const subs = (db.pushSubscriptions || []).filter((s) => s.userId === userId);
  if (subs.length === 0) return { sent: 0, failed: 0, subscriptionCount: 0 };
  if (!ensureVapidConfigured()) {
    return {
      sent: 0,
      failed: subs.length,
      subscriptionCount: subs.length,
      lastError: 'Konfigurasi VAPID server belum aktif.',
    };
  }

  const jsonPayload = JSON.stringify({
    title: payload.title || 'LAPOR SiMandja',
    body: payload.body || 'Ada pembaruan baru di LAPOR SiMandja.',
    url: payload.url || '/',
    tag: payload.tag || `simandja-push-${Date.now()}`,
    urgent: Boolean(payload.urgent),
    sound: payload.sound || (payload.urgent ? 'emergency' : 'default'),
    timestamp: Date.now(),
  });

  const staleIds = new Set<string>();
  let sent = 0;
  let failed = 0;
  let lastError: string | undefined;

  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
          },
          jsonPayload,
          { TTL: 3600, urgency: 'high' }
        );
        sent += 1;
      } catch (err) {
        failed += 1;
        const pushErr = err as { statusCode?: number; body?: string; message?: string };
        const statusCode = pushErr?.statusCode;
        lastError = statusCode
          ? `HTTP ${statusCode}${pushErr?.body ? `: ${String(pushErr.body).slice(0, 120)}` : ''}`
          : String(pushErr?.message || 'Gagal mengirim Web Push');
        if (statusCode === 404 || statusCode === 410 || statusCode === 401 || statusCode === 403) {
          staleIds.add(sub.id);
        } else {
          console.warn(`[WebPush] Gagal kirim ke ${userId} (${sub.id}):`, lastError);
        }
      }
    })
  );

  if (staleIds.size > 0 && Array.isArray(db.pushSubscriptions)) {
    db.pushSubscriptions = db.pushSubscriptions.filter((s) => !staleIds.has(s.id));
    saveDatabase();
  }
  return { sent, failed, subscriptionCount: subs.length, lastError };
}

function recordAuditLog(
  actor: Pick<StoredUser, 'id' | 'namaLengkap' | 'role'> | null,
  params: {
    action: string;
    category: AuditLogCategory;
    targetId?: string;
    targetLabel?: string;
    details: string;
  }
): AdminAuditLog {
  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  const entry: AdminAuditLog = {
    id: `aud-${crypto.randomUUID().slice(0, 10)}`,
    actorId: actor?.id || 'system',
    actorName: actor?.namaLengkap || 'Sistem Otomatis SiMandja',
    actorRole: actor?.role || 'super_admin',
    action: params.action.slice(0, 120),
    category: params.category,
    targetId: params.targetId,
    targetLabel: params.targetLabel?.slice(0, 140),
    details: params.details.slice(0, 500),
    createdAt: new Date().toISOString(),
  };
  db.auditLogs.unshift(entry);
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
  return entry;
}

const SLA_MINUTES_BY_URGENCY: Record<Urgensi, number> = {
  Darurat: 30,
  Tinggi: 120,
  Sedang: 720,
  Rendah: 1440,
};

let telegramTokenResolver: (() => { token: string; source: 'vault' | 'env' | 'none'; last4: string }) | null = null;

function registerTelegramTokenResolver(
  fn: () => { token: string; source: 'vault' | 'env' | 'none'; last4: string }
) {
  telegramTokenResolver = fn;
}

function getEffectiveTelegramConfig() {
  const saved = db?.telegramSettings;
  const resolved = telegramTokenResolver
    ? telegramTokenResolver()
    : (() => {
        const envTok = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';
        return {
          token: envTok,
          source: (envTok ? 'env' : 'none') as 'vault' | 'env' | 'none',
          last4: envTok.length >= 4 ? envTok.slice(-4) : '',
        };
      })();
  const chatId = (saved?.chatId || process.env.TELEGRAM_CHAT_ID || '').trim();
  const enabled = saved ? Boolean(saved.enabled) : Boolean(resolved.token && chatId);
  return {
    enabled,
    chatId,
    token: resolved.token,
    tokenSource: resolved.source,
    tokenLast4: resolved.last4,
    notifyAllReports: Boolean(saved?.notifyAllReports),
    notifyDisposisi: saved?.notifyDisposisi !== false,
    notifySlaEscalation: saved?.notifySlaEscalation !== false,
    notifyAttendance: Boolean(saved?.notifyAttendance),
    notifyReviews: saved?.notifyReviews !== false,
    notifyDailyRecap: saved?.notifyDailyRecap !== false,
    webhookSecret: saved?.webhookSecret || '',
    webhookEnabled: Boolean(saved?.webhookEnabled),
    updatedAt: saved?.updatedAt,
    updatedBy: saved?.updatedBy,
  };
}

type TelegramInlineButton = { text: string; url?: string; callback_data?: string };

function getTelegramAppBaseUrl(): string {
  const raw = (process.env.APP_URL || process.env.SHARED_APP_URL || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(raw)) return '';
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    // Telegram Bot API strictly rejects inline keyboard URLs pointing to loopback/local addresses
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local')
    ) {
      return '';
    }
    return raw;
  } catch {
    return '';
  }
}

function buildTelegramReportButtons(report: Pick<Report, 'ticketNumber' | 'latitude' | 'longitude'>): TelegramInlineButton[][] {
  const rows: TelegramInlineButton[][] = [];
  const baseUrl = getTelegramAppBaseUrl();
  const navRow: TelegramInlineButton[] = [];
  if (baseUrl) {
    navRow.push({
      text: '🔎 Buka Tiket',
      url: `${baseUrl}/cek-status/${encodeURIComponent(report.ticketNumber)}`,
    });
    navRow.push({
      text: '🛠️ Dashboard Admin',
      url: `${baseUrl}/admin`,
    });
  }
  if (navRow.length > 0) rows.push(navRow);
  if (
    typeof report.latitude === 'number' &&
    typeof report.longitude === 'number' &&
    Number.isFinite(report.latitude) &&
    Number.isFinite(report.longitude)
  ) {
    rows.push([
      {
        text: '📍 Lihat Lokasi di Maps',
        url: `https://maps.google.com/?q=${report.latitude},${report.longitude}`,
      },
    ]);
  }
  return rows;
}

async function sendTelegramAlert(
  message: string,
  override?: {
    token?: string;
    chatId?: string;
    force?: boolean;
    buttons?: TelegramInlineButton[][];
  }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const cfg = getEffectiveTelegramConfig();
    const token = (override?.token ?? cfg.token).trim();
    const chatId = (override?.chatId ?? cfg.chatId).trim();
    if (!override?.force && !cfg.enabled) {
      return { ok: false, error: 'Notifikasi Telegram belum diaktifkan.' };
    }
    if (!token || !chatId) {
      return { ok: false, error: 'Bot Token atau Chat ID Telegram belum diisi.' };
    }
    const basePayload: Record<string, unknown> = {
      chat_id: chatId,
      text: message.slice(0, 3900),
      disable_web_page_preview: true,
    };
    const hasButtons = Boolean(override?.buttons && override.buttons.length > 0);
    const payload = hasButtons
      ? { ...basePayload, reply_markup: { inline_keyboard: override!.buttons } }
      : basePayload;
    const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) {
      const body = await resp.json().catch(() => ({} as { description?: string }));
      // If Telegram rejected inline_keyboard button URL (e.g., private/invalid URL), retry without buttons
      if (hasButtons && resp.status === 400 && /button|reply_markup|url/i.test(body.description || '')) {
        const retryResp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(basePayload),
          signal: AbortSignal.timeout(5000),
        });
        if (retryResp.ok) return { ok: true };
      }
      return {
        ok: false,
        error: body.description || `Telegram API merespons HTTP ${resp.status}.`,
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: (err as Error)?.name === 'TimeoutError'
        ? 'Koneksi ke Telegram API timeout.'
        : 'Gagal menghubungi Telegram API.',
    };
  }
}

async function sendTelegramPhotoAlert(
  photoSource: string | undefined,
  caption: string,
  buttons?: TelegramInlineButton[][]
): Promise<{ ok: boolean; error?: string }> {
  const cfg = getEffectiveTelegramConfig();
  if (!cfg.enabled || !cfg.token || !cfg.chatId) {
    return { ok: false, error: 'Notifikasi Telegram belum aktif.' };
  }
  const cleanPhoto = String(photoSource || '').trim();
  if (!cleanPhoto) {
    return sendTelegramAlert(caption, { buttons });
  }
  try {
    let resp: globalThis.Response;
    const safeCaption = caption.slice(0, 1000);
    if (/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(cleanPhoto)) {
      const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i.exec(cleanPhoto);
      if (!match) return sendTelegramAlert(caption, { buttons });
      const mime = match[1].toLowerCase();
      const buf = Buffer.from(match[2], 'base64');
      if (buf.length === 0 || buf.length > 9 * 1024 * 1024) {
        return sendTelegramAlert(caption, { buttons });
      }
      const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
      const form = new FormData();
      form.append('chat_id', cfg.chatId);
      form.append('caption', safeCaption);
      if (buttons && buttons.length > 0) {
        form.append('reply_markup', JSON.stringify({ inline_keyboard: buttons }));
      }
      form.append('photo', new Blob([buf], { type: mime }), `laporan.${ext}`);
      resp = await fetch(`https://api.telegram.org/bot${cfg.token}/sendPhoto`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(8000),
      });
    } else if (/^https:\/\//i.test(cleanPhoto)) {
      const payload: Record<string, unknown> = {
        chat_id: cfg.chatId,
        photo: cleanPhoto,
        caption: safeCaption,
      };
      if (buttons && buttons.length > 0) {
        payload.reply_markup = { inline_keyboard: buttons };
      }
      resp = await fetch(`https://api.telegram.org/bot${cfg.token}/sendPhoto`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      });
    } else {
      return sendTelegramAlert(caption, { buttons });
    }
    if (!resp.ok) {
      // Fallback safely to text message if photo upload rejected
      return sendTelegramAlert(caption, { buttons });
    }
    return { ok: true };
  } catch {
    return sendTelegramAlert(caption, { buttons });
  }
}

function buildTelegramDailyRecapText(label = 'REKAP HARIAN'): string {
  const today = getTodayWibIsoDate();
  const nonSpam = (db.reports || []).filter((r) => !r.isSpam);
  const activeReports = nonSpam.filter((r) => r.tahap !== 'Selesai' && !r.kasusDitutup);
  const daruratActive = activeReports.filter((r) => r.urgensi === 'Darurat');
  const selesaiToday = nonSpam.filter(
    (r) => (r.tahap === 'Selesai' || r.kasusDitutup) && String(r.updatedAt || '').slice(0, 10) === today
  );
  const masukToday = nonSpam.filter((r) => String(r.createdAt || '').slice(0, 10) === today);
  const nowMs = Date.now();
  const overdueSla = activeReports.filter((r) => {
    const target = SLA_MINUTES_BY_URGENCY[r.urgensi] ?? 720;
    const createdMs = new Date(r.createdAt).getTime();
    return Number.isFinite(createdMs) && Math.floor((nowMs - createdMs) / 60_000) > target;
  });

  const attToday = (db.attendance || []).filter((a) => a.tanggal === today);
  const onDuty = (db.attendance || []).filter((a) => a.status === 'Bertugas');
  const dinasLuarCount = attToday.filter((a) => a.isDinasLuar).length;
  const wfhCount = attToday.filter((a) => a.isWfh).length;
  const eventToday = (db.eventAttendances || []).filter((e) => e.tanggal === today).length;

  let ratingSum = 0;
  let reviewCount = 0;
  for (const r of nonSpam) {
    if (!Array.isArray(r.reviews)) continue;
    for (const rev of r.reviews) {
      if (typeof rev.rating === 'number' && rev.rating >= 1 && rev.rating <= 5) {
        ratingSum += rev.rating;
        reviewCount += 1;
      }
    }
  }
  const avgRatingStr = reviewCount > 0 ? `${(ratingSum / reviewCount).toFixed(1)}/5 (${reviewCount} ulasan)` : 'Belum ada';

  return [
    `📊 ${label} — LAPOR SiMandja`,
    `Tanggal: ${today} WIB`,
    ``,
    `LAPORAN MASYARAKAT:`,
    `• Masuk hari ini: ${masukToday.length}`,
    `• Selesai hari ini: ${selesaiToday.length}`,
    `• Masih aktif: ${activeReports.length}`,
    `• Darurat aktif: ${daruratActive.length}`,
    `• Melewati SLA: ${overdueSla.length}`,
    `• Rating warga: ${avgRatingStr}`,
    ``,
    `KEHADIRAN ANGGOTA:`,
    `• Sedang bertugas: ${onDuty.length}`,
    `• Absen hari ini: ${attToday.length}`,
    `• Dinas Luar: ${dinasLuarCount} | WFH: ${wfhCount}`,
    `• Hadir Acara Besar: ${eventToday}`,
  ].join('\n');
}

function buildTelegramMainMenuButtons(): TelegramInlineButton[][] {
  return [
    [
      { text: '📊 Rekap Hari Ini', callback_data: '/rekap' },
      { text: '🚨 Tiket Darurat', callback_data: '/darurat' },
    ],
    [
      { text: '📥 Belum Disposisi', callback_data: '/belum' },
      { text: '⚙️ Sedang Diproses', callback_data: '/proses' },
    ],
    [
      { text: '🆕 Laporan Terbaru', callback_data: '/terbaru' },
      { text: '✅ Selesai Terbaru', callback_data: '/selesai' },
    ],
    [
      { text: '📈 Statistik Total', callback_data: '/statistik' },
      { text: '📆 Rekap 7 Hari', callback_data: '/mingguan' },
    ],
    [
      { text: '🟢 Piket Aktif', callback_data: '/piket' },
      { text: '📅 Ringkasan Absen', callback_data: '/absen' },
    ],
    [
      { text: '⏰ Anggota Telat', callback_data: '/telat' },
      { text: '🏃 Kegiatan Hari Ini', callback_data: '/kegiatan' },
    ],
    [
      { text: '📝 Data Izin', callback_data: '/izin' },
      { text: '🗓️ Jadwal Piket', callback_data: '/jadwal' },
    ],
    [
      { text: '🎉 Acara Khusus', callback_data: '/acara' },
      { text: '🏆 Top KPI Personel', callback_data: '/kpi' },
    ],
    [
      { text: '🛰️ Patroli QR', callback_data: '/patroli' },
      { text: '📦 Inventaris', callback_data: '/inventaris' },
    ],
    [
      { text: '📋 Status Disposisi', callback_data: '/disposisi' },
    ],
    [
      { text: '📍 Jatihandap', callback_data: '/kelurahan Jatihandap' },
      { text: '📍 Pasir Impun', callback_data: '/kelurahan Pasir Impun' },
    ],
    [
      { text: '📍 Sindangjaya', callback_data: '/kelurahan Sindangjaya' },
      { text: '📍 Karangpamulang', callback_data: '/kelurahan Karangpamulang' },
    ],
    [
      { text: '☎️ Kontak Posko', callback_data: '/kontak' },
      { text: '💡 Panduan & Ping', callback_data: '/panduan' },
    ],
  ];
}

function isTelegramChatAllowed(configuredChatId: string, incomingChatId: string): boolean {
  const cleanIncoming = String(incomingChatId || '').trim();
  if (!cleanIncoming) return false;
  const allowedList = String(configuredChatId || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return allowedList.includes(cleanIncoming);
}

function buildTelegramResponse(
  rawText: string
): { text: string; buttons?: TelegramInlineButton[][] } | null {
  const clean = rawText.trim();
  if (!clean.startsWith('/')) return null;
  const parts = clean.split(/\s+/);
  const cmd = parts[0].split('@')[0].toLowerCase();
  const arg = parts.slice(1).join(' ').trim();
  const today = getTodayWibIsoDate();

  if (cmd === '/start' || cmd === '/help' || cmd === '/menu') {
    const activeCount = (db.reports || []).filter((r) => !r.kasusDitutup && !r.isSpam).length;
    const onDutyCount = (db.attendance || []).filter((a) => a.tanggal === today && a.status === 'Bertugas').length;
    return {
      text: [
        `🛡️ BOT POSKO LAPOR SiMandja`,
        `Kecamatan Mandalajati · Kota Bandung`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `📌 Status Live (${today} WIB)`,
        `• Tiket aktif: ${activeCount}`,
        `• Piket bertugas: ${onDutyCount} personel`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `🔎 Perintah Ketik Cepat:`,
        `• /status <TIKET> — Lacak resi laporan`,
        `• /cari <kata> — Cari laporan`,
        `• /kelurahan <nama> — Info wilayah`,
        `• /terbaru [N] — N laporan terakhir`,
        ``,
        `👇 Tap tombol menu di bawah untuk akses instan:`,
      ].join('\n'),
      buttons: buildTelegramMainMenuButtons(),
    };
  }
  if (cmd === '/rekap') {
    return {
      text: buildTelegramDailyRecapText('REKAP POSKO'),
      buttons: [
        [
          { text: '🔄 Refresh Rekap', callback_data: '/rekap' },
          { text: '📈 Statistik', callback_data: '/statistik' },
        ],
        [
          { text: '🚨 Darurat', callback_data: '/darurat' },
          { text: '📋 Menu Utama', callback_data: '/menu' },
        ],
      ],
    };
  }
  if (cmd === '/darurat') {
    const list = (db.reports || []).filter(
      (r) => !r.isSpam && !r.kasusDitutup && r.tahap !== 'Selesai' && r.urgensi === 'Darurat'
    );
    if (list.length === 0) {
      return {
        text: `✅ Tidak ada tiket DARURAT aktif saat ini.`,
        buttons: [[{ text: '📋 Menu Utama', callback_data: '/menu' }]],
      };
    }
    const lines = list.slice(0, 10).map(
      (r, idx) =>
        `${idx + 1}. ${r.ticketNumber} · Kel. ${r.kelurahan} · ${r.tahap} (${r.jenisLaporan})`
    );
    return {
      text: [`🚨 TIKET DARURAT AKTIF (${list.length}):`, ...lines].join('\n'),
      buttons: [
        [
          { text: '🔄 Refresh', callback_data: '/darurat' },
          { text: '📋 Menu Utama', callback_data: '/menu' },
        ],
      ],
    };
  }
  if (cmd === '/belum') {
    const list = (db.reports || [])
      .filter(
        (r) =>
          !r.isSpam &&
          !r.kasusDitutup &&
          r.tahap !== 'Selesai' &&
          (!Array.isArray(r.assignedUserIds) || r.assignedUserIds.length === 0)
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    if (list.length === 0) {
      return {
        text: `✅ Semua laporan aktif sudah didisposisikan ke petugas.`,
        buttons: [[{ text: '📋 Menu Utama', callback_data: '/menu' }]],
      };
    }
    const lines = list.slice(0, 10).map(
      (r, idx) =>
        `${idx + 1}. ${r.ticketNumber} [${r.urgensi}] · Kel. ${r.kelurahan} · ${r.jenisLaporan}`
    );
    return {
      text: [`📥 BELUM DIDISPOSISIKAN (${list.length}):`, ...lines].join('\n'),
      buttons: [
        [
          { text: '🔄 Refresh', callback_data: '/belum' },
          { text: '📋 Menu Utama', callback_data: '/menu' },
        ],
      ],
    };
  }
  if (cmd === '/terbaru') {
    const limit = Math.min(10, Math.max(1, Number.parseInt(arg, 10) || 5));
    const list = (db.reports || [])
      .filter((r) => !r.isSpam)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit);
    if (list.length === 0) {
      return { text: `ℹ️ Belum ada laporan masyarakat yang masuk.` };
    }
    const lines = list.map(
      (r, idx) =>
        `${idx + 1}. ${r.ticketNumber} · ${r.tahap} [${r.urgensi}]\n   Kel. ${r.kelurahan} — ${r.judul}`
    );
    return {
      text: [`🆕 ${list.length} LAPORAN TERBARU:`, ...lines].join('\n'),
      buttons: [[{ text: '📋 Menu Utama', callback_data: '/menu' }]],
    };
  }
  if (cmd === '/cari') {
    if (arg.length < 2) {
      return { text: `ℹ️ Gunakan format: /cari <kata kunci> (min. 2 huruf)` };
    }
    const needle = arg.toLowerCase();
    const list = (db.reports || [])
      .filter(
        (r) =>
          !r.isSpam &&
          [r.ticketNumber, r.judul, r.lokasi, r.kelurahan, r.jenisLaporan, r.jenisLainnya]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(needle))
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 8);
    if (list.length === 0) {
      return { text: `🔍 Tidak ditemukan tiket dengan kata kunci "${arg}".` };
    }
    const lines = list.map(
      (r, idx) => `${idx + 1}. ${r.ticketNumber} · ${r.tahap} · Kel. ${r.kelurahan} — ${r.judul}`
    );
    return { text: [`🔍 HASIL PENCARIAN "${arg}" (${list.length}):`, ...lines].join('\n') };
  }
  if (cmd === '/kelurahan') {
    if (!arg) {
      return {
        text: `Pilih wilayah yang ingin dicek:`,
        buttons: [
          [
            { text: 'Jatihandap', callback_data: '/kelurahan Jatihandap' },
            { text: 'Pasir Impun', callback_data: '/kelurahan Pasir Impun' },
          ],
          [
            { text: 'Sindangjaya', callback_data: '/kelurahan Sindangjaya' },
            { text: 'Karangpamulang', callback_data: '/kelurahan Karangpamulang' },
          ],
          [{ text: 'Satgas Kecamatan', callback_data: '/kelurahan Kecamatan' }],
        ],
      };
    }
    const lower = arg.toLowerCase();
    const isKec = lower.includes('kec');
    const matchedKel = isKec
      ? null
      : KELURAHAN_LIST.find((k) => k.toLowerCase().includes(lower));
    if (!isKec && !matchedKel) {
      return {
        text: `❌ Wilayah "${arg}" tidak dikenal. Pilihan: ${KELURAHAN_LIST.join(', ')}, atau Kecamatan.`,
      };
    }
    const unitName = isKec ? 'Satgas Linmas Kecamatan' : matchedKel!;
    const activeRep = (db.reports || []).filter(
      (r) =>
        !r.isSpam &&
        !r.kasusDitutup &&
        r.tahap !== 'Selesai' &&
        (isKec || r.kelurahan === matchedKel)
    );
    const activeDuty = (db.attendance || []).filter(
      (a) => a.status === 'Bertugas' && a.unitTugas === unitName
    );
    const todayActs = (db.activityReports || []).filter(
      (a) => a.unitTugas === unitName && (a.createdAt || '').slice(0, 10) === today
    );
    const waitActs = todayActs.filter((a) => a.statusPantauan === 'Menunggu Pantauan').length;
    return {
      text: [
        `📍 RINGKASAN ${unitName.toUpperCase()}:`,
        `• Laporan aktif: ${activeRep.length} (Darurat: ${activeRep.filter((r) => r.urgensi === 'Darurat').length})`,
        `• Anggota piket aktif: ${activeDuty.length}`,
        `• Kegiatan hari ini: ${todayActs.length} (Menunggu pantauan: ${waitActs})`,
        activeDuty.length > 0
          ? `Petugas: ${activeDuty.slice(0, 8).map((a) => a.namaAnggota).join(', ')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
      buttons: [[{ text: '📋 Menu Utama', callback_data: '/menu' }]],
    };
  }
  if (cmd === '/statistik') {
    const valid = (db.reports || []).filter((r) => !r.isSpam);
    const selesai = valid.filter((r) => r.tahap === 'Selesai' || r.kasusDitutup).length;
    const darurat = valid.filter(
      (r) => !r.kasusDitutup && r.tahap !== 'Selesai' && r.urgensi === 'Darurat'
    ).length;
    const menunggu = valid.filter((r) => !r.kasusDitutup && r.tahap === 'Proses Verifikasi').length;
    const proses = Math.max(0, valid.length - selesai - menunggu);
    const pct = valid.length > 0 ? Math.round((selesai / valid.length) * 100) : 0;
    const byKel = KELURAHAN_LIST.map(
      (k) => `  - ${k}: ${valid.filter((r) => r.kelurahan === k).length} tiket`
    );
    return {
      text: [
        `📈 STATISTIK LAPOR SiMandja:`,
        `• Total laporan valid: ${valid.length}`,
        `• Selesai: ${selesai} (${pct}%)`,
        `• Diproses: ${proses} | Menunggu: ${menunggu}`,
        `• Darurat aktif: ${darurat}`,
        `• Sebaran wilayah:`,
        ...byKel,
      ].join('\n'),
      buttons: [[{ text: '📋 Menu Utama', callback_data: '/menu' }]],
    };
  }
  if (cmd === '/kegiatan') {
    const todayActs = (db.activityReports || []).filter(
      (a) => (a.createdAt || '').slice(0, 10) === today
    );
    const terpantau = todayActs.filter((a) => a.statusPantauan === 'Terpantau').length;
    const menunggu = todayActs.length - terpantau;
    if (todayActs.length === 0) {
      return {
        text: `ℹ️ Belum ada laporan kegiatan anggota hari ini (${today} WIB).`,
        buttons: [[{ text: '📋 Menu Utama', callback_data: '/menu' }]],
      };
    }
    const lines = todayActs.slice(0, 8).map(
      (a, idx) =>
        `${idx + 1}. ${a.namaAnggota} (${a.unitTugas}) · ${a.statusPantauan}\n   ${a.judul}`
    );
    return {
      text: [
        `🏃 KEGIATAN HARI INI (${today} WIB):`,
        `• Total: ${todayActs.length} | Terpantau: ${terpantau} | Menunggu: ${menunggu}`,
        ...lines,
      ].join('\n'),
      buttons: [[{ text: '📋 Menu Utama', callback_data: '/menu' }]],
    };
  }
  if (cmd === '/izin') {
    const pending = (db.leaveRequests || []).filter((l) => l.status === 'Menunggu Persetujuan');
    const activeToday = (db.leaveRequests || []).filter(
      (l) => l.status === 'Disetujui' && l.tanggalMulai <= today && today <= l.tanggalSelesai
    );
    const pLines = pending
      .slice(0, 8)
      .map(
        (l, idx) =>
          `${idx + 1}. ${l.namaAnggota} (${l.unitTugas}) · ${l.jenisIzin} (${l.tanggalMulai} s/d ${l.tanggalSelesai})`
      );
    const aLines = activeToday
      .slice(0, 8)
      .map((l, idx) => `${idx + 1}. ${l.namaAnggota} (${l.unitTugas}) · ${l.jenisIzin}`);
    return {
      text: [
        `📝 STATUS IZIN ANGGOTA (${today} WIB):`,
        `• Menunggu persetujuan: ${pending.length}`,
        ...(pLines.length > 0 ? pLines : ['  (tidak ada pengajuan menunggu)']),
        `• Izin disetujui hari ini: ${activeToday.length}`,
        ...(aLines.length > 0 ? aLines : ['  (tidak ada anggota izin hari ini)']),
      ].join('\n'),
      buttons: [[{ text: '📋 Menu Utama', callback_data: '/menu' }]],
    };
  }
  if (cmd === '/acara') {
    const list = (db.specialEvents || []).filter(
      (e) => e.status === 'Aktif' || e.tanggal === today
    );
    if (list.length === 0) {
      return {
        text: `ℹ️ Tidak ada acara/penugasan khusus aktif hari ini.`,
        buttons: [[{ text: '📋 Menu Utama', callback_data: '/menu' }]],
      };
    }
    const lines = list.slice(0, 8).map(
      (e, idx) =>
        `${idx + 1}. ${e.title} (${e.tanggal})\n   ${e.startTime}–${e.endTime} WIB · ${e.lokasi}`
    );
    return {
      text: [`🎉 PENUGASAN ACARA KHUSUS (${list.length}):`, ...lines].join('\n'),
      buttons: [[{ text: '📋 Menu Utama', callback_data: '/menu' }]],
    };
  }
  if (cmd === '/jadwal') {
    const [yStr, mStr, dStr] = today.split('-');
    const yearNum = Number(yStr);
    const monthNum = Number(mStr);
    const dayIdx = Number(dStr) - 1;
    const monthSchedules = (db.schedules || []).filter(
      (s) => s.year === yearNum && s.month === monthNum
    );
    const pagiNames: string[] = [];
    const malamNames: string[] = [];
    for (const sch of monthSchedules) {
      for (const row of sch.members || []) {
        const shiftVal = String(row.days?.[dayIdx] ?? '').toUpperCase();
        if (shiftVal === 'P' || shiftVal === 'PAGI' || shiftVal === 'P1' || shiftVal === 'P2') {
          pagiNames.push(row.nama);
        } else if (shiftVal === 'M' || shiftVal === 'MALAM' || shiftVal === 'M1' || shiftVal === 'M2') {
          malamNames.push(row.nama);
        }
      }
    }
    if (pagiNames.length === 0 && malamNames.length === 0) {
      return {
        text: `ℹ️ Belum ada jadwal piket tercatat untuk tanggal ${today}.`,
        buttons: [[{ text: '📋 Menu Utama', callback_data: '/menu' }]],
      };
    }
    return {
      text: [
        `🗓️ JADWAL PIKET HARI INI (${today} WIB):`,
        `• Shift Pagi (${pagiNames.length}): ${pagiNames.slice(0, 12).join(', ') || '-'}`,
        `• Shift Malam (${malamNames.length}): ${malamNames.slice(0, 12).join(', ') || '-'}`,
      ].join('\n'),
      buttons: [[{ text: '📋 Menu Utama', callback_data: '/menu' }]],
    };
  }
  if (cmd === '/kontak') {
    const cfg = db.siteConfig;
    const emerg = (cfg?.emergencyPhones || [])
      .filter((e) => e.active !== false)
      .slice(0, 6)
      .map((e) => `• ${e.name}: ${e.primaryNumber}`);
    return {
      text: [
        `☎️ KONTAK RESMI POSKO SiMandja:`,
        `• WhatsApp Piket: ${cfg?.whatsappDisplay || cfg?.whatsappNumber || '0811131025'}`,
        `• Email: ${cfg?.officialEmail || 'laporsimandja@gmail.com'}`,
        ...(emerg.length > 0 ? ['Nomor Darurat:', ...emerg] : []),
      ].join('\n'),
      buttons: [[{ text: '📋 Menu Utama', callback_data: '/menu' }]],
    };
  }
  if (cmd === '/status') {
    if (!arg) return { text: `ℹ️ Gunakan format: /status <NOMOR-TIKET>` };
    const needle = arg.toUpperCase();
    const rep = (db.reports || []).find((r) => r.ticketNumber.toUpperCase() === needle);
    if (!rep) return { text: `❌ Tiket "${arg}" tidak ditemukan.` };
    const lastHist =
      Array.isArray(rep.progressHistory) && rep.progressHistory.length > 0
        ? rep.progressHistory[rep.progressHistory.length - 1]
        : null;
    return {
      text: [
        `🔎 STATUS TIKET ${rep.ticketNumber}`,
        `Tahap: ${rep.tahap}${rep.kasusDitutup ? ' (Ditutup)' : ''}`,
        `Urgensi: ${rep.urgensi}`,
        `Wilayah: Kel. ${rep.kelurahan}`,
        `Jenis: ${rep.jenisLaporan}`,
        `Petugas: ${rep.assignedNames?.join(', ') || 'Belum didisposisikan'}`,
        lastHist ? `Update terakhir: ${lastHist.catatan}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      buttons: buildTelegramReportButtons(rep),
    };
  }
  if (cmd === '/piket') {
    const active = (db.attendance || []).filter((a) => a.status === 'Bertugas');
    if (active.length === 0) {
      return {
        text: `ℹ️ Saat ini belum ada anggota dengan status piket aktif.`,
        buttons: [[{ text: '📋 Menu Utama', callback_data: '/menu' }]],
      };
    }
    const lines = active.slice(0, 20).map((a, idx) => {
      const modeLabel = a.isDinasLuar ? 'Dinas Luar' : a.isWfh ? 'WFH' : `Shift ${a.shift}`;
      return `${idx + 1}. ${a.namaAnggota} (${a.unitTugas}) · ${modeLabel}`;
    });
    return {
      text: [`🟢 ANGGOTA BERTUGAS AKTIF (${active.length}):`, ...lines].join('\n'),
      buttons: [
        [
          { text: '🔄 Refresh', callback_data: '/piket' },
          { text: '📋 Menu Utama', callback_data: '/menu' },
        ],
      ],
    };
  }
  if (cmd === '/absen') {
    const list = (db.attendance || []).filter((a) => a.tanggal === today);
    const selesai = list.filter((a) => a.status === 'Selesai').length;
    const bertugas = list.filter((a) => a.status === 'Bertugas').length;
    const telat = list.filter((a) => a.ketepatan === 'Telat').length;
    const dl = list.filter((a) => a.isDinasLuar).length;
    const wfh = list.filter((a) => a.isWfh).length;
    const evCount = (db.eventAttendances || []).filter((e) => e.tanggal === today).length;
    return {
      text: [
        `📅 ABSENSI HARI INI (${today} WIB):`,
        `• Total absen: ${list.length}`,
        `• Sedang bertugas: ${bertugas} | Selesai: ${selesai}`,
        `• Telat: ${telat} | Dinas Luar: ${dl} | WFH: ${wfh}`,
        `• Hadir Acara Besar: ${evCount}`,
      ].join('\n'),
      buttons: [
        [
          { text: '🔄 Refresh', callback_data: '/absen' },
          { text: '⏰ Anggota Telat', callback_data: '/telat' },
        ],
        [
          { text: '🟢 Piket Aktif', callback_data: '/piket' },
          { text: '📋 Menu Utama', callback_data: '/menu' },
        ],
      ],
    };
  }
  if (cmd === '/proses') {
    const active = (db.reports || [])
      .filter((r) => !r.kasusDitutup && !r.isSpam && r.tahap !== 'Tulis Laporan')
      .slice(0, 8);
    if (active.length === 0) {
      return {
        text: `ℹ️ Saat ini belum ada laporan yang sedang dalam tahap proses lapangan.`,
        buttons: [[{ text: '🔄 Refresh', callback_data: '/proses' }, { text: '📋 Menu Utama', callback_data: '/menu' }]],
      };
    }
    const lines = active.map(
      (r, idx) => `${idx + 1}. [${r.ticketNumber}] ${r.judul}\n   └ ${r.tahap} · Kel. ${r.kelurahan}`
    );
    return {
      text: [
        `⚙️ LAPORAN SEDANG DIPROSES (${active.length})`,
        `━━━━━━━━━━━━━━━━━━━━`,
        ...lines,
      ].join('\n'),
      buttons: [
        [
          { text: '🔄 Refresh', callback_data: '/proses' },
          { text: '📥 Belum Disposisi', callback_data: '/belum' },
        ],
        [{ text: '📋 Menu Utama', callback_data: '/menu' }],
      ],
    };
  }
  if (cmd === '/selesai') {
    const done = (db.reports || [])
      .filter((r) => !r.isSpam && (r.kasusDitutup || r.tahap === 'Selesai'))
      .sort((a, b) => String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt)))
      .slice(0, 5);
    if (done.length === 0) {
      return {
        text: `ℹ️ Belum ada laporan dengan status selesai.`,
        buttons: [[{ text: '📋 Menu Utama', callback_data: '/menu' }]],
      };
    }
    const lines = done.map(
      (r, idx) => `${idx + 1}. [${r.ticketNumber}] ${r.judul}\n   └ Kel. ${r.kelurahan} · ${r.kasusDitutup ? 'Ditutup' : 'Selesai'}`
    );
    return {
      text: [
        `✅ LAPORAN SELESAI TERBARU (${done.length})`,
        `━━━━━━━━━━━━━━━━━━━━`,
        ...lines,
      ].join('\n'),
      buttons: [
        [
          { text: '🔄 Refresh', callback_data: '/selesai' },
          { text: '📈 Statistik Total', callback_data: '/statistik' },
        ],
        [{ text: '📋 Menu Utama', callback_data: '/menu' }],
      ],
    };
  }
  if (cmd === '/telat') {
    const lateList = (db.attendance || []).filter((a) => a.tanggal === today && a.ketepatan === 'Telat');
    if (lateList.length === 0) {
      return {
        text: [
          `⏰ ANGGOTA TELAT (${today})`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `✅ Mantap! Tidak ada anggota yang terlambat absen hari ini.`,
        ].join('\n'),
        buttons: [
          [
            { text: '🔄 Refresh', callback_data: '/telat' },
            { text: '📅 Ringkasan Absen', callback_data: '/absen' },
          ],
          [{ text: '📋 Menu Utama', callback_data: '/menu' }],
        ],
      };
    }
    const lines = lateList.slice(0, 15).map(
      (a, idx) => `${idx + 1}. ${a.namaAnggota} (${a.unitTugas})\n   └ Masuk: ${a.jamMasukWib || '-'} WIB · Shift ${a.shift}`
    );
    return {
      text: [
        `⏰ ANGGOTA TELAT HARI INI (${lateList.length})`,
        `━━━━━━━━━━━━━━━━━━━━`,
        ...lines,
      ].join('\n'),
      buttons: [
        [
          { text: '🔄 Refresh', callback_data: '/telat' },
          { text: '📅 Ringkasan Absen', callback_data: '/absen' },
        ],
        [{ text: '📋 Menu Utama', callback_data: '/menu' }],
      ],
    };
  }
  if (cmd === '/mingguan') {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const recentReports = (db.reports || []).filter((r) => {
      if (r.isSpam) return false;
      const ts = new Date(r.createdAt).getTime();
      return Number.isFinite(ts) && ts >= cutoff;
    });
    const done7 = recentReports.filter((r) => r.kasusDitutup || r.tahap === 'Selesai').length;
    const darurat7 = recentReports.filter((r) => r.urgensi === 'Darurat').length;
    const att7 = (db.attendance || []).filter((a) => {
      const ts = new Date(`${a.tanggal}T00:00:00+07:00`).getTime();
      return Number.isFinite(ts) && ts >= cutoff;
    }).length;
    const act7 = (db.activityReports || []).filter((a) => {
      const ts = new Date(a.createdAt).getTime();
      return Number.isFinite(ts) && ts >= cutoff;
    }).length;
    const patrol7 = (db.patrolLogs || []).filter((p) => {
      const ts = new Date(p.createdAt).getTime();
      return Number.isFinite(ts) && ts >= cutoff;
    }).length;
    return {
      text: [
        `📆 REKAP OPERASIONAL 7 HARI TERAKHIR`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `• Laporan masuk: ${recentReports.length}`,
        `• Laporan selesai/ditutup: ${done7}`,
        `• Tiket Darurat: ${darurat7}`,
        `• Total check-in absensi: ${att7}`,
        `• Laporan kegiatan anggota: ${act7}`,
        `• Check-in Patroli QR: ${patrol7}`,
      ].join('\n'),
      buttons: [
        [
          { text: '🔄 Refresh', callback_data: '/mingguan' },
          { text: '📈 Statistik Total', callback_data: '/statistik' },
        ],
        [{ text: '📋 Menu Utama', callback_data: '/menu' }],
      ],
    };
  }
  if (cmd === '/kpi') {
    const anggotaList = (db.users || []).filter((u) => u.role === 'anggota');
    const rows = anggotaList
      .map((u) => {
        const hadir = (db.attendance || []).filter((a) => a.userId === u.id).length;
        const kegiatan = (db.activityReports || []).filter((a) => a.userId === u.id).length;
        const patroli = (db.patrolLogs || []).filter((p) => p.userId === u.id).length;
        const skor = hadir * 2 + kegiatan * 3 + patroli * 2;
        return { nama: u.namaLengkap, unit: u.unitTugas || u.kelurahan || 'Kecamatan', hadir, kegiatan, patroli, skor };
      })
      .sort((a, b) => b.skor - a.skor)
      .slice(0, 5);
    if (rows.length === 0) {
      return {
        text: `ℹ️ Belum ada data KPI personel.`,
        buttons: [[{ text: '📋 Menu Utama', callback_data: '/menu' }]],
      };
    }
    const medals = ['🥇', '🥈', '🥉', '4.', '5.'];
    const lines = rows.map(
      (r, i) => `${medals[i]} ${r.nama} (${r.unit})\n   └ Hadir: ${r.hadir} · Giat: ${r.kegiatan} · Patroli: ${r.patroli} · Skor: ${r.skor}`
    );
    return {
      text: [
        `🏆 TOP 5 KPI PERSONEL LINMAS`,
        `━━━━━━━━━━━━━━━━━━━━`,
        ...lines,
      ].join('\n'),
      buttons: [
        [
          { text: '🔄 Refresh', callback_data: '/kpi' },
          { text: '🏃 Kegiatan Hari Ini', callback_data: '/kegiatan' },
        ],
        [{ text: '📋 Menu Utama', callback_data: '/menu' }],
      ],
    };
  }
  if (cmd === '/disposisi') {
    const activeDispReports = db.reports.filter(
      (r) => !r.isSpam && !r.kasusDitutup && r.tahap !== 'Selesai'
    );
    const pendingRejectLines: string[] = [];
    const pendingConfirmLines: string[] = [];
    let acceptedCount = 0;

    for (const r of activeDispReports) {
      const respMap = db.reportDispositionResponses?.[r.id] || {};
      for (const resp of Object.values(respMap)) {
        if (resp.status === 'Diterima') acceptedCount++;
        else if (resp.status === 'Ditolak' && (!resp.approvalStatus || resp.approvalStatus === 'Menunggu')) {
          pendingRejectLines.push(
            `• ${r.ticketNumber} (Kel. ${r.kelurahan}) — ${resp.userName}${resp.reason ? `: ${resp.reason.slice(0, 60)}` : ''}`
          );
        }
      }
      if (Array.isArray(r.assignedUserIds) && r.assignedUserIds.length > 0) {
        const waiting = r.assignedUserIds
          .filter((uid) => !respMap[uid])
          .map((uid) => db.users.find((u) => u.id === uid)?.namaLengkap || uid);
        if (waiting.length > 0) {
          pendingConfirmLines.push(`• ${r.ticketNumber} (Kel. ${r.kelurahan}) — ${waiting.join(', ')}`);
        }
      }
    }

    return {
      text: [
        `📋 STATUS DISPOSISI — LAPOR SiMandja`,
        `✅ Diterima (aktif): ${acceptedCount}`,
        `⏳ Menunggu Konfirmasi Anggota: ${pendingConfirmLines.length}`,
        `⚠️ Menunggu Persetujuan Tolak: ${pendingRejectLines.length}`,
        ``,
        `⚠️ Pengajuan Tolak (Perlu Keputusan):`,
        pendingRejectLines.length > 0 ? pendingRejectLines.slice(0, 6).join('\n') : 'Tidak ada pengajuan tolak.',
        ``,
        `⏳ Belum Konfirmasi:`,
        pendingConfirmLines.length > 0 ? pendingConfirmLines.slice(0, 6).join('\n') : 'Semua disposisi sudah direspons.',
      ].join('\n'),
      buttons: [
        [
          { text: '🔄 Refresh', callback_data: '/disposisi' },
          { text: '📊 Rekap', callback_data: '/rekap' },
        ],
        [{ text: '📋 Menu Utama', callback_data: '/menu' }],
      ],
    };
  }
  if (cmd === '/patroli') {
    const cps = db.patrolCheckpoints || [];
    const activeCps = cps.filter((c) => c.active !== false);
    const logsToday = (db.patrolLogs || []).filter((l) => l.tanggal === today);
    const recentLogs = (db.patrolLogs || []).slice(0, 5);
    const logLines =
      recentLogs.length === 0
        ? ['• Belum ada riwayat check-in patroli.']
        : recentLogs.map((l) => `• ${l.checkpointName} (${l.checkpointCode}) — ${l.namaAnggota}\n  └ ${l.tanggal} · ${l.waktuWib} WIB`);
    return {
      text: [
        `🛰️ PATROLI QR CHECKPOINT`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `• Titik terdaftar: ${cps.length} (Aktif: ${activeCps.length})`,
        `• Check-in hari ini: ${logsToday.length}`,
        ``,
        `🕒 5 Check-In Terakhir:`,
        ...logLines,
      ].join('\n'),
      buttons: [
        [
          { text: '🔄 Refresh', callback_data: '/patroli' },
          { text: '📦 Inventaris', callback_data: '/inventaris' },
        ],
        [{ text: '📋 Menu Utama', callback_data: '/menu' }],
      ],
    };
  }
  if (cmd === '/inventaris') {
    const items = db.inventoryItems || [];
    const totalUnit = items.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
    const baik = items.filter((i) => i.condition === 'Baik').length;
    const servis = items.filter((i) => i.condition === 'Perlu Servis').length;
    const rusak = items.filter((i) => i.condition === 'Rusak').length;
    const attention = items.filter((i) => i.condition !== 'Baik').slice(0, 5);
    const attnLines =
      attention.length === 0
        ? ['✅ Semua sarpras dalam kondisi Baik.']
        : attention.map((i) => `• ${i.name} (${i.unitScope}) — ${i.condition} (${i.quantity} ${i.unit})`);
    return {
      text: [
        `📦 INVENTARIS & SARPRAS LINMAS`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `• Total jenis barang: ${items.length} (${totalUnit} unit)`,
        `• Baik: ${baik} | Perlu Servis: ${servis} | Rusak: ${rusak}`,
        ``,
        `⚠️ Perlu Perhatian:`,
        ...attnLines,
      ].join('\n'),
      buttons: [
        [
          { text: '🔄 Refresh', callback_data: '/inventaris' },
          { text: '🛰️ Patroli QR', callback_data: '/patroli' },
        ],
        [{ text: '📋 Menu Utama', callback_data: '/menu' }],
      ],
    };
  }
  if (cmd === '/panduan') {
    return {
      text: [
        `💡 PANDUAN CEPAT BOT SiMandja`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `Bot ini berfungsi di Grup Posko & Chat Pribadi:`,
        `• /menu — Buka menu tombol lengkap`,
        `• /status SMJ-2026-0001 — Cek progres tiket`,
        `• /cari banjir — Cari tiket berdasarkan kata`,
        `• /kelurahan Jatihandap — Ringkasan wilayah`,
        `• /terbaru 5 — Tampilkan 5 tiket terbaru`,
        `• /mingguan — Rekap 7 hari terakhir`,
        `• /patroli — Info titik & log Patroli QR`,
        `• /inventaris — Rekap sarpras Linmas`,
        `• /kpi — Top 5 kinerja personel`,
        `• /disposisi — Status konfirmasi & pengajuan tolak disposisi`,
        `• /ping — Cek status server bot online`,
      ].join('\n'),
      buttons: [
        [
          { text: '🟢 Cek /ping Server', callback_data: '/ping' },
          { text: '📋 Menu Utama', callback_data: '/menu' },
        ],
      ],
    };
  }
  if (cmd === '/ping') {
    const wib = getServerWibDateParts();
    const jam = `${String(wib.hour).padStart(2, '0')}:${String(wib.minute).padStart(2, '0')}`;
    const totalReports = (db.reports || []).length;
    const totalUsers = (db.users || []).length;
    return {
      text: [
        `🟢 BOT & SERVER ONLINE`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `• Waktu Server: ${today} ${jam} WIB`,
        `• Total Pengguna: ${totalUsers}`,
        `• Total Tiket: ${totalReports}`,
        `• Mode Bot: ${getEffectiveTelegramConfig().webhookEnabled ? 'Webhook' : 'Polling Real-time'}`,
      ].join('\n'),
      buttons: [
        [
          { text: '🔄 Ping Ulang', callback_data: '/ping' },
          { text: '📋 Menu Utama', callback_data: '/menu' },
        ],
      ],
    };
  }
  return null;
}

async function answerTelegramCallbackQuery(
  token: string,
  callbackQueryId: string,
  text?: string
): Promise<void> {
  const clean = token.trim();
  if (!clean || !callbackQueryId) return;
  try {
    await fetch(`https://api.telegram.org/bot${clean}/answerCallbackQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        callback_query_id: callbackQueryId,
        ...(text ? { text: text.slice(0, 120) } : {}),
      }),
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    // Non-fatal
  }
}

async function editTelegramMessage(
  token: string,
  chatId: string,
  messageId: number,
  text: string,
  buttons?: TelegramInlineButton[][]
): Promise<boolean> {
  const clean = token.trim();
  if (!clean || !chatId || !messageId) return false;
  try {
    const resp = await fetch(`https://api.telegram.org/bot${clean}/editMessageText`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
        text: text.slice(0, 4000),
        disable_web_page_preview: true,
        ...(buttons && buttons.length > 0 ? { reply_markup: { inline_keyboard: buttons } } : {}),
      }),
      signal: AbortSignal.timeout(6000),
    });
    if (resp.ok) return true;
    const body = (await resp.json().catch(() => ({}))) as { description?: string };
    if (body?.description && /message is not modified/i.test(body.description)) return true;
    return false;
  } catch {
    return false;
  }
}

const TELEGRAM_BOT_COMMANDS = [
  { command: 'menu', description: 'Menu tombol lengkap SiMandja' },
  { command: 'rekap', description: 'Ringkasan laporan & absensi hari ini' },
  { command: 'darurat', description: 'Daftar tiket Darurat aktif' },
  { command: 'belum', description: 'Tiket aktif belum didisposisikan' },
  { command: 'proses', description: 'Laporan sedang diproses petugas' },
  { command: 'selesai', description: 'Laporan selesai terbaru' },
  { command: 'terbaru', description: 'Daftar laporan terbaru (/terbaru N)' },
  { command: 'status', description: 'Cek status tiket (/status NOMOR-TIKET)' },
  { command: 'cari', description: 'Cari tiket (/cari kata kunci)' },
  { command: 'kelurahan', description: 'Ringkasan per kelurahan/kecamatan' },
  { command: 'statistik', description: 'Statistik total laporan & sebaran' },
  { command: 'mingguan', description: 'Rekap operasional 7 hari terakhir' },
  { command: 'piket', description: 'Anggota yang sedang bertugas aktif' },
  { command: 'absen', description: 'Ringkasan kehadiran hari ini' },
  { command: 'telat', description: 'Anggota terlambat absen hari ini' },
  { command: 'jadwal', description: 'Jadwal piket hari ini' },
  { command: 'kegiatan', description: 'Laporan kegiatan anggota hari ini' },
  { command: 'izin', description: 'Status pengajuan izin & izin aktif' },
  { command: 'acara', description: 'Penugasan acara khusus aktif' },
  { command: 'kpi', description: 'Top 5 kinerja personel Linmas' },
  { command: 'patroli', description: 'Titik & log Patroli QR terbaru' },
  { command: 'inventaris', description: 'Ringkasan inventaris & sarpras' },
  { command: 'kontak', description: 'Kontak darurat & posko resmi' },
  { command: 'panduan', description: 'Panduan lengkap pemakaian bot' },
  { command: 'ping', description: 'Cek status bot & server online' },
];

let lastRegisteredCommandsToken = '';
async function registerTelegramBotCommands(token: string, force = false): Promise<void> {
  const clean = token.trim();
  if (!clean) return;
  if (!force && lastRegisteredCommandsToken === clean) return;
  try {
    const resp = await fetch(`https://api.telegram.org/bot${clean}/setMyCommands`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ commands: TELEGRAM_BOT_COMMANDS }),
      signal: AbortSignal.timeout(5000),
    });
    if (resp.ok) {
      lastRegisteredCommandsToken = clean;
    }
  } catch {
    // Non-fatal; commands can still be typed manually
  }
}

let telegramPollingActive = false;
let telegramPollingOffset = 0;
let telegramPollingAbort: AbortController | null = null;
let telegramPollingTimer: NodeJS.Timeout | null = null;

function stopTelegramPollingLoop() {
  telegramPollingActive = false;
  if (telegramPollingTimer) {
    clearTimeout(telegramPollingTimer);
    telegramPollingTimer = null;
  }
  if (telegramPollingAbort) {
    try {
      telegramPollingAbort.abort();
    } catch {
      // ignore
    }
    telegramPollingAbort = null;
  }
}

function scheduleNextTelegramPoll(delayMs: number) {
  if (!telegramPollingActive) return;
  if (telegramPollingTimer) clearTimeout(telegramPollingTimer);
  telegramPollingTimer = setTimeout(() => {
    void pollTelegramUpdatesOnce();
  }, delayMs);
}

async function pollTelegramUpdatesOnce(): Promise<void> {
  if (!telegramPollingActive) return;
  const cfg = getEffectiveTelegramConfig();
  // When disabled, unconfigured, or HTTPS webhook is explicitly active, stay idle and re-check later
  if (!cfg.enabled || !cfg.token || !cfg.chatId || cfg.webhookEnabled) {
    scheduleNextTelegramPoll(10_000);
    return;
  }

  void registerTelegramBotCommands(cfg.token);

  const ac = new AbortController();
  telegramPollingAbort = ac;
  const timeoutHandle = setTimeout(() => ac.abort(), 30_000);
  try {
    const url =
      `https://api.telegram.org/bot${cfg.token}/getUpdates` +
      `?timeout=20&allowed_updates=${encodeURIComponent(JSON.stringify(['message', 'callback_query']))}` +
      (telegramPollingOffset > 0 ? `&offset=${telegramPollingOffset}` : '');
    const resp = await fetch(url, { signal: ac.signal });
    if (!resp.ok) {
      const errBody = await resp.json().catch(() => ({} as { description?: string }));
      if (resp.status === 409 && !cfg.webhookEnabled) {
        console.warn('[Telegram Bot] Terdeteksi webhook lama (HTTP 409). Menghapus webhook agar polling lokal berjalan...');
        await fetch(`https://api.telegram.org/bot${cfg.token}/deleteWebhook`, {
          method: 'POST',
          signal: AbortSignal.timeout(5000),
        }).catch(() => null);
        scheduleNextTelegramPoll(2_000);
        return;
      }
      console.warn(
        `[Telegram Bot] getUpdates HTTP ${resp.status}: ${errBody.description || 'Gagal terhubung ke Telegram.'}`
      );
      scheduleNextTelegramPoll(resp.status === 401 ? 30_000 : 10_000);
      return;
    }
    const data = (await resp.json()) as {
      ok?: boolean;
      result?: Array<{
        update_id: number;
        message?: { chat?: { id?: string | number; type?: string }; text?: string };
        callback_query?: {
          id?: string;
          data?: string;
          message?: { chat?: { id?: string | number; type?: string }; message_id?: number };
        };
      }>;
    };
    if (data.ok && Array.isArray(data.result)) {
      for (const upd of data.result) {
        if (typeof upd.update_id === 'number' && upd.update_id >= telegramPollingOffset) {
          telegramPollingOffset = upd.update_id + 1;
        }
        if (upd.callback_query?.id && upd.callback_query?.data) {
          const cbChatId =
            upd.callback_query.message?.chat?.id !== undefined
              ? String(upd.callback_query.message.chat.id).trim()
              : '';
          const cbMsgId = upd.callback_query.message?.message_id;
          const allowed = isTelegramChatAllowed(cfg.chatId, cbChatId);
          void answerTelegramCallbackQuery(
            cfg.token,
            upd.callback_query.id,
            allowed ? 'Memuat...' : 'Chat ini belum diizinkan.'
          );
          if (allowed) {
            const reply = buildTelegramResponse(upd.callback_query.data);
            if (reply) {
              const edited =
                typeof cbMsgId === 'number'
                  ? await editTelegramMessage(cfg.token, cbChatId, cbMsgId, reply.text, reply.buttons)
                  : false;
              if (!edited) {
                void sendTelegramAlert(reply.text, {
                  chatId: cbChatId,
                  force: true,
                  buttons: reply.buttons,
                });
              }
            }
          }
          continue;
        }
        const incomingChatId =
          upd.message?.chat?.id !== undefined ? String(upd.message.chat.id).trim() : '';
        const text = typeof upd.message?.text === 'string' ? upd.message.text : '';
        if (!incomingChatId || !text || !isTelegramChatAllowed(cfg.chatId, incomingChatId)) continue;
        const reply = buildTelegramResponse(text);
        if (reply) {
          void sendTelegramAlert(reply.text, {
            chatId: incomingChatId,
            force: true,
            buttons: reply.buttons,
          });
        }
      }
    }
    scheduleNextTelegramPoll(500);
  } catch {
    // Network blip or abort on shutdown -> retry gently if still active
    scheduleNextTelegramPoll(5_000);
  } finally {
    clearTimeout(timeoutHandle);
    if (telegramPollingAbort === ac) telegramPollingAbort = null;
  }
}

function startTelegramPollingLoop() {
  if (telegramPollingActive) return;
  telegramPollingActive = true;
  scheduleNextTelegramPoll(2_000);
}

const sentDailyRecapSlots = new Set<string>();
function runTelegramDailyRecapSweep() {
  try {
    const cfg = getEffectiveTelegramConfig();
    if (!cfg.enabled || !cfg.notifyDailyRecap || !cfg.token || !cfg.chatId) return;
    const nowParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const y = nowParts.find((p) => p.type === 'year')?.value || '2026';
    const m = nowParts.find((p) => p.type === 'month')?.value || '01';
    const d = nowParts.find((p) => p.type === 'day')?.value || '01';
    const hh = Number(nowParts.find((p) => p.type === 'hour')?.value || '0') % 24;
    const mm = Number(nowParts.find((p) => p.type === 'minute')?.value || '0');
    const isMorning = hh === 8 && mm < 10;
    const isEvening = hh === 19 && mm < 10;
    if (!isMorning && !isEvening) return;
    const slotKey = `${y}-${m}-${d}:${isMorning ? '08' : '19'}`;
    if (sentDailyRecapSlots.has(slotKey)) return;
    sentDailyRecapSlots.add(slotKey);
    if (sentDailyRecapSlots.size > 20) {
      const oldest = sentDailyRecapSlots.values().next().value;
      if (oldest) sentDailyRecapSlots.delete(oldest);
    }
    const label = isMorning ? 'REKAP PAGI (08:00 WIB)' : 'REKAP MALAM (19:00 WIB)';
    const baseUrl = getTelegramAppBaseUrl();
    const buttons = baseUrl ? [[{ text: '🛠️ Buka Dashboard Admin', url: `${baseUrl}/admin` }]] : undefined;
    void sendTelegramAlert(buildTelegramDailyRecapText(label), { buttons });
  } catch (err) {
    console.warn('[Telegram Recap] Error:', (err as Error)?.message || err);
  }
}

function runSlaEscalationSweep() {
  try {
    if (!Array.isArray(db.slaAlertedKeys)) db.slaAlertedKeys = [];
    const nowMs = Date.now();
    let changed = false;
    const pushedNotifs: ReportNotification[] = [];
    const tgCfg = getEffectiveTelegramConfig();

    for (const report of db.reports) {
      if (report.isSpam || report.kasusDitutup || report.tahap === 'Selesai') continue;
      const targetMins = SLA_MINUTES_BY_URGENCY[report.urgensi] ?? 720;
      const createdMs = new Date(report.createdAt).getTime();
      if (!Number.isFinite(createdMs)) continue;
      const elapsedMins = Math.floor((nowMs - createdMs) / 60_000);
      if (elapsedMins <= targetMins) continue;

      const dedupKey = `${report.id}:${report.tahap}`;
      if (db.slaAlertedKeys.includes(dedupKey)) continue;

      db.slaAlertedKeys.push(dedupKey);
      if (db.slaAlertedKeys.length > 500) {
        db.slaAlertedKeys = db.slaAlertedKeys.slice(-500);
      }
      changed = true;

      const overdueMins = elapsedMins - targetMins;
      const overdueStr =
        overdueMins >= 60
          ? `${Math.floor(overdueMins / 60)} jam ${overdueMins % 60} mnt`
          : `${overdueMins} menit`;
      const admins = db.users.filter(
        (u) =>
          (u.status || 'Aktif') === 'Aktif' &&
          (u.role === 'super_admin' ||
            (u.role === 'admin_kelurahan' && u.kelurahan === report.kelurahan))
      );

      for (const adm of admins) {
        const notif = createReportNotification({
          report,
          targetUserId: adm.id,
          message: `Peringatan SLA: Tiket ${report.ticketNumber} (${report.urgensi}, Kel. ${report.kelurahan}) melewati target respon +${overdueStr} pada tahap "${report.tahap}".`,
          actorName: 'Pengingat SLA Otomatis',
          type: report.urgensi === 'Darurat' || report.urgensi === 'Tinggi' ? 'emergency' : 'progress',
        });
        pushedNotifs.push(notif);
      }

      if (tgCfg.enabled && tgCfg.notifySlaEscalation) {
        void sendTelegramAlert(
          [
            `⏰ ESKALASI SLA — LAPOR SiMandja`,
            `Tiket: ${report.ticketNumber}`,
            `Urgensi: ${report.urgensi}`,
            `Wilayah: Kel. ${report.kelurahan}`,
            `Tahap: ${report.tahap}`,
            `Melewati target: +${overdueStr}`,
            `Jenis: ${report.jenisLaporan}`,
          ].join('\n'),
          { buttons: buildTelegramReportButtons(report) }
        );
      }

      recordAuditLog(null, {
        action: 'Eskalasi SLA Otomatis',
        category: 'laporan',
        targetId: report.id,
        targetLabel: report.ticketNumber,
        details: `Tiket ${report.ticketNumber} (${report.urgensi}, ${report.kelurahan}) melewati target SLA +${overdueStr} di tahap ${report.tahap}.`,
      });
    }

    // Disposition confirmation SLA reminder (30 minutes without Terima / Ajukan Tolak)
    const DISPOSITION_CONFIRM_SLA_MINS = 30;
    for (const report of db.reports) {
      if (report.isSpam || report.kasusDitutup || report.tahap === 'Selesai') continue;
      if (!Array.isArray(report.assignedUserIds) || report.assignedUserIds.length === 0 || !report.assignedAt) continue;
      const assignedMs = new Date(report.assignedAt).getTime();
      if (!Number.isFinite(assignedMs)) continue;
      const elapsedAssignMins = Math.floor((nowMs - assignedMs) / 60_000);
      if (elapsedAssignMins < DISPOSITION_CONFIRM_SLA_MINS) continue;
      const respMap = db.reportDispositionResponses?.[report.id] || {};
      const unrespondedIds = report.assignedUserIds.filter((uid) => !respMap[uid]);
      if (unrespondedIds.length === 0) continue;

      const dedupKey = `disp-sla:${report.id}:${report.assignedAt}`;
      if (db.slaAlertedKeys.includes(dedupKey)) continue;
      db.slaAlertedKeys.push(dedupKey);
      if (db.slaAlertedKeys.length > 500) db.slaAlertedKeys = db.slaAlertedKeys.slice(-500);
      changed = true;

      const pendingNames = unrespondedIds.map((uid) => {
        const u = db.users.find((x) => x.id === uid);
        return u?.namaLengkap || uid;
      });
      const admins = db.users.filter(
        (u) =>
          (u.status || 'Aktif') === 'Aktif' &&
          (u.role === 'super_admin' || (u.role === 'admin_kelurahan' && u.kelurahan === report.kelurahan))
      );
      for (const adm of admins) {
        pushedNotifs.push(
          createReportNotification({
            report,
            targetUserId: adm.id,
            message: `Pengingat Disposisi: ${pendingNames.join(', ')} belum mengonfirmasi (Terima/Tolak) tiket ${report.ticketNumber} (${report.kelurahan}) setelah ${elapsedAssignMins} menit.`,
            actorName: 'Pengingat Disposisi Otomatis',
            type: 'assign',
          })
        );
      }
      for (const uid of unrespondedIds) {
        pushedNotifs.push(
          createReportNotification({
            report,
            targetUserId: uid,
            message: `Pengingat: Tiket ${report.ticketNumber} (${report.kelurahan}) menunggu konfirmasi Terima / Ajukan Tolak Anda (sudah ${elapsedAssignMins} menit).`,
            actorName: 'Pengingat Disposisi Otomatis',
            type: 'assign',
          })
        );
      }
      if (tgCfg.enabled && tgCfg.notifyDisposisi) {
        void sendTelegramAlert(
          [
            `⏳ PENGINGAT KONFIRMASI DISPOSISI — LAPOR SiMandja`,
            `Tiket: ${report.ticketNumber}`,
            `Wilayah: Kel. ${report.kelurahan}`,
            `Belum Konfirmasi: ${pendingNames.join(', ')}`,
            `Waktu Tunggu: ${elapsedAssignMins} menit`,
          ].join('\n'),
          { buttons: buildTelegramReportButtons(report) }
        );
      }
    }

    if (changed) {
      saveDatabase();
      for (const nf of pushedNotifs) {
        broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
      }
    }
  } catch (err) {
    console.warn('[SLA Sweep] Error:', (err as Error)?.message || err);
  }
}

const shiftReminderSentKeys = new Set<string>();

function parseServerHmToMins(raw: string | undefined, fallback: string): number {
  const clean = /^([01]\d|2[0-3]):([0-5]\d)$/.test(String(raw || '').trim())
    ? String(raw).trim()
    : fallback;
  const [h, m] = clean.split(':').map(Number);
  return h * 60 + m;
}

function runShiftReminderSweep() {
  try {
    const wib = getServerWibDateParts();
    const totalMinutes = wib.hour * 60 + wib.minute;
    const cfg: ShiftHoursConfig = {
      ...DEFAULT_SHIFT_HOURS,
      ...(db.siteConfig?.shiftHours || {}),
    };
    const remindMins = Math.min(180, Math.max(15, Number(cfg.reminderBeforeMinutes) || 60));

    const pagiStartMins = parseServerHmToMins(cfg.pagiStart, '07:00');
    const malamStartMins = parseServerHmToMins(cfg.malamStart, '19:00');
    const pagiRemindAt = ((pagiStartMins - remindMins) % 1440 + 1440) % 1440;
    const malamRemindAt = ((malamStartMins - remindMins) % 1440 + 1440) % 1440;

    const isInReminderWindow = (current: number, target: number): boolean => {
      const diff = ((current - target) % 1440 + 1440) % 1440;
      return diff >= 0 && diff <= 20;
    };

    let targetShift: 'P' | 'M' | null = null;
    let shiftLabel = '';
    let shiftRange = '';

    // Jendela 20 menit mulai dari (jam mulai - remindMins - 5 menit)
    if (isInReminderWindow(totalMinutes, (pagiRemindAt - 5 + 1440) % 1440)) {
      targetShift = 'P';
      shiftLabel = 'Piket Pagi';
      shiftRange = `${cfg.pagiStart}–${cfg.pagiEnd} WIB`;
    } else if (isInReminderWindow(totalMinutes, (malamRemindAt - 5 + 1440) % 1440)) {
      targetShift = 'M';
      shiftLabel = 'Piket Malam';
      shiftRange = `${cfg.malamStart}–${cfg.malamEnd} WIB`;
    }

    if (!targetShift) return;

    const todayIso = `${String(wib.year).padStart(4, '0')}-${String(wib.month).padStart(2, '0')}-${String(wib.day).padStart(2, '0')}`;
    const pushedNotifs: ReportNotification[] = [];
    let changed = false;

    for (const user of db.users) {
      if (user.role !== 'anggota' || (user.status || 'Aktif') !== 'Aktif') continue;
      const dedupKey = `${todayIso}:${targetShift}:${user.id}`;
      const notifId = `notif-shift-${todayIso}-${targetShift}-${user.id}`;
      if (shiftReminderSentKeys.has(dedupKey)) continue;
      if (db.notifications.some((n) => n.id === notifId)) {
        shiftReminderSentKeys.add(dedupKey);
        continue;
      }

      if (getApprovedLeaveForUserToday(user.id)) continue;
      const schedInfo = getScheduledShiftForUserToday(user);
      if (schedInfo.todayCode !== targetShift) continue;

      const notif: ReportNotification = {
        id: notifId,
        reportId: '',
        ticketNumber: 'PIKET',
        userId: user.id,
        type: 'event',
        tahap: 'Tindak Lanjut',
        judul: `Pengingat ${shiftLabel} · ${remindMins} Menit Lagi`,
        message: `Halo ${user.namaLengkap}, jadwal ${shiftLabel} Anda (${shiftRange}) dimulai sekitar ${remindMins} menit lagi. Mohon bersiap dan lakukan absensi tepat waktu.`,
        actorName: 'Pengingat Jadwal Otomatis',
        createdAt: new Date().toISOString(),
        read: false,
      };

      db.notifications.unshift(notif);
      shiftReminderSentKeys.add(dedupKey);
      pushedNotifs.push(notif);
      changed = true;
    }

    // Batasi ukuran cache in-memory agar tetap ringan
    if (shiftReminderSentKeys.size > 1000) {
      const keepPrefix = `${todayIso}:`;
      for (const k of Array.from(shiftReminderSentKeys)) {
        if (!k.startsWith(keepPrefix)) shiftReminderSentKeys.delete(k);
      }
    }

    if (changed) {
      saveDatabase();
      for (const nf of pushedNotifs) {
        broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
      }
    }
  } catch (err) {
    console.warn('[Shift Reminder Sweep] Error:', (err as Error)?.message || err);
  }
}

let notifyEventChangedHook: ((ev: SpecialEventAssignment) => void) | null = null;
const AUTO_CLOCK_OUT_SHIFT_GRACE_MS = 60 * 60 * 1000; // 1 jam setelah jam pulang
const AUTO_CLOCK_OUT_KEGIATAN_MAX_MS = 2 * 60 * 60 * 1000; // 2 jam sejak absen masuk kegiatan/acara
let lastAutoClockOutSweepMs = 0;

function runAutoClockOutSweep(options?: { force?: boolean }): number {
  const nowMs = Date.now();
  if (!options?.force && nowMs - lastAutoClockOutSweepMs < 30_000) {
    return 0;
  }
  lastAutoClockOutSweepMs = nowMs;

  try {
    const WIB_OFFSET_MS = 7 * 3600 * 1000;
    const cfg: ShiftHoursConfig = {
      ...DEFAULT_SHIFT_HOURS,
      ...(db.siteConfig?.shiftHours || {}),
    };

    const pagiEndMins = parseServerHmToMins(cfg.pagiEnd, '19:00');
    const malamEndMins = parseServerHmToMins(cfg.malamEnd, '07:00');
    const nonShiftEndMins = parseServerHmToMins(cfg.nonShiftEnd, '16:00');

    const updatedAttendance: Array<{ userId: string; unitScope?: UnitAbsensi }> = [];
    const updatedEvents = new Map<string, SpecialEventAssignment>();
    const pushedNotifs: ReportNotification[] = [];
    const recentTelegramAlerts: string[] = [];
    const autoDisabledSet = new Set(db.autoClockOutDisabledIds || []);

    // 1. Absensi Reguler & Kegiatan Fleksibel (db.attendance)
    for (const record of db.attendance || []) {
      if (record.status !== 'Bertugas' || record.waktuKeluar) continue;
      if (autoDisabledSet.has(record.id)) continue;
      const inMs = new Date(record.waktuMasuk).getTime();
      if (Number.isNaN(inMs)) continue;

      const isKegiatan = Boolean(record.kegiatanFleksibel) && !record.isWfh;
      let autoOutMs = 0;
      let noteTag = '';
      let notifMessage = '';
      let notifTitle = '';

      if (isKegiatan) {
        autoOutMs = inMs + AUTO_CLOCK_OUT_KEGIATAN_MAX_MS;
        const autoWib = new Date(autoOutMs + WIB_OFFSET_MS);
        const hm = `${String(autoWib.getUTCHours()).padStart(2, '0')}:${String(autoWib.getUTCMinutes()).padStart(2, '0')}`;
        noteTag = `[Absen Pulang Otomatis: Melewati batas 2 jam sejak absen masuk (${hm} WIB)]`;
        notifTitle = 'Absen Pulang Otomatis (Kegiatan)';
        notifMessage = `Absensi kegiatan Anda (${record.jamShift}) otomatis ditutup pada pukul ${hm} WIB karena belum absen pulang dalam 2 jam sejak absen masuk.`;
      } else {
        const inWib = new Date(inMs + WIB_OFFSET_MS);
        const y = inWib.getUTCFullYear();
        const m = inWib.getUTCMonth();
        const d = inWib.getUTCDate();
        const h = inWib.getUTCHours();

        let endMins = nonShiftEndMins;
        let endHm = cfg.nonShiftEnd || '16:00';
        let shiftEndWibMs = Date.UTC(y, m, d, Math.floor(endMins / 60), endMins % 60, 0);

        if (record.shift === 'Pagi') {
          endMins = pagiEndMins;
          endHm = cfg.pagiEnd || '19:00';
          shiftEndWibMs = Date.UTC(y, m, d, Math.floor(endMins / 60), endMins % 60, 0);
        } else if (record.shift === 'Malam') {
          endMins = malamEndMins;
          endHm = cfg.malamEnd || '07:00';
          shiftEndWibMs =
            h >= 12
              ? Date.UTC(y, m, d + 1, Math.floor(endMins / 60), endMins % 60, 0)
              : Date.UTC(y, m, d, Math.floor(endMins / 60), endMins % 60, 0);
        }

        autoOutMs = shiftEndWibMs + AUTO_CLOCK_OUT_SHIFT_GRACE_MS - WIB_OFFSET_MS;
        if (autoOutMs <= inMs) {
          autoOutMs = inMs + AUTO_CLOCK_OUT_SHIFT_GRACE_MS;
        }
        const autoWib = new Date(autoOutMs + WIB_OFFSET_MS);
        const hm = `${String(autoWib.getUTCHours()).padStart(2, '0')}:${String(autoWib.getUTCMinutes()).padStart(2, '0')}`;
        noteTag = `[Absen Pulang Otomatis: 1 jam setelah jam pulang ${endHm} WIB (${hm} WIB)]`;
        notifTitle = `Absen Pulang Otomatis (Shift ${record.shift})`;
        notifMessage = `Absensi Shift ${record.shift} Anda otomatis ditutup pada pukul ${hm} WIB karena belum absen pulang hingga 1 jam setelah jam pulang (${endHm} WIB).`;
      }

      if (nowMs < autoOutMs) continue;

      record.waktuKeluar = new Date(autoOutMs).toISOString();
      record.status = 'Selesai';
      record.metode_absen_pulang = 'manual';
      record.catatan = record.catatan ? `${record.catatan} · ${noteTag}` : noteTag;

      updatedAttendance.push({
        userId: record.userId,
        unitScope: record.unitTugas || record.kelurahan,
      });

      const notifId = `notif-auto-out-${record.id}`;
      if (!db.notifications.some((n) => n.id === notifId)) {
        const notif: ReportNotification = {
          id: notifId,
          reportId: '',
          ticketNumber: 'ABSENSI',
          userId: record.userId,
          type: 'event',
          tahap: 'Selesai',
          judul: notifTitle,
          message: notifMessage,
          actorName: 'Sistem Absensi Otomatis',
          createdAt: new Date().toISOString(),
          read: false,
        };
        db.notifications.unshift(notif);
        pushedNotifs.push(notif);
      }

      if (nowMs - autoOutMs < 15 * 60 * 1000) {
        const autoWib = new Date(autoOutMs + WIB_OFFSET_MS);
        const hm = `${String(autoWib.getUTCHours()).padStart(2, '0')}:${String(autoWib.getUTCMinutes()).padStart(2, '0')}`;
        recentTelegramAlerts.push(
          [
            `⚪ ABSEN PULANG OTOMATIS — LAPOR SiMandja`,
            `Nama: ${record.namaAnggota}`,
            `Unit: ${record.unitTugas}`,
            `Jenis: ${isKegiatan ? 'Kegiatan (batas 2 jam)' : `Shift ${record.shift} (+1 jam setelah pulang)`}`,
            `Waktu Pulang: ${hm} WIB`,
          ].join('\n')
        );
      }
    }

    // 2. Absensi Acara / Kegiatan Khusus (db.eventAttendances)
    for (const rec of db.eventAttendances || []) {
      if (rec.status !== 'Hadir' || rec.waktuKeluar) continue;
      if (autoDisabledSet.has(rec.id)) continue;
      const inMs = new Date(rec.waktuMasuk).getTime();
      if (Number.isNaN(inMs)) continue;

      const autoOutMs = inMs + AUTO_CLOCK_OUT_KEGIATAN_MAX_MS;
      if (nowMs < autoOutMs) continue;

      const autoWib = new Date(autoOutMs + WIB_OFFSET_MS);
      const hm = `${String(autoWib.getUTCHours()).padStart(2, '0')}:${String(autoWib.getUTCMinutes()).padStart(2, '0')}`;
      const noteTag = `[Absen Pulang Otomatis: Melewati batas 2 jam sejak absen hadir (${hm} WIB)]`;

      rec.waktuKeluar = new Date(autoOutMs).toISOString();
      rec.jamKeluarWib = hm;
      rec.status = 'Selesai';
      rec.catatan = rec.catatan ? `${rec.catatan} · ${noteTag}` : noteTag;

      const ev = (db.specialEvents || []).find((e) => e.id === rec.eventId);
      if (ev) updatedEvents.set(ev.id, ev);

      const notifId = `notif-auto-out-ev-${rec.id}`;
      if (!db.notifications.some((n) => n.id === notifId)) {
        const notif: ReportNotification = {
          id: notifId,
          reportId: '',
          ticketNumber: 'ACARA',
          userId: rec.userId,
          type: 'event',
          tahap: 'Selesai',
          judul: 'Absen Pulang Otomatis (Kegiatan)',
          message: `Absensi kegiatan${ev ? ` "${ev.title}"` : ''} Anda otomatis ditutup pada pukul ${hm} WIB karena belum absen pulang dalam 2 jam sejak absen hadir.`,
          actorName: 'Sistem Absensi Otomatis',
          createdAt: new Date().toISOString(),
          read: false,
        };
        db.notifications.unshift(notif);
        pushedNotifs.push(notif);
      }
    }

    const totalUpdated = updatedAttendance.length + updatedEvents.size;
    if (updatedAttendance.length > 0 || pushedNotifs.length > 0 || updatedEvents.size > 0) {
      saveDatabase();
      for (const item of updatedAttendance) {
        broadcastAttendanceScoped(item.unitScope, item.userId);
      }
      for (const ev of updatedEvents.values()) {
        notifyEventChangedHook?.(ev);
      }
      for (const nf of pushedNotifs) {
        broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
      }
      if (recentTelegramAlerts.length > 0) {
        const tgOutCfg = getEffectiveTelegramConfig();
        if (tgOutCfg.enabled && tgOutCfg.notifyAttendance) {
          for (const msg of recentTelegramAlerts.slice(0, 10)) {
            void sendTelegramAlert(msg);
          }
        }
      }
    }
    return totalUpdated;
  } catch (err) {
    console.warn('[Auto Clock-Out Sweep] Error:', (err as Error)?.message || err);
    return 0;
  }
}

function broadcastToUser(userId: string, event: Record<string, unknown>) {
  const data = JSON.stringify(event);
  for (const client of wsClients) {
    if (client.ws.readyState === WebSocket.OPEN && client.userId === userId) {
      client.ws.send(data);
    }
  }
  if (event.type === 'notification:created' && event.payload && typeof event.payload === 'object') {
    const nf = event.payload as Partial<ReportNotification>;
    const usr = db.users.find((u) => u.id === userId);
    const isUrgent = nf.type === 'emergency';
    void sendWebPushToUser(userId, {
      title: nf.judul || 'LAPOR SiMandja',
      body: nf.message || 'Ada pemberitahuan baru.',
      url: resolvePushTargetUrl(nf, usr?.role),
      tag: nf.id || `simandja-notif-${Date.now()}`,
      urgent: isUrgent,
      sound: isUrgent ? 'emergency' : 'default',
    });
  }
}

function sanitizeChatImageUrl(raw: unknown): { value?: string; error?: string } {
  if (raw === undefined || raw === null || raw === '') return {};
  if (typeof raw !== 'string') {
    return { error: 'Format lampiran foto tidak valid.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) return {};
  if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    return { error: 'Lampiran foto harus berformat JPG, PNG, atau WebP.' };
  }
  if (trimmed.length > 1_800_000) {
    return { error: 'Ukuran foto terlalu besar. Silakan pilih foto yang lebih kecil.' };
  }
  return { value: trimmed };
}

function broadcastReportCreatedScoped(report: Report) {
  const adminData = JSON.stringify({
    type: 'report:created',
    payload: sanitizeReportForPublic(report),
  });
  const officerData = JSON.stringify({
    type: 'report:created',
    payload: sanitizeReportForTracking(report),
  });
  for (const client of wsClients) {
    if (client.ws.readyState !== WebSocket.OPEN || !client.userId) continue;
    const usr = db.users.find((u) => u.id === client.userId);
    if (!usr) continue;
    if (!canUserViewReport(usr, report)) continue;
    if (usr.role === 'super_admin' || usr.role === 'admin_kelurahan' || usr.role === 'pelapor') {
      client.ws.send(adminData);
    } else if (usr.role === 'anggota') {
      client.ws.send(officerData);
    }
  }
}

function broadcastReportScoped(report: Report) {
  const fullData = JSON.stringify({
    type: 'report:updated',
    payload: sanitizeReportForPublic(report),
  });
  const adminData = JSON.stringify({
    type: 'report:updated',
    payload: attachDispositionResponses(sanitizeReportForPublic(report)),
  });
  const officerData = JSON.stringify({
    type: 'report:updated',
    payload: attachDispositionResponses(sanitizeReportForTracking(report)),
  });
  const trackedTicketPing = JSON.stringify({
    type: 'report:updated',
    payload: {
      ticketNumber: report.ticketNumber,
      tahap: report.tahap,
      kelurahan: report.kelurahan,
      urgensi: report.urgensi,
      kasusDitutup: Boolean(report.kasusDitutup),
      updatedAt: report.updatedAt,
      publicSummaryOnly: true,
    },
  });
  const statsChangedPing = JSON.stringify({
    type: 'stats:changed',
    payload: {
      kelurahan: report.kelurahan,
      updatedAt: report.updatedAt,
    },
  });
  const normalizedTicket = report.ticketNumber.toUpperCase();
  for (const client of wsClients) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    const usr = client.userId ? db.users.find((u) => u.id === client.userId) : undefined;
    if (usr && canUserViewReport(usr, report)) {
      if (usr.role === 'anggota') {
        client.ws.send(officerData);
      } else if (usr.role === 'super_admin' || usr.role === 'cs' || usr.role === 'admin_kelurahan') {
        client.ws.send(adminData);
      } else {
        client.ws.send(fullData);
      }
    } else if (client.trackedTicket && client.trackedTicket === normalizedTicket) {
      client.ws.send(trackedTicketPing);
    } else {
      client.ws.send(statsChangedPing);
    }
  }
}

function broadcastReportDeletedScoped(report: Report) {
  const authorizedData = JSON.stringify({
    type: 'report:deleted',
    payload: { id: report.id, ticketNumber: report.ticketNumber },
  });
  const statsChangedPing = JSON.stringify({
    type: 'stats:changed',
    payload: {
      kelurahan: report.kelurahan,
      updatedAt: new Date().toISOString(),
    },
  });
  for (const client of wsClients) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    const usr = client.userId ? db.users.find((u) => u.id === client.userId) : undefined;
    if (usr && canUserViewReport(usr, report)) {
      client.ws.send(authorizedData);
    } else {
      client.ws.send(statsChangedPing);
    }
  }
}

function broadcastActivityScoped(
  type: 'activity:created' | 'activity:updated' | 'activity:deleted',
  activity: ActivityReport,
  payloadOverride?: Record<string, unknown>
) {
  const data = JSON.stringify({
    type,
    payload: payloadOverride ?? activity,
  });
  for (const client of wsClients) {
    if (client.ws.readyState !== WebSocket.OPEN || !client.userId) continue;
    const usr = db.users.find((u) => u.id === client.userId);
    if (!usr) continue;
    const allowed =
      usr.role === 'super_admin' ||
      (usr.role === 'admin_kelurahan' && Boolean(usr.kelurahan) && usr.kelurahan === activity.unitTugas) ||
      usr.id === activity.userId;
    if (allowed) {
      client.ws.send(data);
    }
  }
}

function broadcastLeaveScoped(
  type: 'leave:created' | 'leave:updated',
  leave: LeaveRequest
) {
  const data = JSON.stringify({ type, payload: leave });
  for (const client of wsClients) {
    if (client.ws.readyState !== WebSocket.OPEN || !client.userId) continue;
    const usr = db.users.find((u) => u.id === client.userId);
    if (!usr) continue;
    const allowed =
      usr.role === 'super_admin' ||
      (usr.role === 'admin_kelurahan' && Boolean(usr.kelurahan) && usr.kelurahan === leave.unitTugas) ||
      usr.id === leave.userId;
    if (allowed) {
      client.ws.send(data);
    }
  }
}

function broadcastPatrolScoped(
  type: 'patrol:created' | 'patrol:updated',
  finding: PatrolReport
) {
  const data = JSON.stringify({ type, payload: finding });
  for (const client of wsClients) {
    if (client.ws.readyState !== WebSocket.OPEN || !client.userId) continue;
    const usr = db.users.find((u) => u.id === client.userId);
    if (!usr) continue;
    const allowed =
      usr.role === 'super_admin' ||
      (usr.role === 'admin_kelurahan' &&
        Boolean(usr.kelurahan) &&
        (usr.kelurahan === finding.kelurahan || usr.kelurahan === finding.unitTugas)) ||
      usr.id === finding.userId;
    if (allowed) {
      client.ws.send(data);
    }
  }
}

function broadcastScheduleScoped(
  unitTugas: UnitAbsensi,
  payload: unknown
) {
  const data = JSON.stringify({ type: 'schedule:updated', payload });
  for (const client of wsClients) {
    if (client.ws.readyState !== WebSocket.OPEN || !client.userId) continue;
    const usr = db.users.find((u) => u.id === client.userId);
    if (!usr) continue;
    const allowed =
      usr.role === 'super_admin' ||
      (usr.role === 'admin_kelurahan' && Boolean(usr.kelurahan) && usr.kelurahan === unitTugas) ||
      (usr.role === 'anggota' && (usr.unitTugas || usr.kelurahan) === unitTugas);
    if (allowed) {
      client.ws.send(data);
    }
  }
}

function broadcastAttendanceScoped(
  unitTugas: UnitAbsensi | undefined,
  memberUserId: string
) {
  const data = JSON.stringify({ type: 'attendance:updated', payload: { userId: memberUserId } });
  for (const client of wsClients) {
    if (client.ws.readyState !== WebSocket.OPEN || !client.userId) continue;
    const usr = db.users.find((u) => u.id === client.userId);
    if (!usr) continue;
    const allowed =
      usr.role === 'super_admin' ||
      (usr.role === 'admin_kelurahan' && Boolean(usr.kelurahan) && usr.kelurahan === unitTugas) ||
      usr.id === memberUserId;
    if (allowed) {
      client.ws.send(data);
    }
  }
}

function createReportNotification(params: {
  report: Report;
  message: string;
  actorName: string;
  type: ReportNotification['type'];
  targetUserId?: string;
}): ReportNotification {
  const notif: ReportNotification = {
    id: `notif-${crypto.randomUUID().slice(0, 8)}`,
    userId: params.targetUserId || params.report.userId,
    reportId: params.report.id,
    ticketNumber: params.report.ticketNumber,
    judul: params.report.judul,
    tahap: params.report.tahap,
    message: params.message,
    actorName: params.actorName,
    type: params.type,
    read: false,
    createdAt: new Date().toISOString(),
  };
  db.notifications.unshift(notif);
  return notif;
}

const VALID_KELURAHAN_CHAT: Set<string> = new Set([
  'Jatihandap',
  'Pasir Impun',
  'Sindangjaya',
  'Karangpamulang',
]);

type ChatHandlerRole = 'cs' | 'super_admin' | 'admin_kelurahan';

function getChatHandlerLabel(role: ChatHandlerRole, kelurahan?: string): string {
  if (role === 'cs') return 'Customer Service Lapor Simandja';
  if (role === 'super_admin') return 'Admin Kecamatan';
  return kelurahan ? `Admin Kelurahan ${kelurahan}` : 'Admin Kelurahan';
}

function getChatUnitKeyForUser(user: StoredUser | undefined): string {
  if (!user) return '';
  if (user.role === 'cs') return 'cs';
  if (user.role === 'super_admin') return 'super_admin';
  if (user.role === 'admin_kelurahan' && user.kelurahan) {
    return `admin_kelurahan:${user.kelurahan}`;
  }
  return '';
}

function getChatUnitKey(role: ChatHandlerRole, kelurahan?: string): string {
  if (role === 'cs') return 'cs';
  if (role === 'super_admin') return 'super_admin';
  if (role === 'admin_kelurahan' && kelurahan) {
    return `admin_kelurahan:${kelurahan}`;
  }
  return '';
}

function isChatHiddenForUser(user: StoredUser | undefined, sessionId: string): boolean {
  const key = getChatUnitKeyForUser(user);
  if (!key) return false;
  const hidden = db.chatSessionTargets?.[sessionId]?.hiddenForKeys;
  return Array.isArray(hidden) && hidden.includes(key);
}

function wasChatTransferredFromUser(user: StoredUser | undefined, sessionId: string): boolean {
  if (!user) return false;
  const saved = db.chatSessionTargets?.[sessionId];
  if (!saved?.transferredFromRole) return false;
  if (user.role !== saved.transferredFromRole) return false;
  if (user.role === 'admin_kelurahan') {
    return Boolean(user.kelurahan) && saved.transferredFromKelurahan === user.kelurahan;
  }
  return true;
}

function getChatOwnership(sessionId: string): {
  handlerRole?: ChatHandlerRole;
  handlerUserId?: string;
  handlerName?: string;
  handlerKelurahan?: Kelurahan;
  handledAt?: string;
  transferredFromRole?: ChatHandlerRole;
  transferredFromName?: string;
  transferredFromKelurahan?: Kelurahan;
  transferredAt?: string;
} {
  const saved = db.chatSessionTargets?.[sessionId];
  if (!saved) return {};
  return {
    ...(saved.handlerRole ? { handlerRole: saved.handlerRole } : {}),
    ...(saved.handlerUserId ? { handlerUserId: saved.handlerUserId } : {}),
    ...(saved.handlerName ? { handlerName: saved.handlerName } : {}),
    ...(saved.handlerKelurahan ? { handlerKelurahan: saved.handlerKelurahan } : {}),
    ...(saved.handledAt ? { handledAt: saved.handledAt } : {}),
    ...(saved.transferredFromRole ? { transferredFromRole: saved.transferredFromRole } : {}),
    ...(saved.transferredFromName ? { transferredFromName: saved.transferredFromName } : {}),
    ...(saved.transferredFromKelurahan
      ? { transferredFromKelurahan: saved.transferredFromKelurahan }
      : {}),
    ...(saved.transferredAt ? { transferredAt: saved.transferredAt } : {}),
  };
}

function isUserChatHandlerOwner(user: StoredUser | undefined, sessionId: string): boolean {
  if (!user) return false;
  if (user.role !== 'cs' && user.role !== 'super_admin' && user.role !== 'admin_kelurahan') {
    return false;
  }
  const own = getChatOwnership(sessionId);
  if (!own.handlerRole) return true;
  if (user.role !== own.handlerRole) return false;
  if (user.role === 'admin_kelurahan') {
    return Boolean(user.kelurahan) && (!own.handlerKelurahan || own.handlerKelurahan === user.kelurahan);
  }
  return true;
}

function claimChatOwnership(sessionId: string, user: StoredUser, nowIso: string) {
  if (user.role !== 'cs' && user.role !== 'super_admin' && user.role !== 'admin_kelurahan') return;
  if (!db.chatSessionTargets) db.chatSessionTargets = {};
  const existing = db.chatSessionTargets[sessionId] || getChatTarget(sessionId);
  db.chatSessionTargets[sessionId] = {
    ...existing,
    handlerRole: user.role,
    handlerUserId: user.id,
    handlerName: user.namaLengkap || getChatHandlerLabel(user.role, user.kelurahan),
    ...(user.role === 'admin_kelurahan' && user.kelurahan
      ? { handlerKelurahan: user.kelurahan }
      : { handlerKelurahan: undefined }),
    handledAt: nowIso,
  };
}

function getChatTarget(sessionId: string): { targetType: 'kecamatan' | 'kelurahan'; targetKelurahan?: Kelurahan } {
  const saved = db.chatSessionTargets?.[sessionId];
  if (saved && saved.targetType === 'kelurahan' && saved.targetKelurahan && VALID_KELURAHAN_CHAT.has(saved.targetKelurahan)) {
    return { targetType: 'kelurahan', targetKelurahan: saved.targetKelurahan };
  }
  return { targetType: 'kecamatan' };
}

function attachChatTarget<T extends { sessionId: string }>(
  sess: T
): T & {
  targetType: 'kecamatan' | 'kelurahan';
  targetKelurahan?: Kelurahan;
  handlerRole?: ChatHandlerRole;
  handlerUserId?: string;
  handlerName?: string;
  handlerKelurahan?: Kelurahan;
  handledAt?: string;
  transferredFromRole?: ChatHandlerRole;
  transferredFromName?: string;
  transferredFromKelurahan?: Kelurahan;
  transferredAt?: string;
} {
  const target = getChatTarget(sess.sessionId);
  const own = getChatOwnership(sess.sessionId);
  return {
    ...sess,
    targetType: target.targetType,
    ...(target.targetKelurahan ? { targetKelurahan: target.targetKelurahan } : {}),
    ...own,
  };
}

function canAdminAccessChatSession(user: StoredUser | undefined, sessionId: string): boolean {
  if (!user) return false;
  if (user.role === 'super_admin' || user.role === 'cs') return true;
  if (user.role === 'admin_kelurahan') {
    const target = getChatTarget(sessionId);
    const own = getChatOwnership(sessionId);
    const ownsSession =
      own.handlerRole === 'admin_kelurahan' &&
      Boolean(user.kelurahan) &&
      own.handlerKelurahan === user.kelurahan;
    return (
      ownsSession ||
      (target.targetType === 'kelurahan' && Boolean(user.kelurahan) && target.targetKelurahan === user.kelurahan)
    );
  }
  return false;
}

function broadcastToSessionAndAdmins(
  sessionId: string,
  event: Record<string, unknown>,
  extraKelurahan?: Kelurahan
) {
  const target = getChatTarget(sessionId);
  const own = getChatOwnership(sessionId);
  const enrichedEvent =
    event.type === 'chat:session_updated' && event.payload && typeof event.payload === 'object'
      ? {
          ...event,
          payload: {
            ...(event.payload as Record<string, unknown>),
            targetType: target.targetType,
            ...(target.targetKelurahan ? { targetKelurahan: target.targetKelurahan } : {}),
            ...own,
          },
        }
      : event;
  const adminData = JSON.stringify(enrichedEvent);
  let nonAdminData = adminData;
  if (enrichedEvent.type === 'chat:message' && enrichedEvent.payload && typeof enrichedEvent.payload === 'object') {
    const { senderEmail: _email, ...publicMsg } = enrichedEvent.payload as Record<string, unknown>;
    nonAdminData = JSON.stringify({ ...enrichedEvent, payload: publicMsg });
  } else if (enrichedEvent.type === 'chat:session_updated' && enrichedEvent.payload && typeof enrichedEvent.payload === 'object') {
    const { wargaEmail: _email, ...publicSess } = enrichedEvent.payload as Record<string, unknown>;
    nonAdminData = JSON.stringify({ ...enrichedEvent, payload: publicSess });
  }
  for (const client of wsClients) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    if (client.role === 'super_admin' || client.role === 'cs') {
      client.ws.send(adminData);
    } else if (client.role === 'admin_kelurahan' && client.userId) {
      const usr = db.users.find((u) => u.id === client.userId);
      if (
        usr &&
        (canAdminAccessChatSession(usr, sessionId) ||
          (extraKelurahan && usr.kelurahan === extraKelurahan))
      ) {
        client.ws.send(adminData);
      }
    } else if (client.sessionId === sessionId) {
      client.ws.send(nonAdminData);
    }
  }
  if (
    enrichedEvent.type === 'chat:message' &&
    enrichedEvent.payload &&
    typeof enrichedEvent.payload === 'object' &&
    (enrichedEvent.payload as { senderRole?: string }).senderRole === 'warga'
  ) {
    const p = enrichedEvent.payload as { senderName?: string; text?: string; id?: string };
    const pushTargets = db.users.filter((u) => {
      if ((u.status || 'Aktif') !== 'Aktif') return false;
      if (u.role === 'super_admin' || u.role === 'cs') return true;
      return target.targetType === 'kelurahan' && Boolean(target.targetKelurahan) && u.role === 'admin_kelurahan' && u.kelurahan === target.targetKelurahan;
    });
    const targetTag = target.targetType === 'kelurahan' && target.targetKelurahan ? `Kel. ${target.targetKelurahan}` : 'Kecamatan';
    for (const adm of pushTargets) {
      void sendWebPushToUser(adm.id, {
        title: `Pesan (${targetTag}) · ${p.senderName || 'Pengunjung'}`,
        body: p.text ? p.text.slice(0, 140) : 'Mengirim foto lampiran di Layanan Pengaduan Langsung.',
        url: adm.role === 'admin_kelurahan' ? '/admin-kelurahan?tab=chat' : adm.role === 'cs' ? '/cs?tab=chat' : '/admin?tab=chat',
        tag: `livechat-${sessionId}`,
        urgent: false,
        sound: 'default',
      });
    }
  }
}

function addAllowedHostVariants(allowedHosts: Set<string>, rawHost: string | undefined) {
  if (!rawHost) return;
  for (const part of rawHost.split(',')) {
    const h = part.trim().toLowerCase();
    if (!h) continue;
    allowedHosts.add(h);
    if (h.startsWith('ais-dev-')) {
      allowedHosts.add(`ais-pre-${h.slice('ais-dev-'.length)}`);
    } else if (h.startsWith('ais-pre-')) {
      allowedHosts.add(`ais-dev-${h.slice('ais-pre-'.length)}`);
    }
  }
}

function isAllowedOrigin(originHeader: string, req: http.IncomingMessage | Request): boolean {
  try {
    const parsedOrigin = new URL(originHeader);
    if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
      return false;
    }
    const originHost = parsedOrigin.host.toLowerCase();
    const allowedHosts = new Set<string>();

    if ('get' in req && typeof req.get === 'function') {
      addAllowedHostVariants(allowedHosts, req.get('host'));
    }
    addAllowedHostVariants(allowedHosts, req.headers.host);
    const xForwardedHost = req.headers['x-forwarded-host'];
    if (typeof xForwardedHost === 'string') {
      addAllowedHostVariants(allowedHosts, xForwardedHost);
    } else if (Array.isArray(xForwardedHost)) {
      for (const item of xForwardedHost) addAllowedHostVariants(allowedHosts, item);
    }
    for (const envUrl of [process.env.APP_URL, process.env.SHARED_APP_URL]) {
      if (envUrl) {
        try {
          addAllowedHostVariants(allowedHosts, new URL(envUrl).host);
        } catch {
          // ignore invalid env URL
        }
      }
    }

    if (allowedHosts.has(originHost)) {
      return true;
    }

    // Allow localhost <-> 127.0.0.1 loopback equivalents on matching port
    const originIsLoopback =
      parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1';
    if (originIsLoopback) {
      const originPort = parsedOrigin.port || (parsedOrigin.protocol === 'https:' ? '443' : '80');
      for (const h of allowedHosts) {
        const [hostName, hostPortRaw] = h.split(':');
        if (hostName === 'localhost' || hostName === '127.0.0.1') {
          const hostPort = hostPortRaw || '80';
          if (hostPort === originPort) return true;
        }
      }
    }
    return false;
  } catch {
    return false;
  }
}

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const missingProdEnv: string[] = [];
    if (!process.env.SUPER_ADMIN_PASSWORD?.trim()) missingProdEnv.push('SUPER_ADMIN_PASSWORD');
    if (!process.env.DEFAULT_STAFF_PASSWORD?.trim()) missingProdEnv.push('DEFAULT_STAFF_PASSWORD');
    if (!process.env.CHAT_SECRET?.trim() || process.env.CHAT_SECRET.trim().length < 16) {
      missingProdEnv.push('CHAT_SECRET (min 16 char)');
    }
    if (!process.env.CONFIG_ENCRYPTION_KEY?.trim()) {
      missingProdEnv.push('CONFIG_ENCRYPTION_KEY');
    }
    if (missingProdEnv.length > 0) {
      console.error(
        `[SiMandja] PERINGATAN KEAMANAN PRODUKSI: variabel berikut belum diset: ${missingProdEnv.join(', ')}`
      );
      if (process.env.STRICT_PROD_ENV !== 'false') {
        console.error(
          '[SiMandja] Startup dihentikan demi keamanan. Lengkapi variabel .env wajib atau set STRICT_PROD_ENV=false hanya untuk pengujian darurat.'
        );
        process.exit(1);
      }
    }
  }

  db = await dbManager.init(createSeedDatabase, migrateDatabase);
  db.sessions = db.sessions.filter((s) => !isSessionExpired(s.createdAt));
  ensureAllAnggotaKta(db);
  saveDatabase();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers (no X-Frame-Options / frame-ancestors so preview iframe stays compatible)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(self)');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    if (
      req.path.startsWith('/api/admin') ||
      req.path.startsWith('/api/auth') ||
      req.path.startsWith('/api/reports') ||
      req.path.startsWith('/api/attendance') ||
      req.path.startsWith('/api/internal-chat') ||
      req.path.startsWith('/api/chat/sessions') ||
      req.path.startsWith('/api/chat/messages')
    ) {
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('Pragma', 'no-cache');
    }
    const blockClickjacking =
      process.env.NODE_ENV === 'production' && process.env.ALLOW_IFRAME_EMBED !== 'true';
    if (blockClickjacking) {
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    }
    const cspDirectives = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://cdn.jsdelivr.net https://challenges.cloudflare.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https: https://*.basemaps.cartocdn.com https://server.arcgisonline.com https://*.tile.openstreetmap.org",
      "media-src 'self' blob: mediastream:",
      "worker-src 'self' blob:",
      "connect-src 'self' ws: wss: https://cdn.jsdelivr.net https://challenges.cloudflare.com data: blob:",
      "frame-src 'self' https://challenges.cloudflare.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ];
    if (blockClickjacking) {
      cspDirectives.push("frame-ancestors 'self'");
    }
    res.setHeader('Content-Security-Policy', cspDirectives.join('; '));
    const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
    if (process.env.NODE_ENV === 'production' && (req.secure || xfProto.includes('https'))) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Non-blocking async Brotli / Gzip HTTP compression for fast hosted delivery
  app.use((req, res, next) => {
    if (req.method === 'HEAD' || req.headers.upgrade) {
      next();
      return;
    }
    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    const useBrotli = /\bbr\b/i.test(acceptEncoding);
    const useGzip = !useBrotli && /\bgzip\b/i.test(acceptEncoding);
    if (!useBrotli && !useGzip) {
      next();
      return;
    }

    const origSend = res.send.bind(res);
    res.send = function compressedSend(body?: unknown): Response {
      try {
        if (res.headersSent || res.getHeader('Content-Encoding')) {
          return origSend(body as never);
        }
        const ct = String(res.getHeader('Content-Type') || '');
        const isCompressibleType =
          !ct ||
          /^(text\/|application\/(json|javascript|xml|xhtml\+xml)|image\/svg\+xml)/i.test(ct);
        if (!isCompressibleType) {
          return origSend(body as never);
        }

        let buf: Buffer | null = null;
        if (typeof body === 'string') {
          buf = Buffer.from(body, 'utf8');
        } else if (Buffer.isBuffer(body)) {
          buf = body;
        }
        if (!buf || buf.length < 1024) {
          return origSend(body as never);
        }

        const finish = (err: Error | null, compressed: Buffer) => {
          if (res.headersSent) return;
          if (err || !compressed) {
            origSend(buf as never);
            return;
          }
          res.setHeader('Content-Encoding', useBrotli ? 'br' : 'gzip');
          res.setHeader('Vary', 'Accept-Encoding');
          res.setHeader('Content-Length', String(compressed.length));
          origSend(compressed as never);
        };

        if (useBrotli) {
          zlib.brotliCompress(
            buf,
            { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } },
            finish
          );
        } else {
          zlib.gzip(buf, { level: 6 }, finish);
        }
        return res;
      } catch {
        return origSend(body as never);
      }
    };
    next();
  });

  // Same-origin / custom-header CSRF check for state-changing API routes & IP-based API rate limit
  app.use('/api', (req, res, next) => {
    const ip = getClientIp(req);
    const isRead = req.method === 'GET' || req.method === 'HEAD';
    const rateKey = `${isRead ? 'R' : 'W'}:${ip}`;
    const maxPerMin = isRead ? 1800 : 300;
    const now = Date.now();
    const rate = apiRateStore.get(rateKey);
    if (!rate || rate.resetAt <= now) {
      pruneStore(apiRateStore);
      apiRateStore.set(rateKey, { count: 1, resetAt: now + 60 * 1000 });
    } else {
      rate.count += 1;
      if (rate.count > maxPerMin) {
        res.status(429).json({
          error: 'Terlalu banyak permintaan dalam waktu singkat. Silakan tunggu sebentar.',
        });
        return;
      }
    }

    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
      const origin = req.headers.origin;
      const referer = req.headers.referer;
      // Strict Origin check: never allow custom headers to bypass a mismatched Origin
      if (origin && !isAllowedOrigin(origin, req)) {
        res.status(403).json({ error: 'Asal permintaan (Origin) tidak diizinkan.' });
        return;
      }
      if (!origin && referer && !isAllowedOrigin(referer, req)) {
        res.status(403).json({ error: 'Asal rujukan permintaan (Referer) tidak diizinkan.' });
        return;
      }
      // If authenticating purely via HttpOnly cookie without Origin/Referer, require a same-origin custom header or JSON content type
      const cookies = parseCookies(req.headers.cookie);
      if (!origin && !referer && cookies[AUTH_COOKIE_NAME]) {
        const hasCustomClientHeader = Boolean(
          req.headers['x-device-id'] ||
            req.headers['x-requested-with'] ||
            req.headers.authorization?.startsWith('Bearer ') ||
            String(req.headers['content-type'] || '').includes('application/json')
        );
        if (!hasCustomClientHeader) {
          res.status(403).json({ error: 'Permintaan tidak memiliki header verifikasi asal yang sah.' });
          return;
        }
      }
    }
    next();
  });

  // Stricter JSON payload limits: 512kb public auth/tracking/comments, 25mb media upload routes only, 2mb default
  const tightJsonParser = express.json({ limit: '512kb' });
  const defaultJsonParser = express.json({ limit: '2mb' });
  const uploadJsonParser = express.json({ limit: '25mb' });
  app.use((req, res, next) => {
    const p = req.path;
    if (
      p === '/api/auth/login' ||
      p === '/api/auth/register' ||
      p === '/api/auth/logout' ||
      p.startsWith('/api/reports/track/') ||
      (req.method === 'POST' && /^\/api\/posts\/[^/]+\/comments$/.test(p))
    ) {
      tightJsonParser(req, res, next);
      return;
    }
    if (
      p.startsWith('/api/reports') ||
      p.startsWith('/api/activities') ||
      p.startsWith('/api/schedules') ||
      p.startsWith('/api/attendance') ||
      p.startsWith('/api/leaves') ||
      p.startsWith('/api/admin/users') ||
      p.startsWith('/api/tte-settings') ||
      p.startsWith('/api/posts') ||
      p.startsWith('/api/patrol-findings') ||
      p.startsWith('/api/kta') ||
      p.startsWith('/api/home-popups') ||
      p.startsWith('/api/internal-chat') ||
      p.startsWith('/api/chat/messages') ||
      p === '/api/auth/profile' ||
      p === '/api/admin/backup/restore'
    ) {
      uploadJsonParser(req, res, next);
      return;
    }
    defaultJsonParser(req, res, next);
  });

  const getCachedPublicStatsEntry = (query: {
    kelurahan?: string;
    period?: string;
    status?: string;
    dateFrom?: string;
    dateTo?: string;
  }) => {
    const rawKel = String(query.kelurahan ?? '').trim();
    const rawPeriod = String(query.period ?? '').trim();
    const rawStatus = String(query.status ?? '').trim();
    const rawDateFrom = String(query.dateFrom ?? '').trim();
    const rawDateTo = String(query.dateTo ?? '').trim();
    const validKel = KELURAHAN_LIST.includes(rawKel as Kelurahan) ? (rawKel as Kelurahan) : undefined;
    const validPeriod = rawPeriod === '7d' || rawPeriod === '30d' ? rawPeriod : undefined;
    const validStatus =
      rawStatus === 'Aktif' || rawStatus === 'Selesai' || rawStatus === 'Darurat'
        ? rawStatus
        : undefined;
    const dateRe = /^\d{4}-\d{2}-\d{2}$/;
    const validDateFrom = dateRe.test(rawDateFrom) ? rawDateFrom : undefined;
    const validDateTo = dateRe.test(rawDateTo) ? rawDateTo : undefined;

    const buildStatsPayload = () => {
      let subset = db.reports;
      if (validKel) {
        subset = subset.filter((r) => r.kelurahan === validKel);
      }
      if (validStatus === 'Selesai') {
        subset = subset.filter((r) => r.tahap === 'Selesai' || Boolean(r.kasusDitutup));
      } else if (validStatus === 'Aktif') {
        subset = subset.filter((r) => r.tahap !== 'Selesai' && !r.kasusDitutup);
      } else if (validStatus === 'Darurat') {
        subset = subset.filter((r) => r.urgensi === 'Darurat');
      }
      if (validPeriod) {
        const days = validPeriod === '7d' ? 7 : 30;
        const cutoffStr = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
        subset = subset.filter((r) => (r.tanggalKejadian || r.createdAt || '').slice(0, 10) >= cutoffStr);
      }
      if (validDateFrom || validDateTo) {
        subset = subset.filter((r) => {
          const refDateStr = (r.tanggalKejadian || r.createdAt || '').slice(0, 10);
          if (validDateFrom && refDateStr < validDateFrom) return false;
          if (validDateTo && refDateStr > validDateTo) return false;
          return true;
        });
      }

      const total = subset.length;
      const selesai = subset.filter((r) => r.tahap === 'Selesai' || Boolean(r.kasusDitutup)).length;
      const darurat = subset.filter((r) => r.urgensi === 'Darurat').length;
      const diproses = total - selesai;

      const byKelurahan = KELURAHAN_LIST.map((kel) => {
        const count = subset.filter((r) => r.kelurahan === kel).length;
        return {
          kelurahan: kel,
          count,
          percentage: total > 0 ? Math.round((count / total) * 100) : 0,
        };
      });

      const activeJenisLaporan = getEffectiveJenisLaporanList();
      const jenisCounts = new Map<string, number>();
      for (const j of activeJenisLaporan) jenisCounts.set(j, 0);
      for (const r of subset) {
        const key = activeJenisLaporan.includes(r.jenisLaporan) ? r.jenisLaporan : 'Lainnya (Sebutkan)';
        jenisCounts.set(key, (jenisCounts.get(key) ?? 0) + 1);
      }

      const byJenis = Array.from(jenisCounts.entries())
        .map(([jenis, count]) => ({
          jenis,
          count,
          percentage: total > 0 ? Math.round((count / total) * 100) : 0,
        }))
        .sort((a, b) => b.count - a.count);

      const tahapan: TahapLaporan[] = [
        'Tulis Laporan',
        'Proses Verifikasi',
        'Tindak Lanjut',
        'Beri Tanggapan',
        'Selesai',
      ];
      const byTahap = tahapan.map((tahap) => ({
        tahap,
        count: subset.filter((r) => r.tahap === tahap).length,
      }));

      const urgensiList: Urgensi[] = ['Darurat', 'Tinggi', 'Sedang', 'Rendah'];
      const byUrgensi = urgensiList.map((urgensi) => ({
        urgensi,
        count: subset.filter((r) => r.urgensi === urgensi).length,
      }));

      const starCounts = new Map<number, number>([
        [5, 0],
        [4, 0],
        [3, 0],
        [2, 0],
        [1, 0],
      ]);
      let ratingSum = 0;
      let totalReviews = 0;
      for (const r of subset) {
        if (!Array.isArray(r.reviews)) continue;
        for (const rev of r.reviews) {
          const rating = typeof rev.rating === 'number' ? Math.round(rev.rating) : 0;
          if (rating >= 1 && rating <= 5) {
            starCounts.set(rating, (starCounts.get(rating) ?? 0) + 1);
            ratingSum += rating;
            totalReviews += 1;
          }
        }
      }
      const avgRating = totalReviews > 0 ? Math.round((ratingSum / totalReviews) * 10) / 10 : 0;
      const distribution = [5, 4, 3, 2, 1].map((star) => {
        const count = starCounts.get(star) ?? 0;
        return {
          star,
          count,
          percentage: totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0,
        };
      });

      return {
        total,
        selesai,
        diproses,
        darurat,
        byKelurahan,
        byJenis,
        byTahap,
        byUrgensi,
        satisfaction: {
          avgRating,
          totalReviews,
          distribution,
        },
      };
    };

    const hasFilters = Boolean(validKel || validPeriod || validStatus || validDateFrom || validDateTo);
    const cacheKey = hasFilters
      ? `public-stats:${validKel || '*'}:${validPeriod || '*'}:${validStatus || '*'}:${validDateFrom || '*'}:${validDateTo || '*'}`
      : 'public-stats';
    return getCachedPublicJsonEntry(cacheKey, 15, 60, buildStatsPayload);
  };

  // Incremental Hono migration bridge: serves high-traffic public GET routes natively via Hono
  const honoApp = createHonoLightweightApp({
    getMaintenance: () => db.maintenance ?? DEFAULT_MAINTENANCE_CONFIG,
    getGoogleOAuthPublicConfig: () => {
      const cfg = getGoogleOAuthConfig();
      const explicitlyDisabled = Boolean(
        db.googleOAuthSettings && !db.googleOAuthSettings.enabled
      );
      return {
        enabled: cfg.activeForPublic,
        configured: cfg.configured,
        explicitlyDisabled,
      };
    },
    getSiteConfig: () => getCurrentSiteConfig(),
    getCachedPosts: () =>
      getCachedPublicJsonEntry('public-posts', 20, 60, () => {
        const posts = db.posts
          .filter((p) => p.published)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .map((p) => ({
            ...p,
            commentCount: db.postComments.filter((c) => c.postId === p.id).length,
          }));
        return { posts };
      }),
    getCachedPublicStats: getCachedPublicStatsEntry,
    getCachedCustomPagesPublic: () =>
      getCachedPublicJsonEntry('custom-pages-public', 30, 120, () => {
        const pages = (db.customPages || [])
          .filter((p) => p.isPublished)
          .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
        return { pages };
      }),
    getThemeSettings: () => {
      const settings: ThemeSettings = normalizeThemeSettings(
        db.themeSettings ?? DEFAULT_THEME_SETTINGS
      );
      const resolved = resolveEffectiveTheme(settings, new Date(), THEME_SCHEDULE);
      return {
        settings,
        resolved,
        schedule: THEME_SCHEDULE,
      };
    },
  });
  app.use(createHonoExpressBridge(honoApp));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // =========================================================================
  // PETA RAWAN BENCANA & PERKIRAAN CUACA REAL-TIME KECAMATAN MANDALAJATI
  // =========================================================================
  const MANDALAJATI_WEATHER_AREAS: Record<
    string,
    { id: string; label: string; kelurahan: string; lat: number; lng: number; elevation: number }
  > = {
    kecamatan: {
      id: 'kecamatan',
      label: 'Kecamatan Mandalajati (Pusat)',
      kelurahan: 'Kecamatan Mandalajati',
      lat: -6.895217,
      lng: 107.677077,
      elevation: 785,
    },
    jatihandap: {
      id: 'jatihandap',
      label: 'Kelurahan Jatihandap',
      kelurahan: 'Jatihandap',
      lat: -6.89397,
      lng: 107.66537,
      elevation: 795,
    },
    karangpamulang: {
      id: 'karangpamulang',
      label: 'Kelurahan Karangpamulang',
      kelurahan: 'Karangpamulang',
      lat: -6.8984,
      lng: 107.6742,
      elevation: 735,
    },
    'pasir-impun': {
      id: 'pasir-impun',
      label: 'Kelurahan Pasir Impun',
      kelurahan: 'Pasir Impun',
      lat: -6.894955,
      lng: 107.677378,
      elevation: 820,
    },
    sindangjaya: {
      id: 'sindangjaya',
      label: 'Kelurahan Sindangjaya',
      kelurahan: 'Sindangjaya',
      lat: -6.90033,
      lng: 107.68362,
      elevation: 790,
    },
  };

  const WMO_CODE_ID_MAP: Record<number, { label: string; icon: string }> = {
    0: { label: 'Cerah', icon: 'sun' },
    1: { label: 'Cerah Berawan', icon: 'partly-cloudy' },
    2: { label: 'Berawan Sebagian', icon: 'partly-cloudy' },
    3: { label: 'Berawan Tebal', icon: 'cloudy' },
    45: { label: 'Berkabut', icon: 'fog' },
    48: { label: 'Kabut Lembap', icon: 'fog' },
    51: { label: 'Gerimis Ringan', icon: 'drizzle' },
    53: { label: 'Gerimis Sedang', icon: 'drizzle' },
    55: { label: 'Gerimis Lebat', icon: 'rain' },
    61: { label: 'Hujan Ringan', icon: 'rain' },
    63: { label: 'Hujan Sedang', icon: 'rain' },
    65: { label: 'Hujan Lebat', icon: 'heavy-rain' },
    80: { label: 'Hujan Lokal Ringan', icon: 'rain' },
    81: { label: 'Hujan Lokal Sedang', icon: 'rain' },
    82: { label: 'Hujan Lokal Deras', icon: 'heavy-rain' },
    95: { label: 'Hujan Petir', icon: 'storm' },
    96: { label: 'Hujan Petir Disertai Angin', icon: 'storm' },
    99: { label: 'Badai Petir Lebat', icon: 'storm' },
  };

  const computeWeatherAdvisory = (
    precipMm: number,
    rainProb: number,
    windKmh: number,
    humidity: number,
    conditionText: string
  ) => {
    const isStorm = /petir|badai|thunder/i.test(conditionText);
    if (isStorm || precipMm >= 10 || rainProb >= 80 || windKmh >= 35) {
      return {
        level: 'Siaga' as const,
        headline: 'Siaga Hidrometeorologi — Potensi Longsor Kirmir & Banjir Cileuncang',
        recommendation:
          'Curah hujan atau potensi badai tinggi terdeteksi di wilayah perbukitan Mandalajati. Waspadai limpasan air di lereng Jatihandap, Pasir Impun, dan Sindangjaya serta genangan drainase Karangpamulang.',
      };
    }
    if (precipMm >= 2 || rainProb >= 50 || windKmh >= 22 || humidity >= 88) {
      return {
        level: 'Waspada' as const,
        headline: 'Waspada Hujan & Angin Kencang Kawasan Bandung Utara',
        recommendation:
          'Pantau saluran air, kirmir tebing, dan pepohonan besar di sekitar permukiman. Laporkan segera via LAPOR SiMandja apabila terlihat retakan tanah atau luapan saluran.',
      };
    }
    return {
      level: 'Normal' as const,
      headline: 'Kondisi Cuaca Relatif Kondusif',
      recommendation:
        'Aktivitas masyarakat berjalan normal. Tetap jaga kebersihan drainase lingkungan dan pantau pembaruan cuaca berkala pada sore hari khas Bandung Timur.',
    };
  };

  type WeatherCoreData = {
    source: string;
    fetchedAt: string;
    current: {
      tempC: number;
      feelsLikeC: number;
      humidity: number;
      rainProb: number;
      precipMm: number;
      windKmh: number;
      uvIndex: number;
      pressureHpa: number;
      cloudCover: number;
      condition: string;
      icon: string;
      isDaytime: boolean;
    };
    advisory: {
      level: 'Normal' | 'Waspada' | 'Siaga';
      headline: string;
      recommendation: string;
    };
    hourly: Array<{
      time: string;
      hourLabel: string;
      tempC: number;
      rainProb: number;
      precipMm: number;
      condition: string;
      icon: string;
    }>;
    daily: Array<{
      date: string;
      minTempC: number;
      maxTempC: number;
      rainProb: number;
      precipMm: number;
      condition: string;
      icon: string;
    }>;
  };

  let sharedWeatherCache: { fetchedAtMs: number; expiresAt: number; data: WeatherCoreData } | null =
    null;
  let sharedWeatherInFlight: Promise<WeatherCoreData> | null = null;

  const mapMetNoSymbol = (symbolRaw: string): { label: string; icon: string } => {
    const s = symbolRaw.toLowerCase();
    if (s.includes('thunder')) return { label: 'Hujan Petir', icon: 'storm' };
    if (s.includes('heavyrain')) return { label: 'Hujan Lebat', icon: 'heavy-rain' };
    if (s.includes('rain') || s.includes('sleet')) return { label: 'Hujan Ringan', icon: 'rain' };
    if (s.includes('fog')) return { label: 'Berkabut', icon: 'fog' };
    if (s.includes('cloudy') && !s.includes('partly') && !s.includes('fair')) {
      return { label: 'Berawan Tebal', icon: 'cloudy' };
    }
    if (s.includes('partlycloudy') || s.includes('fair')) {
      return { label: 'Cerah Berawan', icon: 'partly-cloudy' };
    }
    return { label: 'Cerah', icon: 'sun' };
  };

  const fetchOpenMeteoWeather = async (lat: number, lng: number): Promise<WeatherCoreData> => {
    const omUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,surface_pressure,wind_speed_10m` +
      `&hourly=temperature_2m,precipitation_probability,precipitation,weather_code` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,uv_index_max` +
      `&timezone=Asia%2FJakarta&forecast_days=5`;

    const omRes = await fetch(omUrl, { signal: AbortSignal.timeout(7000) });
    if (!omRes.ok) {
      throw new Error(`Open-Meteo HTTP ${omRes.status}`);
    }
    const om = (await omRes.json()) as Record<string, any>;
    const cur = om.current || {};
    const wmoCur = WMO_CODE_ID_MAP[Number(cur.weather_code ?? 2)] || {
      label: 'Berawan',
      icon: 'cloudy',
    };

    const nowMs = Date.now();
    const hourlyTimes: string[] = Array.isArray(om.hourly?.time) ? om.hourly.time : [];
    let startIdx = hourlyTimes.findIndex((t) => {
      const parsedMs = new Date(`${t}:00+07:00`).getTime();
      return Number.isFinite(parsedMs) && parsedMs >= nowMs - 30 * 60 * 1000;
    });
    if (startIdx < 0) startIdx = 0;

    const hourly = hourlyTimes.slice(startIdx, startIdx + 12).map((t, i) => {
      const idx = startIdx + i;
      const wmo = WMO_CODE_ID_MAP[Number(om.hourly?.weather_code?.[idx] ?? 2)] || {
        label: 'Berawan',
        icon: 'cloudy',
      };
      return {
        time: `${t}:00+07:00`,
        hourLabel: t.slice(11, 16),
        tempC:
          Math.round(Number(om.hourly?.temperature_2m?.[idx] ?? cur.temperature_2m ?? 24) * 10) / 10,
        rainProb: Math.round(Number(om.hourly?.precipitation_probability?.[idx] ?? 0)),
        precipMm: Math.round(Number(om.hourly?.precipitation?.[idx] ?? 0) * 10) / 10,
        condition: wmo.label,
        icon: wmo.icon,
      };
    });

    const dailyTimes: string[] = Array.isArray(om.daily?.time) ? om.daily.time : [];
    const daily = dailyTimes.slice(0, 5).map((dateIso, idx) => {
      const wmo = WMO_CODE_ID_MAP[Number(om.daily?.weather_code?.[idx] ?? 2)] || {
        label: 'Berawan',
        icon: 'cloudy',
      };
      return {
        date: dateIso,
        minTempC: Math.round(Number(om.daily?.temperature_2m_min?.[idx] ?? 19) * 10) / 10,
        maxTempC: Math.round(Number(om.daily?.temperature_2m_max?.[idx] ?? 29) * 10) / 10,
        rainProb: Math.round(Number(om.daily?.precipitation_probability_max?.[idx] ?? 0)),
        precipMm: Math.round(Number(om.daily?.precipitation_sum?.[idx] ?? 0) * 10) / 10,
        condition: wmo.label,
        icon: wmo.icon,
      };
    });

    const tempC = Math.round(Number(cur.temperature_2m ?? 24) * 10) / 10;
    const feelsLikeC = Math.round(Number(cur.apparent_temperature ?? tempC) * 10) / 10;
    const humidity = Math.round(Number(cur.relative_humidity_2m ?? 76));
    const precipMm = Math.round(Number(cur.precipitation ?? 0) * 10) / 10;
    const rainProb = hourly[0]?.rainProb ?? daily[0]?.rainProb ?? 0;
    const windKmh = Math.round(Number(cur.wind_speed_10m ?? 0) * 10) / 10;
    const uvIndex = Math.round(Number(om.daily?.uv_index_max?.[0] ?? 5) * 10) / 10;
    const pressureHpa = Math.round(Number(cur.surface_pressure ?? 1011));
    const cloudCover = Math.round(Number(cur.cloud_cover ?? 50));

    return {
      source: 'Open-Meteo Real-Time (Koordinat Mandalajati)',
      fetchedAt: new Date().toISOString(),
      current: {
        tempC,
        feelsLikeC,
        humidity,
        rainProb,
        precipMm,
        windKmh,
        uvIndex,
        pressureHpa,
        cloudCover,
        condition: wmoCur.label,
        icon: wmoCur.icon,
        isDaytime: Number(cur.is_day ?? 1) === 1,
      },
      advisory: computeWeatherAdvisory(precipMm, rainProb, windKmh, humidity, wmoCur.label),
      hourly,
      daily,
    };
  };

  const fetchMetNoWeather = async (lat: number, lng: number): Promise<WeatherCoreData> => {
    const metRes = await fetch(
      `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat.toFixed(4)}&lon=${lng.toFixed(4)}`,
      {
        headers: { 'User-Agent': 'LaporSiMandja/1.0 (kecamatan-mandalajati-bandung)' },
        signal: AbortSignal.timeout(7000),
      }
    );
    if (!metRes.ok) {
      throw new Error(`MET Norway HTTP ${metRes.status}`);
    }
    const met = (await metRes.json()) as Record<string, any>;
    const series: any[] = Array.isArray(met.properties?.timeseries)
      ? met.properties.timeseries
      : [];
    if (series.length === 0) {
      throw new Error('MET Norway empty timeseries');
    }

    const first = series[0];
    const inst = first.data?.instant?.details || {};
    const next1h = first.data?.next_1_hours || first.data?.next_6_hours || {};
    const curCond = mapMetNoSymbol(String(next1h.summary?.symbol_code || 'partlycloudy_day'));
    const tempC = Math.round(Number(inst.air_temperature ?? 24) * 10) / 10;
    const humidity = Math.round(Number(inst.relative_humidity ?? 78));
    const windKmh = Math.round(Number(inst.wind_speed ?? 2) * 3.6 * 10) / 10;
    const precipMm = Math.round(Number(next1h.details?.precipitation_amount ?? 0) * 10) / 10;
    const rainProb = precipMm > 0 ? Math.min(95, Math.round(45 + precipMm * 15)) : 20;
    const pressureHpa = Math.round(Number(inst.air_pressure_at_sea_level ?? 1011));
    const cloudCover = Math.round(Number(inst.cloud_area_fraction ?? 55));

    const hourly = series.slice(0, 12).map((entry) => {
      const d = new Date(entry.time);
      const wibMs = d.getTime() + 7 * 60 * 60 * 1000;
      const wib = new Date(wibMs);
      const hh = String(wib.getUTCHours()).padStart(2, '0');
      const eInst = entry.data?.instant?.details || {};
      const eNext = entry.data?.next_1_hours || entry.data?.next_6_hours || {};
      const cond = mapMetNoSymbol(String(eNext.summary?.symbol_code || 'partlycloudy_day'));
      const pMm = Math.round(Number(eNext.details?.precipitation_amount ?? 0) * 10) / 10;
      return {
        time: String(entry.time),
        hourLabel: `${hh}:00`,
        tempC: Math.round(Number(eInst.air_temperature ?? tempC) * 10) / 10,
        rainProb: pMm > 0 ? Math.min(95, Math.round(45 + pMm * 15)) : 15,
        precipMm: pMm,
        condition: cond.label,
        icon: cond.icon,
      };
    });

    const byDate = new Map<string, { temps: number[]; precip: number; sym: string }>();
    for (const entry of series) {
      const wib = new Date(new Date(entry.time).getTime() + 7 * 60 * 60 * 1000);
      const dateIso = wib.toISOString().slice(0, 10);
      const t = Number(entry.data?.instant?.details?.air_temperature);
      const p = Number(
        entry.data?.next_1_hours?.details?.precipitation_amount ??
          entry.data?.next_6_hours?.details?.precipitation_amount ??
          0
      );
      const sym = String(
        entry.data?.next_6_hours?.summary?.symbol_code ||
          entry.data?.next_1_hours?.summary?.symbol_code ||
          'partlycloudy_day'
      );
      const bucket = byDate.get(dateIso) || { temps: [], precip: 0, sym };
      if (Number.isFinite(t)) bucket.temps.push(t);
      if (Number.isFinite(p)) bucket.precip += p;
      byDate.set(dateIso, bucket);
    }

    const daily = Array.from(byDate.entries())
      .slice(0, 5)
      .map(([dateIso, b]) => {
        const cond = mapMetNoSymbol(b.sym);
        const minT = b.temps.length ? Math.min(...b.temps) : 20;
        const maxT = b.temps.length ? Math.max(...b.temps) : 29;
        const precipSum = Math.round(b.precip * 10) / 10;
        return {
          date: dateIso,
          minTempC: Math.round(minT * 10) / 10,
          maxTempC: Math.round(maxT * 10) / 10,
          rainProb: precipSum > 0.5 ? Math.min(90, Math.round(45 + precipSum * 5)) : 20,
          precipMm: precipSum,
          condition: cond.label,
          icon: cond.icon,
        };
      });

    const wibHour = new Date(Date.now() + 7 * 60 * 60 * 1000).getUTCHours();
    return {
      source: 'MET Norway Real-Time (Koordinat Mandalajati)',
      fetchedAt: new Date().toISOString(),
      current: {
        tempC,
        feelsLikeC: tempC,
        humidity,
        rainProb,
        precipMm,
        windKmh,
        uvIndex: 5,
        pressureHpa,
        cloudCover,
        condition: curCond.label,
        icon: curCond.icon,
        isDaytime: wibHour >= 6 && wibHour < 18,
      },
      advisory: computeWeatherAdvisory(precipMm, rainProb, windKmh, humidity, curCond.label),
      hourly,
      daily,
    };
  };

  app.get('/api/weather/mandalajati', async (req, res) => {
    const rawArea = String(req.query.area || 'kecamatan').trim().toLowerCase();
    const area = MANDALAJATI_WEATHER_AREAS[rawArea] || MANDALAJATI_WEATHER_AREAS.kecamatan;
    const forceRefresh = String(req.query.refresh || '') === '1';
    const now = Date.now();

    // All 4 kelurahan of Kecamatan Mandalajati lie within ~1.2 km (same weather grid cell).
    // Sharing a cached fetch + short 10s refresh cooldown prevents upstream rate limits while keeping Segarkan responsive.
    const refreshCooldownMs = forceRefresh ? 10 * 1000 : 60 * 1000;
    const ageMs = sharedWeatherCache ? now - sharedWeatherCache.fetchedAtMs : Number.POSITIVE_INFINITY;
    const withinRefreshCooldown = Boolean(sharedWeatherCache && ageMs < refreshCooldownMs);
    if (sharedWeatherCache && (withinRefreshCooldown || (!forceRefresh && sharedWeatherCache.expiresAt > now))) {
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        area,
        ...sharedWeatherCache.data,
        cached: true,
        cooldownRemainingSec: forceRefresh && withinRefreshCooldown
          ? Math.max(1, Math.ceil((refreshCooldownMs - ageMs) / 1000))
          : 0,
      });
      return;
    }

    try {
      if (!sharedWeatherInFlight) {
        const baseCoords = MANDALAJATI_WEATHER_AREAS.kecamatan;
        sharedWeatherInFlight = (async () => {
          try {
            return await fetchOpenMeteoWeather(baseCoords.lat, baseCoords.lng);
          } catch {
            return await fetchMetNoWeather(baseCoords.lat, baseCoords.lng);
          }
        })().finally(() => {
          sharedWeatherInFlight = null;
        });
      }

      const data = await sharedWeatherInFlight;
      sharedWeatherCache = {
        fetchedAtMs: Date.now(),
        expiresAt: Date.now() + 20 * 60 * 1000,
        data,
      };
      res.setHeader('Cache-Control', 'no-store');
      res.json({ area, ...data, cached: false, cooldownRemainingSec: 0 });
    } catch (err) {
      // Stale-while-error fallback: never fail with 429/503 if we have recent cached weather
      if (sharedWeatherCache) {
        res.setHeader('Cache-Control', 'no-store');
        res.json({ area, ...sharedWeatherCache.data, cached: true, staleFallback: true });
        return;
      }
      console.error('[SiMandja] Weather fetch error:', err instanceof Error ? err.message : err);
      res.status(503).json({
        error: 'Data perkiraan cuaca real-time sementara tidak dapat diambil. Silakan coba lagi.',
        detail: 'weather_unavailable',
      });
    }
  });

  app.get('/api/disaster-map/summary', (_req, res) => {
    const commandPosts = [
      {
        id: 'posko-kecamatan',
        name: 'Posko Utama — Kantor Kecamatan Mandalajati',
        kelurahan: 'Kecamatan Mandalajati',
        address: 'Jl. Pasir Impun No. 33, Kec. Mandalajati, Kota Bandung',
        lat: -6.895217,
        lng: 107.677077,
        phone: '0811131025',
        type: 'kecamatan',
      },
      {
        id: 'posko-jatihandap',
        name: 'Posko Siaga Kelurahan Jatihandap',
        kelurahan: 'Jatihandap',
        address: 'Jl. Jatihandap No. 139, Kel. Jatihandap, Kec. Mandalajati',
        lat: -6.89397,
        lng: 107.66537,
        phone: '0811131025',
        type: 'kelurahan',
      },
      {
        id: 'posko-pasirimpun',
        name: 'Posko Siaga Kelurahan Pasir Impun',
        kelurahan: 'Pasir Impun',
        address: 'Jl. Pasir Impun No. 10, Kel. Pasir Impun, Kec. Mandalajati',
        lat: -6.894955,
        lng: 107.677378,
        phone: '0811131025',
        type: 'kelurahan',
      },
      {
        id: 'posko-sindangjaya',
        name: 'Posko Siaga Kelurahan Sindangjaya',
        kelurahan: 'Sindangjaya',
        address: 'Jl. Sindangjaya No. 1, Kel. Sindangjaya, Kec. Mandalajati',
        lat: -6.90033,
        lng: 107.68362,
        phone: '0811131025',
        type: 'kelurahan',
      },
      {
        id: 'posko-karangpamulang',
        name: 'Posko Siaga Kelurahan Karangpamulang',
        kelurahan: 'Karangpamulang',
        address: 'Jl. Lapang Pasir Impun Barat, Kel. Karangpamulang, Kec. Mandalajati',
        lat: -6.8984,
        lng: 107.6742,
        phone: '0811131025',
        type: 'kelurahan',
      },
    ];

    const hazardZones: HazardZone[] = Array.isArray(db.hazardZones)
      ? db.hazardZones
      : normalizeHazardZones(undefined);

    const kelurahanBaselines = [
      {
        kelurahan: 'Jatihandap',
        areaId: 'jatihandap',
        center: { lat: -6.89397, lng: 107.66537 },
        elevationMeters: 795,
        areaKm2: 1.54,
        rwCount: 14,
        riskLevel: 'Tinggi' as const,
        riskScore: 84,
        dominantHazards: ['Tanah Longsor / Kirmir', 'Banjir Cileuncang', 'Pohon Tumbang'],
        hazardBreakdown: { longsor: 88, banjir: 82, angin: 60, kebakaran: 48 },
        poskoName: 'Kantor Kel. Jatihandap',
        ksbStatus: 'Aktif · Siaga 24 Jam',
      },
      {
        kelurahan: 'Pasir Impun',
        areaId: 'pasir-impun',
        center: { lat: -6.894955, lng: 107.677378 },
        elevationMeters: 820,
        areaKm2: 2.13,
        rwCount: 11,
        riskLevel: 'Tinggi' as const,
        riskScore: 81,
        dominantHazards: ['Tanah Longsor KBU', 'Limpasan Air Deras', 'Angin Kencang'],
        hazardBreakdown: { longsor: 86, banjir: 72, angin: 68, kebakaran: 44 },
        poskoName: 'Kantor Kel. Pasir Impun',
        ksbStatus: 'Aktif · Siaga 24 Jam',
      },
      {
        kelurahan: 'Sindangjaya',
        areaId: 'sindangjaya',
        center: { lat: -6.90033, lng: 107.68362 },
        elevationMeters: 790,
        areaKm2: 1.87,
        rwCount: 13,
        riskLevel: 'Sedang-Tinggi' as const,
        riskScore: 73,
        dominantHazards: ['Longsor Tebing', 'Angin Kencang', 'Genangan Drainase'],
        hazardBreakdown: { longsor: 76, banjir: 64, angin: 72, kebakaran: 46 },
        poskoName: 'Kantor Kel. Sindangjaya',
        ksbStatus: 'Aktif · Siaga 24 Jam',
      },
      {
        kelurahan: 'Karangpamulang',
        areaId: 'karangpamulang',
        center: { lat: -6.8984, lng: 107.6742 },
        elevationMeters: 735,
        areaKm2: 1.13,
        rwCount: 10,
        riskLevel: 'Sedang' as const,
        riskScore: 68,
        dominantHazards: ['Banjir / Genangan', 'Kebakaran Permukiman', 'Drainase Meluap'],
        hazardBreakdown: { longsor: 38, banjir: 80, angin: 52, kebakaran: 70 },
        poskoName: 'Kantor Kel. Karangpamulang',
        ksbStatus: 'Aktif · Siaga 24 Jam',
      },
    ];

    const isDisasterCategory = (cat: string, title: string) =>
      /bencana|banjir|longsor|kebakaran|pohon|angin|darurat|kirmir|genangan/i.test(
        `${cat} ${title}`
      );

    const isSensitivePublicCategory = (cat: string) =>
      /korupsi|pencurian|kriminal|keributan|perkelahian|tawuran|odgj/i.test(cat);

    const validReports = db.reports.filter((r) => !r.isSpam);
    const liveReports = validReports
      .filter(
        (r) =>
          !isSensitivePublicCategory(r.jenisLaporan) &&
          typeof r.latitude === 'number' &&
          typeof r.longitude === 'number' &&
          Number.isFinite(r.latitude) &&
          Number.isFinite(r.longitude) &&
          Math.abs(r.latitude) <= 90 &&
          Math.abs(r.longitude) <= 180
      )
      .slice(0, 60)
      .map((r) => {
        const kategoriLabel =
          r.jenisLaporan === 'Lainnya (Sebutkan)' && r.jenisLainnya
            ? r.jenisLainnya
            : r.jenisLaporan;
        return {
          id: r.id,
          ticketNumber: r.ticketNumber,
          judul: r.judul,
          kategori: kategoriLabel,
          kelurahan: r.kelurahan || 'Kecamatan Mandalajati',
          lokasi: r.lokasi,
          tahap: r.kasusDitutup ? 'Selesai & Ditutup' : r.tahap,
          isDisaster: isDisasterCategory(kategoriLabel, r.judul),
          createdAt: r.createdAt,
          lat: r.latitude as number,
          lng: r.longitude as number,
        };
      });

    const kelurahanStats = kelurahanBaselines.map((base) => {
      const kelReports = validReports.filter(
        (r) => (r.kelurahan || '').toLowerCase() === base.kelurahan.toLowerCase()
      );
      const disasterReports = kelReports.filter((r) =>
        isDisasterCategory(r.jenisLaporan, r.judul)
      );
      const activeHandling = kelReports.filter(
        (r) => r.tahap !== 'Selesai' && !r.kasusDitutup
      );
      const resolved = kelReports.filter((r) => r.tahap === 'Selesai' || Boolean(r.kasusDitutup));
      const mappedZoneCount = hazardZones.filter((z) => z.kelurahan === base.kelurahan).length;

      return {
        ...base,
        mappedZoneCount,
        liveReportCount: kelReports.length,
        liveDisasterReportCount: disasterReports.length,
        activeHandlingCount: activeHandling.length,
        resolvedCount: resolved.length,
      };
    });

    const categoryDistribution = [
      {
        category: 'Tanah Longsor & Kirmir',
        zoneCount: hazardZones.filter((z) => z.hazardType === 'Tanah Longsor').length,
        avgIndex: Math.round(
          kelurahanBaselines.reduce((sum, k) => sum + k.hazardBreakdown.longsor, 0) /
            kelurahanBaselines.length
        ),
        primaryKelurahan: 'Jatihandap & Pasir Impun',
      },
      {
        category: 'Banjir Cileuncang & Genangan',
        zoneCount: hazardZones.filter((z) => z.hazardType === 'Banjir / Genangan').length,
        avgIndex: Math.round(
          kelurahanBaselines.reduce((sum, k) => sum + k.hazardBreakdown.banjir, 0) /
            kelurahanBaselines.length
        ),
        primaryKelurahan: 'Jatihandap & Karangpamulang',
      },
      {
        category: 'Angin Kencang & Pohon Tumbang',
        zoneCount: hazardZones.filter((z) => z.hazardType === 'Angin Kencang').length,
        avgIndex: Math.round(
          kelurahanBaselines.reduce((sum, k) => sum + k.hazardBreakdown.angin, 0) /
            kelurahanBaselines.length
        ),
        primaryKelurahan: 'Sindangjaya & Pasir Impun',
      },
      {
        category: 'Kebakaran Permukiman Padat',
        zoneCount: hazardZones.filter((z) => z.hazardType === 'Kebakaran').length,
        avgIndex: Math.round(
          kelurahanBaselines.reduce((sum, k) => sum + k.hazardBreakdown.kebakaran, 0) /
            kelurahanBaselines.length
        ),
        primaryKelurahan: 'Karangpamulang',
      },
    ];

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      center: { lat: -6.895217, lng: 107.677077 },
      totals: {
        totalKelurahan: 4,
        totalMappedZones: hazardZones.length,
        highRiskZones: hazardZones.filter((z) => z.riskLevel === 'Tinggi').length,
        commandPostCount: commandPosts.length,
        totalLiveReports: validReports.length,
        totalDisasterReports: validReports.filter((r) =>
          isDisasterCategory(r.jenisLaporan, r.judul)
        ).length,
        activeEmergencyAlerts: (db.emergencyAlerts || []).length,
      },
      kelurahanStats,
      categoryDistribution,
      hazardZones,
      commandPosts,
      liveReports,
      dataSources: [
        'BPBD Kota Bandung — Indeks Risiko & Titik Rawan Bencana Bandung Timur / KBU',
        'BPS Kota Bandung — Potensi Desa (Podes) & Profil Kecamatan Mandalajati (4 Kelurahan)',
        'Laporan Real-Time Masyarakat & Patroli Satgas Linmas LAPOR SiMandja',
      ],
      updatedAt: new Date().toISOString(),
    });
  });

  // Super Admin CRUD: Zona Rawan Bencana (persisted in SQLite app_meta 'hazardZones')
  app.get('/api/admin/hazard-zones', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengelola zona rawan bencana.' });
      return;
    }
    const zones = Array.isArray(db.hazardZones)
      ? db.hazardZones
      : normalizeHazardZones(undefined);
    res.json({ zones });
  });

  app.post('/api/admin/hazard-zones', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menambah zona rawan bencana.' });
      return;
    }
    const zone = normalizeHazardZoneItem(
      { ...(req.body ?? {}), id: `hz-${crypto.randomUUID().slice(0, 8)}` }
    );
    if (!zone) {
      res.status(400).json({
        error: 'Data zona tidak valid. Pastikan nama, kelurahan, jenis bahaya, tingkat risiko, serta koordinat lat/lng terisi benar.',
      });
      return;
    }
    const current = Array.isArray(db.hazardZones)
      ? [...db.hazardZones]
      : normalizeHazardZones(undefined);
    current.unshift(zone);
    db.hazardZones = current;
    if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      actorId: actor.id,
      actorName: actor.namaLengkap,
      actorRole: actor.role,
      action: 'Tambah Zona Rawan Bencana',
      category: 'sistem',
      targetLabel: zone.name,
      details: `${zone.kelurahan} · ${zone.hazardType} (${zone.riskLevel}) · Radius ${zone.radiusMeters} m`,
      createdAt: new Date().toISOString(),
    });
    saveDatabase();
    res.status(201).json({ zone, zones: current });
  });

  app.put('/api/admin/hazard-zones/:id', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengubah zona rawan bencana.' });
      return;
    }
    const targetId = String(req.params.id || '').trim();
    const current = Array.isArray(db.hazardZones)
      ? [...db.hazardZones]
      : normalizeHazardZones(undefined);
    const idx = current.findIndex((z) => z.id === targetId);
    if (idx === -1) {
      res.status(404).json({ error: 'Zona rawan bencana tidak ditemukan.' });
      return;
    }
    const updated = normalizeHazardZoneItem({
      ...current[idx],
      ...(req.body ?? {}),
      id: targetId,
    });
    if (!updated) {
      res.status(400).json({ error: 'Data perubahan zona tidak valid.' });
      return;
    }
    current[idx] = updated;
    db.hazardZones = current;
    if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      actorId: actor.id,
      actorName: actor.namaLengkap,
      actorRole: actor.role,
      action: 'Edit Zona Rawan Bencana',
      category: 'sistem',
      targetLabel: updated.name,
      details: `${updated.kelurahan} · ${updated.hazardType} (${updated.riskLevel}) · Radius ${updated.radiusMeters} m`,
      createdAt: new Date().toISOString(),
    });
    saveDatabase();
    res.json({ zone: updated, zones: current });
  });

  app.delete('/api/admin/hazard-zones/:id', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menghapus zona rawan bencana.' });
      return;
    }
    const targetId = String(req.params.id || '').trim();
    const current = Array.isArray(db.hazardZones)
      ? [...db.hazardZones]
      : normalizeHazardZones(undefined);
    const target = current.find((z) => z.id === targetId);
    if (!target) {
      res.status(404).json({ error: 'Zona rawan bencana tidak ditemukan.' });
      return;
    }
    const next = current.filter((z) => z.id !== targetId);
    db.hazardZones = next;
    if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      actorId: actor.id,
      actorName: actor.namaLengkap,
      actorRole: actor.role,
      action: 'Hapus Zona Rawan Bencana',
      category: 'sistem',
      targetLabel: target.name,
      details: `${target.kelurahan} · ${target.hazardType} (${target.riskLevel})`,
      createdAt: new Date().toISOString(),
    });
    saveDatabase();
    res.json({ ok: true, zones: next });
  });

  app.post('/api/admin/hazard-zones/reset', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mereset zona rawan bencana.' });
      return;
    }
    const restored = DEFAULT_HAZARD_ZONES.map((z) => ({ ...z }));
    db.hazardZones = restored;
    if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      actorId: actor.id,
      actorName: actor.namaLengkap,
      actorRole: actor.role,
      action: 'Reset Default Zona Rawan Bencana',
      category: 'sistem',
      targetLabel: '12 Zona Standar Mandalajati',
      details: 'Mengembalikan daftar 12 zona rawan bencana bawaan Kecamatan Mandalajati.',
      createdAt: new Date().toISOString(),
    });
    saveDatabase();
    res.json({ zones: restored, message: '12 zona rawan bencana default berhasil dipulihkan.' });
  });

  app.get('/api/maintenance', (req, res) => {
    sendCachedPublicJson(req, res, 'maintenance', 10, 30, () => ({
      maintenance: db.maintenance ?? DEFAULT_MAINTENANCE_CONFIG,
    }));
  });

  // Enforce Mode Maintenance on non-SuperAdmin write routes when active
  app.use('/api', (req, res, next) => {
    const maint = db.maintenance;
    if (!maint?.enabled) {
      next();
      return;
    }
    const allowedPaths = [
      '/health',
      '/maintenance',
      '/auth/login',
      '/auth/me',
      '/auth/logout',
      '/admin/maintenance',
    ];
    if (allowedPaths.includes(req.path)) {
      next();
      return;
    }
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
      const { user } = getUserFromRequest(req);
      if (user?.role === 'super_admin') {
        next();
        return;
      }
      res.status(503).json({
        error: maint.message || DEFAULT_MAINTENANCE_CONFIG.message,
        maintenance: true,
      });
      return;
    }
    next();
  });

  // Auth: Check whether username or email is already registered
  app.get('/api/auth/check-availability', (req, res) => {
    const ip = getClientIp(req);
    const now = Date.now();
    const rate = checkAvailabilityRateStore.get(ip);
    if (!rate || rate.resetAt <= now) {
      pruneStore(checkAvailabilityRateStore);
      checkAvailabilityRateStore.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
    } else if (rate.count >= 30) {
      const waitSec = Math.max(1, Math.ceil((rate.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(waitSec));
      res.status(429).json({
        error: `Terlalu banyak permintaan pengecekan akun. Coba lagi dalam ${waitSec} detik.`,
      });
      return;
    } else {
      rate.count += 1;
    }

    const rawUsername = typeof req.query.username === 'string' ? req.query.username : '';
    const rawEmail = typeof req.query.email === 'string' ? req.query.email : '';
    const cleanUsername = rawUsername
      .slice(0, 64)
      .trim()
      .toLowerCase()
      .replace(/^@+/, '');
    const cleanEmail = rawEmail.slice(0, 254).trim().toLowerCase();

    const validUsernameFormat = /^[a-z0-9_]{4,24}$/.test(cleanUsername);
    const validEmailFormat = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail);

    const usernameTaken = Boolean(
      validUsernameFormat &&
        (RESERVED_REGISTER_USERNAMES.has(cleanUsername) ||
          db.users.some((u) => u.username.trim().toLowerCase() === cleanUsername))
    );
    const emailTaken = Boolean(
      validEmailFormat && db.users.some((u) => u.email.trim().toLowerCase() === cleanEmail)
    );

    res.setHeader('Cache-Control', 'no-store');
    res.json({ usernameTaken, emailTaken });
  });

  // Auth: Generate Addition Math Verification Challenge (Registration ONLY — answer kept strictly server-side)
  app.get('/api/auth/math-challenge', (req, res) => {
    const ip = getClientIp(req);
    const now = Date.now();
    const rate = mathChallengeRateStore.get(ip);
    if (!rate || rate.resetAt <= now) {
      pruneStore(mathChallengeRateStore);
      mathChallengeRateStore.set(ip, { count: 1, resetAt: now + 60 * 1000 });
    } else {
      rate.count += 1;
      if (rate.count > 40) {
        res.status(429).json({
          error: 'Terlalu banyak permintaan soal verifikasi. Silakan tunggu sebentar.',
        });
        return;
      }
    }

    for (const [cid, rec] of mathChallengeStore.entries()) {
      if (rec.expiresAt <= now) mathChallengeStore.delete(cid);
    }
    pruneStore(mathChallengeStore, 2000);

    const a = crypto.randomInt(3, 25); // 3..24
    const b = crypto.randomInt(2, 20); // 2..19
    const expiresAt = now + MATH_CHALLENGE_TTL_MS;
    const nonce = crypto.randomBytes(12).toString('hex');
    const payloadB64 = Buffer.from(JSON.stringify({ a, b, exp: expiresAt, n: nonce })).toString(
      'base64url'
    );
    const sigB64 = crypto
      .createHmac('sha256', getMathChallengeSecret())
      .update(payloadB64)
      .digest('base64url');
    const challengeId = `mcs.${payloadB64}.${sigB64}`;
    mathChallengeStore.set(challengeId, {
      a,
      b,
      answer: a + b,
      expiresAt,
      attempts: 0,
      ip,
    });

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({
      challengeId,
      a,
      b,
      operator: '+',
      expiresInSeconds: Math.floor(MATH_CHALLENGE_TTL_MS / 1000),
    });
  });

  // Map nonce -> expiresAt so expired nonces are pruned cleanly without clearing active replay guards
  const usedMathChallengeNonces = new Map<string, number>();

  function pruneExpiredMathNonces(nowMs: number) {
    for (const [nonceKey, exp] of usedMathChallengeNonces.entries()) {
      if (exp <= nowMs) {
        usedMathChallengeNonces.delete(nonceKey);
      }
    }
    pruneStore(usedMathChallengeNonces, 4000);
  }

  // Auth: Google OAuth 2.0 (Separate Register & Login Flows + Duplicate Prevention)
  type GoogleOAuthMode = 'login' | 'register';
  interface GoogleOAuthStatePayload {
    mode: GoogleOAuthMode;
    rememberMe: boolean;
    kelurahan?: Kelurahan;
    nonce: string;
    exp: number;
  }

  function getGoogleOAuthSecret(): string {
    return getMathChallengeSecret();
  }

  function getRequestPublicOrigin(req: express.Request): string {
    const envUrl = (process.env.APP_URL || process.env.SHARED_APP_URL || '')
      .trim()
      .replace(/\/+$/, '');
    if (envUrl && /^https?:\/\//i.test(envUrl) && envUrl !== 'MY_APP_URL') {
      return envUrl;
    }
    const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'http')
      .split(',')[0]
      .trim();
    const proto = protoHeader === 'https' ? 'https' : 'http';
    const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000')
      .split(',')[0]
      .trim();
    return `${proto}://${host}`;
  }

  function getGoogleOAuthConfig(req?: express.Request) {
    const saved = db.googleOAuthSettings;
    const envClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
    const envClientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
    const envRedirect = (process.env.GOOGLE_REDIRECT_URI || '').trim();

    let clientId = envClientId;
    let clientSecret = envClientSecret;
    let explicitRedirect = envRedirect;
    let enabled = Boolean(envClientId && envClientSecret);
    let source: 'dashboard' | 'env' | 'none' =
      envClientId || envClientSecret ? 'env' : 'none';
    let clientSecretLast4 = envClientSecret ? envClientSecret.slice(-4) : '';
    let updatedAt: string | undefined;
    let updatedBy: string | undefined;

    if (saved) {
      const decryptedSecret = saved.clientSecretEnc
        ? decryptSecretValue({
            name: 'GOOGLE_CLIENT_SECRET',
            label: 'Google OAuth Client Secret',
            ...saved.clientSecretEnc,
            updatedAt: saved.updatedAt || '',
            updatedBy: saved.updatedBy || '',
          })
        : null;
      clientId = (saved.clientId || '').trim() || envClientId;
      clientSecret = decryptedSecret || envClientSecret;
      explicitRedirect = (saved.redirectUri || '').trim() || envRedirect;
      enabled = Boolean(saved.enabled);
      source =
        saved.clientId || saved.clientSecretEnc || saved.redirectUri
          ? 'dashboard'
          : envClientId || envClientSecret
            ? 'env'
            : 'none';
      clientSecretLast4 =
        saved.clientSecretEnc?.last4 || (clientSecret ? clientSecret.slice(-4) : '');
      updatedAt = saved.updatedAt;
      updatedBy = saved.updatedBy;
    }

    const configured = Boolean(clientId && clientSecret);
    const activeForPublic = enabled && configured;
    const defaultRedirect = req ? `${getRequestPublicOrigin(req)}/api/auth/google/callback` : '';
    const redirectUri = explicitRedirect || defaultRedirect;

    return {
      enabled,
      clientId,
      clientSecret,
      hasClientSecret: Boolean(clientSecret),
      clientSecretLast4,
      explicitRedirect,
      defaultRedirect,
      redirectUri,
      source,
      configured,
      activeForPublic,
      updatedAt,
      updatedBy,
    };
  }

  function signGoogleOAuthState(payload: GoogleOAuthStatePayload): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', getGoogleOAuthSecret())
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${sig}`;
  }

  function verifyGoogleOAuthState(rawState: string): GoogleOAuthStatePayload | null {
    const parts = rawState.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const expectedSig = crypto
      .createHmac('sha256', getGoogleOAuthSecret())
      .update(parts[0])
      .digest('base64url');
    if (!timingSafeStringEqual(parts[1], expectedSig)) return null;
    try {
      const parsed = JSON.parse(
        Buffer.from(parts[0], 'base64url').toString('utf8')
      ) as Partial<GoogleOAuthStatePayload>;
      if (parsed.mode !== 'login' && parsed.mode !== 'register') return null;
      if (typeof parsed.nonce !== 'string' || !parsed.nonce) return null;
      if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
      const kel =
        typeof parsed.kelurahan === 'string' && KELURAHAN_LIST.includes(parsed.kelurahan as Kelurahan)
          ? (parsed.kelurahan as Kelurahan)
          : undefined;
      return {
        mode: parsed.mode,
        rememberMe: parsed.rememberMe !== false,
        kelurahan: kel,
        nonce: parsed.nonce,
        exp: parsed.exp,
      };
    } catch {
      return null;
    }
  }

  interface GooglePendingRegisterPayload {
    email: string;
    name: string;
    avatarUrl?: string;
    rememberMe: boolean;
    kelurahan?: Kelurahan;
    nonce: string;
    exp: number;
  }

  function signGooglePendingRegisterToken(payload: GooglePendingRegisterPayload): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', getGoogleOAuthSecret())
      .update(`pending:${encoded}`)
      .digest('base64url');
    return `${encoded}.${sig}`;
  }

  function verifyGooglePendingRegisterToken(rawToken: string): GooglePendingRegisterPayload | null {
    const parts = rawToken.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const expectedSig = crypto
      .createHmac('sha256', getGoogleOAuthSecret())
      .update(`pending:${parts[0]}`)
      .digest('base64url');
    if (!timingSafeStringEqual(parts[1], expectedSig)) return null;
    try {
      const parsed = JSON.parse(
        Buffer.from(parts[0], 'base64url').toString('utf8')
      ) as Partial<GooglePendingRegisterPayload>;
      if (typeof parsed.email !== 'string' || !parsed.email.includes('@')) return null;
      if (typeof parsed.nonce !== 'string' || !parsed.nonce) return null;
      if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
      const kel =
        typeof parsed.kelurahan === 'string' && KELURAHAN_LIST.includes(parsed.kelurahan as Kelurahan)
          ? (parsed.kelurahan as Kelurahan)
          : undefined;
      return {
        email: parsed.email.trim().toLowerCase(),
        name: typeof parsed.name === 'string' ? parsed.name.trim().slice(0, 100) : '',
        avatarUrl:
          typeof parsed.avatarUrl === 'string' && /^https:\/\//i.test(parsed.avatarUrl)
            ? parsed.avatarUrl
            : undefined,
        rememberMe: parsed.rememberMe !== false,
        kelurahan: kel,
        nonce: parsed.nonce,
        exp: parsed.exp,
      };
    } catch {
      return null;
    }
  }

  function getDashboardPathForRole(role: UserRole): string {
    if (role === 'super_admin' || role === 'admin_kelurahan') return '/admin';
    if (role === 'cs') return '/cs';
    if (role === 'anggota') return '/anggota';
    return '/dashboard';
  }

  function generateUniqueUsernameFromEmail(email: string): string {
    const localPart = email.split('@')[0] || 'warga';
    const baseClean = localPart
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 18);
    const base = baseClean.length >= 4 ? baseClean : `warga_${baseClean || 'user'}`;
    const isTaken = (candidate: string) =>
      RESERVED_REGISTER_USERNAMES.has(candidate) ||
      pendingAuthUsernames.has(candidate) ||
      db.users.some((u) => u.username.trim().toLowerCase() === candidate);
    if (!isTaken(base)) return base;
    for (let i = 0; i < 40; i++) {
      const suffix = String(crypto.randomInt(10, 9999));
      const candidate = `${base.slice(0, 24 - suffix.length - 1)}_${suffix}`;
      if (!isTaken(candidate)) return candidate;
    }
    return `warga_${crypto.randomBytes(4).toString('hex')}`;
  }

  function pruneExpiredGoogleOAuthNonces(nowMs: number) {
    for (const [k, exp] of usedGoogleOAuthNonces.entries()) {
      if (exp <= nowMs) usedGoogleOAuthNonces.delete(k);
    }
    pruneStore(usedGoogleOAuthNonces, 2000);
  }

  app.get('/api/auth/google/config', (_req, res) => {
    const cfg = getGoogleOAuthConfig();
    const explicitlyDisabled = Boolean(db.googleOAuthSettings && !db.googleOAuthSettings.enabled);
    res.json({
      enabled: cfg.activeForPublic,
      configured: cfg.configured,
      explicitlyDisabled,
    });
  });

  app.get('/api/auth/google/start', (req, res) => {
    const modeRaw = String(req.query.mode || 'login').toLowerCase();
    const mode: GoogleOAuthMode = modeRaw === 'register' ? 'register' : 'login';
    const returnPath = mode === 'register' ? '/daftar' : '/masuk';
    const rememberMe = String(req.query.remember || '1') !== '0';
    const kelurahanRaw = String(req.query.kelurahan || '').trim();
    const kelurahan = KELURAHAN_LIST.includes(kelurahanRaw as Kelurahan)
      ? (kelurahanRaw as Kelurahan)
      : undefined;

    const cfg = getGoogleOAuthConfig(req);
    if (!cfg.activeForPublic) {
      res.redirect(302, `${returnPath}?googleError=not_configured`);
      return;
    }
    if (db.maintenance?.enabled && mode === 'register') {
      res.redirect(302, '/masuk?googleError=maintenance');
      return;
    }

    const state = signGoogleOAuthState({
      mode,
      rememberMe,
      kelurahan,
      nonce: crypto.randomBytes(16).toString('hex'),
      exp: Date.now() + 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: cfg.clientId,
      redirect_uri: cfg.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
      access_type: 'online',
    });

    res.redirect(302, `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  app.get('/api/auth/google/callback', async (req, res) => {
    const now = Date.now();
    pruneExpiredGoogleOAuthNonces(now);

    const rawState = typeof req.query.state === 'string' ? req.query.state : '';
    const state = verifyGoogleOAuthState(rawState);
    if (!state) {
      res.redirect(302, '/masuk?googleError=invalid_state');
      return;
    }

    const returnPath = state.mode === 'register' ? '/daftar' : '/masuk';

    // Single-use nonce check prevents duplicate replay of the same OAuth callback
    if (usedGoogleOAuthNonces.has(state.nonce)) {
      res.redirect(302, `${returnPath}?googleError=duplicate_attempt`);
      return;
    }
    usedGoogleOAuthNonces.set(state.nonce, state.exp);

    if (typeof req.query.error === 'string' && req.query.error) {
      res.redirect(302, `${returnPath}?googleError=cancelled`);
      return;
    }

    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    if (!code) {
      res.redirect(302, `${returnPath}?googleError=failed`);
      return;
    }

    const cfg = getGoogleOAuthConfig(req);
    if (!cfg.activeForPublic) {
      res.redirect(302, `${returnPath}?googleError=not_configured`);
      return;
    }

    let lockedEmail = '';
    let lockedUsername = '';
    try {
      const tokenBody = new URLSearchParams({
        code,
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        redirect_uri: cfg.redirectUri,
        grant_type: 'authorization_code',
      });
      const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: tokenBody.toString(),
      });
      if (!tokenResp.ok) {
        res.redirect(302, `${returnPath}?googleError=failed`);
        return;
      }
      const tokenData = (await tokenResp.json()) as { access_token?: string };
      if (!tokenData.access_token) {
        res.redirect(302, `${returnPath}?googleError=failed`);
        return;
      }

      const profileResp = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      if (!profileResp.ok) {
        res.redirect(302, `${returnPath}?googleError=failed`);
        return;
      }
      const profile = (await profileResp.json()) as {
        email?: string;
        email_verified?: boolean;
        name?: string;
        picture?: string;
      };

      const cleanEmail = String(profile.email || '').trim().toLowerCase();
      if (!cleanEmail || profile.email_verified !== true) {
        res.redirect(302, `${returnPath}?googleError=email_unverified`);
        return;
      }

      if (pendingAuthEmails.has(cleanEmail)) {
        res.redirect(302, `${returnPath}?googleError=duplicate_attempt`);
        return;
      }
      pendingAuthEmails.add(cleanEmail);
      lockedEmail = cleanEmail;

      const existingUser = db.users.find((u) => u.email.trim().toLowerCase() === cleanEmail);

      if (state.mode === 'register') {
        if (db.maintenance?.enabled) {
          res.redirect(302, '/masuk?googleError=maintenance');
          return;
        }
        if (existingUser) {
          res.redirect(
            302,
            `/daftar?googleError=already_registered&googleEmail=${encodeURIComponent(cleanEmail)}`
          );
          return;
        }

        const cleanNameRaw = String(profile.name || '')
          .trim()
          .replace(/[<>{}]/g, '')
          .replace(/\s+/g, ' ')
          .slice(0, 100);
        const safeAvatar =
          typeof profile.picture === 'string' && /^https:\/\//i.test(profile.picture)
            ? profile.picture
            : undefined;

        const pendingToken = signGooglePendingRegisterToken({
          email: cleanEmail,
          name: cleanNameRaw,
          avatarUrl: safeAvatar,
          rememberMe: state.rememberMe,
          kelurahan: state.kelurahan,
          nonce: crypto.randomBytes(16).toString('hex'),
          exp: Date.now() + 15 * 60 * 1000,
        });

        res.redirect(302, `/daftar?googleComplete=${encodeURIComponent(pendingToken)}`);
        return;
      }

      // mode === 'login': if an account already exists with this email, log directly into it
      if (!existingUser) {
        res.redirect(
          302,
          `/masuk?googleError=not_registered&googleEmail=${encodeURIComponent(cleanEmail)}`
        );
        return;
      }

      if (existingUser.status && existingUser.status !== 'Aktif') {
        res.redirect(
          302,
          `/masuk?googleError=account_inactive&status=${encodeURIComponent(existingUser.status)}`
        );
        return;
      }

      if (db.maintenance?.enabled && existingUser.role !== 'super_admin') {
        res.redirect(302, '/masuk?googleError=maintenance');
        return;
      }

      existingUser.googleLinked = true;
      if (!existingUser.emailVerified) {
        existingUser.emailVerified = true;
        existingUser.verificationToken = undefined;
      }
      if (!existingUser.avatarUrl && typeof profile.picture === 'string' && /^https:\/\//i.test(profile.picture)) {
        existingUser.avatarUrl = profile.picture;
      }

      const previousToken = extractAuthToken(req);
      db.sessions = db.sessions.filter(
        (s) => !isSessionExpired(s.createdAt) && (!previousToken || s.token !== previousToken)
      );
      const userSessions = db.sessions.filter((s) => s.userId === existingUser.id);
      if (userSessions.length >= MAX_ACTIVE_SESSIONS_PER_USER) {
        const overflow = userSessions.length - MAX_ACTIVE_SESSIONS_PER_USER + 1;
        const oldestTokens = new Set(userSessions.slice(0, overflow).map((s) => s.token));
        db.sessions = db.sessions.filter((s) => !oldestTokens.has(s.token));
      }

      const token = crypto.randomBytes(32).toString('hex');
      db.sessions.push({ token, userId: existingUser.id, createdAt: new Date().toISOString() });
      saveDatabase();

      setAuthCookie(res, req, token, state.rememberMe);
      res.redirect(302, `${getDashboardPathForRole(existingUser.role)}?login=google`);
    } catch (err) {
      console.error('[auth/google/callback] error:', err);
      res.redirect(302, `${returnPath}?googleError=failed`);
    } finally {
      if (lockedEmail) pendingAuthEmails.delete(lockedEmail);
      if (lockedUsername) pendingAuthUsernames.delete(lockedUsername);
    }
  });

  app.get('/api/auth/google/pending-info', (req, res) => {
    const rawToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    const pending = rawToken ? verifyGooglePendingRegisterToken(rawToken) : null;
    if (!pending || usedGoogleOAuthNonces.has(pending.nonce)) {
      res.status(400).json({
        error: 'Sesi pendaftaran Google tidak valid atau sudah kedaluwarsa. Silakan ulangi daftar dengan Google.',
      });
      return;
    }
    const existing = db.users.find((u) => u.email.trim().toLowerCase() === pending.email);
    if (existing) {
      res.status(409).json({
        error: 'Kamu sudah punya akun, silakan login.',
        alreadyRegistered: true,
        email: pending.email,
      });
      return;
    }
    res.json({
      email: pending.email,
      namaLengkap: pending.name,
      kelurahan: pending.kelurahan || '',
      avatarUrl: pending.avatarUrl || '',
    });
  });

  app.post('/api/auth/google/complete-registration', async (req, res) => {
    let lockedEmail = '';
    let lockedUsername = '';
    try {
      if (db.maintenance?.enabled) {
        res.status(503).json({
          error: 'Portal sedang dalam pemeliharaan (Mode Maintenance). Pendaftaran baru ditutup sementara.',
          maintenance: true,
        });
        return;
      }

      const body = (req.body || {}) as {
        googleToken?: unknown;
        namaLengkap?: unknown;
        kelurahan?: unknown;
        agreedTerms?: unknown;
      };

      const rawToken = typeof body.googleToken === 'string' ? body.googleToken.trim() : '';
      const pending = rawToken ? verifyGooglePendingRegisterToken(rawToken) : null;
      if (!pending) {
        res.status(400).json({
          error: 'Sesi pendaftaran Google tidak valid atau sudah kedaluwarsa. Silakan ulangi daftar dengan Google.',
        });
        return;
      }

      pruneExpiredGoogleOAuthNonces(Date.now());
      if (usedGoogleOAuthNonces.has(pending.nonce)) {
        res.status(409).json({
          error: 'Pendaftaran ini sudah diproses sebelumnya. Silakan masuk ke akun Anda.',
        });
        return;
      }

      const cleanName = String(body.namaLengkap || '')
        .trim()
        .replace(/\s+/g, ' ');
      if (cleanName.length < 3 || cleanName.length > 100 || /[<>{}]/.test(cleanName)) {
        res.status(400).json({
          error: 'Nama Lengkap wajib diisi 3–100 karakter dan tidak boleh mengandung karakter khusus HTML (< > { }).',
        });
        return;
      }

      const kelurahanRaw = String(body.kelurahan || '').trim();
      if (!KELURAHAN_LIST.includes(kelurahanRaw as Kelurahan)) {
        res.status(400).json({
          error: 'Kelurahan wajib dipilih untuk memetakan wilayah laporan Anda.',
        });
        return;
      }

      if (body.agreedTerms !== true) {
        res.status(400).json({
          error: 'Anda wajib mencentang persetujuan Syarat & Ketentuan serta Kebijakan Privasi.',
        });
        return;
      }

      const cleanEmail = pending.email;
      if (pendingAuthEmails.has(cleanEmail)) {
        res.status(409).json({
          error: 'Permintaan pendaftaran sedang diproses. Silakan tunggu sebentar.',
        });
        return;
      }
      pendingAuthEmails.add(cleanEmail);
      lockedEmail = cleanEmail;

      if (db.users.some((u) => u.email.trim().toLowerCase() === cleanEmail)) {
        res.status(409).json({
          error: 'Kamu sudah punya akun, silakan login.',
          alreadyRegistered: true,
        });
        return;
      }

      const newUsername = generateUniqueUsernameFromEmail(cleanEmail);
      pendingAuthUsernames.add(newUsername);
      lockedUsername = newUsername;

      const randomHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);

      // Final race check right before insert
      if (db.users.some((u) => u.email.trim().toLowerCase() === cleanEmail)) {
        res.status(409).json({
          error: 'Kamu sudah punya akun, silakan login.',
          alreadyRegistered: true,
        });
        return;
      }

      usedGoogleOAuthNonces.set(pending.nonce, pending.exp);

      const newUser: StoredUser = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        username: newUsername,
        namaLengkap: cleanName,
        email: cleanEmail,
        kelurahan: kelurahanRaw as Kelurahan,
        avatarUrl: pending.avatarUrl,
        passwordHash: randomHash,
        role: 'pelapor',
        status: 'Aktif',
        emailVerified: true,
        googleLinked: true,
        createdAt: new Date().toISOString(),
      };

      db.users.push(newUser);

      const previousToken = extractAuthToken(req);
      db.sessions = db.sessions.filter(
        (s) => !isSessionExpired(s.createdAt) && (!previousToken || s.token !== previousToken)
      );
      const token = crypto.randomBytes(32).toString('hex');
      db.sessions.push({ token, userId: newUser.id, createdAt: new Date().toISOString() });
      saveDatabase();

      setAuthCookie(res, req, token, pending.rememberMe);
      res.status(201).json({
        token,
        user: sanitizeUser(newUser),
        rememberMe: pending.rememberMe,
        message: 'Selamat akun Anda berhasil didaftarkan melalui Google!',
      });
    } catch (err) {
      console.error('[auth/google/complete-registration] error:', err);
      res.status(500).json({ error: 'Gagal menyelesaikan pendaftaran akun Google.' });
    } finally {
      if (lockedEmail) pendingAuthEmails.delete(lockedEmail);
      if (lockedUsername) pendingAuthUsernames.delete(lockedUsername);
    }
  });

  // Auth: Register (Strict Validation, Strong Password, IP Rate Limit, Stateless HMAC + In-Memory Addition Math Verification)
  app.post('/api/auth/register', async (req, res) => {
    try {
      if (db.maintenance?.enabled) {
        res.status(503).json({
          error:
            'Portal sedang dalam pemeliharaan (Mode Maintenance). Pendaftaran akun baru ditutup sementara; hanya Super Admin yang dapat masuk.',
          maintenance: true,
        });
        return;
      }
      const ip = getClientIp(req);
      const now = Date.now();
      const windowMs = 30 * 60 * 1000;
      const regState = registerAttemptStore.get(ip) || { timestamps: [] };
      regState.timestamps = regState.timestamps.filter((t) => now - t < windowMs);
      if (regState.timestamps.length >= 3) {
        res.status(429).json({
          error:
            'Batas pendaftaran dari perangkat ini tercapai (maks. 3 kali per 30 menit). Silakan coba lagi nanti.',
        });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const {
        username,
        namaLengkap,
        email,
        kelurahan,
        password,
        confirmPassword,
        mathChallengeId,
        mathAnswer,
        turnstileToken,
      } = body;

      if (
        typeof username !== 'string' ||
        typeof namaLengkap !== 'string' ||
        typeof email !== 'string' ||
        typeof password !== 'string' ||
        typeof confirmPassword !== 'string'
      ) {
        res.status(400).json({ error: 'Format data pendaftaran tidak valid.' });
        return;
      }

      const cleanKelurahan = String(kelurahan ?? '').trim() as Kelurahan;
      if (!KELURAHAN_LIST.includes(cleanKelurahan)) {
        res.status(400).json({
          error: `Kelurahan wajib dipilih (${KELURAHAN_LIST.join(', ')}).`,
        });
        return;
      }

      const cleanUsername = username
        .trim()
        .toLowerCase()
        .replace(/^@+/, '');
      const cleanName = namaLengkap.trim().replace(/\s+/g, ' ');
      const cleanEmail = email.trim().toLowerCase();
      const rawPassword = password;

      if (!/^[a-z0-9_]{4,24}$/.test(cleanUsername)) {
        res.status(400).json({
          error:
            'Username harus 4–24 karakter dan hanya boleh huruf kecil, angka, atau garis bawah (_).',
        });
        return;
      }
      if (RESERVED_REGISTER_USERNAMES.has(cleanUsername)) {
        res.status(409).json({
          error: 'Username tersebut dicadangkan oleh sistem. Silakan pilih username lain.',
          alreadyRegistered: true,
          usernameTaken: true,
          emailTaken: false,
        });
        return;
      }
      if (!cleanName || cleanName.length < 3 || cleanName.length > 100 || /[<>{}]/.test(cleanName)) {
        res.status(400).json({
          error:
            'Nama Lengkap sesuai KTP wajib diisi 3–100 karakter dan tidak boleh mengandung karakter khusus HTML.',
        });
        return;
      }
      if (
        !cleanEmail ||
        cleanEmail.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)
      ) {
        res.status(400).json({ error: 'Pastikan email yang Anda masukkan benar' });
        return;
      }
      if (Buffer.byteLength(rawPassword, 'utf8') > 72) {
        res.status(400).json({
          error: 'Kata sandi maksimal 72 karakter agar seluruh sandi terenkripsi penuh.',
        });
        return;
      }
      if (!isStrongPassword(rawPassword)) {
        res.status(400).json({
          error:
            'Kata sandi harus minimal 8 karakter serta mengandung huruf besar, huruf kecil, dan angka.',
        });
        return;
      }
      if (rawPassword !== confirmPassword) {
        res.status(400).json({ error: 'Kata sandi dan Ulangi Kata Sandi tidak cocok.' });
        return;
      }

      // Cloudflare Turnstile verification (active when configured & enabled in Super Admin / env)
      const turnstileCfg = getEffectiveTurnstileConfig();
      if (turnstileCfg.activeForPublic) {
        const cleanTurnstileToken = typeof turnstileToken === 'string' ? turnstileToken.trim() : '';
        if (!cleanTurnstileToken) {
          res.status(400).json({
            error: 'Harap selesaikan verifikasi keamanan terlebih dahulu.',
            turnstileError: true,
          });
          return;
        }
        const tsCheck = await verifyTurnstileToken(cleanTurnstileToken, ip);
        if (!tsCheck.ok) {
          res.status(400).json({
            error: tsCheck.error || 'Verifikasi keamanan gagal. Silakan coba lagi.',
            turnstileError: true,
          });
          return;
        }
      }

      // Legacy math verification kept only when a client explicitly submits mathChallengeId while Turnstile is inactive
      const cleanChallengeId = typeof mathChallengeId === 'string' ? mathChallengeId.trim() : '';
      const rawAnswerStr =
        typeof mathAnswer === 'string' || typeof mathAnswer === 'number'
          ? String(mathAnswer).trim()
          : '';
      let verifiedNonce: string | undefined;
      let challenge: MathChallengeRecord | undefined;
      if (!turnstileCfg.activeForPublic && cleanChallengeId) {
        if (cleanChallengeId.length > 512 || !/^\d{1,4}$/.test(rawAnswerStr)) {
          res.status(400).json({
            error: 'Harap isi jawaban verifikasi matematika pertambahan dengan angka yang benar.',
            mathError: true,
          });
          return;
        }

        pruneExpiredMathNonces(now);

        challenge = mathChallengeStore.get(cleanChallengeId);
        if (!challenge && cleanChallengeId.startsWith('mcs.')) {
          const parts = cleanChallengeId.split('.');
          if (parts.length === 3 && parts[1] && parts[2]) {
            const expectedSig = crypto
              .createHmac('sha256', getMathChallengeSecret())
              .update(parts[1])
              .digest('base64url');
            const sigBuf = Buffer.from(parts[2]);
            const expectedBuf = Buffer.from(expectedSig);
            if (sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf)) {
              try {
                const parsed = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
                  a?: number;
                  b?: number;
                  exp?: number;
                  n?: string;
                };
                if (
                  typeof parsed.a === 'number' &&
                  Number.isInteger(parsed.a) &&
                  parsed.a >= 1 &&
                  parsed.a <= 100 &&
                  typeof parsed.b === 'number' &&
                  Number.isInteger(parsed.b) &&
                  parsed.b >= 1 &&
                  parsed.b <= 100 &&
                  typeof parsed.exp === 'number' &&
                  parsed.exp <= now + MATH_CHALLENGE_TTL_MS + 60_000 &&
                  typeof parsed.n === 'string' &&
                  parsed.n.length >= 16 &&
                  !usedMathChallengeNonces.has(parsed.n)
                ) {
                  verifiedNonce = parsed.n;
                  challenge = {
                    a: parsed.a,
                    b: parsed.b,
                    answer: parsed.a + parsed.b,
                    expiresAt: parsed.exp,
                    attempts: 0,
                    ip,
                  };
                  mathChallengeStore.set(cleanChallengeId, challenge);
                }
              } catch {
                challenge = undefined;
              }
            }
          }
        } else if (challenge && cleanChallengeId.startsWith('mcs.')) {
          const parts = cleanChallengeId.split('.');
          if (parts.length === 3 && parts[1]) {
            try {
              const parsed = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
                n?: string;
              };
              if (typeof parsed.n === 'string') {
                if (usedMathChallengeNonces.has(parsed.n)) {
                  challenge = undefined;
                } else {
                  verifiedNonce = parsed.n;
                }
              }
            } catch {
              challenge = undefined;
            }
          }
        }

        if (!challenge || challenge.expiresAt <= now) {
          if (challenge) mathChallengeStore.delete(cleanChallengeId);
          res.status(400).json({
            error: 'Soal verifikasi matematika sudah kedaluwarsa. Silakan muat soal baru.',
            mathError: true,
            challengeExpired: true,
          });
          return;
        }
        const parsedAnswer = Number.parseInt(rawAnswerStr, 10);
        if (!Number.isInteger(parsedAnswer) || parsedAnswer !== challenge.answer) {
          challenge.attempts += 1;
          if (challenge.attempts >= 3) {
            mathChallengeStore.delete(cleanChallengeId);
            if (verifiedNonce) usedMathChallengeNonces.set(verifiedNonce, challenge.expiresAt);
            res.status(400).json({
              error:
                'Jawaban verifikasi matematika salah 3 kali. Soal baru telah disiapkan, silakan hitung ulang.',
              mathError: true,
              challengeExpired: true,
            });
            return;
          }
          res.status(400).json({
            error: `Jawaban pertambahan belum tepat. Silakan periksa kembali hasil ${challenge.a} + ${challenge.b}.`,
            mathError: true,
          });
          return;
        }
      }

      const usernameTaken = db.users.some((u) => u.username.trim().toLowerCase() === cleanUsername);
      const emailTaken = db.users.some((u) => u.email.trim().toLowerCase() === cleanEmail);
      if (usernameTaken || emailTaken) {
        let duplicateMessage = 'Kamu sudah punya akun, silakan login.';
        if (usernameTaken && emailTaken) {
          duplicateMessage = 'Kamu sudah punya akun, silakan login.';
        } else if (usernameTaken) {
          duplicateMessage =
            'Username sudah terdaftar. Silakan gunakan username lain atau masuk ke akun Anda.';
        } else if (emailTaken) {
          duplicateMessage = 'Kamu sudah punya akun, silakan login.';
        }
        res.status(409).json({
          error: duplicateMessage,
          alreadyRegistered: true,
          usernameTaken,
          emailTaken,
        });
        return;
      }

      if (pendingAuthEmails.has(cleanEmail) || pendingAuthUsernames.has(cleanUsername)) {
        res.status(409).json({
          error: 'Pendaftaran dengan username/email ini sedang diproses. Mohon tunggu sebentar atau silakan login.',
          alreadyRegistered: true,
          usernameTaken: pendingAuthUsernames.has(cleanUsername),
          emailTaken: pendingAuthEmails.has(cleanEmail),
        });
        return;
      }

      pendingAuthEmails.add(cleanEmail);
      pendingAuthUsernames.add(cleanUsername);

      // Consume single-use math challenge so it cannot be replayed (when legacy math challenge used)
      if (cleanChallengeId) {
        mathChallengeStore.delete(cleanChallengeId);
      }
      if (verifiedNonce && challenge) {
        usedMathChallengeNonces.set(verifiedNonce, challenge.expiresAt);
      }

      regState.timestamps.push(now);
      pruneStore(registerAttemptStore);
      registerAttemptStore.set(ip, regState);

      let passwordHash: string;
      try {
        passwordHash = await bcrypt.hash(rawPassword, 10);
      } catch (hashErr) {
        pendingAuthEmails.delete(cleanEmail);
        pendingAuthUsernames.delete(cleanUsername);
        throw hashErr;
      }

      // Re-check uniqueness after async bcrypt in case of concurrent duplicate submissions
      const raceUsernameTaken = db.users.some(
        (u) => u.username.trim().toLowerCase() === cleanUsername
      );
      const raceEmailTaken = db.users.some((u) => u.email.trim().toLowerCase() === cleanEmail);
      if (raceUsernameTaken || raceEmailTaken) {
        pendingAuthEmails.delete(cleanEmail);
        pendingAuthUsernames.delete(cleanUsername);
        res.status(409).json({
          error: raceEmailTaken
            ? 'Kamu sudah punya akun, silakan login.'
            : 'Username atau email baru saja didaftarkan. Silakan gunakan data lain atau login.',
          alreadyRegistered: true,
          usernameTaken: raceUsernameTaken,
          emailTaken: raceEmailTaken,
        });
        return;
      }

      const otpCode = String(crypto.randomInt(100000, 999999));
      const otpHash = crypto.createHash('sha256').update(otpCode).digest('hex');
      const expiresAtMs = Date.now() + 30 * 60 * 1000;

      const newUser: StoredUser = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        username: cleanUsername,
        namaLengkap: cleanName,
        email: cleanEmail,
        kelurahan: cleanKelurahan,
        passwordHash,
        role: 'pelapor',
        status: 'Aktif',
        emailVerified: false,
        verificationToken: `${otpHash}:${expiresAtMs}`,
        createdAt: new Date().toISOString(),
      };

      try {
        db.users.push(newUser);
        saveDatabase();
      } finally {
        pendingAuthEmails.delete(cleanEmail);
        pendingAuthUsernames.delete(cleanUsername);
      }

      let emailSent = false;
      const smtpCfg = getEffectiveSmtpConfig();
      if (smtpCfg.configured) {
        const verifyTpl = buildVerifyEmailTemplate({
          namaLengkap: cleanName,
          email: cleanEmail,
          kelurahan: cleanKelurahan,
          otpCode,
        });
        const mailRes = await sendEmailViaSmtp({
          to: cleanEmail,
          ...verifyTpl,
        });
        emailSent = mailRes.ok;
      }
      if (!emailSent) {
        const tgCfg = getEffectiveTelegramConfig();
        if (tgCfg.enabled) {
          void sendTelegramAlert(
            [
              `📧 VERIFIKASI EMAIL PELAPOR BARU — LAPOR SiMandja`,
              `Nama: ${cleanName}`,
              `Email: ${cleanEmail}`,
              `Kelurahan: ${cleanKelurahan}`,
              `Kode OTP (30 menit): ${otpCode}`,
            ].join('\n')
          );
        }
      }

      res.status(201).json({
        message: emailSent
          ? `Pendaftaran berhasil! Kode verifikasi 6 digit telah dikirim ke ${cleanEmail}.`
          : 'Pendaftaran berhasil! Email verifikasi belum aktif otomatis — silakan minta kode OTP ke Admin/Telegram Posko untuk mengaktifkan akun.',
        email: cleanEmail,
        username: cleanUsername,
        verified: false,
        requiresEmailVerification: true,
        emailSent,
      });
    } catch (err) {
      console.error('[auth/register] error:', err);
      res.status(500).json({ error: 'Terjadi kesalahan saat memproses pendaftaran. Silakan coba lagi.' });
    }
  });

  // Retired Legacy WhatsApp Verification Endpoint
  app.post('/api/auth/verify-whatsapp', (_req, res) => {
    res.status(410).json({
      error: 'Verifikasi WhatsApp telah dinonaktifkan. Gunakan verifikasi kode OTP email.',
    });
  });

  app.post('/api/auth/verify-email', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const rate = verifyEmailRateStore.get(ip);
    if (!rate || rate.resetAt <= now) {
      pruneStore(verifyEmailRateStore);
      verifyEmailRateStore.set(ip, { count: 1, resetAt: now + 30 * 60 * 1000 });
    } else {
      rate.count += 1;
      if (rate.count > 5) {
        res.status(429).json({
          error: 'Terlalu banyak percobaan verifikasi email (maks. 5 kali per 30 menit). Mohon tunggu lalu coba lagi.',
        });
        return;
      }
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const email = String(body.email || '').trim().toLowerCase();
    const code = String(body.code || '').trim();
    if (!email || !/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Masukkan email dan kode verifikasi 6 digit yang valid.' });
      return;
    }

    const target = db.users.find((u) => (u.email || '').trim().toLowerCase() === email);
    if (!target) {
      res.status(400).json({ error: 'Kode verifikasi tidak valid atau sudah kedaluwarsa.' });
      return;
    }
    if (target.emailVerified) {
      res.json({
        ok: true,
        verified: true,
        message: 'Email Anda sudah terverifikasi. Silakan masuk ke akun Anda.',
      });
      return;
    }

    const [storedHash, expStr] = String(target.verificationToken || '').split(':');
    const expMs = Number(expStr || 0);
    const inputHash = crypto.createHash('sha256').update(code).digest('hex');
    if (!storedHash || !expMs || now > expMs || storedHash !== inputHash) {
      res.status(400).json({ error: 'Kode verifikasi salah atau sudah kedaluwarsa. Silakan kirim ulang kode.' });
      return;
    }

    target.emailVerified = true;
    target.verificationToken = undefined;
    saveDatabase();

    res.json({
      ok: true,
      verified: true,
      username: target.username,
      email: target.email,
      message: 'Email berhasil diverifikasi! Akun Anda kini aktif, silakan masuk.',
    });
  });

  app.post('/api/auth/resend-verification', async (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const rate = resendVerifyRateStore.get(ip);
    if (!rate || rate.resetAt <= now) {
      pruneStore(resendVerifyRateStore);
      resendVerifyRateStore.set(ip, { count: 1, resetAt: now + 30 * 60 * 1000 });
    } else {
      rate.count += 1;
      if (rate.count > 2) {
        res.status(429).json({
          error: 'Batas kirim ulang kode tercapai (maks. 2 kali per 30 menit). Mohon tunggu lalu coba lagi.',
        });
        return;
      }
    }

    const email = String((req.body || {}).email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Masukkan alamat email yang valid.' });
      return;
    }

    const emailRate = resendVerifyEmailRateStore.get(email);
    if (emailRate && emailRate.resetAt > now) {
      if (now - emailRate.lastAt < 60_000) {
        const waitSec = Math.max(1, Math.ceil((60_000 - (now - emailRate.lastAt)) / 1000));
        res.status(429).json({
          error: `Mohon tunggu ${waitSec} detik sebelum meminta kirim ulang kode verifikasi.`,
        });
        return;
      }
      if (emailRate.count >= 3) {
        res.status(429).json({
          error: 'Batas kirim ulang kode untuk email ini tercapai. Silakan coba lagi dalam 1 jam.',
        });
        return;
      }
      emailRate.count += 1;
      emailRate.lastAt = now;
    } else {
      pruneStore(resendVerifyEmailRateStore);
      resendVerifyEmailRateStore.set(email, { count: 1, lastAt: now, resetAt: now + 60 * 60 * 1000 });
    }

    let emailSent = false;
    const target = db.users.find((u) => (u.email || '').trim().toLowerCase() === email);
    if (target && !target.emailVerified && target.role === 'pelapor') {
      const otpCode = String(crypto.randomInt(100000, 999999));
      const otpHash = crypto.createHash('sha256').update(otpCode).digest('hex');
      const expiresAtMs = now + 30 * 60 * 1000;
      target.verificationToken = `${otpHash}:${expiresAtMs}`;
      saveDatabase();

      const smtpCfg = getEffectiveSmtpConfig();
      if (smtpCfg.configured) {
        const resendTpl = buildVerifyEmailTemplate({
          namaLengkap: target.namaLengkap,
          email: target.email,
          kelurahan: target.kelurahan,
          otpCode,
          isResend: true,
        });
        const mailRes = await sendEmailViaSmtp({
          to: target.email,
          ...resendTpl,
        });
        emailSent = mailRes.ok;
      }
      if (!emailSent) {
        const tgCfg = getEffectiveTelegramConfig();
        if (tgCfg.enabled) {
          void sendTelegramAlert(
            [
              `📧 KIRIM ULANG VERIFIKASI EMAIL — LAPOR SiMandja`,
              `Nama: ${target.namaLengkap}`,
              `Email: ${target.email}`,
              `Kode OTP (30 menit): ${otpCode}`,
            ].join('\n')
          );
        }
      }
    }

    res.json({
      ok: true,
      emailSent,
      message: 'Jika email terdaftar dan belum terverifikasi, kode OTP baru (berlaku 30 menit) telah dikirim.',
    });
  });

  // Auth: Login (No Verification Step — Windowed Brute-Force Lockout + Account Status + HttpOnly Session Cookie)
  app.post('/api/auth/login', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const { identifier, password, rememberMe, turnstileToken } = body;

      if (typeof identifier !== 'string' || typeof password !== 'string') {
        res.status(400).json({ error: 'Format Username/Email atau Kata Sandi tidak valid.' });
        return;
      }

      const cleanId = identifier
        .trim()
        .toLowerCase()
        .replace(/^@(?=[^@]+$)/, '');
      const rawPassword = password;
      const ip = getClientIp(req);

      if (!cleanId || !rawPassword) {
        res.status(400).json({ error: 'Username/Email dan Kata Sandi wajib diisi.' });
        return;
      }
      if (cleanId.length > 254 || rawPassword.length > 128) {
        res.status(400).json({ error: 'Panjang Username/Email atau Kata Sandi melebihi batas.' });
        return;
      }

      // Cloudflare Turnstile anti-bot check (when enabled & configured in Super Admin / env)
      const turnstileCfg = getEffectiveTurnstileConfig();
      if (turnstileCfg.activeForPublic) {
        const cleanTurnstileToken = typeof turnstileToken === 'string' ? turnstileToken.trim() : '';
        if (!cleanTurnstileToken) {
          res.status(400).json({
            error: 'Harap selesaikan verifikasi keamanan terlebih dahulu.',
            turnstileError: true,
          });
          return;
        }
        const tsCheck = await verifyTurnstileToken(cleanTurnstileToken, ip);
        if (!tsCheck.ok) {
          res.status(400).json({
            error: tsCheck.error || 'Verifikasi keamanan gagal. Silakan coba lagi.',
            turnstileError: true,
          });
          return;
        }
      }

      const user = db.users.find(
        (u) => u.username.trim().toLowerCase() === cleanId || u.email.trim().toLowerCase() === cleanId
      );

      // Share per-IP attempt counter across both username and email aliases for the same user
      const targetAccountKey = user ? user.id : cleanId;
      const accountAttemptKey = `acct:${ip}:${targetAccountKey}`;
      const globalAccountKey = user ? `global:${user.id}` : null;
      const ipAttemptKey = `ip:${ip}`;
      const now = Date.now();

      const getActiveAttempt = (key: string): LoginAttemptState | undefined => {
        const entry = loginAttemptStore.get(key);
        if (!entry) return undefined;
        if (entry.lockUntil > 0 && entry.lockUntil <= now) {
          loginAttemptStore.delete(key);
          return undefined;
        }
        if (entry.lockUntil === 0 && entry.windowResetAt <= now) {
          loginAttemptStore.delete(key);
          return undefined;
        }
        return entry;
      };

      const currentIpAttempt = getActiveAttempt(ipAttemptKey);
      const currentAccountAttempt = getActiveAttempt(accountAttemptKey);
      const currentGlobalAttempt = globalAccountKey ? getActiveAttempt(globalAccountKey) : undefined;

      if (currentIpAttempt && currentIpAttempt.lockUntil > now) {
        const waitMins = Math.max(1, Math.ceil((currentIpAttempt.lockUntil - now) / 60000));
        res.status(429).json({
          error: `Terlalu banyak percobaan masuk yang gagal dari jaringan ini. Akses masuk dikunci sementara selama ${waitMins} menit demi keamanan.`,
        });
        return;
      }

      if (currentAccountAttempt && currentAccountAttempt.lockUntil > now) {
        const waitMins = Math.max(1, Math.ceil((currentAccountAttempt.lockUntil - now) / 60000));
        res.status(429).json({
          error: `Terlalu banyak percobaan masuk yang gagal. Akses masuk dikunci sementara selama ${waitMins} menit demi keamanan.`,
        });
        return;
      }

      if (currentGlobalAttempt && currentGlobalAttempt.lockUntil > now) {
        const waitMins = Math.max(1, Math.ceil((currentGlobalAttempt.lockUntil - now) / 60000));
        res.status(429).json({
          error: `Akun ini sedang dilindungi sementara karena banyak percobaan masuk gagal. Coba lagi dalam ${waitMins} menit.`,
        });
        return;
      }

      const passwordMatched = user
        ? await bcrypt.compare(rawPassword, user.passwordHash)
        : await bcrypt.compare(rawPassword, getSatgasDefaultPasswordHash()).then(() => false);

      if (!user || !passwordMatched) {
        const nextAccountCount = (currentAccountAttempt?.count ?? 0) + 1;
        const nextIpCount = (currentIpAttempt?.count ?? 0) + 1;
        const nextGlobalCount = (currentGlobalAttempt?.count ?? 0) + 1;

        pruneStore(loginAttemptStore);

        loginAttemptStore.set(ipAttemptKey, {
          count: nextIpCount,
          lockUntil: nextIpCount >= 12 ? now + 30 * 60 * 1000 : 0,
          windowResetAt: currentIpAttempt?.windowResetAt ?? now + LOGIN_ATTEMPT_WINDOW_MS,
        });

        if (globalAccountKey) {
          loginAttemptStore.set(globalAccountKey, {
            count: nextGlobalCount,
            lockUntil: nextGlobalCount >= 10 ? now + 15 * 60 * 1000 : 0,
            windowResetAt: currentGlobalAttempt?.windowResetAt ?? now + LOGIN_ATTEMPT_WINDOW_MS,
          });
        }

        if (nextAccountCount >= 4) {
          loginAttemptStore.set(accountAttemptKey, {
            count: nextAccountCount,
            lockUntil: now + 15 * 60 * 1000,
            windowResetAt: now + 15 * 60 * 1000,
          });
          res.status(429).json({
            error:
              'Terlalu banyak percobaan masuk yang gagal (4 kali). Akses masuk dikunci sementara selama 15 menit demi keamanan.',
          });
          return;
        }
        loginAttemptStore.set(accountAttemptKey, {
          count: nextAccountCount,
          lockUntil: 0,
          windowResetAt: currentAccountAttempt?.windowResetAt ?? now + LOGIN_ATTEMPT_WINDOW_MS,
        });

        if (nextIpCount >= 12) {
          res.status(429).json({
            error:
              'Terlalu banyak percobaan masuk yang gagal dari jaringan ini. Akses masuk dikunci sementara selama 30 menit.',
          });
          return;
        }

        if (globalAccountKey && nextGlobalCount >= 10) {
          res.status(429).json({
            error:
              'Akun ini dikunci sementara selama 15 menit karena terlalu banyak percobaan masuk gagal.',
          });
          return;
        }

        const remaining = 5 - nextAccountCount;
        res.status(401).json({
          error: `Username/email atau kata sandi salah. Sisa percobaan: ${remaining} kali.`,
        });
        return;
      }

      if (user.status && user.status !== 'Aktif') {
        res.status(403).json({
          error: `Akun Anda saat ini berstatus "${user.status}". Hubungi Super Admin Kecamatan Mandalajati.`,
        });
        return;
      }

      if (db.maintenance?.enabled && user.role !== 'super_admin') {
        res.status(503).json({
          error:
            'Portal sedang dalam pemeliharaan (Mode Maintenance). Saat ini akun Anggota, Admin Kelurahan, dan Pelapor tidak dapat masuk — hanya Super Admin yang diizinkan.',
          maintenance: true,
        });
        return;
      }

      if (!user.emailVerified) {
        if (user.role === 'pelapor') {
          res.status(403).json({
            error:
              'Email Anda belum diverifikasi. Silakan masukkan kode OTP 6 digit yang dikirim ke email Anda terlebih dahulu.',
            requiresEmailVerification: true,
            email: user.email,
          });
          return;
        }
        user.emailVerified = true;
        user.verificationToken = undefined;
      }

      // [15] Device ID Lock (1 Akun = 1 HP): strictly scoped to role === 'anggota' ONLY
      const uAny = user as any;
      if (user.role === 'anggota' && Boolean(uAny.deviceLockEnabled)) {
        const rawDeviceId = String(req.body?.deviceId || req.headers['x-device-id'] || '').trim();
        const rawDeviceLabel = String(req.body?.deviceLabel || req.headers['user-agent'] || 'Perangkat HP')
          .trim()
          .slice(0, 120);
        const fallbackSeed = `${String(req.headers['user-agent'] || 'unknown')}|${String(req.headers['accept-language'] || '')}`;
        const deviceSeed = rawDeviceId.length >= 8 ? rawDeviceId : fallbackSeed;
        const deviceIdHash = crypto.createHash('sha256').update(`simandja-dev:${deviceSeed}`).digest('hex');
        const deviceIdShort = deviceIdHash.slice(0, 10).toUpperCase();
        const nowIso = new Date().toISOString();

        if (!Array.isArray(uAny.registeredDevices)) uAny.registeredDevices = [];
        const activeDevices = uAny.registeredDevices.filter((d: any) => d && d.isActive !== false);

        if (activeDevices.length === 0) {
          // Auto-register & lock the first device on successful login
          uAny.registeredDevices.push({
            id: `dev-${crypto.randomUUID().slice(0, 8)}`,
            deviceIdHash,
            deviceIdShort,
            deviceLabel: rawDeviceLabel || 'HP Utama',
            isActive: true,
            lastLoginAt: nowIso,
            createdAt: nowIso,
          });
        } else {
          const matched = activeDevices.find((d: any) => d.deviceIdHash === deviceIdHash);
          if (matched) {
            matched.lastLoginAt = nowIso;
            if (rawDeviceLabel) matched.deviceLabel = rawDeviceLabel;
          } else {
            if (!Array.isArray(uAny.pendingDeviceAttempts)) uAny.pendingDeviceAttempts = [];
            uAny.pendingDeviceAttempts = [
              {
                deviceIdHash,
                deviceIdShort,
                deviceLabel: rawDeviceLabel || 'Perangkat Tidak Dikenal',
                attemptedAt: nowIso,
                ip,
              },
              ...uAny.pendingDeviceAttempts.filter((a: any) => a?.deviceIdHash !== deviceIdHash),
            ].slice(0, 5);
            saveDatabase();
            res.status(403).json({
              error:
                'Akun ini terkunci pada perangkat lain. Silakan hubungi Admin untuk mengizinkan atau mereset perangkat.',
              deviceLocked: true,
              deviceIdShort,
            });
            return;
          }
        }
      }

      loginAttemptStore.delete(accountAttemptKey);
      if (globalAccountKey) {
        loginAttemptStore.delete(globalAccountKey);
      }

      // Invalidate any prior session token sent with this login request to prevent session fixation/orphans
      const previousToken = extractAuthToken(req);
      db.sessions = db.sessions.filter(
        (s) => !isSessionExpired(s.createdAt) && (!previousToken || s.token !== previousToken)
      );

      // Cap concurrent active sessions per user (keep most recent)
      const userSessions = db.sessions.filter((s) => s.userId === user.id);
      if (userSessions.length >= MAX_ACTIVE_SESSIONS_PER_USER) {
        const overflow = userSessions.length - MAX_ACTIVE_SESSIONS_PER_USER + 1;
        const oldestTokens = new Set(userSessions.slice(0, overflow).map((s) => s.token));
        db.sessions = db.sessions.filter((s) => !oldestTokens.has(s.token));
      }

      const token = crypto.randomBytes(32).toString('hex');
      db.sessions.push({ token, userId: user.id, createdAt: new Date().toISOString() });
      saveDatabase();

      setAuthCookie(res, req, token, rememberMe !== false);
      res.json({ token, user: sanitizeUser(user) });
    } catch (err) {
      console.error('[auth/login] error:', err);
      res.status(500).json({ error: 'Terjadi kesalahan saat memproses masuk. Silakan coba lagi.' });
    }
  });

  // Auth: Logout
  app.post('/api/auth/logout', (req, res) => {
    const token = extractAuthToken(req);
    if (token) {
      db.sessions = db.sessions.filter((s) => s.token !== token);
      saveDatabase();
    }
    clearAuthCookie(res, req);
    res.json({ ok: true });
  });

  // Auth: Me (returns { user: null } cleanly for unauthenticated guests to avoid 401 console noise)
  app.get('/api/auth/me', (req, res) => {
    const { user } = getUserFromRequest(req);
    if (!user) {
      const cookies = parseCookies(req.headers.cookie);
      if (cookies[AUTH_COOKIE_NAME]) {
        clearAuthCookie(res, req);
      }
      res.json({ user: null, authenticated: false });
      return;
    }
    if (db.maintenance?.enabled && user.role !== 'super_admin') {
      res.status(503).json({
        error:
          'Portal sedang dalam pemeliharaan (Mode Maintenance). Saat ini hanya Super Admin yang dapat mengakses sistem.',
        maintenance: true,
        user: null,
      });
      return;
    }
    res.json({ user: sanitizeUser(user), authenticated: true });
  });

  // Privileged roles exempt from old-email OTP / password confirmation when changing email
  const EMAIL_CHANGE_EXEMPT_ROLES = new Set<UserRole>(['super_admin', 'admin_kelurahan', 'cs']);

  // Profile Email Change OTP Store (in-memory, expires after 15 minutes)
  const profileEmailOtpStore = new Map<
    string,
    { hash: string; expiresAt: number; attempts: number }
  >();

  // Auth: Request OTP sent to OLD email for changing email in Profile
  app.post('/api/auth/profile/request-email-otp', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (EMAIL_CHANGE_EXEMPT_ROLES.has(user.role)) {
      res.json({
        ok: true,
        exempt: true,
        message: 'Role Anda dapat langsung memperbarui email tanpa verifikasi email lama.',
      });
      return;
    }
    if (!user.email) {
      res.status(400).json({ error: 'Akun Anda belum memiliki alamat email terdaftar.' });
      return;
    }
    const existing = profileEmailOtpStore.get(user.id);
    const now = Date.now();
    if (existing && existing.expiresAt - now > 14 * 60 * 1000 + 15 * 1000) {
      res.status(429).json({
        error: 'Mohon tunggu beberapa saat sebelum meminta kode OTP baru.',
      });
      return;
    }
    const otpCode = String(crypto.randomInt(100000, 999999));
    const otpHash = crypto.createHash('sha256').update(otpCode).digest('hex');
    const expiresAt = now + 15 * 60 * 1000;
    profileEmailOtpStore.set(user.id, {
      hash: otpHash,
      expiresAt,
      attempts: 0,
    });

    const smtpCfg = getEffectiveSmtpConfig();
    let emailSent = false;
    if (smtpCfg.configured) {
      const html = buildCorporateEmailHtml({
        preheader: `Kode OTP ubah email akun LAPOR SiMandja: ${otpCode}`,
        badgeText: 'Keamanan Akun',
        badgeTone: 'amber',
        heading: 'Verifikasi Ubah Email',
        recipientName: user.namaLengkap || user.username,
        introParagraphs: [
          'Kami menerima permintaan untuk mengubah alamat email akun <strong>LAPOR SiMandja</strong> Anda melalui halaman Profil.',
          'Masukkan kode OTP berikut untuk memverifikasi kepemilikan email lama Anda.',
        ],
        otpCode,
        otpLabel: 'KODE OTP UBAH EMAIL',
        otpExpiryText: 'Berlaku 15 menit · Sekali pakai',
        securityNotice:
          'Jika Anda tidak merasa melakukan permintaan ini, abaikan email ini dan jangan bagikan kode OTP kepada siapa pun.',
      });
      const mailRes = await sendEmailViaSmtp({
        to: user.email,
        subject: 'Kode OTP Ubah Email — LAPOR SiMandja',
        text: `Halo ${user.namaLengkap || user.username},\n\nKode OTP ubah email Anda: ${otpCode}\nBerlaku 15 menit. Jangan bagikan kode ini kepada siapa pun.`,
        html,
      });
      emailSent = mailRes.ok;
    }
    if (!emailSent) {
      res.status(503).json({
        error:
          'Layanan pengiriman email (SMTP) sedang tidak aktif. Silakan gunakan konfirmasi kata sandi saat ini untuk mengubah email.',
      });
      return;
    }
    res.json({
      ok: true,
      message: `Kode OTP 6 digit telah dikirim ke email lama Anda (${user.email}).`,
      email: user.email,
      expiresInSeconds: 15 * 60,
    });
  });

  // Auth: Change email address in Profile (exempt for super_admin, admin_kelurahan, cs; others need old-email OTP OR currentPassword)
  app.post('/api/auth/profile/change-email', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const rawNewEmail = String(req.body?.newEmail ?? '').trim().toLowerCase();
    const rawOtp = String(req.body?.otpCode ?? '').replace(/\D/g, '').trim();
    const curPassword = String(req.body?.currentPassword ?? '');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawNewEmail)) {
      res.status(400).json({ error: 'Format alamat email baru tidak valid.' });
      return;
    }
    if (rawNewEmail === (user.email || '').trim().toLowerCase()) {
      res.status(400).json({ error: 'Alamat email baru sama dengan email saat ini.' });
      return;
    }
    if (db.users.some((u) => u.id !== user.id && (u.email || '').trim().toLowerCase() === rawNewEmail)) {
      res.status(409).json({ error: 'Alamat email baru sudah terdaftar pada akun lain.' });
      return;
    }

    const isExempt = EMAIL_CHANGE_EXEMPT_ROLES.has(user.role);
    if (!isExempt) {
      let verified = false;
      if (rawOtp.length === 6) {
        const entry = profileEmailOtpStore.get(user.id);
        if (!entry || entry.expiresAt <= Date.now()) {
          profileEmailOtpStore.delete(user.id);
          res.status(400).json({ error: 'Kode OTP tidak ditemukan atau sudah kedaluwarsa. Silakan kirim ulang.' });
          return;
        }
        if (entry.attempts >= 5) {
          profileEmailOtpStore.delete(user.id);
          res.status(429).json({ error: 'Terlalu banyak percobaan OTP salah. Silakan kirim ulang kode baru.' });
          return;
        }
        const candidateHash = crypto.createHash('sha256').update(rawOtp).digest('hex');
        if (candidateHash !== entry.hash) {
          entry.attempts += 1;
          res.status(400).json({ error: 'Kode OTP tidak valid. Periksa kembali email lama Anda.' });
          return;
        }
        verified = true;
      } else if (curPassword) {
        if (!user.passwordHash || !bcrypt.compareSync(curPassword, user.passwordHash)) {
          res.status(401).json({ error: 'Kata sandi saat ini tidak sesuai.' });
          return;
        }
        verified = true;
      }
      if (!verified) {
        res.status(403).json({
          error:
            'Wajib verifikasi melalui kode OTP email lama atau konfirmasi kata sandi saat ini sebelum mengubah email.',
        });
        return;
      }
    }

    const prevEmail = user.email;
    user.email = rawNewEmail;
    user.emailVerified = true;
    profileEmailOtpStore.delete(user.id);
    recordAuditLog(user, {
      action: 'Ubah Email Profil',
      category: 'akun',
      targetId: user.id,
      targetLabel: `${user.namaLengkap} (@${user.username})`,
      details: isExempt
        ? `Mengubah email dari ${prevEmail} menjadi ${rawNewEmail} (pengecualian role ${user.role}).`
        : `Mengubah email dari ${prevEmail} menjadi ${rawNewEmail} setelah verifikasi identitas.`,
    });
    saveDatabase();
    res.json({
      ok: true,
      message: `Alamat email berhasil diperbarui menjadi ${rawNewEmail}.`,
      user: sanitizeUser(user),
    });
  });

  // Profile Password Change Email OTP Store (in-memory, expires after 15 minutes)
  const profilePasswordOtpStore = new Map<
    string,
    { hash: string; expiresAt: number; attempts: number; verified: boolean }
  >();

  // Auth: Request OTP for changing password in Profile
  app.post('/api/auth/profile/request-password-otp', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!user.email) {
      res.status(400).json({ error: 'Akun Anda belum memiliki alamat email terdaftar.' });
      return;
    }
    const existing = profilePasswordOtpStore.get(user.id);
    const now = Date.now();
    // Rate limit resend to 1 per 45 seconds
    if (existing && existing.expiresAt - now > 14 * 60 * 1000 + 15 * 1000) {
      res.status(429).json({
        error: 'Mohon tunggu beberapa saat sebelum meminta kode OTP baru.',
      });
      return;
    }
    const otpCode = String(crypto.randomInt(100000, 999999));
    const otpHash = crypto.createHash('sha256').update(otpCode).digest('hex');
    const expiresAt = now + 15 * 60 * 1000;
    profilePasswordOtpStore.set(user.id, {
      hash: otpHash,
      expiresAt,
      attempts: 0,
      verified: false,
    });

    const smtpCfg = getEffectiveSmtpConfig();
    let emailSent = false;
    if (smtpCfg.configured) {
      const html = buildCorporateEmailHtml({
        preheader: `Kode OTP ubah kata sandi akun LAPOR SiMandja: ${otpCode}`,
        badgeText: 'Keamanan Akun',
        badgeTone: 'amber',
        heading: 'Verifikasi Ubah Kata Sandi',
        recipientName: user.namaLengkap || user.username,
        introParagraphs: [
          'Kami menerima permintaan untuk mengubah kata sandi akun <strong>LAPOR SiMandja</strong> Anda melalui halaman Profil.',
          'Masukkan kode OTP berikut pada halaman Profil untuk melanjutkan penyimpanan kata sandi baru.',
        ],
        otpCode,
        otpLabel: 'KODE OTP UBAH KATA SANDI',
        otpExpiryText: 'Berlaku 15 menit · Sekali pakai',
        securityNotice:
          'Jika Anda tidak merasa melakukan permintaan ini, abaikan email ini dan jangan bagikan kode OTP kepada siapa pun.',
      });
      const mailRes = await sendEmailViaSmtp({
        to: user.email,
        subject: 'Kode OTP Ubah Kata Sandi — LAPOR SiMandja',
        text: `Halo ${user.namaLengkap || user.username},\n\nKode OTP ubah kata sandi Anda: ${otpCode}\nBerlaku 15 menit. Jangan bagikan kode ini kepada siapa pun.`,
        html,
      });
      emailSent = mailRes.ok;
    }
    if (!emailSent) {
      res.status(503).json({
        error:
          'Layanan pengiriman email (SMTP) sedang tidak aktif. Hubungi Super Admin untuk mengaktifkan SMTP sebelum mengubah kata sandi.',
      });
      return;
    }
    res.json({
      ok: true,
      message: `Kode OTP 6 digit telah dikirim ke ${user.email}.`,
      email: user.email,
      expiresInSeconds: 15 * 60,
    });
  });

  // Auth: Verify OTP for changing password in Profile
  app.post('/api/auth/profile/verify-password-otp', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const rawCode = String(req.body?.otpCode ?? '').replace(/\D/g, '').trim();
    const entry = profilePasswordOtpStore.get(user.id);
    if (!entry || entry.expiresAt <= Date.now()) {
      profilePasswordOtpStore.delete(user.id);
      res.status(400).json({ error: 'Kode OTP tidak ditemukan atau sudah kedaluwarsa. Silakan kirim ulang.' });
      return;
    }
    if (entry.attempts >= 5) {
      profilePasswordOtpStore.delete(user.id);
      res.status(429).json({ error: 'Terlalu banyak percobaan OTP salah. Silakan kirim ulang kode baru.' });
      return;
    }
    const candidateHash = crypto.createHash('sha256').update(rawCode).digest('hex');
    if (rawCode.length !== 6 || candidateHash !== entry.hash) {
      entry.attempts += 1;
      res.status(400).json({ error: 'Kode OTP tidak valid. Periksa kembali email Anda.' });
      return;
    }
    entry.verified = true;
    res.json({ ok: true, message: 'Email berhasil diverifikasi. Anda dapat menyimpan kata sandi baru sekarang.' });
  });

  // Auth: Update Profile (Requires currentPassword + verified email OTP on password change + revokes other sessions)
  app.patch('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const {
      namaLengkap,
      noHp,
      avatarUrl,
      currentPassword,
      newPassword,
      passwordOtp,
      kelurahan,
      rw,
      tahunPengangkatan,
      nik,
    } = req.body ?? {};
    if (namaLengkap !== undefined) {
      const cleanName = String(namaLengkap).trim().replace(/\s+/g, ' ');
      if (cleanName.length < 3 || /[<>{}]/.test(cleanName)) {
        res.status(400).json({ error: 'Nama Lengkap minimal 3 karakter dan tidak boleh mengandung karakter khusus HTML.' });
        return;
      }
      user.namaLengkap = cleanName;
    }
    if (noHp !== undefined) {
      const cleanPhone = String(noHp ?? '').replace(/[^\d+]/g, '').slice(0, 20);
      if (cleanPhone && !/^\+?\d{8,16}$/.test(cleanPhone)) {
        res.status(400).json({ error: 'Nomor HP harus berupa 8–16 digit angka (contoh: 081234567890).' });
        return;
      }
      user.noHp = cleanPhone || undefined;
    }
    if (avatarUrl !== undefined) {
      const checkAvatar = sanitizeImageUrl(avatarUrl);
      if (!checkAvatar.valid) {
        res.status(400).json({ error: 'Format foto profil tidak diizinkan (gunakan gambar PNG/JPG/WebP yang valid).' });
        return;
      }
      user.avatarUrl = checkAvatar.value;
    }
    let kelurahanChangedForKta = false;
    if (kelurahan !== undefined) {
      if (kelurahan === '' || kelurahan === null) {
        if (user.role === 'anggota') {
          res.status(400).json({
            error: 'Kelurahan wajib dipilih sebagai acuan kode wilayah nomor KTA.',
          });
          return;
        }
      } else {
        if (!KELURAHAN_LIST.includes(kelurahan)) {
          res.status(400).json({ error: 'Pilihan kelurahan tidak valid.' });
          return;
        }
        if (user.role === 'admin_kelurahan') {
          if (user.kelurahan && kelurahan !== user.kelurahan) {
            res.status(403).json({
              error:
                'Wilayah kelurahan tugas hanya dapat diubah oleh Super Admin Kecamatan demi menjaga batas kewenangan wilayah.',
            });
            return;
          }
        } else {
          if (user.kelurahan !== kelurahan) {
            user.kelurahan = kelurahan;
            kelurahanChangedForKta = true;
          }
        }
      }
    } else if (user.role === 'anggota' && !user.kelurahan) {
      // Encourage selecting kelurahan on full profile save when missing
    }
    if (rw !== undefined && isLinmasRwUser(user)) {
      user.rw = normalizeRwValue(rw);
    }
    if (nik !== undefined && (user.role === 'anggota' || user.role === 'admin_kelurahan' || user.role === 'super_admin')) {
      const cleanNik = String(nik ?? '').replace(/\D/g, '');
      if (cleanNik && cleanNik.length !== 16) {
        res.status(400).json({ error: 'NIK harus terdiri dari tepat 16 digit angka (atau kosongkan jika belum ada).' });
        return;
      }
      user.nik = cleanNik || undefined;
      if (user.role === 'anggota') {
        const ktaCard = (db.ktaCards || []).find((k) => k.userId === user.id);
        if (ktaCard) {
          ktaCard.nik = cleanNik || undefined;
        }
      }
    }
    if (tahunPengangkatan !== undefined && user.role === 'anggota') {
      const cleanYear = String(tahunPengangkatan ?? '').trim();
      if (cleanYear === '') {
        user.tahunPengangkatan = undefined;
      } else if (!/^(19|20)\d{2}$/.test(cleanYear)) {
        res.status(400).json({ error: 'Tahun pengangkatan harus berupa 4 digit tahun yang valid (contoh: 2024).' });
        return;
      } else {
        user.tahunPengangkatan = cleanYear;
      }
    }
    if (newPassword !== undefined && String(newPassword).trim() !== '') {
      const otpEntry = profilePasswordOtpStore.get(user.id);
      const rawOtp = String(passwordOtp ?? '').replace(/\D/g, '').trim();
      const otpMatches =
        otpEntry &&
        otpEntry.expiresAt > Date.now() &&
        (otpEntry.verified ||
          (rawOtp.length === 6 &&
            crypto.createHash('sha256').update(rawOtp).digest('hex') === otpEntry.hash));
      if (!otpMatches) {
        res.status(403).json({
          error:
            'Harap lakukan verifikasi email (kode OTP) terlebih dahulu sebelum menyimpan kata sandi baru.',
        });
        return;
      }
      const curPw = String(currentPassword ?? '');
      if (curPw && !bcrypt.compareSync(curPw, user.passwordHash)) {
        res.status(401).json({
          error: 'Kata sandi saat ini salah.',
        });
        return;
      }
      const pw = String(newPassword);
      if (!isStrongPassword(pw)) {
        res.status(400).json({
          error:
            'Kata sandi baru minimal 8 karakter serta mengandung huruf besar, huruf kecil, dan angka.',
        });
        return;
      }
      user.passwordHash = bcrypt.hashSync(pw, 10);
      profilePasswordOtpStore.delete(user.id);
      // Revoke all other active sessions for security
      db.sessions = db.sessions.filter(
        (s) => s.userId !== user.id || s.token === req.sessionToken
      );
      for (const client of wsClients) {
        if (client.userId === user.id) {
          client.role = 'guest';
          client.userId = undefined;
          client.name = undefined;
          client.email = undefined;
        }
      }
    }
    // Sinkronisasi profil Anggota ke KTA yang sudah ada (Foto Profil -> Foto KTA, Nama, Wilayah, RW, Tahun Pengangkatan)
    if (user.role === 'anggota' && Array.isArray(db.ktaCards)) {
      const ownedKta = db.ktaCards.find((k) => k.userId === user.id);
      if (ownedKta) {
        ownedKta.namaLengkap = user.namaLengkap;
        if (avatarUrl !== undefined) {
          ownedKta.fotoUrl = user.avatarUrl;
        }
        if (user.kelurahan) {
          ownedKta.kelurahan = user.kelurahan;
          const isSatgasMember =
            user.memberCategory === 'satgas' ||
            user.unitTugas === 'Satgas Linmas Kecamatan';
          if (!isSatgasMember) {
            ownedKta.unitTugas = user.kelurahan;
          }
        }
        if (isLinmasRwUser(user)) {
          ownedKta.rw = user.rw;
          ownedKta.memberCategory = 'linmas_rw';
        }
        if (tahunPengangkatan !== undefined) {
          ownedKta.tahunPengangkatan = user.tahunPengangkatan || ownedKta.tanggalTerbit.slice(0, 4);
          syncKtaNumberWithYear(ownedKta, db.ktaCards || [], ownedKta.tahunPengangkatan);
        }
        if (kelurahanChangedForKta && user.kelurahan) {
          ownedKta.nomorKta = generatePermendagriKtaNumber(
            ownedKta.unitTugas,
            ownedKta.tanggalTerbit,
            db.ktaCards || [],
            ownedKta.id,
            user.kelurahan,
            ownedKta.tahunPengangkatan
          );
        }
        syncExistingKtaWithUser(ownedKta, user);
        ownedKta.updatedAt = new Date().toISOString();
      }
    }
    saveDatabase();
    res.json({ user: sanitizeUser(user) });
  });

  // Public Statistics (RAM-cached + pre-compressed + ETag 304 for default view; server-filtered when query params set)
  app.get('/api/reports/public-stats', (req, res) => {
    const entry = getCachedPublicStatsEntry({
      kelurahan: typeof req.query.kelurahan === 'string' ? req.query.kelurahan : undefined,
      period: typeof req.query.period === 'string' ? req.query.period : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined,
      dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined,
    });
    res.removeHeader('Pragma');
    res.setHeader(
      'Cache-Control',
      `public, max-age=${entry.ttlSeconds}, stale-while-revalidate=${entry.swrSeconds}`
    );
    res.setHeader('ETag', entry.etag);
    res.setHeader('Vary', 'Accept-Encoding');
    const ifNoneMatch = String(req.headers['if-none-match'] || '').trim();
    if (
      ifNoneMatch &&
      (ifNoneMatch === '*' ||
        ifNoneMatch
          .split(',')
          .map((t) => t.trim())
          .includes(entry.etag))
    ) {
      res.status(304).end();
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    if (entry.brBuf && /\bbr\b/i.test(acceptEncoding)) {
      res.setHeader('Content-Encoding', 'br');
      res.setHeader('Content-Length', String(entry.brBuf.length));
      res.end(entry.brBuf);
      return;
    }
    if (entry.gzBuf && /\bgzip\b/i.test(acceptEncoding)) {
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Content-Length', String(entry.gzBuf.length));
      res.end(entry.gzBuf);
      return;
    }
    res.setHeader('Content-Length', String(entry.jsonBuf.length));
    res.end(entry.jsonBuf);
  });

  // Public Sanitized Hazard Map Endpoint (Zero Reporter PII, Excludes Spam & Sensitive Categories)
  app.get('/api/reports/public-map', (req, res) => {
    sendCachedPublicJson(req, res, 'public-map', 20, 60, () => {
      const isSensitive = (cat: string) =>
        /korupsi|pencurian|kriminal|keributan|perkelahian|tawuran|odgj/i.test(cat);
      const publicReports = db.reports
        .filter((r) => !r.isSpam && !isSensitive(r.jenisLaporan))
        .map((r) => ({
          id: r.id,
          ticketNumber: r.ticketNumber,
          userId: '',
          namaPelapor: 'Anonim',
          isAnonim: true,
          judul: r.judul,
          kelurahan: r.kelurahan,
          tanggalKejadian: r.tanggalKejadian,
          jamKejadian: r.jamKejadian,
          jenisLaporan: r.jenisLaporan,
          jenisLainnya: r.jenisLainnya,
          isiLaporan: r.jenisLainnya ? `${r.jenisLaporan} — ${r.jenisLainnya}` : r.jenisLaporan,
          lokasi: r.lokasi,
          latitude: r.latitude,
          longitude: r.longitude,
          urgensi: r.urgensi,
          tahap: r.tahap,
          kasusDitutup: Boolean(r.kasusDitutup),
          isSpam: false,
          progressHistory: [],
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        }));
      return { reports: publicReports };
    });
  });

  // Public Ticket Tracking (Rate-limited + strips reporter internal userId)
  app.get('/api/verify/:kode', (req, res) => {
    const raw = String(req.params.kode || '').trim();
    if (!raw || raw.length > 80) {
      res.status(400).json({ valid: false, message: 'Format kode verifikasi tidak valid.' });
      return;
    }
    const upper = raw.toUpperCase();

    const matchedReport = db.reports.find((r) => r.ticketNumber.toUpperCase() === upper);
    if (matchedReport) {
      res.json({
        valid: true,
        type: 'ticket',
        code: matchedReport.ticketNumber,
        label: 'Resi Laporan Terverifikasi Resmi',
        message: 'Nomor tiket tercatat aktif dalam sistem LAPOR SiMandja Kecamatan Mandalajati.',
        details: {
          'Nomor Tiket': matchedReport.ticketNumber,
          Kelurahan: matchedReport.kelurahan,
          Kategori: matchedReport.jenisLaporan,
          Urgensi: matchedReport.urgensi,
          'Status Saat Ini': matchedReport.kasusDitutup ? 'Selesai & Ditutup' : matchedReport.tahap,
          'Tanggal Lapor': String(matchedReport.createdAt || '').slice(0, 10),
        },
      });
      return;
    }

    const matchedKta = (db.ktaCards || []).find((c) => {
      const ktaNum = String(c.nomorKta || '').toUpperCase();
      return ktaNum && ktaNum === upper;
    });
    if (matchedKta) {
      res.json({
        valid: true,
        type: 'kta',
        code: matchedKta.nomorKta,
        label: 'KTA Satgas Linmas Terverifikasi Resmi',
        message: 'Kartu Tanda Anggota terdaftar resmi pada Kecamatan Mandalajati.',
        details: {
          'Nomor KTA': matchedKta.nomorKta,
          'Nama Anggota': matchedKta.namaLengkap || '-',
          'Jabatan / Unit': matchedKta.unitTugas || matchedKta.jabatan || 'Satgas Linmas',
          Status: matchedKta.status || 'Aktif',
        },
      });
      return;
    }

    res.status(404).json({
      valid: false,
      message: 'Nomor tiket atau Nomor KTA tidak ditemukan pada database resmi Kecamatan Mandalajati.',
    });
  });

  app.get('/api/reports/track/:ticketNumber', (req, res) => {
    const ip = getClientIp(req);
    const now = Date.now();
    const rate = trackRateStore.get(ip);
    if (!rate || rate.resetAt <= now) {
      pruneStore(trackRateStore);
      trackRateStore.set(ip, { count: 1, resetAt: now + 60 * 1000 });
    } else {
      rate.count += 1;
      if (rate.count > 30) {
        res.status(429).json({
          error: 'Terlalu banyak pencarian tiket dalam satu menit. Silakan coba lagi sebentar.',
        });
        return;
      }
    }
    const ticket = String(req.params.ticketNumber ?? '').trim().toUpperCase();
    const report = db.reports.find((r) => r.ticketNumber.toUpperCase() === ticket);
    if (!report) {
      res.status(404).json({ error: `Tiket dengan nomor "${ticket}" tidak ditemukan.` });
      return;
    }
    res.json({ report: sanitizeReportForTracking(report) });
  });

  // Authenticated Reports List (Role Scoped & Duty/Assignment Scoped for Anggota!)
  app.get('/api/reports', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    let list = db.reports.slice();
    let dutyStatus: AnggotaDutyStatus | undefined;

    if (user.role === 'anggota') {
      if (isLinmasRwUser(user)) {
        // Linmas RW tidak menerima laporan masyarakat secara langsung — HANYA laporan yang didisposisikan oleh Admin Kelurahan wilayahnya
        dutyStatus = {
          isOnDuty: true,
          dutyType: 'Non Shift',
          label: `Linmas${user.rw ? ` RW ${user.rw}` : ' RW'} · Akses Disposisi Kelurahan ${user.kelurahan || ''}`.trim(),
        };
      } else {
        dutyStatus = getAnggotaDutyStatus(user.id);
      }
    }

    list = list.filter((r) => canUserViewReport(user, r));
    if (user.role === 'anggota' && !isLinmasRwUser(user) && dutyStatus && !dutyStatus.isOnDuty && list.length === 0) {
      res.json({ reports: [], dutyStatus });
      return;
    }

    const kelFilter = req.query.kelurahan as string | undefined;
    const urgFilter = req.query.urgensi as string | undefined;
    const tahapFilter = req.query.tahap as string | undefined;

    if (kelFilter && kelFilter !== 'Semua' && user.role !== 'admin_kelurahan') {
      list = list.filter((r) => r.kelurahan === kelFilter);
    }
    if (urgFilter && urgFilter !== 'Semua') {
      list = list.filter((r) => r.urgensi === urgFilter);
    }
    if (tahapFilter && tahapFilter !== 'Semua') {
      list = list.filter((r) => r.tahap === tahapFilter);
    }

    sortReportsByPriority(list);

    const result = list.map((r) => {
      if (user.role === 'super_admin' || user.role === 'cs' || user.role === 'admin_kelurahan') {
        return attachDispositionResponses(r);
      }
      if (user.role === 'anggota') {
        return attachDispositionResponses(sanitizeReportForTracking(r));
      }
      return sanitizeReportForPublic(r);
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ reports: result, dutyStatus });
  });

  // Spam Heuristic Detector for Citizen Reports
  const detectReportSpam = (
    judulStr: string,
    isiStr: string,
    lokasiStr: string,
    userId: string
  ): { isSpam: boolean; reason?: string } => {
    const reasons: string[] = [];
    const combined = `${judulStr} ${isiStr}`.toLowerCase();
    const compactText = combined.replace(/\s+/g, '');

    if (/(.)\1{6,}/.test(compactText)) {
      reasons.push('Pengulangan karakter berlebihan');
    }
    const urlMatches = combined.match(/https?:\/\/|www\./g);
    if (urlMatches && urlMatches.length >= 2) {
      reasons.push('Mengandung banyak tautan mencurigakan');
    }
    const spamKeywords = ['slot gacor', 'judi online', 'maxwin', 'pinjol', 'togel', 'promosi murah', 'klik link'];
    if (spamKeywords.some((kw) => combined.includes(kw))) {
      reasons.push('Terindikasi kata kunci promosi/spam');
    }
    if (judulStr.trim().length < 5 || isiStr.trim().length < 10 || lokasiStr.trim().length < 4) {
      reasons.push('Uraian atau lokasi terlalu singkat/tidak jelas');
    }
    const dayAgo = Date.now() - 24 * 3600 * 1000;
    const isDuplicate = db.reports.some(
      (r) =>
        new Date(r.createdAt).getTime() >= dayAgo &&
        r.userId === userId &&
        r.judul.trim().toLowerCase() === judulStr.trim().toLowerCase() &&
        r.isiLaporan.trim().toLowerCase() === isiStr.trim().toLowerCase()
    );
    if (isDuplicate) {
      reasons.push('Duplikat laporan identik dalam 24 jam terakhir');
    }
    if (reasons.length === 0) return { isSpam: false };
    return { isSpam: true, reason: reasons.join('; ') };
  };

  const getUserDailyReportQuota = (userId: string) => {
    const dateWib = getWibTodayIso();
    const used = db.reports.filter(
      (r) => r.userId === userId && getWibDateIso(r.createdAt) === dateWib
    ).length;
    const remaining = Math.max(0, DAILY_REPORT_LIMIT_PER_ACCOUNT - used);
    return {
      limit: DAILY_REPORT_LIMIT_PER_ACCOUNT,
      used,
      remaining,
      dateWib,
    };
  };

  // Pelapor: Check remaining daily report quota (max 5 reports/day per account in WIB)
  app.get('/api/reports/daily-quota', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    res.json(getUserDailyReportQuota(user.id));
  });

  // Create Report (Pelapor ONLY, Auto-Geolocation & Spam Heuristic Detection)
  app.post('/api/reports', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'pelapor') {
      res.status(403).json({
        error:
          'Super Admin, Admin Kelurahan, dan Anggota Linmas tidak dapat membuat laporan warga.',
      });
      return;
    }
    const {
      namaPelapor,
      isAnonim,
      whatsappNumber,
      judul,
      kelurahan,
      tanggalKejadian,
      jamKejadian,
      jenisLaporan,
      jenisLainnya,
      isiLaporan,
      fotoUrl,
      fotoUrls,
      lokasi,
      latitude,
      longitude,
      urgensi,
    } = req.body ?? {};

    const rawWa = typeof whatsappNumber === 'string' ? whatsappNumber.trim() : '';
    let cleanWa: string | undefined;
    if (rawWa) {
      const normalizedWa = normalizeWaNumber(rawWa);
      if (!/^08\d{8,12}$/.test(normalizedWa)) {
        res.status(400).json({
          error: 'Nomor WhatsApp tidak valid. Gunakan format Indonesia aktif (contoh: 081234567890) atau kosongkan jika tidak ingin update via WhatsApp.',
        });
        return;
      }
      cleanWa = normalizedWa;
    }
    const deviceId = String(req.headers['x-device-id'] ?? user.id);

    // Rate limit: max 5 reports per WIB calendar day per account
    const dailyQuota = getUserDailyReportQuota(user.id);
    if (dailyQuota.used >= DAILY_REPORT_LIMIT_PER_ACCOUNT) {
      res.status(429).json({
        error: `Batas harian tercapai: setiap akun hanya dapat mengirim maksimal ${DAILY_REPORT_LIMIT_PER_ACCOUNT} laporan per hari. Silakan coba lagi besok.`,
        quota: dailyQuota,
      });
      return;
    }

    const hasValidCoordsInput =
      typeof latitude === 'number' &&
      Number.isFinite(latitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      typeof longitude === 'number' &&
      Number.isFinite(longitude) &&
      longitude >= -180 &&
      longitude <= 180;
    const rawLokasiStr = String(lokasi ?? '').trim();

    if (
      !judul ||
      !kelurahan ||
      !tanggalKejadian ||
      !jamKejadian ||
      !jenisLaporan ||
      !isiLaporan ||
      (!rawLokasiStr && !hasValidCoordsInput) ||
      !urgensi
    ) {
      res.status(400).json({
        error:
          'Harap lengkapi seluruh kolom wajib formulir laporan (minimal salah satu metode lokasi: tulis alamat, GPS, atau pilih titik peta).',
      });
      return;
    }

    if (
      String(judul).trim().length > 200 ||
      String(isiLaporan).trim().length > 5000 ||
      rawLokasiStr.length > 400 ||
      String(jenisLainnya ?? '').trim().length > 120 ||
      String(namaPelapor ?? '').trim().length > 120
    ) {
      res.status(400).json({
        error: 'Panjang teks laporan melebihi batas maksimal (Judul maks 200, Lokasi maks 400, Kronologi maks 5.000 karakter).',
      });
      return;
    }

    if (!KELURAHAN_LIST.includes(kelurahan)) {
      res.status(400).json({ error: 'Kelurahan harus salah satu dari 4 kelurahan Kecamatan Mandalajati.' });
      return;
    }

    if (jenisLaporan === 'Lainnya (Sebutkan)' && !String(jenisLainnya ?? '').trim()) {
      res.status(400).json({ error: 'Harap sebutkan jenis laporan pada kolom isian khusus.' });
      return;
    }

    const rawReportPhotos: string[] = [];
    if (Array.isArray(fotoUrls)) {
      for (const item of fotoUrls) {
        if (typeof item === 'string' && item.trim() && !rawReportPhotos.includes(item.trim())) {
          rawReportPhotos.push(item.trim());
        }
      }
    }
    if (typeof fotoUrl === 'string' && fotoUrl.trim() && !rawReportPhotos.includes(fotoUrl.trim())) {
      rawReportPhotos.unshift(fotoUrl.trim());
    }
    if (rawReportPhotos.length === 0) {
      res.status(400).json({ error: 'Foto bukti kejadian wajib dilampirkan minimal 1 foto.' });
      return;
    }
    if (rawReportPhotos.length > 3) {
      res.status(400).json({ error: 'Maksimal 3 foto bukti kejadian yang dapat dilampirkan.' });
      return;
    }
    const cleanReportPhotos: string[] = [];
    for (const rawPhoto of rawReportPhotos) {
      const checkFoto = sanitizeImageUrl(rawPhoto);
      if (!checkFoto.valid) {
        res.status(400).json({ error: 'Format lampiran foto tidak diizinkan (gunakan gambar PNG/JPG/WebP yang valid).' });
        return;
      }
      if (checkFoto.value) {
        cleanReportPhotos.push(checkFoto.value);
      }
    }

    const parsedLat =
      typeof latitude === 'number' && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90
        ? latitude
        : undefined;
    const parsedLng =
      typeof longitude === 'number' && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
        ? longitude
        : undefined;
    const spamCheck = detectReportSpam(String(judul), String(isiLaporan), String(lokasi), user.id);

    const now = new Date();
    const nowIso = now.toISOString();
    const wibYear = getWibDateIso(nowIso).slice(0, 4);
    db.ticketCounter += 1;
    const ticketNumber = `SMJ-${wibYear}-${String(db.ticketCounter).padStart(3, '0')}`;
    const wibTimeParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const defaultJam = `${wibTimeParts.find((p) => p.type === 'hour')?.value || '00'}:${wibTimeParts.find((p) => p.type === 'minute')?.value || '00'}`;
    const cleanJam = String(jamKejadian ?? '').trim() || defaultJam;

    const newReport: Report = {
      id: `rep-${crypto.randomUUID().slice(0, 8)}`,
      ticketNumber,
      userId: user.id,
      namaPelapor: String(namaPelapor ?? user.namaLengkap).trim() || user.namaLengkap,
      isAnonim: Boolean(isAnonim),
      whatsappNumber: cleanWa,
      deviceId,
      judul: String(judul).trim(),
      kelurahan,
      tanggalKejadian: String(tanggalKejadian),
      jamKejadian: cleanJam,
      jenisLaporan: String(jenisLaporan),
      jenisLainnya: jenisLainnya ? String(jenisLainnya).trim() : undefined,
      isiLaporan: String(isiLaporan).trim(),
      fotoUrl: cleanReportPhotos[0],
      fotoUrls: cleanReportPhotos.length > 0 ? cleanReportPhotos : undefined,
      lokasi:
        rawLokasiStr ||
        (parsedLat !== undefined && parsedLng !== undefined
          ? `Titik Koordinat: ${parsedLat}, ${parsedLng} (Kel. ${kelurahan})`
          : ''),
      latitude: parsedLat,
      longitude: parsedLng,
      urgensi,
      tahap: 'Tulis Laporan',
      isSpam: spamCheck.isSpam,
      spamReason: spamCheck.reason,
      progressHistory: [
        {
          id: `prg-${crypto.randomUUID().slice(0, 6)}`,
          tahap: 'Tulis Laporan',
          catatan: 'Laporan resmi diterima oleh sistem LAPOR SiMandja dan diteruskan ke piket Mako.',
          updatedBy: 'Sistem SiMandja',
          updatedByRole: 'sistem',
          timestamp: nowIso,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.reports.unshift(newReport);

    // Otomatis kirim laporan baru ke grup chat kelurahan wilayah kejadian
    if (!newReport.isSpam) {
      postReportToKelurahanGroup(
        newReport,
        `LAPORAN BARU (${newReport.urgensi})`,
        `${newReport.judul}\nJenis: ${newReport.jenisLaporan}\nLokasi: ${newReport.lokasi}\nWaktu: ${newReport.tanggalKejadian} ${newReport.jamKejadian} WIB\nStatus: ${newReport.tahap}`,
        newReport.isAnonim ? 'Pelapor Anonim' : newReport.namaPelapor,
        'pelapor'
      );
    }

    // Notify Super Admin, matching Admin Kelurahan, and on-duty Anggota (termasuk lanjutan Piket Malam ke-2 hingga 07:00 WIB)
    const staffRecipients = db.users.filter((u) => {
      if ((u.status || 'Aktif') !== 'Aktif') return false;
      if (u.role === 'super_admin') return true;
      if (u.role === 'admin_kelurahan' && u.kelurahan === newReport.kelurahan) return true;
      if (u.role === 'anggota' && !newReport.isSpam && canUserViewReport(u, newReport)) return true;
      return false;
    });
    const staffNotifs: ReportNotification[] = [];
    for (const staff of staffRecipients) {
      const n = createReportNotification({
        report: newReport,
        targetUserId: staff.id,
        message: `${newReport.isSpam ? '[Terindikasi Spam] ' : ''}${newReport.urgensi === 'Darurat' ? '[PRIORITAS UTAMA DARURAT] ' : ''}Laporan baru (${newReport.urgensi}) masuk di Kel. ${newReport.kelurahan}: ${newReport.judul}`,
        actorName: newReport.isAnonim ? 'Pelapor Anonim' : newReport.namaPelapor,
        type: newReport.urgensi === 'Darurat' ? 'emergency' : 'new_report',
      });
      staffNotifs.push(n);
    }

    saveDatabase();

    broadcastReportCreatedScoped(newReport);

    const tgCfg = getEffectiveTelegramConfig();
    if (
      tgCfg.enabled &&
      (tgCfg.notifyAllReports || newReport.urgensi === 'Darurat' || newReport.urgensi === 'Tinggi')
    ) {
      const icon = newReport.urgensi === 'Darurat' ? '🚨' : '🆕';
      const firstPhoto =
        newReport.fotoUrl ||
        (Array.isArray(newReport.fotoUrls) && newReport.fotoUrls.length > 0
          ? newReport.fotoUrls[0]
          : undefined);
      void sendTelegramPhotoAlert(
        firstPhoto,
        [
          `${icon} LAPORAN BARU (${newReport.urgensi.toUpperCase()}) — LAPOR SiMandja`,
          `Tiket: ${newReport.ticketNumber}`,
          `Wilayah: Kel. ${newReport.kelurahan}`,
          `Jenis: ${newReport.jenisLaporan}`,
          `Lokasi: ${newReport.lokasi || '-'}`,
          `Pelapor: ${newReport.namaPelapor || 'Warga'}`,
        ].join('\n'),
        buildTelegramReportButtons(newReport)
      );
    }
    for (const n of staffNotifs) {
      broadcastToUser(n.userId, { type: 'notification:created', payload: n });
    }
    notifyReporterWhatsapp(
      newReport,
      'Terima kasih, laporan Anda telah *diterima* dan sedang menunggu verifikasi.'
    );
    if (user.email && user.email.includes('@')) {
      const smtpCfg = getEffectiveSmtpConfig();
      if (smtpCfg.enabled && smtpCfg.configured) {
        const receiptTpl = buildReportReceiptEmailTemplate({
          namaPelapor: newReport.isAnonim ? 'Pelapor Anonim' : newReport.namaPelapor,
          ticketNumber: newReport.ticketNumber,
          judul: newReport.judul,
          kelurahan: newReport.kelurahan,
          jenisLaporan: newReport.jenisLaporan,
          lokasi: newReport.lokasi,
          urgensi: newReport.urgensi,
          status: newReport.tahap,
        });
        void sendEmailViaSmtp({ to: user.email, ...receiptTpl }).catch((err) => {
          console.warn('[SMTP] Gagal mengirim bukti resi email:', err?.message || err);
        });
      }
    }

    res.status(201).json({
      report: sanitizeReportForPublic(newReport),
      quota: getUserDailyReportQuota(user.id),
    });
  });

  // Pelapor: Delete Own Report ONLY Before Verification / Follow-Up ('Tulis Laporan')
  app.delete('/api/reports/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const idx = db.reports.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Laporan tidak ditemukan.' });
      return;
    }
    const report = db.reports[idx];
    if (user.role !== 'pelapor' || report.userId !== user.id) {
      res.status(403).json({
        error: 'Hanya pelapor pemilik laporan yang dapat menghapus laporan ini.',
      });
      return;
    }
    if (report.tahap !== 'Tulis Laporan') {
      res.status(400).json({
        error:
          'Laporan yang sudah masuk tahap verifikasi atau tindak lanjut tidak dapat dihapus.',
      });
      return;
    }

    db.reports.splice(idx, 1);
    db.notifications = db.notifications.filter((n) => n.reportId !== report.id);
    saveDatabase();

    broadcastReportDeletedScoped(report);

    res.json({ ok: true, id: report.id });
  });

  app.patch('/api/reports/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Laporan tidak ditemukan.' });
      return;
    }
    if (user.role !== 'pelapor' || report.userId !== user.id) {
      res.status(403).json({
        error: 'Hanya pelapor pemilik laporan yang dapat mengubah laporan ini.',
      });
      return;
    }
    if (report.tahap !== 'Tulis Laporan') {
      res.status(400).json({
        error:
          'Laporan yang sudah masuk tahap verifikasi atau tindak lanjut tidak dapat diubah.',
      });
      return;
    }

    const { judul, isiLaporan, lokasi, kelurahan, urgensi } = req.body ?? {};
    const nextJudul = typeof judul === 'string' ? judul.trim() : report.judul;
    const nextIsi = typeof isiLaporan === 'string' ? isiLaporan.trim() : report.isiLaporan;
    const nextLokasi = typeof lokasi === 'string' ? lokasi.trim() : report.lokasi;
    const nextKelurahan = typeof kelurahan === 'string' ? kelurahan.trim() : report.kelurahan;
    const nextUrgensi = typeof urgensi === 'string' ? urgensi.trim() : report.urgensi;

    if (!nextJudul || !nextIsi || !nextLokasi) {
      res.status(400).json({
        error: 'Judul, lokasi, dan kronologi laporan tidak boleh kosong.',
      });
      return;
    }
    if (nextJudul.length > 200 || nextIsi.length > 5000 || nextLokasi.length > 400) {
      res.status(400).json({
        error: 'Panjang teks melebihi batas (Judul maks 200, Lokasi maks 400, Kronologi maks 5.000 karakter).',
      });
      return;
    }
    if (!KELURAHAN_LIST.includes(nextKelurahan as Kelurahan)) {
      res.status(400).json({
        error: 'Kelurahan harus salah satu dari 4 kelurahan Kecamatan Mandalajati.',
      });
      return;
    }
    const validUrgensi: Urgensi[] = ['Darurat', 'Tinggi', 'Sedang', 'Rendah'];
    if (!validUrgensi.includes(nextUrgensi as Urgensi)) {
      res.status(400).json({ error: 'Tingkat urgensi tidak valid.' });
      return;
    }

    report.judul = nextJudul;
    report.isiLaporan = nextIsi;
    report.lokasi = nextLokasi;
    report.kelurahan = nextKelurahan as Kelurahan;
    report.urgensi = nextUrgensi as Urgensi;
    report.updatedAt = new Date().toISOString();

    saveDatabase();
    broadcastReportScoped(report);

    res.json({ report });
  });

  // Super Admin & Scoped Admin Kelurahan: Designate (Tunjuk) Anggota + Notify On-Duty / Non-Shift Anggota
  const notifySuperAdminsKelurahanTakeover = (
    actor: StoredUser,
    report: Report,
    actionLabel: string,
    detailText: string
  ): ReportNotification[] => {
    if (actor.role !== 'admin_kelurahan') return [];
    const superAdmins = db.users.filter(
      (u) => u.role === 'super_admin' && (u.status || 'Aktif') === 'Aktif' && u.id !== actor.id
    );
    const kelLabel = actor.kelurahan || report.kelurahan;
    const nowIso = new Date().toISOString();
    const created: ReportNotification[] = [];
    for (const sa of superAdmins) {
      const notif: ReportNotification = {
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        userId: sa.id,
        reportId: report.id,
        ticketNumber: report.ticketNumber,
        judul: report.judul,
        tahap: report.tahap,
        message: `Kel. ${kelLabel} mengambil alih laporan #${report.ticketNumber} (${actionLabel}): ${detailText}`,
        actorName: actor.namaLengkap,
        type: 'progress',
        read: false,
        createdAt: nowIso,
      };
      db.notifications.unshift(notif);
      created.push(notif);
    }
    return created;
  };

  const formatActorRoleLabel = (role?: string) => {
    if (role === 'cs') return 'CS Layanan Pengaduan';
    if (role === 'admin_kelurahan') return 'Admin Kelurahan';
    if (role === 'super_admin') return 'Admin Kecamatan';
    if (role === 'anggota') return 'Petugas Lapangan';
    return 'Petugas';
  };

  const notifyReporterStatusEmail = (
    report: Report,
    opts: {
      status: string;
      catatan: string;
      actor: StoredUser;
      disposisiKe?: string;
      disposisiOleh?: string;
    }
  ) => {
    const reporter = db.users.find((u) => u.id === report.userId);
    const toEmail = String(reporter?.email || '').trim();
    if (!toEmail || !toEmail.includes('@') || toEmail.toLowerCase().endsWith('.local')) return;
    if (!getEffectiveSmtpConfig().enabled) return;
    const tpl = buildReportStatusUpdateEmailTemplate({
      namaPelapor: report.isAnonim ? 'Pelapor Anonim' : report.namaPelapor,
      ticketNumber: report.ticketNumber,
      judul: report.judul,
      kelurahan: report.kelurahan,
      status: opts.status,
      catatan: opts.catatan,
      updatedBy: opts.actor.namaLengkap,
      updatedByRoleLabel: formatActorRoleLabel(opts.actor.role),
      disposisiKe: opts.disposisiKe,
      disposisiOleh: opts.disposisiOleh,
      urgensi: report.urgensi,
    });
    void sendEmailViaSmtp({ to: toEmail, ...tpl }).catch((err) => {
      console.warn('[SMTP] Gagal mengirim email update status laporan:', err?.message || err);
    });
  };

  app.patch('/api/reports/:id/assign', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'cs' && user.role !== 'admin_kelurahan') {
      res.status(403).json({
        error: 'Hanya Super Admin, CS, atau Admin Kelurahan yang berwenang menunjuk anggota penanganan.',
      });
      return;
    }

    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Laporan pengaduan tidak ditemukan.' });
      return;
    }
    if (report.kasusDitutup) {
      res.status(400).json({
        error: 'Kasus laporan ini telah ditutup resmi oleh Super Admin sehingga disposisi tidak dapat diubah.',
      });
      return;
    }
    if (user.role === 'admin_kelurahan' && (!user.kelurahan || report.kelurahan !== user.kelurahan)) {
      res.status(403).json({
        error: user.kelurahan
          ? `Admin Kelurahan ${user.kelurahan} hanya dapat mendisposisikan laporan wilayah ${user.kelurahan}.`
          : 'Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan.',
      });
      return;
    }

    // [16] Hierarchical disposition authority: Admin Kelurahan cannot modify disposition created by higher authority (CS/Superadmin/Admin Kecamatan)
    const hasExistingDisposition = Array.isArray(report.assignedUserIds) && report.assignedUserIds.length > 0;
    const isHigherDisposed =
      hasExistingDisposition &&
      Boolean(report.disposedByRole) &&
      report.disposedByRole !== 'admin_kelurahan';
    if (user.role === 'admin_kelurahan' && isHigherDisposed) {
      res.status(403).json({
        error: 'Disposisi ini ditetapkan oleh pihak Kecamatan/CS/Superadmin sehingga tidak dapat diubah oleh Admin Kelurahan.',
      });
      return;
    }

    const { assignedUserIds } = req.body ?? {};
    const idList = Array.isArray(assignedUserIds)
      ? Array.from(new Set(assignedUserIds.map((v) => String(v))))
      : [];

    const validAnggota = db.users.filter((u) => {
      if (u.role !== 'anggota' || (u.status || 'Aktif') !== 'Aktif' || !idList.includes(u.id)) return false;
      if (user.role === 'admin_kelurahan') {
        const isSameKel = Boolean(u.kelurahan) && u.kelurahan === user.kelurahan;
        const isSameUnit = Boolean(u.unitTugas) && u.unitTugas === user.kelurahan;
        const isSatgasKec = u.unitTugas === 'Satgas Linmas Kecamatan' && !u.kelurahan;
        return Boolean(user.kelurahan) && !isSatgasKec && (isSameKel || isSameUnit);
      }
      return true;
    });

    const nowIso = new Date().toISOString();
    report.assignedUserIds = validAnggota.map((u) => u.id);
    report.assignedNames = validAnggota.map((u) => u.namaLengkap);
    report.assignedBy = validAnggota.length > 0 ? `${user.namaLengkap} (${formatActorRoleLabel(user.role)})` : undefined;
    report.assignedAt = validAnggota.length > 0 ? nowIso : undefined;
    report.disposedByUserId = validAnggota.length > 0 ? user.id : undefined;
    report.disposedByRole = validAnggota.length > 0 ? user.role : undefined;
    report.disposedByName = validAnggota.length > 0 ? user.namaLengkap : undefined;
    report.disposedAt = validAnggota.length > 0 ? nowIso : undefined;
    report.updatedAt = nowIso;

    if (!db.reportDispositionResponses) db.reportDispositionResponses = {};
    if (validAnggota.length === 0) {
      delete db.reportDispositionResponses[report.id];
    } else {
      const existingMap = db.reportDispositionResponses[report.id] || {};
      const nextMap: Record<string, DispositionResponse> = {};
      for (const ag of validAnggota) {
        if (existingMap[ag.id] && existingMap[ag.id].status === 'Diterima') {
          nextMap[ag.id] = existingMap[ag.id];
        }
      }
      // Preserve rejection history for audit visibility in admin view
      for (const [uid, resp] of Object.entries(existingMap)) {
        if (resp.status === 'Ditolak' && !nextMap[uid]) {
          nextMap[uid] = resp;
        }
      }
      if (Object.keys(nextMap).length > 0) {
        db.reportDispositionResponses[report.id] = nextMap;
      } else {
        delete db.reportDispositionResponses[report.id];
      }
    }

    if (validAnggota.length > 0) {
      if (report.tahap === 'Tulis Laporan') {
        report.tahap = 'Proses Verifikasi';
      }
      report.progressHistory.push({
        id: `prg-${crypto.randomUUID().slice(0, 8)}`,
        tahap: report.tahap,
        catatan: `Laporan didisposisikan kepada ${report.assignedNames.join(', ')} oleh ${user.namaLengkap} (${formatActorRoleLabel(user.role)}). Status otomatis: ${report.tahap}.`,
        updatedBy: user.namaLengkap,
        updatedByRole: user.role,
        timestamp: report.updatedAt,
      });
      postReportToKelurahanGroup(
        report,
        'DISPOSISI LAPORAN',
        `Status: ${report.tahap}\nDisposisi kepada: ${report.assignedNames.join(', ')}\nOleh: ${user.namaLengkap}\nLokasi: ${report.lokasi}`,
        user.namaLengkap,
        user.role
      );
    }

    let notifPelapor: ReportNotification | undefined;
    const anggotaNotifs: ReportNotification[] = [];

    if (validAnggota.length > 0) {
      notifPelapor = createReportNotification({
        report,
        message: `Petugas (${report.assignedNames.join(', ')}) telah ditunjuk oleh ${user.namaLengkap} untuk menindaklanjuti laporan Anda.`,
        actorName: user.namaLengkap,
        type: 'assign',
      });

      // Notify every explicitly designated Anggota (Linmas RW, anggota terjadwal piket, maupun disposisi langsung Admin)
      for (const ag of validAnggota) {
        const linmasRw = isLinmasRwUser(ag);
        const duty = getAnggotaDutyStatus(ag.id);
        const dutyLabel = duty.isOnDuty ? duty.dutyType : 'Disposisi Tugas';
        const agNotif = createReportNotification({
          report,
          targetUserId: ag.id,
          message: linmasRw
            ? `Disposisi Admin Kel. ${report.kelurahan} untuk Linmas${ag.rw ? ` RW ${ag.rw}` : ' RW'}: tindak lanjuti tiket ${report.ticketNumber} (${report.lokasi}).`
            : `Disposisi laporan (${dutyLabel}) dari ${user.namaLengkap}: segera tindak lanjuti tiket ${report.ticketNumber} di Kel. ${report.kelurahan} (${report.lokasi}).`,
          actorName: user.namaLengkap,
          type: 'assign',
        });
        anggotaNotifs.push(agNotif);
      }
    }

    recordAuditLog(user, {
      action: 'Disposisi Laporan Pengaduan',
      category: 'laporan',
      targetId: report.id,
      targetLabel: `${report.ticketNumber} (${report.kelurahan})`,
      details:
        validAnggota.length > 0
          ? `Mendisposisikan tiket ${report.ticketNumber} kepada ${report.assignedNames?.join(', ') || '-'}.`
          : `Mengosongkan disposisi petugas pada tiket ${report.ticketNumber}.`,
    });

    const takeoverNotifs = notifySuperAdminsKelurahanTakeover(
      user,
      report,
      'Disposisi Petugas',
      validAnggota.length > 0
        ? `Ditugaskan ke ${report.assignedNames?.join(', ') || '-'}.`
        : 'Mengosongkan disposisi petugas.'
    );

    saveDatabase();

    broadcastReportScoped(report);
    if (notifPelapor) {
      broadcastToUser(report.userId, { type: 'notification:created', payload: notifPelapor });
    }
    for (const agNotif of anggotaNotifs) {
      broadcastToUser(agNotif.userId, { type: 'notification:created', payload: agNotif });
    }
    for (const tkNotif of takeoverNotifs) {
      broadcastToUser(tkNotif.userId, { type: 'notification:created', payload: tkNotif });
    }

    if (validAnggota.length > 0) {
      const tgCfg = getEffectiveTelegramConfig();
      if (tgCfg.enabled && tgCfg.notifyDisposisi) {
        void sendTelegramAlert(
          [
            `📋 DISPOSISI LAPORAN — LAPOR SiMandja`,
            `Tiket: ${report.ticketNumber}`,
            `Urgensi: ${report.urgensi}`,
            `Wilayah: Kel. ${report.kelurahan}`,
            `Petugas: ${report.assignedNames?.join(', ') || '-'}`,
            `Oleh: ${user.namaLengkap}`,
            `Status: ${report.tahap}`,
          ].join('\n'),
          { buttons: buildTelegramReportButtons(report) }
        );
      }
    }

    if (validAnggota.length > 0) {
      notifyReporterStatusEmail(report, {
        status: report.tahap,
        catatan: `Laporan didisposisikan kepada ${report.assignedNames?.join(', ') || '-'} oleh ${user.namaLengkap} (${formatActorRoleLabel(user.role)}).`,
        actor: user,
        disposisiKe: report.assignedNames?.join(', '),
        disposisiOleh: `${user.namaLengkap} (${formatActorRoleLabel(user.role)})`,
      });
    }

    res.json({ report: attachDispositionResponses(report) });
  });

  // Cancel active disposition (Super Admin / scoped Admin Kelurahan)
  app.patch('/api/reports/:id/assign/cancel', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'cs' && user.role !== 'admin_kelurahan') {
      res.status(403).json({
        error: 'Hanya Super Admin, CS, atau Admin Kelurahan yang berwenang membatalkan disposisi.',
      });
      return;
    }

    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Laporan pengaduan tidak ditemukan.' });
      return;
    }
    if (report.kasusDitutup) {
      res.status(400).json({
        error: 'Kasus laporan ini telah ditutup resmi sehingga disposisi tidak dapat dibatalkan.',
      });
      return;
    }
    if (user.role === 'admin_kelurahan' && (!user.kelurahan || report.kelurahan !== user.kelurahan)) {
      res.status(403).json({
        error: user.kelurahan
          ? `Admin Kelurahan ${user.kelurahan} hanya dapat membatalkan disposisi wilayah ${user.kelurahan}.`
          : 'Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan.',
      });
      return;
    }

    // [16] Hierarchical disposition authority: Admin Kelurahan cannot cancel disposition created by CS/Superadmin/Admin Kecamatan
    if (
      user.role === 'admin_kelurahan' &&
      Boolean(report.disposedByRole) &&
      report.disposedByRole !== 'admin_kelurahan'
    ) {
      res.status(403).json({
        error: 'Disposisi ini ditetapkan oleh pihak Kecamatan/CS/Superadmin sehingga tidak dapat dibatalkan oleh Admin Kelurahan.',
      });
      return;
    }

    const prevIds = Array.isArray(report.assignedUserIds) ? report.assignedUserIds.slice() : [];
    const prevNames = Array.isArray(report.assignedNames) ? report.assignedNames.slice() : [];
    if (prevIds.length === 0) {
      res.status(400).json({ error: 'Tidak ada disposisi aktif pada laporan ini untuk dibatalkan.' });
      return;
    }

    const reasonRaw = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';

    report.assignedUserIds = [];
    report.assignedNames = [];
    report.assignedBy = undefined;
    report.assignedAt = undefined;
    report.disposedByUserId = undefined;
    report.disposedByRole = undefined;
    report.disposedByName = undefined;
    report.disposedAt = undefined;
    report.updatedAt = new Date().toISOString();

    if (db.reportDispositionResponses && db.reportDispositionResponses[report.id]) {
      delete db.reportDispositionResponses[report.id];
    }

    report.progressHistory.push({
      id: `prg-${crypto.randomUUID().slice(0, 8)}`,
      tahap: report.tahap,
      catatan: `Disposisi kepada ${prevNames.join(', ') || 'petugas'} dibatalkan oleh ${user.namaLengkap}.${reasonRaw ? ` Alasan: ${reasonRaw}` : ''}`,
      updatedBy: user.namaLengkap,
      updatedByRole: user.role,
      timestamp: report.updatedAt,
    });

    const anggotaNotifs: ReportNotification[] = [];
    for (const uid of prevIds) {
      const agNotif = createReportNotification({
        report,
        targetUserId: uid,
        message: `Disposisi tiket ${report.ticketNumber} (${report.kelurahan}) telah dibatalkan oleh ${user.namaLengkap}.${reasonRaw ? ` Alasan: ${reasonRaw}` : ''}`,
        actorName: user.namaLengkap,
        type: 'assign',
      });
      anggotaNotifs.push(agNotif);
    }

    recordAuditLog(user, {
      action: 'Batalkan Disposisi Laporan',
      category: 'laporan',
      targetId: report.id,
      targetLabel: `${report.ticketNumber} (${report.kelurahan})`,
      details: `Membatalkan disposisi (${prevNames.join(', ') || '-'}) pada tiket ${report.ticketNumber}.${reasonRaw ? ` Alasan: ${reasonRaw}` : ''}`,
    });

    const takeoverNotifs = notifySuperAdminsKelurahanTakeover(
      user,
      report,
      'Pembatalan Disposisi',
      `Membatalkan disposisi (${prevNames.join(', ') || '-'}).${reasonRaw ? ` Alasan: ${reasonRaw}` : ''}`
    );

    saveDatabase();
    broadcastReportScoped(report);
    for (const n of anggotaNotifs) {
      broadcastToUser(n.userId, { type: 'notification:created', payload: n });
    }
    for (const n of takeoverNotifs) {
      broadcastToUser(n.userId, { type: 'notification:created', payload: n });
    }

    postReportToKelurahanGroup(
      report,
      'PEMBATALAN DISPOSISI',
      `Petugas sebelumnya: ${prevNames.join(', ') || '-'}\nOleh: ${user.namaLengkap}${reasonRaw ? `\nAlasan: ${reasonRaw}` : ''}`,
      user.namaLengkap,
      user.role
    );
    const tgCfgCancel = getEffectiveTelegramConfig();
    if (tgCfgCancel.enabled && tgCfgCancel.notifyDisposisi) {
      void sendTelegramAlert(
        [
          `🚫 DISPOSISI DIBATALKAN — LAPOR SiMandja`,
          `Tiket: ${report.ticketNumber}`,
          `Wilayah: Kel. ${report.kelurahan}`,
          `Petugas Sebelumnya: ${prevNames.join(', ') || '-'}`,
          `Oleh: ${user.namaLengkap}`,
          reasonRaw ? `Alasan: ${reasonRaw}` : null,
        ]
          .filter(Boolean)
          .join('\n'),
        { buttons: buildTelegramReportButtons(report) }
      );
    }

    notifyReporterStatusEmail(report, {
      status: report.tahap,
      catatan: `Disposisi sebelumnya (${prevNames.join(', ') || '-'}) dibatalkan oleh ${user.namaLengkap} (${formatActorRoleLabel(user.role)}).${reasonRaw ? ` Alasan: ${reasonRaw}` : ''}`,
      actor: user,
    });

    res.json({ report: attachDispositionResponses(report) });
  });

  // Anggota accept or reject an assigned disposition
  app.patch('/api/reports/:id/assign/respond', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({
        error: 'Hanya anggota yang dapat menerima atau menolak disposisi tugas.',
      });
      return;
    }

    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Laporan pengaduan tidak ditemukan.' });
      return;
    }
    if (report.kasusDitutup) {
      res.status(400).json({ error: 'Kasus laporan ini telah ditutup resmi.' });
      return;
    }
    const isAssigned = Array.isArray(report.assignedUserIds) && report.assignedUserIds.includes(user.id);
    if (!isAssigned) {
      res.status(403).json({
        error: 'Anda tidak termasuk dalam daftar petugas disposisi aktif untuk laporan ini.',
      });
      return;
    }

    const decision = req.body?.decision === 'Diterima' ? 'Diterima' : req.body?.decision === 'Ditolak' ? 'Ditolak' : null;
    if (!decision) {
      res.status(400).json({ error: 'Keputusan harus Diterima atau Ditolak.' });
      return;
    }

    const reasonRaw = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';
    if (decision === 'Ditolak' && reasonRaw.length < 3) {
      res.status(400).json({ error: 'Alasan penolakan disposisi wajib diisi (minimal 3 karakter).' });
      return;
    }

    if (!db.reportDispositionResponses) db.reportDispositionResponses = {};
    if (!db.reportDispositionResponses[report.id]) db.reportDispositionResponses[report.id] = {};

    const isKelurahanMember =
      Boolean(user.unitTugas && user.unitTugas !== 'Satgas Linmas Kecamatan') ||
      Boolean(!user.unitTugas && user.kelurahan);
    const memberKelurahan = isKelurahanMember ? (user.unitTugas || user.kelurahan) : undefined;

    const now = new Date().toISOString();
    const responseEntry: DispositionResponse =
      decision === 'Ditolak'
        ? {
            userId: user.id,
            userName: user.namaLengkap,
            status: 'Ditolak',
            reason: reasonRaw,
            respondedAt: now,
            isKelurahanMember,
            memberKelurahan,
            approvalStatus: 'Menunggu',
          }
        : {
            userId: user.id,
            userName: user.namaLengkap,
            status: 'Diterima',
            reason: reasonRaw || undefined,
            respondedAt: now,
            isKelurahanMember,
            memberKelurahan,
          };
    db.reportDispositionResponses[report.id][user.id] = responseEntry;
    report.updatedAt = now;

    if (decision === 'Ditolak') {
      // Do NOT remove anggota from assignedUserIds yet — wajib disetujui Super Admin (atau Admin Kelurahan jika anggota kelurahan)
      const approverLabel = isKelurahanMember && memberKelurahan
        ? `Admin Kel. ${memberKelurahan} / Super Admin`
        : 'Super Admin';
      report.progressHistory.push({
        id: `prg-${crypto.randomUUID().slice(0, 8)}`,
        tahap: report.tahap,
        catatan: `Pengajuan TOLAK disposisi oleh ${user.namaLengkap} (Menunggu persetujuan ${approverLabel}). Alasan: ${reasonRaw}`,
        updatedBy: user.namaLengkap,
        updatedByRole: user.role,
        timestamp: now,
      });
    } else {
      report.progressHistory.push({
        id: `prg-${crypto.randomUUID().slice(0, 8)}`,
        tahap: report.tahap,
        catatan: `Disposisi DITERIMA oleh ${user.namaLengkap}.${reasonRaw ? ` Catatan: ${reasonRaw}` : ' Siap menindaklanjuti.'}`,
        updatedBy: user.namaLengkap,
        updatedByRole: user.role,
        timestamp: now,
      });
    }

    const adminTargets = db.users.filter((u) => {
      if ((u.status || 'Aktif') !== 'Aktif') return false;
      if (u.role === 'super_admin' || u.role === 'cs') return true;
      if (u.role === 'admin_kelurahan') {
        if (decision === 'Ditolak') {
          return isKelurahanMember && Boolean(memberKelurahan) && u.kelurahan === memberKelurahan;
        }
        return u.kelurahan === report.kelurahan;
      }
      return false;
    });
    const adminNotifs: ReportNotification[] = [];
    for (const adm of adminTargets) {
      const n = createReportNotification({
        report,
        targetUserId: adm.id,
        message:
          decision === 'Ditolak'
            ? `${user.namaLengkap} mengajukan PENOLAKAN disposisi tiket ${report.ticketNumber} (${report.kelurahan}) dan menunggu persetujuan Anda. Alasan: ${reasonRaw}`
            : `${user.namaLengkap} MENERIMA disposisi tiket ${report.ticketNumber} (${report.kelurahan}).${reasonRaw ? ` Catatan: ${reasonRaw}` : ''}`,
        actorName: user.namaLengkap,
        type: 'assign',
      });
      adminNotifs.push(n);
    }

    recordAuditLog(user, {
      action: decision === 'Ditolak' ? 'Ajukan Tolak Disposisi' : 'Terima Disposisi Tugas',
      category: 'laporan',
      targetId: report.id,
      targetLabel: `${report.ticketNumber} (${report.kelurahan})`,
      details:
        decision === 'Ditolak'
          ? `Mengajukan penolakan disposisi tiket ${report.ticketNumber} (menunggu persetujuan). Alasan: ${reasonRaw}`
          : `Menerima disposisi tiket ${report.ticketNumber}.${reasonRaw ? ` Catatan: ${reasonRaw}` : ''}`,
    });

    saveDatabase();
    broadcastReportScoped(report);
    for (const n of adminNotifs) {
      broadcastToUser(n.userId, { type: 'notification:created', payload: n });
    }

    const tgCfgResp = getEffectiveTelegramConfig();
    if (tgCfgResp.enabled && tgCfgResp.notifyDisposisi) {
      void sendTelegramAlert(
        [
          decision === 'Ditolak'
            ? `⚠️ PENGAJUAN TOLAK DISPOSISI — LAPOR SiMandja`
            : `✅ DISPOSISI DITERIMA — LAPOR SiMandja`,
          `Tiket: ${report.ticketNumber}`,
          `Wilayah: Kel. ${report.kelurahan}`,
          `Petugas: ${user.namaLengkap}`,
          decision === 'Ditolak' ? `Status: Menunggu Persetujuan Atasan` : `Status: Diterima & Siap Jalan`,
          reasonRaw ? `${decision === 'Ditolak' ? 'Alasan' : 'Catatan'}: ${reasonRaw}` : null,
        ]
          .filter(Boolean)
          .join('\n'),
        { buttons: buildTelegramReportButtons(report) }
      );
    }

    res.json({ report: attachDispositionResponses(report), response: responseEntry });
  });

  // Super Admin or scoped Admin Kelurahan approve/reject an anggota's disposition rejection request
  app.patch('/api/reports/:id/assign/reject-decision', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'cs' && user.role !== 'admin_kelurahan') {
      res.status(403).json({
        error: 'Hanya Super Admin, CS, atau Admin Kelurahan yang berwenang memproses pengajuan tolak disposisi.',
      });
      return;
    }

    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Laporan pengaduan tidak ditemukan.' });
      return;
    }
    if (report.kasusDitutup) {
      res.status(400).json({ error: 'Kasus laporan ini telah ditutup resmi.' });
      return;
    }

    const anggotaUserId = typeof req.body?.anggotaUserId === 'string' ? req.body.anggotaUserId.trim() : '';
    const decision = req.body?.decision === 'Setujui' ? 'Setujui' : req.body?.decision === 'Tolak' ? 'Tolak' : null;
    const noteRaw = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : '';

    if (!anggotaUserId || !decision) {
      res.status(400).json({ error: 'ID anggota dan keputusan (Setujui / Tolak) wajib diisi.' });
      return;
    }

    const existingMap = db.reportDispositionResponses?.[report.id];
    const existingResp = existingMap?.[anggotaUserId];
    if (!existingResp || existingResp.status !== 'Ditolak') {
      res.status(404).json({ error: 'Pengajuan penolakan disposisi dari anggota tersebut tidak ditemukan.' });
      return;
    }
    if (existingResp.approvalStatus && existingResp.approvalStatus !== 'Menunggu') {
      res.status(400).json({ error: `Pengajuan penolakan ini sudah diproses (${existingResp.approvalStatus}).` });
      return;
    }

    const targetAnggota = db.users.find((u) => u.id === anggotaUserId);
    const targetIsKel =
      existingResp.isKelurahanMember !== undefined
        ? existingResp.isKelurahanMember
        : Boolean(
            (targetAnggota?.unitTugas && targetAnggota.unitTugas !== 'Satgas Linmas Kecamatan') ||
              (!targetAnggota?.unitTugas && targetAnggota?.kelurahan)
          );
    const targetKelurahan =
      existingResp.memberKelurahan ||
      (targetIsKel ? targetAnggota?.unitTugas || targetAnggota?.kelurahan : undefined);

    if (user.role === 'admin_kelurahan') {
      if (!user.kelurahan || report.kelurahan !== user.kelurahan) {
        res.status(403).json({
          error: user.kelurahan
            ? `Admin Kelurahan ${user.kelurahan} hanya dapat memproses laporan wilayah ${user.kelurahan}.`
            : 'Wilayah kelurahan akun Anda belum ditetapkan.',
        });
        return;
      }
      if (!targetIsKel || targetKelurahan !== user.kelurahan) {
        res.status(403).json({
          error: 'Penolakan disposisi dari anggota Satgas Linmas Kecamatan hanya dapat disetujui oleh Super Admin.',
        });
        return;
      }
    }

    const now = new Date().toISOString();
    existingResp.approvalStatus = decision === 'Setujui' ? 'Disetujui' : 'Ditolak';
    existingResp.approvedBy = user.namaLengkap;
    existingResp.approvedAt = now;
    existingResp.approvalNote = noteRaw || undefined;
    report.updatedAt = now;

    if (decision === 'Setujui') {
      report.assignedUserIds = (report.assignedUserIds || []).filter((id) => id !== anggotaUserId);
      report.assignedNames = (report.assignedNames || []).filter((name) => name !== existingResp.userName);
      if (report.assignedUserIds.length === 0) {
        report.assignedBy = undefined;
        report.assignedAt = undefined;
      }
      report.progressHistory.push({
        id: `prg-${crypto.randomUUID().slice(0, 8)}`,
        tahap: report.tahap,
        catatan: `Penolakan disposisi ${existingResp.userName} DISETUJUI oleh ${user.namaLengkap}. Status disposisi dilepas.${noteRaw ? ` Catatan: ${noteRaw}` : ''}`,
        updatedBy: user.namaLengkap,
        updatedByRole: user.role,
        timestamp: now,
      });
    } else {
      report.progressHistory.push({
        id: `prg-${crypto.randomUUID().slice(0, 8)}`,
        tahap: report.tahap,
        catatan: `Pengajuan tolak disposisi ${existingResp.userName} DITOLAK oleh ${user.namaLengkap}. Petugas tetap ditugaskan.${noteRaw ? ` Catatan: ${noteRaw}` : ''}`,
        updatedBy: user.namaLengkap,
        updatedByRole: user.role,
        timestamp: now,
      });
    }

    const anggotaNotif = createReportNotification({
      report,
      targetUserId: anggotaUserId,
      message:
        decision === 'Setujui'
          ? `Pengajuan tolak disposisi tiket ${report.ticketNumber} DISETUJUI oleh ${user.namaLengkap}. Tugas telah dilepas dari akun Anda.${noteRaw ? ` Catatan: ${noteRaw}` : ''}`
          : `Pengajuan tolak disposisi tiket ${report.ticketNumber} DITOLAK oleh ${user.namaLengkap}. Status disposisi tetap AKTIF.${noteRaw ? ` Catatan: ${noteRaw}` : ''}`,
      actorName: user.namaLengkap,
      type: 'assign',
    });

    recordAuditLog(user, {
      action:
        decision === 'Setujui'
          ? 'Setujui Tolak Disposisi Anggota'
          : 'Tolak Pengajuan Tolak Disposisi',
      category: 'laporan',
      targetId: report.id,
      targetLabel: `${report.ticketNumber} (${report.kelurahan})`,
      details:
        decision === 'Setujui'
          ? `Menyetujui pelepasan disposisi ${existingResp.userName} pada tiket ${report.ticketNumber}.${noteRaw ? ` Catatan: ${noteRaw}` : ''}`
          : `Menolak pengajuan tolak disposisi ${existingResp.userName} (tetap ditugaskan).${noteRaw ? ` Catatan: ${noteRaw}` : ''}`,
    });

    const takeoverNotifs = notifySuperAdminsKelurahanTakeover(
      user,
      report,
      decision === 'Setujui' ? 'Setujui Tolak Disposisi' : 'Tolak Pengajuan Tolak Disposisi',
      `${existingResp.userName}: ${decision === 'Setujui' ? 'Disposisi dilepas' : 'Tetap ditugaskan'}.${noteRaw ? ` Catatan: ${noteRaw}` : ''}`
    );

    saveDatabase();
    broadcastReportScoped(report);
    broadcastToUser(anggotaNotif.userId, { type: 'notification:created', payload: anggotaNotif });
    for (const n of takeoverNotifs) {
      broadcastToUser(n.userId, { type: 'notification:created', payload: n });
    }

    postReportToKelurahanGroup(
      report,
      decision === 'Setujui' ? 'TOLAK DISPOSISI DISETUJUI' : 'PENGAJUAN TOLAK DITOLAK',
      `Petugas: ${existingResp.userName}\nDiputuskan oleh: ${user.namaLengkap}\nStatus: ${decision === 'Setujui' ? 'Disposisi dilepas' : 'Tetap ditugaskan'}${noteRaw ? `\nCatatan: ${noteRaw}` : ''}`,
      user.namaLengkap,
      user.role
    );
    const tgCfgDec = getEffectiveTelegramConfig();
    if (tgCfgDec.enabled && tgCfgDec.notifyDisposisi) {
      void sendTelegramAlert(
        [
          decision === 'Setujui'
            ? `↩️ TOLAK DISPOSISI DISETUJUI — LAPOR SiMandja`
            : `🔒 PENGAJUAN TOLAK DITOLAK — LAPOR SiMandja`,
          `Tiket: ${report.ticketNumber}`,
          `Wilayah: Kel. ${report.kelurahan}`,
          `Petugas: ${existingResp.userName}`,
          `Diputuskan: ${user.namaLengkap}`,
          `Hasil: ${decision === 'Setujui' ? 'Disposisi dilepas' : 'Tetap ditugaskan'}`,
          noteRaw ? `Catatan: ${noteRaw}` : null,
        ]
          .filter(Boolean)
          .join('\n'),
        { buttons: buildTelegramReportButtons(report) }
      );
    }

    res.json({ report: attachDispositionResponses(report), response: existingResp });
  });

  // Disposition response KPI summary (Super Admin / scoped Admin Kelurahan)
  app.get('/api/reports/disposition-stats', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'cs' && user.role !== 'admin_kelurahan') {
      res.status(403).json({ error: 'Akses khusus Super Admin, CS, atau Admin Kelurahan.' });
      return;
    }
    const scopedReports = db.reports.filter((r) =>
      user.role === 'super_admin' || user.role === 'cs' ? true : Boolean(user.kelurahan) && r.kelurahan === user.kelurahan
    );
    let totalDiterima = 0;
    let totalMenungguApprovalTolak = 0;
    let totalTolakDisetujui = 0;
    let totalTolakDitolak = 0;
    let totalMenungguKonfirmasi = 0;
    const byOfficer: Record<
      string,
      { userId: string; userName: string; diterima: number; ajukanTolak: number; tolakDisetujui: number; menungguKonfirmasi: number }
    > = {};

    const ensureOfficer = (uid: string, name?: string) => {
      if (!byOfficer[uid]) {
        const u = db.users.find((x) => x.id === uid);
        byOfficer[uid] = {
          userId: uid,
          userName: name || u?.namaLengkap || uid,
          diterima: 0,
          ajukanTolak: 0,
          tolakDisetujui: 0,
          menungguKonfirmasi: 0,
        };
      }
      return byOfficer[uid];
    };

    for (const r of scopedReports) {
      const respMap = db.reportDispositionResponses?.[r.id] || {};
      for (const resp of Object.values(respMap)) {
        const row = ensureOfficer(resp.userId, resp.userName);
        if (resp.status === 'Diterima') {
          totalDiterima++;
          row.diterima++;
        } else if (resp.status === 'Ditolak') {
          row.ajukanTolak++;
          if (!resp.approvalStatus || resp.approvalStatus === 'Menunggu') {
            totalMenungguApprovalTolak++;
          } else if (resp.approvalStatus === 'Disetujui') {
            totalTolakDisetujui++;
            row.tolakDisetujui++;
          } else if (resp.approvalStatus === 'Ditolak') {
            totalTolakDitolak++;
          }
        }
      }
      if (!r.kasusDitutup && r.tahap !== 'Selesai' && Array.isArray(r.assignedUserIds)) {
        for (const uid of r.assignedUserIds) {
          if (!respMap[uid]) {
            totalMenungguKonfirmasi++;
            ensureOfficer(uid).menungguKonfirmasi++;
          }
        }
      }
    }

    res.json({
      summary: {
        totalDiterima,
        totalMenungguApprovalTolak,
        totalTolakDisetujui,
        totalTolakDitolak,
        totalMenungguKonfirmasi,
      },
      officers: Object.values(byOfficer).sort(
        (a, b) => b.diterima + b.ajukanTolak + b.menungguKonfirmasi - (a.diterima + a.ajukanTolak + a.menungguKonfirmasi)
      ),
    });
  });

  // Update Report Progress (Admin / Designated On-Duty Anggota)
  app.post('/api/reports/:id/progress', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'cs', 'admin_kelurahan', 'anggota'].includes(user.role)) {
      res.status(403).json({ error: 'Anda tidak memiliki hak akses untuk memperbarui progres laporan.' });
      return;
    }

    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Laporan tidak ditemukan.' });
      return;
    }

    if (report.kasusDitutup) {
      res.status(400).json({
        error: 'Kasus laporan ini telah ditutup resmi oleh Super Admin sehingga progres tidak dapat diubah lagi.',
      });
      return;
    }

    if (user.role === 'admin_kelurahan') {
      if (!user.kelurahan || report.kelurahan !== user.kelurahan) {
        res.status(403).json({
          error: user.kelurahan
            ? `Admin Kelurahan ${user.kelurahan} hanya dapat memproses laporan di wilayah ${user.kelurahan}.`
            : 'Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan.',
        });
        return;
      }
      // [16] Admin Kelurahan may only update stage if Admin Kelurahan created the disposition on this ticket
      const hasDisposer = Boolean(report.disposedByRole);
      if (hasDisposer && report.disposedByRole !== 'admin_kelurahan') {
        res.status(403).json({
          error: 'Tahapan laporan ini hanya dapat diubah oleh petugas penerima disposisi atau pihak Kecamatan/CS/Superadmin.',
        });
        return;
      }
    }

    if (user.role === 'anggota') {
      const isExplicitlyAssigned =
        Array.isArray(report.assignedUserIds) && report.assignedUserIds.includes(user.id);
      if (!isExplicitlyAssigned) {
        res.status(403).json({
          error: 'Laporan ini belum didisposisikan oleh Admin untuk ditangani oleh akun Anda.',
        });
        return;
      }
      if (report.isSpam) {
        res.status(400).json({
          error: 'Laporan yang ditandai spam tidak dapat diperbarui oleh anggota.',
        });
        return;
      }
      if (report.tahap === 'Selesai') {
        res.status(400).json({
          error: 'Laporan yang sudah berstatus Selesai tidak dapat dibuka kembali oleh anggota.',
        });
        return;
      }
    }

    const { tahap, catatan, fotoUrl } = req.body ?? {};
    const validTahap: TahapLaporan[] = [
      'Tulis Laporan',
      'Proses Verifikasi',
      'Tindak Lanjut',
      'Beri Tanggapan',
      'Selesai',
    ];
    const nextTahap: TahapLaporan = validTahap.includes(tahap) ? tahap : report.tahap;
    const currentIdx = validTahap.indexOf(report.tahap);
    const nextIdx = validTahap.indexOf(nextTahap);
    if (currentIdx !== -1 && nextIdx !== -1 && nextIdx < currentIdx) {
      res.status(400).json({
        error: `Status laporan tidak dapat dikembalikan dari "${report.tahap}" ke "${nextTahap}".`,
      });
      return;
    }

    if (!catatan || String(catatan).trim().length < 3) {
      res.status(400).json({ error: 'Catatan perkembangan lapangan wajib diisi.' });
      return;
    }
    if (String(catatan).trim().length > 2000) {
      res.status(400).json({ error: 'Catatan perkembangan lapangan maksimal 2.000 karakter.' });
      return;
    }

    const checkFoto = sanitizeImageUrl(fotoUrl);
    if (!checkFoto.valid) {
      res.status(400).json({ error: 'Format lampiran foto tidak diizinkan (gunakan gambar PNG/JPG/WebP yang valid).' });
      return;
    }

    const nowIso = new Date().toISOString();
    const progressItem: ReportProgress = {
      id: `prg-${crypto.randomUUID().slice(0, 8)}`,
      tahap: nextTahap,
      catatan: String(catatan).trim(),
      updatedBy: user.namaLengkap,
      updatedByRole: user.role,
      fotoUrl: checkFoto.value,
      timestamp: nowIso,
    };

    report.tahap = nextTahap;
    report.updatedAt = nowIso;
    report.progressHistory.push(progressItem);

    // Otomatis kirim follow-up laporan ke grup chat kelurahan wilayah terkait
    postReportToKelurahanGroup(
      report,
      `FOLLOW-UP · ${nextTahap}`,
      `${progressItem.catatan}\nOleh: ${user.namaLengkap}\nLokasi: ${report.lokasi}`,
      user.namaLengkap,
      user.role
    );

    const notif = createReportNotification({
      report,
      message: `Tahap diperbarui ke "${nextTahap}": ${progressItem.catatan}`,
      actorName: user.namaLengkap,
      type: 'progress',
    });

    // Notify on-duty/non-shift anggota when Admin disposes ('Tindak Lanjut')
    const dispatchAnggotaNotifs: ReportNotification[] = [];
    if (
      (user.role === 'super_admin' || user.role === 'admin_kelurahan') &&
      nextTahap === 'Tindak Lanjut'
    ) {
      let targetAnggotaIds = Array.isArray(report.assignedUserIds)
        ? report.assignedUserIds.slice()
        : [];

      // If not explicitly assigned yet, auto-notify on-duty anggota in matching unit/kelurahan (and include kecamatan on-duty if super_admin)
      const candidateUsers =
        targetAnggotaIds.length > 0
          ? db.users.filter(
              (u) => u.role === 'anggota' && (u.status || 'Aktif') === 'Aktif' && targetAnggotaIds.includes(u.id)
            )
          : db.users.filter((u) => {
              if (u.role !== 'anggota' || (u.status || 'Aktif') !== 'Aktif') return false;
              const unit = u.unitTugas || u.kelurahan || 'Satgas Linmas Kecamatan';
              if (user.role === 'admin_kelurahan') {
                return Boolean(user.kelurahan) && unit === user.kelurahan;
              }
              return unit === report.kelurahan || unit === 'Satgas Linmas Kecamatan';
            });

      for (const ag of candidateUsers) {
        const duty = getAnggotaDutyStatus(ag.id);
        if (targetAnggotaIds.length > 0 || duty.isOnDuty) {
          if (targetAnggotaIds.length === 0) {
            if (!report.assignedUserIds) report.assignedUserIds = [];
            if (!report.assignedNames) report.assignedNames = [];
            if (!report.assignedUserIds.includes(ag.id)) {
              report.assignedUserIds.push(ag.id);
              report.assignedNames.push(ag.namaLengkap);
            }
          }
          const agNotif = createReportNotification({
            report,
            targetUserId: ag.id,
            message: `Disposisi Tindak Lanjut (${duty.isOnDuty ? duty.dutyType : 'Disposisi Tugas'}): ${progressItem.catatan}`,
            actorName: user.namaLengkap,
            type: 'assign',
          });
          dispatchAnggotaNotifs.push(agNotif);
        }
      }
    }

    if (user.role === 'super_admin' || user.role === 'admin_kelurahan') {
      recordAuditLog(user, {
        action: `Update Status -> ${nextTahap}`,
        category: 'laporan',
        targetId: report.id,
        targetLabel: report.ticketNumber,
        details: `${report.ticketNumber} (${report.kelurahan}): ${progressItem.catatan.slice(0, 220)}`,
      });
    }

    const takeoverNotifs = notifySuperAdminsKelurahanTakeover(
      user,
      report,
      `Update Status → ${nextTahap}`,
      progressItem.catatan.slice(0, 180)
    );

    saveDatabase();

    broadcastReportScoped(report);
    broadcastToUser(report.userId, { type: 'notification:created', payload: notif });
    notifyReporterWhatsapp(
      report,
      'Ada *pembaruan status* pada laporan Anda.',
      typeof catatan === 'string' ? catatan : undefined
    );
    notifyReporterStatusEmail(report, {
      status: report.tahap,
      catatan: typeof catatan === 'string' && catatan.trim() ? catatan.trim() : `Status laporan diperbarui menjadi ${report.tahap}.`,
      actor: user,
      disposisiKe: report.assignedNames?.length ? report.assignedNames.join(', ') : undefined,
      disposisiOleh: report.assignedBy,
    });
    for (const agNotif of dispatchAnggotaNotifs) {
      broadcastToUser(agNotif.userId, { type: 'notification:created', payload: agNotif });
    }
    for (const tkNotif of takeoverNotifs) {
      broadcastToUser(tkNotif.userId, { type: 'notification:created', payload: tkNotif });
    }

    res.json({
      report:
        user.role === 'super_admin' || user.role === 'admin_kelurahan'
          ? report
          : user.role === 'anggota'
            ? sanitizeReportForTracking(report)
            : sanitizeReportForPublic(report),
    });
  });

  // Notifications (only unseen/unread notifications are returned; clicking/reading permanently deletes them)
  app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
    const list = db.notifications
      .filter((n) => n.userId === req.currentUser!.id && !n.read)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json({ notifications: list, unreadCount: list.length });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
    const idx = db.notifications.findIndex(
      (n) => n.id === req.params.id && n.userId === req.currentUser!.id
    );
    if (idx === -1) {
      res.status(404).json({ error: 'Notifikasi tidak ditemukan.' });
      return;
    }
    const [removed] = db.notifications.splice(idx, 1);
    saveDatabase();
    res.json({ notification: removed, deleted: true });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    const before = db.notifications.length;
    db.notifications = db.notifications.filter((n) => n.userId !== req.currentUser!.id);
    if (db.notifications.length !== before) saveDatabase();
    res.json({ ok: true, deletedCount: before - db.notifications.length });
  });

  app.post('/api/notifications/read-batch', requireAuth, (req: AuthedRequest, res) => {
    const ids = Array.isArray(req.body?.ids)
      ? (req.body.ids as unknown[]).map((x) => String(x)).filter(Boolean)
      : [];
    if (ids.length === 0) {
      res.json({ ok: true, count: 0 });
      return;
    }
    const idSet = new Set(ids);
    const before = db.notifications.length;
    db.notifications = db.notifications.filter(
      (n) => !(n.userId === req.currentUser!.id && idSet.has(n.id))
    );
    const count = before - db.notifications.length;
    if (count > 0) saveDatabase();
    res.json({ ok: true, count });
  });

  // Report Reviews (Pelapor writes review ONLY when tahap === 'Selesai'; Super Admin replies until case closed)
  app.post('/api/reports/:id/reviews', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Laporan tidak ditemukan.' });
      return;
    }
    if (report.userId !== user.id) {
      res.status(403).json({
        error: 'Hanya pelapor pemilik laporan yang dapat memberikan ulasan pada tiket ini.',
      });
      return;
    }
    if (report.tahap !== 'Selesai') {
      res.status(400).json({
        error: 'Ulasan hanya dapat diberikan setelah status laporan mencapai tahap Selesai.',
      });
      return;
    }
    if (report.kasusDitutup) {
      res.status(400).json({
        error: 'Kasus laporan ini telah ditutup oleh Super Admin sehingga ulasan baru tidak dapat ditambahkan.',
      });
      return;
    }

    const { rating, komentar } = req.body ?? {};
    if (!komentar || String(komentar).trim().length < 3) {
      res.status(400).json({ error: 'Isi ulasan wajib diisi minimal 3 karakter.' });
      return;
    }
    if (String(komentar).trim().length > 1500) {
      res.status(400).json({ error: 'Isi ulasan maksimal 1.500 karakter.' });
      return;
    }

    const parsedRating =
      typeof rating === 'number' && rating >= 1 && rating <= 5 ? Math.round(rating) : undefined;

    if (!Array.isArray(report.reviews)) report.reviews = [];
    const review: ReportReview = {
      id: `rev-${crypto.randomUUID().slice(0, 8)}`,
      authorRole: 'pelapor',
      authorName: user.namaLengkap,
      rating: parsedRating,
      komentar: String(komentar).trim(),
      createdAt: new Date().toISOString(),
    };
    report.reviews.push(review);
    report.updatedAt = review.createdAt;

    const superAdmins = db.users.filter((u) => u.role === 'super_admin');
    const adminReviewNotifs: ReportNotification[] = [];
    for (const sa of superAdmins) {
      const n = createReportNotification({
        report,
        targetUserId: sa.id,
        message: `Ulasan baru dari pelapor (${parsedRating ? `${parsedRating}/5` : 'Tanggapan'}): "${review.komentar}"`,
        actorName: report.isAnonim ? 'Pelapor Anonim' : user.namaLengkap,
        type: 'new_review',
      });
      adminReviewNotifs.push(n);
    }

    saveDatabase();

    const sanitized = sanitizeReportForPublic(report);
    broadcastReportScoped(report);
    broadcastToRoles(['super_admin'], { type: 'report:review_added', payload: sanitized });
    for (const n of adminReviewNotifs) {
      broadcastToUser(n.userId, { type: 'notification:created', payload: n });
    }

    const tgCfg = getEffectiveTelegramConfig();
    if (tgCfg.enabled && tgCfg.notifyReviews) {
      const stars =
        typeof review.rating === 'number' && review.rating >= 1 && review.rating <= 5
          ? '⭐'.repeat(Math.round(review.rating)) + ` (${review.rating}/5)`
          : 'Tanpa bintang';
      void sendTelegramAlert(
        [
          `💬 ULASAN & RATING WARGA — LAPOR SiMandja`,
          `Tiket: ${report.ticketNumber}`,
          `Wilayah: Kel. ${report.kelurahan}`,
          `Rating: ${stars}`,
          `Oleh: ${review.authorName || 'Warga'}`,
          review.komentar ? `Komentar: "${review.komentar.slice(0, 300)}"` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        { buttons: buildTelegramReportButtons(report) }
      );
    }

    res.status(201).json({ report: sanitized, review });
  });

  app.post('/api/reports/:id/reviews/reply', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'cs') {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan yang dapat membalas ulasan pelapor dan menutup kasus.',
      });
      return;
    }

    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Laporan tidak ditemukan.' });
      return;
    }
    if (report.kasusDitutup) {
      res.status(400).json({ error: 'Kasus laporan ini sudah ditutup.' });
      return;
    }

    const { komentar, tutupKasus } = req.body ?? {};
    if (!komentar || String(komentar).trim().length < 3) {
      res.status(400).json({ error: 'Balasan Super Admin wajib diisi minimal 3 karakter.' });
      return;
    }

    const nowIso = new Date().toISOString();
    if (!Array.isArray(report.reviews)) report.reviews = [];
    const reply: ReportReview = {
      id: `rev-${crypto.randomUUID().slice(0, 8)}`,
      authorRole: 'super_admin',
      authorName: user.namaLengkap,
      komentar: String(komentar).trim(),
      createdAt: nowIso,
    };
    report.reviews.push(reply);
    report.updatedAt = nowIso;

    const shouldClose = Boolean(tutupKasus);
    if (shouldClose) {
      report.kasusDitutup = true;
      report.kasusDitutupAt = nowIso;
      report.kasusDitutupOleh = user.namaLengkap;
      if (report.tahap !== 'Selesai') {
        report.tahap = 'Selesai';
        report.progressHistory.push({
          id: `prg-${crypto.randomUUID().slice(0, 8)}`,
          tahap: 'Selesai',
          catatan: `Kasus ditutup oleh Super Admin: ${reply.komentar}`,
          updatedBy: user.namaLengkap,
          updatedByRole: user.role,
          timestamp: nowIso,
        });
      }
    }

    const notif = createReportNotification({
      report,
      message: shouldClose
        ? `Super Admin membalas ulasan & menutup kasus: "${reply.komentar}"`
        : `Super Admin membalas ulasan Anda: "${reply.komentar}"`,
      actorName: user.namaLengkap,
      type: shouldClose ? 'case_closed' : 'review_reply',
    });

    saveDatabase();

    broadcastReportScoped(report);
    broadcastToUser(report.userId, { type: 'notification:created', payload: notif });

    res.json({ report, reply });
  });

  app.patch('/api/reports/:id/close', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'cs') {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan yang berwenang menutup kasus pengaduan.',
      });
      return;
    }
    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Laporan tidak ditemukan.' });
      return;
    }
    if (report.kasusDitutup) {
      res.json({ report });
      return;
    }

    const nowIso = new Date().toISOString();
    const { catatan } = req.body ?? {};
    const closingNote =
      typeof catatan === 'string' && catatan.trim()
        ? catatan.trim()
        : 'Kasus pengaduan telah selesai dan ditutup resmi oleh Super Admin Kecamatan Mandalajati.';

    report.kasusDitutup = true;
    report.kasusDitutupAt = nowIso;
    report.kasusDitutupOleh = user.namaLengkap;
    report.updatedAt = nowIso;
    if (report.tahap !== 'Selesai') {
      report.tahap = 'Selesai';
      report.progressHistory.push({
        id: `prg-${crypto.randomUUID().slice(0, 8)}`,
        tahap: 'Selesai',
        catatan: closingNote,
        updatedBy: user.namaLengkap,
        updatedByRole: user.role,
        timestamp: nowIso,
      });
    }

    const notif = createReportNotification({
      report,
      message: `Kasus laporan telah ditutup oleh Super Admin: ${closingNote}`,
      actorName: user.namaLengkap,
      type: 'case_closed',
    });

    recordAuditLog(user, {
      action: 'Tutup Kasus Laporan',
      category: 'laporan',
      targetId: report.id,
      targetLabel: report.ticketNumber,
      details: `Menutup tiket ${report.ticketNumber} (${report.kelurahan}): ${closingNote.slice(0, 200)}`,
    });

    saveDatabase();
    broadcastReportScoped(report);
    broadcastToUser(report.userId, { type: 'notification:created', payload: notif });
    notifyReporterWhatsapp(
      report,
      'Laporan Anda telah *selesai dan ditutup*. Terima kasih atas partisipasi Anda.'
    );
    notifyReporterStatusEmail(report, {
      status: 'Selesai & Ditutup',
      catatan: closingNote,
      actor: user,
      disposisiKe: report.assignedNames?.length ? report.assignedNames.join(', ') : undefined,
      disposisiOleh: report.assignedBy,
    });

    res.json({ report });
  });

  // Admin Kecamatan / Kelurahan: Mark or Unmark Report as Spam
  app.patch('/api/reports/:id/spam', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'cs' && user.role !== 'admin_kelurahan') {
      res.status(403).json({ error: 'Hanya Admin Kecamatan atau Admin Kelurahan yang dapat mengelola filter spam.' });
      return;
    }
    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Laporan tidak ditemukan.' });
      return;
    }
    if (user.role === 'admin_kelurahan' && (!user.kelurahan || report.kelurahan !== user.kelurahan)) {
      res.status(403).json({
        error: user.kelurahan
          ? `Admin Kelurahan ${user.kelurahan} hanya dapat memfilter laporan wilayah ${user.kelurahan}.`
          : 'Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan.',
      });
      return;
    }
    const { isSpam, spamReason, reason } = req.body ?? {};
    const nextSpam = Boolean(isSpam);
    report.isSpam = nextSpam;
    report.spamReason = nextSpam
      ? String(spamReason || reason || 'Ditandai sebagai spam oleh admin').trim().slice(0, 300)
      : undefined;
    report.updatedAt = new Date().toISOString();
    recordAuditLog(user, {
      action: nextSpam ? 'Tandai Laporan sebagai Spam' : 'Pulihkan Laporan dari Spam',
      category: 'laporan',
      targetId: report.id,
      targetLabel: `${report.ticketNumber} (${report.kelurahan})`,
      details: nextSpam
        ? `Menandai tiket ${report.ticketNumber} sebagai spam (${report.spamReason}).`
        : `Memulihkan tiket ${report.ticketNumber} sebagai laporan valid.`,
    });
    const takeoverNotifs = notifySuperAdminsKelurahanTakeover(
      user,
      report,
      nextSpam ? 'Tandai Spam' : 'Pulihkan dari Spam',
      nextSpam ? report.spamReason || 'Ditandai sebagai spam.' : 'Dipulihkan sebagai laporan valid.'
    );
    saveDatabase();

    broadcastReportScoped(report);
    for (const tkNotif of takeoverNotifs) {
      broadcastToUser(tkNotif.userId, { type: 'notification:created', payload: tkNotif });
    }
    res.json({ report });
  });

  // Admin Kelurahan: Request Assistance (Escalation) to Admin Kecamatan
  app.post('/api/reports/:id/escalate', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'admin_kelurahan') {
      res.status(403).json({
        error: 'Fitur pengajuan bantuan ke Kecamatan hanya tersedia untuk Admin Kelurahan.',
      });
      return;
    }
    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Laporan tidak ditemukan.' });
      return;
    }
    if (!user.kelurahan || report.kelurahan !== user.kelurahan) {
      res.status(403).json({
        error: user.kelurahan
          ? `Anda hanya dapat mengajukan bantuan untuk laporan wilayah Kelurahan ${user.kelurahan}.`
          : 'Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan.',
      });
      return;
    }
    if (report.kasusDitutup || report.tahap === 'Selesai') {
      res.status(400).json({
        error: 'Laporan yang sudah selesai atau ditutup tidak dapat dieskalasikan lagi.',
      });
      return;
    }
    if (report.isSpam) {
      res.status(400).json({
        error: 'Laporan yang ditandai sebagai spam tidak dapat diajukan eskalasi bantuan.',
      });
      return;
    }
    if (report.escalationStatus === 'Menunggu') {
      res.status(409).json({
        error: 'Permintaan bantuan untuk laporan ini masih menunggu keputusan Admin Kecamatan.',
      });
      return;
    }
    if (report.escalationStatus === 'Disetujui') {
      res.status(409).json({
        error: 'Permintaan bantuan Kecamatan untuk laporan ini sudah disetujui.',
      });
      return;
    }
    const { reason } = req.body ?? {};
    const cleanReason = String(reason ?? '').trim().slice(0, 500);
    if (cleanReason.length < 5) {
      res.status(400).json({ error: 'Harap tuliskan alasan/kebutuhan bantuan minimal 5 karakter.' });
      return;
    }

    const nowIso = new Date().toISOString();
    report.escalationStatus = 'Menunggu';
    report.escalationReason = cleanReason;
    report.escalationRequestedBy = `${user.namaLengkap} (${user.kelurahan})`;
    report.escalationRequestedAt = nowIso;
    report.escalationDecisionBy = undefined;
    report.escalationDecisionNote = undefined;
    report.escalationDecisionAt = undefined;
    report.updatedAt = nowIso;
    report.progressHistory.push({
      id: `prg-${crypto.randomUUID().slice(0, 8)}`,
      tahap: report.tahap,
      catatan: `Admin Kelurahan ${user.kelurahan} mengajukan bantuan penanganan ke Admin Kecamatan: ${cleanReason}`,
      updatedBy: user.namaLengkap,
      updatedByRole: user.role,
      timestamp: nowIso,
    });

    const superAdmins = db.users.filter((u) => u.role === 'super_admin' && (u.status || 'Aktif') === 'Aktif');
    const escNotifs: ReportNotification[] = [];
    for (const sa of superAdmins) {
      escNotifs.push(
        createReportNotification({
          report,
          targetUserId: sa.id,
          message: `Permintaan Bantuan dari Kel. ${report.kelurahan} (${report.ticketNumber}): ${cleanReason}`,
          actorName: user.namaLengkap,
          type: 'escalation',
        })
      );
    }

    recordAuditLog(user, {
      action: 'Ajukan Eskalasi Bantuan Kecamatan',
      category: 'laporan',
      targetId: report.id,
      targetLabel: `${report.ticketNumber} (${report.kelurahan})`,
      details: `Mengajukan bantuan penanganan ke Kecamatan untuk tiket ${report.ticketNumber}: ${cleanReason}`,
    });

    saveDatabase();
    broadcastReportScoped(report);
    for (const nf of escNotifs) {
      broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
    }
    res.json({ report });
  });

  // Super Admin: Approve or Reject Kelurahan Assistance Request
  app.patch('/api/reports/:id/escalate-decision', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'cs') {
      res.status(403).json({ error: 'Hanya Super Admin Kecamatan yang berwenang memutuskan pengajuan bantuan.' });
      return;
    }
    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Laporan tidak ditemukan.' });
      return;
    }
    const { decision, note } = req.body ?? {};
    if (decision !== 'Disetujui' && decision !== 'Ditolak') {
      res.status(400).json({ error: 'Keputusan harus Disetujui atau Ditolak.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const cleanNote = String(note ?? '').trim().slice(0, 500) || (decision === 'Disetujui'
      ? 'Bantuan personel Satgas Linmas Kecamatan disetujui dan segera dikerahkan.'
      : 'Permintaan bantuan ditolak; penanganan tetap dilaksanakan di tingkat Kelurahan.');

    report.escalationStatus = decision;
    report.escalationDecisionBy = user.namaLengkap;
    report.escalationDecisionNote = cleanNote;
    report.escalationDecisionAt = nowIso;
    report.updatedAt = nowIso;
    report.progressHistory.push({
      id: `prg-${crypto.randomUUID().slice(0, 8)}`,
      tahap: report.tahap,
      catatan: `Keputusan Admin Kecamatan atas permohonan bantuan Kel. ${report.kelurahan}: ${decision.toUpperCase()} — ${cleanNote}`,
      updatedBy: user.namaLengkap,
      updatedByRole: user.role,
      timestamp: nowIso,
    });

    const kelAdmins = db.users.filter(
      (u) => u.role === 'admin_kelurahan' && (u.status || 'Aktif') === 'Aktif' && u.kelurahan === report.kelurahan
    );
    const kelNotifs: ReportNotification[] = [];
    for (const ka of kelAdmins) {
      kelNotifs.push(
        createReportNotification({
          report,
          targetUserId: ka.id,
          message: `Pengajuan bantuan tiket ${report.ticketNumber} ${decision} oleh Admin Kecamatan: ${cleanNote}`,
          actorName: user.namaLengkap,
          type: 'escalation',
        })
      );
    }

    recordAuditLog(user, {
      action: `Keputusan Eskalasi (${decision})`,
      category: 'laporan',
      targetId: report.id,
      targetLabel: `${report.ticketNumber} (${report.kelurahan})`,
      details: `Menetapkan keputusan ${decision} untuk pengajuan bantuan Kel. ${report.kelurahan}: ${cleanNote}`,
    });

    saveDatabase();
    broadcastReportScoped(report);
    for (const nf of kelNotifs) {
      broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
    }
    res.json({ report });
  });

  // Designated Anggota: One-Tap Sequential Stage Flow (Menuju Lokasi -> Sedang Ditangani -> Selesai)
  app.patch('/api/reports/:id/officer-stage', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({ error: 'Hanya anggota piket yang dapat menekan tombol tahap penanganan cepat.' });
      return;
    }
    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Laporan tidak ditemukan.' });
      return;
    }
    if (report.kasusDitutup) {
      res.status(400).json({
        error: 'Kasus laporan ini telah ditutup resmi oleh Super Admin sehingga tahap penanganan tidak dapat diubah lagi.',
      });
      return;
    }
    if (!Array.isArray(report.assignedUserIds) || !report.assignedUserIds.includes(user.id)) {
      res.status(403).json({
        error: 'Laporan ini belum ditunjuk oleh Admin untuk ditangani oleh akun Anda.',
      });
      return;
    }
    if (report.isSpam) {
      res.status(400).json({
        error: 'Laporan yang ditandai spam tidak dapat diubah tahap penanganannya.',
      });
      return;
    }
    if (report.tahap === 'Selesai') {
      res.status(400).json({
        error: 'Laporan ini sudah berstatus Selesai sehingga tahap penanganan tidak dapat diubah lagi.',
      });
      return;
    }

    const { stage, catatan, fotoUrl } = req.body ?? {};
    const validStages: OfficerStage[] = ['Menuju Lokasi', 'Sedang Ditangani', 'Selesai'];
    if (!validStages.includes(stage)) {
      res.status(400).json({ error: 'Tahap petugas harus Menuju Lokasi, Sedang Ditangani, atau Selesai.' });
      return;
    }
    // [9] Strict forward-only state machine: Menuju Lokasi -> Sedang Ditangani -> Selesai
    const currentStageIdx = report.officerStage ? validStages.indexOf(report.officerStage) : -1;
    const targetStageIdx = validStages.indexOf(stage);
    if (targetStageIdx <= currentStageIdx) {
      res.status(400).json({
        error: `Status lapangan bersifat satu arah (tidak dapat mundur dari "${report.officerStage}"). Silakan lanjutkan ke tahap berikutnya.`,
      });
      return;
    }

    const rawNote = String(catatan ?? '').trim();
    if (rawNote.length > 1500) {
      res.status(400).json({ error: 'Catatan tahap penanganan maksimal 1.500 karakter.' });
      return;
    }

    const checkFoto = sanitizeImageUrl(fotoUrl);
    if (!checkFoto.valid) {
      res.status(400).json({ error: 'Format lampiran foto tidak valid.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const nextTahap: TahapLaporan = stage === 'Selesai' ? 'Selesai' : 'Tindak Lanjut';
    const defaultNotes: Record<OfficerStage, string> = {
      'Menuju Lokasi': `${user.namaLengkap} sedang bergerak menuju lokasi kejadian (${report.lokasi}).`,
      'Sedang Ditangani': `${user.namaLengkap} telah tiba di lokasi dan sedang menangani kejadian.`,
      Selesai: `Penanganan kejadian di lokasi (${report.lokasi}) telah selesai oleh ${user.namaLengkap}.`,
    };
    const finalNote = rawNote || defaultNotes[stage as OfficerStage];

    report.officerStage = stage;
    report.tahap = nextTahap;
    report.updatedAt = nowIso;
    report.progressHistory.push({
      id: `prg-${crypto.randomUUID().slice(0, 8)}`,
      tahap: nextTahap,
      catatan: `[${stage}] ${finalNote}`,
      updatedBy: user.namaLengkap,
      updatedByRole: user.role,
      fotoUrl: checkFoto.value,
      timestamp: nowIso,
    });

    const notifPelapor = createReportNotification({
      report,
      message: `Petugas (${user.namaLengkap}) memperbarui status: ${stage}. ${finalNote}`,
      actorName: user.namaLengkap,
      type: 'progress',
    });

    saveDatabase();
    const responseReport =
      user.role === 'anggota' ? sanitizeReportForTracking(report) : sanitizeReportForPublic(report);
    broadcastReportScoped(report);
    broadcastToUser(report.userId, { type: 'notification:created', payload: notifPelapor });
    notifyReporterWhatsapp(
      report,
      'Petugas lapangan telah *memperbarui tahap penanganan* laporan Anda.',
      report.officerStage ? `Tahap petugas: ${report.officerStage}` : undefined
    );
    notifyReporterStatusEmail(report, {
      status: report.officerStage ? `${report.tahap} (${report.officerStage})` : report.tahap,
      catatan: report.officerStage
        ? `Petugas lapangan memperbarui tahap penanganan menjadi: ${report.officerStage}.`
        : 'Petugas lapangan memperbarui tahap penanganan laporan Anda.',
      actor: user,
      disposisiKe: report.assignedNames?.length ? report.assignedNames.join(', ') : undefined,
      disposisiOleh: report.assignedBy,
    });

    res.json({ report: responseReport });
  });

  // Super Admin, CS & Scoped Admin Kelurahan: Anggota Directory / User Management
  app.get('/api/admin/users', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    res.setHeader('Cache-Control', 'no-store');
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const matchesQuery = (u: StoredUser) => {
      if (!q) return true;
      return (
        (u.namaLengkap || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        (u.noHp || '').toLowerCase().includes(q) ||
        (u.nik || '').toLowerCase().includes(q)
      );
    };
    if (user.role === 'cs') {
      res.json({
        users: db.users
          .filter(matchesQuery)
          .map((u) => sanitizeUser(u)),
      });
      return;
    }
    if (user.role === 'super_admin') {
      res.json({
        users: db.users
          .filter(matchesQuery)
          .map((u) => sanitizeUser(u, { includeFaceSample: true })),
      });
      return;
    }
    if (user.role === 'admin_kelurahan' && user.kelurahan) {
      const scopedUsers = db.users
        .filter(
          (u) =>
            u.role === 'anggota' &&
            (u.unitTugas || u.kelurahan) === user.kelurahan &&
            matchesQuery(u)
        )
        .map((u) => sanitizeUser(u));
      res.json({ users: scopedUsers });
      return;
    }
    res.status(403).json({ error: 'Akses ditolak.' });
  });

  app.delete('/api/admin/users/:id/sessions', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    const isAllowedCsTarget = actor.role === 'cs' && target.role !== 'super_admin';
    const isAllowedKelurahanMember =
      actor.role === 'admin_kelurahan' &&
      Boolean(actor.kelurahan) &&
      target.role === 'anggota' &&
      (target.unitTugas || target.kelurahan) === actor.kelurahan;
    if (actor.role !== 'super_admin' && !isAllowedCsTarget && !isAllowedKelurahanMember) {
      res.status(403).json({
        error:
          actor.role === 'cs'
            ? 'CS tidak berwenang mencabut sesi aktif akun Super Admin.'
            : 'Anda hanya berwenang mencabut sesi aktif akun Anggota di kelurahan Anda sendiri.',
      });
      return;
    }
    const before = db.sessions.length;
    if (target.id === actor.id) {
      db.sessions = db.sessions.filter(
        (s) => s.userId !== target.id || s.token === req.sessionToken
      );
    } else {
      db.sessions = db.sessions.filter((s) => s.userId !== target.id);
    }
    const revokedCount = before - db.sessions.length;
    recordAuditLog(actor, {
      action: 'Cabut Sesi Aktif Pengguna',
      category: 'akun',
      targetId: target.id,
      targetLabel: `${target.namaLengkap} (@${target.username})`,
      details: `Mencabut ${revokedCount} sesi aktif milik @${target.username} (${target.role}).`,
    });
    saveDatabase();

    if (target.id !== actor.id) {
      broadcastToUser(target.id, {
        type: 'session:revoked',
        payload: { userId: target.id, reason: 'Sesi Anda diakhiri oleh Admin.' },
      });
      for (const client of wsClients) {
        if (client.userId === target.id) {
          client.role = 'guest';
          client.userId = undefined;
          client.name = undefined;
          client.email = undefined;
        }
      }
      broadcastAll({ type: 'presence:update', payload: getPresencePayload() });
    }
    res.json({
      ok: true,
      revokedCount,
      message: `Berhasil mencabut ${revokedCount} sesi aktif milik @${target.username}.`,
      user: sanitizeUser(target),
    });
  });

  app.patch('/api/admin/users/:id', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    const prevRole = target.role;
    const prevStatus = target.status || 'Aktif';
    const prevKelurahan = target.kelurahan;
    const isCs = actor.role === 'cs';
    const isKelAdmin = actor.role === 'admin_kelurahan' && Boolean(actor.kelurahan);
    const targetBelongsToKel =
      target.role === 'anggota' && (target.unitTugas || target.kelurahan) === actor.kelurahan;
    if (isCs && target.role === 'super_admin') {
      res.status(403).json({
        error: 'CS tidak berwenang mengubah, menonaktifkan, atau mereset akun Super Admin.',
      });
      return;
    }
    if (actor.role !== 'super_admin' && !isCs && (!isKelAdmin || !targetBelongsToKel)) {
      res.status(403).json({
        error: 'Anda hanya berwenang mengelola akun Anggota di kelurahan Anda sendiri.',
      });
      return;
    }

    const {
      namaLengkap,
      username,
      email,
      noHp,
      role,
      kelurahan,
      unitTugas,
      memberCategory,
      rw,
      tahunPengangkatan,
      password,
      avatarUrl,
      emailVerified,
      status,
      isP3k,
    } = req.body ?? {};
    if (isCs && role === 'super_admin' && target.role !== 'super_admin') {
      res.status(403).json({ error: 'CS tidak berwenang menaikkan hak akses akun menjadi Super Admin.' });
      return;
    }
    const nextRole: UserRole =
      actor.role === 'super_admin'
        ? role && ['pelapor', 'anggota', 'admin_kelurahan', 'cs', 'super_admin'].includes(role)
          ? role
          : target.role
        : isCs
          ? target.role
          : 'anggota';

    const validStatuses: AccountStatus[] = ['Aktif', 'Nonaktif', 'Ditangguhkan'];
    const nextStatus: AccountStatus =
      status && validStatuses.includes(status) ? status : target.status || 'Aktif';
    if (target.id === actor.id && nextStatus !== 'Aktif') {
      res.status(400).json({ error: 'Anda tidak dapat menonaktifkan akun Anda sendiri.' });
      return;
    }
    if (target.role === 'super_admin' && (nextRole !== 'super_admin' || nextStatus !== 'Aktif')) {
      const otherActiveSuper = db.users.some(
        (u) => u.id !== target.id && u.role === 'super_admin' && (u.status || 'Aktif') === 'Aktif'
      );
      if (!otherActiveSuper) {
        res.status(400).json({
          error: 'Minimal harus ada 1 akun Super Admin yang tetap aktif agar sistem tidak terkunci.',
        });
        return;
      }
    }

    let nextUsername = target.username;
    if (username !== undefined) {
      nextUsername = String(username).trim().toLowerCase();
      if (!/^[a-z0-9_]{4,24}$/.test(nextUsername)) {
        res.status(400).json({
          error: 'Username harus 4–24 karakter dan hanya boleh huruf kecil, angka, atau garis bawah (_).',
        });
        return;
      }
      if (db.users.some((u) => u.id !== target.id && u.username.trim().toLowerCase() === nextUsername)) {
        res.status(409).json({ error: 'Username sudah terdaftar oleh akun lain.' });
        return;
      }
    }

    let nextEmail = target.email;
    if (email !== undefined) {
      nextEmail = String(email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(nextEmail)) {
        res.status(400).json({ error: 'Format alamat email tidak valid.' });
        return;
      }
      if (db.users.some((u) => u.id !== target.id && u.email.trim().toLowerCase() === nextEmail)) {
        res.status(409).json({ error: 'Email sudah terdaftar oleh akun lain.' });
        return;
      }
    }

    let nextNoHp = target.noHp;
    if (noHp !== undefined) {
      const cleanPhone = String(noHp ?? '').replace(/[^\d+]/g, '').slice(0, 20);
      if (cleanPhone && !/^\+?\d{8,16}$/.test(cleanPhone)) {
        res.status(400).json({ error: 'Nomor HP harus berupa 8–16 digit angka (contoh: 081234567890).' });
        return;
      }
      nextNoHp = cleanPhone || undefined;
    }

    let nextName = target.namaLengkap;
    if (namaLengkap !== undefined) {
      nextName = String(namaLengkap).trim().replace(/\s+/g, ' ');
      if (nextName.length < 3 || /[<>{}]/.test(nextName)) {
        res.status(400).json({ error: 'Nama Lengkap wajib diisi minimal 3 karakter.' });
        return;
      }
    }

    if (avatarUrl !== undefined) {
      const checkAvatar = sanitizeImageUrl(avatarUrl);
      if (!checkAvatar.valid) {
        res.status(400).json({ error: 'Format foto profil tidak diizinkan (gunakan gambar PNG/JPG/WebP yang valid).' });
        return;
      }
      target.avatarUrl = checkAvatar.value;
    }

    if (tahunPengangkatan !== undefined) {
      const cleanYear = String(tahunPengangkatan ?? '').trim();
      if (cleanYear === '') {
        target.tahunPengangkatan = undefined;
      } else if (!/^(19|20)\d{2}$/.test(cleanYear)) {
        res.status(400).json({ error: 'Tahun pengangkatan harus berupa 4 digit tahun (contoh: 2024).' });
        return;
      } else {
        target.tahunPengangkatan = cleanYear;
      }
    }

    if (actor.role === 'admin_kelurahan' && actor.kelurahan) {
      target.unitTugas = actor.kelurahan;
      target.kelurahan = actor.kelurahan;
      const requestedCat: MemberCategory =
        memberCategory === 'linmas_rw'
          ? 'linmas_rw'
          : memberCategory === 'satlinmas'
            ? 'satlinmas'
            : target.memberCategory === 'linmas_rw'
              ? 'linmas_rw'
              : 'satlinmas';
      target.memberCategory = requestedCat;
      if (requestedCat === 'linmas_rw') {
        const cleanRw = rw !== undefined ? normalizeRwValue(rw) : target.rw;
        if (!cleanRw) {
          res.status(400).json({ error: 'Akun Linmas RW wajib mengisi nomor wilayah RW (contoh: 01, 05).' });
          return;
        }
        target.rw = cleanRw;
      } else {
        target.rw = undefined;
      }
    } else if (nextRole === 'admin_kelurahan') {
      const candidateKel = kelurahan || target.kelurahan;
      if (!candidateKel || !KELURAHAN_LIST.includes(candidateKel)) {
        res.status(400).json({ error: 'Akun Admin Kelurahan wajib memilih wilayah Kelurahan.' });
        return;
      }
      target.kelurahan = candidateKel;
      target.unitTugas = undefined;
      target.memberCategory = undefined;
      target.rw = undefined;
    } else if (nextRole === 'anggota') {
      const requestedCat: MemberCategory =
        memberCategory === 'linmas_rw' || memberCategory === 'satlinmas' || memberCategory === 'satgas'
          ? memberCategory
          : target.memberCategory ||
            ((unitTugas || target.unitTugas) === 'Satgas Linmas Kecamatan' ? 'satgas' : 'satlinmas');
      if (requestedCat === 'linmas_rw') {
        const candidateKel: Kelurahan | undefined =
          kelurahan && KELURAHAN_LIST.includes(kelurahan)
            ? kelurahan
            : unitTugas && KELURAHAN_LIST.includes(unitTugas as Kelurahan)
              ? (unitTugas as Kelurahan)
              : target.kelurahan;
        if (!candidateKel) {
          res.status(400).json({ error: 'Akun Linmas RW wajib memilih wilayah Kelurahan.' });
          return;
        }
        const cleanRw = rw !== undefined ? normalizeRwValue(rw) : target.rw;
        if (!cleanRw) {
          res.status(400).json({ error: 'Akun Linmas RW wajib mengisi nomor wilayah RW (contoh: 01, 05).' });
          return;
        }
        target.memberCategory = 'linmas_rw';
        target.kelurahan = candidateKel;
        target.unitTugas = candidateKel;
        target.rw = cleanRw;
      } else if (requestedCat === 'satgas') {
        target.memberCategory = 'satgas';
        target.unitTugas = 'Satgas Linmas Kecamatan';
        target.kelurahan =
          kelurahan && KELURAHAN_LIST.includes(kelurahan) ? kelurahan : target.kelurahan;
        target.rw = undefined;
      } else {
        const resolvedUnit: UnitAbsensi = UNIT_ABSENSI_LIST.includes(unitTugas)
          ? unitTugas
          : kelurahan && KELURAHAN_LIST.includes(kelurahan)
            ? kelurahan
            : target.unitTugas || target.kelurahan || 'Satgas Linmas Kecamatan';
        target.unitTugas = resolvedUnit;
        target.kelurahan = KELURAHAN_LIST.includes(resolvedUnit as Kelurahan)
          ? (resolvedUnit as Kelurahan)
          : kelurahan && KELURAHAN_LIST.includes(kelurahan)
            ? kelurahan
            : undefined;
        target.memberCategory =
          resolvedUnit === 'Satgas Linmas Kecamatan' ? 'satgas' : 'satlinmas';
        target.rw = undefined;
      }
    } else {
      target.unitTugas = undefined;
      target.memberCategory = undefined;
      target.rw = undefined;
      if (kelurahan && KELURAHAN_LIST.includes(kelurahan)) {
        target.kelurahan = kelurahan;
      } else if (kelurahan === '') {
        target.kelurahan = undefined;
      }
    }

    target.role = nextRole;
    target.status = nextStatus;
    target.namaLengkap = nextName;
    target.username = nextUsername;
    target.email = nextEmail;
    target.noHp = nextNoHp;
    if (nextRole === 'anggota' && typeof isP3k === 'boolean') {
      target.isP3k = isP3k;
    } else if (nextRole !== 'anggota') {
      target.isP3k = false;
    }

    const roleChanged = nextRole !== prevRole;
    const kelurahanScopeChanged = nextRole === 'admin_kelurahan' && target.kelurahan !== prevKelurahan;
    let passwordChanged = false;
    let revokeTargetSessions = nextStatus !== 'Aktif' || roleChanged || kelurahanScopeChanged;
    if ((actor.role === 'super_admin' || actor.role === 'cs') && typeof emailVerified === 'boolean') {
      target.emailVerified = emailVerified;
      if (!emailVerified) revokeTargetSessions = true;
    }
    if (password !== undefined && String(password).trim() !== '') {
      const rawPassword = String(password);
      if (Buffer.byteLength(rawPassword, 'utf8') > 72) {
        res.status(400).json({ error: 'Kata sandi terlalu panjang (maksimal 72 byte).' });
        return;
      }
      if (!isStrongPassword(rawPassword)) {
        res.status(400).json({
          error: 'Kata sandi baru minimal 8 karakter serta mengandung huruf besar, huruf kecil, dan angka.',
        });
        return;
      }
      try {
        target.passwordHash = await bcrypt.hash(rawPassword, 10);
      } catch {
        res.status(500).json({ error: 'Gagal memproses kata sandi baru. Silakan coba lagi.' });
        return;
      }
      passwordChanged = true;
      revokeTargetSessions = true;
    }

    if (revokeTargetSessions) {
      db.sessions = db.sessions.filter(
        (s) => s.userId !== target.id || (target.id === actor.id && s.token === req.sessionToken)
      );
      if (target.id !== actor.id) {
        const revokeReason =
          nextStatus !== 'Aktif'
            ? `Status akun Anda diubah menjadi "${nextStatus}" oleh Admin.`
            : roleChanged || kelurahanScopeChanged
              ? 'Peran atau wilayah akses akun Anda diperbarui oleh Admin. Silakan masuk kembali.'
              : 'Kredensial akun Anda diperbarui oleh Admin.';
        broadcastToUser(target.id, {
          type: 'session:revoked',
          payload: {
            userId: target.id,
            reason: revokeReason,
          },
        });
        for (const client of wsClients) {
          if (client.userId === target.id) {
            client.role = 'guest';
            client.userId = undefined;
            client.name = undefined;
            client.email = undefined;
          }
        }
        broadcastAll({ type: 'presence:update', payload: getPresencePayload() });
      }
    }

    if (target.role === 'anggota') {
      const existingKta = (db.ktaCards || []).find((k) => k.userId === target.id);
      if (existingKta) {
        existingKta.namaLengkap = target.namaLengkap;
        existingKta.unitTugas = target.unitTugas || target.kelurahan || 'Satgas Linmas Kecamatan';
        existingKta.kelurahan = target.kelurahan;
        existingKta.memberCategory = target.memberCategory;
        existingKta.rw = target.rw;
        existingKta.status = target.status === 'Aktif' ? 'Aktif' : 'Nonaktif';
        if (target.memberCategory === 'linmas_rw') {
          existingKta.jabatan = buildDefaultJabatanForUser(target, existingKta.unitTugas);
        }
        if (tahunPengangkatan !== undefined && target.tahunPengangkatan) {
          existingKta.tahunPengangkatan = target.tahunPengangkatan;
          syncKtaNumberWithYear(existingKta, db.ktaCards || [], existingKta.tahunPengangkatan);
        }
        syncExistingKtaWithUser(existingKta, target);
      } else {
        ensureKtaForUser(db, target);
      }
    }
    const changeNotes: string[] = [];
    if (roleChanged) changeNotes.push(`peran ${prevRole} -> ${nextRole}`);
    if (nextStatus !== prevStatus) changeNotes.push(`status ${prevStatus} -> ${nextStatus}`);
    if (kelurahanScopeChanged) changeNotes.push(`wilayah ${prevKelurahan || '-'} -> ${target.kelurahan || '-'}`);
    if (passwordChanged) changeNotes.push('reset kata sandi');
    recordAuditLog(actor, {
      action: 'Perbarui Akun Pengguna',
      category: 'akun',
      targetId: target.id,
      targetLabel: `${target.namaLengkap} (@${target.username})`,
      details:
        changeNotes.length > 0
          ? `Memperbarui akun @${target.username} (${changeNotes.join(', ')}).`
          : `Memperbarui data profil akun @${target.username} (${target.role}).`,
    });
    saveDatabase();
    res.json({ user: sanitizeUser(target) });
  });

  // Super Admin ONLY: Authorize/Revoke Face Re-Enrollment (keeps existing face data intact until employee re-enrolls)
  app.post('/api/admin/users/:id/face-allow-change', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Super Admin yang berwenang memberikan izin perubahan data wajah pegawai.',
      });
      return;
    }
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    if (target.role !== 'anggota') {
      res.status(400).json({ error: 'Izin ubah wajah hanya berlaku untuk akun Anggota.' });
      return;
    }

    const allow = typeof req.body?.allow === 'boolean' ? req.body.allow : !Boolean(target.allowFaceReenroll);
    target.allowFaceReenroll = allow;

    if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      actorId: actor.id,
      actorName: actor.namaLengkap,
      actorRole: actor.role,
      action: allow ? 'Izinkan Ubah Wajah Pegawai' : 'Kunci Kembali Data Wajah Pegawai',
      category: 'akun',
      targetId: target.id,
      targetLabel: target.namaLengkap,
      details: allow
        ? `Super Admin membuka izin 1x ubah wajah untuk ${target.namaLengkap} (@${target.username}) tanpa menghapus wajah lama.`
        : `Super Admin mengunci kembali data wajah milik ${target.namaLengkap} (@${target.username}).`,
      createdAt: new Date().toISOString(),
    });
    if (db.auditLogs.length > 500) db.auditLogs.length = 500;

    saveDatabase();
    broadcastToUser(target.id, {
      type: 'face_profile:updated',
      payload: { userId: target.id, allowFaceReenroll: allow },
    });
    res.json({
      ok: true,
      allowFaceReenroll: allow,
      message: allow
        ? `Izin ubah wajah diberikan untuk ${target.namaLengkap}. Wajah lama tetap dipertahankan hingga pegawai menyimpan wajah baru.`
        : `Izin ubah wajah untuk ${target.namaLengkap} dikunci kembali.`,
      user: sanitizeUser(target),
    });
  });

  // Super Admin ONLY: Reset Face Biometric Data for an Employee
  app.delete('/api/admin/users/:id/face-reset', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Super Admin yang berwenang mereset atau mengubah data wajah pegawai.',
      });
      return;
    }
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    if (target.role !== 'anggota') {
      res.status(400).json({ error: 'Reset data wajah hanya berlaku untuk akun Anggota.' });
      return;
    }

    target.faceRegistered = false;
    target.faceEmbeddings = undefined;
    target.faceSampleUrl = undefined;
    target.faceRegisteredAt = undefined;
    target.allowFaceReenroll = false;

    if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      actorId: actor.id,
      actorName: actor.namaLengkap,
      actorRole: actor.role,
      action: 'Reset Data Wajah Pegawai',
      category: 'akun',
      targetId: target.id,
      targetLabel: target.namaLengkap,
      details: `Data sampel wajah milik ${target.namaLengkap} (@${target.username}) direset oleh Super Admin agar dapat mendaftar ulang.`,
      createdAt: new Date().toISOString(),
    });
    if (db.auditLogs.length > 500) db.auditLogs.length = 500;

    saveDatabase();
    broadcastToUser(target.id, {
      type: 'face_profile:reset',
      payload: { userId: target.id },
    });
    res.json({
      ok: true,
      message: `Data wajah ${target.namaLengkap} berhasil direset. Pegawai dapat mendaftar wajah ulang.`,
      user: sanitizeUser(target),
    });
  });

  // [15] Device ID Lock Management (1 Akun = 1 HP) — Super Admin & CS only, scoped to Anggota accounts
  const requireDeviceLockManager = (actor: StoredUser): boolean =>
    actor.role === 'super_admin' || actor.role === 'cs';

  app.get('/api/admin/users/:id/devices', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (!requireDeviceLockManager(actor)) {
      res.status(403).json({ error: 'Hanya Super Admin atau CS yang dapat mengelola Lock ID Perangkat.' });
      return;
    }
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    if (actor.role !== 'super_admin' && target.role !== 'anggota') {
      res.status(403).json({ error: 'CS hanya dapat melihat Lock ID Perangkat untuk akun Anggota.' });
      return;
    }
    const tAny = target as any;
    const stripDeviceHash = (item: any) => {
      if (!item || typeof item !== 'object') return item;
      const { deviceIdHash: _omit, ...rest } = item;
      return rest;
    };
    res.json({
      deviceLockEnabled: Boolean(tAny.deviceLockEnabled),
      allowDeviceChange: Boolean(tAny.allowDeviceChange),
      registeredDevices: Array.isArray(tAny.registeredDevices)
        ? tAny.registeredDevices.map(stripDeviceHash)
        : [],
      pendingDeviceAttempts: Array.isArray(tAny.pendingDeviceAttempts)
        ? tAny.pendingDeviceAttempts.map(stripDeviceHash)
        : [],
    });
  });

  app.post('/api/admin/users/:id/device-allow-change', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Super Admin yang dapat mengizinkan perubahan ID perangkat anggota.',
      });
      return;
    }
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    if (target.role !== 'anggota') {
      res.status(400).json({ error: 'Fitur ini hanya berlaku untuk akun Anggota Satgas & Satlinmas.' });
      return;
    }
    const allow = Boolean(req.body?.allow);
    (target as any).allowDeviceChange = allow;
    saveDatabase();
    res.json({
      ok: true,
      allowDeviceChange: allow,
      message: allow
        ? `Izin ubah ID perangkat diaktifkan untuk ${target.namaLengkap}.`
        : `Izin ubah ID perangkat dicabut untuk ${target.namaLengkap}.`,
      user: sanitizeUser(target),
    });
  });

  app.get('/api/anggota/device-lock', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({ error: 'Endpoint ini khusus untuk akun Anggota.' });
      return;
    }
    const uAny = user as any;
    const registered = Array.isArray(uAny.registeredDevices)
      ? uAny.registeredDevices
          .filter((d: any) => d && d.isActive !== false)
          .map((d: any) => ({
            id: d.id,
            deviceIdShort: d.deviceIdShort,
            deviceLabel: d.deviceLabel,
            isActive: true,
            lastLoginAt: d.lastLoginAt,
            createdAt: d.createdAt,
          }))
      : [];
    res.json({
      deviceLockEnabled: Boolean(uAny.deviceLockEnabled),
      allowDeviceChange: Boolean(uAny.allowDeviceChange),
      registeredDevices: registered,
    });
  });

  app.post('/api/anggota/device-lock/bind', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({ error: 'Endpoint ini khusus untuk akun Anggota.' });
      return;
    }
    const uAny = user as any;
    if (!Array.isArray(uAny.registeredDevices)) uAny.registeredDevices = [];
    const activeDevices = uAny.registeredDevices.filter((d: any) => d && d.isActive !== false);
    const alreadyLocked = Boolean(uAny.deviceLockEnabled) && activeDevices.length > 0;
    if (alreadyLocked && !Boolean(uAny.allowDeviceChange)) {
      res.status(403).json({
        error: 'ID perangkat sudah dikunci. Hubungi Super Admin untuk mengizinkan perubahan ID perangkat.',
      });
      return;
    }

    const rawId = String(req.body?.deviceId || '').trim();
    const deviceLabel = String(req.body?.deviceLabel || req.headers['user-agent'] || 'Perangkat HP')
      .trim()
      .slice(0, 120);
    if (rawId.length < 8) {
      res.status(400).json({ error: 'ID perangkat tidak valid. Silakan klik Deteksi ID Perangkat.' });
      return;
    }

    const deviceIdHash = crypto.createHash('sha256').update(`simandja-dev:${rawId}`).digest('hex');
    const deviceIdShort = deviceIdHash.slice(0, 10).toUpperCase();
    const nowIso = new Date().toISOString();

    const record = {
      id: `dev-${crypto.randomUUID().slice(0, 8)}`,
      deviceIdHash,
      deviceIdShort,
      deviceLabel: deviceLabel || 'HP Anggota',
      isActive: true,
      lastLoginAt: nowIso,
      createdAt: nowIso,
    };

    uAny.registeredDevices = [record];
    uAny.deviceLockEnabled = true;
    uAny.allowDeviceChange = false;
    uAny.pendingDeviceAttempts = [];
    saveDatabase();

    res.json({
      ok: true,
      message: `ID perangkat ${record.deviceLabel} (${deviceIdShort}) berhasil dikunci.`,
      deviceLockEnabled: true,
      allowDeviceChange: false,
      registeredDevices: [
        {
          id: record.id,
          deviceIdShort: record.deviceIdShort,
          deviceLabel: record.deviceLabel,
          isActive: true,
          lastLoginAt: record.lastLoginAt,
          createdAt: record.createdAt,
        },
      ],
      user: sanitizeUser(user),
    });
  });

  app.patch('/api/admin/users/:id/device-lock', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (!requireDeviceLockManager(actor)) {
      res.status(403).json({ error: 'Hanya Super Admin atau CS yang dapat mengubah status Lock ID Perangkat.' });
      return;
    }
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    if (target.role !== 'anggota') {
      res.status(400).json({ error: 'Lock ID Perangkat hanya berlaku untuk akun Anggota Satgas & Satlinmas.' });
      return;
    }
    const enabled = Boolean(req.body?.enabled);
    (target as any).deviceLockEnabled = enabled;
    saveDatabase();
    res.json({ ok: true, deviceLockEnabled: enabled, user: sanitizeUser(target) });
  });

  app.post('/api/admin/users/:id/devices/reset', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (!requireDeviceLockManager(actor)) {
      res.status(403).json({ error: 'Hanya Super Admin atau CS yang dapat mereset ID Perangkat.' });
      return;
    }
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    const tAny = target as any;
    tAny.registeredDevices = [];
    tAny.pendingDeviceAttempts = [];
    // Revoke existing sessions so new device binds cleanly
    db.sessions = db.sessions.filter((s) => s.userId !== target.id);
    saveDatabase();
    res.json({ ok: true, message: 'ID perangkat berhasil direset.', user: sanitizeUser(target) });
  });

  app.post('/api/admin/users/:id/devices', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (!requireDeviceLockManager(actor)) {
      res.status(403).json({ error: 'Hanya Super Admin atau CS yang dapat menambahkan ID Perangkat.' });
      return;
    }
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    if (target.role !== 'anggota') {
      res.status(400).json({ error: 'Whitelist perangkat hanya berlaku untuk akun Anggota Satgas & Satlinmas.' });
      return;
    }
    const rawId = String(req.body?.deviceId || '').trim();
    const rawHash = String(req.body?.deviceIdHash || '').trim();
    const deviceLabel = String(req.body?.deviceLabel || 'HP Terdaftar').trim().slice(0, 120);
    if (!rawId && !rawHash) {
      res.status(400).json({ error: 'Token / ID Perangkat wajib diisi.' });
      return;
    }
    const deviceIdHash =
      rawHash && /^[a-f0-9]{32,128}$/i.test(rawHash)
        ? rawHash.toLowerCase()
        : crypto.createHash('sha256').update(`simandja-dev:${rawId}`).digest('hex');
    const deviceIdShort = String(req.body?.deviceIdShort || deviceIdHash.slice(0, 10)).toUpperCase();
    const nowIso = new Date().toISOString();
    const tAny = target as any;
    if (!Array.isArray(tAny.registeredDevices)) tAny.registeredDevices = [];
    const existing = tAny.registeredDevices.find((d: any) => d?.deviceIdHash === deviceIdHash);
    if (existing) {
      existing.isActive = true;
      existing.deviceLabel = deviceLabel;
      existing.lastLoginAt = nowIso;
    } else {
      tAny.registeredDevices.push({
        id: `dev-${crypto.randomUUID().slice(0, 8)}`,
        deviceIdHash,
        deviceIdShort,
        deviceLabel,
        isActive: true,
        lastLoginAt: nowIso,
        createdAt: nowIso,
      });
    }
    if (Array.isArray(tAny.pendingDeviceAttempts)) {
      tAny.pendingDeviceAttempts = tAny.pendingDeviceAttempts.filter((a: any) => a?.deviceIdHash !== deviceIdHash);
    }
    saveDatabase();
    res.status(201).json({ ok: true, registeredDevices: tAny.registeredDevices, user: sanitizeUser(target) });
  });

  app.delete('/api/admin/users/:id/devices/:deviceId', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (!requireDeviceLockManager(actor)) {
      res.status(403).json({ error: 'Hanya Super Admin atau CS yang dapat menghapus ID Perangkat.' });
      return;
    }
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    const tAny = target as any;
    const before = Array.isArray(tAny.registeredDevices) ? tAny.registeredDevices.length : 0;
    if (Array.isArray(tAny.registeredDevices)) {
      tAny.registeredDevices = tAny.registeredDevices.filter((d: any) => d?.id !== req.params.deviceId);
    }
    if ((tAny.registeredDevices?.length || 0) === before) {
      res.status(404).json({ error: 'Perangkat tidak ditemukan pada akun ini.' });
      return;
    }
    saveDatabase();
    res.json({ ok: true, registeredDevices: tAny.registeredDevices, user: sanitizeUser(target) });
  });

  app.delete('/api/admin/users/:id', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    const idx = db.users.findIndex((u) => u.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    const target = db.users[idx];
    const isKelAdmin = actor.role === 'admin_kelurahan' && Boolean(actor.kelurahan);
    const targetBelongsToKel =
      target.role === 'anggota' && (target.unitTugas || target.kelurahan) === actor.kelurahan;
    if (actor.role !== 'super_admin' && (!isKelAdmin || !targetBelongsToKel)) {
      res.status(403).json({
        error: 'Anda hanya berwenang menghapus akun Anggota di kelurahan Anda sendiri.',
      });
      return;
    }
    if (target.id === actor.id) {
      res.status(400).json({ error: 'Anda tidak dapat menghapus akun yang sedang digunakan.' });
      return;
    }
    if (target.role === 'super_admin') {
      const remainingActiveSuper = db.users.filter(
        (u) => u.role === 'super_admin' && u.id !== target.id && (u.status || 'Aktif') === 'Aktif'
      );
      if (remainingActiveSuper.length === 0) {
        res.status(400).json({
          error: 'Minimal harus terdapat satu akun Super Admin yang tetap aktif di sistem.',
        });
        return;
      }
    }

    db.users.splice(idx, 1);
    db.sessions = db.sessions.filter((s) => s.userId !== target.id);
    if (Array.isArray(db.pushSubscriptions)) {
      db.pushSubscriptions = db.pushSubscriptions.filter((s) => s.userId !== target.id);
    }
    if (Array.isArray(db.ktaCards)) {
      db.ktaCards = db.ktaCards.filter((k) => k.userId !== target.id);
    }
    broadcastToUser(target.id, {
      type: 'session:revoked',
      payload: { userId: target.id, reason: 'Akun Anda telah dihapus oleh Admin.' },
    });
    for (const client of wsClients) {
      if (client.userId === target.id) {
        client.role = 'guest';
        client.userId = undefined;
        client.name = undefined;
        client.email = undefined;
      }
    }
    recordAuditLog(actor, {
      action: 'Hapus Akun Pengguna',
      category: 'akun',
      targetId: target.id,
      targetLabel: `${target.namaLengkap} (@${target.username})`,
      details: `Menghapus akun ${target.role} (${target.email}).`,
    });
    saveDatabase();
    res.json({ ok: true, id: target.id, message: `Akun @${target.username} berhasil dihapus.` });
  });

  app.post('/api/admin/users', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    const isKelAdmin = actor.role === 'admin_kelurahan' && Boolean(actor.kelurahan);
    if (actor.role !== 'super_admin' && !isKelAdmin) {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin Kelurahan yang dapat menambah akun personel.',
      });
      return;
    }
    const {
      username,
      namaLengkap,
      email,
      password,
      role,
      kelurahan,
      unitTugas,
      memberCategory,
      rw,
      tahunPengangkatan,
      status,
      isP3k,
    } = req.body ?? {};
    const cleanUser = String(username ?? '').trim().toLowerCase();
    const cleanName = String(namaLengkap ?? '').trim().replace(/\s+/g, ' ');
    const cleanEmail = String(email ?? '').trim().toLowerCase();
    if (!/^[a-z0-9_]{4,24}$/.test(cleanUser)) {
      res.status(400).json({
        error: 'Username harus 4–24 karakter dan hanya boleh huruf kecil, angka, atau garis bawah (_).',
      });
      return;
    }
    if (!cleanName || cleanName.length < 3 || /[<>{}]/.test(cleanName)) {
      res.status(400).json({ error: 'Nama lengkap wajib diisi minimal 3 karakter.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Format email aktif tidak valid.' });
      return;
    }
    const rawPassword = typeof password === 'string' ? password : String(password ?? '');
    if (Buffer.byteLength(rawPassword, 'utf8') > 72) {
      res.status(400).json({ error: 'Kata sandi terlalu panjang (maksimal 72 byte).' });
      return;
    }
    if (!rawPassword || !isStrongPassword(rawPassword)) {
      res.status(400).json({
        error: 'Kata sandi wajib minimal 8 karakter serta mengandung huruf besar, huruf kecil, dan angka.',
      });
      return;
    }
    if (
      db.users.some(
        (u) => u.username.trim().toLowerCase() === cleanUser || u.email.trim().toLowerCase() === cleanEmail
      )
    ) {
      res.status(409).json({ error: 'Username / email sudah terdaftar oleh akun lain.' });
      return;
    }
    const resolvedRole: UserRole =
      actor.role === 'super_admin'
        ? role && ['pelapor', 'anggota', 'admin_kelurahan', 'cs', 'super_admin'].includes(role)
          ? role
          : 'anggota'
        : 'anggota';

    const validStatuses: AccountStatus[] = ['Aktif', 'Nonaktif', 'Ditangguhkan'];
    const resolvedStatus: AccountStatus =
      status && validStatuses.includes(status) ? status : 'Aktif';

    if (resolvedRole === 'admin_kelurahan' && (!kelurahan || !KELURAHAN_LIST.includes(kelurahan))) {
      res.status(400).json({ error: 'Akun Admin Kelurahan wajib memilih wilayah Kelurahan.' });
      return;
    }

    let resolvedCategory: MemberCategory | undefined;
    let resolvedUnit: UnitAbsensi | undefined;
    let resolvedKel: Kelurahan | undefined;
    let resolvedRw: string | undefined;

    if (resolvedRole === 'anggota') {
      if (actor.role === 'admin_kelurahan' && actor.kelurahan) {
        resolvedCategory = memberCategory === 'linmas_rw' ? 'linmas_rw' : 'satlinmas';
        resolvedUnit = actor.kelurahan;
        resolvedKel = actor.kelurahan;
      } else {
        if (memberCategory === 'linmas_rw') {
          resolvedCategory = 'linmas_rw';
          const candidateKel: Kelurahan | undefined =
            kelurahan && KELURAHAN_LIST.includes(kelurahan)
              ? kelurahan
              : unitTugas && KELURAHAN_LIST.includes(unitTugas as Kelurahan)
                ? (unitTugas as Kelurahan)
                : undefined;
          if (!candidateKel) {
            res.status(400).json({ error: 'Akun Linmas RW wajib memilih wilayah Kelurahan.' });
            return;
          }
          resolvedKel = candidateKel;
          resolvedUnit = candidateKel;
        } else if (memberCategory === 'satgas' || unitTugas === 'Satgas Linmas Kecamatan') {
          resolvedCategory = 'satgas';
          resolvedUnit = 'Satgas Linmas Kecamatan';
          resolvedKel = kelurahan && KELURAHAN_LIST.includes(kelurahan) ? kelurahan : undefined;
        } else {
          resolvedUnit = UNIT_ABSENSI_LIST.includes(unitTugas)
            ? (unitTugas as UnitAbsensi)
            : kelurahan && KELURAHAN_LIST.includes(kelurahan)
              ? (kelurahan as Kelurahan)
              : 'Satgas Linmas Kecamatan';
          resolvedKel = KELURAHAN_LIST.includes(resolvedUnit as Kelurahan)
            ? (resolvedUnit as Kelurahan)
            : kelurahan && KELURAHAN_LIST.includes(kelurahan)
              ? kelurahan
              : undefined;
          resolvedCategory =
            resolvedUnit === 'Satgas Linmas Kecamatan' ? 'satgas' : 'satlinmas';
        }
      }
      if (resolvedCategory === 'linmas_rw') {
        resolvedRw = normalizeRwValue(rw);
        if (!resolvedRw) {
          res.status(400).json({ error: 'Akun Linmas RW wajib mengisi wilayah RW (contoh: 01, 05).' });
          return;
        }
      }
    } else {
      resolvedKel = kelurahan && KELURAHAN_LIST.includes(kelurahan) ? kelurahan : undefined;
    }

    const cleanTahun = String(tahunPengangkatan ?? '').trim();
    const resolvedTahun = /^(19|20)\d{2}$/.test(cleanTahun)
      ? cleanTahun
      : resolvedRole === 'anggota'
        ? getWibTodayIso().slice(0, 4)
        : undefined;

    let passwordHash: string;
    try {
      passwordHash = await bcrypt.hash(rawPassword, 10);
    } catch {
      res.status(500).json({ error: 'Gagal memproses kata sandi pengguna. Silakan coba lagi.' });
      return;
    }

    const created: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      username: cleanUser,
      namaLengkap: cleanName,
      email: cleanEmail,
      passwordHash,
      role: resolvedRole,
      status: resolvedStatus,
      kelurahan: resolvedKel,
      unitTugas: resolvedUnit,
      memberCategory: resolvedCategory,
      rw: resolvedRw,
      tahunPengangkatan: resolvedTahun,
      emailVerified: true,
      isP3k: resolvedRole === 'anggota' ? Boolean(isP3k) : false,
      createdAt: new Date().toISOString(),
    };
    db.users.push(created);
    if (created.role === 'anggota') {
      ensureKtaForUser(db, created, { forceRecreate: true });
    }
    recordAuditLog(actor, {
      action: 'Tambah Akun Pengguna',
      category: 'akun',
      targetId: created.id,
      targetLabel: `${created.namaLengkap} (@${created.username})`,
      details: `Membuat akun ${created.role} (${created.unitTugas || created.kelurahan || 'Kecamatan'}, status: ${created.status}).`,
    });
    saveDatabase();
    res.status(201).json({ user: sanitizeUser(created) });
  });

  // Executive Monthly Summary for Leadership (PDF / Excel-CSV export)
  app.get('/api/admin/reports/executive-monthly', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin' && actor.role !== 'admin_kelurahan') {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin Kelurahan yang dapat mengunduh laporan bulanan pimpinan.',
      });
      return;
    }

    const wibNow = getServerWibDateParts();
    const rawYear = Number(req.query.year) || wibNow.year;
    const rawMonth = Number(req.query.month) || wibNow.month;
    const year = Math.min(2100, Math.max(2020, Math.floor(rawYear)));
    const month = Math.min(12, Math.max(1, Math.floor(rawMonth)));
    const monthPrefix = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
    const totalDays = new Date(year, month, 0).getDate();

    const MONTH_NAMES = [
      'Januari',
      'Februari',
      'Maret',
      'April',
      'Mei',
      'Juni',
      'Juli',
      'Agustus',
      'September',
      'Oktober',
      'November',
      'Desember',
    ];
    const monthLabel = MONTH_NAMES[month - 1] || String(month);
    const isScopedKel = actor.role === 'admin_kelurahan' && Boolean(actor.kelurahan);
    const scopeLabel = isScopedKel
      ? `Kelurahan ${actor.kelurahan}`
      : 'Seluruh Kecamatan Mandalajati (4 Kelurahan)';

    const monthReports = db.reports.filter((r) => {
      if (isScopedKel && r.kelurahan !== actor.kelurahan) return false;
      const dateStr = (r.tanggalKejadian || r.createdAt || '').slice(0, 7);
      return dateStr === monthPrefix;
    });

    const total = monthReports.length;
    const selesai = monthReports.filter(
      (r) => r.tahap === 'Selesai' || Boolean(r.kasusDitutup)
    ).length;
    const diproses = total - selesai;
    const darurat = monthReports.filter((r) => r.urgensi === 'Darurat').length;
    const completionRate = total > 0 ? Math.round((selesai / total) * 100) : 0;

    // Rata-rata waktu respon (dari createdAt ke pembaruan progres pertama oleh petugas/admin)
    const responseMinutes: number[] = [];
    for (const r of monthReports) {
      const startMs = new Date(r.createdAt).getTime();
      if (!Number.isFinite(startMs)) continue;
      const firstAction = (r.progressHistory || []).find(
        (p) => p.updatedByRole !== 'pelapor' && p.tahap !== 'Tulis Laporan'
      );
      if (!firstAction) continue;
      const actionMs = new Date(firstAction.timestamp).getTime();
      if (!Number.isFinite(actionMs) || actionMs < startMs) continue;
      responseMinutes.push(Math.max(1, Math.round((actionMs - startMs) / 60_000)));
    }
    let avgResponseLabel = '—';
    if (responseMinutes.length > 0) {
      const avgMin = Math.round(
        responseMinutes.reduce((acc, v) => acc + v, 0) / responseMinutes.length
      );
      if (avgMin >= 1440) {
        avgResponseLabel = `${(avgMin / 1440).toFixed(1)} hari`;
      } else if (avgMin >= 60) {
        avgResponseLabel = `${Math.floor(avgMin / 60)}j ${avgMin % 60}m`;
      } else {
        avgResponseLabel = `${avgMin} menit`;
      }
    }

    const kelScopeList = isScopedKel ? [actor.kelurahan!] : KELURAHAN_LIST;
    const byKelurahan = kelScopeList.map((kel) => {
      const kelReps = monthReports.filter((r) => r.kelurahan === kel);
      const kelDone = kelReps.filter(
        (r) => r.tahap === 'Selesai' || Boolean(r.kasusDitutup)
      ).length;
      return {
        kelurahan: kel,
        total: kelReps.length,
        selesai: kelDone,
        diproses: kelReps.length - kelDone,
        completionRate: kelReps.length > 0 ? Math.round((kelDone / kelReps.length) * 100) : 0,
      };
    });

    const jenisCounts = new Map<string, number>();
    for (const r of monthReports) {
      const key = getEffectiveJenisLaporanList().includes(r.jenisLaporan)
        ? r.jenisLaporan
        : 'Lainnya (Sebutkan)';
      jenisCounts.set(key, (jenisCounts.get(key) ?? 0) + 1);
    }
    const byJenis = Array.from(jenisCounts.entries())
      .map(([jenis, count]) => ({ jenis, count }))
      .sort((a, b) => b.count - a.count);

    const dailyCounts = new Map<number, number>();
    for (let d = 1; d <= totalDays; d += 1) dailyCounts.set(d, 0);
    for (const r of monthReports) {
      const refStr = (r.tanggalKejadian || r.createdAt || '').slice(0, 10);
      const dayNum = Number(refStr.slice(8, 10));
      if (dayNum >= 1 && dayNum <= totalDays) {
        dailyCounts.set(dayNum, (dailyCounts.get(dayNum) ?? 0) + 1);
      }
    }
    const dailyTrend = Array.from(dailyCounts.entries()).map(([day, count]) => ({ day, count }));

    const memberAttendance = db.attendance.filter((a) => {
      if ((a.tanggal || a.waktuMasuk || '').slice(0, 7) !== monthPrefix) return false;
      if (isScopedKel && a.unitTugas !== actor.kelurahan) return false;
      return true;
    });
    const memberActivities = db.activityReports.filter((a) => {
      if ((a.createdAt || '').slice(0, 7) !== monthPrefix) return false;
      if (isScopedKel && a.unitTugas !== actor.kelurahan) return false;
      return true;
    });

    const scopedAnggota = db.users.filter((u) => {
      if (u.role !== 'anggota') return false;
      if (isScopedKel && (u.unitTugas || u.kelurahan) !== actor.kelurahan) return false;
      return true;
    });

    const topMembers = scopedAnggota
      .map((u) => {
        const laporanDitangani = monthReports.filter(
          (r) => Array.isArray(r.assignedUserIds) && r.assignedUserIds.includes(u.id)
        ).length;
        const absensiHadir = memberAttendance.filter((a) => a.userId === u.id).length;
        const giatDilaporkan = memberActivities.filter((a) => a.userId === u.id).length;
        const skorAktivitas = laporanDitangani * 3 + absensiHadir * 2 + giatDilaporkan * 2;
        return {
          userId: u.id,
          namaLengkap: u.namaLengkap,
          unitTugas: u.unitTugas || u.kelurahan || 'Satgas Linmas Kecamatan',
          laporanDitangani,
          absensiHadir,
          giatDilaporkan,
          skorAktivitas,
        };
      })
      .filter((m) => m.skorAktivitas > 0)
      .sort((a, b) => b.skorAktivitas - a.skorAktivitas)
      .slice(0, 15);

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      year,
      month,
      monthLabel,
      scopeLabel,
      generatedAt: new Date().toISOString(),
      generatedBy: actor.namaLengkap,
      kpi: {
        total,
        selesai,
        diproses,
        darurat,
        completionRate,
        avgResponseLabel,
        totalAttendance: memberAttendance.length,
        totalActivities: memberActivities.length,
      },
      byKelurahan,
      byJenis,
      topMembers,
      dailyTrend,
    });
  });

  // Super Admin Database Status & SQL Backup Export (XAMPP / phpMyAdmin)
  app.get('/api/admin/database/status', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengakses status database.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ status: dbManager.getStatus(db) });
  });

  // Super Admin System Health Check (App, DB, CPU/RAM/Disk, Storage, Cache, WS, SSL, Push, AI Key)
  app.get('/api/admin/system-health', requireAuth, async (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengakses Cek Kesehatan Server.' });
      return;
    }

    try {
    const reqStartMs = performance.now();
    const checkedAt = new Date().toISOString();
    type HealthLevel = 'healthy' | 'warning' | 'critical';
    const escalate = (current: HealthLevel, next: HealthLevel): HealthLevel => {
      const rank: Record<HealthLevel, number> = { healthy: 0, warning: 1, critical: 2 };
      return rank[next] > rank[current] ? next : current;
    };

    let overallStatus: HealthLevel = 'healthy';

    // 1. Database connectivity & latency check
    const dbStartMs = performance.now();
    let dbInfo: ReturnType<DatabaseManager['getStatus']> | null = null;
    let dbStatus: HealthLevel = 'healthy';
    let dbError: string | null = null;
    try {
      dbInfo = dbManager.getStatus(db);
    } catch (err) {
      dbStatus = 'critical';
      dbError = err instanceof Error ? err.message : 'Database tidak dapat diakses.';
    }
    const dbLatencyMs = Number((performance.now() - dbStartMs).toFixed(2));
    if (dbLatencyMs > 500) dbStatus = escalate(dbStatus, 'warning');
    overallStatus = escalate(overallStatus, dbStatus);

    // 2. CPU / Load Average (safe fallback)
    let cpuCores = 0;
    let loadAvg: [number, number, number] = [0, 0, 0];
    let cpuPercent: number | null = null;
    let cpuStatus: HealthLevel = 'healthy';
    let cpuNote = '';
    try {
      const cpus = os.cpus();
      cpuCores = Array.isArray(cpus) ? cpus.length : 0;
      const la = os.loadavg();
      loadAvg = [
        Number((la[0] ?? 0).toFixed(2)),
        Number((la[1] ?? 0).toFixed(2)),
        Number((la[2] ?? 0).toFixed(2)),
      ];
      if (cpuCores > 0 && (loadAvg[0] > 0 || os.platform() !== 'win32')) {
        cpuPercent = Math.min(100, Math.round((loadAvg[0] / cpuCores) * 100));
        if (cpuPercent > 85) cpuStatus = 'critical';
        else if (cpuPercent >= 70) cpuStatus = 'warning';
      } else {
        cpuNote = 'Metrik load average OS tidak tersedia di platform ini.';
      }
    } catch {
      cpuNote = 'Akses informasi CPU dibatasi oleh lingkungan server.';
    }
    overallStatus = escalate(overallStatus, cpuStatus);

    // 3. RAM (System & Node.js Process)
    let memTotalBytes = 0;
    let memFreeBytes = 0;
    let memUsedBytes = 0;
    let memPercent: number | null = null;
    let memStatus: HealthLevel = 'healthy';
    let memNote = '';
    try {
      memTotalBytes = os.totalmem();
      memFreeBytes = os.freemem();
      memUsedBytes = Math.max(0, memTotalBytes - memFreeBytes);
      if (memTotalBytes > 0) {
        memPercent = Math.round((memUsedBytes / memTotalBytes) * 100);
        if (memPercent > 85) memStatus = 'critical';
        else if (memPercent >= 70) memStatus = 'warning';
      }
    } catch {
      memNote = 'Akses informasi RAM dibatasi oleh lingkungan server.';
    }
    const procMem = process.memoryUsage();
    overallStatus = escalate(overallStatus, memStatus);

    // 4. Disk / Storage usage via fs.statfsSync (safe fallback)
    const storageDir = process.env.DATA_DIR
      ? path.resolve(process.env.DATA_DIR)
      : path.resolve(process.cwd(), 'data');
    let diskTotalBytes: number | null = null;
    let diskFreeBytes: number | null = null;
    let diskUsedBytes: number | null = null;
    let diskPercent: number | null = null;
    let diskStatus: HealthLevel = 'healthy';
    let diskNote = '';
    try {
      const targetPath = fs.existsSync(storageDir) ? storageDir : process.cwd();
      const statfsFn = (fs as unknown as { statfsSync?: (p: string) => { blocks: number; bsize: number; bavail: number } }).statfsSync;
      if (typeof statfsFn === 'function') {
        const s = statfsFn(targetPath);
        const total = Number(s.blocks) * Number(s.bsize);
        const free = Number(s.bavail) * Number(s.bsize);
        if (Number.isFinite(total) && total > 0) {
          diskTotalBytes = total;
          diskFreeBytes = Math.max(0, free);
          diskUsedBytes = Math.max(0, total - diskFreeBytes);
          diskPercent = Math.round((diskUsedBytes / total) * 100);
          if (diskPercent > 85) diskStatus = 'critical';
          else if (diskPercent >= 70) diskStatus = 'warning';
        } else {
          diskNote = 'Kapasitas disk tidak dapat dihitung.';
        }
      } else {
        diskNote = 'Versi runtime tidak mendukung fs.statfsSync.';
      }
    } catch {
      diskNote = 'Akses informasi disk dibatasi oleh hosting/container.';
    }
    overallStatus = escalate(overallStatus, diskStatus);

    // 5. Storage Read/Write probe
    const rwStartMs = performance.now();
    let storageRwOk = false;
    let storageRwNote = '';
    const probeFile = path.join(storageDir, `.health-probe-${crypto.randomUUID().slice(0, 8)}.tmp`);
    try {
      if (!fs.existsSync(storageDir)) {
        fs.mkdirSync(storageDir, { recursive: true });
      }
      const token = `ok-${Date.now()}`;
      fs.writeFileSync(probeFile, token, 'utf8');
      const readBack = fs.readFileSync(probeFile, 'utf8');
      storageRwOk = readBack === token;
      storageRwNote = storageRwOk ? 'Baca & tulis folder data normal.' : 'Verifikasi baca file gagal.';
    } catch {
      storageRwOk = false;
      storageRwNote = 'Folder data tidak dapat ditulis atau dibatasi izin.';
    } finally {
      try {
        if (fs.existsSync(probeFile)) fs.unlinkSync(probeFile);
      } catch {
        // ignore cleanup error
      }
    }
    const storageRwLatencyMs = Number((performance.now() - rwStartMs).toFixed(2));
    const storageRwStatus: HealthLevel = storageRwOk ? 'healthy' : 'critical';
    overallStatus = escalate(overallStatus, storageRwStatus);

    // 6. Cache, WebSocket & Push Status
    const cacheSize = publicResponseCache.size;
    const cacheStatus: HealthLevel = cacheSize >= 120 ? 'warning' : 'healthy';

    const wsConnected = wsClients.size;
    const presence = getPresencePayload();

    const vapidCfg = ensureVapidConfigured();
    const pushSubCount = Array.isArray(db.pushSubscriptions) ? db.pushSubscriptions.length : 0;

    // 7. SSL / HTTPS certificate check for APP_URL (safe timeout, never fails endpoint)
    const appUrlRaw = (process.env.APP_URL || '').trim();
    let sslInfo: {
      status: HealthLevel | 'info';
      configured: boolean;
      protocol: string;
      hostname: string;
      valid: boolean | null;
      validTo: string | null;
      daysRemaining: number | null;
      issuer: string | null;
      note: string;
    } = {
      status: 'info',
      configured: false,
      protocol: req.protocol,
      hostname: req.hostname,
      valid: null,
      validTo: null,
      daysRemaining: null,
      issuer: null,
      note: 'APP_URL belum diset ke domain HTTPS publik.',
    };
    if (appUrlRaw.startsWith('https://')) {
      try {
        const parsed = new URL(appUrlRaw);
        const port = parsed.port ? Number(parsed.port) : 443;
        const certResult = await new Promise<{
          valid: boolean;
          validTo: string | null;
          daysRemaining: number | null;
          issuer: string | null;
          note: string;
        }>((resolve) => {
          let settled = false;
          const done = (val: {
            valid: boolean;
            validTo: string | null;
            daysRemaining: number | null;
            issuer: string | null;
            note: string;
          }) => {
            if (!settled) {
              settled = true;
              resolve(val);
            }
          };
          const socket = tls.connect(
            { host: parsed.hostname, port, servername: parsed.hostname, rejectUnauthorized: false },
            () => {
              try {
                const cert = socket.getPeerCertificate();
                if (!cert || !cert.valid_to) {
                  done({ valid: false, validTo: null, daysRemaining: null, issuer: null, note: 'Sertifikat SSL tidak terbaca.' });
                } else {
                  const expiryMs = new Date(cert.valid_to).getTime();
                  const daysRemaining = Math.floor((expiryMs - Date.now()) / (24 * 60 * 60 * 1000));
                  const issuerName =
                    typeof cert.issuer?.O === 'string'
                      ? cert.issuer.O
                      : typeof cert.issuer?.CN === 'string'
                        ? cert.issuer.CN
                        : null;
                  done({
                    valid: socket.authorized && daysRemaining > 0,
                    validTo: new Date(expiryMs).toISOString(),
                    daysRemaining,
                    issuer: issuerName,
                    note:
                      daysRemaining <= 0
                        ? 'Sertifikat SSL sudah kedaluwarsa!'
                        : daysRemaining <= 14
                          ? `Sertifikat SSL akan berakhir dalam ${daysRemaining} hari.`
                          : `Sertifikat SSL aktif (${daysRemaining} hari tersisa).`,
                  });
                }
              } catch {
                done({ valid: false, validTo: null, daysRemaining: null, issuer: null, note: 'Gagal membaca sertifikat SSL.' });
              } finally {
                socket.destroy();
              }
            }
          );
          socket.setTimeout(3000, () => {
            socket.destroy();
            done({ valid: false, validTo: null, daysRemaining: null, issuer: null, note: 'Pengecekan SSL timeout (>3 detik).' });
          });
          socket.on('error', () => {
            socket.destroy();
            done({ valid: false, validTo: null, daysRemaining: null, issuer: null, note: 'Tidak dapat menghubungi host SSL dari server.' });
          });
        });

        let sslLevel: HealthLevel = 'healthy';
        if (certResult.daysRemaining !== null) {
          if (certResult.daysRemaining <= 0) sslLevel = 'critical';
          else if (certResult.daysRemaining <= 14) sslLevel = 'warning';
        } else {
          sslLevel = 'warning';
        }
        sslInfo = {
          status: sslLevel,
          configured: true,
          protocol: 'https',
          hostname: parsed.hostname,
          valid: certResult.valid,
          validTo: certResult.validTo,
          daysRemaining: certResult.daysRemaining,
          issuer: certResult.issuer,
          note: certResult.note,
        };
        overallStatus = escalate(overallStatus, sslLevel);
      } catch {
        sslInfo = {
          ...sslInfo,
          status: 'warning',
          note: 'Format APP_URL tidak valid untuk pengecekan SSL.',
        };
      }
    }

    const totalCheckLatencyMs = Number((performance.now() - reqStartMs).toFixed(2));
    const appStatusLabel =
      overallStatus === 'healthy' ? 'Online' : overallStatus === 'warning' ? 'Degraded' : 'Down';

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      overall_status: overallStatus,
      checked_at: checkedAt,
      app: {
        name: 'LAPOR SiMandja',
        status: appStatusLabel,
        environment: process.env.NODE_ENV || 'development',
        nodeVersion: process.version,
        platform: `${os.platform()} ${os.arch()}`,
        hostname: os.hostname(),
        uptimeSeconds: Math.floor(process.uptime()),
        pid: process.pid,
        maintenanceMode: Boolean(db.maintenance?.enabled),
      },
      database: {
        status: dbStatus,
        driver: dbInfo?.driver ?? 'unknown',
        label: dbInfo?.label ?? 'Tidak diketahui',
        location: dbInfo?.location ?? '-',
        latencyMs: dbLatencyMs,
        error: dbError,
        tables: dbInfo?.tables ?? null,
      },
      resources: {
        cpu: {
          status: cpuStatus,
          cores: cpuCores,
          loadAvg,
          usagePercent: cpuPercent,
          note: cpuNote,
        },
        memory: {
          status: memStatus,
          totalBytes: memTotalBytes,
          usedBytes: memUsedBytes,
          freeBytes: memFreeBytes,
          usagePercent: memPercent,
          processRssBytes: procMem.rss,
          processHeapUsedBytes: procMem.heapUsed,
          processHeapTotalBytes: procMem.heapTotal,
          note: memNote,
        },
        disk: {
          status: diskStatus,
          path: path.relative(process.cwd(), storageDir) || storageDir,
          totalBytes: diskTotalBytes,
          usedBytes: diskUsedBytes,
          freeBytes: diskFreeBytes,
          usagePercent: diskPercent,
          note: diskNote,
        },
      },
      services: {
        storage: {
          status: storageRwStatus,
          writable: storageRwOk,
          latencyMs: storageRwLatencyMs,
          note: storageRwNote,
        },
        cache: {
          status: cacheStatus,
          type: 'In-Memory LRU/FIFO Cache',
          entries: cacheSize,
          maxEntries: 128,
          note: `Menyimpan ${cacheSize} dari maksimal 128 respons publik ter-cache.`,
        },
        websocket: {
          status: 'healthy' as HealthLevel,
          connectedClients: wsConnected,
          adminOnline: presence.adminOnline,
          statusLabel: presence.statusLabel,
        },
        web_push: {
          status: (vapidCfg ? 'healthy' : 'warning') as HealthLevel,
          configured: Boolean(vapidCfg),
          subscribers: pushSubCount,
          note: vapidCfg
            ? `VAPID aktif · ${pushSubCount} perangkat berlangganan.`
            : 'VAPID belum aktif.',
        },
        ssl: sslInfo,
        api_latency: {
          status: (totalCheckLatencyMs > 1500
            ? 'critical'
            : totalCheckLatencyMs > 600
              ? 'warning'
              : 'healthy') as HealthLevel,
          latencyMs: totalCheckLatencyMs,
          note: `Waktu eksekusi diagnostik server ${totalCheckLatencyMs} ms.`,
        },
      },
      diagnostics: (() => {
        const activeSessions = Array.isArray(db.sessions)
          ? db.sessions.filter((s) => !isSessionExpired(s.createdAt)).length
          : 0;
        const totalUsers = Array.isArray(db.users) ? db.users.length : 0;
        const activeUsers = Array.isArray(db.users)
          ? db.users.filter((u) => (u.status || 'Aktif') === 'Aktif').length
          : 0;
        const googleCfg = getGoogleOAuthConfig();
        const turnstileCfg = getEffectiveTurnstileConfig();
        const smtpCfg = getEffectiveSmtpConfig();
        const tgCfg = getEffectiveTelegramConfig();
        const waCfg = getEffectiveWhatsappConfig();
        const serverTimeWib = new Intl.DateTimeFormat('id-ID', {
          timeZone: 'Asia/Jakarta',
          dateStyle: 'medium',
          timeStyle: 'medium',
        }).format(new Date());
        let archiveCount = 0;
        let latestBackupAt: string | null = null;
        try {
          const archiveDir = path.join(storageDir, 'archives');
          if (fs.existsSync(archiveDir)) {
            const files = fs
              .readdirSync(archiveDir)
              .filter((f) => f.endsWith('.json.gz'));
            archiveCount = files.length;
            let latestMs = 0;
            for (const f of files) {
              const st = fs.statSync(path.join(archiveDir, f));
              if (st.mtimeMs > latestMs) {
                latestMs = st.mtimeMs;
                latestBackupAt = new Date(st.mtimeMs).toISOString();
              }
            }
          }
        } catch {
          // ignore archive stat error
        }
        return {
          arch: process.arch,
          serverTimeWib,
          activeSessions,
          totalUsers,
          activeUsers,
          externalBytes: procMem.external,
          arrayBuffersBytes: procMem.arrayBuffers,
          archiveCount,
          latestBackupAt,
          integrations: [
            {
              key: 'google_oauth',
              label: 'Google OAuth 2.0',
              configured: googleCfg.configured,
              active: googleCfg.activeForPublic,
            },
            {
              key: 'turnstile',
              label: 'Cloudflare Turnstile',
              configured: Boolean(turnstileCfg.siteKey && turnstileCfg.secretKey),
              active: turnstileCfg.activeForPublic,
            },
            {
              key: 'smtp',
              label: 'Email SMTP',
              configured: smtpCfg.configured,
              active: Boolean(smtpCfg.enabled && smtpCfg.configured),
            },
            {
              key: 'telegram',
              label: 'Bot Telegram',
              configured: Boolean(tgCfg.token),
              active: Boolean(tgCfg.enabled && tgCfg.token),
            },
            {
              key: 'whatsapp',
              label: 'WhatsApp API',
              configured: Boolean(waCfg.apiKey),
              active: waCfg.activeForPublic,
            },
          ],
        };
      })(),
    });
    } catch (err) {
      console.error('[SiMandja] System health check error:', err instanceof Error ? err.message : err);
      res.status(500).json({
        overall_status: 'critical',
        checked_at: new Date().toISOString(),
        error: 'Pemeriksaan kesehatan server mengalami gangguan internal.',
      });
    }
  });

  app.get('/api/admin/database/export-sql', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengekspor database SQL.' });
      return;
    }
    const dateStamp = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    recordAuditLog(req.currentUser!, {
      action: 'Ekspor Backup SQL',
      category: 'sistem',
      targetLabel: `simandja_xampp_${dateStamp}.sql`,
      details: `Mengekspor dump SQL MySQL/MariaDB penuh untuk pemulihan (${db.reports.length} laporan, ${db.users.length} akun; token verifikasi dikosongkan, simpan file secara aman).`,
    });
    saveDatabase();
    const sqlDump = generateMysqlDumpSql(db, dbManager.getMysqlDatabaseName());
    res.setHeader('Content-Type', 'application/sql; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="simandja_xampp_${dateStamp}.sql"`
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(sqlDump);
  });

  // Super Admin Mode Maintenance Control
  app.put('/api/admin/maintenance', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan yang dapat mengaktifkan atau menonaktifkan Mode Maintenance.',
      });
      return;
    }
    const { enabled, title, message, estimatedEnd } = req.body ?? {};
    const cleanTitle = String(title ?? DEFAULT_MAINTENANCE_CONFIG.title)
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 140);
    const cleanMessage = String(message ?? DEFAULT_MAINTENANCE_CONFIG.message)
      .trim()
      .slice(0, 800);
    const cleanEta = String(estimatedEnd ?? '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 120);

    if (cleanTitle.length < 5 || /[<>{}]/.test(cleanTitle)) {
      res.status(400).json({ error: 'Judul halaman maintenance minimal 5 karakter dan tidak mengandung tag HTML.' });
      return;
    }
    if (cleanMessage.length < 10 || /[<>]/.test(cleanMessage)) {
      res.status(400).json({ error: 'Pesan pemeliharaan minimal 10 karakter dan tidak mengandung tag HTML.' });
      return;
    }
    if (/[<>]/.test(cleanEta)) {
      res.status(400).json({ error: 'Estimasi waktu selesai tidak boleh mengandung karakter HTML.' });
      return;
    }

    const updated: MaintenanceConfig = {
      enabled: Boolean(enabled),
      title: cleanTitle,
      message: cleanMessage,
      estimatedEnd: cleanEta,
      updatedAt: new Date().toISOString(),
      updatedBy: req.currentUser!.namaLengkap,
    };

    db.maintenance = updated;
    if (updated.enabled) {
      for (const client of wsClients) {
        if (client.role !== 'super_admin' && client.role !== 'guest') {
          client.role = 'guest';
          client.userId = undefined;
          client.name = undefined;
          client.email = undefined;
        }
      }
    }
    recordAuditLog(req.currentUser!, {
      action: updated.enabled ? 'Aktifkan Mode Maintenance' : 'Nonaktifkan Mode Maintenance',
      category: 'sistem',
      targetLabel: updated.title,
      details: updated.enabled
        ? `Mode Maintenance diaktifkan${updated.estimatedEnd ? ` (estimasi: ${updated.estimatedEnd})` : ''}.`
        : 'Mode Maintenance dinonaktifkan; layanan publik dibuka kembali.',
    });
    saveDatabase();
    broadcastAll({ type: 'maintenance:updated', payload: updated });
    res.json({ maintenance: updated });
  });

  // Public & Admin Posts (RAM-cached + pre-compressed + ETag 304)
  app.get('/api/posts', (req, res) => {
    sendCachedPublicJson(req, res, 'public-posts', 20, 60, () => {
      const posts = db.posts
        .filter((p) => p.published)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map((p) => ({
          ...p,
          commentCount: db.postComments.filter((c) => c.postId === p.id).length,
        }));
      return { posts };
    });
  });

  app.get('/api/admin/posts', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengelola daftar postingan.' });
      return;
    }
    const posts = db.posts
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((p) => ({
        ...p,
        commentCount: db.postComments.filter((c) => c.postId === p.id).length,
      }));
    res.json({ posts });
  });

  app.get('/api/posts/:slugOrId', (req, res) => {
    const post = db.posts.find(
      (p) => p.id === req.params.slugOrId || p.slug === req.params.slugOrId
    );
    const { user } = getUserFromRequest(req);
    if (!post || (!post.published && user?.role !== 'super_admin')) {
      res.status(404).json({ error: 'Postingan informasi publik tidak ditemukan.' });
      return;
    }
    const comments = db.postComments
      .filter((c) => c.postId === post.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map(sanitizePostComment);
    res.json({
      post: { ...post, commentCount: comments.length },
      comments,
    });
  });

  app.post('/api/posts/:slugOrId/comments', (req, res) => {
    const post = db.posts.find(
      (p) => p.id === req.params.slugOrId || p.slug === req.params.slugOrId
    );
    if (!post || !post.published) {
      res.status(404).json({ error: 'Postingan informasi publik tidak ditemukan.' });
      return;
    }

    const clientIp = getClientIp(req);
    const nowMs = Date.now();
    const rec = commentAttemptStore.get(clientIp) || { timestamps: [] };
    rec.timestamps = rec.timestamps.filter((t) => nowMs - t < 10 * 60 * 1000);
    if (rec.timestamps.length >= 15) {
      res.status(429).json({
        error: 'Terlalu banyak kiriman komentar dalam waktu singkat. Silakan coba beberapa menit lagi.',
      });
      return;
    }

    const body = req.body ?? {};
    const rawName = String(body.nama ?? body.authorName ?? '').trim();
    const rawEmail = String(body.email ?? body.authorEmail ?? '').trim().toLowerCase();
    const rawText = String(body.komentar ?? body.text ?? '').trim();

    if (rawName.length < 2 || rawName.length > 80 || /[<>]/.test(rawName)) {
      res.status(400).json({ error: 'Nama wajib diisi (2–80 karakter) dan tidak boleh mengandung karakter HTML.' });
      return;
    }
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!rawEmail || rawEmail.length > 160 || !emailPattern.test(rawEmail)) {
      res.status(400).json({ error: 'Email wajib diisi dengan format alamat email yang valid.' });
      return;
    }
    if (rawText.length < 3 || rawText.length > 1500 || /[<>]/.test(rawText)) {
      res.status(400).json({
        error: 'Komentar wajib diisi (3–1500 karakter) dan tidak boleh mengandung tag HTML.',
      });
      return;
    }

    rec.timestamps.push(nowMs);
    pruneStore(commentAttemptStore);
    commentAttemptStore.set(clientIp, rec);

    const newComment: PostCommentRecord = {
      id: `pc-${crypto.randomUUID().slice(0, 8)}`,
      postId: post.id,
      authorName: rawName,
      authorEmail: rawEmail,
      text: rawText,
      createdAt: new Date().toISOString(),
    };

    db.postComments.unshift(newComment);
    saveDatabase();

    const safeComment = sanitizePostComment(newComment);
    broadcastAll({ type: 'post:comment_added', payload: safeComment });
    res.status(201).json({ comment: safeComment });
  });

  app.delete('/api/posts/:slugOrId/comments/:commentId', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menghapus komentar publik.' });
      return;
    }
    const post = db.posts.find(
      (p) => p.id === req.params.slugOrId || p.slug === req.params.slugOrId
    );
    if (!post) {
      res.status(404).json({ error: 'Postingan informasi publik tidak ditemukan.' });
      return;
    }
    const beforeLen = db.postComments.length;
    db.postComments = db.postComments.filter(
      (c) => !(c.id === req.params.commentId && c.postId === post.id)
    );
    if (db.postComments.length === beforeLen) {
      res.status(404).json({ error: 'Komentar tidak ditemukan.' });
      return;
    }
    saveDatabase();
    broadcastAll({
      type: 'post:comment_deleted',
      payload: { postId: post.id, commentId: req.params.commentId },
    });
    res.json({ ok: true });
  });

  app.post('/api/posts', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Admin Kecamatan yang dapat menerbitkan Informasi Publik.' });
      return;
    }
    const { judul, deskripsi, isi, gambarUrl, tags, seoTitle, seoDescription, slug, published } =
      req.body ?? {};
    if (!judul || !deskripsi || !isi) {
      res.status(400).json({ error: 'Judul, deskripsi, dan isi postingan wajib diisi.' });
      return;
    }
    const checkImg = sanitizeImageUrl(gambarUrl);
    if (!checkImg.valid) {
      res.status(400).json({ error: 'Format gambar postingan tidak diizinkan.' });
      return;
    }
    const rawCustomSlug = String(slug ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/(^-+|-+$)/g, '')
      .slice(0, 120);
    let cleanSlug =
      rawCustomSlug ||
      (String(judul)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-+|-+$)/g, '')
        .slice(0, 100) || 'informasi') +
        '-' +
        Date.now().toString().slice(-4);
    if (rawCustomSlug && db.posts.some((p) => p.slug === cleanSlug)) {
      res.status(409).json({ error: `Slug URL "/informasi-publik/${cleanSlug}" sudah digunakan postingan lain.` });
      return;
    }
    if (db.posts.some((p) => p.slug === cleanSlug)) {
      cleanSlug = `${cleanSlug}-${crypto.randomUUID().slice(0, 4)}`;
    }

    const newPost: PublicPost = {
      id: `post-${crypto.randomUUID().slice(0, 8)}`,
      slug: cleanSlug,
      judul: String(judul).trim(),
      deskripsi: String(deskripsi).trim(),
      isi: String(isi).trim(),
      gambarUrl: checkImg.value,
      tags: Array.isArray(tags)
        ? tags.map((t) => String(t).trim()).filter(Boolean)
        : String(tags ?? '')
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
      seoTitle: seoTitle ? String(seoTitle).trim() : String(judul).trim(),
      seoDescription: seoDescription ? String(seoDescription).trim() : String(deskripsi).trim(),
      authorName: user.namaLengkap,
      createdAt: new Date().toISOString(),
      published: published === false ? false : true,
    };
    db.posts.unshift(newPost);
    saveDatabase();
    res.status(201).json({ post: newPost });
  });

  app.patch('/api/posts/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Admin Kecamatan yang dapat mengedit Informasi Publik.' });
      return;
    }
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Postingan informasi publik tidak ditemukan.' });
      return;
    }

    const { judul, deskripsi, isi, gambarUrl, tags, seoTitle, seoDescription, slug, published } =
      req.body ?? {};
    if (judul !== undefined) {
      if (!String(judul).trim()) {
        res.status(400).json({ error: 'Judul postingan wajib diisi.' });
        return;
      }
      post.judul = String(judul).trim();
    }
    if (deskripsi !== undefined) {
      if (!String(deskripsi).trim()) {
        res.status(400).json({ error: 'Deskripsi postingan wajib diisi.' });
        return;
      }
      post.deskripsi = String(deskripsi).trim();
    }
    if (isi !== undefined) {
      if (!String(isi).trim()) {
        res.status(400).json({ error: 'Isi postingan wajib diisi.' });
        return;
      }
      post.isi = String(isi).trim();
    }
    if (gambarUrl !== undefined) {
      const checkImg = sanitizeImageUrl(gambarUrl);
      if (!checkImg.valid) {
        res.status(400).json({ error: 'Format gambar postingan tidak diizinkan.' });
        return;
      }
      post.gambarUrl = checkImg.value;
    }
    if (tags !== undefined) {
      post.tags = Array.isArray(tags)
        ? tags.map((t) => String(t).trim()).filter(Boolean)
        : String(tags ?? '')
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);
    }
    if (slug !== undefined && String(slug).trim()) {
      const nextSlug = String(slug)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/(^-+|-+$)/g, '')
        .slice(0, 120);
      if (!nextSlug) {
        res.status(400).json({ error: 'Slug URL postingan tidak valid.' });
        return;
      }
      if (db.posts.some((p) => p.id !== post.id && p.slug === nextSlug)) {
        res.status(409).json({ error: `Slug URL "/informasi-publik/${nextSlug}" sudah digunakan postingan lain.` });
        return;
      }
      post.slug = nextSlug;
    }
    if (seoTitle !== undefined) post.seoTitle = String(seoTitle).trim() || post.judul;
    if (seoDescription !== undefined) {
      post.seoDescription = String(seoDescription).trim() || post.deskripsi;
    }
    if (typeof published === 'boolean') {
      post.published = published;
    }

    saveDatabase();
    res.json({ post });
  });

  app.delete('/api/posts/:id', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    const target = db.posts.find((p) => p.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Postingan informasi publik tidak ditemukan.' });
      return;
    }
    db.posts = db.posts.filter((p) => p.id !== req.params.id);
    db.postComments = db.postComments.filter((c) => c.postId !== req.params.id);
    recordAuditLog(req.currentUser!, {
      action: 'Hapus Informasi Publik',
      category: 'sistem',
      targetId: target.id,
      targetLabel: target.judul,
      details: `Menghapus artikel "${target.judul}" (/${target.slug}) beserta komentarnya.`,
    });
    saveDatabase();
    res.json({ ok: true });
  });

  // Attendance & Shift Schedule (Anggota ONLY sees own attendance records; Admin Kelurahan scoped to own kelurahan)
  app.get('/api/attendance', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['anggota', 'admin_kelurahan', 'super_admin'].includes(user.role)) {
      res.status(403).json({
        error:
          'Menu absensi piket hanya tersedia untuk Anggota Satgas Linmas, Satlinmas Kelurahan, dan Admin (pantauan).',
      });
      return;
    }
    runAutoClockOutSweep();
    let records = db.attendance
      .slice()
      .sort((a, b) => new Date(b.waktuMasuk).getTime() - new Date(a.waktuMasuk).getTime());

    if (user.role === 'anggota') {
      records = records.filter((a) => a.userId === user.id);
    } else if (user.role === 'admin_kelurahan') {
      records = user.kelurahan
        ? records.filter((a) => (a.unitTugas || a.kelurahan) === user.kelurahan)
        : [];
    }

    const disabledSet = new Set(db.autoClockOutDisabledIds || []);
    const enrichedRecords = records.map((a) => ({
      ...a,
      autoClockOutDisabled: disabledSet.has(a.id),
    }));

    res.setHeader('Cache-Control', 'no-store');
    res.json({ records: enrichedRecords, pattern: POLA_JADWAL_PIKET });
  });

  app.post('/api/attendance/reset', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'admin_kelurahan') {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin Kelurahan yang dapat mereset log absensi.',
      });
      return;
    }
    if (user.role === 'admin_kelurahan' && !user.kelurahan) {
      res.status(403).json({
        error: 'Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan.',
      });
      return;
    }

    const existing = Array.isArray(db.attendance) ? db.attendance : [];
    const toDelete =
      user.role === 'super_admin'
        ? existing
        : existing.filter((a) => (a.unitTugas || a.kelurahan) === user.kelurahan);

    if (toDelete.length === 0) {
      res.status(404).json({ error: 'Tidak ada log absensi yang dapat direset.' });
      return;
    }

    const deletedSet = new Set(toDelete.map((a) => a.id));
    db.attendance = existing.filter((a) => !deletedSet.has(a.id));
    if (Array.isArray(db.autoClockOutDisabledIds)) {
      db.autoClockOutDisabledIds = db.autoClockOutDisabledIds.filter((id) => !deletedSet.has(id));
    }

    const scopeLabel =
      user.role === 'super_admin'
        ? 'seluruh unit (Kecamatan & 4 Kelurahan)'
        : `Kelurahan ${user.kelurahan}`;

    recordAuditLog(user, {
      action: 'Reset Log Absensi',
      category: 'sistem',
      targetId: 'attendance',
      targetLabel: scopeLabel,
      details: `Mereset ${toDelete.length} log absensi pada ${scopeLabel}.`,
    });
    saveDatabase();

    // Notify connected admin/member dashboards so attendance views stay synchronized
    const notifiedUnits = new Set<string>();
    for (const rec of toDelete) {
      const unitKey = String(rec.unitTugas || rec.kelurahan || '');
      if (!notifiedUnits.has(`${unitKey}:${rec.userId}`)) {
        notifiedUnits.add(`${unitKey}:${rec.userId}`);
        broadcastAttendanceScoped(rec.unitTugas || rec.kelurahan, rec.userId);
      }
    }

    res.json({ ok: true, deletedCount: toDelete.length });
  });

  app.patch('/api/attendance/:id/auto-clock-out', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const rec = db.attendance.find((a) => a.id === req.params.id);
    if (!rec) {
      res.status(404).json({ error: 'Data absensi tidak ditemukan.' });
      return;
    }
    if (rec.userId !== user.id && user.role !== 'super_admin') {
      res.status(403).json({ error: 'Anda tidak berhak mengubah pengaturan absensi ini.' });
      return;
    }
    if (rec.status !== 'Bertugas' || rec.waktuKeluar) {
      res.status(400).json({ error: 'Pengaturan hanya dapat diubah saat status masih Bertugas.' });
      return;
    }
    const enabled = Boolean((req.body || {}).enabled);
    if (!Array.isArray(db.autoClockOutDisabledIds)) db.autoClockOutDisabledIds = [];
    const set = new Set(db.autoClockOutDisabledIds);
    if (enabled) {
      set.delete(rec.id);
    } else {
      set.add(rec.id);
    }
    db.autoClockOutDisabledIds = Array.from(set);
    saveDatabase();
    broadcastAttendanceScoped(rec.unitTugas || rec.kelurahan, rec.userId);
    res.json({
      ok: true,
      id: rec.id,
      autoClockOutEnabled: enabled,
      autoClockOutDisabled: !enabled,
    });
  });

  // Shift Schedules API (Kecamatan & 4 Kelurahans; Admin Kelurahan strictly scoped to own kelurahan for mutations)
  const ensureCurrentMonthSchedulesGenerated = (): number => {
    const todayWib = getTodayWibIsoDate();
    const parts = todayWib.split('-');
    const targetYear = Number(parts[0]);
    const targetMonth = Number(parts[1]);
    if (!Number.isInteger(targetYear) || !Number.isInteger(targetMonth) || targetMonth < 1 || targetMonth > 12) {
      return 0;
    }
    if (!Array.isArray(db.schedules)) db.schedules = [];
    let createdCount = 0;

    for (const unit of UNIT_ABSENSI_LIST) {
      const targetId = `${unit}::${targetYear}-${String(targetMonth).padStart(2, '0')}`;
      if (db.schedules.some((s) => s.id === targetId)) continue;

      const unitSchedules = db.schedules
        .filter(
          (s) =>
            s.unitTugas === unit &&
            Array.isArray(s.members) &&
            s.members.length > 0 &&
            (s.year < targetYear || (s.year === targetYear && s.month < targetMonth))
        )
        .sort((a, b) => (b.year !== a.year ? b.year - a.year : b.month - a.month));

      let prev = unitSchedules[0];
      if (!prev) continue;

      // Advance month by month up to the current WIB month (capped at 12 steps for safety)
      let steps = 0;
      while (
        (prev.year < targetYear || (prev.year === targetYear && prev.month < targetMonth)) &&
        steps < 12
      ) {
        steps++;
        const nextMonth = prev.month === 12 ? 1 : prev.month + 1;
        const nextYear = prev.month === 12 ? prev.year + 1 : prev.year;
        const nextId = `${unit}::${nextYear}-${String(nextMonth).padStart(2, '0')}`;
        const existingNext = db.schedules.find((s) => s.id === nextId);
        if (existingNext) {
          prev = existingNext;
          continue;
        }
        const unitTitlePart =
          unit === 'Satgas Linmas Kecamatan'
            ? 'SATGAS LINMAS KECAMATAN MANDALAJATI'
            : `SATLINMAS KELURAHAN ${unit.toUpperCase()}`;

        const generatedMembers = prev.members.map((m, idx) => ({
          no: m.no || idx + 1,
          nama: m.nama,
          pppkPw: Boolean(m.pppkPw),
          ...(m.assignmentType ? { assignmentType: m.assignmentType } : {}),
          days: continueMemberShiftDaysServer(
            Array.isArray(m.days) ? m.days : [],
            nextYear,
            nextMonth,
            prev.year,
            prev.month
          ),
        }));

        const generated: UnitShiftSchedule = {
          id: nextId,
          unitTugas: unit,
          year: nextYear,
          month: nextMonth,
          title: `JADWAL PIKET ANGGOTA ${unitTitlePart} BULAN ${formatMonthYearId(nextYear, nextMonth)}`,
          note: prev.note,
          signatoryTitle: prev.signatoryTitle,
          signatoryName: prev.signatoryName,
          signatoryNip: prev.signatoryNip,
          ...(prev.shiftLegend ? { shiftLegend: prev.shiftLegend } : {}),
          tte: buildScheduleAutomaticTte({
            scheduleId: nextId,
            unitTugas: unit,
            year: nextYear,
            month: nextMonth,
            memberCount: generatedMembers.length,
            signerName: prev.signatoryName,
            signerTitle: prev.signatoryTitle,
            signerNip: prev.signatoryNip,
            fallbackSignerName: 'Sistem Otomatis',
            schema: db,
          }),
          members: generatedMembers,
          sourceType: 'auto',
          updatedBy: 'Sistem Otomatis',
          updatedAt: new Date().toISOString(),
        };

        db.schedules.unshift(generated);
        dbManager.saveSchedule(db, generated);
        broadcastScheduleScoped(generated.unitTugas, generated);
        createdCount++;
        prev = generated;
      }
    }

    if (createdCount > 0) {
      saveDatabase();
    }
    return createdCount;
  };

  // Run automatically on startup and every 15 minutes so month rollover never requires manual admin action
  try {
    ensureCurrentMonthSchedulesGenerated();
  } catch (err) {
    console.warn('[Schedule Auto] Gagal memeriksa jadwal bulan berjalan saat startup:', err);
  }
  const autoScheduleTimer = setInterval(() => {
    try {
      ensureCurrentMonthSchedulesGenerated();
    } catch (err) {
      console.warn('[Schedule Auto] Gagal memeriksa pergantian bulan jadwal:', err);
    }
  }, 15 * 60 * 1000);
  if (typeof autoScheduleTimer.unref === 'function') {
    autoScheduleTimer.unref();
  }

  app.get('/api/schedules', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['anggota', 'admin_kelurahan', 'super_admin'].includes(user.role)) {
      res.status(403).json({
        error: 'Jadwal piket hanya tersedia untuk Anggota Satgas Linmas, Satlinmas Kelurahan, dan Admin.',
      });
      return;
    }
    try {
      ensureCurrentMonthSchedulesGenerated();
    } catch (err) {
      console.warn('[Schedule Auto] Gagal auto-generate saat GET /api/schedules:', err);
    }
    const unitQuery = typeof req.query.unitTugas === 'string' ? req.query.unitTugas.trim() : '';
    const yearQuery = Number(req.query.year);
    const monthQuery = Number(req.query.month);

    let upgradedTte = false;
    for (const s of db.schedules || []) {
      if (!s.tte?.enabled || !s.tte.signatureCode) {
        s.tte = buildScheduleAutomaticTte({
          scheduleId: s.id,
          unitTugas: s.unitTugas,
          year: s.year,
          month: s.month,
          memberCount: s.members.length,
          signerName: s.signatoryName,
          signerTitle: s.signatoryTitle,
          signerNip: s.signatoryNip,
          existing: s.tte,
          fallbackSignerName: s.updatedBy,
          schema: db,
        });
        upgradedTte = true;
      }
    }
    if (upgradedTte) {
      saveDatabase();
    }

    let list = (db.schedules || []).slice();
    if (user.role === 'admin_kelurahan') {
      list = user.kelurahan ? list.filter((s) => s.unitTugas === user.kelurahan) : [];
    } else if (user.role === 'anggota') {
      const allowedUnit = user.unitTugas || user.kelurahan || '';
      list = allowedUnit ? list.filter((s) => s.unitTugas === allowedUnit) : [];
    } else if (unitQuery && unitQuery !== 'Semua') {
      list = list.filter((s) => s.unitTugas === unitQuery);
    }
    if (Number.isInteger(yearQuery) && yearQuery > 2000) {
      list = list.filter((s) => s.year === yearQuery);
    }
    if (Number.isInteger(monthQuery) && monthQuery >= 1 && monthQuery <= 12) {
      list = list.filter((s) => s.month === monthQuery);
    }

    list.sort((a, b) => (b.year !== a.year ? b.year - a.year : b.month - a.month));
    res.setHeader('Cache-Control', 'no-store');
    res.json({ schedules: list });
  });

  app.post('/api/schedules', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan atau Admin Kelurahan yang dapat memperbarui jadwal piket.',
      });
      return;
    }

    const body = req.body ?? {};
    const requestedUnit = String(body.unitTugas ?? '').trim() as UnitAbsensi;
    if (!UNIT_ABSENSI_LIST.includes(requestedUnit)) {
      res.status(400).json({ error: 'Unit tugas jadwal piket tidak valid.' });
      return;
    }

    if (user.role === 'admin_kelurahan') {
      if (!user.kelurahan || requestedUnit !== user.kelurahan) {
        res.status(403).json({
          error: `Admin Kelurahan ${user.kelurahan || ''} hanya dapat menambahkan atau mengubah jadwal piket di wilayah Kelurahan ${user.kelurahan || ''} saja.`,
        });
        return;
      }
    }

    const year = Math.max(2024, Math.min(2035, Number(body.year) || 2026));
    const month = Math.max(1, Math.min(12, Number(body.month) || 12));
    const totalDays = getDaysInMonth(year, month);

    const rawMembers = Array.isArray(body.members) ? body.members : [];
    if (rawMembers.length === 0) {
      res.status(400).json({ error: 'Daftar anggota dalam jadwal piket tidak boleh kosong.' });
      return;
    }

    const members: ScheduleMemberRow[] = rawMembers
      .map((m: Record<string, unknown>, idx: number) => {
        const nama = String(m.nama ?? '').trim().toUpperCase();
        if (!nama) return null;
        const rawDays = Array.isArray(m.days) ? m.days : [];
        const days: ShiftCode[] = Array.from({ length: totalDays }, (_, dIdx) =>
          normalizeShiftCode(rawDays[dIdx] ?? 'L')
        );
        const assignmentType =
          m.assignmentType === 'non_shift'
            ? 'non_shift'
            : m.assignmentType === 'shift'
              ? 'shift'
              : undefined;
        return {
          no: Number(m.no) || idx + 1,
          nama,
          pppkPw: Boolean(m.pppkPw),
          ...(assignmentType ? { assignmentType } : {}),
          days,
        };
      })
      .filter(Boolean) as ScheduleMemberRow[];

    if (members.length === 0) {
      res.status(400).json({ error: 'Minimal harus terdapat satu nama anggota yang valid.' });
      return;
    }

    const unitTitlePart =
      requestedUnit === 'Satgas Linmas Kecamatan'
        ? 'SATGAS LINMAS KECAMATAN MANDALAJATI'
        : `SATLINMAS KELURAHAN ${requestedUnit.toUpperCase()}`;

    const scheduleId = `${requestedUnit}::${year}-${String(month).padStart(2, '0')}`;
    const existingSchedule = (db.schedules || []).find((s) => s.id === scheduleId);

    const signTitle = body.signatoryTitle ? String(body.signatoryTitle).trim() : undefined;
    const signName = body.signatoryName ? String(body.signatoryName).trim() : undefined;
    const signNip = body.signatoryNip ? String(body.signatoryNip).trim() : undefined;

    const rawTte = body.tte && typeof body.tte === 'object' ? (body.tte as Record<string, unknown>) : null;
    const scopedTte = resolveSignatoryForScope(db, requestedUnit);
    const effectiveSignTitle = signTitle || scopedTte.signatory.title;
    const effectiveSignName = signName || scopedTte.signatory.name || user.namaLengkap;
    const effectiveSignNip = signNip !== undefined ? signNip : scopedTte.signatory.nip || undefined;
    // TTE Elektronik diterbitkan otomatis sesuai Kasi Trantib (Kecamatan) atau Kasi Pemerintahan (Kelurahan)
    const tte: ScheduleElectronicSignature = buildScheduleAutomaticTte({
      scheduleId,
      unitTugas: requestedUnit,
      year,
      month,
      memberCount: members.length,
      signerName: String(rawTte?.signerName || effectiveSignName),
      signerTitle: String(rawTte?.signerTitle || effectiveSignTitle),
      signerNip: rawTte?.signerNip !== undefined ? String(rawTte.signerNip) : effectiveSignNip,
      existing: existingSchedule?.tte,
      fallbackSignerName: scopedTte.signatory.name || user.namaLengkap,
      schema: db,
    });

    let shiftLegend: ShiftLegendMap | undefined;
    if (body.shiftLegend && typeof body.shiftLegend === 'object') {
      const cleaned: ShiftLegendMap = {};
      for (const code of ['P', 'M', 'L', 'N'] as ShiftCode[]) {
        const entry = (body.shiftLegend as Record<string, { color?: unknown; label?: unknown }>)[code];
        if (entry && typeof entry === 'object') {
          const color = typeof entry.color === 'string' ? entry.color.trim().toLowerCase() : '';
          const label = typeof entry.label === 'string' ? entry.label.trim().slice(0, 80) : '';
          if (/^#[0-9a-f]{6}$/.test(color) && label) {
            cleaned[code] = { color, label };
          }
        }
      }
      if (Object.keys(cleaned).length > 0) shiftLegend = cleaned;
    } else if (existingSchedule?.shiftLegend) {
      shiftLegend = existingSchedule.shiftLegend;
    }

    const schedule: UnitShiftSchedule = {
      id: scheduleId,
      unitTugas: requestedUnit,
      year,
      month,
      title:
        String(body.title ?? '').trim() ||
        `JADWAL PIKET ANGGOTA ${unitTitlePart} BULAN ${formatMonthYearId(year, month)}`,
      note: body.note ? String(body.note).trim() : undefined,
      signatoryTitle: signTitle,
      signatoryName: signName,
      signatoryNip: signNip,
      tte,
      ...(shiftLegend ? { shiftLegend } : {}),
      members,
      sourceType:
        body.sourceType === 'photo' || body.sourceType === 'auto'
          ? body.sourceType
          : 'manual',
      updatedBy: user.namaLengkap,
      updatedAt: new Date().toISOString(),
    };

    if (!Array.isArray(db.schedules)) db.schedules = [];
    const existingIdx = db.schedules.findIndex((s) => s.id === schedule.id);
    if (existingIdx >= 0) {
      db.schedules[existingIdx] = schedule;
    } else {
      db.schedules.unshift(schedule);
    }
    recordAuditLog(user, {
      action: 'Simpan Jadwal Piket',
      category: 'sistem',
      targetId: schedule.id,
      targetLabel: `${schedule.unitTugas} (${schedule.year}-${String(schedule.month).padStart(2, '0')})`,
      details: `Memperbarui jadwal piket ${schedule.unitTugas} periode ${schedule.month}/${schedule.year} (${schedule.members.length} personel).`,
    });
    saveDatabase();

    broadcastScheduleScoped(schedule.unitTugas, schedule);
    res.json({ schedule });
  });

  app.delete('/api/schedules/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan atau Admin Kelurahan yang dapat menghapus jadwal piket.',
      });
      return;
    }
    const targetId = decodeURIComponent(String(req.params.id ?? ''));
    const idx = (db.schedules || []).findIndex((s) => s.id === targetId);
    if (idx === -1) {
      res.status(404).json({ error: 'Jadwal piket tidak ditemukan.' });
      return;
    }
    const target = db.schedules[idx];
    if (user.role === 'admin_kelurahan' && (!user.kelurahan || target.unitTugas !== user.kelurahan)) {
      res.status(403).json({
        error: user.kelurahan
          ? `Admin Kelurahan ${user.kelurahan} hanya dapat menghapus jadwal piket di wilayah Kelurahan ${user.kelurahan}.`
          : 'Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan.',
      });
      return;
    }
    db.schedules.splice(idx, 1);
    recordAuditLog(user, {
      action: 'Hapus Jadwal Piket',
      category: 'sistem',
      targetId: target.id,
      targetLabel: `${target.unitTugas} (${target.year}-${String(target.month).padStart(2, '0')})`,
      details: `Menghapus jadwal piket ${target.unitTugas} periode ${target.month}/${target.year}.`,
    });
    saveDatabase();
    broadcastScheduleScoped(target.unitTugas, { deletedId: target.id });
    res.json({ ok: true, id: target.id });
  });

  app.post('/api/schedules/auto-generate-next', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin Kelurahan yang dapat melakukan auto-generate jadwal bulan berikutnya.',
      });
      return;
    }
    if (user.role === 'admin_kelurahan' && !user.kelurahan) {
      res.status(403).json({
        error: 'Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan.',
      });
      return;
    }

    const body = req.body ?? {};
    const requestedUnit = (body.unitTugas
      ? String(body.unitTugas).trim()
      : user.role === 'admin_kelurahan'
        ? user.kelurahan
        : 'Satgas Linmas Kecamatan') as UnitAbsensi;

    if (!UNIT_ABSENSI_LIST.includes(requestedUnit)) {
      res.status(400).json({ error: 'Unit tugas tidak valid.' });
      return;
    }

    if (user.role === 'admin_kelurahan' && requestedUnit !== user.kelurahan) {
      res.status(403).json({
        error: `Admin Kelurahan ${user.kelurahan} hanya dapat auto-generate jadwal piket di wilayah Kelurahan ${user.kelurahan}.`,
      });
      return;
    }

    const sourceYear = Number(body.sourceYear) || 2026;
    const sourceMonth = Number(body.sourceMonth) || 12;
    const sourceId = `${requestedUnit}::${sourceYear}-${String(sourceMonth).padStart(2, '0')}`;

    const unitSchedules = (db.schedules || []).filter((s) => s.unitTugas === requestedUnit);
    const sourceSchedule =
      unitSchedules.find((s) => s.id === sourceId) ||
      unitSchedules.sort((a, b) => (b.year !== a.year ? b.year - a.year : b.month - a.month))[0];

    if (!sourceSchedule || sourceSchedule.members.length === 0) {
      res.status(404).json({
        error: `Belum ada jadwal sumber untuk ${requestedUnit} pada bulan tersebut sebagai dasar kelanjutan.`,
      });
      return;
    }

    const nextMonth = sourceSchedule.month === 12 ? 1 : sourceSchedule.month + 1;
    const nextYear = sourceSchedule.month === 12 ? sourceSchedule.year + 1 : sourceSchedule.year;
    const totalNextDays = getDaysInMonth(nextYear, nextMonth);

    // Optional explicit cycle override by admin (otherwise always continue previous month's exact cycle)
    const rawOverride = Array.isArray(body.overrideCycle) ? body.overrideCycle : null;
    const overrideCycle: ShiftCode[] = rawOverride
      ? rawOverride
          .map((c: unknown) => String(c ?? '').trim().toUpperCase())
          .filter((c: string): c is ShiftCode => ['P', 'M', 'L', 'N'].includes(c))
      : [];
    const useOverride = overrideCycle.length > 0;
    const overrideStartStep = Math.max(0, (Number(body.overrideStartStep) || 1) - 1);
    const overrideStaggerStep = Math.max(0, Number(body.overrideStaggerStep) || 0);
    const overrideSkipNonShift =
      body.overrideSkipNonShift !== undefined ? Boolean(body.overrideSkipNonShift) : true;

    const unitTitlePart =
      requestedUnit === 'Satgas Linmas Kecamatan'
        ? 'SATGAS LINMAS KECAMATAN MANDALAJATI'
        : `SATLINMAS KELURAHAN ${requestedUnit.toUpperCase()}`;

    let shiftSeq = 0;
    const generatedMembers = sourceSchedule.members.map((m, idx) => {
      const safeDays = Array.isArray(m.days) ? m.days : [];
      const isNonShiftMember =
        m.assignmentType === 'non_shift' ||
        (safeDays.filter((c) => c === 'N').length >= 5 &&
          safeDays.filter((c) => c === 'P' || c === 'M').length === 0);

      let nextDays: ShiftCode[];
      if (useOverride && !(overrideSkipNonShift && isNonShiftMember)) {
        const offset = (overrideStartStep + shiftSeq * overrideStaggerStep) % overrideCycle.length;
        shiftSeq++;
        nextDays = Array.from(
          { length: totalNextDays },
          (_, dIdx) => overrideCycle[(offset + dIdx) % overrideCycle.length]
        );
      } else {
        nextDays = continueMemberShiftDaysServer(
          safeDays,
          nextYear,
          nextMonth,
          sourceSchedule.year,
          sourceSchedule.month
        );
      }

      return {
        no: m.no || idx + 1,
        nama: m.nama,
        pppkPw: Boolean(m.pppkPw),
        ...(m.assignmentType ? { assignmentType: m.assignmentType } : {}),
        days: nextDays,
      };
    });

    const nextScheduleId = `${requestedUnit}::${nextYear}-${String(nextMonth).padStart(2, '0')}`;
    const generatedSchedule: UnitShiftSchedule = {
      id: nextScheduleId,
      unitTugas: requestedUnit,
      year: nextYear,
      month: nextMonth,
      title: `JADWAL PIKET ANGGOTA ${unitTitlePart} BULAN ${formatMonthYearId(nextYear, nextMonth)}`,
      note: sourceSchedule.note,
      signatoryTitle: sourceSchedule.signatoryTitle,
      signatoryName: sourceSchedule.signatoryName,
      signatoryNip: sourceSchedule.signatoryNip,
      ...(sourceSchedule.shiftLegend ? { shiftLegend: sourceSchedule.shiftLegend } : {}),
      tte: buildScheduleAutomaticTte({
        scheduleId: nextScheduleId,
        unitTugas: requestedUnit,
        year: nextYear,
        month: nextMonth,
        memberCount: sourceSchedule.members.length,
        signerName: sourceSchedule.signatoryName,
        signerTitle: sourceSchedule.signatoryTitle,
        signerNip: sourceSchedule.signatoryNip,
        fallbackSignerName: user.namaLengkap,
        schema: db,
      }),
      members: generatedMembers,
      sourceType: 'auto',
      updatedBy: user.namaLengkap,
      updatedAt: new Date().toISOString(),
    };

    if (!Array.isArray(db.schedules)) db.schedules = [];
    const existingIdx = db.schedules.findIndex((s) => s.id === generatedSchedule.id);
    if (existingIdx >= 0) {
      db.schedules[existingIdx] = generatedSchedule;
    } else {
      db.schedules.unshift(generatedSchedule);
    }
    dbManager.saveSchedule(db, generatedSchedule);
    recordAuditLog(user, {
      action: 'Auto-Generate Jadwal Piket',
      category: 'sistem',
      targetId: generatedSchedule.id,
      targetLabel: `${generatedSchedule.unitTugas} (${generatedSchedule.year}-${String(generatedSchedule.month).padStart(2, '0')})`,
      details: `Membuat jadwal piket otomatis ${generatedSchedule.unitTugas} periode ${generatedSchedule.month}/${generatedSchedule.year} (${generatedSchedule.members.length} personel).`,
    });
    saveDatabase();

    broadcastScheduleScoped(generatedSchedule.unitTugas, generatedSchedule);

    res.status(201).json({
      schedule: generatedSchedule,
      cycleMode: useOverride ? 'override' : 'continued',
    });
  });

  // Face Verification Settings (Dynamic Admin Thresholds & Manual Fallback Toggle)
  app.get('/api/attendance/face-settings', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const settings = normalizeFaceVerificationSettings(db.faceVerificationSettings);
    res.json({
      settings,
      isP3kEligible: isUserP3kEligible(user),
    });
  });

  app.put('/api/attendance/face-settings', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({
        error:
          'Hanya Super Admin yang dapat mengubah kebijakan metode absensi (Wajah / Manual) dan threshold biometrik.',
      });
      return;
    }
    const currentSettings = normalizeFaceVerificationSettings(db.faceVerificationSettings);
    const {
      minSimilarity,
      minLiveness,
      minAntispoof,
      allowFaceAttendance,
      allowManualFallback,
      requireActiveLiveness,
      challengeCount,
      strictAntiSpoof,
      preferredEngine,
      arcfaceOnnxUrl,
      minifasnetOnnxUrl,
      minAttendanceRadiusMeters,
      maxAttendanceRadiusMeters,
    } = req.body ?? {};

    const isValidModelUrl = (val: string) =>
      val === '' || val.startsWith('/') || /^https?:\/\//i.test(val);

    const nextArcfaceUrl =
      typeof arcfaceOnnxUrl === 'string'
        ? arcfaceOnnxUrl.trim().slice(0, 500)
        : currentSettings.arcfaceOnnxUrl;
    const nextMinifasnetUrl =
      typeof minifasnetOnnxUrl === 'string'
        ? minifasnetOnnxUrl.trim().slice(0, 500)
        : currentSettings.minifasnetOnnxUrl;

    if (!isValidModelUrl(nextArcfaceUrl ?? '') || !isValidModelUrl(nextMinifasnetUrl ?? '')) {
      res.status(400).json({
        error: 'URL model ONNX harus diawali https://, http://, atau / (atau dikosongkan untuk menghapus).',
      });
      return;
    }

    const nextMinRadius =
      minAttendanceRadiusMeters !== undefined && minAttendanceRadiusMeters !== null
        ? Math.round(Number(minAttendanceRadiusMeters))
        : currentSettings.minAttendanceRadiusMeters ?? 0;
    const nextMaxRadius =
      maxAttendanceRadiusMeters !== undefined && maxAttendanceRadiusMeters !== null
        ? Math.round(Number(maxAttendanceRadiusMeters))
        : currentSettings.maxAttendanceRadiusMeters ?? OFFICE_GEOFENCE_RADIUS_METERS;

    if (
      !Number.isFinite(nextMinRadius) ||
      !Number.isFinite(nextMaxRadius) ||
      nextMinRadius < 0 ||
      nextMinRadius > 5000 ||
      nextMaxRadius < 10 ||
      nextMaxRadius > 10000 ||
      nextMinRadius >= nextMaxRadius
    ) {
      res.status(400).json({
        error:
          'Radius absensi tidak valid. Minimal 0–5000 m, maksimal 10–10000 m, dan radius minimal harus lebih kecil dari radius maksimal.',
      });
      return;
    }

    const nextAllowFace =
      typeof allowFaceAttendance === 'boolean'
        ? allowFaceAttendance
        : currentSettings.allowFaceAttendance;
    const nextAllowManual =
      typeof allowManualFallback === 'boolean'
        ? allowManualFallback
        : currentSettings.allowManualFallback;

    if (!nextAllowFace && !nextAllowManual) {
      res.status(400).json({
        error:
          'Minimal satu metode absensi (Verifikasi Wajah atau Manual) harus aktif agar anggota tetap bisa absen.',
      });
      return;
    }

    const nextSettings = normalizeFaceVerificationSettings({
      minSimilarity: minSimilarity ?? currentSettings.minSimilarity,
      minLiveness: minLiveness ?? currentSettings.minLiveness,
      minAntispoof: minAntispoof ?? currentSettings.minAntispoof,
      allowFaceAttendance: nextAllowFace,
      allowManualFallback: nextAllowManual,
      requireActiveLiveness:
        typeof requireActiveLiveness === 'boolean'
          ? requireActiveLiveness
          : currentSettings.requireActiveLiveness,
      challengeCount:
        challengeCount === 2 || challengeCount === 1
          ? challengeCount
          : currentSettings.challengeCount,
      strictAntiSpoof:
        typeof strictAntiSpoof === 'boolean'
          ? strictAntiSpoof
          : currentSettings.strictAntiSpoof,
      preferredEngine:
        preferredEngine === 'auto' || preferredEngine === 'human' || preferredEngine === 'onnx'
          ? preferredEngine
          : currentSettings.preferredEngine,
      arcfaceOnnxUrl: nextArcfaceUrl,
      minifasnetOnnxUrl: nextMinifasnetUrl,
      minAttendanceRadiusMeters: nextMinRadius,
      maxAttendanceRadiusMeters: nextMaxRadius,
      updatedAt: new Date().toISOString(),
      updatedBy: actor.namaLengkap,
    });
    db.faceVerificationSettings = nextSettings;

    const modeLabel =
      nextSettings.allowFaceAttendance && nextSettings.allowManualFallback
        ? 'Keduanya Aktif (Wajah & Manual)'
        : nextSettings.allowFaceAttendance
          ? 'Wajib Wajah Saja (Manual Nonaktif)'
          : 'Wajib Manual Saja (Wajah Nonaktif)';

    if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      actorId: actor.id,
      actorName: actor.namaLengkap,
      actorRole: actor.role,
      action: 'Ubah Pengaturan Metode & Verifikasi Absensi',
      category: 'sistem',
      targetLabel: modeLabel,
      details: `Mode: ${modeLabel} · Kemiripan >= ${Math.round(
        nextSettings.minSimilarity * 100
      )}%, Liveness >= ${Math.round(nextSettings.minLiveness * 100)}%, Anti-Spoof >= ${Math.round(
        nextSettings.minAntispoof * 100
      )}%`,
      createdAt: nextSettings.updatedAt!,
    });
    if (db.auditLogs.length > 500) db.auditLogs.length = 500;

    saveDatabase();
    broadcastToRoles(['super_admin', 'admin_kelurahan', 'anggota'], {
      type: 'face_settings:updated',
      payload: nextSettings,
    });
    const enrolledUserCount = db.users.filter(
      (u) => u.role === 'anggota' && (Boolean(u.faceRegistered) || (Array.isArray(u.faceEmbeddings) && u.faceEmbeddings.length > 0))
    ).length;
    res.json({
      message: `Pengaturan absensi (${modeLabel}) berhasil disimpan. Seluruh data daftar wajah (${enrolledUserCount} anggota) tetap aman tersimpan.`,
      settings: nextSettings,
      enrolledUserCount,
    });
  });

  // Employee Own Face Profile (Embeddings kept private to authenticated employee only)
  app.get('/api/attendance/face-profile', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({ error: 'Profil wajah hanya tersedia untuk akun Anggota.' });
      return;
    }
    const embeddings = Array.isArray(user.faceEmbeddings) ? user.faceEmbeddings : [];
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      faceRegistered: Boolean(user.faceRegistered || embeddings.length > 0),
      faceSampleCount: embeddings.length,
      faceRegisteredAt: user.faceRegisteredAt,
      faceSampleUrl: user.faceSampleUrl,
      faceEmbeddings: embeddings,
      allowFaceReenroll: Boolean(user.allowFaceReenroll),
      isP3kEligible: isUserP3kEligible(user),
    });
  });

  // Single-use timed challenge token for live Face Verification (anti-replay / freshness guard)
  app.post('/api/attendance/face-challenge', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({
        error: 'Sesi verifikasi wajah hanya tersedia untuk akun Anggota.',
      });
      return;
    }
    const faceSettings = normalizeFaceVerificationSettings(db.faceVerificationSettings);
    if (!faceSettings.allowFaceAttendance) {
      res.status(403).json({
        error:
          'Absensi Verifikasi Wajah sedang dinonaktifkan oleh Super Admin. Gunakan Absensi Manual (Kamera Langsung).',
        faceDisabled: true,
      });
      return;
    }
    const rawPurpose = req.body?.purpose;
    const purpose: 'clock_in' | 'clock_out' =
      rawPurpose === 'clock_out' ? 'clock_out' : 'clock_in';
    const issued = issueFaceScanChallenge(
      user.id,
      purpose,
      faceSettings.challengeCount === 2 ? 2 : 1
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      challengeToken: issued.challengeToken,
      purpose,
      expiresAt: issued.expiresAt,
      ttlSeconds: issued.ttlSeconds,
      challenges: faceSettings.requireActiveLiveness ? issued.challenges : [],
      requireActiveLiveness: Boolean(faceSettings.requireActiveLiveness),
      strictAntiSpoof: Boolean(faceSettings.strictAntiSpoof),
      preferredEngine: faceSettings.preferredEngine || 'auto',
    });
  });

  // Multi-Enrollment Face Registration (3-5 Face Embeddings via @vladmandic/human — ONE-TIME ONLY unless authorized by Super Admin)
  app.post('/api/attendance/face-register', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({
        error: 'Pendaftaran wajah hanya tersedia untuk akun Anggota.',
      });
      return;
    }

    // Izinkan akun lama dengan < 3 sampel untuk melengkapi pendaftaran 3-5 sampel 1 kali,
    // lalu kunci permanen setelah >= 3 sampel tersimpan kecuali diizinkan Super Admin.
    const existingSampleCount = Array.isArray(user.faceEmbeddings) ? user.faceEmbeddings.length : 0;
    const alreadyFullyEnrolled = existingSampleCount >= 3;
    if (alreadyFullyEnrolled && !user.allowFaceReenroll) {
      res.status(403).json({
        error:
          'Wajah Anda sudah terdaftar dan terkunci. Pendaftaran wajah hanya dapat dilakukan sekali kecuali diizinkan oleh Super Admin untuk mengubah wajah.',
        faceLocked: true,
      });
      return;
    }

    const { embeddings, fotoUrl } = req.body ?? {};
    const nowIso = new Date().toISOString();

    let sanitizedPhoto: string | undefined;
    if (fotoUrl !== undefined && fotoUrl !== null && String(fotoUrl).trim() !== '') {
      const checkFoto = sanitizeImageUrl(fotoUrl);
      if (!checkFoto.valid) {
        res.status(400).json({ error: 'Format foto sampel wajah tidak valid.' });
        return;
      }
      sanitizedPhoto = checkFoto.value;
    }

    if (Array.isArray(embeddings)) {
      if (embeddings.length < 3 || embeddings.length > 5) {
        res.status(400).json({
          error: 'Pendaftaran wajah membutuhkan minimal 3 hingga 5 sampel wajah yang valid.',
        });
        return;
      }
      const cleanedEmbeddings: number[][] = [];
      for (const sample of embeddings) {
        if (!Array.isArray(sample) || sample.length < 64 || sample.length > 2048) {
          res.status(400).json({
            error: 'Format vektor wajah (embedding) tidak valid. Silakan ulangi pengambilan sampel.',
          });
          return;
        }
        const vec = sample.map((v) => Number(v));
        if (!vec.every((v) => Number.isFinite(v))) {
          res.status(400).json({
            error: 'Data vektor wajah mengandung nilai tidak valid. Silakan ulangi pemindaian.',
          });
          return;
        }
        cleanedEmbeddings.push(vec.map((v) => Math.round(v * 1e6) / 1e6));
      }

      // 1. Cek konsistensi antar 3-5 sampel: tidak boleh identik beku & harus milik 1 orang yang sama
      let minPairSim = 1;
      for (let i = 0; i < cleanedEmbeddings.length; i++) {
        for (let j = i + 1; j < cleanedEmbeddings.length; j++) {
          const pair = computeHumanSimilarityServer(cleanedEmbeddings[i], cleanedEmbeddings[j]);
          if (pair.exactCopy) {
            res.status(400).json({
              error:
                'Sampel wajah terdeteksi identik (indikasi kamera beku/duplikasi). Ambil 3–5 pose ringan secara langsung.',
            });
            return;
          }
          if (pair.similarity < minPairSim) {
            minPairSim = pair.similarity;
          }
        }
      }
      if (minPairSim < 0.52) {
        res.status(400).json({
          error:
            'Sampel wajah tidak konsisten (terdeteksi seperti wajah berbeda). Pastikan ke-3 sampai 5 sampel adalah wajah Anda sendiri dengan pencahayaan cukup.',
        });
        return;
      }

      // 2. Cek duplikasi wajah lintas akun (1 wajah tidak boleh didaftarkan pada 2 akun anggota berbeda)
      const CROSS_ACCOUNT_DUP_THRESHOLD = 0.78;
      let duplicateOwner: StoredUser | null = null;
      let duplicateSim = 0;
      for (const other of db.users) {
        if (other.id === user.id || other.role !== 'anggota') continue;
        if (!Array.isArray(other.faceEmbeddings) || other.faceEmbeddings.length === 0) continue;
        let bestWithOther = 0;
        for (const newSample of cleanedEmbeddings) {
          for (const otherSample of other.faceEmbeddings) {
            if (!Array.isArray(otherSample) || otherSample.length !== newSample.length) continue;
            const cmp = computeHumanSimilarityServer(newSample, otherSample);
            if (cmp.similarity > bestWithOther) bestWithOther = cmp.similarity;
          }
        }
        if (bestWithOther >= CROSS_ACCOUNT_DUP_THRESHOLD && bestWithOther > duplicateSim) {
          duplicateSim = bestWithOther;
          duplicateOwner = other;
        }
      }
      if (duplicateOwner) {
        recordAuditLog(user, {
          category: 'akun',
          action: 'Blokir Pendaftaran Wajah Ganda',
          targetId: user.id,
          targetLabel: user.namaLengkap,
          details: `Pendaftaran wajah ${user.namaLengkap} ditolak karena cocok (${Math.round(
            duplicateSim * 100
          )}%) dengan wajah yang sudah terdaftar pada akun anggota lain (${duplicateOwner.namaLengkap}).`,
        });
        saveDatabase();
        res.status(409).json({
          error:
            'Wajah ini sudah terdaftar pada akun anggota lain. Satu wajah hanya dapat digunakan untuk satu akun. Hubungi Super Admin jika terjadi kekeliruan.',
          duplicateFaceAccount: true,
        });
        return;
      }

      user.faceEmbeddings = cleanedEmbeddings;
      user.faceRegistered = true;
      user.faceRegisteredAt = nowIso;
      user.allowFaceReenroll = false;
      if (sanitizedPhoto) {
        user.faceSampleUrl = sanitizedPhoto;
      }
      saveDatabase();
      res.json({
        message: `Pendaftaran wajah berhasil (${cleanedEmbeddings.length} sampel tersimpan & dikunci).`,
        faceSampleCount: cleanedEmbeddings.length,
        allowFaceReenroll: false,
        user: sanitizeUser(user),
      });
      return;
    }

    res.status(400).json({
      error:
        'Pendaftaran wajah wajib menyertakan 3–5 sampel vektor wajah (embedding) hasil pemindaian langsung.',
    });
  });

  app.post('/api/attendance/clock-in', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({
        error:
          'Hanya Anggota Satgas Linmas, Satlinmas Kelurahan, dan Linmas RW yang dapat mengisi absensi piket.',
      });
      return;
    }

    // Anti-curang #1: Blokir absensi jika sedang Izin resmi yang sudah disetujui Admin hari ini
    const approvedLeaveToday = getApprovedLeaveForUserToday(user.id);
    if (approvedLeaveToday) {
      res.status(403).json({
        error: `Anda sedang dalam status ${formatApprovedLeaveLabel(approvedLeaveToday)} sehingga tidak dapat melakukan absensi hari ini.`,
      });
      return;
    }

    // Anti-curang #2: Cegah absensi ganda jika masih ada sesi piket aktif ('Bertugas')
    const existingActiveAtt = db.attendance.find(
      (a) => a.userId === user.id && a.status === 'Bertugas'
    );
    if (existingActiveAtt) {
      res.status(409).json({
        error: `Anda masih memiliki sesi piket aktif (Shift ${existingActiveAtt.shift}, masuk ${existingActiveAtt.jamMasukWib || ''} WIB). Klik "Akhiri Piket" terlebih dahulu sebelum absen lagi.`,
        duplicateAttendance: true,
      });
      return;
    }

    const {
      shift,
      catatan,
      fotoUrl,
      foto_bukti,
      kegiatanFleksibel,
      latitude,
      longitude,
      accuracyMeters,
      geoSamples,
      geoTampered,
      isDinasLuar,
      dinasLuarLokasi,
      dinasLuarKeterangan,
      dinasLuarTanggalMulai,
      dinasLuarTanggalSelesai,
      dinasLuarJamMulai,
      dinasLuarJamSelesai,
      isWfh,
      wfhKeterangan,
      wfhTanggalList,
      metode_absen,
      skor_kemiripan,
      skor_liveness,
      skor_antispoof,
      liveEmbedding,
      faceChallengeToken,
    } = req.body ?? {};

    const faceSettings = normalizeFaceVerificationSettings(db.faceVerificationSettings);
    const metodeAbsen: 'wajah' | 'manual' = metode_absen === 'wajah' ? 'wajah' : 'manual';
    if (metodeAbsen === 'manual' && !faceSettings.allowManualFallback) {
      res.status(403).json({
        error:
          'Absensi manual sedang dinonaktifkan oleh Super Admin. Seluruh anggota wajib menggunakan Verifikasi Wajah Langsung.',
        manualDisabled: true,
      });
      return;
    }
    if (metodeAbsen === 'wajah' && !faceSettings.allowFaceAttendance) {
      res.status(403).json({
        error:
          'Absensi Verifikasi Wajah sedang dinonaktifkan oleh Super Admin. Silakan gunakan Absensi Manual (Kamera Langsung).',
        faceDisabled: true,
      });
      return;
    }

    const rawPhotoInput = foto_bukti || fotoUrl;
    const checkFoto = sanitizeImageUrl(rawPhotoInput);
    if (!checkFoto.valid || !checkFoto.value) {
      res.status(400).json({
        error: 'Foto bukti kehadiran wajib dilampirkan saat absen.',
      });
      return;
    }
    // Anti-curang: Cegah penggunaan ulang foto absensi lama (hash SHA-256)
    if (isReusedAttendancePhoto(user.id, checkFoto.value)) {
      res.status(403).json({
        error:
          'Foto bukti ini sudah pernah digunakan pada absensi sebelumnya. Ambil foto langsung di lokasi sekarang.',
        reusedPhoto: true,
      });
      return;
    }

    let parsedSimilarity: number | undefined;
    let parsedLiveness: number | undefined;
    let parsedAntispoof: number | undefined;
    if (metodeAbsen === 'wajah') {
      // Validasi token sesi tantangan sekali pakai berbatas waktu (maks 90 detik)
      const challengeCheck = consumeFaceScanChallenge(faceChallengeToken, user.id, 'clock_in');
      if (!challengeCheck.ok) {
        res.status(403).json({
          error:
            challengeCheck.error ||
            'Sesi verifikasi wajah tidak valid atau sudah kedaluwarsa. Ulangi pemindaian wajah.',
          challengeExpired: true,
        });
        return;
      }

      // Verifikasi langsung vektor embedding di server agar skor kemiripan tidak bisa dipalsukan dari client
      const embCheck = verifyLiveFaceEmbeddingOnServer(liveEmbedding, user.faceEmbeddings);
      if (!embCheck.valid) {
        res.status(embCheck.exactReplay ? 403 : 400).json({
          error: embCheck.error || 'Verifikasi vektor wajah gagal. Ulangi pemindaian.',
          faceNotEnrolled: !Array.isArray(user.faceEmbeddings) || user.faceEmbeddings.length < 3,
          replayDetected: embCheck.exactReplay,
        });
        return;
      }

      const normalizePct = (v: unknown): number | undefined => {
        const num = typeof v === 'number' ? v : Number(v);
        if (!Number.isFinite(num) || num < 0 || num > 100) return undefined;
        return Math.round(num * 10) / 10;
      };
      // Gunakan skor kemiripan hasil hitung langsung server (anti-spoof payload client)
      parsedSimilarity = embCheck.similarityPct;
      const clientSim = normalizePct(skor_kemiripan);
      if (clientSim !== undefined && Math.abs(clientSim - parsedSimilarity) > 15) {
        res.status(403).json({
          error: 'Ketidakcocokan verifikasi biometrik terdeteksi. Ulangi pemindaian wajah langsung.',
        });
        return;
      }
      parsedLiveness = normalizePct(skor_liveness);
      parsedAntispoof = normalizePct(skor_antispoof);
      if (parsedLiveness === undefined || parsedAntispoof === undefined) {
        res.status(400).json({
          error: 'Skor liveness / anti-spoofing tidak valid. Silakan ulangi pemindaian wajah.',
        });
        return;
      }
      const reqSimPct = Math.round(faceSettings.minSimilarity * 100);
      const reqLivePct = Math.round(faceSettings.minLiveness * 100);
      const reqAntiPct = Math.round(faceSettings.minAntispoof * 100);
      if (parsedLiveness + 0.5 < reqLivePct || parsedAntispoof + 0.5 < reqAntiPct) {
        res.status(403).json({
          error:
            'Wajah tidak terdeteksi asli, pastikan pencahayaan cukup dan tidak menggunakan foto.',
          antiSpoofFailed: true,
        });
        return;
      }
      if (parsedSimilarity + 0.5 < reqSimPct) {
        res.status(403).json({
          error: `Kemiripan wajah (${parsedSimilarity}%) di bawah batas minimum Admin (${reqSimPct}%).`,
          similarityFailed: true,
        });
        return;
      }
    }

    const dinasLuarMode = Boolean(isDinasLuar);
    const wfhMode = Boolean(isWfh);
    if (wfhMode && dinasLuarMode) {
      res.status(400).json({
        error: 'Pilih salah satu mode saja: Mode WFH (Khusus P3K) atau Mode Dinas Luar.',
      });
      return;
    }
    if (wfhMode && !isUserP3kEligible(user)) {
      res.status(403).json({
        error: 'Mode WFH hanya tersedia khusus untuk pegawai P3K yang ditetapkan Admin.',
      });
      return;
    }
    const cleanWfhKet = String(wfhKeterangan ?? '').trim();
    if (wfhMode && (cleanWfhKet.length < 5 || cleanWfhKet.length > 400)) {
      res.status(400).json({
        error: 'Untuk absensi WFH P3K, uraian rencana kerja / tugas WFH wajib diisi (5–400 karakter).',
      });
      return;
    }

    const bypassOfficeGeofence = dinasLuarMode || wfhMode;
    const parsedLat =
      typeof latitude === 'number' && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90
        ? latitude
        : undefined;
    const parsedLng =
      typeof longitude === 'number' && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
        ? longitude
        : undefined;
    const parsedAccuracy =
      typeof accuracyMeters === 'number' && Number.isFinite(accuracyMeters) && accuracyMeters >= 0
        ? accuracyMeters
        : undefined;
    const parsedSamples = parseServerGpsSamples(geoSamples);
    const tamperedFlag = Boolean(geoTampered);

    // Deteksi Fake GPS / Mock Location langsung di server (berlaku bila koordinat dikirim)
    const fakeGpsCheck = detectFakeGpsServer({
      userId: user.id,
      lat: parsedLat,
      lng: parsedLng,
      accuracyMeters: parsedAccuracy,
      geoSamples: parsedSamples,
      geoTampered: tamperedFlag,
    });
    if (fakeGpsCheck.suspected) {
      res.status(403).json({
        error: `Fake GPS / lokasi palsu terdeteksi! ${fakeGpsCheck.reasons[0]} Matikan aplikasi Fake GPS / Mock Location lalu deteksi GPS ulang.`,
        fakeGpsDetected: true,
        reasons: fakeGpsCheck.reasons,
      });
      return;
    }

    let detectedKelurahan: string | undefined;
    let distanceKm: number | undefined;
    if (parsedLat !== undefined && parsedLng !== undefined) {
      if (!bypassOfficeGeofence && parsedAccuracy === undefined) {
        res.status(403).json({
          error:
            'Data akurasi GPS tidak terbaca (indikasi manipulasi lokasi). Aktifkan GPS akurasi tinggi dan deteksi ulang lokasi.',
          fakeGpsDetected: true,
        });
        return;
      }
      if (!bypassOfficeGeofence && parsedSamples.length === 0) {
        res.status(403).json({
          error:
            'Sampel GPS real-time tidak terbaca. Klik Deteksi GPS ulang sebelum melakukan absensi.',
          fakeGpsDetected: true,
        });
        return;
      }

      const geo = checkMandalajatiGeofenceServer(parsedLat, parsedLng, parsedAccuracy, {
        minRadiusMeters: faceSettings.minAttendanceRadiusMeters,
        maxRadiusMeters: faceSettings.maxAttendanceRadiusMeters,
      });
      detectedKelurahan = geo.nearestKelurahan;
      distanceKm = geo.distanceKm;

      // Simpan histori titik GPS valid untuk deteksi lompatan lokasi (teleportasi) berikutnya
      while (attendanceGeoHistoryStore.size >= 500) {
        const oldestKey = attendanceGeoHistoryStore.keys().next().value;
        if (oldestKey === undefined) break;
        attendanceGeoHistoryStore.delete(oldestKey);
      }
      attendanceGeoHistoryStore.set(user.id, { lat: parsedLat, lng: parsedLng, at: Date.now() });

      if (!bypassOfficeGeofence && geo.accuracyTooLow) {
        res.status(403).json({
          error: `Sinyal GPS terlalu lemah (±${Math.round(
            parsedAccuracy ?? 0
          )} m, batas maksimal ${MAX_ALLOWED_GPS_ACCURACY_METERS} m). Pindah ke area terbuka dekat kantor lalu deteksi GPS ulang.`,
          accuracyTooLow: true,
        });
        return;
      }

      if (!bypassOfficeGeofence && !geo.inside) {
        if (geo.tooClose) {
          res.status(403).json({
            error: `Lokasi Anda terlalu dekat dengan titik kantor (${formatDistanceServer(
              geo.distanceMeters
            )} dari ${geo.nearestOfficeName}, batas minimal ${geo.minRadiusMeters} m).`,
            outsideMandalajati: true,
            nearestKelurahan: geo.nearestKelurahan,
            nearestOfficeName: geo.nearestOfficeName,
            distanceMeters: geo.distanceMeters,
            distanceKm: geo.distanceKm,
          });
          return;
        }
        res.status(403).json({
          error: `Maaf kamu tidak berada di wilayah kantor. Lokasi Anda berjarak ${formatDistanceServer(
            geo.distanceMeters
          )} dari ${geo.nearestOfficeName} (batas maksimal ${geo.maxRadiusMeters} m dari Kantor Kecamatan Mandalajati atau Kantor Kelurahan).`,
          outsideMandalajati: true,
          nearestKelurahan: geo.nearestKelurahan,
          nearestOfficeName: geo.nearestOfficeName,
          distanceMeters: geo.distanceMeters,
          distanceKm: geo.distanceKm,
        });
        return;
      }
    } else if (!bypassOfficeGeofence) {
      res.status(400).json({
        error:
          'Akses lokasi GPS akurasi tinggi wajib aktif untuk memastikan Anda berada sangat dekat (≤ 150 m) dengan Kantor Kecamatan Mandalajati atau Kantor Kelurahan.',
      });
      return;
    }

    const cleanDinasLokasi = String(dinasLuarLokasi ?? '').trim();
    const cleanDinasKet = String(dinasLuarKeterangan ?? '').trim();
    if (dinasLuarMode && (cleanDinasLokasi.length < 3 || cleanDinasKet.length < 5)) {
      res.status(400).json({
        error:
          'Untuk absensi Dinas Luar, lokasi tujuan dan keterangan surat tugas/kegiatan wajib diisi.',
      });
      return;
    }
    if (dinasLuarMode && (cleanDinasLokasi.length > 150 || cleanDinasKet.length > 400)) {
      res.status(400).json({
        error:
          'Lokasi Dinas Luar maksimal 150 karakter dan keterangan surat tugas maksimal 400 karakter.',
      });
      return;
    }

    const isoDateRe = /^\d{4}-\d{2}-\d{2}$/;
    const hmTimeRe = /^\d{2}:\d{2}$/;
    const cleanDinasTglMulai = dinasLuarMode && isoDateRe.test(String(dinasLuarTanggalMulai ?? '').trim())
      ? String(dinasLuarTanggalMulai).trim()
      : undefined;
    const cleanDinasTglSelesai = dinasLuarMode && isoDateRe.test(String(dinasLuarTanggalSelesai ?? '').trim())
      ? String(dinasLuarTanggalSelesai).trim()
      : undefined;
    if (cleanDinasTglMulai && cleanDinasTglSelesai && cleanDinasTglSelesai < cleanDinasTglMulai) {
      res.status(400).json({
        error: 'Tanggal selesai Dinas Luar tidak boleh lebih awal dari tanggal mulai.',
      });
      return;
    }
    const cleanDinasJamMulai = dinasLuarMode && hmTimeRe.test(String(dinasLuarJamMulai ?? '').trim())
      ? String(dinasLuarJamMulai).trim()
      : undefined;
    const cleanDinasJamSelesai = dinasLuarMode && hmTimeRe.test(String(dinasLuarJamSelesai ?? '').trim())
      ? String(dinasLuarJamSelesai).trim()
      : undefined;

    const cleanWfhTanggalList: string[] | undefined = wfhMode
      ? Array.from(
          new Set(
            (Array.isArray(wfhTanggalList) ? wfhTanggalList : [])
              .map((d) => String(d ?? '').trim())
              .filter((d) => isoDateRe.test(d))
          )
        )
          .sort()
          .slice(0, 31)
      : undefined;

    const validShift: 'Pagi' | 'Malam' | 'Non Shift' = wfhMode || dinasLuarMode
      ? 'Non Shift'
      : shift === 'Malam'
        ? 'Malam'
        : shift === 'Non Shift'
          ? 'Non Shift'
          : 'Pagi';
    const jamShift: AttendanceRecord['jamShift'] = dinasLuarMode
      ? cleanDinasJamMulai && cleanDinasJamSelesai
        ? `${cleanDinasJamMulai}–${cleanDinasJamSelesai} (Dinas Luar)`
        : cleanDinasJamMulai
          ? `Mulai ${cleanDinasJamMulai} (Dinas Luar)`
          : 'Dinas Luar (Mandiri)'
      : wfhMode
        ? 'WFH (Jadwal Sendiri)'
        : validShift === 'Pagi'
          ? '07:00–19:00'
          : validShift === 'Malam'
            ? '19:00–07:00'
            : '08:00–16:00 (Fleksibel)';

    // Unit tugas dan nama anggota otomatis dikunci sesuai akun yang masuk
    const targetUnit: UnitAbsensi = user.unitTugas || user.kelurahan || 'Satgas Linmas Kecamatan';

    const now = new Date();
    const nowIso = now.toISOString();
    const wibParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const getPart = (type: string) => wibParts.find((p) => p.type === type)?.value || '00';
    const wibYear = Number(getPart('year')) || 2026;
    const wibMonth = Number(getPart('month')) || 12;
    const wibDay = Number(getPart('day')) || 1;
    const wibHour = Number(getPart('hour')) % 24;
    const wibMinute = Number(getPart('minute'));
    const totalMins = wibHour * 60 + wibMinute;
    const jamMasukWib = `${String(wibHour).padStart(2, '0')}:${String(wibMinute).padStart(2, '0')}`;
    const tanggalWib = `${getPart('year')}-${getPart('month')}-${getPart('day')}`;

    // Wajib sesuai jadwal piket hari ini KECUALI mengaktifkan Mode Dinas Luar, Mode WFH P3K,
    // atau lanjutan pagi (00:00–06:59 WIB) dari jadwal Piket Malam hari sebelumnya
    let resolvedTodayCode: string | null = null;
    if (!dinasLuarMode && !wfhMode) {
      const getMemberCode = (year: number, month: number, day: number): string | null => {
        const sched = (db.schedules || []).find(
          (s) => s.unitTugas === targetUnit && s.year === year && s.month === month
        );
        const member = sched?.members.find((m) =>
          isSameServerScheduleName(user.namaLengkap, m.nama)
        );
        if (!member) return null;
        const idx = Math.min((member.days.length || 31) - 1, Math.max(0, day - 1));
        return member.days[idx] || 'L';
      };

      const todayCode = getMemberCode(wibYear, wibMonth, wibDay);
      resolvedTodayCode = todayCode;
      const prevDate = new Date(Date.UTC(wibYear, wibMonth - 1, wibDay - 1));
      const prevCode = getMemberCode(
        prevDate.getUTCFullYear(),
        prevDate.getUTCMonth() + 1,
        prevDate.getUTCDate()
      );
      const isNightShiftCarryover =
        (!todayCode || todayCode === 'L') && prevCode === 'M' && wibHour < 7;

      if (!isNightShiftCarryover && (!todayCode || todayCode === 'L')) {
        res.status(403).json({
          error:
            todayCode === 'L'
              ? 'Hari ini jadwal Anda adalah Lepas Piket / Libur. Absensi hanya dapat dilakukan saat jadwal piket atau dengan mengaktifkan Mode Dinas Luar.'
              : 'Anda belum memiliki jadwal piket pada hari ini. Absensi hanya dapat dilakukan sesuai jadwal piket atau dengan mengaktifkan Mode Dinas Luar.',
        });
        return;
      }

      const expectedShift: 'Pagi' | 'Malam' | 'Non Shift' = isNightShiftCarryover
        ? 'Malam'
        : todayCode === 'P'
          ? 'Pagi'
          : todayCode === 'M'
            ? 'Malam'
            : 'Non Shift';
      if (validShift !== expectedShift) {
        res.status(400).json({
          error: `Shift absen tidak sesuai jadwal hari ini (jadwal Anda: ${expectedShift}). Aktifkan Mode Dinas Luar bila bertugas di luar jadwal.`,
        });
        return;
      }
    }

    // Aturan jam buka absen masuk (khusus jadwal piket reguler; Dinas Luar & WFH memakai jadwal mandiri):
    // - Shift Pagi (12 jam: 07:00–19:00 WIB): dibuka 06:00–18:59 WIB
    // - Shift Malam (12 jam: 19:00–07:00 WIB): dibuka 18:00–23:59 WIB & lanjutan telat 00:00–06:59 WIB (blokir 07:00–17:59 WIB)
    // - Non Shift (8 jam: 08:00–16:00 WIB atau fleksibel): dibuka >= 07:00 WIB kecuali kegiatanFleksibel
    if (!dinasLuarMode && !wfhMode) {
      if (validShift === 'Pagi') {
        if (totalMins < 6 * 60) {
          res.status(403).json({
            error: 'Absensi Shift Pagi (07:00–19:00 WIB · 12 jam) baru dibuka mulai pukul 06:00 WIB.',
          });
          return;
        }
        if (totalMins >= 19 * 60) {
          res.status(403).json({
            error: 'Waktu Shift Pagi (07:00–19:00 WIB) telah berakhir pada pukul 19:00 WIB.',
          });
          return;
        }
      } else if (validShift === 'Malam') {
        if (totalMins >= 7 * 60 && totalMins < 18 * 60) {
          res.status(403).json({
            error:
              'Absensi Shift Malam (19:00–07:00 WIB · 12 jam) baru dibuka mulai pukul 18:00 WIB.',
          });
          return;
        }
      } else if (!kegiatanFleksibel && totalMins < 7 * 60) {
        res.status(403).json({
          error:
            'Absensi Non Shift (08:00–16:00 WIB · 8 jam) dibuka mulai pukul 07:00 WIB (atau aktifkan Mode Kegiatan/Pulang Fleksibel).',
        });
        return;
      }
    }

    // Anti-curang #3 (Otoritatif): Cegah absensi ganda pada tanggal WIB yang sama
    // Pengecualian sah hanya jika pagi hari (< 07:00 WIB) merupakan lanjutan telat Malam 1 yang sudah 'Selesai'
    // dan malam harinya (>= 18:00 WIB) anggota masuk Shift Malam 2 yang terjadwal hari ini.
    const sameDayRecords = db.attendance.filter(
      (a) => a.userId === user.id && a.tanggal === tanggalWib
    );
    if (sameDayRecords.length > 0) {
      const canStartTonightMalam2 =
        validShift === 'Malam' &&
        wibHour >= 18 &&
        (resolvedTodayCode === 'M' || dinasLuarMode) &&
        sameDayRecords.every(
          (a) =>
            a.shift === 'Malam' &&
            a.status === 'Selesai' &&
            Boolean(a.jamMasukWib) &&
            a.jamMasukWib! < '07:00'
        );
      if (!canStartTonightMalam2) {
        const latestSameDay = sameDayRecords[0];
        res.status(409).json({
          error: `Anda sudah tercatat melakukan absensi pada tanggal ${tanggalWib} (Shift ${latestSameDay.shift} · ${latestSameDay.status}). Absensi ganda di hari yang sama tidak diperbolehkan.`,
          duplicateAttendance: true,
        });
        return;
      }
    }

    let ketepatan: 'Tepat Waktu' | 'Telat' | 'Mandiri' = 'Tepat Waktu';
    let telatMenit = 0;

    if (dinasLuarMode || wfhMode) {
      ketepatan = 'Mandiri';
      telatMenit = 0;
    } else if (validShift === 'Pagi') {
      const cutoff = 7 * 60;
      if (totalMins > cutoff) {
        ketepatan = 'Telat';
        telatMenit = totalMins - cutoff;
      }
    } else if (validShift === 'Malam') {
      const cutoff = 19 * 60;
      if (totalMins > cutoff) {
        ketepatan = 'Telat';
        telatMenit = totalMins - cutoff;
      } else if (totalMins < 7 * 60) {
        ketepatan = 'Telat';
        telatMenit = 24 * 60 - cutoff + totalMins;
      }
    } else {
      if (!kegiatanFleksibel) {
        const cutoff = 8 * 60;
        if (totalMins > cutoff) {
          ketepatan = 'Telat';
          telatMenit = totalMins - cutoff;
        }
      }
    }

    const record: AttendanceRecord = {
      id: `att-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      namaAnggota: user.namaLengkap,
      unitTugas: targetUnit,
      kelurahan: KELURAHAN_LIST.includes(targetUnit as Kelurahan)
        ? (targetUnit as Kelurahan)
        : undefined,
      shift: validShift,
      jamShift,
      tanggal: tanggalWib,
      waktuMasuk: nowIso,
      fotoUrl: checkFoto.value,
      foto_bukti: checkFoto.value,
      catatan: catatan ? String(catatan).trim().slice(0, 300) : undefined,
      kegiatanFleksibel:
        validShift === 'Non Shift' ? Boolean(kegiatanFleksibel || wfhMode) : undefined,
      ketepatan,
      telatMenit,
      jamMasukWib,
      latitude: parsedLat,
      longitude: parsedLng,
      detectedKelurahan: wfhMode
        ? 'WFH (Khusus P3K)'
        : dinasLuarMode
          ? 'Luar Wilayah Mandalajati'
          : detectedKelurahan,
      distanceKm,
      isDinasLuar: dinasLuarMode,
      dinasLuarLokasi: dinasLuarMode ? cleanDinasLokasi : undefined,
      dinasLuarKeterangan: dinasLuarMode ? cleanDinasKet : undefined,
      dinasLuarTanggalMulai: dinasLuarMode ? cleanDinasTglMulai : undefined,
      dinasLuarTanggalSelesai: dinasLuarMode ? cleanDinasTglSelesai : undefined,
      dinasLuarJamMulai: dinasLuarMode ? cleanDinasJamMulai : undefined,
      dinasLuarJamSelesai: dinasLuarMode ? cleanDinasJamSelesai : undefined,
      isWfh: wfhMode,
      wfhKeterangan: wfhMode ? cleanWfhKet : undefined,
      wfhTanggalList:
        wfhMode && cleanWfhTanggalList && cleanWfhTanggalList.length > 0
          ? cleanWfhTanggalList
          : wfhMode
            ? [tanggalWib]
            : undefined,
      faceVerified: metodeAbsen === 'wajah',
      metode_absen: metodeAbsen,
      skor_kemiripan: metodeAbsen === 'wajah' ? parsedSimilarity : undefined,
      skor_liveness: metodeAbsen === 'wajah' ? parsedLiveness : undefined,
      skor_antispoof: metodeAbsen === 'wajah' ? parsedAntispoof : undefined,
      status: 'Bertugas',
    };
    db.attendance.unshift(record);
    if ((req.body || {}).autoClockOutEnabled === false) {
      if (!Array.isArray(db.autoClockOutDisabledIds)) db.autoClockOutDisabledIds = [];
      if (!db.autoClockOutDisabledIds.includes(record.id)) {
        db.autoClockOutDisabledIds.push(record.id);
      }
      record.autoClockOutDisabled = true;
    }
    if (metodeAbsen === 'wajah' && Array.isArray(liveEmbedding) && liveEmbedding.length >= 64) {
      recordClockInEmbeddings.set(
        record.id,
        liveEmbedding.map((v) => Number(v))
      );
    }

    // Kirim notifikasi lonceng otomatis ke Super Admin & Admin Kelurahan terkait saat anggota absen Dinas Luar atau WFH P3K
    const dinasNotifs: ReportNotification[] = [];
    if (dinasLuarMode || wfhMode) {
      const targetLeaders = db.users.filter((u) => {
        if ((u.status || 'Aktif') !== 'Aktif' || u.id === user.id) return false;
        if (u.role === 'super_admin') return true;
        if (u.role === 'admin_kelurahan') {
          const memberKel = record.kelurahan || user.kelurahan;
          return Boolean(memberKel && u.kelurahan === memberKel);
        }
        return false;
      });
      const detailSource = wfhMode ? cleanWfhKet : cleanDinasKet;
      const previewKet =
        detailSource.length > 120 ? `${detailSource.slice(0, 117)}...` : detailSource;
      for (const leader of targetLeaders) {
        const nf: ReportNotification = {
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          userId: leader.id,
          reportId: record.id,
          ticketNumber: wfhMode ? 'WFH P3K' : 'DINAS LUAR',
          judul: wfhMode
            ? `Absensi WFH P3K — ${user.namaLengkap}`
            : `Absensi Dinas Luar — ${user.namaLengkap}`,
          tahap: 'Tindak Lanjut',
          message: wfhMode
            ? `${targetUnit} (WFH P3K · ${jamMasukWib} WIB) — ${previewKet}`
            : `${targetUnit} (${validShift} · ${jamMasukWib} WIB) · Lokasi: ${cleanDinasLokasi} — ${previewKet}`,
          actorName: user.namaLengkap,
          type: 'attendance_dinas_luar',
          read: false,
          createdAt: nowIso,
        };
        db.notifications.unshift(nf);
        dinasNotifs.push(nf);
      }
    }

    saveDatabase();
    broadcastAttendanceScoped(record.unitTugas || record.kelurahan, user.id);
    for (const nf of dinasNotifs) {
      broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
    }
    const tgCfg = getEffectiveTelegramConfig();
    if (tgCfg.enabled && tgCfg.notifyAttendance) {
      const modeLabel = record.isDinasLuar
        ? `Dinas Luar (${record.dinasLuarLokasi || 'Lapangan'})`
        : record.isWfh
          ? 'WFH (Khusus P3K)'
          : `Piket Shift ${record.shift}`;
      const statusKet =
        record.ketepatan === 'Mandiri'
          ? 'Jadwal Mandiri'
          : record.ketepatan === 'Telat'
            ? `Telat (${record.telatMenit || 0} mnt)`
            : 'Tepat Waktu';
      void sendTelegramAlert(
        [
          `🟢 ABSEN MASUK — LAPOR SiMandja`,
          `Nama: ${user.namaLengkap}`,
          `Unit: ${record.unitTugas}`,
          `Mode: ${modeLabel}`,
          `Jam: ${record.jamMasukWib || ''} WIB · ${statusKet}`,
        ].join('\n')
      );
    }

    res.status(201).json({ record, dutyStatus: getAnggotaDutyStatus(user.id) });
  });

  app.post('/api/attendance/clock-out', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({
        error:
          'Hanya Anggota Satgas Linmas Kecamatan dan Anggota Linmas Kelurahan yang dapat menyelesaikan absensi piket.',
      });
      return;
    }
    const {
      recordId,
      catatan,
      alasanPulangFleksibel,
      latitude,
      longitude,
      accuracyMeters,
      geoSamples,
      geoTampered,
      metode_absen_pulang,
      metode_absen,
      foto_bukti_pulang,
      foto_bukti,
      skor_kemiripan_pulang,
      skor_kemiripan,
      skor_liveness_pulang,
      skor_liveness,
      skor_antispoof_pulang,
      skor_antispoof,
      liveEmbedding,
      faceChallengeToken,
    } = req.body ?? {};
    // Validasi metode Verifikasi Wajah vs Manual sesuai kebijakan Super Admin pada saat Akhiri Piket
    const faceSettings = normalizeFaceVerificationSettings(db.faceVerificationSettings);
    const rawOutMethod = metode_absen_pulang ?? metode_absen;
    const resolvedOutMethod: 'wajah' | 'manual' = rawOutMethod === 'wajah' ? 'wajah' : 'manual';

    if (resolvedOutMethod === 'manual' && !faceSettings.allowManualFallback) {
      res.status(403).json({
        error:
          'Absensi pulang manual sedang dinonaktifkan oleh Super Admin. Wajib menggunakan Verifikasi Wajah Langsung untuk mengakhiri piket.',
        manualDisabled: true,
      });
      return;
    }
    if (resolvedOutMethod === 'wajah' && !faceSettings.allowFaceAttendance) {
      res.status(403).json({
        error:
          'Absensi pulang Verifikasi Wajah sedang dinonaktifkan oleh Super Admin. Silakan gunakan Akhiri Manual (Kamera Langsung).',
        faceDisabled: true,
      });
      return;
    }

    const record = db.attendance.find((a) => a.id === recordId && a.userId === user.id);
    if (!record) {
      res.status(404).json({ error: 'Data absensi piket tidak ditemukan.' });
      return;
    }
    if (record.status === 'Selesai') {
      res.json({ record, dutyStatus: getAnggotaDutyStatus(user.id) });
      return;
    }
    const cleanFlexExitReason = String(alasanPulangFleksibel ?? '').trim().slice(0, 200);
    const lock = getServerClockOutLock(record.shift, record.waktuMasuk, new Date(), {
      kegiatanFleksibel: record.kegiatanFleksibel,
      isWfh: record.isWfh,
      isDinasLuar: record.isDinasLuar,
      alasanPulangFleksibel: cleanFlexExitReason,
    });
    if (!lock.allowed) {
      res.status(400).json({ error: lock.reason });
      return;
    }

    const rawOutPhoto = typeof (foto_bukti_pulang ?? foto_bukti) === 'string'
      ? String(foto_bukti_pulang ?? foto_bukti).trim()
      : '';
    const checkOutPhoto = rawOutPhoto ? sanitizeImageUrl(rawOutPhoto) : { valid: false, value: undefined };
    const validOutPhoto = checkOutPhoto.valid ? checkOutPhoto.value : undefined;
    if (!validOutPhoto) {
      res.status(400).json({
        error:
          resolvedOutMethod === 'wajah'
            ? 'Foto bukti verifikasi wajah saat akhiri piket wajib dilampirkan.'
            : 'Foto bukti langsung saat akhiri piket manual wajib dilampirkan.',
      });
      return;
    }
    if (isReusedAttendancePhoto(user.id, validOutPhoto)) {
      res.status(403).json({
        error:
          'Foto bukti pulang tidak boleh menggunakan ulang foto absensi sebelumnya. Ambil foto langsung sekarang.',
        reusedPhoto: true,
      });
      return;
    }

    const parsePct = (v: unknown): number | undefined => {
      const num = typeof v === 'number' ? v : Number(v);
      if (!Number.isFinite(num) || num < 0 || num > 100) return undefined;
      return Math.round(num * 10) / 10;
    };
    let outSimPct = parsePct(skor_kemiripan_pulang ?? skor_kemiripan);
    const outLivePct = parsePct(skor_liveness_pulang ?? skor_liveness);
    const outAntiPct = parsePct(skor_antispoof_pulang ?? skor_antispoof);

    if (resolvedOutMethod === 'wajah') {
      const challengeCheck = consumeFaceScanChallenge(faceChallengeToken, user.id, 'clock_out');
      if (!challengeCheck.ok) {
        res.status(403).json({
          error:
            challengeCheck.error ||
            'Sesi verifikasi wajah pulang sudah kedaluwarsa. Ulangi pemindaian wajah.',
          challengeExpired: true,
        });
        return;
      }

      const embCheck = verifyLiveFaceEmbeddingOnServer(liveEmbedding, user.faceEmbeddings);
      if (!embCheck.valid) {
        res.status(embCheck.exactReplay ? 403 : 400).json({
          error: embCheck.error || 'Verifikasi vektor wajah saat akhiri piket gagal.',
          faceNotEnrolled: !Array.isArray(user.faceEmbeddings) || user.faceEmbeddings.length < 3,
          replayDetected: embCheck.exactReplay,
        });
        return;
      }

      // Cegah reuse exact vektor embedding datang dipakai ulang sebagai absen pulang
      const prevInEmb = recordClockInEmbeddings.get(record.id);
      if (prevInEmb && Array.isArray(liveEmbedding) && prevInEmb.length === liveEmbedding.length) {
        const cmpInOut = computeHumanSimilarityServer(
          liveEmbedding.map((v) => Number(v)),
          prevInEmb
        );
        if (cmpInOut.exactCopy) {
          res.status(403).json({
            error:
              'Vektor verifikasi pulang identik dengan data datang (indikasi pengulangan). Lakukan pemindaian wajah langsung.',
            replayDetected: true,
          });
          return;
        }
      }

      if (!validOutPhoto) {
        res.status(400).json({
          error: 'Foto bukti verifikasi wajah saat akhiri piket wajib dilampirkan.',
        });
        return;
      }

      // Cegah reuse foto selfie datang dipakai lagi sebagai foto selfie pulang
      if (record.foto_bukti && validOutPhoto === record.foto_bukti) {
        res.status(403).json({
          error: 'Foto verifikasi pulang tidak boleh sama persis dengan foto datang. Lakukan pemindaian wajah langsung.',
        });
        return;
      }

      const clientOutSim = outSimPct;
      outSimPct = embCheck.similarityPct;
      if (clientOutSim !== undefined && Math.abs(clientOutSim - outSimPct) > 15) {
        res.status(403).json({
          error: 'Ketidakcocokan verifikasi biometrik saat akhiri piket terdeteksi. Ulangi pemindaian.',
        });
        return;
      }

      const minSimPct = Math.round(faceSettings.minSimilarity * 100);
      const minLivePct = Math.round(faceSettings.minLiveness * 100);
      const minAntiPct = Math.round(faceSettings.minAntispoof * 100);

      if (
        outLivePct === undefined ||
        outAntiPct === undefined ||
        outLivePct + 0.5 < minLivePct ||
        outAntiPct + 0.5 < minAntiPct
      ) {
        res.status(403).json({
          error:
            'Wajah tidak terdeteksi asli, pastikan pencahayaan cukup dan tidak menggunakan foto',
        });
        return;
      }
      if (outSimPct + 0.5 < minSimPct) {
        res.status(403).json({
          error: `Skor kemiripan wajah saat akhiri piket (${outSimPct}%) belum mencapai batas minimum (${minSimPct}%).`,
        });
        return;
      }
    }

    const parsedLat =
      typeof latitude === 'number' && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90
        ? latitude
        : undefined;
    const parsedLng =
      typeof longitude === 'number' && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
        ? longitude
        : undefined;
    const parsedAccuracy =
      typeof accuracyMeters === 'number' && Number.isFinite(accuracyMeters) && accuracyMeters >= 0
        ? accuracyMeters
        : undefined;
    const parsedSamples = parseServerGpsSamples(geoSamples);
    const tamperedFlag = Boolean(geoTampered);

    const bypassClockOutGeofence = Boolean(record.isWfh || record.isDinasLuar);

    if (!bypassClockOutGeofence && (parsedLat === undefined || parsedLng === undefined)) {
      res.status(400).json({
        error:
          'Akses lokasi GPS akurasi tinggi wajib aktif untuk mengakhiri piket. Pastikan Anda berada di dekat Kantor Kecamatan Mandalajati atau Kantor Kelurahan.',
      });
      return;
    }

    if (parsedLat !== undefined && parsedLng !== undefined) {
      const fakeGpsCheck = detectFakeGpsServer({
        userId: user.id,
        lat: parsedLat,
        lng: parsedLng,
        accuracyMeters: parsedAccuracy,
        geoSamples: parsedSamples,
        geoTampered: tamperedFlag,
      });
      if (fakeGpsCheck.suspected) {
        res.status(403).json({
          error: `Fake GPS / lokasi palsu terdeteksi saat mengakhiri piket! ${fakeGpsCheck.reasons[0]} Matikan aplikasi Fake GPS / Mock Location lalu coba lagi.`,
          fakeGpsDetected: true,
          reasons: fakeGpsCheck.reasons,
        });
        return;
      }

      if (!bypassClockOutGeofence) {
        if (parsedAccuracy === undefined) {
          res.status(403).json({
            error:
              'Data akurasi GPS tidak terbaca (indikasi manipulasi lokasi). Aktifkan GPS akurasi tinggi lalu coba akhiri piket ulang.',
            fakeGpsDetected: true,
          });
          return;
        }
        if (parsedSamples.length === 0) {
          res.status(403).json({
            error:
              'Sampel GPS real-time saat akhiri piket tidak terbaca. Aktifkan GPS akurasi tinggi lalu coba lagi.',
            fakeGpsDetected: true,
          });
          return;
        }

        const geo = checkMandalajatiGeofenceServer(parsedLat, parsedLng, parsedAccuracy, {
          minRadiusMeters: faceSettings.minAttendanceRadiusMeters,
          maxRadiusMeters: faceSettings.maxAttendanceRadiusMeters,
        });
        if (geo.accuracyTooLow) {
          res.status(403).json({
            error: `Sinyal GPS terlalu lemah (±${Math.round(
              parsedAccuracy
            )} m, batas maksimal ${MAX_ALLOWED_GPS_ACCURACY_METERS} m). Pindah ke area terbuka dekat kantor lalu coba akhiri piket ulang.`,
            accuracyTooLow: true,
          });
          return;
        }

        if (!geo.inside) {
          if (geo.tooClose) {
            res.status(403).json({
              error: `Tidak bisa mengakhiri piket karena lokasi Anda terlalu dekat dengan titik kantor (${formatDistanceServer(
                geo.distanceMeters
              )} dari ${geo.nearestOfficeName}, batas minimal ${geo.minRadiusMeters} m).`,
              outsideMandalajati: true,
              nearestKelurahan: geo.nearestKelurahan,
              nearestOfficeName: geo.nearestOfficeName,
              distanceMeters: geo.distanceMeters,
              distanceKm: geo.distanceKm,
            });
            return;
          }
          res.status(403).json({
            error: `Tidak bisa mengakhiri piket karena lokasi Anda jauh dari kantor. Jarak Anda ${formatDistanceServer(
              geo.distanceMeters
            )} dari ${geo.nearestOfficeName} (batas maksimal ${geo.maxRadiusMeters} m dari Kantor Kecamatan Mandalajati atau Kantor Kelurahan).`,
            outsideMandalajati: true,
            nearestKelurahan: geo.nearestKelurahan,
            nearestOfficeName: geo.nearestOfficeName,
            distanceMeters: geo.distanceMeters,
            distanceKm: geo.distanceKm,
          });
          return;
        }
      }

      while (attendanceGeoHistoryStore.size >= 500) {
        const oldestKey = attendanceGeoHistoryStore.keys().next().value;
        if (oldestKey === undefined) break;
        attendanceGeoHistoryStore.delete(oldestKey);
      }
      attendanceGeoHistoryStore.set(user.id, { lat: parsedLat, lng: parsedLng, at: Date.now() });
    }

    record.waktuKeluar = new Date().toISOString();
    record.status = 'Selesai';
    record.metode_absen_pulang = resolvedOutMethod;
    if (validOutPhoto) record.foto_bukti_pulang = validOutPhoto;
    if (resolvedOutMethod === 'wajah') {
      record.skor_kemiripan_pulang = outSimPct;
      record.skor_liveness_pulang = outLivePct;
      record.skor_antispoof_pulang = outAntiPct;
    }
    if (lock.usedFlexibleExit && cleanFlexExitReason) {
      record.kegiatanFleksibel = true;
      const flexTag = `[Pulang Fleksibel: ${cleanFlexExitReason}]`;
      record.catatan = record.catatan ? `${record.catatan} · ${flexTag}` : flexTag;
    }
    if (catatan) {
      const cleanNote = String(catatan).trim().slice(0, 300);
      record.catatan = record.catatan ? `${record.catatan} · ${cleanNote}` : cleanNote;
    }
    saveDatabase();
    broadcastAttendanceScoped(record.unitTugas || record.kelurahan, user.id);
    const tgOutCfg = getEffectiveTelegramConfig();
    if (tgOutCfg.enabled && tgOutCfg.notifyAttendance) {
      void sendTelegramAlert(
        [
          `🔵 ABSEN PULANG — LAPOR SiMandja`,
          `Nama: ${user.namaLengkap}`,
          `Unit: ${record.unitTugas}`,
          `Mode: ${record.isDinasLuar ? 'Dinas Luar' : record.isWfh ? 'WFH' : `Piket Shift ${record.shift}`}`,
          `Status: Selesai bertugas`,
        ].join('\n')
      );
    }
    res.json({ record, dutyStatus: getAnggotaDutyStatus(user.id) });
  });

  // Activity Reports (Anggota creates ONLY; Super Admin & scoped Admin Kelurahan can view, review, edit, and delete — CANNOT create)
  app.get('/api/activities', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'anggota', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({
        error: 'Akses laporan kegiatan hanya tersedia untuk Anggota Linmas dan Admin.',
      });
      return;
    }

    let list = db.activityReports
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    if (user.role === 'admin_kelurahan') {
      list = user.kelurahan ? list.filter((a) => a.unitTugas === user.kelurahan) : [];
    } else if (user.role === 'anggota') {
      list = list.filter((a) => a.userId === user.id);
    }

    const { unitTugas, jenisKegiatan, statusPantauan } = req.query;
    if (typeof unitTugas === 'string' && unitTugas && unitTugas !== 'Semua') {
      if (unitTugas === 'Satlinmas Kelurahan') {
        list = list.filter((a) => a.unitTugas !== 'Satgas Linmas Kecamatan');
      } else {
        list = list.filter((a) => a.unitTugas === unitTugas);
      }
    }
    if (typeof jenisKegiatan === 'string' && jenisKegiatan && jenisKegiatan !== 'Semua') {
      list = list.filter((a) => a.jenisKegiatan === jenisKegiatan);
    }
    if (typeof statusPantauan === 'string' && statusPantauan && statusPantauan !== 'Semua') {
      list = list.filter((a) => a.statusPantauan === statusPantauan);
    }

    res.setHeader('Cache-Control', 'no-store');
    res.json({ activities: list });
  });

  const validateAndBuildActivity = (
    user: StoredUser,
    raw: Record<string, unknown>
  ): { ok: true; activity: ActivityReport } | { ok: false; error: string } => {
    const { judul, deskripsi, fotoUrl, fotoUrls, lokasi, jenisKegiatan, jenisLainnya } = raw ?? {};
    if (!judul || String(judul).trim().length < 3) {
      return { ok: false, error: 'Judul kegiatan wajib diisi minimal 3 karakter.' };
    }
    if (!lokasi || String(lokasi).trim().length < 3) {
      return { ok: false, error: 'Lokasi kegiatan wajib diisi.' };
    }

    const rawPhotos: string[] = [];
    if (Array.isArray(fotoUrls)) {
      for (const item of fotoUrls) {
        if (typeof item === 'string' && item.trim()) rawPhotos.push(item.trim());
      }
    }
    if (typeof fotoUrl === 'string' && fotoUrl.trim() && !rawPhotos.includes(fotoUrl.trim())) {
      rawPhotos.unshift(fotoUrl.trim());
    }
    if (rawPhotos.length === 0) {
      return { ok: false, error: 'Minimal 1 foto dokumentasi kegiatan wajib dilampirkan.' };
    }
    if (rawPhotos.length > 8) {
      return { ok: false, error: 'Maksimal 8 foto per laporan kegiatan.' };
    }
    const cleanPhotos: string[] = [];
    for (const p of rawPhotos) {
      const checked = sanitizeImageUrl(p);
      if (!checked.valid || !checked.value) {
        return { ok: false, error: 'Terdapat format foto kegiatan yang tidak diizinkan.' };
      }
      cleanPhotos.push(checked.value);
    }

    const validJenis = getEffectiveJenisKegiatanList().includes(String(jenisKegiatan ?? '').trim())
      ? String(jenisKegiatan).trim()
      : 'Lainnya';

    if (validJenis === 'Lainnya' && (!jenisLainnya || String(jenisLainnya).trim().length < 2)) {
      return { ok: false, error: 'Sebutkan jenis kegiatan pada kolom Lainnya.' };
    }

    const resolvedUnit: UnitAbsensi =
      user.unitTugas || user.kelurahan || 'Satgas Linmas Kecamatan';

    return {
      ok: true,
      activity: {
        id: `act-${crypto.randomUUID().slice(0, 8)}`,
        userId: user.id,
        namaAnggota: user.namaLengkap,
        unitTugas: resolvedUnit,
        judul: String(judul).trim(),
        deskripsi: deskripsi ? String(deskripsi).trim() : undefined,
        fotoUrl: cleanPhotos[0],
        fotoUrls: cleanPhotos,
        lokasi: String(lokasi).trim(),
        jenisKegiatan: validJenis,
        jenisLainnya:
          validJenis === 'Lainnya' && jenisLainnya ? String(jenisLainnya).trim() : undefined,
        statusPantauan: 'Menunggu Pantauan',
        createdAt: new Date().toISOString(),
      },
    };
  };

  app.post('/api/activities', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({
        error:
          'Super Admin dan Admin Kelurahan tidak dapat menambahkan laporan kegiatan; hanya melihat, mengedit, atau menghapus laporan anggota.',
      });
      return;
    }

    const built = validateAndBuildActivity(user, (req.body ?? {}) as Record<string, unknown>);
    if (!built.ok) {
      res.status(400).json({ error: built.error });
      return;
    }

    db.activityReports.unshift(built.activity);
    const sentGroups = postActivityToInternalGroups(user, built.activity);
    saveDatabase();

    broadcastActivityScoped('activity:created', built.activity);

    res.status(201).json({ activity: built.activity, sentGroups });
  });

  app.post('/api/activities/batch', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({
        error:
          'Super Admin dan Admin Kelurahan tidak dapat menambahkan laporan kegiatan; hanya melihat, mengedit, atau menghapus laporan anggota.',
      });
      return;
    }

    const { items } = req.body ?? {};
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'Daftar laporan kegiatan tidak boleh kosong.' });
      return;
    }
    if (items.length > 10) {
      res.status(400).json({ error: 'Maksimal 10 laporan kegiatan dalam satu kali pengiriman sekaligus.' });
      return;
    }

    const created: ActivityReport[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const built = validateAndBuildActivity(user, (items[i] ?? {}) as Record<string, unknown>);
      if (!built.ok) {
        res.status(400).json({ error: `Kegiatan #${i + 1}: ${built.error}` });
        return;
      }
      created.push(built.activity);
    }

    // Insert preserving submission order (newest at top)
    let sentGroups: string[] = [];
    for (let i = created.length - 1; i >= 0; i -= 1) {
      db.activityReports.unshift(created[i]);
    }
    for (const act of created) {
      sentGroups = postActivityToInternalGroups(user, act);
    }
    saveDatabase();

    for (const act of created) {
      broadcastActivityScoped('activity:created', act);
    }

    res.status(201).json({ activities: created, count: created.length, sentGroups });
  });

  app.post('/api/activities/review-bulk', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({
        error:
          'Hanya Super Admin atau Admin Kelurahan yang dapat memverifikasi pantauan laporan kegiatan.',
      });
      return;
    }
    if (user.role === 'admin_kelurahan' && !user.kelurahan) {
      res.status(403).json({
        error: 'Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan.',
      });
      return;
    }

    const { ids, markAll, catatanAdmin, unitTugas, jenisKegiatan } = req.body ?? {};
    const cleanNote = catatanAdmin ? String(catatanAdmin).trim().slice(0, 500) : undefined;
    const nowIso = new Date().toISOString();

    const candidates = db.activityReports.filter((a) => {
      if (user.role === 'admin_kelurahan' && a.unitTugas !== user.kelurahan) return false;
      if (markAll) {
        if (a.statusPantauan === 'Terpantau') return false;
        if (unitTugas && unitTugas !== 'Semua' && a.unitTugas !== unitTugas) return false;
        if (jenisKegiatan && jenisKegiatan !== 'Semua' && a.jenisKegiatan !== jenisKegiatan) {
          return false;
        }
        return true;
      }
      if (Array.isArray(ids) && ids.length > 0) {
        return ids.includes(a.id);
      }
      return false;
    });

    if (candidates.length === 0) {
      res.json({ updatedCount: 0, activities: [] });
      return;
    }

    const updated: ActivityReport[] = [];
    for (const target of candidates) {
      target.statusPantauan = 'Terpantau';
      if (cleanNote !== undefined) target.catatanAdmin = cleanNote || undefined;
      target.dipantauOleh = user.namaLengkap;
      target.dipantauAt = nowIso;
      updated.push(target);
    }
    saveDatabase();
    for (const target of updated) {
      broadcastActivityScoped('activity:updated', target);
    }
    res.json({ updatedCount: updated.length, activities: updated });
  });

  app.patch('/api/activities/:id/review', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin Kelurahan yang dapat memverifikasi pantauan laporan kegiatan.',
      });
      return;
    }
    const target = db.activityReports.find((a) => a.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Laporan kegiatan tidak ditemukan.' });
      return;
    }
    if (user.role === 'admin_kelurahan' && (!user.kelurahan || target.unitTugas !== user.kelurahan)) {
      res.status(403).json({
        error: user.kelurahan
          ? `Admin Kelurahan ${user.kelurahan} hanya dapat memantau kegiatan di wilayah ${user.kelurahan}.`
          : 'Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan.',
      });
      return;
    }
    const { catatanAdmin } = req.body ?? {};
    target.statusPantauan = 'Terpantau';
    target.catatanAdmin = catatanAdmin ? String(catatanAdmin).trim() : undefined;
    target.dipantauOleh = user.namaLengkap;
    target.dipantauAt = new Date().toISOString();
    saveDatabase();

    broadcastActivityScoped('activity:updated', target);

    res.json({ activity: target });
  });

  app.patch('/api/activities/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin Kelurahan yang dapat mengedit laporan kegiatan.',
      });
      return;
    }
    const target = db.activityReports.find((a) => a.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Laporan kegiatan tidak ditemukan.' });
      return;
    }
    if (user.role === 'admin_kelurahan' && (!user.kelurahan || target.unitTugas !== user.kelurahan)) {
      res.status(403).json({
        error: user.kelurahan
          ? `Admin Kelurahan ${user.kelurahan} hanya dapat mengedit laporan kegiatan di wilayah ${user.kelurahan}.`
          : 'Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan.',
      });
      return;
    }

    const { judul, deskripsi, lokasi, jenisKegiatan, jenisLainnya, fotoUrl, catatanAdmin, statusPantauan } =
      req.body ?? {};

    if (judul !== undefined) {
      if (String(judul).trim().length < 3) {
        res.status(400).json({ error: 'Judul kegiatan minimal 3 karakter.' });
        return;
      }
      target.judul = String(judul).trim();
    }
    if (lokasi !== undefined) {
      if (String(lokasi).trim().length < 3) {
        res.status(400).json({ error: 'Lokasi kegiatan minimal 3 karakter.' });
        return;
      }
      target.lokasi = String(lokasi).trim();
    }
    if (deskripsi !== undefined) {
      target.deskripsi = String(deskripsi).trim() || undefined;
    }
    if (jenisKegiatan !== undefined) {
      const validJenis = getEffectiveJenisKegiatanList().includes(String(jenisKegiatan).trim())
        ? String(jenisKegiatan).trim()
        : 'Lainnya';
      target.jenisKegiatan = validJenis;
      target.jenisLainnya =
        validJenis === 'Lainnya' && jenisLainnya ? String(jenisLainnya).trim() : undefined;
    }
    if (typeof fotoUrl === 'string' && fotoUrl.trim()) {
      const checkFoto = sanitizeImageUrl(fotoUrl);
      if (!checkFoto.valid || !checkFoto.value) {
        res.status(400).json({ error: 'Format foto kegiatan tidak diizinkan.' });
        return;
      }
      target.fotoUrl = checkFoto.value;
    }
    if (catatanAdmin !== undefined) {
      target.catatanAdmin = String(catatanAdmin).trim() || undefined;
    }
    if (statusPantauan === 'Terpantau' || statusPantauan === 'Menunggu Pantauan') {
      target.statusPantauan = statusPantauan;
      if (statusPantauan === 'Terpantau') {
        target.dipantauOleh = user.namaLengkap;
        target.dipantauAt = new Date().toISOString();
      }
    }

    recordAuditLog(user, {
      action: 'Edit Laporan Kegiatan',
      category: 'laporan',
      targetId: target.id,
      targetLabel: `${target.judul} (${target.unitTugas})`,
      details: `Memperbarui laporan kegiatan "${target.judul}" milik ${target.namaAnggota}.`,
    });
    saveDatabase();
    broadcastActivityScoped('activity:updated', target);
    res.json({ activity: target });
  });

  app.delete('/api/activities/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin Kelurahan yang dapat menghapus laporan kegiatan.',
      });
      return;
    }
    const idx = db.activityReports.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Laporan kegiatan tidak ditemukan.' });
      return;
    }
    const target = db.activityReports[idx];
    if (user.role === 'admin_kelurahan' && (!user.kelurahan || target.unitTugas !== user.kelurahan)) {
      res.status(403).json({
        error: user.kelurahan
          ? `Admin Kelurahan ${user.kelurahan} hanya dapat menghapus laporan kegiatan di wilayah ${user.kelurahan}.`
          : 'Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan.',
      });
      return;
    }

    db.activityReports.splice(idx, 1);
    recordAuditLog(user, {
      action: 'Hapus Laporan Kegiatan',
      category: 'laporan',
      targetId: target.id,
      targetLabel: `${target.judul} (${target.unitTugas})`,
      details: `Menghapus laporan kegiatan "${target.judul}" milik ${target.namaAnggota}.`,
    });
    saveDatabase();
    broadcastActivityScoped('activity:deleted', target, { id: target.id });
    res.json({ ok: true, id: target.id });
  });

  // Leave Requests (Menu Izin Anggota Satgas Linmas Kecamatan & Satlinmas Kelurahan)
  app.get('/api/leaves', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['anggota', 'super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({
        error: 'Menu pengajuan izin hanya tersedia untuk Anggota Satgas Linmas, Satlinmas Kelurahan, dan Admin.',
      });
      return;
    }

    let list = db.leaveRequests
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    if (user.role === 'anggota') {
      list = list.filter((l) => l.userId === user.id);
    } else if (user.role === 'admin_kelurahan') {
      list = user.kelurahan ? list.filter((l) => l.unitTugas === user.kelurahan) : [];
    }

    res.setHeader('Cache-Control', 'no-store');
    res.json({ leaves: list });
  });

  app.post('/api/leaves', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({
        error: 'Hanya Anggota Satgas Linmas Kecamatan dan Satlinmas Kelurahan yang dapat mengajukan izin.',
      });
      return;
    }

    const {
      jenisIzin,
      jenisLainnya,
      tanggalMulai,
      tanggalSelesai,
      keterangan,
      fotoUrl,
    } = req.body ?? {};

    if (!JENIS_IZIN_LIST.includes(jenisIzin)) {
      res.status(400).json({ error: 'Pilih jenis izin: Izin Sakit, Izin Cuti, atau Izin Lainnya.' });
      return;
    }
    const cleanJenisLainnya =
      jenisIzin === 'Izin Lainnya' ? String(jenisLainnya ?? '').trim() : '';
    if (jenisIzin === 'Izin Lainnya' && (cleanJenisLainnya.length < 2 || cleanJenisLainnya.length > 100)) {
      res.status(400).json({ error: 'Jenis keperluan izin lainnya harus berisi 2 hingga 100 karakter.' });
      return;
    }

    const startDateStr = String(tanggalMulai ?? '').trim();
    const endDateStr = String(tanggalSelesai ?? '').trim();
    const isValidYmd = (v: string): boolean => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
      const [y, m, d] = v.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      return (
        dt.getUTCFullYear() === y &&
        dt.getUTCMonth() === m - 1 &&
        dt.getUTCDate() === d
      );
    };
    if (!isValidYmd(startDateStr) || !isValidYmd(endDateStr)) {
      res.status(400).json({ error: 'Format tanggal mulai dan tanggal selesai izin tidak valid (YYYY-MM-DD).' });
      return;
    }
    if (endDateStr < startDateStr) {
      res.status(400).json({ error: 'Tanggal selesai izin tidak boleh lebih awal dari tanggal mulai.' });
      return;
    }
    const spanDays =
      Math.round(
        (Date.parse(`${endDateStr}T00:00:00Z`) - Date.parse(`${startDateStr}T00:00:00Z`)) /
          86_400_000
      ) + 1;
    if (spanDays > 90) {
      res.status(400).json({ error: 'Rentang pengajuan izin maksimal 90 hari dalam satu pengajuan.' });
      return;
    }

    const cleanKet = String(keterangan ?? '').trim();
    if (cleanKet.length < 3 || cleanKet.length > 1500) {
      res.status(400).json({ error: 'Keterangan atau alasan pengajuan izin harus berisi 3 hingga 1.500 karakter.' });
      return;
    }

    const overlappingPending = db.leaveRequests.some(
      (existing) =>
        existing.userId === user.id &&
        existing.status === 'Menunggu Persetujuan' &&
        existing.tanggalMulai <= endDateStr &&
        existing.tanggalSelesai >= startDateStr
    );
    if (overlappingPending) {
      res.status(409).json({
        error:
          'Anda sudah memiliki pengajuan izin yang masih Menunggu Persetujuan pada rentang tanggal yang bertumpuk.',
      });
      return;
    }

    const checkFoto = sanitizeImageUrl(fotoUrl);
    if (!checkFoto.valid) {
      res.status(400).json({ error: 'Format lampiran foto izin tidak diizinkan.' });
      return;
    }

    const resolvedUnit: UnitAbsensi =
      user.unitTugas || user.kelurahan || 'Satgas Linmas Kecamatan';

    const leave: LeaveRequest = {
      id: `lve-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      namaAnggota: user.namaLengkap,
      unitTugas: resolvedUnit,
      jenisIzin,
      jenisLainnya: jenisIzin === 'Izin Lainnya' ? cleanJenisLainnya : undefined,
      tanggalMulai: startDateStr,
      tanggalSelesai: endDateStr,
      keterangan: cleanKet,
      fotoUrl: checkFoto.value,
      status: 'Menunggu Persetujuan',
      createdAt: new Date().toISOString(),
    };

    db.leaveRequests.unshift(leave);

    // Kirim notifikasi pengajuan izin baru ke Super Admin dan Admin Kelurahan terkait
    const leaveKindLabel =
      leave.jenisIzin === 'Izin Lainnya' && leave.jenisLainnya
        ? leave.jenisLainnya
        : leave.jenisIzin;
    const leaveRangeText =
      leave.tanggalMulai === leave.tanggalSelesai
        ? leave.tanggalMulai
        : `${leave.tanggalMulai} s/d ${leave.tanggalSelesai}`;
    const isKecamatanLeave = (lv: LeaveRequest): boolean =>
      lv.unitTugas === 'Satgas Linmas Kecamatan' ||
      !KELURAHAN_LIST.includes(lv.unitTugas as Kelurahan);
    const adminRecipients = db.users.filter((u) => {
      if ((u.status || 'Aktif') !== 'Aktif') return false;
      if (isKecamatanLeave(leave)) return u.role === 'super_admin';
      return u.role === 'admin_kelurahan' && Boolean(u.kelurahan) && u.kelurahan === leave.unitTugas;
    });
    const createdLeaveNotifs: ReportNotification[] = [];
    for (const adm of adminRecipients) {
      const nf: ReportNotification = {
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: adm.id,
        reportId: leave.id,
        ticketNumber: 'IZIN',
        judul: `Pengajuan ${leaveKindLabel} · ${leave.namaAnggota}`,
        tahap: 'Proses Verifikasi',
        message: `${leave.namaAnggota} (${leave.unitTugas}) mengajukan ${leaveKindLabel} untuk tanggal ${leaveRangeText}.`,
        actorName: leave.namaAnggota,
        type: 'leave',
        read: false,
        createdAt: new Date().toISOString(),
      };
      db.notifications.unshift(nf);
      createdLeaveNotifs.push(nf);
    }

    saveDatabase();

    broadcastLeaveScoped('leave:created', leave);
    for (const nf of createdLeaveNotifs) {
      broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
    }

    res.status(201).json({ leave });
  });

  app.patch('/api/leaves/:id/status', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({ error: 'Hanya Admin yang berwenang memproses pengajuan izin anggota.' });
      return;
    }

    const leave = db.leaveRequests.find((l) => l.id === req.params.id);
    if (!leave) {
      res.status(404).json({ error: 'Data pengajuan izin tidak ditemukan.' });
      return;
    }
    const isKecLeave =
      leave.unitTugas === 'Satgas Linmas Kecamatan' ||
      !KELURAHAN_LIST.includes(leave.unitTugas as Kelurahan);
    if (isKecLeave) {
      if (user.role !== 'super_admin') {
        res.status(403).json({
          error: 'Izin anggota Satgas Kecamatan hanya dapat diputuskan oleh Super Admin Kecamatan.',
        });
        return;
      }
    } else {
      if (user.role === 'super_admin') {
        res.status(403).json({
          error: `Izin anggota Kelurahan ${leave.unitTugas} diputuskan oleh Admin Kelurahan ${leave.unitTugas} (Super Admin mode pantau/read-only).`,
        });
        return;
      }
      if (!user.kelurahan || leave.unitTugas !== user.kelurahan) {
        res.status(403).json({
          error: user.kelurahan
            ? `Admin Kelurahan ${user.kelurahan} hanya dapat memproses izin anggota Kelurahan ${user.kelurahan}.`
            : 'Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan.',
        });
        return;
      }
    }

    const { status, catatanAdmin } = req.body ?? {};
    if (status !== 'Disetujui' && status !== 'Ditolak') {
      res.status(400).json({ error: 'Status izin harus Disetujui atau Ditolak.' });
      return;
    }

    leave.status = status;
    leave.catatanAdmin = catatanAdmin ? String(catatanAdmin).trim() : undefined;
    leave.diprosesOleh = user.namaLengkap;
    leave.diprosesAt = new Date().toISOString();

    // Kirim notifikasi keputusan izin ke anggota pemohon
    const leaveKindLabel =
      leave.jenisIzin === 'Izin Lainnya' && leave.jenisLainnya
        ? leave.jenisLainnya
        : leave.jenisIzin;
    const leaveRangeText =
      leave.tanggalMulai === leave.tanggalSelesai
        ? leave.tanggalMulai
        : `${leave.tanggalMulai} s/d ${leave.tanggalSelesai}`;
    const memberNotif: ReportNotification = {
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: leave.userId,
      reportId: leave.id,
      ticketNumber: 'IZIN',
      judul:
        status === 'Disetujui'
          ? `${leaveKindLabel} Anda Disetujui`
          : `${leaveKindLabel} Anda Ditolak`,
      tahap: status === 'Disetujui' ? 'Selesai' : 'Beri Tanggapan',
      message: `${user.namaLengkap} menetapkan ${leaveKindLabel} (${leaveRangeText}) berstatus ${status}.${
        leave.catatanAdmin ? ` Catatan: ${leave.catatanAdmin}` : ''
      }`,
      actorName: user.namaLengkap,
      type: 'leave',
      read: false,
      createdAt: new Date().toISOString(),
    };
    db.notifications.unshift(memberNotif);

    recordAuditLog(user, {
      action: `Izin Anggota ${status}`,
      category: 'izin',
      targetId: leave.id,
      targetLabel: leave.namaAnggota,
      details: `${leaveKindLabel} (${leaveRangeText}) ditetapkan ${status}.${
        leave.catatanAdmin ? ` Catatan: ${leave.catatanAdmin}` : ''
      }`,
    });

    saveDatabase();

    broadcastLeaveScoped('leave:updated', leave);
    broadcastToUser(leave.userId, { type: 'notification:created', payload: memberNotif });

    res.json({ leave });
  });

  // Emergency Mass Notifications Broadcast (Super Admin -> All Anggota & Wilayah)
  app.get('/api/emergency-alerts', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['anggota', 'admin_kelurahan', 'super_admin'].includes(user.role)) {
      res.json({ alerts: [] });
      return;
    }
    const alerts = (db.emergencyAlerts || [])
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.setHeader('Cache-Control', 'no-store');
    res.json({ alerts });
  });

  app.post('/api/emergency-alerts', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan yang berwenang menyiarkan notifikasi darurat massal.',
      });
      return;
    }
    const { title, message, severity } = req.body ?? {};
    const cleanTitle = String(title ?? '').trim();
    const cleanMsg = String(message ?? '').trim();
    const validSev: EmergencyAlert['severity'][] = ['Siaga 1', 'Darurat', 'Peringatan'];
    const resolvedSev: EmergencyAlert['severity'] = validSev.includes(severity) ? severity : 'Darurat';

    if (cleanTitle.length < 4 || cleanMsg.length < 8) {
      res.status(400).json({ error: 'Judul darurat (min 4 karakter) dan pesan instruksi (min 8 karakter) wajib diisi.' });
      return;
    }

    const alert: EmergencyAlert = {
      id: `emg-${crypto.randomUUID().slice(0, 8)}`,
      title: cleanTitle,
      message: cleanMsg,
      severity: resolvedSev,
      createdBy: user.namaLengkap,
      createdAt: new Date().toISOString(),
    };

    if (!Array.isArray(db.emergencyAlerts)) db.emergencyAlerts = [];
    db.emergencyAlerts.unshift(alert);

    const anggotaUsers = db.users.filter(
      (u) => (u.role === 'anggota' || u.role === 'admin_kelurahan') && (u.status || 'Aktif') === 'Aktif'
    );
    const createdNotifs: ReportNotification[] = [];
    for (const target of anggotaUsers) {
      const nf: ReportNotification = {
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        userId: target.id,
        reportId: alert.id,
        ticketNumber: alert.severity.toUpperCase(),
        judul: `[DARURAT] ${alert.title}`,
        tahap: 'Tindak Lanjut',
        message: alert.message,
        actorName: user.namaLengkap,
        type: 'emergency',
        read: false,
        createdAt: alert.createdAt,
      };
      db.notifications.unshift(nf);
      createdNotifs.push(nf);
    }

    recordAuditLog(user, {
      action: `Siaran Darurat (${alert.severity})`,
      category: 'darurat',
      targetId: alert.id,
      targetLabel: alert.title,
      details: `Mengirim siaran darurat ke ${anggotaUsers.length} petugas/admin: ${alert.message.slice(0, 200)}`,
    });

    saveDatabase();
    broadcastToRoles(['anggota', 'admin_kelurahan', 'super_admin'], {
      type: 'emergency:alert',
      payload: alert,
    });
    for (const nf of createdNotifs) {
      broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
    }
    res.status(201).json({ alert, recipientCount: anggotaUsers.length });
  });

  app.patch('/api/emergency-alerts/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan yang berwenang mengubah siaran darurat.',
      });
      return;
    }
    const target = (db.emergencyAlerts || []).find((a) => a.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Siaran darurat tidak ditemukan.' });
      return;
    }
    const { title, message, severity } = req.body ?? {};
    const cleanTitle = title !== undefined ? String(title).trim() : target.title;
    const cleanMsg = message !== undefined ? String(message).trim() : target.message;
    const validSev: EmergencyAlert['severity'][] = ['Siaga 1', 'Darurat', 'Peringatan'];
    const resolvedSev: EmergencyAlert['severity'] =
      severity !== undefined && validSev.includes(severity) ? severity : target.severity;

    if (cleanTitle.length < 4 || cleanMsg.length < 8) {
      res.status(400).json({
        error: 'Judul darurat (min 4 karakter) dan pesan instruksi (min 8 karakter) wajib diisi.',
      });
      return;
    }

    target.title = cleanTitle;
    target.message = cleanMsg;
    target.severity = resolvedSev;

    // Keep linked notifications synchronized
    for (const nf of db.notifications) {
      if (nf.type === 'emergency' && nf.reportId === target.id) {
        nf.ticketNumber = target.severity.toUpperCase();
        nf.judul = `[DARURAT] ${target.title}`;
        nf.message = target.message;
      }
    }

    recordAuditLog(user, {
      action: `Ubah Siaran Darurat (${target.severity})`,
      category: 'darurat',
      targetId: target.id,
      targetLabel: target.title,
      details: `Memperbarui isi siaran darurat: ${target.message.slice(0, 200)}`,
    });

    saveDatabase();
    broadcastToRoles(['anggota', 'admin_kelurahan', 'super_admin'], {
      type: 'emergency:alert_updated',
      payload: target,
    });
    res.json({ alert: target });
  });

  app.delete('/api/emergency-alerts/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan yang berwenang menghapus siaran darurat.',
      });
      return;
    }
    const idx = (db.emergencyAlerts || []).findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Siaran darurat tidak ditemukan.' });
      return;
    }
    const [removed] = db.emergencyAlerts.splice(idx, 1);
    db.notifications = db.notifications.filter(
      (nf) => !(nf.type === 'emergency' && nf.reportId === removed.id)
    );

    recordAuditLog(user, {
      action: `Hapus Siaran Darurat (${removed.severity})`,
      category: 'darurat',
      targetId: removed.id,
      targetLabel: removed.title,
      details: `Menghapus siaran darurat beserta notifikasi terkait.`,
    });

    saveDatabase();
    broadcastToRoles(['anggota', 'admin_kelurahan', 'super_admin'], {
      type: 'emergency:alert_deleted',
      payload: { id: removed.id },
    });
    res.json({ ok: true, id: removed.id });
  });

  // Info Khusus Anggota (Acara, Daftar Ulang/Lamaran Tahunan, Rapat, dll)
  const canViewSpecialAnnouncement = (usr: StoredUser, item: SpecialAnnouncement): boolean => {
    if (usr.role === 'super_admin') return true;
    if (usr.role === 'admin_kelurahan') {
      return (
        Boolean(usr.kelurahan) &&
        item.targetScope === 'kelurahan' &&
        item.targetKelurahan === usr.kelurahan
      );
    }
    if (usr.role === 'anggota') {
      const isSatgas =
        !isLinmasRwUser(usr) &&
        (usr.memberCategory === 'satgas' ||
          usr.unitTugas === 'Satgas Linmas Kecamatan' ||
          (!usr.kelurahan && usr.memberCategory !== 'satlinmas'));
      const unit = usr.unitTugas || usr.kelurahan || (isSatgas ? 'Satgas Linmas Kecamatan' : '');
      if (item.targetScope === 'semua') return true;
      if (item.targetScope === 'satgas') return isSatgas;
      if (item.targetScope === 'satlinmas') return !isSatgas && Boolean(unit);
      if (item.targetScope === 'kelurahan') {
        if (isSatgas) return false;
        return (
          Boolean(item.targetKelurahan) &&
          (usr.unitTugas === item.targetKelurahan ||
            (!usr.unitTugas && usr.kelurahan === item.targetKelurahan))
        );
      }
      return false;
    }
    return false;
  };

  const broadcastSpecialAnnouncementScoped = (
    type: 'special_announcement:created' | 'special_announcement:deleted',
    announcement: SpecialAnnouncement,
    payloadOverride?: Record<string, unknown>
  ) => {
    const data = JSON.stringify({
      type,
      payload: payloadOverride ?? announcement,
    });
    for (const client of wsClients) {
      if (client.ws.readyState !== WebSocket.OPEN || !client.userId) continue;
      const usr = db.users.find((u) => u.id === client.userId);
      if (!usr) continue;
      const allowed =
        usr.role === 'super_admin' || canViewSpecialAnnouncement(usr, announcement);
      if (allowed) {
        client.ws.send(data);
      }
    }
  };

  app.get('/api/special-announcements', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan', 'anggota'].includes(user.role)) {
      res.json({ announcements: [] });
      return;
    }
    const announcements = (db.specialAnnouncements || [])
      .filter((item) => canViewSpecialAnnouncement(user, item))
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.setHeader('Cache-Control', 'no-store');
    res.json({ announcements });
  });

  app.post('/api/special-announcements', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'admin_kelurahan') {
      res.status(403).json({
        error: 'Pengumuman dan informasi khusus hanya dapat dibuat oleh Super Admin atau Admin Kelurahan.',
      });
      return;
    }
    if (user.role === 'admin_kelurahan' && !user.kelurahan) {
      res.status(403).json({
        error: 'Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan.',
      });
      return;
    }

    const {
      title,
      content,
      category,
      targetScope,
      targetKelurahan,
      eventDate,
      eventTime,
      location,
      isImportant,
    } = req.body ?? {};

    const cleanTitle = String(title ?? '').trim();
    const cleanContent = String(content ?? '').trim();
    const cleanCategory = String(category ?? '').trim() || 'Instruksi & Pengumuman Khusus';

    if (cleanTitle.length < 3 || cleanContent.length < 5) {
      res.status(400).json({
        error: 'Judul informasi (min 3 karakter) dan isi pengumuman (min 5 karakter) wajib diisi.',
      });
      return;
    }

    let resolvedScope: AnnouncementTargetScope;
    let resolvedKelurahan: Kelurahan | undefined = undefined;
    if (user.role === 'admin_kelurahan') {
      // Admin Kelurahan dikunci strictly hanya untuk anggota kelurahannya sendiri
      resolvedScope = 'kelurahan';
      resolvedKelurahan = user.kelurahan;
    } else {
      const requestedScope = String(targetScope ?? 'semua').trim() as AnnouncementTargetScope;
      if (!['semua', 'satgas', 'satlinmas', 'kelurahan'].includes(requestedScope)) {
        res.status(400).json({ error: 'Target informasi tidak valid.' });
        return;
      }
      resolvedScope = requestedScope;
      if (resolvedScope === 'kelurahan') {
        const kel = String(targetKelurahan ?? '').trim() as Kelurahan;
        if (!KELURAHAN_LIST.includes(kel)) {
          res.status(400).json({ error: 'Pilih kelurahan tujuan untuk informasi khusus kelurahan.' });
          return;
        }
        resolvedKelurahan = kel;
      }
    }

    const announcement: SpecialAnnouncement = {
      id: `ann-${crypto.randomUUID().slice(0, 8)}`,
      title: cleanTitle,
      content: cleanContent,
      category: cleanCategory,
      targetScope: resolvedScope,
      targetKelurahan: resolvedKelurahan,
      eventDate: eventDate ? String(eventDate).trim() : undefined,
      eventTime: eventTime ? String(eventTime).trim() : undefined,
      location: location ? String(location).trim() : undefined,
      isImportant: Boolean(isImportant),
      createdById: user.id,
      createdByName: user.namaLengkap,
      createdByRole: user.role,
      createdByKelurahan: user.kelurahan,
      createdAt: new Date().toISOString(),
    };

    if (!Array.isArray(db.specialAnnouncements)) {
      db.specialAnnouncements = [];
    }
    db.specialAnnouncements.unshift(announcement);

    const recipients = db.users.filter((u) => {
      if ((u.status || 'Aktif') !== 'Aktif') return false;
      if (u.id === user.id) return false;
      if (u.role === 'anggota') {
        return canViewSpecialAnnouncement(u, announcement);
      }
      return false;
    });

    // Informasi Khusus Anggota hanya muncul sebagai pop-up & teks berjalan di dashboard Anggota
    // (tidak masuk lonceng notifikasi)
    saveDatabase();
    broadcastSpecialAnnouncementScoped('special_announcement:created', announcement);

    res.status(201).json({ announcement, recipientCount: recipients.length });
  });

  app.delete('/api/special-announcements/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'admin_kelurahan') {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin Kelurahan terkait yang berwenang menghapus informasi khusus.',
      });
      return;
    }
    const idx = (db.specialAnnouncements || []).findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Informasi khusus tidak ditemukan.' });
      return;
    }
    const target = db.specialAnnouncements![idx];
    if (user.role === 'admin_kelurahan') {
      const ownKel =
        Boolean(user.kelurahan) &&
        target.createdByRole === 'admin_kelurahan' &&
        target.targetScope === 'kelurahan' &&
        target.targetKelurahan === user.kelurahan;
      if (!ownKel) {
        res.status(403).json({
          error: 'Admin Kelurahan hanya dapat menghapus informasi khusus yang dibuat untuk kelurahannya sendiri.',
        });
        return;
      }
    }

    db.specialAnnouncements!.splice(idx, 1);
    saveDatabase();
    broadcastSpecialAnnouncementScoped('special_announcement:deleted', target, { id: target.id });
    res.json({ deletedId: target.id });
  });

  // =========================================================================
  // HOME POP-UP ANNOUNCEMENTS (SUPER ADMIN ONLY CRUD, PUBLIC ACTIVE READ)
  // =========================================================================
  const isSafeHomePopupLink = (raw: string): boolean => {
    if (!raw) return true;
    if (raw.startsWith('/') && !raw.startsWith('//')) return true;
    try {
      const parsed = new URL(raw);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  };

  const isSafeHomePopupImage = (raw: string): boolean => {
    if (!raw) return true;
    if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(raw)) {
      return true;
    }
    if (raw.startsWith('/') && !raw.startsWith('//')) return true;
    try {
      const parsed = new URL(raw);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  };

  const normalizeDateOnly = (raw: unknown): string | undefined => {
    const val = String(raw ?? '').trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(val) ? val : undefined;
  };

  const getTodayWibDateKey = (): string => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value || '2026';
    const m = parts.find((p) => p.type === 'month')?.value || '01';
    const d = parts.find((p) => p.type === 'day')?.value || '01';
    return `${y}-${m}-${d}`;
  };

  app.get('/api/home-popups/active', (req, res) => {
    const todayWib = getTodayWibDateKey();
    sendCachedPublicJson(req, res, `home-popups:${todayWib}`, 20, 60, () => {
      const active = (db.homePopups || [])
        .filter((item) => {
          if (!item.active) return false;
          if (item.startDate && todayWib < item.startDate) return false;
          if (item.endDate && todayWib > item.endDate) return false;
          return true;
        })
        .slice()
        .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());
      return { popups: active };
    });
  });

  app.get('/api/home-popups', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengelola pop-up beranda.' });
      return;
    }
    const popups = (db.homePopups || [])
      .slice()
      .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());
    res.json({ popups });
  });

  app.post('/api/home-popups', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat membuat pop-up beranda.' });
      return;
    }
    const {
      badge,
      title,
      content,
      imageUrl,
      buttonLabel,
      buttonUrl,
      theme,
      active,
      frequency,
      startDate,
      endDate,
    } = req.body ?? {};

    const cleanTitle = String(title ?? '').trim().slice(0, 140);
    const cleanContent = String(content ?? '').trim().slice(0, 2000);
    const cleanBadge = String(badge ?? 'Pengumuman').trim().slice(0, 40) || 'Pengumuman';
    const cleanImageUrl = String(imageUrl ?? '').trim();
    const cleanButtonLabel = String(buttonLabel ?? '').trim().slice(0, 48);
    const cleanButtonUrl = String(buttonUrl ?? '').trim();

    if (cleanTitle.length < 3 || cleanContent.length < 5) {
      res.status(400).json({
        error: 'Judul (min 3 karakter) dan isi pengumuman pop-up (min 5 karakter) wajib diisi.',
      });
      return;
    }
    if (!isSafeHomePopupImage(cleanImageUrl)) {
      res.status(400).json({ error: 'Format gambar pop-up tidak valid.' });
      return;
    }
    if (!isSafeHomePopupLink(cleanButtonUrl)) {
      res.status(400).json({
        error: 'Tautan tombol harus berupa rute internal (/...) atau URL https:// yang sah.',
      });
      return;
    }
    const resolvedStart = normalizeDateOnly(startDate);
    const resolvedEnd = normalizeDateOnly(endDate);
    if (resolvedStart && resolvedEnd && resolvedStart > resolvedEnd) {
      res.status(400).json({ error: 'Tanggal mulai tidak boleh melebihi tanggal selesai.' });
      return;
    }

    const allowedThemes: HomePopupTheme[] = ['emerald', 'amber', 'rose', 'slate'];
    const allowedFreq: HomePopupFrequency[] = ['once_session', 'once_day', 'always'];
    const now = new Date().toISOString();

    const popup: HomePopupAnnouncement = {
      id: `hpop-${crypto.randomUUID().slice(0, 8)}`,
      badge: cleanBadge,
      title: cleanTitle,
      content: cleanContent,
      imageUrl: cleanImageUrl || undefined,
      buttonLabel: cleanButtonLabel && cleanButtonUrl ? cleanButtonLabel : undefined,
      buttonUrl: cleanButtonLabel && cleanButtonUrl ? cleanButtonUrl : undefined,
      theme: allowedThemes.includes(theme as HomePopupTheme)
        ? (theme as HomePopupTheme)
        : 'emerald',
      active: active !== false,
      frequency: allowedFreq.includes(frequency as HomePopupFrequency)
        ? (frequency as HomePopupFrequency)
        : 'once_session',
      startDate: resolvedStart,
      endDate: resolvedEnd,
      createdById: user.id,
      createdByName: user.namaLengkap,
      createdAt: now,
      updatedAt: now,
    };

    if (!Array.isArray(db.homePopups)) {
      db.homePopups = [];
    }
    db.homePopups.unshift(popup);
    saveDatabase();
    broadcastAll({ type: 'home_popup:updated', payload: { id: popup.id, action: 'created' } });
    res.status(201).json({ popup });
  });

  app.put('/api/home-popups/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengubah pop-up beranda.' });
      return;
    }
    if (!Array.isArray(db.homePopups)) {
      db.homePopups = [];
    }
    const idx = db.homePopups.findIndex((item) => item.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pop-up beranda tidak ditemukan.' });
      return;
    }
    const existing = db.homePopups[idx];
    const body = req.body ?? {};

    const cleanTitle =
      body.title !== undefined ? String(body.title).trim().slice(0, 140) : existing.title;
    const cleanContent =
      body.content !== undefined ? String(body.content).trim().slice(0, 2000) : existing.content;
    const cleanBadge =
      body.badge !== undefined
        ? String(body.badge).trim().slice(0, 40) || 'Pengumuman'
        : existing.badge;
    const cleanImageUrl =
      body.imageUrl !== undefined ? String(body.imageUrl ?? '').trim() : existing.imageUrl || '';
    const cleanButtonLabel =
      body.buttonLabel !== undefined
        ? String(body.buttonLabel ?? '').trim().slice(0, 48)
        : existing.buttonLabel || '';
    const cleanButtonUrl =
      body.buttonUrl !== undefined
        ? String(body.buttonUrl ?? '').trim()
        : existing.buttonUrl || '';

    if (cleanTitle.length < 3 || cleanContent.length < 5) {
      res.status(400).json({
        error: 'Judul (min 3 karakter) dan isi pengumuman pop-up (min 5 karakter) wajib diisi.',
      });
      return;
    }
    if (!isSafeHomePopupImage(cleanImageUrl)) {
      res.status(400).json({ error: 'Format gambar pop-up tidak valid.' });
      return;
    }
    if (!isSafeHomePopupLink(cleanButtonUrl)) {
      res.status(400).json({
        error: 'Tautan tombol harus berupa rute internal (/...) atau URL https:// yang sah.',
      });
      return;
    }
    const resolvedStart =
      body.startDate !== undefined ? normalizeDateOnly(body.startDate) : existing.startDate;
    const resolvedEnd =
      body.endDate !== undefined ? normalizeDateOnly(body.endDate) : existing.endDate;
    if (resolvedStart && resolvedEnd && resolvedStart > resolvedEnd) {
      res.status(400).json({ error: 'Tanggal mulai tidak boleh melebihi tanggal selesai.' });
      return;
    }

    const allowedThemes: HomePopupTheme[] = ['emerald', 'amber', 'rose', 'slate'];
    const allowedFreq: HomePopupFrequency[] = ['once_session', 'once_day', 'always'];

    const updated: HomePopupAnnouncement = {
      ...existing,
      badge: cleanBadge,
      title: cleanTitle,
      content: cleanContent,
      imageUrl: cleanImageUrl || undefined,
      buttonLabel: cleanButtonLabel && cleanButtonUrl ? cleanButtonLabel : undefined,
      buttonUrl: cleanButtonLabel && cleanButtonUrl ? cleanButtonUrl : undefined,
      theme:
        body.theme !== undefined && allowedThemes.includes(body.theme as HomePopupTheme)
          ? (body.theme as HomePopupTheme)
          : existing.theme,
      active: body.active !== undefined ? Boolean(body.active) : existing.active,
      frequency:
        body.frequency !== undefined && allowedFreq.includes(body.frequency as HomePopupFrequency)
          ? (body.frequency as HomePopupFrequency)
          : existing.frequency,
      startDate: resolvedStart,
      endDate: resolvedEnd,
      updatedAt: new Date().toISOString(),
    };

    db.homePopups[idx] = updated;
    saveDatabase();
    broadcastAll({ type: 'home_popup:updated', payload: { id: updated.id, action: 'updated' } });
    res.json({ popup: updated });
  });

  app.delete('/api/home-popups/:id', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menghapus pop-up beranda.' });
      return;
    }
    if (!Array.isArray(db.homePopups)) {
      db.homePopups = [];
    }
    const idx = db.homePopups.findIndex((item) => item.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pop-up beranda tidak ditemukan.' });
      return;
    }
    const [removed] = db.homePopups.splice(idx, 1);
    saveDatabase();
    broadcastAll({ type: 'home_popup:updated', payload: { id: removed.id, action: 'deleted' } });
    res.json({ deletedId: removed.id });
  });

  // =========================================================================
  // SITE CONFIG (WHATSAPP, KANAL RESMI, SOSMED, DARURAT, JAM OPERASIONAL),
  // CUSTOM PUBLIC PAGES, & ENCRYPTED API KEY VAULT (SUPER ADMIN ONLY)
  // =========================================================================
  const DEFAULT_SITE_CONFIG_SERVER: SiteConfig = {
    whatsappNumber: '62811131025',
    whatsappDisplay: '0811 131 025',
    whatsappLabel: 'WhatsApp Piket',
    officialEmail: 'laporsimandja@gmail.com',
    officialAddress:
      'Jl. Pasir Impun No.33, Karang Pamulang, Kec. Mandalajati, Kota Bandung, Jawa Barat 40194',
    officialChannels: [
      {
        id: 'ch-wa',
        label: 'WhatsApp Resmi Mako',
        value: '0811 131 025',
        url: 'https://wa.me/62811131025',
        active: true,
      },
      {
        id: 'ch-ig',
        label: 'Instagram Resmi',
        value: '@satgaslinmas_kec_mandalajati',
        url: 'https://instagram.com/satgaslinmas_kec_mandalajati',
        active: true,
      },
      {
        id: 'ch-email',
        label: 'Email Resmi',
        value: 'laporsimandja@gmail.com',
        url: 'mailto:laporsimandja@gmail.com',
        active: true,
      },
    ],
    socialLinks: [
      {
        id: 'soc-ig',
        platform: 'instagram',
        label: 'Instagram',
        url: 'https://instagram.com/satgaslinmas_kec_mandalajati',
        active: true,
      },
      {
        id: 'soc-fb',
        platform: 'facebook',
        label: 'Facebook',
        url: 'https://facebook.com',
        active: true,
      },
      {
        id: 'soc-tw',
        platform: 'twitter',
        label: 'Twitter',
        url: 'https://twitter.com',
        active: true,
      },
    ],
    emergencyPhones: [
      {
        id: 'bandung-siaga',
        name: 'Bandung Siaga',
        subtitle: 'Layanan Darurat Terpadu Pemerintah Kota Bandung 24 Jam',
        logoUrl: '/assets/emergency/bandung-siaga-112.png',
        primaryNumber: '112',
        category: 'pemkot',
        active: true,
      },
      {
        id: 'kepolisian',
        name: 'Kepolisian',
        subtitle: 'Call Center Polri / Gangguan Kamtibmas & Tindak Kriminal',
        logoUrl: '/assets/emergency/kepolisian-110.png',
        primaryNumber: '110',
        category: 'polisi',
        active: true,
      },
      {
        id: 'damkar',
        name: 'Pemadam Kebakaran & Penyelamatan',
        subtitle: 'Diskar PB Kota Bandung — Kebakaran, Evakuasi & Penyelamatan',
        logoUrl: '/assets/emergency/damkar-113.png',
        primaryNumber: '113',
        secondaryNumber: '(022) 113',
        whatsappNumber: '0877-8280-0113',
        category: 'damkar',
        active: true,
      },
      {
        id: 'psc-119',
        name: 'Ambulance & Kegawatdaruratan Medis PSC',
        subtitle: 'Public Safety Center (PSC 119) Penanganan Medis Darurat',
        logoUrl: '/assets/emergency/psc-119.png',
        primaryNumber: '119',
        category: 'medis',
        active: true,
      },
      {
        id: 'basarnas',
        name: 'Basarnas',
        subtitle: 'Badan Nasional Pencarian dan Pertolongan (SAR & Bencana)',
        logoUrl: '/assets/emergency/basarnas-115.png',
        primaryNumber: '115',
        category: 'sar',
        active: true,
      },
      {
        id: 'pln',
        name: 'PLN',
        subtitle: 'Gangguan Kelistrikan, Tiang/Kabel Putus & Bahaya Listrik',
        logoUrl: '/assets/emergency/pln-123.png',
        primaryNumber: '123',
        category: 'listrik',
        active: true,
      },
      {
        id: 'tagana',
        name: 'Tagana Dinas Sosial',
        subtitle: 'Taruna Siaga Bencana — Bantuan Sosial & Pengungsian',
        logoUrl: '/assets/emergency/tagana-dinsos.png',
        primaryNumber: '0822-9835-5523',
        whatsappNumber: '0822-9835-5523',
        category: 'sosial',
        active: true,
      },
    ],
    operationalHours: [
      {
        id: 'op-piket',
        label: 'Piket Siaga 24 Jam',
        hours: 'Shift Pagi 07:00–19:00 · Shift Malam 19:00–07:00',
        note: 'Laporan darurat diteruskan langsung ke personel piket.',
      },
    ],
    shiftHours: DEFAULT_SHIFT_HOURS,
    showHeroLiveBadge: true,
  };

  const API_KEY_PRESETS: Array<{ name: string; label: string; description: string }> = [
    {
      name: 'CARTO_API_KEY',
      label: 'CARTO Maps API Key',
      description: 'Opsional untuk lapisan peta tambahan pada Peta Rawan Bencana.',
    },
    {
      name: 'GOOGLE_MAPS_API_KEY',
      label: 'Google Maps API Key',
      description: 'Opsional untuk integrasi geocoding & layanan peta di server.',
    },
    {
      name: 'FONNTE_API_KEY',
      label: 'WhatsApp Gateway (Fonnte) Key',
      description: 'Token gateway WhatsApp otomatis bila diaktifkan pada server.',
    },
    {
      name: 'SMTP_PASS',
      label: 'Password / App Key SMTP Email',
      description: 'Kredensial pengiriman email notifikasi resmi dari server.',
    },
  ];

  const BLOCKED_API_KEY_NAMES = new Set([
    'PATH',
    'NODE_ENV',
    'PORT',
    'HOST',
    'HOME',
    'USER',
    'SHELL',
    'LD_PRELOAD',
    'LD_LIBRARY_PATH',
    'DATABASE_URL',
    'MYSQL_URL',
    'MYSQL_HOST',
    'MYSQL_PORT',
    'MYSQL_USER',
    'MYSQL_PASSWORD',
    'MYSQL_DATABASE',
    'MYSQL_SSL',
    'CHAT_SECRET',
    'CONFIG_ENCRYPTION_KEY',
    'SUPER_ADMIN_PASSWORD',
    'DEFAULT_STAFF_PASSWORD',
    'SESSION_SECRET',
    'JWT_SECRET',
    'AUTH_SECRET',
    'COOKIE_SECRET',
    'VAPID_PRIVATE_KEY',
    'NODE_OPTIONS',
  ]);

  const getVaultCipherKey = (): Buffer => {
    const explicit =
      process.env.CONFIG_ENCRYPTION_KEY?.trim() || process.env.CHAT_SECRET?.trim() || '';
    const material = explicit
      ? `simandja-env:${explicit}`
      : `simandja-host:${process.cwd()}:laporsimandja-vault-v1`;
    return crypto.createHash('sha256').update(material).digest();
  };

  const encryptSecretValue = (
    plain: string
  ): { ciphertext: string; iv: string; authTag: string; last4: string } => {
    const key = getVaultCipherKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const trimmed = plain.trim();
    const last4 = trimmed.length >= 4 ? trimmed.slice(-4) : trimmed.slice(-2);
    return {
      ciphertext: encrypted.toString('base64'),
      iv: iv.toString('base64'),
      authTag: authTag.toString('base64'),
      last4,
    };
  };

  const decryptSecretValue = (rec: EncryptedApiKeyRecord): string | null => {
    try {
      const key = getVaultCipherKey();
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        key,
        Buffer.from(rec.iv, 'base64')
      );
      decipher.setAuthTag(Buffer.from(rec.authTag, 'base64'));
      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(rec.ciphertext, 'base64')),
        decipher.final(),
      ]);
      return decrypted.toString('utf8');
    } catch {
      return null;
    }
  };

  // =========================================================================
  // PENGATURAN EMAIL SMTP (TERENKRIPSI AES-256-GCM + FALLBACK .ENV)
  // =========================================================================
  const getEffectiveSmtpConfig = () => {
    const saved = db.smtpSettings;
    const savedPass =
      saved?.passEnc && saved.passEnc.ciphertext && saved.passEnc.iv && saved.passEnc.authTag
        ? decryptSecretValue({
            name: 'SMTP_PASS',
            label: 'SMTP Password',
            ...saved.passEnc,
            updatedAt: saved.updatedAt || '',
            updatedBy: saved.updatedBy || '',
          })
        : null;
    const envHost = String(process.env.SMTP_HOST || '').trim();
    const envPort = Number(process.env.SMTP_PORT || 465);
    const envUser = String(process.env.SMTP_USER || '').trim();
    const envPass = String(process.env.SMTP_PASS || '').trim();
    const envFrom = String(process.env.SMTP_FROM || '').trim();

    const host = String(saved?.host || envHost || 'smtp.gmail.com').trim();
    const port = Number(saved?.port || envPort || 465);
    const user = String(saved?.user || envUser || '').trim();
    const pass = String(savedPass || envPass || '').trim();
    const from = String(saved?.from || envFrom || (user ? `LAPOR SiMandja <${user}>` : '')).trim();
    const enabled =
      saved?.enabled !== undefined ? Boolean(saved.enabled) : Boolean(host && user && pass);
    const source: 'dashboard' | 'env' | 'none' =
      saved?.passEnc && savedPass
        ? 'dashboard'
        : envUser && envPass
          ? 'env'
          : 'none';
    const passLast4 =
      saved?.passEnc?.last4 || (envPass ? envPass.slice(-4) : '');

    return {
      enabled,
      host,
      port: Number.isFinite(port) && port > 0 && port <= 65535 ? port : 465,
      user,
      pass,
      from,
      hasPass: Boolean(pass),
      passLast4,
      source,
      configured: Boolean(enabled && host && user && pass),
      updatedAt: saved?.updatedAt,
      updatedBy: saved?.updatedBy,
    };
  };

  const sendEmailViaSmtp = async (opts: {
    to: string;
    subject: string;
    text: string;
    html?: string;
    overrideConfig?: ReturnType<typeof getEffectiveSmtpConfig>;
  }): Promise<{ ok: boolean; error?: string }> => {
    const cfg = opts.overrideConfig || getEffectiveSmtpConfig();
    if (!cfg.host || !cfg.user || !cfg.pass) {
      return { ok: false, error: 'Konfigurasi SMTP belum lengkap (host, email, atau sandi aplikasi kosong).' };
    }
    try {
      const transporter = nodemailer.createTransport({
        host: cfg.host,
        port: cfg.port,
        secure: cfg.port === 465,
        auth: {
          user: cfg.user,
          pass: cfg.pass.replace(/\s+/g, ''),
        },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      });
      const rawAppUrl = (process.env.APP_URL || process.env.SHARED_APP_URL || '').trim().replace(/\/+$/, '');
      const hasPublicHttpsUrl =
        /^https:\/\/[^/]+/i.test(rawAppUrl) &&
        !/^https:\/\/(localhost|127\.0\.0\.1|\d+\.\d+\.\d+\.\d+)(:\d+)?(\/|$)/i.test(rawAppUrl);

      let finalHtml = opts.html || '';
      const crestAttachments: Array<{
        filename: string;
        path: string;
        cid: string;
        contentType: string;
        contentDisposition: 'inline';
        headers: Record<string, string>;
      }> = [];

      const inlineLogos: Array<{
        cid: string;
        assetFile: string;
        attachmentName: string;
        alt: string;
        width: number;
        height: number;
      }> = [
        {
          cid: 'kota-bandung-logo',
          assetFile: 'logo-kota-bandung-email.png',
          attachmentName: 'kota-bandung-logo.png',
          alt: 'Lambang Pemerintah Kota Bandung',
          width: 42,
          height: 36,
        },
        {
          cid: 'simandja-crest',
          assetFile: 'logo-simandja-crest-email.png',
          attachmentName: 'simandja-crest.png',
          alt: 'Logo Satgas Linmas Mandalajati',
          width: 42,
          height: 42,
        },
      ];

      for (const logo of inlineLogos) {
        const cidRef = `cid:${logo.cid}`;
        if (!finalHtml || !finalHtml.includes(cidRef)) continue;

        if (hasPublicHttpsUrl) {
          // Render sebagai background-image non-interaktif agar tidak muncul sebagai lampiran
          // dan tidak dapat diklik/diunduh sebagai file gambar di Gmail.
          const publicLogoUrl = `${rawAppUrl}/assets/${logo.assetFile}`;
          const imgRegex = new RegExp(`<img\\b[^>]*src=["']cid:${logo.cid}["'][^>]*\\/?>`, 'gi');
          finalHtml = finalHtml.replace(
            imgRegex,
            `<div role="img" aria-label="${logo.alt}" style="display:block;width:${logo.width}px;height:${logo.height}px;background-image:url('${publicLogoUrl}');background-size:contain;background-repeat:no-repeat;background-position:center;pointer-events:none;-webkit-user-select:none;user-select:none;font-size:0;line-height:0;">&nbsp;</div>`
          );
        } else {
          // Fallback lokal/non-HTTPS: tetap inline (bukan attachment unduhan)
          const candidates = [
            path.join(process.cwd(), 'public', 'assets', logo.assetFile),
            path.join(process.cwd(), 'dist', 'assets', logo.assetFile),
          ];
          const logoPath = candidates.find((p) => fs.existsSync(p));
          if (logoPath) {
            crestAttachments.push({
              filename: logo.attachmentName,
              path: logoPath,
              cid: logo.cid,
              contentType: 'image/png',
              contentDisposition: 'inline',
              headers: {
                'Content-ID': `<${logo.cid}>`,
                'X-Attachment-Id': logo.cid,
              },
            });
          }
        }
      }

      await transporter.sendMail({
        from: cfg.from || `LAPOR SiMandja <${cfg.user}>`,
        to: opts.to,
        subject: opts.subject,
        text: opts.text,
        html: finalHtml,
        ...(crestAttachments.length > 0 ? { attachments: crestAttachments } : {}),
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: (err as Error)?.message || 'Gagal mengirim email melalui SMTP.' };
    }
  };

  app.get('/api/admin/smtp-settings', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengakses pengaturan SMTP email.' });
      return;
    }
    const cfg = getEffectiveSmtpConfig();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      enabled: cfg.enabled,
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      from: cfg.from,
      hasPass: cfg.hasPass,
      passLast4: cfg.passLast4,
      source: cfg.source,
      configured: cfg.configured,
      updatedAt: cfg.updatedAt,
      updatedBy: cfg.updatedBy,
    });
  });

  app.put('/api/admin/smtp-settings', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengubah pengaturan SMTP email.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const prev = db.smtpSettings;
    const enabled = Boolean(body.enabled);
    const host = String(body.host || prev?.host || 'smtp.gmail.com').trim().slice(0, 120);
    const portNum = Math.round(Number(body.port || prev?.port || 465));
    const port = Number.isFinite(portNum) && portNum > 0 && portNum <= 65535 ? portNum : 465;
    const user = String(body.user ?? prev?.user ?? '').trim().slice(0, 180);
    const from = String(body.from ?? prev?.from ?? '').trim().slice(0, 200);
    const rawPass = typeof body.pass === 'string' ? body.pass.replace(/\s+/g, '').trim() : '';

    if (enabled && (!host || !user)) {
      res.status(400).json({ error: 'Host SMTP dan email pengirim wajib diisi saat SMTP diaktifkan.' });
      return;
    }
    let passEnc = prev?.passEnc;
    if (rawPass) {
      if (rawPass.length < 8) {
        res.status(400).json({ error: 'Sandi aplikasi SMTP minimal 8 karakter.' });
        return;
      }
      passEnc = encryptSecretValue(rawPass);
    }
    if (body.clearPass === true) {
      passEnc = undefined;
    }

    db.smtpSettings = {
      enabled,
      host,
      port,
      user,
      passEnc,
      from: from || (user ? `LAPOR SiMandja <${user}>` : ''),
      updatedAt: new Date().toISOString(),
      updatedBy: req.currentUser!.namaLengkap,
    };
    saveDatabase();
    const cfg = getEffectiveSmtpConfig();
    res.json({
      ok: true,
      enabled: cfg.enabled,
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      from: cfg.from,
      hasPass: cfg.hasPass,
      passLast4: cfg.passLast4,
      source: cfg.source,
      configured: cfg.configured,
      updatedAt: cfg.updatedAt,
      updatedBy: cfg.updatedBy,
    });
  });

  app.post('/api/admin/smtp-settings/test', requireAuth, async (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menguji pengiriman SMTP.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const toEmail = String(body.toEmail || req.currentUser!.email || '').trim();
    if (!toEmail || !toEmail.includes('@')) {
      res.status(400).json({ error: 'Masukkan alamat email tujuan pengujian yang valid.' });
      return;
    }
    const current = getEffectiveSmtpConfig();
    const rawPass = typeof body.pass === 'string' ? body.pass.replace(/\s+/g, '').trim() : '';
    const testCfg = {
      ...current,
      host: String(body.host || current.host || 'smtp.gmail.com').trim(),
      port: Number(body.port || current.port || 465),
      user: String(body.user || current.user || '').trim(),
      from: String(body.from || current.from || '').trim(),
      pass: rawPass || current.pass,
    };
    const testTpl = buildSmtpTestEmailTemplate({
      toEmail,
      host: testCfg.host,
      port: testCfg.port,
    });
    const result = await sendEmailViaSmtp({
      to: toEmail,
      ...testTpl,
      overrideConfig: testCfg,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error || 'Pengujian SMTP gagal.' });
      return;
    }
    res.json({ ok: true, message: `Email uji berhasil dikirim ke ${toEmail}.` });
  });

  // =========================================================================
  // PENGATURAN WHATSAPP GATEWAY API (TERENKRIPSI AES-256-GCM + FALLBACK .ENV)
  // =========================================================================
  type WhatsappProvider = 'fonnte' | 'wablas' | 'meta' | 'custom';

  const DEFAULT_WA_API_URLS: Record<WhatsappProvider, string> = {
    fonnte: 'https://api.fonnte.com/send',
    wablas: 'https://jogja.wablas.com/api/send-message',
    meta: 'https://graph.facebook.com/v20.0',
    custom: '',
  };

  const normalizeWhatsappTarget = (raw: string): string => {
    let digits = String(raw || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
    else if (digits.startsWith('8')) digits = `62${digits}`;
    if (digits.length < 9 || digits.length > 16) return '';
    return digits;
  };

  const normalizeWhatsappGroupTarget = (raw: string): string => {
    const clean = String(raw || '').trim();
    if (!clean) return '';
    if (/^[0-9-]{8,40}@g\.us$/i.test(clean)) return clean.toLowerCase();
    if (/^[0-9-]{10,32}$/.test(clean)) return clean;
    return '';
  };

  const sanitizeWhatsappGroupIds = (
    raw: unknown
  ): { semuanya?: string; kecamatan?: string; kelurahan?: Partial<Record<Kelurahan, string>> } => {
    const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const semuanya = normalizeWhatsappGroupTarget(String(src.semuanya || ''));
    const kecamatan = normalizeWhatsappGroupTarget(String(src.kecamatan || ''));
    const rawKel =
      src.kelurahan && typeof src.kelurahan === 'object'
        ? (src.kelurahan as Record<string, unknown>)
        : {};
    const kelurahan: Partial<Record<Kelurahan, string>> = {};
    for (const kel of KELURAHAN_LIST) {
      const val = normalizeWhatsappGroupTarget(String(rawKel[kel] || ''));
      if (val) kelurahan[kel] = val;
    }
    return {
      ...(semuanya ? { semuanya } : {}),
      ...(kecamatan ? { kecamatan } : {}),
      ...(Object.keys(kelurahan).length > 0 ? { kelurahan } : {}),
    };
  };

  const isSafeExternalUrl = (rawUrl: string): boolean => {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host === '::1' ||
        host.startsWith('169.254.') ||
        host.startsWith('10.') ||
        host.startsWith('192.168.')
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  };

  const getEffectiveWhatsappConfig = () => {
    const saved = db.whatsappSettings;
    const savedKey =
      saved?.apiKeyEnc && saved.apiKeyEnc.ciphertext && saved.apiKeyEnc.iv && saved.apiKeyEnc.authTag
        ? decryptSecretValue({
            name: 'WHATSAPP_API_KEY',
            label: 'WhatsApp API Key',
            ...saved.apiKeyEnc,
            updatedAt: saved.updatedAt || '',
            updatedBy: saved.updatedBy || '',
          })
        : null;
    const envProviderRaw = String(process.env.WHATSAPP_PROVIDER || 'fonnte').trim().toLowerCase();
    const envProvider: WhatsappProvider =
      envProviderRaw === 'wablas' || envProviderRaw === 'meta' || envProviderRaw === 'custom'
        ? envProviderRaw
        : 'fonnte';
    const envUrl = String(process.env.WHATSAPP_API_URL || '').trim();
    const envPhoneId = String(process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
    const envKey = String(process.env.WHATSAPP_API_KEY || '').trim();

    const provider: WhatsappProvider =
      saved?.provider === 'wablas' || saved?.provider === 'meta' || saved?.provider === 'custom' || saved?.provider === 'fonnte'
        ? saved.provider
        : envProvider;
    const apiUrl = String(saved?.apiUrl || envUrl || DEFAULT_WA_API_URLS[provider] || '').trim();
    const phoneNumberId = String(saved?.phoneNumberId || envPhoneId || '').trim();
    const apiKey = String(savedKey || envKey || '').trim();
    const enabled =
      saved?.enabled !== undefined ? Boolean(saved.enabled) : Boolean(apiKey);
    const groupForwardEnabled = Boolean(saved?.groupForwardEnabled);
    const groupIds = sanitizeWhatsappGroupIds(saved?.groupIds);
    const source: 'dashboard' | 'env' | 'none' =
      saved?.apiKeyEnc && savedKey
        ? 'dashboard'
        : envKey
          ? 'env'
          : 'none';
    const apiKeyLast4 = saved?.apiKeyEnc?.last4 || (envKey ? envKey.slice(-4) : '');
    const configured = Boolean(apiKey && (provider !== 'custom' || apiUrl) && (provider !== 'meta' || phoneNumberId));

    return {
      enabled,
      provider,
      apiUrl,
      phoneNumberId,
      apiKey,
      hasApiKey: Boolean(apiKey),
      apiKeyLast4,
      source,
      configured,
      activeForPublic: Boolean(enabled && configured),
      groupForwardEnabled,
      groupIds,
      updatedAt: saved?.updatedAt || '',
      updatedBy: saved?.updatedBy || '',
    };
  };

  const sendWhatsappMessage = async (
    toRaw: string,
    message: string,
    override?: { provider: WhatsappProvider; apiUrl: string; phoneNumberId: string; apiKey: string },
    opts?: { isGroup?: boolean; imageUrl?: string }
  ): Promise<{ ok: boolean; error?: string }> => {
    const isGroup = Boolean(opts?.isGroup);
    const target = isGroup
      ? normalizeWhatsappGroupTarget(toRaw)
      : normalizeWhatsappTarget(toRaw);
    if (!target) {
      return {
        ok: false,
        error: isGroup
          ? 'ID Grup WhatsApp tujuan tidak valid (format: 120363xxxxxxxxx@g.us).'
          : 'Nomor WhatsApp tujuan tidak valid.',
      };
    }
    const cfg = override || getEffectiveWhatsappConfig();
    if (isGroup && cfg.provider === 'meta') {
      return {
        ok: false,
        error: 'Meta WhatsApp Cloud API tidak mendukung pengiriman ke grup WhatsApp biasa. Gunakan Fonnte, Wablas, atau Custom.',
      };
    }
    if (!override) {
      const fullCfg = getEffectiveWhatsappConfig();
      if (!fullCfg.enabled || !fullCfg.configured) {
        return { ok: false, error: 'WhatsApp API sedang nonaktif atau belum dikonfigurasi.' };
      }
    }
    if (!cfg.apiKey) {
      return { ok: false, error: 'API Key WhatsApp kosong.' };
    }

    const endpoint =
      cfg.provider === 'meta'
        ? `${(cfg.apiUrl || DEFAULT_WA_API_URLS.meta).replace(/\/+$/, '')}/${encodeURIComponent(cfg.phoneNumberId)}/messages`
        : cfg.apiUrl || DEFAULT_WA_API_URLS[cfg.provider];

    if (!endpoint || !isSafeExternalUrl(endpoint)) {
      return { ok: false, error: 'URL endpoint WhatsApp API tidak valid atau tidak diizinkan.' };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      let headers: Record<string, string> = {};
      let body = '';

      const safeImageUrl =
        opts?.imageUrl && /^https?:\/\//i.test(opts.imageUrl) && isSafeExternalUrl(opts.imageUrl)
          ? opts.imageUrl
          : '';

      if (cfg.provider === 'fonnte') {
        headers = {
          Authorization: cfg.apiKey,
          'Content-Type': 'application/json',
        };
        body = JSON.stringify({
          target,
          message,
          ...(isGroup ? {} : { countryCode: '62' }),
          ...(safeImageUrl ? { url: safeImageUrl } : {}),
        });
      } else if (cfg.provider === 'wablas') {
        headers = {
          Authorization: cfg.apiKey,
          'Content-Type': 'application/json',
        };
        body = JSON.stringify({
          phone: target,
          message,
          ...(isGroup ? { isGroup: true } : {}),
          ...(safeImageUrl ? { image: safeImageUrl } : {}),
        });
      } else if (cfg.provider === 'meta') {
        if (!cfg.phoneNumberId) {
          return { ok: false, error: 'Phone Number ID wajib diisi untuk Meta WhatsApp Cloud API.' };
        }
        headers = {
          Authorization: `Bearer ${cfg.apiKey}`,
          'Content-Type': 'application/json',
        };
        body = JSON.stringify({
          messaging_product: 'whatsapp',
          to: target,
          type: 'text',
          text: { body: message },
        });
      } else {
        headers = {
          Authorization: `Bearer ${cfg.apiKey}`,
          'Content-Type': 'application/json',
        };
        body = JSON.stringify({
          target,
          phone: target,
          message,
          ...(isGroup ? { isGroup: true } : {}),
          ...(safeImageUrl ? { imageUrl: safeImageUrl } : {}),
        });
      }

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers,
        body,
        signal: controller.signal,
      });
      const text = await resp.text().catch(() => '');
      if (!resp.ok) {
        return {
          ok: false,
          error: `Gateway menolak (HTTP ${resp.status}): ${text.slice(0, 180) || 'Gagal mengirim pesan.'}`,
        };
      }
      // Fonnte returns HTTP 200 with { status: false, reason: '...' } on invalid token/target
      try {
        const json = JSON.parse(text) as Record<string, unknown>;
        if (json && json.status === false) {
          return {
            ok: false,
            error: String(json.reason || json.message || 'Provider mengembalikan status gagal.'),
          };
        }
      } catch {
        // non-JSON 2xx response is fine
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal menghubungi server WhatsApp API.',
      };
    } finally {
      clearTimeout(timer);
    }
  };

  const notifyReporterWhatsapp = (
    report: Report | undefined,
    titleLine: string,
    extraNote?: string
  ) => {
    if (!report?.whatsappNumber) return;
    const cfg = getEffectiveWhatsappConfig();
    if (!cfg.enabled || !cfg.configured) return;
    const msgLines = [
      `*LAPOR SiMandja — Kecamatan Mandalajati*`,
      ``,
      titleLine,
      `• Nomor Resi: *${report.ticketNumber}*`,
      `• Judul: ${report.judul}`,
      `• Wilayah: Kel. ${report.kelurahan}`,
      `• Status: *${report.kasusDitutup ? 'Ditutup' : report.tahap}*`,
    ];
    if (extraNote && extraNote.trim()) {
      msgLines.push(`• Catatan: ${extraNote.trim().slice(0, 280)}`);
    }
    msgLines.push(
      ``,
      `Lacak status laporan Anda kapan saja melalui halaman Lacak Status LAPOR SiMandja.`
    );
    void sendWhatsappMessage(report.whatsappNumber, msgLines.join('\n')).catch((err) => {
      console.warn('[WA] Gagal mengirim update resi:', err?.message || err);
    });
  };

  // Public boolean status ONLY (no secrets or URLs exposed)
  app.get('/api/public/whatsapp-status', (_req, res) => {
    const cfg = getEffectiveWhatsappConfig();
    res.json({ enabled: cfg.activeForPublic });
  });

  app.get('/api/admin/whatsapp-settings', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengakses pengaturan WhatsApp API.' });
      return;
    }
    const cfg = getEffectiveWhatsappConfig();
    res.json({
      enabled: cfg.enabled,
      provider: cfg.provider,
      apiUrl: cfg.apiUrl,
      phoneNumberId: cfg.phoneNumberId,
      hasApiKey: cfg.hasApiKey,
      apiKeyLast4: cfg.apiKeyLast4,
      source: cfg.source,
      configured: cfg.configured,
      activeForPublic: cfg.activeForPublic,
      groupForwardEnabled: cfg.groupForwardEnabled,
      groupIds: cfg.groupIds,
      updatedAt: cfg.updatedAt,
      updatedBy: cfg.updatedBy,
    });
  });

  app.put('/api/admin/whatsapp-settings', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengubah pengaturan WhatsApp API.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const prev = db.whatsappSettings;
    const providerRaw = String(body.provider || prev?.provider || 'fonnte').trim().toLowerCase();
    const provider: WhatsappProvider =
      providerRaw === 'wablas' || providerRaw === 'meta' || providerRaw === 'custom'
        ? providerRaw
        : 'fonnte';
    const rawApiUrl = String(body.apiUrl ?? prev?.apiUrl ?? DEFAULT_WA_API_URLS[provider] ?? '').trim();
    if (rawApiUrl && !isSafeExternalUrl(rawApiUrl)) {
      res.status(400).json({ error: 'URL endpoint WhatsApp API harus berupa URL HTTP/HTTPS publik yang valid.' });
      return;
    }
    const phoneNumberId = String(body.phoneNumberId ?? prev?.phoneNumberId ?? '').trim().slice(0, 80);
    const enabled = body.enabled !== undefined ? Boolean(body.enabled) : Boolean(prev?.enabled);
    const groupForwardEnabled =
      body.groupForwardEnabled !== undefined
        ? Boolean(body.groupForwardEnabled)
        : Boolean(prev?.groupForwardEnabled);
    const groupIds =
      body.groupIds !== undefined
        ? sanitizeWhatsappGroupIds(body.groupIds)
        : sanitizeWhatsappGroupIds(prev?.groupIds);
    const clearApiKey = Boolean(body.clearApiKey);
    const rawKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';

    let apiKeyEnc = clearApiKey ? undefined : prev?.apiKeyEnc;
    if (rawKey) {
      const enc = encryptSecretValue(rawKey);
      apiKeyEnc = {
        ciphertext: enc.ciphertext,
        iv: enc.iv,
        authTag: enc.authTag,
        last4: rawKey.slice(-4),
      };
    }

    db.whatsappSettings = {
      enabled,
      provider,
      apiUrl: rawApiUrl || DEFAULT_WA_API_URLS[provider],
      phoneNumberId,
      apiKeyEnc,
      groupForwardEnabled,
      groupIds,
      updatedAt: new Date().toISOString(),
      updatedBy: req.currentUser!.namaLengkap,
    };
    saveDatabase();
    const cfg = getEffectiveWhatsappConfig();
    res.json({
      ok: true,
      enabled: cfg.enabled,
      provider: cfg.provider,
      apiUrl: cfg.apiUrl,
      phoneNumberId: cfg.phoneNumberId,
      hasApiKey: cfg.hasApiKey,
      apiKeyLast4: cfg.apiKeyLast4,
      source: cfg.source,
      configured: cfg.configured,
      activeForPublic: cfg.activeForPublic,
      groupForwardEnabled: cfg.groupForwardEnabled,
      groupIds: cfg.groupIds,
      updatedAt: cfg.updatedAt,
      updatedBy: cfg.updatedBy,
    });
  });

  // =========================================================================
  // CLOUDFLARE TURNSTILE (Anti-Bot Verification for Register & Forgot Password)
  // =========================================================================
  function getEffectiveTurnstileConfig() {
    const saved = db.turnstileSettings;
    const envSiteKey = (process.env.TURNSTILE_SITE_KEY || '').trim();
    const envSecretKey = (process.env.TURNSTILE_SECRET_KEY || '').trim();

    if (saved) {
      const decryptedSecret = saved.secretKeyEnc
        ? decryptSecretValue({
            name: 'TURNSTILE_SECRET_KEY',
            label: 'Cloudflare Turnstile Secret Key',
            ...saved.secretKeyEnc,
            updatedAt: saved.updatedAt || '',
            updatedBy: saved.updatedBy || '',
          })
        : null;
      const siteKey = (saved.siteKey || '').trim() || envSiteKey;
      const secretKey = decryptedSecret || envSecretKey;
      const themeRaw = String(saved.theme || 'auto').toLowerCase();
      const theme: 'auto' | 'light' | 'dark' =
        themeRaw === 'light' || themeRaw === 'dark' ? themeRaw : 'auto';
      const hasSecretKey = Boolean(secretKey);
      const configured = Boolean(siteKey) && hasSecretKey;
      const enabled = Boolean(saved.enabled);
      const secretKeyLast4 = saved.secretKeyEnc?.last4 || (secretKey ? secretKey.slice(-4) : '');
      const source: 'dashboard' | 'env' | 'none' =
        saved.siteKey || saved.secretKeyEnc ? 'dashboard' : envSiteKey || envSecretKey ? 'env' : 'none';
      return {
        enabled,
        siteKey,
        secretKey,
        hasSecretKey,
        secretKeyLast4,
        theme,
        source,
        configured,
        activeForPublic: enabled && configured,
        updatedAt: saved.updatedAt,
        updatedBy: saved.updatedBy,
      };
    }

    const configured = Boolean(envSiteKey) && Boolean(envSecretKey);
    return {
      enabled: configured,
      siteKey: envSiteKey,
      secretKey: envSecretKey,
      hasSecretKey: Boolean(envSecretKey),
      secretKeyLast4: envSecretKey ? envSecretKey.slice(-4) : '',
      theme: 'auto' as const,
      source: (envSiteKey || envSecretKey ? 'env' : 'none') as 'dashboard' | 'env' | 'none',
      configured,
      activeForPublic: configured,
      updatedAt: undefined,
      updatedBy: undefined,
    };
  }

  async function verifyTurnstileToken(
    token: string,
    remoteIp?: string
  ): Promise<{ ok: boolean; error?: string; errorCodes?: string[] }> {
    const cfg = getEffectiveTurnstileConfig();
    if (!cfg.activeForPublic || !cfg.secretKey) {
      return { ok: true };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const form = new URLSearchParams();
      form.append('secret', cfg.secretKey);
      form.append('response', token);
      if (remoteIp && remoteIp !== 'unknown') {
        form.append('remoteip', remoteIp);
      }
      const resp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
        signal: controller.signal,
      });
      if (!resp.ok) {
        return {
          ok: false,
          error: 'Gagal menghubungi server verifikasi keamanan. Silakan coba beberapa saat lagi.',
        };
      }
      const data = (await resp.json()) as { success?: boolean; 'error-codes'?: string[] };
      if (data.success === true) {
        return { ok: true };
      }
      const codes = Array.isArray(data['error-codes']) ? data['error-codes'] : [];
      const expired = codes.includes('timeout-or-duplicate');
      return {
        ok: false,
        error: expired
          ? 'Verifikasi keamanan kedaluwarsa. Silakan centang ulang verifikasi.'
          : 'Verifikasi keamanan gagal. Silakan coba ulangi.',
        errorCodes: codes,
      };
    } catch (err) {
      console.error('[turnstile] siteverify error:', err);
      return {
        ok: false,
        error: 'Koneksi ke layanan verifikasi keamanan terputus. Silakan coba lagi.',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  app.get('/api/auth/turnstile-config', (_req, res) => {
    const cfg = getEffectiveTurnstileConfig();
    res.json({
      enabled: cfg.activeForPublic,
      siteKey: cfg.activeForPublic ? cfg.siteKey : '',
      theme: cfg.theme,
    });
  });

  app.get('/api/admin/turnstile-settings', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengakses pengaturan Cloudflare Turnstile.' });
      return;
    }
    const cfg = getEffectiveTurnstileConfig();
    res.json({
      enabled: cfg.enabled,
      siteKey: cfg.siteKey,
      hasSecretKey: cfg.hasSecretKey,
      secretKeyLast4: cfg.secretKeyLast4,
      theme: cfg.theme,
      source: cfg.source,
      configured: cfg.configured,
      activeForPublic: cfg.activeForPublic,
      updatedAt: cfg.updatedAt,
      updatedBy: cfg.updatedBy,
    });
  });

  app.put('/api/admin/turnstile-settings', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengubah pengaturan Cloudflare Turnstile.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const prev = db.turnstileSettings;
    const enabled = body.enabled !== undefined ? Boolean(body.enabled) : Boolean(prev?.enabled);
    const siteKey = String(body.siteKey ?? prev?.siteKey ?? '').trim().slice(0, 200);
    const themeRaw = String(body.theme || prev?.theme || 'auto').trim().toLowerCase();
    const theme: 'auto' | 'light' | 'dark' =
      themeRaw === 'light' || themeRaw === 'dark' ? themeRaw : 'auto';
    const clearSecretKey = Boolean(body.clearSecretKey);
    const rawSecret = typeof body.secretKey === 'string' ? body.secretKey.trim() : '';

    let secretKeyEnc = clearSecretKey ? undefined : prev?.secretKeyEnc;
    if (rawSecret) {
      const enc = encryptSecretValue(rawSecret);
      secretKeyEnc = {
        ciphertext: enc.ciphertext,
        iv: enc.iv,
        authTag: enc.authTag,
        last4: enc.last4,
      };
    }

    db.turnstileSettings = {
      enabled,
      siteKey,
      secretKeyEnc,
      theme,
      updatedAt: new Date().toISOString(),
      updatedBy: req.currentUser!.namaLengkap,
    };
    saveDatabase();
    const cfg = getEffectiveTurnstileConfig();
    res.json({
      ok: true,
      enabled: cfg.enabled,
      siteKey: cfg.siteKey,
      hasSecretKey: cfg.hasSecretKey,
      secretKeyLast4: cfg.secretKeyLast4,
      theme: cfg.theme,
      source: cfg.source,
      configured: cfg.configured,
      activeForPublic: cfg.activeForPublic,
      updatedAt: cfg.updatedAt,
      updatedBy: cfg.updatedBy,
    });
  });

  app.get('/api/admin/google-oauth-settings', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengakses pengaturan Google OAuth.' });
      return;
    }
    const cfg = getGoogleOAuthConfig(req);
    res.json({
      enabled: cfg.enabled,
      clientId: cfg.clientId,
      hasClientSecret: cfg.hasClientSecret,
      clientSecretLast4: cfg.clientSecretLast4,
      redirectUri: cfg.explicitRedirect,
      defaultRedirectUri: cfg.defaultRedirect,
      source: cfg.source,
      configured: cfg.configured,
      activeForPublic: cfg.activeForPublic,
      updatedAt: cfg.updatedAt,
      updatedBy: cfg.updatedBy,
    });
  });

  app.put('/api/admin/google-oauth-settings', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengubah pengaturan Google OAuth.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const prev = db.googleOAuthSettings;
    const enabled = body.enabled !== undefined ? Boolean(body.enabled) : Boolean(prev?.enabled);
    const clientId = String(body.clientId ?? prev?.clientId ?? '').trim().slice(0, 260);
    const redirectUriRaw = String(body.redirectUri ?? prev?.redirectUri ?? '').trim().slice(0, 300);
    if (redirectUriRaw && !/^https?:\/\//i.test(redirectUriRaw)) {
      res.status(400).json({ error: 'Redirect URI harus diawali dengan http:// atau https://.' });
      return;
    }
    const clearClientSecret = Boolean(body.clearClientSecret);
    const rawSecret = typeof body.clientSecret === 'string' ? body.clientSecret.trim() : '';

    let clientSecretEnc = clearClientSecret ? undefined : prev?.clientSecretEnc;
    if (rawSecret) {
      const enc = encryptSecretValue(rawSecret);
      clientSecretEnc = {
        ciphertext: enc.ciphertext,
        iv: enc.iv,
        authTag: enc.authTag,
        last4: enc.last4,
      };
    }

    db.googleOAuthSettings = {
      enabled,
      clientId,
      clientSecretEnc,
      redirectUri: redirectUriRaw || undefined,
      updatedAt: new Date().toISOString(),
      updatedBy: req.currentUser!.namaLengkap,
    };
    saveDatabase();
    const cfg = getGoogleOAuthConfig(req);
    broadcastAll({
      type: 'google_oauth:updated',
      payload: {
        enabled: cfg.activeForPublic,
        configured: cfg.configured,
        explicitlyDisabled: !cfg.enabled,
      },
    });
    res.json({
      ok: true,
      enabled: cfg.enabled,
      clientId: cfg.clientId,
      hasClientSecret: cfg.hasClientSecret,
      clientSecretLast4: cfg.clientSecretLast4,
      redirectUri: cfg.explicitRedirect,
      defaultRedirectUri: cfg.defaultRedirect,
      source: cfg.source,
      configured: cfg.configured,
      activeForPublic: cfg.activeForPublic,
      updatedAt: cfg.updatedAt,
      updatedBy: cfg.updatedBy,
    });
  });

  app.post('/api/admin/whatsapp-settings/test', requireAuth, async (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menguji pengiriman WhatsApp API.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const toPhone = String(body.toPhone || '').trim();
    const isGroupTest = toPhone.toLowerCase().endsWith('@g.us');
    const validTarget = isGroupTest
      ? normalizeWhatsappGroupTarget(toPhone)
      : normalizeWhatsappTarget(toPhone);
    if (!validTarget) {
      res.status(400).json({
        error: isGroupTest
          ? 'ID Grup WhatsApp pengujian tidak valid (contoh: 120363xxxxxxxxx@g.us).'
          : 'Masukkan nomor WhatsApp atau ID Grup (@g.us) tujuan pengujian yang valid.',
      });
      return;
    }
    const current = getEffectiveWhatsappConfig();
    const providerRaw = String(body.provider || current.provider || 'fonnte').trim().toLowerCase();
    const provider: WhatsappProvider =
      providerRaw === 'wablas' || providerRaw === 'meta' || providerRaw === 'custom'
        ? providerRaw
        : 'fonnte';
    const rawKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
    const testCfg = {
      provider,
      apiUrl: String(body.apiUrl || current.apiUrl || DEFAULT_WA_API_URLS[provider] || '').trim(),
      phoneNumberId: String(body.phoneNumberId || current.phoneNumberId || '').trim(),
      apiKey: rawKey || current.apiKey,
    };
    const result = await sendWhatsappMessage(
      toPhone,
      isGroupTest
        ? `*Tes Grup WhatsApp — LAPOR SiMandja*\n\nKoneksi gateway *${provider.toUpperCase()}* berhasil terhubung ke grup ini. Laporan kegiatan & temuan kejadian akan diteruskan otomatis sesuai aturan grup.`
        : `*Tes Koneksi WhatsApp API — LAPOR SiMandja*\n\nPengaturan gateway *${provider.toUpperCase()}* berhasil terhubung. Update resi pelapor akan terkirim otomatis ke nomor WhatsApp pelapor.`,
      testCfg,
      { isGroup: isGroupTest }
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error || 'Pengujian WhatsApp API gagal.' });
      return;
    }
    res.json({ ok: true, message: `Pesan uji berhasil dikirim ke ${validTarget}.` });
  });

  function getServerApiKey(name: string): string {
    const keyName = String(name || '').trim().toUpperCase();
    if (!keyName || BLOCKED_API_KEY_NAMES.has(keyName)) return '';
    const stored = (db.apiKeyVault || []).find((k) => k.name === keyName);
    if (stored) {
      const decrypted = decryptSecretValue(stored);
      if (decrypted && decrypted.trim()) return decrypted.trim();
    }
    return process.env[keyName]?.trim() || '';
  }

  registerTelegramTokenResolver(() => {
    const stored = (db.apiKeyVault || []).find((k) => k.name === 'TELEGRAM_BOT_TOKEN');
    if (stored) {
      const decrypted = decryptSecretValue(stored);
      if (decrypted && decrypted.trim()) {
        const clean = decrypted.trim();
        return {
          token: clean,
          source: 'vault',
          last4: clean.length >= 4 ? clean.slice(-4) : '',
        };
      }
    }
    const envTok = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';
    return {
      token: envTok,
      source: envTok ? 'env' : 'none',
      last4: envTok.length >= 4 ? envTok.slice(-4) : '',
    };
  });

  app.get('/api/admin/telegram-settings', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengakses pengaturan Telegram.' });
      return;
    }
    const cfg = getEffectiveTelegramConfig();
    res.json({
      settings: {
        enabled: cfg.enabled,
        chatId: cfg.chatId,
        notifyAllReports: cfg.notifyAllReports,
        notifyDisposisi: cfg.notifyDisposisi,
        notifySlaEscalation: cfg.notifySlaEscalation,
        notifyAttendance: cfg.notifyAttendance,
        notifyReviews: cfg.notifyReviews,
        notifyDailyRecap: cfg.notifyDailyRecap,
        webhookEnabled: cfg.webhookEnabled,
        hasBotToken: Boolean(cfg.token),
        tokenLast4: cfg.tokenLast4,
        source: cfg.tokenSource,
        updatedAt: cfg.updatedAt,
        updatedBy: cfg.updatedBy,
      },
    });
  });

  app.put('/api/admin/telegram-settings', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengubah pengaturan Telegram.' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const nextEnabled = Boolean(body.enabled);
    const nextChatId = String(body.chatId ?? '').trim().slice(0, 64);
    const nextNotifyAll = Boolean(body.notifyAllReports);
    const nextNotifyDisposisi = body.notifyDisposisi !== false;
    const nextNotifySla = body.notifySlaEscalation !== false;
    const nextNotifyAttendance = Boolean(body.notifyAttendance);
    const nextNotifyReviews = body.notifyReviews !== false;
    const nextNotifyDailyRecap = body.notifyDailyRecap !== false;
    const rawToken = typeof body.botToken === 'string' ? body.botToken.trim() : '';

    if (rawToken) {
      if (rawToken.length < 15 || !rawToken.includes(':')) {
        res.status(400).json({ error: 'Format Bot Token Telegram tidak valid.' });
        return;
      }
      const enc = encryptSecretValue(rawToken);
      if (!Array.isArray(db.apiKeyVault)) db.apiKeyVault = [];
      const existingIdx = db.apiKeyVault.findIndex((k) => k.name === 'TELEGRAM_BOT_TOKEN');
      const vaultEntry: EncryptedApiKeyRecord = {
        name: 'TELEGRAM_BOT_TOKEN',
        label: 'Telegram Bot Token',
        description: 'Token Bot Telegram untuk notifikasi laporan, disposisi, dan eskalasi SLA.',
        ciphertext: enc.ciphertext,
        iv: enc.iv,
        authTag: enc.authTag,
        last4: enc.last4,
        updatedAt: new Date().toISOString(),
        updatedBy: actor.namaLengkap,
      };
      if (existingIdx >= 0) {
        db.apiKeyVault[existingIdx] = vaultEntry;
      } else {
        db.apiKeyVault.push(vaultEntry);
      }
    }

    if (body.clearBotToken === true && Array.isArray(db.apiKeyVault)) {
      db.apiKeyVault = db.apiKeyVault.filter((k) => k.name !== 'TELEGRAM_BOT_TOKEN');
    }

    const prevTg = db.telegramSettings;
    db.telegramSettings = {
      enabled: nextEnabled,
      chatId: nextChatId,
      notifyAllReports: nextNotifyAll,
      notifyDisposisi: nextNotifyDisposisi,
      notifySlaEscalation: nextNotifySla,
      notifyAttendance: nextNotifyAttendance,
      notifyReviews: nextNotifyReviews,
      notifyDailyRecap: nextNotifyDailyRecap,
      webhookSecret: prevTg?.webhookSecret,
      webhookEnabled: prevTg?.webhookEnabled,
      updatedAt: new Date().toISOString(),
      updatedBy: actor.namaLengkap,
    };

    recordAuditLog(actor, {
      action: 'Ubah Pengaturan Telegram Bot',
      category: 'sistem',
      targetLabel: 'Telegram Bot Notifikasi',
      details: `Notifikasi Telegram ${nextEnabled ? 'diaktifkan' : 'dinonaktifkan'} (Chat ID: ${nextChatId || '-'}).`,
    });
    saveDatabase();

    const cfg = getEffectiveTelegramConfig();
    if (cfg.enabled && cfg.token) {
      void registerTelegramBotCommands(cfg.token, true);
    }
    res.json({
      settings: {
        enabled: cfg.enabled,
        chatId: cfg.chatId,
        notifyAllReports: cfg.notifyAllReports,
        notifyDisposisi: cfg.notifyDisposisi,
        notifySlaEscalation: cfg.notifySlaEscalation,
        notifyAttendance: cfg.notifyAttendance,
        notifyReviews: cfg.notifyReviews,
        notifyDailyRecap: cfg.notifyDailyRecap,
        webhookEnabled: cfg.webhookEnabled,
        hasBotToken: Boolean(cfg.token),
        tokenLast4: cfg.tokenLast4,
        source: cfg.tokenSource,
        updatedAt: cfg.updatedAt,
        updatedBy: cfg.updatedBy,
      },
    });
  });

  app.post('/api/admin/telegram-test', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menguji notifikasi Telegram.' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const overrideToken = typeof body.botToken === 'string' && body.botToken.trim()
      ? body.botToken.trim()
      : undefined;
    const overrideChatId = typeof body.chatId === 'string' && body.chatId.trim()
      ? body.chatId.trim()
      : undefined;
    const baseUrl = getTelegramAppBaseUrl();
    const buttons = baseUrl ? [[{ text: '🛠️ Buka Dashboard Admin', url: `${baseUrl}/admin` }]] : undefined;
    const result = await sendTelegramAlert(
      [
        `✅ TES NOTIFIKASI — LAPOR SiMandja`,
        `Koneksi Bot Telegram berhasil!`,
        `Diuji oleh: ${actor.namaLengkap}`,
        `Waktu: ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB`,
      ].join('\n'),
      { token: overrideToken, chatId: overrideChatId, force: true, buttons }
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error || 'Gagal mengirim pesan tes Telegram.' });
      return;
    }
    res.json({ ok: true, message: 'Pesan tes berhasil dikirim ke grup Telegram!' });
  });

  app.post('/api/admin/telegram-recap-now', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengirim rekap manual.' });
      return;
    }
    const baseUrl = getTelegramAppBaseUrl();
    const buttons = baseUrl ? [[{ text: '🛠️ Buka Dashboard Admin', url: `${baseUrl}/admin` }]] : undefined;
    const result = await sendTelegramAlert(buildTelegramDailyRecapText('REKAP MANUAL POSKO'), {
      force: true,
      buttons,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error || 'Gagal mengirim rekap ke Telegram.' });
      return;
    }
    res.json({ ok: true, message: 'Rekap posko berhasil dikirim ke grup Telegram!' });
  });

  app.post('/api/admin/telegram-webhook/setup', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengaktifkan webhook bot.' });
      return;
    }
    const cfg = getEffectiveTelegramConfig();
    if (!cfg.token || !cfg.chatId) {
      res.status(400).json({ error: 'Simpan Bot Token dan Chat ID terlebih dahulu sebelum mengaktifkan perintah bot.' });
      return;
    }
    const baseUrl = getTelegramAppBaseUrl();
    if (!baseUrl || !baseUrl.startsWith('https://')) {
      res.status(400).json({
        error: 'APP_URL di .env hosting harus menggunakan HTTPS publik (contoh: https://simandja.domain.go.id) untuk mengaktifkan perintah bot 2 arah.',
      });
      return;
    }
    const secret = cfg.webhookSecret || crypto.randomBytes(20).toString('hex');
    const webhookUrl = `${baseUrl}/api/telegram/webhook/${secret}`;
    try {
      const resp = await fetch(`https://api.telegram.org/bot${cfg.token}/setWebhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: webhookUrl,
          allowed_updates: ['message'],
        }),
        signal: AbortSignal.timeout(8000),
      });
      const data = await resp.json().catch(() => ({} as { ok?: boolean; description?: string }));
      if (!resp.ok || !data.ok) {
        res.status(400).json({ error: data.description || 'Gagal mendaftarkan webhook di Telegram API.' });
        return;
      }
      db.telegramSettings = {
        enabled: cfg.enabled,
        chatId: cfg.chatId,
        notifyAllReports: cfg.notifyAllReports,
        notifyDisposisi: cfg.notifyDisposisi,
        notifySlaEscalation: cfg.notifySlaEscalation,
        notifyAttendance: cfg.notifyAttendance,
        notifyReviews: cfg.notifyReviews,
        notifyDailyRecap: cfg.notifyDailyRecap,
        webhookSecret: secret,
        webhookEnabled: true,
        updatedAt: new Date().toISOString(),
        updatedBy: actor.namaLengkap,
      };
      saveDatabase();
      res.json({ ok: true, message: 'Perintah bot 2 arah (/rekap, /darurat, /status, /piket, /absen) berhasil diaktifkan!' });
    } catch {
      res.status(502).json({ error: 'Gagal menghubungi Telegram API untuk memasang webhook.' });
    }
  });

  // Public Telegram Webhook Receiver — protected by timing-safe secret path + exact chatId whitelist
  app.post('/api/telegram/webhook/:secret', async (req, res) => {
    const cfg = getEffectiveTelegramConfig();
    const expected = cfg.webhookSecret || '';
    const provided = String(req.params.secret || '');
    if (!expected || !provided) {
      res.status(403).json({ ok: false });
      return;
    }
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(provided, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(403).json({ ok: false });
      return;
    }

    const upd = req.body && typeof req.body === 'object' ? (req.body as {
      message?: { chat?: { id?: string | number }; text?: string };
      callback_query?: {
        id?: string;
        data?: string;
        message?: { chat?: { id?: string | number }; message_id?: number };
      };
    }) : undefined;

    if (upd?.callback_query?.id && upd?.callback_query?.data) {
      const cbChatId =
        upd.callback_query.message?.chat?.id !== undefined
          ? String(upd.callback_query.message.chat.id).trim()
          : '';
      const cbMsgId = upd.callback_query.message?.message_id;
      const allowed = isTelegramChatAllowed(cfg.chatId, cbChatId);
      void answerTelegramCallbackQuery(
        cfg.token,
        upd.callback_query.id,
        allowed ? 'Memuat...' : 'Chat ini belum diizinkan.'
      );
      if (allowed) {
        const reply = buildTelegramResponse(upd.callback_query.data);
        if (reply) {
          const edited =
            typeof cbMsgId === 'number'
              ? await editTelegramMessage(cfg.token, cbChatId, cbMsgId, reply.text, reply.buttons)
              : false;
          if (!edited) {
            void sendTelegramAlert(reply.text, {
              chatId: cbChatId,
              force: true,
              buttons: reply.buttons,
            });
          }
        }
      }
      res.json({ ok: true });
      return;
    }

    const msg = upd?.message;
    const incomingChatId = msg?.chat?.id !== undefined ? String(msg.chat.id).trim() : '';
    const text = typeof msg?.text === 'string' ? msg.text : '';
    if (!incomingChatId || !text || !isTelegramChatAllowed(cfg.chatId, incomingChatId)) {
      res.json({ ok: true });
      return;
    }

    const reply = buildTelegramResponse(text);
    if (reply) {
      void sendTelegramAlert(reply.text, {
        chatId: incomingChatId,
        force: true,
        buttons: reply.buttons,
      });
    }
    res.json({ ok: true });
  });

  const sanitizeSafeHref = (raw: unknown): string => {
    const val = String(raw ?? '').trim().slice(0, 500);
    if (!val) return '';
    if (val.startsWith('/') && !val.startsWith('//')) return val;
    if (/^(https?:|mailto:|tel:)/i.test(val)) return val;
    return '';
  };

  const normalizeWaDigitsServer = (raw: unknown): string => {
    const digits = String(raw ?? '').replace(/\D+/g, '').slice(0, 20);
    if (!digits) return '';
    if (digits.startsWith('0')) return `62${digits.slice(1)}`;
    return digits;
  };

  const getCurrentSiteConfig = (): SiteConfig => ({
    ...DEFAULT_SITE_CONFIG_SERVER,
    ...(db.siteConfig || {}),
    officialChannels: Array.isArray(db.siteConfig?.officialChannels)
      ? db.siteConfig!.officialChannels
      : DEFAULT_SITE_CONFIG_SERVER.officialChannels,
    socialLinks: Array.isArray(db.siteConfig?.socialLinks)
      ? db.siteConfig!.socialLinks
      : DEFAULT_SITE_CONFIG_SERVER.socialLinks,
    emergencyPhones: Array.isArray(db.siteConfig?.emergencyPhones)
      ? db.siteConfig!.emergencyPhones
      : DEFAULT_SITE_CONFIG_SERVER.emergencyPhones,
    operationalHours: Array.isArray(db.siteConfig?.operationalHours)
      ? db.siteConfig!.operationalHours
      : DEFAULT_SITE_CONFIG_SERVER.operationalHours,
    shiftHours: {
      ...DEFAULT_SHIFT_HOURS,
      ...(db.siteConfig?.shiftHours || {}),
    },
    showHeroLiveBadge: db.siteConfig?.showHeroLiveBadge !== false,
    pageTexts:
      db.siteConfig?.pageTexts && typeof db.siteConfig.pageTexts === 'object'
        ? db.siteConfig.pageTexts
        : {},
    hiddenSections:
      db.siteConfig?.hiddenSections && typeof db.siteConfig.hiddenSections === 'object'
        ? db.siteConfig.hiddenSections
        : {},
    jenisKegiatanList: getEffectiveJenisKegiatanList(),
    jenisLaporanList: getEffectiveJenisLaporanList(),
  });

  const slugifyPageSlug = (raw: unknown): string =>
    String(raw ?? '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80);

  const RESERVED_PAGE_SLUGS = new Set([
    'admin',
    'api',
    'masuk',
    'daftar',
    'dashboard',
    'anggota',
    'absensi',
    'statistik',
    'buat-laporan',
    'cek-status',
    'peta-rawan-bencana',
    'informasi-publik',
    'tentang',
    'pusat-bantuan',
    'hubungi-kami',
    'layanan-pengaduan-langsung',
    'live-agent',
    'pengaturan',
    'maintenance',
  ]);

  // Public site configuration (never contains any secret/API key!)
  app.get('/api/site-config', (req, res) => {
    sendCachedPublicJson(req, res, 'site-config', 30, 120, () => ({
      siteConfig: getCurrentSiteConfig(),
    }));
  });

  app.put('/api/admin/site-config', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan yang berwenang mengubah pengaturan situs.',
      });
      return;
    }

    const cfgIpKey = `SC:${getClientIp(req)}`;
    const cfgNow = Date.now();
    const cfgRate = apiRateStore.get(cfgIpKey);
    if (!cfgRate || cfgRate.resetAt <= cfgNow) {
      pruneStore(apiRateStore);
      apiRateStore.set(cfgIpKey, { count: 1, resetAt: cfgNow + 5 * 60 * 1000 });
    } else {
      cfgRate.count += 1;
      if (cfgRate.count > 30) {
        res.status(429).json({
          error: 'Terlalu banyak perubahan pengaturan dalam waktu singkat. Coba lagi sebentar.',
        });
        return;
      }
    }

    const body = req.body ?? {};
    const current = getCurrentSiteConfig();
    const waDigits = normalizeWaDigitsServer(body.whatsappNumber ?? current.whatsappNumber);
    const waDisplay = String(body.whatsappDisplay ?? current.whatsappDisplay).trim().slice(0, 40);
    const waLabel = String(body.whatsappLabel ?? current.whatsappLabel).trim().slice(0, 60) || 'WhatsApp Piket';
    const rawEmailInput = String(body.officialEmail ?? current.officialEmail)
      .replace(/^mailto:/i, '')
      .trim()
      .slice(0, 120);
    if (rawEmailInput && !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(rawEmailInput)) {
      res.status(400).json({ error: 'Format email resmi tidak valid.' });
      return;
    }
    const officialEmail = rawEmailInput;
    const officialAddress = String(body.officialAddress ?? current.officialAddress).trim().slice(0, 300);

    const officialChannels: OfficialChannelItem[] = Array.isArray(body.officialChannels)
      ? body.officialChannels
          .slice(0, 20)
          .filter((item: unknown): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item: Record<string, unknown>, idx: number) => ({
            id: String(item.id || `ch-${Date.now()}-${idx}`).slice(0, 60),
            label: String(item.label ?? '').trim().slice(0, 60),
            value: String(item.value ?? '').trim().slice(0, 120),
            url: sanitizeSafeHref(item.url),
            active: item.active !== false,
          }))
          .filter((item: OfficialChannelItem) => Boolean(item.label && item.value))
      : current.officialChannels;

    const socialLinks: SocialLinkItem[] = Array.isArray(body.socialLinks)
      ? body.socialLinks
          .slice(0, 20)
          .filter((item: unknown): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item: Record<string, unknown>, idx: number) => ({
            id: String(item.id || `soc-${Date.now()}-${idx}`).slice(0, 60),
            platform: String(item.platform ?? 'website').trim().toLowerCase().slice(0, 40),
            label: String(item.label ?? '').trim().slice(0, 60),
            url: sanitizeSafeHref(item.url),
            active: item.active !== false,
          }))
          .filter((item: SocialLinkItem) => Boolean(item.label && item.url))
      : current.socialLinks;

    const allowedCats = new Set<EmergencyPhoneCategory>([
      'pemkot',
      'polisi',
      'damkar',
      'medis',
      'sar',
      'listrik',
      'sosial',
      'lainnya',
    ]);

    const emergencyPhones: EmergencyPhoneItem[] = Array.isArray(body.emergencyPhones)
      ? body.emergencyPhones
          .slice(0, 30)
          .filter((item: unknown): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item: Record<string, unknown>, idx: number) => {
            const rawCat = String(item.category ?? 'lainnya') as EmergencyPhoneCategory;
            const logoRaw = String(item.logoUrl ?? '').trim();
            const safeLogo = logoRaw ? sanitizeSafeHref(logoRaw) : undefined;
            return {
              id: String(item.id || `em-${Date.now()}-${idx}`).slice(0, 60),
              name: String(item.name ?? '').trim().slice(0, 100),
              subtitle: String(item.subtitle ?? '').trim().slice(0, 220),
              primaryNumber: String(item.primaryNumber ?? '').trim().slice(0, 40),
              secondaryNumber: item.secondaryNumber
                ? String(item.secondaryNumber).trim().slice(0, 40)
                : undefined,
              whatsappNumber: item.whatsappNumber
                ? String(item.whatsappNumber).trim().slice(0, 40)
                : undefined,
              logoUrl: safeLogo || undefined,
              category: allowedCats.has(rawCat) ? rawCat : 'lainnya',
              active: item.active !== false,
            };
          })
          .filter((item: EmergencyPhoneItem) => Boolean(item.name && item.primaryNumber))
      : current.emergencyPhones;

    const operationalHours: OperationalHourItem[] = Array.isArray(body.operationalHours)
      ? body.operationalHours
          .slice(0, 15)
          .filter((item: unknown): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item: Record<string, unknown>, idx: number) => ({
            id: String(item.id || `op-${Date.now()}-${idx}`).slice(0, 60),
            label: String(item.label ?? '').trim().slice(0, 80),
            hours: String(item.hours ?? '').trim().slice(0, 160),
            note: item.note ? String(item.note).trim().slice(0, 220) : undefined,
          }))
          .filter((item: OperationalHourItem) => Boolean(item.label && item.hours))
      : current.operationalHours;

    const currentShift = {
      ...DEFAULT_SHIFT_HOURS,
      ...(current.shiftHours || {}),
    };
    const hmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
    const sanitizeHm = (raw: unknown, fallback: string): string => {
      const val = String(raw ?? '').trim();
      return hmRegex.test(val) ? val : fallback;
    };
    const rawShift =
      body.shiftHours && typeof body.shiftHours === 'object'
        ? (body.shiftHours as Record<string, unknown>)
        : {};
    const shiftHours: ShiftHoursConfig = {
      pagiStart: sanitizeHm(rawShift.pagiStart, currentShift.pagiStart),
      pagiEnd: sanitizeHm(rawShift.pagiEnd, currentShift.pagiEnd),
      malamStart: sanitizeHm(rawShift.malamStart, currentShift.malamStart),
      malamEnd: sanitizeHm(rawShift.malamEnd, currentShift.malamEnd),
      nonShiftStart: sanitizeHm(rawShift.nonShiftStart, currentShift.nonShiftStart),
      nonShiftEnd: sanitizeHm(rawShift.nonShiftEnd, currentShift.nonShiftEnd),
      earlyClockInMinutes: Math.min(
        180,
        Math.max(
          0,
          Number.isFinite(Number(rawShift.earlyClockInMinutes))
            ? Math.round(Number(rawShift.earlyClockInMinutes))
            : currentShift.earlyClockInMinutes
        )
      ),
      reminderBeforeMinutes: Math.min(
        180,
        Math.max(
          15,
          Number.isFinite(Number(rawShift.reminderBeforeMinutes))
            ? Math.round(Number(rawShift.reminderBeforeMinutes))
            : currentShift.reminderBeforeMinutes
        )
      ),
    };

    const jenisKegiatanList = Array.isArray(body.jenisKegiatanList)
      ? normalizeDynamicCategoryList(body.jenisKegiatanList, JENIS_KEGIATAN_LIST, 'Lainnya')
      : getEffectiveJenisKegiatanList();
    const jenisLaporanList = Array.isArray(body.jenisLaporanList)
      ? normalizeDynamicCategoryList(
          body.jenisLaporanList,
          JENIS_LAPORAN_LIST,
          'Lainnya (Sebutkan)'
        )
      : getEffectiveJenisLaporanList();

    const showHeroLiveBadge =
      typeof body.showHeroLiveBadge === 'boolean'
        ? body.showHeroLiveBadge
        : current.showHeroLiveBadge !== false;

    const sanitizePageTexts = (raw: unknown): Record<string, string> => {
      const out: Record<string, string> = {};
      if (!raw || typeof raw !== 'object') return out;
      for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
        if (!/^[a-z0-9._-]{1,64}$/i.test(k)) continue;
        if (typeof v === 'string') {
          const cleaned = v.trim().slice(0, 1000);
          if (cleaned) out[k] = cleaned;
        }
      }
      return out;
    };

    const sanitizeHiddenSections = (raw: unknown): Record<string, boolean> => {
      const out: Record<string, boolean> = {};
      if (!raw || typeof raw !== 'object') return out;
      for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
        if (!/^[a-z0-9._-]{1,64}$/i.test(k)) continue;
        if (v === true) out[k] = true;
        else if (v === false) out[k] = false;
      }
      return out;
    };

    const pageTexts =
      body.pageTexts !== undefined
        ? sanitizePageTexts(body.pageTexts)
        : sanitizePageTexts(current.pageTexts);
    const hiddenSections =
      body.hiddenSections !== undefined
        ? sanitizeHiddenSections(body.hiddenSections)
        : sanitizeHiddenSections(current.hiddenSections);

    const nextConfig: SiteConfig = {
      whatsappNumber: waDigits || current.whatsappNumber,
      whatsappDisplay: waDisplay || current.whatsappDisplay,
      whatsappLabel: waLabel,
      officialEmail: officialEmail || current.officialEmail,
      officialAddress: officialAddress || current.officialAddress,
      officialChannels,
      socialLinks,
      emergencyPhones,
      operationalHours,
      shiftHours,
      showHeroLiveBadge,
      pageTexts,
      hiddenSections,
      jenisKegiatanList,
      jenisLaporanList,
      updatedAt: new Date().toISOString(),
      updatedBy: req.currentUser!.namaLengkap,
    };

    db.siteConfig = nextConfig;
    recordAuditLog(req.currentUser!, {
      action: 'Perbarui Pengaturan Situs',
      category: 'sistem',
      targetLabel: 'Pengaturan Situs & Kanal Resmi',
      details: `Memperbarui konfigurasi situs (${nextConfig.officialChannels.length} kanal resmi, ${nextConfig.emergencyPhones.length} kontak darurat).`,
    });
    saveDatabase();
    broadcastAll({ type: 'site_config:updated', payload: { updatedAt: nextConfig.updatedAt, siteConfig: nextConfig } });
    res.json({ siteConfig: nextConfig });
  });

  // Global Website Theme Settings
  // Public GET: returns current settings and resolved effective theme in WIB (Asia/Jakarta)
  app.get('/api/settings/theme', (_req, res) => {
    const settings: ThemeSettings = normalizeThemeSettings(
      db.themeSettings ?? DEFAULT_THEME_SETTINGS
    );
    const resolved = resolveEffectiveTheme(settings, new Date(), THEME_SCHEDULE);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      settings,
      resolved,
      schedule: THEME_SCHEDULE,
    });
  });

  // Superadmin-only PUT: strictly rejects unauthenticated (401) and non-super_admin (403)
  app.put('/api/settings/theme', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({
        error: 'Akses ditolak. Hanya Superadmin yang berwenang mengubah tema website.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    if (body.theme_mode !== undefined && !isValidThemeMode(body.theme_mode)) {
      res.status(400).json({ error: 'Mode tema tidak valid. Pilih "auto" atau "manual".' });
      return;
    }
    if (
      body.active_manual_theme !== undefined &&
      !isValidThemeId(body.active_manual_theme)
    ) {
      res.status(400).json({ error: 'Tema manual tidak valid.' });
      return;
    }

    const current = normalizeThemeSettings(db.themeSettings ?? DEFAULT_THEME_SETTINGS);
    const rawLevel = body.theme_decoration_level;
    const validLevel =
      rawLevel === 'full' || rawLevel === 'minimal' || rawLevel === 'colors'
        ? rawLevel
        : undefined;
    if (rawLevel !== undefined && !validLevel) {
      res.status(400).json({
        error: 'Tingkat dekorasi tema tidak valid. Pilih "full", "minimal", atau "colors".',
      });
      return;
    }
    const rawGreetings =
      body.theme_greetings && typeof body.theme_greetings === 'object'
        ? (body.theme_greetings as Record<string, unknown>)
        : undefined;
    const nextGreetings = normalizeThemeSettings({
      theme_greetings: rawGreetings ?? current.theme_greetings,
    }).theme_greetings;

    const nextSettings: ThemeSettings = {
      theme_mode: isValidThemeMode(body.theme_mode) ? body.theme_mode : current.theme_mode,
      active_manual_theme: isValidThemeId(body.active_manual_theme)
        ? body.active_manual_theme
        : current.active_manual_theme,
      show_theme_banner:
        typeof body.show_theme_banner === 'boolean'
          ? body.show_theme_banner
          : current.show_theme_banner,
      theme_decoration_level: validLevel ?? current.theme_decoration_level ?? 'full',
      ...(nextGreetings ? { theme_greetings: nextGreetings } : {}),
      updated_by: req.currentUser!.namaLengkap || req.currentUser!.username,
      updated_at: new Date().toISOString(),
    };

    db.themeSettings = nextSettings;
    const resolved = resolveEffectiveTheme(nextSettings, new Date(), THEME_SCHEDULE);
    recordAuditLog(req.currentUser!, {
      action: 'Perbarui Tema Website',
      category: 'sistem',
      targetLabel: 'Pengaturan Tema Global',
      details: `Mode: ${nextSettings.theme_mode}, Tema Manual: ${nextSettings.active_manual_theme}, Tema Aktif: ${resolved.theme}, Dekorasi: ${nextSettings.theme_decoration_level}, Banner: ${nextSettings.show_theme_banner ? 'Aktif' : 'Nonaktif'}.`,
    });
    saveDatabase();
    broadcastAll({
      type: 'theme_settings:updated',
      payload: {
        settings: nextSettings,
        resolved,
      },
    });
    res.json({
      settings: nextSettings,
      resolved,
      schedule: THEME_SCHEDULE,
    });
  });

  // Public Custom Pages (RAM-cached + pre-compressed + ETag 304)
  app.get('/api/custom-pages/public', (req, res) => {
    sendCachedPublicJson(req, res, 'custom-pages-public', 30, 120, () => {
      const pages = (db.customPages || [])
        .filter((p) => p.isPublished)
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      return { pages };
    });
  });

  app.get('/api/custom-pages/public/:slug', (req, res) => {
    const slug = slugifyPageSlug(req.params.slug);
    const page = (db.customPages || []).find((p) => p.isPublished && p.slug === slug);
    if (!page) {
      res.status(404).json({ error: 'Halaman tidak ditemukan.' });
      return;
    }
    res.json({ page });
  });

  app.get('/api/admin/custom-pages', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengelola halaman.' });
      return;
    }
    const pages = [...(db.customPages || [])].sort((a, b) =>
      (b.updatedAt || '').localeCompare(a.updatedAt || '')
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ pages });
  });

  app.post('/api/admin/custom-pages', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat membuat halaman.' });
      return;
    }
    const body = req.body ?? {};
    const title = String(body.title ?? '').trim().slice(0, 140);
    const content = String(body.content ?? '').trim().slice(0, 30000);
    if (!title || !content) {
      res.status(400).json({ error: 'Judul dan isi halaman wajib diisi.' });
      return;
    }
    const slug = slugifyPageSlug(body.slug || title);
    if (!slug || RESERVED_PAGE_SLUGS.has(slug)) {
      res.status(400).json({
        error: 'Slug URL halaman tidak valid atau sudah dipakai rute utama sistem.',
      });
      return;
    }
    if (!Array.isArray(db.customPages)) db.customPages = [];
    if (db.customPages.some((p) => p.slug === slug)) {
      res.status(409).json({ error: `Slug URL "/halaman/${slug}" sudah digunakan.` });
      return;
    }
    const nowIso = new Date().toISOString();
    const page: CustomPageItem = {
      id: `pg-${crypto.randomUUID().slice(0, 8)}`,
      title,
      slug,
      category: String(body.category ?? 'Informasi').trim().slice(0, 60) || 'Informasi',
      summary: String(body.summary ?? '').trim().slice(0, 300),
      content,
      showInFooter: body.showInFooter !== false,
      showInNav: Boolean(body.showInNav),
      isPublished: body.isPublished !== false,
      createdBy: req.currentUser!.namaLengkap,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.customPages.unshift(page);
    recordAuditLog(req.currentUser!, {
      action: 'Tambah Halaman Kustom',
      category: 'sistem',
      targetId: page.id,
      targetLabel: `/halaman/${page.slug}`,
      details: `Membuat halaman "${page.title}" (publik: ${page.isPublished ? 'Ya' : 'Draft'}).`,
    });
    saveDatabase();
    broadcastAll({ type: 'site_config:updated', payload: { pageId: page.id } });
    res.status(201).json({ page });
  });

  app.put('/api/admin/custom-pages/:id', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengubah halaman.' });
      return;
    }
    if (!Array.isArray(db.customPages)) db.customPages = [];
    const idx = db.customPages.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Halaman tidak ditemukan.' });
      return;
    }
    const existing = db.customPages[idx];
    const body = req.body ?? {};
    const title = body.title !== undefined ? String(body.title).trim().slice(0, 140) : existing.title;
    const content =
      body.content !== undefined ? String(body.content).trim().slice(0, 30000) : existing.content;
    if (!title || !content) {
      res.status(400).json({ error: 'Judul dan isi halaman wajib diisi.' });
      return;
    }
    const slug =
      body.slug !== undefined ? slugifyPageSlug(body.slug || title) : existing.slug;
    if (!slug || RESERVED_PAGE_SLUGS.has(slug)) {
      res.status(400).json({
        error: 'Slug URL halaman tidak valid atau sudah dipakai rute utama sistem.',
      });
      return;
    }
    if (db.customPages.some((p) => p.id !== existing.id && p.slug === slug)) {
      res.status(409).json({ error: `Slug URL "/halaman/${slug}" sudah digunakan.` });
      return;
    }
    const updated: CustomPageItem = {
      ...existing,
      title,
      slug,
      category:
        body.category !== undefined
          ? String(body.category).trim().slice(0, 60) || 'Informasi'
          : existing.category,
      summary:
        body.summary !== undefined ? String(body.summary).trim().slice(0, 300) : existing.summary,
      content,
      showInFooter:
        body.showInFooter !== undefined ? Boolean(body.showInFooter) : existing.showInFooter,
      showInNav: body.showInNav !== undefined ? Boolean(body.showInNav) : existing.showInNav,
      isPublished:
        body.isPublished !== undefined ? Boolean(body.isPublished) : existing.isPublished,
      updatedAt: new Date().toISOString(),
    };
    db.customPages[idx] = updated;
    recordAuditLog(req.currentUser!, {
      action: 'Perbarui Halaman Kustom',
      category: 'sistem',
      targetId: updated.id,
      targetLabel: `/halaman/${updated.slug}`,
      details: `Memperbarui halaman "${updated.title}" (publik: ${updated.isPublished ? 'Ya' : 'Draft'}).`,
    });
    saveDatabase();
    broadcastAll({ type: 'site_config:updated', payload: { pageId: updated.id } });
    res.json({ page: updated });
  });

  app.delete('/api/admin/custom-pages/:id', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menghapus halaman.' });
      return;
    }
    if (!Array.isArray(db.customPages)) db.customPages = [];
    const idx = db.customPages.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Halaman tidak ditemukan.' });
      return;
    }
    const [removed] = db.customPages.splice(idx, 1);
    recordAuditLog(req.currentUser!, {
      action: 'Hapus Halaman Kustom',
      category: 'sistem',
      targetId: removed.id,
      targetLabel: `/halaman/${removed.slug}`,
      details: `Menghapus halaman kustom "${removed.title}".`,
    });
    saveDatabase();
    broadcastAll({ type: 'site_config:updated', payload: { deletedPageId: removed.id } });
    res.json({ deletedId: removed.id });
  });

  // Encrypted Server-Side API Key Vault (Super Admin ONLY — never returns plaintext!)
  app.get('/api/admin/api-keys', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengelola API Key.' });
      return;
    }
    const storedMap = new Map<string, EncryptedApiKeyRecord>();
    for (const item of db.apiKeyVault || []) {
      storedMap.set(item.name, item);
    }
    const presetNames = new Set(API_KEY_PRESETS.map((p) => p.name));
    const maskEnv = (val: string) => {
      const t = val.trim();
      if (!t) return '';
      return `••••${t.length >= 4 ? t.slice(-4) : t.slice(-2)}`;
    };

    const rows = API_KEY_PRESETS.map((preset) => {
      const stored = storedMap.get(preset.name);
      if (stored) {
        return {
          name: preset.name,
          label: preset.label,
          description: preset.description,
          hasValue: true,
          source: 'dashboard' as const,
          maskedPreview: `••••${stored.last4}`,
          isPreset: true,
          updatedAt: stored.updatedAt,
          updatedBy: stored.updatedBy,
        };
      }
      const envVal = process.env[preset.name]?.trim() || '';
      return {
        name: preset.name,
        label: preset.label,
        description: preset.description,
        hasValue: Boolean(envVal),
        source: envVal ? ('env' as const) : ('none' as const),
        maskedPreview: envVal ? maskEnv(envVal) : '',
        isPreset: true,
      };
    });

    for (const stored of db.apiKeyVault || []) {
      if (presetNames.has(stored.name)) continue;
      rows.push({
        name: stored.name,
        label: stored.label || stored.name,
        description: stored.description || 'API Key kustom tersimpan terenkripsi di server.',
        hasValue: true,
        source: 'dashboard' as const,
        maskedPreview: `••••${stored.last4}`,
        isPreset: false,
        updatedAt: stored.updatedAt,
        updatedBy: stored.updatedBy,
      });
    }

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      keys: rows,
      masterKeyConfigured: Boolean(
        process.env.CONFIG_ENCRYPTION_KEY?.trim() || process.env.CHAT_SECRET?.trim()
      ),
    });
  });

  app.put('/api/admin/api-keys/:name', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menyimpan API Key.' });
      return;
    }
    const keyIpKey = `AK:${getClientIp(req)}`;
    const keyNow = Date.now();
    const keyRate = apiRateStore.get(keyIpKey);
    if (!keyRate || keyRate.resetAt <= keyNow) {
      pruneStore(apiRateStore);
      apiRateStore.set(keyIpKey, { count: 1, resetAt: keyNow + 5 * 60 * 1000 });
    } else {
      keyRate.count += 1;
      if (keyRate.count > 20) {
        res.status(429).json({
          error: 'Terlalu banyak percobaan ubah API Key. Silakan tunggu beberapa menit.',
        });
        return;
      }
    }
    const keyName = String(req.params.name ?? '').trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9_]{2,63}$/.test(keyName)) {
      res.status(400).json({
        error: 'Nama API Key harus huruf kapital, angka, atau underscore (contoh: CUSTOM_API_KEY).',
      });
      return;
    }
    if (BLOCKED_API_KEY_NAMES.has(keyName)) {
      res.status(400).json({
        error: `Nama "${keyName}" dilindungi oleh sistem dan tidak dapat diubah dari dashboard.`,
      });
      return;
    }
    const body = req.body ?? {};
    const plainValue = String(body.value ?? '').trim();
    if (plainValue.length < 4 || plainValue.length > 2048) {
      res.status(400).json({ error: 'Nilai API Key harus antara 4 hingga 2048 karakter.' });
      return;
    }
    const enc = encryptSecretValue(plainValue);
    const nowIso = new Date().toISOString();
    const record: EncryptedApiKeyRecord = {
      name: keyName,
      label: body.label ? String(body.label).trim().slice(0, 80) : undefined,
      description: body.description ? String(body.description).trim().slice(0, 220) : undefined,
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      authTag: enc.authTag,
      last4: enc.last4,
      updatedAt: nowIso,
      updatedBy: req.currentUser!.namaLengkap,
    };
    if (!Array.isArray(db.apiKeyVault)) db.apiKeyVault = [];
    const existingIdx = db.apiKeyVault.findIndex((k) => k.name === keyName);
    if (existingIdx >= 0) {
      db.apiKeyVault[existingIdx] = {
        ...db.apiKeyVault[existingIdx],
        ...record,
        label: record.label ?? db.apiKeyVault[existingIdx].label,
        description: record.description ?? db.apiKeyVault[existingIdx].description,
      };
    } else {
      db.apiKeyVault.push(record);
    }
    recordAuditLog(req.currentUser!, {
      action: existingIdx >= 0 ? 'Perbarui API Key Server' : 'Simpan API Key Server',
      category: 'sistem',
      targetLabel: keyName,
      details: `Menyimpan API Key "${keyName}" secara terenkripsi (akhiran ••••${enc.last4}).`,
    });
    saveDatabase();
    res.json({
      saved: {
        name: keyName,
        maskedPreview: `••••${enc.last4}`,
        source: 'dashboard',
        updatedAt: nowIso,
        updatedBy: req.currentUser!.namaLengkap,
      },
    });
  });

  app.delete('/api/admin/api-keys/:name', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menghapus API Key.' });
      return;
    }
    const keyName = String(req.params.name ?? '').trim().toUpperCase();
    if (!Array.isArray(db.apiKeyVault)) db.apiKeyVault = [];
    const idx = db.apiKeyVault.findIndex((k) => k.name === keyName);
    if (idx === -1) {
      res.status(404).json({ error: 'API Key tidak ditemukan di penyimpanan dashboard.' });
      return;
    }
    db.apiKeyVault.splice(idx, 1);
    recordAuditLog(req.currentUser!, {
      action: 'Hapus API Key Server',
      category: 'sistem',
      targetLabel: keyName,
      details: `Menghapus API Key "${keyName}" dari penyimpanan terenkripsi dashboard.`,
    });
    saveDatabase();
    res.json({ deletedName: keyName });
  });

  // =========================================================================
  // INTERNAL COORDINATION CHAT (GROUP: SUPER ADMIN + 4 ADMIN KELURAHAN,
  // DIRECT: SUPER ADMIN <-> ALL ANGGOTA & ADMINS, ADMIN KEL <-> OWN ANGGOTA)
  // =========================================================================
  const INTERNAL_GROUP_KEY = 'group:koordinasi';

  const makeDmChannelKey = (idA: string, idB: string): string => {
    const pair = [idA, idB].sort();
    return `dm:${pair[0]}:${pair[1]}`;
  };

  const getOnlineUserIdSet = (): Set<string> => {
    const set = new Set<string>();
    for (const client of wsClients) {
      if (client.ws.readyState === WebSocket.OPEN && client.userId) {
        set.add(client.userId);
      }
    }
    return set;
  };

  const isMemberInAdminKelurahan = (admin: StoredUser, target: StoredUser): boolean => {
    if (!admin.kelurahan) return false;
    return target.kelurahan === admin.kelurahan || target.unitTugas === admin.kelurahan;
  };

  const canUsersDirectChat = (a: StoredUser, b: StoredUser): boolean => {
    if (!a || !b || a.id === b.id) return false;
    if ((a.status || 'Aktif') !== 'Aktif' || (b.status || 'Aktif') !== 'Aktif') return false;
    if (a.role === 'pelapor' || b.role === 'pelapor') return false;

    if (a.role === 'super_admin') {
      return b.role === 'admin_kelurahan' || b.role === 'anggota';
    }
    if (b.role === 'super_admin') {
      return a.role === 'admin_kelurahan' || a.role === 'anggota';
    }
    if (a.role === 'admin_kelurahan' && b.role === 'anggota') {
      return isMemberInAdminKelurahan(a, b);
    }
    if (b.role === 'admin_kelurahan' && a.role === 'anggota') {
      return isMemberInAdminKelurahan(b, a);
    }
    return false;
  };

  const getOrInitThreadMeta = (channelKey: string): InternalChatThreadMeta => {
    if (!Array.isArray(db.internalChatThreads)) {
      db.internalChatThreads = [];
    }
    const existing = db.internalChatThreads.find((t) => t.channelKey === channelKey);
    if (existing) return existing;
    return {
      channelKey,
      status: 'open',
      updatedAt: new Date().toISOString(),
    };
  };

  const getPeerDisplayRoleWeight = (role: UserRole): number => {
    if (role === 'super_admin') return 0;
    if (role === 'admin_kelurahan') return 1;
    return 2;
  };

  const previewMsgText = (msg?: InternalChatMessage): string | undefined => {
    if (!msg) return undefined;
    if (msg.text && msg.text.trim()) return msg.text.trim().slice(0, 80);
    if (msg.imageUrl) return 'Mengirim foto';
    return undefined;
  };

  const GROUP_KEY_SEMUANYA = 'group:semuanya';
  const GROUP_KEY_KECAMATAN = 'group:kecamatan';
  const makeKelurahanGroupKey = (kel: Kelurahan) => `group:kelurahan:${kel}`;

  interface GroupDef {
    channelKey: string;
    name: string;
    description: string;
    groupScope: 'semuanya' | 'kecamatan' | 'kelurahan';
    kelurahan?: Kelurahan;
  }

  const getAllGroupDefs = (): GroupDef[] => [
    {
      channelKey: GROUP_KEY_SEMUANYA,
      name: 'Grup Koordinasi Gabungan',
      description: 'Admin Kecamatan, Semua Admin Kelurahan, Satgas Kecamatan & Satlinmas Kelurahan',
      groupScope: 'semuanya',
    },
    {
      channelKey: GROUP_KEY_KECAMATAN,
      name: 'Grup Kecamatan',
      description: 'Anggota Satgas Kecamatan & Admin Kecamatan',
      groupScope: 'kecamatan',
    },
    ...KELURAHAN_LIST.map((kel) => ({
      channelKey: makeKelurahanGroupKey(kel),
      name: `Grup Kel. ${kel}`,
      description: `Satlinmas Kelurahan ${kel}, Admin Kelurahan & Admin Kecamatan`,
      groupScope: 'kelurahan' as const,
      kelurahan: kel,
    })),
  ];

  const isSatgasKecamatanUser = (u: StoredUser): boolean => {
    if (u.role !== 'anggota' || isLinmasRwUser(u)) return false;
    const cat = String(u.memberCategory || '').trim().toLowerCase();
    const unit = String(u.unitTugas || '').trim().toLowerCase();
    if (cat === 'satgas' || cat.includes('kecamatan')) return true;
    if (unit === 'satgas linmas kecamatan' || unit.includes('kecamatan') || unit.includes('satgas')) {
      return true;
    }
    const linkedKta = Array.isArray(db.ktaCards)
      ? db.ktaCards.find((k) => k.userId === u.id)
      : undefined;
    if (linkedKta) {
      const ktaCat = String(linkedKta.memberCategory || '').trim().toLowerCase();
      const ktaUnit = String(linkedKta.unitTugas || '').trim().toLowerCase();
      if (
        ktaCat === 'satgas' ||
        ktaUnit === 'satgas linmas kecamatan' ||
        ktaUnit.includes('kecamatan') ||
        ktaUnit.includes('satgas')
      ) {
        return true;
      }
    }
    return !u.kelurahan && cat !== 'satlinmas';
  };

  const isSatlinmasKelurahanUser = (u: StoredUser): boolean => {
    if (u.role !== 'anggota' || isLinmasRwUser(u) || isSatgasKecamatanUser(u)) return false;
    const unit = String(u.unitTugas || '').trim();
    if (unit) return KELURAHAN_LIST.includes(unit as Kelurahan);
    return Boolean(u.kelurahan && KELURAHAN_LIST.includes(u.kelurahan));
  };

  const isUserInInternalGroup = (u: StoredUser, channelKey: string): boolean => {
    if (!u || (u.status || 'Aktif') !== 'Aktif') return false;
    if (u.role === 'pelapor') return false;
    if (channelKey === GROUP_KEY_SEMUANYA || channelKey === INTERNAL_GROUP_KEY) {
      return (
        u.role === 'super_admin' ||
        u.role === 'admin_kelurahan' ||
        isSatgasKecamatanUser(u) ||
        isSatlinmasKelurahanUser(u)
      );
    }
    if (channelKey === GROUP_KEY_KECAMATAN) {
      return u.role === 'super_admin' || isSatgasKecamatanUser(u);
    }
    if (channelKey.startsWith('group:kelurahan:')) {
      const kel = channelKey.slice('group:kelurahan:'.length) as Kelurahan;
      if (!KELURAHAN_LIST.includes(kel)) return false;
      if (u.role === 'super_admin') return true;
      if (u.role === 'admin_kelurahan') return u.kelurahan === kel;
      if (isSatlinmasKelurahanUser(u)) {
        return u.unitTugas === kel || (!u.unitTugas && u.kelurahan === kel);
      }
      return false;
    }
    return false;
  };

  const postReportToKelurahanGroup = (
    report: Report,
    label: string,
    bodyText: string,
    actorName = 'Sistem LAPOR SiMandja',
    actorRole: UserRole = 'super_admin'
  ) => {
    if (!report.kelurahan || !KELURAHAN_LIST.includes(report.kelurahan)) return;
    if (!Array.isArray(db.internalChatMessages)) {
      db.internalChatMessages = [];
    }
    const targetKeys = Array.from(
      new Set([makeKelurahanGroupKey(report.kelurahan), GROUP_KEY_SEMUANYA])
    );
    const createdAt = new Date().toISOString();
    const baseText = `[${label} · #${report.ticketNumber}]\n${bodyText}`;

    for (const channelKey of targetKeys) {
      const msg: InternalChatMessage = {
        id: `icm-rep-${crypto.randomUUID().slice(0, 8)}`,
        channelType: 'group',
        channelKey,
        senderId: 'system',
        senderName: actorName,
        senderRole: actorRole,
        senderKelurahan: report.kelurahan,
        text: baseText,
        isSystem: true,
        reportTicket: report.ticketNumber,
        reportId: report.id,
        readByIds: [],
        createdAt,
      };
      db.internalChatMessages.push(msg);
      const recipients = db.users.filter((u) => isUserInInternalGroup(u, channelKey));
      for (const r of recipients) {
        broadcastToUser(r.id, { type: 'internal_chat:message', payload: { message: msg } });
      }
    }
    if (db.internalChatMessages.length > 5000) {
      db.internalChatMessages = db.internalChatMessages.slice(-5000);
    }
  };

  const resolveMemberAutoBroadcastGroupKeys = (
    user: StoredUser,
    fallbackUnitOrKel?: string
  ): { targetKeys: string[]; kelurahan?: Kelurahan; isKelurahanMember: boolean } => {
    const isKelMember =
      isSatlinmasKelurahanUser(user) ||
      (isLinmasRwUser(user) && Boolean(user.kelurahan && KELURAHAN_LIST.includes(user.kelurahan)));

    if (isKelMember) {
      const candidate = String(fallbackUnitOrKel || '').trim() as Kelurahan;
      const resolvedKel = KELURAHAN_LIST.includes(candidate)
        ? candidate
        : user.kelurahan && KELURAHAN_LIST.includes(user.kelurahan)
          ? user.kelurahan
          : undefined;
      const targetKeys = resolvedKel
        ? Array.from(new Set([makeKelurahanGroupKey(resolvedKel), GROUP_KEY_SEMUANYA]))
        : [GROUP_KEY_SEMUANYA];
      return { targetKeys, kelurahan: resolvedKel, isKelurahanMember: true };
    }

    return {
      targetKeys: Array.from(new Set([GROUP_KEY_SEMUANYA, GROUP_KEY_KECAMATAN])),
      kelurahan: user.kelurahan && KELURAHAN_LIST.includes(user.kelurahan) ? user.kelurahan : undefined,
      isKelurahanMember: false,
    };
  };

  const forwardAutoMessageToWhatsappGroups = async (
    targetKeys: string[],
    text: string,
    imageUrl?: string
  ) => {
    try {
      const cfg = getEffectiveWhatsappConfig();
      if (!cfg.enabled || !cfg.configured || !cfg.groupForwardEnabled) return;
      if (cfg.provider === 'meta') return;

      const waTargets = new Set<string>();
      for (const key of targetKeys) {
        if (key === GROUP_KEY_SEMUANYA && cfg.groupIds.semuanya) {
          waTargets.add(cfg.groupIds.semuanya);
        } else if (key === GROUP_KEY_KECAMATAN && cfg.groupIds.kecamatan) {
          waTargets.add(cfg.groupIds.kecamatan);
        } else if (key.startsWith('group:kelurahan:')) {
          const kel = key.slice('group:kelurahan:'.length) as Kelurahan;
          const kelGid = cfg.groupIds.kelurahan?.[kel];
          if (kelGid) waTargets.add(kelGid);
        }
      }
      if (waTargets.size === 0) return;

      for (const gid of waTargets) {
        const res = await sendWhatsappMessage(gid, text, undefined, {
          isGroup: true,
          imageUrl,
        });
        if (!res.ok) {
          console.warn(`[WA Group Forward] Gagal kirim ke ${gid}: ${res.error || 'unknown error'}`);
        }
      }
    } catch (err) {
      console.warn('[WA Group Forward] Error:', (err as Error)?.message || err);
    }
  };

  const pushSystemAutoMessageToGroups = (
    targetKeys: string[],
    user: StoredUser,
    kelurahan: Kelurahan | undefined,
    text: string,
    imageUrl?: string
  ) => {
    if (!Array.isArray(db.internalChatMessages)) {
      db.internalChatMessages = [];
    }
    const createdAt = new Date().toISOString();
    for (const channelKey of targetKeys) {
      const msg: InternalChatMessage = {
        id: `icm-auto-${crypto.randomUUID().slice(0, 8)}`,
        channelType: 'group',
        channelKey,
        senderId: 'system',
        senderName: user.namaLengkap,
        senderRole: user.role,
        senderKelurahan: kelurahan,
        senderAvatarUrl: user.avatarUrl || undefined,
        text,
        imageUrl: imageUrl || undefined,
        isSystem: true,
        readByIds: [user.id],
        createdAt,
      };
      db.internalChatMessages.push(msg);
      const recipients = db.users.filter((u) => isUserInInternalGroup(u, channelKey));
      for (const r of recipients) {
        broadcastToUser(r.id, { type: 'internal_chat:message', payload: { message: msg } });
      }
    }
    if (db.internalChatMessages.length > 5000) {
      db.internalChatMessages = db.internalChatMessages.slice(-5000);
    }
    void forwardAutoMessageToWhatsappGroups(targetKeys, text, imageUrl);
  };

  const postActivityToInternalGroups = (
    user: StoredUser,
    activity: ActivityReport
  ): string[] => {
    const { targetKeys, kelurahan, isKelurahanMember } = resolveMemberAutoBroadcastGroupKeys(
      user,
      activity.unitTugas
    );
    const jenisLabel =
      activity.jenisKegiatan === 'Lainnya' && activity.jenisLainnya
        ? activity.jenisLainnya
        : activity.jenisKegiatan;
    const scopeLabel = isKelurahanMember && kelurahan ? `Kel. ${kelurahan}` : activity.unitTugas;
    const lines = [
      `[Laporan Kegiatan · ${scopeLabel}]`,
      `Judul: ${activity.judul}`,
      `Jenis: ${jenisLabel}`,
      `Lokasi: ${activity.lokasi}`,
    ];
    if (activity.deskripsi) {
      lines.push(`Catatan: ${activity.deskripsi}`);
    }
    lines.push(`Pelapor: ${activity.namaAnggota} (${activity.unitTugas})`);
    if (Array.isArray(activity.fotoUrls) && activity.fotoUrls.length > 1) {
      lines.push(`Lampiran: ${activity.fotoUrls.length} foto dokumentasi`);
    }
    pushSystemAutoMessageToGroups(
      targetKeys,
      user,
      kelurahan,
      lines.join('\n'),
      activity.fotoUrl
    );
    return targetKeys;
  };

  const postPatrolFindingToInternalGroups = (
    user: StoredUser,
    finding: PatrolReport
  ): string[] => {
    const { targetKeys, kelurahan } = resolveMemberAutoBroadcastGroupKeys(
      user,
      finding.kelurahan
    );
    const lines = [
      `[Temuan Kejadian · ${finding.urgensi}]`,
      `Judul: ${finding.judul}`,
      `Kategori: ${finding.kategori}`,
      `Lokasi: ${finding.lokasi} (Kel. ${finding.kelurahan})`,
      `Uraian: ${finding.deskripsi}`,
      `Pelapor: ${finding.namaAnggota} (${finding.unitTugas})`,
    ];
    pushSystemAutoMessageToGroups(
      targetKeys,
      user,
      kelurahan ?? finding.kelurahan,
      lines.join('\n'),
      finding.fotoUrl
    );
    return targetKeys;
  };

  app.get('/api/internal-chat/bootstrap', requireAuth, (req: AuthedRequest, res) => {
    const me = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan', 'anggota'].includes(me.role)) {
      res.status(403).json({ error: 'Akses chat koordinasi hanya untuk petugas dan pimpinan.' });
      return;
    }

    const onlineSet = getOnlineUserIdSet();
    const allMsgs = Array.isArray(db.internalChatMessages) ? db.internalChatMessages : [];

    let totalUnread = 0;
    const accessibleDefs = getAllGroupDefs().filter((g) =>
      isUserInInternalGroup(me, g.channelKey)
    );

    const groups = accessibleDefs.map((def) => {
      const groupMembers = db.users
        .filter((u) => isUserInInternalGroup(u, def.channelKey))
        .sort((a, b) => {
          const w = getPeerDisplayRoleWeight(a.role) - getPeerDisplayRoleWeight(b.role);
          if (w !== 0) return w;
          return (
            (a.kelurahan || '').localeCompare(b.kelurahan || '') ||
            a.namaLengkap.localeCompare(b.namaLengkap)
          );
        })
        .map((u) => ({
          id: u.id,
          namaLengkap: u.namaLengkap,
          role: u.role,
          kelurahan: u.kelurahan,
          avatarUrl: u.avatarUrl,
          online: onlineSet.has(u.id),
        }));

      const groupMsgs = allMsgs
        .filter(
          (m) =>
            m.channelType === 'group' &&
            (m.channelKey === def.channelKey ||
              (def.channelKey === GROUP_KEY_SEMUANYA && m.channelKey === INTERNAL_GROUP_KEY))
        )
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      const lastGroupMsg = groupMsgs[groupMsgs.length - 1];
      const groupUnread = groupMsgs.filter(
        (m) => m.senderId !== me.id && !m.readByIds.includes(me.id)
      ).length;
      totalUnread += groupUnread;

      return {
        channelKey: def.channelKey,
        name: def.name,
        description: def.description,
        groupScope: def.groupScope,
        kelurahan: def.kelurahan,
        memberCount: groupMembers.length,
        onlineCount: groupMembers.filter((m) => m.online).length,
        unreadCount: groupUnread,
        lastMessageAt: lastGroupMsg?.createdAt,
        lastMessagePreview: previewMsgText(lastGroupMsg),
        lastSenderName: lastGroupMsg?.senderName,
        members: groupMembers,
      };
    });

    const canUseGroup = groups.length > 0;
    const groupInfo = groups[0] || null;

    const contacts = db.users
      .filter((u) => canUsersDirectChat(me, u))
      .map((u) => {
        const key = makeDmChannelKey(me.id, u.id);
        const dmMsgs = allMsgs
          .filter((m) => m.channelType === 'direct' && m.channelKey === key)
          .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        const lastMsg = dmMsgs[dmMsgs.length - 1];
        const unreadCount = dmMsgs.filter(
          (m) => m.senderId !== me.id && !m.readByIds.includes(me.id)
        ).length;
        totalUnread += unreadCount;
        const threadMeta = getOrInitThreadMeta(key);

        return {
          id: u.id,
          namaLengkap: u.namaLengkap,
          username: u.username,
          role: u.role,
          kelurahan: u.kelurahan,
          unitTugas: u.unitTugas,
          avatarUrl: u.avatarUrl,
          online: onlineSet.has(u.id),
          unreadCount,
          lastMessageAt: lastMsg?.createdAt,
          lastMessagePreview: previewMsgText(lastMsg),
          threadStatus: threadMeta.status,
          endedAt: threadMeta.endedAt,
          endedByName: threadMeta.endedByName,
        };
      })
      .sort((a, b) => {
        if (b.unreadCount !== a.unreadCount) return b.unreadCount - a.unreadCount;
        const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
        const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
        if (aTime !== bTime) return bTime - aTime;
        const w = getPeerDisplayRoleWeight(a.role) - getPeerDisplayRoleWeight(b.role);
        if (w !== 0) return w;
        if (a.online !== b.online) return a.online ? -1 : 1;
        return a.namaLengkap.localeCompare(b.namaLengkap);
      });

    res.setHeader('Cache-Control', 'no-store');
    res.json({ canUseGroup, group: groupInfo, groups, contacts, totalUnread });
  });

  app.get('/api/internal-chat/messages', requireAuth, (req: AuthedRequest, res) => {
    const me = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan', 'anggota'].includes(me.role)) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }

    const type = String(req.query.type || '').trim();
    const peerId = String(req.query.peerId || '').trim();
    const reqChannelKey = String(req.query.channelKey || '').trim();
    if (!Array.isArray(db.internalChatMessages)) {
      db.internalChatMessages = [];
    }

    let channelKey = '';
    let channelType: InternalChatChannelType = 'direct';
    let peer: StoredUser | undefined;

    if (type === 'group') {
      const targetKey = reqChannelKey || GROUP_KEY_SEMUANYA;
      if (!isUserInInternalGroup(me, targetKey)) {
        res.status(403).json({
          error: 'Anda tidak termasuk dalam anggota grup koordinasi ini.',
        });
        return;
      }
      channelType = 'group';
      channelKey = targetKey;
    } else if (type === 'direct') {
      peer = db.users.find((u) => u.id === peerId);
      if (!peer || !canUsersDirectChat(me, peer)) {
        res.status(403).json({
          error: 'Anda tidak memiliki izin untuk membuka chat pribadi dengan pengguna ini.',
        });
        return;
      }
      channelType = 'direct';
      channelKey = makeDmChannelKey(me.id, peer.id);
    } else {
      res.status(400).json({ error: 'Parameter percakapan tidak valid.' });
      return;
    }

    const messages = db.internalChatMessages
      .filter(
        (m) =>
          m.channelType === channelType &&
          (m.channelKey === channelKey ||
            (channelKey === GROUP_KEY_SEMUANYA && m.channelKey === INTERNAL_GROUP_KEY))
      )
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    let markedAny = false;
    for (const msg of messages) {
      if (msg.senderId !== me.id && !msg.readByIds.includes(me.id)) {
        msg.readByIds.push(me.id);
        markedAny = true;
      }
    }
    if (markedAny) {
      saveDatabase();
      const readEvt = {
        type: 'internal_chat:read',
        payload: { channelType, channelKey, readerId: me.id, peerId: peer?.id },
      };
      if (channelType === 'group') {
        for (const u of db.users.filter((usr) => isUserInInternalGroup(usr, channelKey))) {
          broadcastToUser(u.id, readEvt);
        }
      } else if (peer) {
        broadcastToUser(me.id, readEvt);
        broadcastToUser(peer.id, readEvt);
      }
    }

    const threadMeta = channelType === 'direct' ? getOrInitThreadMeta(channelKey) : null;
    res.setHeader('Cache-Control', 'no-store');
    res.json({ channelType, channelKey, messages, threadMeta });
  });

  app.post('/api/internal-chat/messages', requireAuth, (req: AuthedRequest, res) => {
    const me = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan', 'anggota'].includes(me.role)) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }

    const type = String(req.body?.type || '').trim();
    const peerId = String(req.body?.peerId || '').trim();
    const reqChannelKey = String(req.body?.channelKey || '').trim();
    const cleanText = String(req.body?.text ?? '').trim().slice(0, 3000);
    const imgCheck = sanitizeChatImageUrl(req.body?.imageUrl);
    if (imgCheck.error) {
      res.status(400).json({ error: imgCheck.error });
      return;
    }
    const cleanImageUrl = imgCheck.value || '';

    if (!cleanText && !cleanImageUrl) {
      res.status(400).json({ error: 'Tulis pesan atau lampirkan foto sebelum mengirim.' });
      return;
    }

    let channelType: InternalChatChannelType = 'direct';
    let channelKey = '';
    let peer: StoredUser | undefined;
    let threadMeta: InternalChatThreadMeta | null = null;

    if (type === 'group') {
      const targetKey = reqChannelKey || GROUP_KEY_SEMUANYA;
      if (!isUserInInternalGroup(me, targetKey)) {
        res.status(403).json({
          error: 'Anda tidak memiliki izin mengirim pesan di grup koordinasi ini.',
        });
        return;
      }
      channelType = 'group';
      channelKey = targetKey;
    } else if (type === 'direct') {
      peer = db.users.find((u) => u.id === peerId);
      if (!peer || !canUsersDirectChat(me, peer)) {
        res.status(403).json({
          error: 'Anda tidak berwenang mengirim chat pribadi ke pengguna ini.',
        });
        return;
      }
      channelType = 'direct';
      channelKey = makeDmChannelKey(me.id, peer.id);

      if (!Array.isArray(db.internalChatThreads)) {
        db.internalChatThreads = [];
      }
      let existingThread = db.internalChatThreads.find((t) => t.channelKey === channelKey);
      if (existingThread && existingThread.status === 'ended') {
        if (me.role === 'super_admin') {
          existingThread.status = 'open';
          existingThread.startedById = me.id;
          existingThread.startedByName = me.namaLengkap;
          existingThread.startedAt = new Date().toISOString();
          existingThread.updatedAt = existingThread.startedAt;
          broadcastToUser(me.id, {
            type: 'internal_chat:thread_updated',
            payload: existingThread,
          });
          broadcastToUser(peer.id, {
            type: 'internal_chat:thread_updated',
            payload: existingThread,
          });
        } else {
          res.status(403).json({
            error:
              'Percakapan ini telah diakhiri oleh Super Admin. Tunggu Super Admin membuka kembali chat.',
          });
          return;
        }
      }
      threadMeta = existingThread || getOrInitThreadMeta(channelKey);
    } else {
      res.status(400).json({ error: 'Jenis percakapan tidak valid.' });
      return;
    }

    const msg: InternalChatMessage = {
      id: `icm-${crypto.randomUUID().slice(0, 10)}`,
      channelType,
      channelKey,
      senderId: me.id,
      senderName: me.namaLengkap,
      senderRole: me.role,
      senderKelurahan: me.kelurahan,
      senderAvatarUrl: me.avatarUrl,
      text: cleanText,
      imageUrl: cleanImageUrl || undefined,
      readByIds: [me.id],
      createdAt: new Date().toISOString(),
    };

    if (!Array.isArray(db.internalChatMessages)) {
      db.internalChatMessages = [];
    }
    db.internalChatMessages.push(msg);
    if (db.internalChatMessages.length > 5000) {
      db.internalChatMessages = db.internalChatMessages.slice(-5000);
    }

    const chatNotifs: ReportNotification[] = [];
    const previewText = cleanText
      ? cleanText.length > 140
        ? `${cleanText.slice(0, 140)}…`
        : cleanText
      : 'Mengirim lampiran foto.';
    const recipients =
      channelType === 'group'
        ? db.users.filter((u) => isUserInInternalGroup(u, channelKey) && u.id !== me.id)
        : peer && peer.id !== me.id
          ? [peer]
          : [];
    for (const recipient of recipients) {
      const nf: ReportNotification = {
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        userId: recipient.id,
        reportId: msg.id,
        ticketNumber: channelType === 'group' ? 'GRUP' : 'CHAT',
        judul:
          channelType === 'group'
            ? `Chat Grup · ${me.namaLengkap}`
            : `Chat Pribadi · ${me.namaLengkap}`,
        tahap: 'Tindak Lanjut',
        message: previewText,
        actorName: me.namaLengkap,
        type: 'internal_chat',
        read: false,
        createdAt: msg.createdAt,
      };
      db.notifications.unshift(nf);
      chatNotifs.push(nf);
    }

    saveDatabase();

    const eventPayload = {
      type: 'internal_chat:message',
      payload: {
        message: msg,
        peerId: peer?.id,
      },
    };

    if (channelType === 'group') {
      for (const u of db.users.filter((usr) => isUserInInternalGroup(usr, channelKey))) {
        broadcastToUser(u.id, eventPayload);
      }
    } else if (peer) {
      broadcastToUser(me.id, eventPayload);
      broadcastToUser(peer.id, eventPayload);
    }
    for (const nf of chatNotifs) {
      broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
    }

    res.status(201).json({ message: msg, threadMeta });
  });

  app.post('/api/internal-chat/read', requireAuth, (req: AuthedRequest, res) => {
    const me = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan', 'anggota'].includes(me.role)) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    const type = String(req.body?.type || '').trim();
    const peerId = String(req.body?.peerId || '').trim();

    let channelKey = '';
    let channelType: InternalChatChannelType = 'direct';
    let peer: StoredUser | undefined;

    if (type === 'group') {
      const targetKey = String(req.body?.channelKey || '').trim() || GROUP_KEY_SEMUANYA;
      if (!isUserInInternalGroup(me, targetKey)) {
        res.status(403).json({ error: 'Akses ditolak.' });
        return;
      }
      channelType = 'group';
      channelKey = targetKey;
    } else if (type === 'direct') {
      peer = db.users.find((u) => u.id === peerId);
      if (!peer || !canUsersDirectChat(me, peer)) {
        res.status(403).json({ error: 'Akses ditolak.' });
        return;
      }
      channelType = 'direct';
      channelKey = makeDmChannelKey(me.id, peer.id);
    } else {
      res.status(400).json({ error: 'Parameter tidak valid.' });
      return;
    }

    let changed = false;
    for (const m of db.internalChatMessages || []) {
      const keyMatches =
        m.channelKey === channelKey ||
        (channelKey === GROUP_KEY_SEMUANYA && m.channelKey === INTERNAL_GROUP_KEY);
      if (
        m.channelType === channelType &&
        keyMatches &&
        m.senderId !== me.id &&
        !m.readByIds.includes(me.id)
      ) {
        m.readByIds.push(me.id);
        changed = true;
      }
    }
    if (changed) {
      saveDatabase();
      const evt = {
        type: 'internal_chat:read',
        payload: { channelType, channelKey, readerId: me.id, peerId: peer?.id },
      };
      if (channelType === 'group') {
        for (const u of db.users.filter((usr) => isUserInInternalGroup(usr, channelKey))) {
          broadcastToUser(u.id, evt);
        }
      } else if (peer) {
        broadcastToUser(me.id, evt);
        broadcastToUser(peer.id, evt);
      }
    }
    res.json({ ok: true, updated: changed });
  });

  app.patch(
    '/api/internal-chat/threads/:peerId/status',
    requireAuth,
    (req: AuthedRequest, res) => {
      const me = req.currentUser!;
      if (me.role !== 'super_admin') {
        res.status(403).json({
          error: 'Hanya Super Admin yang dapat mengawali atau mengakhiri sesi chat pribadi.',
        });
        return;
      }
      const peer = db.users.find((u) => u.id === req.params.peerId);
      if (!peer || !canUsersDirectChat(me, peer)) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }
      const action = String(req.body?.action || '').trim();
      if (action !== 'start' && action !== 'end') {
        res.status(400).json({ error: 'Aksi status chat harus "start" atau "end".' });
        return;
      }
      const channelKey = makeDmChannelKey(me.id, peer.id);
      if (!Array.isArray(db.internalChatThreads)) {
        db.internalChatThreads = [];
      }
      const now = new Date().toISOString();
      let meta = db.internalChatThreads.find((t) => t.channelKey === channelKey);
      if (!meta) {
        meta = { channelKey, status: action === 'end' ? 'ended' : 'open', updatedAt: now };
        db.internalChatThreads.push(meta);
      }
      if (action === 'end') {
        meta.status = 'ended';
        meta.endedById = me.id;
        meta.endedByName = me.namaLengkap;
        meta.endedAt = now;
      } else {
        meta.status = 'open';
        meta.startedById = me.id;
        meta.startedByName = me.namaLengkap;
        meta.startedAt = now;
      }
      meta.updatedAt = now;
      saveDatabase();

      broadcastToUser(me.id, { type: 'internal_chat:thread_updated', payload: meta });
      broadcastToUser(peer.id, { type: 'internal_chat:thread_updated', payload: meta });
      res.json({ threadMeta: meta });
    }
  );

  app.delete('/api/internal-chat/messages/:id', requireAuth, (req: AuthedRequest, res) => {
    const me = req.currentUser!;
    if (!Array.isArray(db.internalChatMessages)) {
      res.status(404).json({ error: 'Pesan tidak ditemukan.' });
      return;
    }
    const idx = db.internalChatMessages.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pesan tidak ditemukan.' });
      return;
    }
    const target = db.internalChatMessages[idx];
    const canDelete = me.role === 'super_admin' || target.senderId === me.id;
    if (!canDelete) {
      res.status(403).json({ error: 'Anda hanya dapat menghapus pesan Anda sendiri.' });
      return;
    }
    db.internalChatMessages.splice(idx, 1);
    saveDatabase();

    const evt = {
      type: 'internal_chat:deleted',
      payload: { id: target.id, channelType: target.channelType, channelKey: target.channelKey },
    };
    if (target.channelType === 'group') {
      for (const u of db.users.filter((usr) => isUserInInternalGroup(usr, target.channelKey))) {
        broadcastToUser(u.id, evt);
      }
    } else {
      const ids = target.channelKey.replace(/^dm:/, '').split(':');
      for (const uid of ids) {
        if (uid) broadcastToUser(uid, evt);
      }
    }
    res.json({ deletedId: target.id });
  });

  app.delete('/api/internal-chat/threads', requireAuth, (req: AuthedRequest, res) => {
    const me = req.currentUser!;
    if (me.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menghapus riwayat percakapan.' });
      return;
    }
    const type = String(req.query.type ?? req.body?.type ?? '').trim();
    const peerId = String(req.query.peerId ?? req.body?.peerId ?? '').trim();
    const reqChannelKey = String(req.query.channelKey ?? req.body?.channelKey ?? '').trim();
    let channelType: 'group' | 'direct';
    let channelKey: string;
    if (type === 'group') {
      const targetKey = reqChannelKey || GROUP_KEY_SEMUANYA;
      const isKnownGroup =
        targetKey === INTERNAL_GROUP_KEY ||
        getAllGroupDefs().some((g) => g.channelKey === targetKey);
      if (!isKnownGroup) {
        res.status(404).json({ error: 'Grup koordinasi tidak ditemukan.' });
        return;
      }
      channelType = 'group';
      channelKey = targetKey;
    } else if (type === 'direct' && peerId) {
      const peer = db.users.find((u) => u.id === peerId);
      if (!peer) {
        res.status(404).json({ error: 'Kontak percakapan tidak ditemukan.' });
        return;
      }
      channelType = 'direct';
      channelKey = makeDmChannelKey(me.id, peer.id);
    } else {
      res.status(400).json({ error: 'Parameter percakapan tidak valid.' });
      return;
    }

    const beforeCount = Array.isArray(db.internalChatMessages) ? db.internalChatMessages.length : 0;
    db.internalChatMessages = (db.internalChatMessages || []).filter((m) => {
      if (m.channelType !== channelType) return true;
      const keyMatches =
        m.channelKey === channelKey ||
        (channelKey === GROUP_KEY_SEMUANYA && m.channelKey === INTERNAL_GROUP_KEY);
      return !keyMatches;
    });
    const deletedCount = beforeCount - db.internalChatMessages.length;

    if (channelType === 'direct' && Array.isArray(db.internalChatThreads)) {
      db.internalChatThreads = db.internalChatThreads.filter((t) => t.channelKey !== channelKey);
    }
    saveDatabase();

    const evt = {
      type: 'internal_chat:cleared',
      payload: { channelType, channelKey },
    };
    if (channelType === 'group') {
      for (const u of db.users.filter((usr) => isUserInInternalGroup(usr, channelKey))) {
        broadcastToUser(u.id, evt);
      }
    } else {
      const ids = channelKey.replace(/^dm:/, '').split(':');
      for (const uid of ids) {
        if (uid) broadcastToUser(uid, evt);
      }
    }
    res.json({ ok: true, channelType, channelKey, deletedCount });
  });

  // Patrol Findings (Temuan Masalah Lapangan saat Patroli Rutin oleh Anggota)
  app.get('/api/patrol-findings', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['anggota', 'admin_kelurahan', 'super_admin'].includes(user.role)) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    let findings = (db.patrolReports || []).slice();
    if (user.role === 'anggota') {
      findings = findings.filter((p) => p.userId === user.id);
    } else if (user.role === 'admin_kelurahan') {
      findings = user.kelurahan
        ? findings.filter((p) => p.kelurahan === user.kelurahan || p.unitTugas === user.kelurahan)
        : [];
    }
    findings.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.setHeader('Cache-Control', 'no-store');
    res.json({ findings });
  });

  app.post('/api/patrol-findings', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({ error: 'Laporan temuan patroli lapangan dibuat oleh akun Anggota Linmas.' });
      return;
    }
    const { judul, deskripsi, lokasi, kelurahan, kategori, urgensi, latitude, longitude, fotoUrl } =
      req.body ?? {};
    const cleanJudul = String(judul ?? '').trim();
    const cleanDesc = String(deskripsi ?? '').trim();
    const cleanLoc = String(lokasi ?? '').trim();
    const isSatgasKecamatan =
      !isLinmasRwUser(user) &&
      (user.memberCategory === 'satgas' ||
        user.unitTugas === 'Satgas Linmas Kecamatan' ||
        (!user.kelurahan && user.memberCategory !== 'satlinmas'));

    let resolvedKel: Kelurahan;
    if (isSatgasKecamatan) {
      resolvedKel = KELURAHAN_LIST.includes(kelurahan)
        ? kelurahan
        : user.kelurahan || 'Pasir Impun';
    } else {
      if (!user.kelurahan || !KELURAHAN_LIST.includes(user.kelurahan)) {
        res.status(403).json({
          error: 'Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan.',
        });
        return;
      }
      resolvedKel = user.kelurahan;
    }

    const validUrg: Urgensi[] = ['Darurat', 'Tinggi', 'Sedang', 'Rendah'];
    const resolvedUrg: Urgensi = validUrg.includes(urgensi) ? urgensi : 'Sedang';
    const cleanCat = String(kategori ?? 'Ketertiban & Keamanan Patroli').trim().slice(0, 100);

    if (cleanJudul.length < 4 || cleanDesc.length < 8 || cleanLoc.length < 4) {
      res.status(400).json({ error: 'Judul, lokasi, dan uraian temuan patroli wajib diisi lengkap.' });
      return;
    }
    if (cleanJudul.length > 200 || cleanLoc.length > 300 || cleanDesc.length > 2000) {
      res.status(400).json({
        error: 'Panjang teks temuan patroli melebihi batas (judul maks 200, lokasi maks 300, uraian maks 2.000 karakter).',
      });
      return;
    }

    const validLat =
      typeof latitude === 'number' && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90
        ? latitude
        : undefined;
    const validLng =
      typeof longitude === 'number' && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
        ? longitude
        : undefined;

    const checkFoto = sanitizeImageUrl(fotoUrl);
    if (!checkFoto.valid) {
      res.status(400).json({ error: 'Format lampiran foto temuan patroli tidak valid.' });
      return;
    }

    const finding: PatrolReport = {
      id: `pat-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      namaAnggota: user.namaLengkap,
      unitTugas: user.unitTugas || user.kelurahan || 'Satgas Linmas Kecamatan',
      judul: cleanJudul,
      deskripsi: cleanDesc,
      lokasi: cleanLoc,
      kelurahan: resolvedKel,
      kategori: cleanCat || 'Ketertiban & Keamanan Patroli',
      urgensi: resolvedUrg,
      latitude: validLat,
      longitude: validLng,
      fotoUrl: checkFoto.value,
      status: 'Dilaporkan',
      createdAt: new Date().toISOString(),
    };

    if (!Array.isArray(db.patrolReports)) db.patrolReports = [];
    db.patrolReports.unshift(finding);

    const staffRecipients = db.users.filter(
      (u) =>
        (u.status || 'Aktif') === 'Aktif' &&
        (u.role === 'super_admin' ||
          (u.role === 'admin_kelurahan' && u.kelurahan === finding.kelurahan))
    );
    const staffNotifs: ReportNotification[] = [];
    for (const staff of staffRecipients) {
      const nf: ReportNotification = {
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        userId: staff.id,
        reportId: finding.id,
        ticketNumber: 'PATROLI',
        judul: `Temuan Patroli (${finding.urgensi}): ${finding.judul}`,
        tahap: 'Tindak Lanjut',
        message: `${user.namaLengkap} menemukan masalah saat patroli di ${finding.lokasi} (Kel. ${finding.kelurahan}).`,
        actorName: user.namaLengkap,
        type: 'new_report',
        read: false,
        createdAt: finding.createdAt,
      };
      db.notifications.unshift(nf);
      staffNotifs.push(nf);
    }

    const sentGroups = postPatrolFindingToInternalGroups(user, finding);
    saveDatabase();
    broadcastPatrolScoped('patrol:created', finding);
    for (const nf of staffNotifs) {
      broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
    }
    res.status(201).json({ finding, sentGroups });
  });

  app.patch('/api/patrol-findings/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'admin_kelurahan') {
      res.status(403).json({ error: 'Hanya Admin Kecamatan atau Admin Kelurahan yang dapat memperbarui status temuan patroli.' });
      return;
    }
    const finding = (db.patrolReports || []).find((p) => p.id === req.params.id);
    if (!finding) {
      res.status(404).json({ error: 'Data temuan patroli tidak ditemukan.' });
      return;
    }
    if (
      user.role === 'admin_kelurahan' &&
      (!user.kelurahan || (finding.kelurahan !== user.kelurahan && finding.unitTugas !== user.kelurahan))
    ) {
      res.status(403).json({
        error: user.kelurahan
          ? `Admin Kelurahan ${user.kelurahan} hanya dapat memproses temuan wilayah ${user.kelurahan}.`
          : 'Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan.',
      });
      return;
    }
    const { status, catatanAdmin } = req.body ?? {};
    const validStatus: PatrolReport['status'][] = ['Dilaporkan', 'Ditindaklanjuti', 'Selesai'];
    if (status && validStatus.includes(status)) {
      finding.status = status;
    }
    if (catatanAdmin !== undefined) {
      finding.catatanAdmin = String(catatanAdmin).trim().slice(0, 500) || undefined;
    }
    finding.ditindakOleh = user.namaLengkap;
    recordAuditLog(user, {
      action: `Update Temuan Patroli (${finding.status})`,
      category: 'laporan',
      targetId: finding.id,
      targetLabel: `${finding.judul} (${finding.kelurahan})`,
      details: `Memperbarui status temuan patroli "${finding.judul}" menjadi ${finding.status}.${
        finding.catatanAdmin ? ` Catatan: ${finding.catatanAdmin}` : ''
      }`,
    });
    saveDatabase();
    broadcastPatrolScoped('patrol:updated', finding);
    res.json({ finding });
  });

  app.post('/api/admin/reports/bulk-delete', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'admin_kelurahan') {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin Kelurahan yang dapat menghapus laporan secara massal.',
      });
      return;
    }
    if (user.role === 'admin_kelurahan' && !user.kelurahan) {
      res.status(403).json({
        error: 'Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan.',
      });
      return;
    }

    const body = req.body ?? {};
    const target = String(body.target || '').trim();
    const mode = String(body.mode || '').trim();
    const idsSet = new Set<string>(
      Array.isArray(body.ids)
        ? body.ids.map((id: unknown) => String(id || '').trim()).filter(Boolean)
        : []
    );
    const yearFilter = body.year !== undefined && body.year !== null && body.year !== ''
      ? Number(body.year)
      : null;
    const monthFilter = body.month !== undefined && body.month !== null && body.month !== ''
      ? Number(body.month)
      : null;

    if (!['reports', 'activities', 'findings'].includes(target)) {
      res.status(400).json({ error: 'Jenis laporan tidak valid (reports, activities, atau findings).' });
      return;
    }
    if (!['selected', 'all', 'period'].includes(mode)) {
      res.status(400).json({ error: 'Mode hapus tidak valid (selected, all, atau period).' });
      return;
    }
    if (mode === 'selected' && idsSet.size === 0) {
      res.status(400).json({ error: 'Pilih minimal satu laporan yang akan dihapus.' });
      return;
    }
    if (mode === 'period' && !yearFilter && !monthFilter) {
      res.status(400).json({ error: 'Pilih tahun atau bulan laporan yang akan dihapus.' });
      return;
    }

    const matchesPeriod = (dateStr?: string): boolean => {
      if (!dateStr) return false;
      const m = /^(\d{4})-(\d{2})/.exec(String(dateStr).trim());
      let y: number;
      let mo: number;
      if (m) {
        y = Number(m[1]);
        mo = Number(m[2]);
      } else {
        const d = new Date(dateStr);
        if (Number.isNaN(d.getTime())) return false;
        y = d.getFullYear();
        mo = d.getMonth() + 1;
      }
      if (yearFilter !== null && Number.isInteger(yearFilter) && y !== yearFilter) return false;
      if (monthFilter !== null && Number.isInteger(monthFilter) && mo !== monthFilter) return false;
      return true;
    };

    const matchesMode = (id: string, dateStr?: string): boolean => {
      if (mode === 'all') return true;
      if (mode === 'selected') return idsSet.has(id);
      return matchesPeriod(dateStr);
    };

    const deletedIds: string[] = [];
    let label = '';

    if (target === 'reports') {
      label = 'Laporan Warga';
      const toDelete: Report[] = [];
      const kept: Report[] = [];
      for (const r of db.reports) {
        const inScope = user.role === 'super_admin' || r.kelurahan === user.kelurahan;
        if (inScope && matchesMode(r.id, r.tanggalKejadian || r.createdAt)) {
          toDelete.push(r);
          deletedIds.push(r.id);
        } else {
          kept.push(r);
        }
      }
      if (toDelete.length === 0) {
        res.status(404).json({ error: 'Tidak ada laporan warga yang cocok untuk dihapus.' });
        return;
      }
      db.reports = kept;
      const deletedSet = new Set(deletedIds);
      db.notifications = db.notifications.filter((n) => !deletedSet.has(n.reportId));
      saveDatabase();
      for (const r of toDelete) {
        broadcastReportDeletedScoped(r);
      }
    } else if (target === 'activities') {
      label = 'Laporan Kegiatan';
      const toDelete: ActivityReport[] = [];
      const kept: ActivityReport[] = [];
      for (const a of db.activityReports) {
        const inScope = user.role === 'super_admin' || a.unitTugas === user.kelurahan;
        if (inScope && matchesMode(a.id, a.tanggal || a.createdAt)) {
          toDelete.push(a);
          deletedIds.push(a.id);
        } else {
          kept.push(a);
        }
      }
      if (toDelete.length === 0) {
        res.status(404).json({ error: 'Tidak ada laporan kegiatan yang cocok untuk dihapus.' });
        return;
      }
      db.activityReports = kept;
      saveDatabase();
      for (const a of toDelete) {
        broadcastActivityScoped('activity:deleted', a, { id: a.id });
      }
    } else {
      label = 'Laporan Temuan Kejadian';
      const source = Array.isArray(db.patrolReports) ? db.patrolReports : [];
      const toDelete: PatrolReport[] = [];
      const kept: PatrolReport[] = [];
      for (const p of source) {
        const inScope =
          user.role === 'super_admin' ||
          p.kelurahan === user.kelurahan ||
          p.unitTugas === user.kelurahan;
        if (inScope && matchesMode(p.id, p.createdAt)) {
          toDelete.push(p);
          deletedIds.push(p.id);
        } else {
          kept.push(p);
        }
      }
      if (toDelete.length === 0) {
        res.status(404).json({ error: 'Tidak ada laporan temuan kejadian yang cocok untuk dihapus.' });
        return;
      }
      db.patrolReports = kept;
      saveDatabase();
      for (const p of toDelete) {
        broadcastPatrolScoped('patrol:deleted', p, { id: p.id });
      }
    }

    const periodInfo =
      mode === 'period'
        ? `periode ${monthFilter ? `bulan ${monthFilter}` : 'semua bulan'} ${yearFilter || 'semua tahun'}`
        : mode === 'all'
          ? 'semua laporan dalam cakupan'
          : `${deletedIds.length} laporan terpilih`;

    recordAuditLog(user, {
      action: `Hapus Massal ${label}`,
      category: 'laporan',
      targetId: target,
      targetLabel: `${label} (${deletedIds.length} item)`,
      details: `Menghapus ${deletedIds.length} ${label.toLowerCase()} (${periodInfo}).`,
    });
    saveDatabase();

    res.json({ ok: true, target, deletedCount: deletedIds.length, deletedIds });
  });

  // Live Agent Chat APIs (Strictly Super Admin Kecamatan Only for Admin Management & Replies)
  app.get('/api/chat/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
    res.json(getPresencePayload());
  });

  app.post('/api/chat/admin-status', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin' && req.currentUser!.role !== 'cs') {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan yang dapat mengakses status Layanan Pengaduan Langsung.',
      });
      return;
    }
    const reqMode = req.body?.mode;
    if (reqMode === 'online' || req.body?.standby === false) {
      db.chatPresenceMode = 'online';
    } else if (reqMode === 'standby' || req.body?.standby === true) {
      db.chatPresenceMode = 'standby';
    } else if (reqMode === 'auto') {
      db.chatPresenceMode = 'auto';
    } else {
      const current = getPresencePayload();
      db.chatPresenceMode = current.adminOnline ? 'standby' : 'online';
    }
    saveDatabase();
    const payload = getPresencePayload();
    broadcastAll({ type: 'presence:update', payload });
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.json(payload);
  });

  app.get('/api/chat/sessions', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'cs' && user.role !== 'admin_kelurahan') {
      res.status(403).json({
        error: 'Layanan Pengaduan Langsung hanya dapat diakses oleh Super Admin, CS, atau Admin Kelurahan.',
      });
      return;
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    const sessions = db.chatSessions
      .filter(
        (s) => canAdminAccessChatSession(user, s.sessionId) && !isChatHiddenForUser(user, s.sessionId)
      )
      .map((s) => attachChatTarget(s))
      .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
    res.json({ sessions });
  });

  // Issue or validate server-signed chat sessionId & sessionKey (persisted via HttpOnly cookies)
  app.post('/api/chat/session', (req, res) => {
    const csIpKey = `CS:${getClientIp(req)}`;
    const csNow = Date.now();
    const csRate = apiRateStore.get(csIpKey);
    if (!csRate || csRate.resetAt <= csNow) {
      pruneStore(apiRateStore);
      apiRateStore.set(csIpKey, { count: 1, resetAt: csNow + 60 * 1000 });
    } else {
      csRate.count += 1;
      if (csRate.count > 20) {
        res.status(429).json({
          error: 'Terlalu banyak permintaan sesi chat dalam waktu singkat. Mohon tunggu sebentar.',
        });
        return;
      }
    }
    const { sessionId, sessionKey, forceNew, targetType, targetKelurahan } = req.body ?? {};
    const resolvedTarget: { targetType: 'kecamatan' | 'kelurahan'; targetKelurahan?: Kelurahan } | null =
      targetType === 'kelurahan' && typeof targetKelurahan === 'string' && VALID_KELURAHAN_CHAT.has(targetKelurahan)
        ? { targetType: 'kelurahan', targetKelurahan: targetKelurahan as Kelurahan }
        : targetType === 'kecamatan'
          ? { targetType: 'kecamatan' }
          : null;
    const cookies = parseCookies(req.headers.cookie);
    const candidateId =
      (typeof sessionId === 'string' && sessionId.trim()) ||
      cookies[CHAT_SID_COOKIE_NAME]?.trim() ||
      '';
    const candidateKey =
      (typeof sessionKey === 'string' && sessionKey.trim()) ||
      cookies[CHAT_KEY_COOKIE_NAME]?.trim() ||
      '';
    if (!forceNew && candidateId && candidateKey && verifyChatSessionKey(candidateId, candidateKey)) {
      if (resolvedTarget) {
        if (!db.chatSessionTargets) db.chatSessionTargets = {};
        db.chatSessionTargets[candidateId] = resolvedTarget;
        saveDatabase();
      }
      const eff = getChatTarget(candidateId);
      setChatCookies(res, req, candidateId, candidateKey);
      res.json({ sessionId: candidateId, sessionKey: candidateKey, ...eff });
      return;
    }
    const freshId = `chat-${crypto.randomUUID()}`;
    const freshKey = signChatSession(freshId);
    if (resolvedTarget) {
      if (!db.chatSessionTargets) db.chatSessionTargets = {};
      db.chatSessionTargets[freshId] = resolvedTarget;
      saveDatabase();
    }
    const eff = getChatTarget(freshId);
    setChatCookies(res, req, freshId, freshKey);
    res.json({ sessionId: freshId, sessionKey: freshKey, ...eff });
  });

  app.get('/api/chat/messages/:sessionId', (req, res) => {
    const targetSessionId = String(req.params.sessionId ?? '').trim();
    if (!isValidChatSessionId(targetSessionId)) {
      res.status(400).json({ error: 'ID sesi percakapan tidak valid.' });
      return;
    }
    const { user } = getUserFromRequest(req);
    const isSuperAdmin = canAdminAccessChatSession(user, targetSessionId);
    const cookies = parseCookies(req.headers.cookie);
    const headerKey = typeof req.headers['x-chat-key'] === 'string' ? req.headers['x-chat-key'] : '';
    const cookieKey =
      cookies[CHAT_SID_COOKIE_NAME] === targetSessionId ? cookies[CHAT_KEY_COOKIE_NAME] || '' : '';
    const hasValidKey = verifyChatSessionKey(targetSessionId, headerKey || cookieKey);

    if (!isSuperAdmin && !hasValidKey) {
      res.status(403).json({ error: 'Akses ke riwayat percakapan ini memerlukan otorisasi sesi yang sah.' });
      return;
    }

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    const messages = db.chatMessages
      .filter((m) => m.sessionId === targetSessionId)
      .map((m) => {
        if (isSuperAdmin) return m;
        const { senderEmail: _email, ...publicMsg } = m;
        return publicMsg;
      });
    const rawSession = db.chatSessions.find((s) => s.sessionId === targetSessionId) || null;
    const enrichedSession = rawSession ? attachChatTarget(rawSession) : null;
    const session = enrichedSession
      ? isSuperAdmin
        ? enrichedSession
        : (() => {
            const { wargaEmail: _email, ...publicSess } = enrichedSession;
            return publicSess;
          })()
      : null;
    res.json({ messages, session });
  });

  app.post('/api/chat/sessions/:sessionId/read', requireAuth, (req: AuthedRequest, res) => {
    const targetSessionId = String(req.params.sessionId ?? '').trim();
    if (!canAdminAccessChatSession(req.currentUser, targetSessionId)) {
      res.status(403).json({
        error: 'Anda tidak memiliki akses ke percakapan ini.',
      });
      return;
    }
    const session = db.chatSessions.find((s) => s.sessionId === targetSessionId);
    if (session) {
      session.unreadByAdmin = 0;
      saveDatabase();
    }
    res.json({ ok: true });
  });

  app.post('/api/chat/sessions/:sessionId/accept', requireAuth, (req: AuthedRequest, res) => {
    const targetSessionId = String(req.params.sessionId ?? '').trim();
    const user = req.currentUser!;
    if (!canAdminAccessChatSession(user, targetSessionId)) {
      res.status(403).json({
        error: 'Anda tidak memiliki kewenangan menerima percakapan ini.',
      });
      return;
    }
    const session = db.chatSessions.find((s) => s.sessionId === targetSessionId);
    if (!session) {
      res.status(404).json({ error: 'Sesi percakapan tidak ditemukan.' });
      return;
    }
    if (session.status === 'ditutup') {
      res.status(409).json({ error: 'Percakapan ini sudah ditutup dan berada di arsip.' });
      return;
    }
    const own = getChatOwnership(targetSessionId);
    if (own.handlerRole && !isUserChatHandlerOwner(user, targetSessionId)) {
      const ownerLabel = getChatHandlerLabel(own.handlerRole, own.handlerKelurahan);
      res.status(409).json({
        error: `Percakapan ini sudah diterima oleh ${ownerLabel}. Anda tidak dapat membalas kecuali chat dialihkan kepada Anda.`,
        code: 'CHAT_LOCKED',
        handlerRole: own.handlerRole,
        handlerName: own.handlerName || ownerLabel,
      });
      return;
    }
    const nowIso = new Date().toISOString();
    const adminName = user.namaLengkap || getChatHandlerLabel(user.role as ChatHandlerRole, user.kelurahan);
    session.status = 'aktif';
    session.acceptedBy = adminName;
    session.acceptedAt = nowIso;
    session.unreadByAdmin = 0;
    claimChatOwnership(targetSessionId, user, nowIso);
    saveDatabase();

    const enriched = attachChatTarget(session);
    broadcastToSessionAndAdmins(targetSessionId, {
      type: 'chat:session_updated',
      payload: enriched,
    });
    res.json({ session: enriched });
  });

  app.post('/api/chat/sessions/:sessionId/transfer', requireAuth, (req: AuthedRequest, res) => {
    const targetSessionId = String(req.params.sessionId ?? '').trim();
    const user = req.currentUser!;
    if (!canAdminAccessChatSession(user, targetSessionId)) {
      res.status(403).json({
        error: 'Anda tidak memiliki kewenangan mengalihkan percakapan ini.',
      });
      return;
    }
    const session = db.chatSessions.find((s) => s.sessionId === targetSessionId);
    if (!session) {
      res.status(404).json({ error: 'Sesi percakapan tidak ditemukan.' });
      return;
    }
    if (session.status === 'ditutup') {
      res.status(409).json({ error: 'Percakapan ini sudah ditutup dan berada di arsip.' });
      return;
    }
    const own = getChatOwnership(targetSessionId);
    if (own.handlerRole && !isUserChatHandlerOwner(user, targetSessionId)) {
      const ownerLabel = getChatHandlerLabel(own.handlerRole, own.handlerKelurahan);
      res.status(403).json({
        error: `Hanya pemegang percakapan (${ownerLabel}) yang dapat mengalihkan chat ini.`,
        code: 'CHAT_LOCKED',
      });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const rawRole = String(body.targetRole || '').trim();
    if (rawRole !== 'cs' && rawRole !== 'super_admin' && rawRole !== 'admin_kelurahan') {
      res.status(400).json({ error: 'Tujuan pengalihan chat tidak valid.' });
      return;
    }
    const targetRole = rawRole as ChatHandlerRole;
    const rawKel = String(body.targetKelurahan || '').trim();
    if (targetRole === 'admin_kelurahan' && (!rawKel || !VALID_KELURAHAN_CHAT.has(rawKel))) {
      res.status(400).json({ error: 'Pilih kelurahan tujuan pengalihan yang valid.' });
      return;
    }
    if (
      targetRole === user.role &&
      (targetRole !== 'admin_kelurahan' || rawKel === user.kelurahan)
    ) {
      res.status(400).json({ error: 'Tidak dapat mengalihkan chat ke unit Anda sendiri.' });
      return;
    }
    const note = String(body.note || '').trim().slice(0, 300);
    const prevTarget = getChatTarget(targetSessionId);
    const prevKel = prevTarget.targetKelurahan;
    const targetKelurahan =
      targetRole === 'admin_kelurahan' ? (rawKel as Kelurahan) : undefined;
    const fromLabel = getChatHandlerLabel(user.role as ChatHandlerRole, user.kelurahan);
    const toLabel = getChatHandlerLabel(targetRole, targetKelurahan);
    const nowIso = new Date().toISOString();

    if (!db.chatSessionTargets) db.chatSessionTargets = {};
    const existingTarget = db.chatSessionTargets[targetSessionId] || prevTarget;
    const targetUnitKey = getChatUnitKey(targetRole, targetKelurahan);
    const nextHiddenForKeys = Array.isArray(existingTarget.hiddenForKeys)
      ? existingTarget.hiddenForKeys.filter((k) => k !== targetUnitKey)
      : [];
    db.chatSessionTargets[targetSessionId] = {
      ...existingTarget,
      targetType: targetRole === 'admin_kelurahan' ? 'kelurahan' : 'kecamatan',
      ...(targetRole === 'admin_kelurahan' && targetKelurahan
        ? { targetKelurahan }
        : { targetKelurahan: undefined }),
      handlerRole: targetRole,
      handlerUserId: undefined,
      handlerName: toLabel,
      ...(targetRole === 'admin_kelurahan' && targetKelurahan
        ? { handlerKelurahan: targetKelurahan }
        : { handlerKelurahan: undefined }),
      handledAt: nowIso,
      transferredFromRole: user.role as ChatHandlerRole,
      transferredFromName: user.namaLengkap || fromLabel,
      ...(user.role === 'admin_kelurahan' && user.kelurahan
        ? { transferredFromKelurahan: user.kelurahan }
        : { transferredFromKelurahan: undefined }),
      transferredAt: nowIso,
      hiddenForKeys: nextHiddenForKeys,
    };

    const transferText = `Percakapan dialihkan dari ${fromLabel} (${user.namaLengkap}) ke ${toLabel}${
      note ? ` — Catatan: ${note}` : ''
    }.`;
    const transferMsg: ChatMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      sessionId: targetSessionId,
      senderName: 'Sistem Lapor Simandja',
      senderRole: 'admin',
      text: transferText,
      timestamp: nowIso,
    };
    db.chatMessages.push(transferMsg);
    session.status = 'aktif';
    session.acceptedBy = toLabel;
    session.acceptedAt = nowIso;
    session.lastMessageAt = nowIso;
    session.lastMessageText = `Dialihkan ke ${toLabel}`;
    session.unreadByAdmin = 1;
    saveDatabase();

    const enriched = attachChatTarget(session);
    broadcastToSessionAndAdmins(
      targetSessionId,
      { type: 'chat:message', payload: transferMsg },
      prevKel
    );
    broadcastToSessionAndAdmins(
      targetSessionId,
      { type: 'chat:session_updated', payload: enriched },
      prevKel
    );
    res.json({ session: enriched, message: transferMsg });
  });

  app.post('/api/chat/sessions/:sessionId/close', (req, res) => {
    const targetSessionId = String(req.params.sessionId ?? '').trim();
    const { user: authUser } = getUserFromRequest(req);
    const isSuperAdmin = canAdminAccessChatSession(authUser, targetSessionId);
    const cookies = parseCookies(req.headers.cookie);
    const bodyKey = typeof req.body?.sessionKey === 'string' ? req.body.sessionKey.trim() : '';
    const headerKey = String(req.headers['x-chat-key'] || '').trim();
    const cookieKey =
      cookies[CHAT_SID_COOKIE_NAME] === targetSessionId ? cookies[CHAT_KEY_COOKIE_NAME] || '' : '';
    const hasValidKey = verifyChatSessionKey(targetSessionId, bodyKey || headerKey || cookieKey);

    if (!isSuperAdmin && !hasValidKey) {
      res.status(403).json({
        error: 'Anda tidak memiliki izin untuk mengakhiri sesi percakapan ini.',
      });
      return;
    }

    const session = db.chatSessions.find((s) => s.sessionId === targetSessionId);
    if (!session) {
      res.status(404).json({ error: 'Sesi percakapan tidak ditemukan.' });
      return;
    }
    if (session.status === 'ditutup') {
      res.json({ session: attachChatTarget(session) });
      return;
    }
    if (isSuperAdmin && !hasValidKey) {
      const own = getChatOwnership(targetSessionId);
      if (own.handlerRole && !isUserChatHandlerOwner(authUser, targetSessionId)) {
        const ownerLabel = getChatHandlerLabel(own.handlerRole, own.handlerKelurahan);
        res.status(403).json({
          error: `Percakapan sedang ditangani oleh ${ownerLabel}. Hanya pemegang chat yang dapat menutupnya.`,
          code: 'CHAT_LOCKED',
        });
        return;
      }
    }
    const nowIso = new Date().toISOString();
    const closerName = isSuperAdmin
      ? authUser!.namaLengkap || 'Super Admin Satgas Linmas'
      : session.wargaName || authUser?.namaLengkap || 'Pelapor';
    const closingText = isSuperAdmin
      ? 'Percakapan ini telah diakhiri dan ditutup oleh Admin. Sesi dipindahkan ke Arsip Chat.'
      : 'Percakapan ini telah diakhiri oleh Pelapor. Terima kasih telah menghubungi Posko SiMandja.';
    const closingMsg: ChatMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      sessionId: targetSessionId,
      senderName: closerName,
      senderRole: isSuperAdmin ? 'admin' : 'warga',
      text: closingText,
      timestamp: nowIso,
    };
    db.chatMessages.push(closingMsg);
    session.status = 'ditutup';
    session.closedBy = closerName;
    session.closedAt = nowIso;
    session.lastMessageAt = nowIso;
    session.lastMessageText = isSuperAdmin
      ? 'Percakapan ditutup oleh Admin'
      : 'Percakapan diakhiri oleh Pelapor';
    if (isSuperAdmin) session.unreadByAdmin = 0;
    saveDatabase();

    broadcastToSessionAndAdmins(targetSessionId, {
      type: 'chat:message',
      payload: closingMsg,
    });
    broadcastToSessionAndAdmins(targetSessionId, {
      type: 'chat:session_updated',
      payload: session,
    });
    res.json({ session, message: closingMsg });
  });

  app.delete('/api/chat/sessions/:sessionId', requireAuth, (req: AuthedRequest, res) => {
    const targetSessionId = String(req.params.sessionId ?? '').trim();
    const user = req.currentUser;
    if (!canAdminAccessChatSession(user, targetSessionId) && !wasChatTransferredFromUser(user, targetSessionId)) {
      res.status(403).json({
        error: 'Anda tidak memiliki kewenangan menghapus percakapan ini.',
      });
      return;
    }
    if (!targetSessionId) {
      res.status(400).json({ error: 'ID sesi percakapan tidak valid.' });
      return;
    }
    const idx = db.chatSessions.findIndex((s) => s.sessionId === targetSessionId);
    const hadMessages = db.chatMessages.some((m) => m.sessionId === targetSessionId);
    if (idx === -1 && !hadMessages) {
      res.status(404).json({ error: 'Sesi percakapan tidak ditemukan.' });
      return;
    }

    const own = getChatOwnership(targetSessionId);
    const callerKey = getChatUnitKeyForUser(user);
    // Jika chat sudah dialihkan/ditangani oleh unit lain, cukup sembunyikan dari dashboard pengalih
    // agar unit penerima pengalihan tetap menangani percakapan bersama warga.
    if (own.handlerRole && !isUserChatHandlerOwner(user, targetSessionId) && callerKey) {
      if (!db.chatSessionTargets) db.chatSessionTargets = {};
      const existing = db.chatSessionTargets[targetSessionId] || getChatTarget(targetSessionId);
      const prevHidden = Array.isArray(existing.hiddenForKeys) ? existing.hiddenForKeys : [];
      if (!prevHidden.includes(callerKey)) {
        db.chatSessionTargets[targetSessionId] = {
          ...existing,
          hiddenForKeys: [...prevHidden, callerKey],
        };
        saveDatabase();
      }
      const ownerLabel = getChatHandlerLabel(own.handlerRole, own.handlerKelurahan);
      res.json({
        ok: true,
        sessionId: targetSessionId,
        hiddenOnly: true,
        message: `Chat dihapus dari dashboard Anda. ${ownerLabel} tetap menangani percakapan ini.`,
      });
      return;
    }

    if (idx !== -1) {
      db.chatSessions.splice(idx, 1);
    }
    db.chatMessages = db.chatMessages.filter((m) => m.sessionId !== targetSessionId);
    if (db.chatSessionTargets?.[targetSessionId]) {
      delete db.chatSessionTargets[targetSessionId];
    }
    saveDatabase();

    broadcastToSessionAndAdmins(targetSessionId, {
      type: 'chat:session_deleted',
      payload: { sessionId: targetSessionId },
    });
    res.json({ ok: true, sessionId: targetSessionId, hiddenOnly: false });
  });

  app.delete('/api/chat/messages/:id', requireAuth, (req: AuthedRequest, res) => {
    const targetId = String(req.params.id ?? '').trim();
    const idx = db.chatMessages.findIndex((m) => m.id === targetId);
    if (idx === -1) {
      res.status(404).json({ error: 'Pesan tidak ditemukan.' });
      return;
    }
    const removed = db.chatMessages[idx];
    if (!canAdminAccessChatSession(req.currentUser, removed.sessionId)) {
      res.status(403).json({
        error: 'Anda tidak memiliki kewenangan menghapus pesan pada percakapan ini.',
      });
      return;
    }
    const own = getChatOwnership(removed.sessionId);
    if (own.handlerRole && !isUserChatHandlerOwner(req.currentUser, removed.sessionId)) {
      const ownerLabel = getChatHandlerLabel(own.handlerRole, own.handlerKelurahan);
      res.status(403).json({
        error: `Percakapan sedang ditangani oleh ${ownerLabel}. Hanya pemegang chat yang dapat menghapus pesan.`,
        code: 'CHAT_LOCKED',
      });
      return;
    }
    db.chatMessages.splice(idx, 1);

    const sess = db.chatSessions.find((s) => s.sessionId === removed.sessionId);
    if (sess) {
      const remaining = db.chatMessages.filter((m) => m.sessionId === removed.sessionId);
      const last = remaining[remaining.length - 1];
      if (last) {
        sess.lastMessageAt = last.timestamp;
        sess.lastMessageText = last.text || (last.imageUrl ? '[Foto lampiran]' : '');
      } else {
        sess.lastMessageText = 'Belum ada pesan';
      }
      broadcastToSessionAndAdmins(removed.sessionId, {
        type: 'chat:session_updated',
        payload: attachChatTarget(sess),
      });
    }
    saveDatabase();
    broadcastToSessionAndAdmins(removed.sessionId, {
      type: 'chat:message_deleted',
      payload: { id: removed.id, sessionId: removed.sessionId },
    });
    res.json({ ok: true, deletedId: removed.id, sessionId: removed.sessionId });
  });

  // HTTP POST fallback & reliable delivery for Live Chat (Warga -> Super Admin & Super Admin -> Warga)
  app.post('/api/chat/messages', (req, res) => {
    const chatIpKey = `CM:${getClientIp(req)}`;
    const chatNow = Date.now();
    const chatRate = apiRateStore.get(chatIpKey);
    if (!chatRate || chatRate.resetAt <= chatNow) {
      pruneStore(apiRateStore);
      apiRateStore.set(chatIpKey, { count: 1, resetAt: chatNow + 60 * 1000 });
    } else {
      chatRate.count += 1;
      if (chatRate.count > 60) {
        res.status(429).json({
          error: 'Terlalu banyak pesan dikirim dalam waktu singkat. Mohon tunggu sebentar.',
        });
        return;
      }
    }
    const body = req.body ?? {};
    const targetSessionId = String(body.sessionId ?? '').trim();
    const rawText = String(body.text ?? '').trim();
    const imgCheck = sanitizeChatImageUrl(body.imageUrl);
    if (!isValidChatSessionId(targetSessionId)) {
      res.status(400).json({ error: 'ID sesi percakapan tidak valid.' });
      return;
    }
    if (imgCheck.error) {
      res.status(400).json({ error: imgCheck.error });
      return;
    }
    const cleanImageUrl = imgCheck.value;
    if (!rawText && !cleanImageUrl) {
      res.status(400).json({ error: 'Isi pesan atau lampiran foto wajib diisi.' });
      return;
    }

    const { user } = getUserFromRequest(req);
    const isAuthorizedAdmin = canAdminAccessChatSession(user, targetSessionId);
    const cookies = parseCookies(req.headers.cookie);
    const bodyKey = typeof body.sessionKey === 'string' ? body.sessionKey : '';
    const headerKey = typeof req.headers['x-chat-key'] === 'string' ? req.headers['x-chat-key'] : '';
    const cookieKey =
      cookies[CHAT_SID_COOKIE_NAME] === targetSessionId ? cookies[CHAT_KEY_COOKIE_NAME] || '' : '';
    const hasValidKey = verifyChatSessionKey(targetSessionId, bodyKey || headerKey || cookieKey);

    if (!isAuthorizedAdmin && !hasValidKey) {
      res.status(403).json({ error: 'Sesi percakapan tidak sah atau Anda tidak berwenang membalas tujuan chat ini.' });
      return;
    }

    const isSuperAdmin = isAuthorizedAdmin;
    const senderRole: 'admin' | 'warga' = isAuthorizedAdmin ? 'admin' : 'warga';
    if (senderRole === 'warga' && body.targetType) {
      if (!db.chatSessionTargets) db.chatSessionTargets = {};
      const prevMeta = db.chatSessionTargets[targetSessionId] || {};
      if (body.targetType === 'kelurahan' && typeof body.targetKelurahan === 'string' && VALID_KELURAHAN_CHAT.has(body.targetKelurahan)) {
        db.chatSessionTargets[targetSessionId] = {
          ...prevMeta,
          targetType: 'kelurahan',
          targetKelurahan: body.targetKelurahan as Kelurahan,
        };
      } else if (body.targetType === 'kecamatan') {
        db.chatSessionTargets[targetSessionId] = { ...prevMeta, targetType: 'kecamatan' };
      }
    }
    const cleanText = rawText.slice(0, 2000);
    const sessionPreview = cleanText || '[Foto Lampiran]';
    const nowIso = new Date().toISOString();
    const rawEmail = String(body.senderEmail ?? '').trim().slice(0, 120);
    const resolvedEmail = senderRole === 'warga' ? rawEmail || undefined : undefined;
    const cleanSenderName = String(
      body.senderName ||
        (isSuperAdmin ? user?.namaLengkap || 'Super Admin Satgas Linmas' : 'Warga')
    )
      .trim()
      .slice(0, 80);

    let chatSess = db.chatSessions.find((s) => s.sessionId === targetSessionId);
    if (chatSess?.status === 'ditutup') {
      res.status(409).json({
        error: 'Percakapan ini telah ditutup oleh Admin dan tersimpan di Arsip Chat.',
        code: 'CHAT_CLOSED',
      });
      return;
    }

    if (senderRole === 'admin' && user) {
      const own = getChatOwnership(targetSessionId);
      if (own.handlerRole && !isUserChatHandlerOwner(user, targetSessionId)) {
        const ownerLabel = getChatHandlerLabel(own.handlerRole, own.handlerKelurahan);
        res.status(403).json({
          error: `Percakapan sedang ditangani oleh ${ownerLabel}. Anda tidak dapat membalas kecuali chat dialihkan kepada Anda.`,
          code: 'CHAT_LOCKED',
          handlerRole: own.handlerRole,
          handlerName: own.handlerName || ownerLabel,
        });
        return;
      }
      if (!own.handlerRole) {
        claimChatOwnership(targetSessionId, user, nowIso);
      }
    }

    const newMsg: ChatMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      sessionId: targetSessionId,
      senderName: cleanSenderName,
      senderEmail: resolvedEmail,
      senderRole,
      text: cleanText,
      ...(cleanImageUrl ? { imageUrl: cleanImageUrl } : {}),
      timestamp: nowIso,
    };
    db.chatMessages.push(newMsg);

    if (!chatSess) {
      chatSess = {
        sessionId: targetSessionId,
        wargaName: senderRole === 'warga' ? cleanSenderName : 'Warga',
        wargaEmail: resolvedEmail,
        lastMessageAt: nowIso,
        lastMessageText: sessionPreview,
        unreadByAdmin: senderRole === 'warga' ? 1 : 0,
        status: senderRole === 'admin' ? 'aktif' : 'menunggu',
        ...(senderRole === 'admin' ? { acceptedBy: cleanSenderName, acceptedAt: nowIso } : {}),
      };
      db.chatSessions.unshift(chatSess);
    } else {
      chatSess.lastMessageAt = nowIso;
      chatSess.lastMessageText = sessionPreview;
      if (senderRole === 'warga') {
        chatSess.wargaName = cleanSenderName;
        if (resolvedEmail) chatSess.wargaEmail = resolvedEmail;
        chatSess.unreadByAdmin += 1;
        if (!chatSess.status) chatSess.status = 'menunggu';
      } else {
        chatSess.unreadByAdmin = 0;
        if (!chatSess.status || chatSess.status === 'menunggu') {
          chatSess.status = 'aktif';
          chatSess.acceptedBy = cleanSenderName;
          chatSess.acceptedAt = nowIso;
        }
      }
    }
    const liveChatNotifs: ReportNotification[] = [];
    if (senderRole === 'warga') {
      const chatTarget = getChatTarget(targetSessionId);
      const notifyAdmins = db.users.filter((u) => {
        if ((u.status || 'Aktif') !== 'Aktif') return false;
        if (u.role === 'super_admin' || u.role === 'cs') return true;
        if (
          chatTarget.targetType === 'kelurahan' &&
          chatTarget.targetKelurahan &&
          u.role === 'admin_kelurahan' &&
          u.kelurahan === chatTarget.targetKelurahan
        ) {
          return true;
        }
        return false;
      });
      const targetLabel =
        chatTarget.targetType === 'kelurahan' && chatTarget.targetKelurahan
          ? `Kel. ${chatTarget.targetKelurahan}`
          : 'Kecamatan';
      for (const adm of notifyAdmins) {
        const nf: ReportNotification = {
          id: `notif-${crypto.randomUUID().slice(0, 8)}`,
          userId: adm.id,
          reportId: targetSessionId,
          ticketNumber: 'LIVE CHAT',
          judul: `Live Chat (${targetLabel}) · ${cleanSenderName}`,
          tahap: 'Proses Verifikasi',
          message: sessionPreview.slice(0, 140),
          actorName: cleanSenderName,
          type: 'internal_chat',
          read: false,
          createdAt: nowIso,
        };
        db.notifications.unshift(nf);
        liveChatNotifs.push(nf);
      }
    } else if (chatSess.wargaEmail) {
      const targetEmail = chatSess.wargaEmail.trim().toLowerCase();
      const matchedCitizen = db.users.find(
        (u) =>
          (u.status || 'Aktif') === 'Aktif' &&
          u.role !== 'super_admin' &&
          (u.email || '').trim().toLowerCase() === targetEmail
      );
      if (matchedCitizen) {
        const nf: ReportNotification = {
          id: `notif-${crypto.randomUUID().slice(0, 8)}`,
          userId: matchedCitizen.id,
          reportId: targetSessionId,
          ticketNumber: 'LIVE CHAT',
          judul: `Balasan Live Chat · ${cleanSenderName}`,
          tahap: 'Tindak Lanjut',
          message: sessionPreview.slice(0, 140),
          actorName: cleanSenderName,
          type: 'internal_chat',
          read: false,
          createdAt: nowIso,
        };
        db.notifications.unshift(nf);
        liveChatNotifs.push(nf);
      }
    }
    saveDatabase();

    broadcastToSessionAndAdmins(targetSessionId, {
      type: 'chat:message',
      payload: newMsg,
    });
    broadcastToSessionAndAdmins(targetSessionId, {
      type: 'chat:session_updated',
      payload: chatSess,
    });
    for (const nf of liveChatNotifs) {
      broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
    }

    const responseMsg = isSuperAdmin
      ? newMsg
      : (() => {
          const { senderEmail: _e, ...pub } = newMsg;
          return pub;
        })();
    const responseSess = isSuperAdmin
      ? chatSess
      : (() => {
          const { wargaEmail: _we, ...pubSess } = chatSess;
          return pubSess;
        })();
    res.status(201).json({ message: responseMsg, session: responseSess });
  });

  // KTA (Kartu Tanda Anggota) APIs
  // Public rate-limited QR verification endpoint (returns only non-sensitive official validity fields)
  app.get('/api/kta/verify', (req, res) => {
    const ip = getClientIp(req);
    const now = Date.now();
    const rate = trackRateStore.get(`kta:${ip}`);
    if (!rate || rate.resetAt <= now) {
      pruneStore(trackRateStore);
      trackRateStore.set(`kta:${ip}`, { count: 1, resetAt: now + 60 * 1000 });
    } else {
      rate.count += 1;
      if (rate.count > 30) {
        res.status(429).json({
          error: 'Terlalu banyak permintaan verifikasi KTA dalam satu menit. Silakan tunggu sebentar.',
        });
        return;
      }
    }

    const nomor = String(req.query.nomor || '').trim();
    const tteCode = String(req.query.tte || '').trim();
    if (!nomor) {
      res.status(400).json({ valid: false, error: 'Nomor KTA wajib diisi.' });
      return;
    }

    const card = (db.ktaCards || []).find(
      (k) => k.nomorKta.trim().toUpperCase() === nomor.toUpperCase()
    );
    if (!card) {
      res.status(404).json({
        valid: false,
        error: `Kartu Tanda Anggota dengan nomor "${nomor}" tidak ditemukan dalam basis data resmi.`,
      });
      return;
    }

    const expectedTte = card.tte?.signatureCode || `TTE-KTA-${card.nomorKta}`;
    if (tteCode && tteCode.toUpperCase() !== expectedTte.toUpperCase()) {
      res.status(400).json({
        valid: false,
        error: 'Kode Tanda Tangan Elektronik (TTE) tidak cocok dengan nomor KTA resmi.',
      });
      return;
    }

    const verifyScope = resolveSignatoryForScope(db, card.unitTugas, resolveKelurahanForKta(card));
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      valid: card.status === 'Aktif',
      kta: {
        nomorKta: card.nomorKta,
        namaLengkap: card.namaLengkap,
        jabatan: card.jabatan,
        unitTugas: card.unitTugas,
        kelurahan: card.kelurahan,
        status: card.status,
        tanggalTerbit: card.tanggalTerbit,
        berlakuHingga: card.berlakuHingga,
        tte: {
          enabled: Boolean(card.tte?.enabled ?? verifyScope.signatory.enabled),
          signatureCode: tteCode ? expectedTte : '',
          signerName: card.tte?.signerName || verifyScope.signatory.name,
          signerTitle: card.tte?.signerTitle || verifyScope.signatory.title,
        },
      },
    });
  });

  // TTE Signatory Settings API (NIP disamarkan untuk pengunjung publik tanpa sesi login)
  app.get('/api/tte-settings', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const settings = getDatabaseTteSettings(db);
    const token = extractAuthToken(req);
    const session = token ? db.sessions.find((s) => s.token === token) : undefined;
    const validSession = session && !isSessionExpired(session.createdAt);
    const authedUser = validSession
      ? db.users.find((u) => u.id === session!.userId && (u.status || 'Aktif') === 'Aktif')
      : undefined;
    const isStaff =
      authedUser?.role === 'super_admin' ||
      authedUser?.role === 'admin_kelurahan' ||
      authedUser?.role === 'anggota';
    if (isStaff) {
      res.json({ tteSettings: settings });
      return;
    }
    const maskSignatory = (s: TteSignatory): TteSignatory => ({
      ...s,
      nip: '',
    });
    res.json({
      tteSettings: {
        kecamatan: maskSignatory(settings.kecamatan),
        kelurahan: {
          Jatihandap: maskSignatory(settings.kelurahan.Jatihandap),
          'Pasir Impun': maskSignatory(settings.kelurahan['Pasir Impun']),
          Sindangjaya: maskSignatory(settings.kelurahan.Sindangjaya),
          Karangpamulang: maskSignatory(settings.kelurahan.Karangpamulang),
        },
      },
    });
  });

  const syncScopeDocumentsWithTte = (scope: 'kecamatan' | Kelurahan) => {
    const nowIso = new Date().toISOString();
    for (const card of db.ktaCards || []) {
      const cardKel = resolveKelurahanForKta(card);
      const matches =
        scope === 'kecamatan'
          ? card.unitTugas === 'Satgas Linmas Kecamatan' || !cardKel
          : cardKel === scope;
      if (matches) {
        ensureKtaAutomaticTte(card, db, true);
        card.updatedAt = nowIso;
      }
    }
    for (const sch of db.schedules || []) {
      const matches =
        scope === 'kecamatan'
          ? sch.unitTugas === 'Satgas Linmas Kecamatan'
          : sch.unitTugas === scope;
      if (matches) {
        const { signatory } = resolveSignatoryForScope(db, sch.unitTugas);
        sch.signatoryTitle = signatory.title;
        sch.signatoryName = signatory.name;
        sch.signatoryNip = signatory.nip || undefined;
        sch.tte = buildScheduleAutomaticTte({
          scheduleId: sch.id,
          unitTugas: sch.unitTugas,
          year: sch.year,
          month: sch.month,
          memberCount: sch.members.length,
          signerName: signatory.name,
          signerTitle: signatory.title,
          signerNip: signatory.nip,
          existing: sch.tte,
          schema: db,
        });
        sch.updatedAt = nowIso;
      }
    }
  };

  app.put('/api/tte-settings/kecamatan', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan yang berwenang mengubah data Kasi Trantib & TTE Kecamatan.',
      });
      return;
    }
    const { title, name, nip, enabled } = req.body ?? {};
    const cleanTitle = String(title ?? '').trim().slice(0, 120);
    const cleanName = String(name ?? '').trim().slice(0, 120);
    const cleanNip = String(nip ?? '').trim().slice(0, 80);
    if (!cleanTitle || !cleanName) {
      res.status(400).json({ error: 'Jabatan dan Nama Lengkap Kasi Trantib wajib diisi.' });
      return;
    }
    const current = getDatabaseTteSettings(db);
    current.kecamatan = {
      title: cleanTitle,
      name: cleanName,
      nip: cleanNip,
      enabled: enabled !== undefined ? Boolean(enabled) : true,
      updatedAt: new Date().toISOString(),
      updatedBy: req.currentUser!.namaLengkap,
    };
    db.tteSettings = current;
    syncScopeDocumentsWithTte('kecamatan');
    recordAuditLog(req.currentUser!, {
      action: 'Perbarui Pengaturan TTE Kecamatan',
      category: 'sistem',
      targetLabel: cleanName,
      details: `Memperbarui penandatangan TTE Kecamatan: ${cleanTitle} (${cleanName}, aktif: ${current.kecamatan.enabled ? 'Ya' : 'Tidak'}).`,
    });
    saveDatabase();
    broadcastAll({ type: 'tte:updated', payload: current });
    res.json({ tteSettings: current });
  });

  app.put('/api/tte-settings/kelurahan/:kelurahan', requireAuth, (req: AuthedRequest, res) => {
    const rawKel = String(req.params.kelurahan ?? '').trim();
    const kelurahan = KELURAHAN_LIST.find((k) => k.toLowerCase() === rawKel.toLowerCase());
    if (!kelurahan) {
      res.status(400).json({ error: 'Nama kelurahan tidak valid.' });
      return;
    }
    const user = req.currentUser!;
    const allowed =
      user.role === 'super_admin' ||
      (user.role === 'admin_kelurahan' && user.kelurahan === kelurahan);
    if (!allowed) {
      res.status(403).json({
        error: 'Anda hanya berwenang mengubah data Kasi Pemerintahan & TTE untuk kelurahan Anda sendiri.',
      });
      return;
    }
    const { title, name, nip, enabled } = req.body ?? {};
    const cleanTitle = String(title ?? '').trim().slice(0, 120);
    const cleanName = String(name ?? '').trim().slice(0, 120);
    const cleanNip = String(nip ?? '').trim().slice(0, 80);
    if (!cleanTitle || !cleanName) {
      res.status(400).json({ error: 'Jabatan dan Nama Lengkap Kasi Pemerintahan wajib diisi.' });
      return;
    }
    const current = getDatabaseTteSettings(db);
    current.kelurahan[kelurahan] = {
      title: cleanTitle,
      name: cleanName,
      nip: cleanNip,
      enabled: enabled !== undefined ? Boolean(enabled) : true,
      updatedAt: new Date().toISOString(),
      updatedBy: user.namaLengkap,
    };
    db.tteSettings = current;
    syncScopeDocumentsWithTte(kelurahan);
    recordAuditLog(user, {
      action: 'Perbarui Pengaturan TTE Kelurahan',
      category: 'sistem',
      targetLabel: `Kelurahan ${kelurahan}`,
      details: `Memperbarui penandatangan TTE Kelurahan ${kelurahan}: ${cleanTitle} (${cleanName}, aktif: ${current.kelurahan[kelurahan].enabled ? 'Ya' : 'Tidak'}).`,
    });
    saveDatabase();
    broadcastAll({ type: 'tte:updated', payload: current });
    res.json({ tteSettings: current });
  });

  // Anggota: Get own KTA (respects deleted KTA flag, auto-renews 1 year, uses profile avatar)
  app.get('/api/kta/me', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota' && user.role !== 'super_admin') {
      res.status(403).json({
        error: 'Kartu Tanda Anggota (KTA) otomatis hanya tersedia untuk Anggota Satgas Linmas, Satlinmas Kelurahan, dan Linmas RW.',
      });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    if (user.role === 'anggota') {
      const card = ensureKtaForUser(db, user);
      if (card) saveDatabase();
      res.json({ kta: card });
      return;
    }
    const existing = (db.ktaCards || []).find((k) => k.userId === user.id) || null;
    if (existing) syncExistingKtaWithUser(existing, user, db);
    res.json({ kta: existing });
  });

  // Anggota & Linmas RW: Edit own Nomor KTA & Tahun Pengangkatan (serta biodata KTA dasar)
  app.patch('/api/kta/me', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({
        error: 'Fitur ubah Nomor KTA & Tahun Pengangkatan ini khusus untuk akun Anggota.',
      });
      return;
    }
    const card = (db.ktaCards || []).find((k) => k.userId === user.id);
    if (!card) {
      res.status(404).json({
        error: 'Data KTA Anda belum tersedia atau telah dihapus oleh Super Admin.',
      });
      return;
    }
    const { nomorKta, tahunPengangkatan, nik, golonganDarah, alamat, fotoUrl } = req.body ?? {};
    if (nomorKta !== undefined) {
      const nextNo = String(nomorKta).trim().toUpperCase();
      if (nextNo.length < 4 || nextNo.length > 48 || /[<>{}]/.test(nextNo)) {
        res.status(400).json({ error: 'Nomor KTA harus berisi 4 hingga 48 karakter yang valid.' });
        return;
      }
      if ((db.ktaCards || []).some((k) => k.id !== card.id && k.nomorKta.toUpperCase() === nextNo)) {
        res.status(409).json({ error: `Nomor KTA "${nextNo}" sudah digunakan anggota lain.` });
        return;
      }
      card.nomorKta = nextNo;
    }
    if (tahunPengangkatan !== undefined) {
      const cleanYear = String(tahunPengangkatan).trim();
      if (!/^(19|20)\d{2}$/.test(cleanYear)) {
        res.status(400).json({ error: 'Tahun pengangkatan harus berupa 4 digit tahun yang valid (contoh: 2024).' });
        return;
      }
      card.tahunPengangkatan = cleanYear;
      user.tahunPengangkatan = cleanYear;
      if (nomorKta === undefined) {
        syncKtaNumberWithYear(card, db.ktaCards || [], cleanYear);
      }
    }
    if (nik !== undefined) {
      const cleanNik = String(nik).replace(/\D/g, '');
      if (cleanNik && cleanNik.length !== 16) {
        res.status(400).json({ error: 'NIK harus terdiri dari tepat 16 digit angka.' });
        return;
      }
      card.nik = cleanNik || undefined;
      user.nik = cleanNik || undefined;
    }
    if (golonganDarah !== undefined) {
      const cleanBlood = String(golonganDarah).trim().toUpperCase();
      const allowedBlood = new Set(['', '-', 'A', 'B', 'AB', 'O', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']);
      if (!allowedBlood.has(cleanBlood)) {
        res.status(400).json({ error: 'Golongan darah tidak valid (gunakan A, B, AB, O, atau -).' });
        return;
      }
      card.golonganDarah = cleanBlood || undefined;
    }
    if (alamat !== undefined) {
      const cleanAddr = String(alamat).trim();
      if (cleanAddr.length > 300) {
        res.status(400).json({ error: 'Alamat KTA maksimal 300 karakter.' });
        return;
      }
      card.alamat = cleanAddr || undefined;
    }
    if (fotoUrl !== undefined) {
      const checkFoto = sanitizeImageUrl(fotoUrl);
      if (!checkFoto.valid) {
        res.status(400).json({ error: 'Format pas foto KTA tidak valid.' });
        return;
      }
      card.fotoUrl = checkFoto.value;
      user.avatarUrl = checkFoto.value;
    }
    syncExistingKtaWithUser(card, user, db);
    card.updatedAt = new Date().toISOString();
    saveDatabase();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ kta: card, user: sanitizeUser(user) });
  });

  // Super Admin ONLY: Manage all KTA (NEVER auto-recreates deleted KTAs or overwrites manual edits!)
  app.get('/api/kta', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan yang berwenang melihat dan mengelola seluruh Kartu Tanda Anggota (KTA).',
      });
      return;
    }
    if (refreshExistingKtaCards(db)) {
      saveDatabase();
    }
    const list = (db.ktaCards || [])
      .slice()
      .sort((a, b) => a.nomorKta.localeCompare(b.nomorKta));
    res.json({ ktaCards: list });
  });

  app.post('/api/kta/auto-generate', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan yang berwenang melakukan auto-generate KTA anggota.',
      });
      return;
    }
    const includeDeleted = Boolean(req.body?.includeDeleted);
    const before = (db.ktaCards || []).length;
    ensureAllAnggotaKta(db, { forceRecreateDeleted: includeDeleted });
    const after = (db.ktaCards || []).length;
    saveDatabase();
    res.json({
      createdCount: Math.max(0, after - before),
      ktaCards: (db.ktaCards || []).slice().sort((a, b) => a.nomorKta.localeCompare(b.nomorKta)),
    });
  });

  app.post('/api/kta', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan yang berwenang membuat Kartu Tanda Anggota (KTA).',
      });
      return;
    }
    const {
      userId,
      nomorKta,
      namaLengkap,
      jabatan,
      unitTugas,
      kelurahan,
      memberCategory,
      rw,
      tahunPengangkatan,
      nik,
      golonganDarah,
      alamat,
      fotoUrl,
      tanggalTerbit,
      berlakuHingga,
      status,
    } = req.body ?? {};

    const cleanTargetUser = userId ? db.users.find((u) => u.id === String(userId)) : undefined;
    const resolvedUserId = cleanTargetUser ? cleanTargetUser.id : `ext-${crypto.randomUUID().slice(0, 8)}`;
    if (
      cleanTargetUser &&
      (db.ktaCards || []).some((k) => k.userId === cleanTargetUser.id)
    ) {
      res.status(409).json({
        error: `Anggota "${cleanTargetUser.namaLengkap}" sudah memiliki KTA. Gunakan fitur Edit KTA untuk memperbaruinya.`,
      });
      return;
    }

    const resolvedName = String(namaLengkap ?? cleanTargetUser?.namaLengkap ?? '').trim();
    if (resolvedName.length < 3) {
      res.status(400).json({ error: 'Nama lengkap anggota pada KTA wajib diisi minimal 3 karakter.' });
      return;
    }
    const resolvedUnit: UnitAbsensi = UNIT_ABSENSI_LIST.includes(unitTugas)
      ? unitTugas
      : cleanTargetUser?.unitTugas || cleanTargetUser?.kelurahan || 'Satgas Linmas Kecamatan';

    const resolvedKel: Kelurahan | undefined =
      kelurahan && KELURAHAN_LIST.includes(kelurahan)
        ? kelurahan
        : cleanTargetUser?.kelurahan ||
          (KELURAHAN_LIST.includes(resolvedUnit as Kelurahan) ? (resolvedUnit as Kelurahan) : undefined);

    const resolvedCategory: MemberCategory =
      memberCategory === 'linmas_rw' || memberCategory === 'satlinmas' || memberCategory === 'satgas'
        ? memberCategory
        : cleanTargetUser?.memberCategory ||
          (resolvedUnit === 'Satgas Linmas Kecamatan' ? 'satgas' : 'satlinmas');

    const resolvedRw =
      resolvedCategory === 'linmas_rw'
        ? normalizeRwValue(rw ?? cleanTargetUser?.rw)
        : undefined;

    if (!Array.isArray(db.ktaCards)) db.ktaCards = [];
    if (!Array.isArray(db.deletedKtaUserIds)) db.deletedKtaUserIds = [];
    const now = new Date();
    const todayStr = getWibTodayIso();
    const nowIso = now.toISOString();
    const resolvedIssueDate = String(tanggalTerbit || todayStr);
    const resolvedExpiry = String(
      berlakuHingga || computeAutoRenewingKtaExpiry(resolvedIssueDate)
    );
    const cleanTahun = String(tahunPengangkatan ?? cleanTargetUser?.tahunPengangkatan ?? '').trim();
    const resolvedTahun = /^(19|20)\d{2}$/.test(cleanTahun)
      ? cleanTahun
      : resolvedIssueDate.slice(0, 4);

    let resolvedNomor = String(nomorKta ?? '').trim().toUpperCase();
    if (!resolvedNomor) {
      resolvedNomor = generatePermendagriKtaNumber(
        resolvedUnit,
        resolvedIssueDate,
        db.ktaCards,
        undefined,
        resolvedKel,
        resolvedTahun
      );
    } else if (db.ktaCards.some((k) => k.nomorKta.toUpperCase() === resolvedNomor)) {
      res.status(409).json({ error: `Nomor KTA "${resolvedNomor}" sudah digunakan.` });
      return;
    }

    const checkFoto = sanitizeImageUrl(fotoUrl);
    if (!checkFoto.valid) {
      res.status(400).json({ error: 'Format pas foto KTA tidak valid.' });
      return;
    }

    const defaultJabatan =
      resolvedCategory === 'linmas_rw'
        ? `Linmas${resolvedRw ? ` RW ${resolvedRw}` : ' RW'}${resolvedKel ? ` Kel. ${resolvedKel}` : ''}`
        : resolvedUnit === 'Satgas Linmas Kecamatan'
          ? 'Anggota Satgas Linmas Kecamatan'
          : `Anggota Satlinmas Kel. ${resolvedUnit}`;

    const resolvedFoto = checkFoto.value || cleanTargetUser?.avatarUrl;
    if (cleanTargetUser && checkFoto.value) {
      cleanTargetUser.avatarUrl = checkFoto.value;
    }
    if (cleanTargetUser && resolvedTahun) {
      cleanTargetUser.tahunPengangkatan = resolvedTahun;
    }
    db.deletedKtaUserIds = db.deletedKtaUserIds.filter((id) => id !== resolvedUserId);

    const created: KtaCard = {
      id: `kta-${crypto.randomUUID().slice(0, 8)}`,
      userId: resolvedUserId,
      nomorKta: resolvedNomor,
      namaLengkap: resolvedName,
      jabatan: String(jabatan ?? '').trim() || defaultJabatan,
      unitTugas: resolvedUnit,
      kelurahan: resolvedKel,
      memberCategory: resolvedCategory,
      rw: resolvedRw,
      tahunPengangkatan: resolvedTahun,
      nik: nik ? String(nik).trim() : undefined,
      golonganDarah: golonganDarah ? String(golonganDarah).trim().toUpperCase() : undefined,
      alamat: alamat ? String(alamat).trim() : undefined,
      fotoUrl: resolvedFoto,
      tanggalTerbit: resolvedIssueDate,
      berlakuHingga: resolvedExpiry,
      status: status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    ensureKtaAutomaticTte(created, db, true);
    db.ktaCards.unshift(created);
    saveDatabase();
    res.status(201).json({ kta: created });
  });

  app.patch('/api/kta/:id', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan yang berwenang mengubah data Kartu Tanda Anggota (KTA).',
      });
      return;
    }
    const card = (db.ktaCards || []).find((k) => k.id === req.params.id);
    if (!card) {
      res.status(404).json({ error: 'Data KTA tidak ditemukan.' });
      return;
    }
    const owner = db.users.find((u) => u.id === card.userId);
    const {
      nomorKta,
      namaLengkap,
      jabatan,
      unitTugas,
      kelurahan,
      memberCategory,
      rw,
      tahunPengangkatan,
      nik,
      golonganDarah,
      alamat,
      fotoUrl,
      tanggalTerbit,
      berlakuHingga,
      status,
    } = req.body ?? {};

    if (nomorKta !== undefined) {
      const nextNo = String(nomorKta).trim().toUpperCase().slice(0, 48);
      if (nextNo.length < 4) {
        res.status(400).json({ error: 'Nomor KTA tidak valid (minimal 4 karakter).' });
        return;
      }
      if ((db.ktaCards || []).some((k) => k.id !== card.id && k.nomorKta.toUpperCase() === nextNo)) {
        res.status(409).json({ error: `Nomor KTA "${nextNo}" sudah digunakan.` });
        return;
      }
      card.nomorKta = nextNo;
    }
    if (namaLengkap !== undefined) {
      const nextName = String(namaLengkap).trim().slice(0, 120);
      if (nextName.length < 3) {
        res.status(400).json({ error: 'Nama lengkap pada KTA minimal 3 karakter.' });
        return;
      }
      card.namaLengkap = nextName;
    }
    if (jabatan !== undefined && String(jabatan).trim()) {
      card.jabatan = String(jabatan).trim().slice(0, 120);
    }
    if (unitTugas !== undefined && UNIT_ABSENSI_LIST.includes(unitTugas)) {
      card.unitTugas = unitTugas;
      if (KELURAHAN_LIST.includes(unitTugas as Kelurahan)) {
        card.kelurahan = unitTugas as Kelurahan;
      }
    }
    if (kelurahan !== undefined) {
      card.kelurahan = KELURAHAN_LIST.includes(kelurahan) ? kelurahan : undefined;
    }
    if (memberCategory === 'satgas' || memberCategory === 'satlinmas' || memberCategory === 'linmas_rw') {
      card.memberCategory = memberCategory;
    }
    if (rw !== undefined) {
      card.rw = card.memberCategory === 'linmas_rw' ? normalizeRwValue(rw) : undefined;
      if (owner && owner.memberCategory === 'linmas_rw') {
        owner.rw = card.rw;
      }
    }
    if (tahunPengangkatan !== undefined) {
      const cleanYear = String(tahunPengangkatan).trim();
      if (cleanYear && !/^(19|20)\d{2}$/.test(cleanYear)) {
        res.status(400).json({ error: 'Tahun pengangkatan harus berupa 4 digit tahun yang valid.' });
        return;
      }
      card.tahunPengangkatan = cleanYear || card.tanggalTerbit.slice(0, 4);
      if (owner) owner.tahunPengangkatan = card.tahunPengangkatan;
      if (nomorKta === undefined && card.tahunPengangkatan) {
        syncKtaNumberWithYear(card, db.ktaCards || [], card.tahunPengangkatan);
      }
    }
    if (nik !== undefined) {
      const cleanNik = String(nik).replace(/\D/g, '').slice(0, 20);
      card.nik = cleanNik || undefined;
    }
    if (golonganDarah !== undefined) {
      const cleanGoldar = String(golonganDarah).trim().toUpperCase().slice(0, 4);
      card.golonganDarah = ['A', 'B', 'AB', 'O', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].includes(cleanGoldar)
        ? cleanGoldar
        : cleanGoldar
          ? cleanGoldar
          : undefined;
    }
    if (alamat !== undefined) card.alamat = String(alamat).trim().slice(0, 300) || undefined;
    if (fotoUrl !== undefined) {
      const checkFoto = sanitizeImageUrl(fotoUrl);
      if (!checkFoto.valid) {
        res.status(400).json({ error: 'Format pas foto KTA tidak valid.' });
        return;
      }
      card.fotoUrl = checkFoto.value;
      if (owner) owner.avatarUrl = checkFoto.value;
    }
    if (tanggalTerbit !== undefined && String(tanggalTerbit).trim()) {
      const cleanIssue = String(tanggalTerbit).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanIssue)) {
        res.status(400).json({ error: 'Format tanggal terbit KTA harus YYYY-MM-DD.' });
        return;
      }
      card.tanggalTerbit = cleanIssue;
    }
    if (berlakuHingga !== undefined && String(berlakuHingga).trim()) {
      const cleanExpiry = String(berlakuHingga).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanExpiry)) {
        res.status(400).json({ error: 'Format tanggal berlaku hingga KTA harus YYYY-MM-DD.' });
        return;
      }
      card.berlakuHingga = cleanExpiry;
    } else if (!card.berlakuHingga) {
      card.berlakuHingga = computeAutoRenewingKtaExpiry(card.tanggalTerbit);
    }
    if (status === 'Aktif' || status === 'Nonaktif') {
      card.status = status;
    }
    ensureKtaAutomaticTte(card, db, true);
    card.updatedAt = new Date().toISOString();
    saveDatabase();
    res.json({ kta: card });
  });

  app.delete('/api/kta/:id', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan yang berwenang menghapus Kartu Tanda Anggota (KTA).',
      });
      return;
    }
    const idx = (db.ktaCards || []).findIndex((k) => k.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data KTA tidak ditemukan.' });
      return;
    }
    const removed = db.ktaCards![idx];
    db.ktaCards!.splice(idx, 1);
    if (!Array.isArray(db.deletedKtaUserIds)) db.deletedKtaUserIds = [];
    if (removed.userId && !db.deletedKtaUserIds.includes(removed.userId)) {
      db.deletedKtaUserIds.push(removed.userId);
    }
    saveDatabase();
    res.json({ ok: true, id: removed.id });
  });

  // Serve static /assets with browser caching so logos and icons load instantaneously
  const publicAssetsDir = path.resolve(__dirname, 'public/assets');
  if (fs.existsSync(publicAssetsDir)) {
    app.use(
      '/assets',
      express.static(publicAssetsDir, {
        maxAge: '30d',
        setHeaders: (res) => {
          res.setHeader('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=604800');
        },
      })
    );
  }

  // Always serve Service Worker /sw.js with strict no-cache headers so push updates take effect immediately
  app.get('/sw.js', (_req, res) => {
    const distSw = path.resolve(__dirname, 'dist', 'sw.js');
    const publicSw = path.resolve(__dirname, 'public', 'sw.js');
    const swFile = fs.existsSync(publicSw) ? publicSw : distSw;
    if (!fs.existsSync(swFile)) {
      res.status(404).type('text/plain').send('Service worker not found');
      return;
    }
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Service-Worker-Allowed', '/');
    res.sendFile(swFile);
  });

  // =========================================================================
  // WEB PUSH (VAPID) SUBSCRIPTION & BACKGROUND PUSH ENDPOINTS
  // =========================================================================
  ensureVapidConfigured();
  const initialSweepTimer = setTimeout(() => {
    runSlaEscalationSweep();
    runShiftReminderSweep();
    runAutoClockOutSweep({ force: true });
  }, 15_000);
  const sweepIntervalTimer = setInterval(() => {
    runSlaEscalationSweep();
    runShiftReminderSweep();
    runAutoClockOutSweep({ force: true });
    runTelegramDailyRecapSweep();
  }, 5 * 60 * 1000);
  startTelegramPollingLoop();

  app.get('/api/push/vapid-public-key', (_req, res) => {
    const cfg = ensureVapidConfigured();
    if (!cfg) {
      res.status(503).json({ error: 'Layanan Web Push belum tersedia.' });
      return;
    }
    res.json({ publicKey: cfg.publicKey, supported: true });
  });

  app.get('/api/push/status', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const subs = (db.pushSubscriptions || []).filter((s) => s.userId === user.id);
    res.json({
      subscribedCount: subs.length,
      hasSubscription: subs.length > 0,
    });
  });

  app.post('/api/push/subscribe', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const sub = req.body?.subscription ?? req.body;
    const endpoint = typeof sub?.endpoint === 'string' ? sub.endpoint.trim() : '';
    const p256dh = typeof sub?.keys?.p256dh === 'string' ? sub.keys.p256dh.trim() : '';
    const authKey = typeof sub?.keys?.auth === 'string' ? sub.keys.auth.trim() : '';

    if (!endpoint || !p256dh || !authKey || endpoint.length > 2048) {
      res.status(400).json({ error: 'Data langganan Web Push tidak valid.' });
      return;
    }
    try {
      const parsed = new URL(endpoint);
      if (parsed.protocol !== 'https:') {
        res.status(400).json({ error: 'Endpoint Web Push harus menggunakan protokol HTTPS.' });
        return;
      }
    } catch {
      res.status(400).json({ error: 'URL endpoint Web Push tidak valid.' });
      return;
    }

    if (!Array.isArray(db.pushSubscriptions)) db.pushSubscriptions = [];
    const existingIdx = db.pushSubscriptions.findIndex((s) => s.endpoint === endpoint);
    const nextItem: StoredPushSubscription = {
      id: existingIdx >= 0 ? db.pushSubscriptions[existingIdx].id : `psh-${crypto.randomUUID().slice(0, 10)}`,
      userId: user.id,
      endpoint,
      keys: { p256dh, auth: authKey },
      userAgent: String(req.headers['user-agent'] || '').slice(0, 180) || undefined,
      createdAt: new Date().toISOString(),
    };
    if (existingIdx >= 0) {
      db.pushSubscriptions[existingIdx] = nextItem;
    } else {
      db.pushSubscriptions.unshift(nextItem);
      // Cap at 10 devices per user
      const userSubs = db.pushSubscriptions.filter((s) => s.userId === user.id);
      if (userSubs.length > 10) {
        const dropIds = new Set(userSubs.slice(10).map((s) => s.id));
        db.pushSubscriptions = db.pushSubscriptions.filter((s) => !dropIds.has(s.id));
      }
    }
    saveDatabase();
    const count = db.pushSubscriptions.filter((s) => s.userId === user.id).length;
    res.json({ ok: true, subscribedCount: count });
  });

  app.delete('/api/push/subscribe', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
    if (!Array.isArray(db.pushSubscriptions)) db.pushSubscriptions = [];
    if (endpoint) {
      db.pushSubscriptions = db.pushSubscriptions.filter(
        (s) => !(s.userId === user.id && s.endpoint === endpoint)
      );
    } else {
      db.pushSubscriptions = db.pushSubscriptions.filter((s) => s.userId !== user.id);
    }
    saveDatabase();
    res.json({ ok: true });
  });

  app.post('/api/push/test', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const targetUrl =
      user.role === 'anggota'
        ? '/anggota'
        : user.role === 'pelapor'
          ? '/dashboard'
          : user.role === 'cs'
            ? '/cs'
            : '/admin';
    try {
      const result = await sendWebPushToUser(user.id, {
        title: 'Uji Push LAPOR SiMandja',
        body: `Halo ${user.namaLengkap}, notifikasi push dan suara peringatan sudah aktif di perangkat ini.`,
        url: targetUrl,
        tag: `simandja-test-${Date.now()}`,
        urgent: false,
        sound: 'default',
      });
      res.json({ ok: result.sent > 0, ...result });
    } catch {
      res.status(500).json({ ok: false, error: 'Gagal mengirim uji notifikasi push. Silakan coba lagi.' });
    }
  });

  // =========================================================================
  // 1-CLICK KONVERSI LIVE CHAT WARGA -> TIKET LAPORAN RESMI (SUPER ADMIN)
  // =========================================================================
  app.post('/api/chat/sessions/:sessionId/convert-to-report', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'cs') {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan yang berwenang mengonversi chat menjadi tiket laporan.',
      });
      return;
    }

    const sessionId = String(req.params.sessionId || '').trim();
    const session = db.chatSessions.find((s) => s.sessionId === sessionId);
    if (!session) {
      res.status(404).json({ error: 'Sesi percakapan tidak ditemukan.' });
      return;
    }
    const own = getChatOwnership(sessionId);
    if (own.handlerRole && !isUserChatHandlerOwner(user, sessionId)) {
      const ownerLabel = getChatHandlerLabel(own.handlerRole, own.handlerKelurahan);
      res.status(403).json({
        error: `Percakapan sedang ditangani oleh ${ownerLabel}. Hanya pemegang chat yang dapat mengonversi ke tiket.`,
        code: 'CHAT_LOCKED',
      });
      return;
    }

    const {
      judul,
      kelurahan,
      jenisLaporan,
      jenisLainnya,
      urgensi,
      lokasi,
      isiLaporan,
      deskripsi,
      includeChatPhotos,
      includePhotos,
    } = req.body ?? {};
    const cleanJudul = String(judul ?? '').trim();
    const cleanLokasi = String(lokasi ?? '').trim();
    const cleanIsi = String(isiLaporan ?? deskripsi ?? '').trim();
    const cleanJenis = String(jenisLaporan ?? '').trim();
    const cleanJenisLainnya = String(jenisLainnya ?? '').trim();

    if (!cleanJudul || !kelurahan || !cleanJenis || !cleanLokasi || !cleanIsi || !urgensi) {
      res.status(400).json({ error: 'Harap lengkapi judul, kelurahan, jenis, urgensi, lokasi, dan kronologi.' });
      return;
    }
    if (cleanJudul.length > 200 || cleanLokasi.length > 400 || cleanIsi.length > 5000) {
      res.status(400).json({ error: 'Panjang teks laporan melebihi batas maksimal.' });
      return;
    }
    if (!KELURAHAN_LIST.includes(kelurahan)) {
      res.status(400).json({ error: 'Kelurahan tidak valid.' });
      return;
    }
    const validUrgensi: Urgensi[] = ['Darurat', 'Tinggi', 'Sedang', 'Rendah'];
    if (!validUrgensi.includes(urgensi)) {
      res.status(400).json({ error: 'Tingkat urgensi tidak valid.' });
      return;
    }

    const shouldIncludePhotos = includeChatPhotos ?? includePhotos;
    const sessionPhotos: string[] = [];
    if (shouldIncludePhotos !== false) {
      const msgs = db.chatMessages
        .filter((m) => m.sessionId === sessionId && m.imageUrl)
        .slice(-3);
      for (const m of msgs) {
        if (m.imageUrl) {
          const check = sanitizeImageUrl(m.imageUrl);
          if (check.valid && check.value) sessionPhotos.push(check.value);
        }
      }
    }

    // Link to registered pelapor account by email if present
    const linkedPelapor = session.wargaEmail
      ? db.users.find(
          (u) =>
            u.role === 'pelapor' &&
            u.email.toLowerCase() === session.wargaEmail!.trim().toLowerCase()
        )
      : undefined;

    const now = new Date();
    const nowIso = now.toISOString();
    const wibDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
    db.ticketCounter += 1;
    const ticketNumber = `SMJ-${wibDate.slice(0, 4)}-${String(db.ticketCounter).padStart(3, '0')}`;
    const wibTime = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);

    const newReport: Report = {
      id: `rep-${crypto.randomUUID().slice(0, 8)}`,
      ticketNumber,
      userId: linkedPelapor ? linkedPelapor.id : user.id,
      namaPelapor: session.wargaName || linkedPelapor?.namaLengkap || 'Warga (Layanan Langsung)',
      isAnonim: false,
      judul: cleanJudul,
      kelurahan,
      tanggalKejadian: wibDate,
      jamKejadian: wibTime,
      jenisLaporan: cleanJenis,
      jenisLainnya: cleanJenis === 'Lainnya (Sebutkan)' ? cleanJenisLainnya : undefined,
      isiLaporan: cleanIsi,
      lokasi: cleanLokasi,
      fotoUrl: sessionPhotos[0],
      fotoUrls: sessionPhotos.length > 0 ? sessionPhotos : undefined,
      urgensi,
      tahap: 'Proses Verifikasi',
      progressHistory: [
        {
          id: `prg-${crypto.randomUUID().slice(0, 8)}`,
          tahap: 'Proses Verifikasi',
          catatan: `Laporan dikonversi langsung dari Layanan Pengaduan Langsung oleh ${user.namaLengkap} dan langsung masuk tahap verifikasi.`,
          updatedBy: user.namaLengkap,
          updatedByRole: user.role,
          timestamp: nowIso,
        },
      ],
      reviews: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.reports.unshift(newReport);

    // Post confirmation message back to the citizen in live chat
    const confirmMsg: ChatMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      sessionId,
      senderRole: 'admin',
      senderName: user.namaLengkap,
      senderEmail: user.email,
      text: `Aduan Anda telah resmi dibuatkan tiket laporan dengan nomor ${ticketNumber} (Kel. ${kelurahan}, Urgensi: ${urgensi}). Anda dapat memantau perkembangan secara real-time pada menu Cek Status dengan memasukkan kode ${ticketNumber}.`,
      timestamp: nowIso,
    };
    db.chatMessages.push(confirmMsg);
    session.lastMessageAt = nowIso;
    session.status = session.status === 'menunggu' ? 'aktif' : session.status;
    if (!own.handlerRole && session.status !== 'ditutup') {
      claimChatOwnership(sessionId, user, nowIso);
    }

    // Notify kelurahan admin & linked pelapor
    const notifyTargets = db.users.filter(
      (u) =>
        (u.status || 'Aktif') === 'Aktif' &&
        (u.role === 'admin_kelurahan' && u.kelurahan === kelurahan)
    );
    const createdNotifs: ReportNotification[] = [];
    for (const adm of notifyTargets) {
      createdNotifs.push(
        createReportNotification({
          report: newReport,
          targetUserId: adm.id,
          message: `Tiket baru ${ticketNumber} dikonversi dari Layanan Pengaduan Langsung (${urgensi}) oleh ${user.namaLengkap}.`,
          actorName: user.namaLengkap,
          type: 'new_report',
        })
      );
    }
    if (linkedPelapor) {
      createdNotifs.push(
        createReportNotification({
          report: newReport,
          targetUserId: linkedPelapor.id,
          message: `Admin telah membuatkan tiket laporan ${ticketNumber} dari percakapan Layanan Pengaduan Langsung Anda.`,
          actorName: user.namaLengkap,
          type: 'new_report',
        })
      );
    }

    recordAuditLog(user, {
      action: 'Konversi Chat ke Tiket',
      category: 'chat',
      targetId: newReport.id,
      targetLabel: ticketNumber,
      details: `Mengonversi sesi chat ${session.wargaName} menjadi tiket ${ticketNumber} (${kelurahan}, ${urgensi}).`,
    });

    saveDatabase();

    const enrichedSession = attachChatTarget(session);
    broadcastReportCreatedScoped(newReport);
    broadcastToSessionAndAdmins(sessionId, { type: 'chat:message', payload: confirmMsg });
    broadcastToSessionAndAdmins(sessionId, { type: 'chat:session_updated', payload: enrichedSession });
    for (const nf of createdNotifs) {
      broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
    }

    res.status(201).json({ report: newReport, chatMessage: confirmMsg, session: enrichedSession });
  });

  // Follow Up an existing report from Live Chat to the corresponding Admin Kelurahan & push to top
  app.post('/api/chat/sessions/:sessionId/follow-up', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'cs') {
      res.status(403).json({
        error: 'Hanya Admin Kecamatan (Super Admin) yang dapat mengirim Follow Up dari Layanan Pengaduan Langsung.',
      });
      return;
    }

    const sessionId = String(req.params.sessionId || '').trim();
    const session = db.chatSessions.find((s) => s.sessionId === sessionId);
    if (!session) {
      res.status(404).json({ error: 'Sesi percakapan tidak ditemukan.' });
      return;
    }
    const own = getChatOwnership(sessionId);
    if (own.handlerRole && !isUserChatHandlerOwner(user, sessionId)) {
      const ownerLabel = getChatHandlerLabel(own.handlerRole, own.handlerKelurahan);
      res.status(403).json({
        error: `Percakapan sedang ditangani oleh ${ownerLabel}. Hanya pemegang chat yang dapat mengirim Follow Up.`,
        code: 'CHAT_LOCKED',
      });
      return;
    }

    const body = (req.body || {}) as {
      reportId?: string;
      ticketNumber?: string;
      note?: string;
    };
    const rawReportId = String(body.reportId || '').trim();
    const rawTicket = String(body.ticketNumber || '').trim().toUpperCase();

    const sessionMsgs = (db.chatMessages || []).filter((m) => m.sessionId === sessionId);
    const sessionTextUpper = sessionMsgs.map((m) => m.text || '').join(' ').toUpperCase();
    const sessionEmailLower = String(session.wargaEmail || '').trim().toLowerCase();
    const matchingUserIds = new Set(
      sessionEmailLower
        ? db.users
            .filter((u) => (u.email || '').trim().toLowerCase() === sessionEmailLower)
            .map((u) => u.id)
        : []
    );

    const isReportMentioned = (r: Report): boolean =>
      Boolean(r.ticketNumber) && sessionTextUpper.includes(r.ticketNumber.toUpperCase());
    const isReportOwnedBySession = (r: Report): boolean =>
      Boolean(r.userId && matchingUserIds.has(r.userId));

    const eligibleReports = db.reports
      .filter((r) => !r.isSpam && (isReportMentioned(r) || isReportOwnedBySession(r)))
      .sort((a, b) => {
        const aM = isReportMentioned(a) ? 1 : 0;
        const bM = isReportMentioned(b) ? 1 : 0;
        if (aM !== bM) return bM - aM;
        const aDone = a.tahap === 'Selesai' || Boolean(a.kasusDitutup) ? 1 : 0;
        const bDone = b.tahap === 'Selesai' || Boolean(b.kasusDitutup) ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

    if (eligibleReports.length === 0) {
      res.status(400).json({
        error:
          'Follow up hanya dapat dilakukan jika pelapor menyebutkan nomor resi/tiket laporan di chat atau akun login pelapor memiliki laporan terdaftar.',
      });
      return;
    }

    const report =
      rawReportId || rawTicket
        ? eligibleReports.find(
            (r) =>
              (rawReportId && r.id === rawReportId) ||
              (rawTicket && r.ticketNumber.toUpperCase() === rawTicket)
          )
        : eligibleReports[0];
    if (!report) {
      res.status(400).json({
        error:
          'Laporan tersebut tidak cocok dengan nomor resi/tiket di chat maupun akun login pelapor.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const cleanNote = String(body.note || '').trim().slice(0, 600);
    const followUpNote =
      cleanNote ||
      `Mohon segera dipercepat penanganannya — warga (${session.wargaName}) melakukan follow up melalui Layanan Pengaduan Langsung.`;

    report.followUpCount = (report.followUpCount || 0) + 1;
    report.lastFollowUpAt = nowIso;
    report.lastFollowUpBy = user.namaLengkap;
    report.lastFollowUpNote = followUpNote;
    report.updatedAt = nowIso;

    if (!Array.isArray(report.progressHistory)) {
      report.progressHistory = [];
    }
    report.progressHistory.push({
      id: `prg-${crypto.randomUUID().slice(0, 8)}`,
      tahap: report.tahap,
      catatan: `[FOLLOW UP #${report.followUpCount}] ${followUpNote} (Dikirim ke Admin Kel. ${report.kelurahan} oleh ${user.namaLengkap}).`,
      updatedBy: user.namaLengkap,
      updatedByRole: user.role,
      timestamp: nowIso,
    });

    // Notify all active Admin Kelurahan of the report's kelurahan
    const kelurahanAdmins = db.users.filter(
      (u) =>
        (u.status || 'Aktif') === 'Aktif' &&
        u.role === 'admin_kelurahan' &&
        u.kelurahan === report.kelurahan
    );
    const createdNotifs: ReportNotification[] = [];
    for (const adm of kelurahanAdmins) {
      createdNotifs.push(
        createReportNotification({
          report,
          targetUserId: adm.id,
          message: `[FOLLOW UP #${report.followUpCount}] ${report.ticketNumber} (${report.judul}) diminta dipercepat melalui Layanan Pengaduan Langsung. Catatan: ${followUpNote}`,
          actorName: user.namaLengkap,
          type: 'emergency',
        })
      );
    }

    // Notify linked citizen account if exists and isn't the admin
    if (report.userId && report.userId !== user.id) {
      const owner = db.users.find((u) => u.id === report.userId);
      if (owner && owner.role === 'pelapor') {
        createdNotifs.push(
          createReportNotification({
            report,
            targetUserId: owner.id,
            message: `Laporan ${report.ticketNumber} Anda telah di-follow up ke Admin Kel. ${report.kelurahan} untuk percepatan penanganan.`,
            actorName: user.namaLengkap,
            type: 'progress',
          })
        );
      }
    }

    // Send confirmation bubble back into the Live Chat session
    const confirmMsg: ChatMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      sessionId,
      senderRole: 'admin',
      senderName: user.namaLengkap,
      senderEmail: user.email,
      text: `⚡ Follow Up telah dikirim untuk laporan ${report.ticketNumber} (${report.judul}) ke Admin Kelurahan ${report.kelurahan}${kelurahanAdmins.length > 0 ? ` (${kelurahanAdmins.length} petugas)` : ''} agar segera dipercepat penanganannya.`,
      timestamp: nowIso,
    };
    db.chatMessages.push(confirmMsg);
    session.lastMessageAt = nowIso;
    session.lastMessageText = confirmMsg.text.slice(0, 140);
    session.status = session.status === 'menunggu' ? 'aktif' : session.status;
    if (!own.handlerRole && session.status !== 'ditutup') {
      claimChatOwnership(sessionId, user, nowIso);
    }

    recordAuditLog(user, {
      action: 'Follow Up Laporan',
      category: 'chat',
      targetId: report.id,
      targetLabel: report.ticketNumber,
      details: `Mengirim follow up #${report.followUpCount} untuk tiket ${report.ticketNumber} ke Admin Kel. ${report.kelurahan} dari sesi chat ${session.wargaName}.`,
    });

    saveDatabase();

    const enrichedSession = attachChatTarget(session);
    broadcastReportScoped(report);
    broadcastToSessionAndAdmins(sessionId, { type: 'chat:message', payload: confirmMsg });
    broadcastToSessionAndAdmins(sessionId, { type: 'chat:session_updated', payload: enrichedSession });
    for (const nf of createdNotifs) {
      broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
    }

    res.status(200).json({
      report,
      chatMessage: confirmMsg,
      session: enrichedSession,
      notifiedAdmins: kelurahanAdmins.map((u) => u.namaLengkap),
    });
  });

  // =========================================================================
  // LOG AUDIT ADMIN & BACKUP DATABASE TERJADWAL/MANUAL (SUPER ADMIN / SCOPED)
  // =========================================================================
  app.get('/api/admin/audit-logs', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'admin_kelurahan') {
      res.status(403).json({ error: 'Hanya Admin yang dapat melihat Log Audit Aktivitas.' });
      return;
    }

    const category = String(req.query.category || 'all').trim();
    const search = String(req.query.search || '').trim().toLowerCase();
    const limitRaw = Number(req.query.limit || 100);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(10, limitRaw), 300) : 100;

    let logs = (db.auditLogs || []).slice();
    if (user.role === 'admin_kelurahan') {
      if (!user.kelurahan) {
        res.setHeader('Cache-Control', 'no-store');
        res.json({ logs: [], total: 0 });
        return;
      }
      const kelLower = user.kelurahan.toLowerCase();
      logs = logs.filter(
        (l) =>
          l.actorId === user.id ||
          l.details.toLowerCase().includes(kelLower) ||
          (l.targetLabel || '').toLowerCase().includes(kelLower)
      );
    }
    if (category && category !== 'all') {
      logs = logs.filter((l) => l.category === category);
    }
    if (search) {
      logs = logs.filter(
        (l) =>
          l.action.toLowerCase().includes(search) ||
          l.actorName.toLowerCase().includes(search) ||
          l.details.toLowerCase().includes(search) ||
          (l.targetLabel || '').toLowerCase().includes(search)
      );
    }

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      logs: logs.slice(0, limit),
      total: logs.length,
    });
  });

  app.get('/api/admin/backup/download', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin Kecamatan yang berwenang mengunduh backup database.' });
      return;
    }

    const now = new Date();
    const stamp = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
      .format(now)
      .replace(/[^\d]/g, '')
      .slice(0, 12);

    recordAuditLog(user, {
      action: 'Unduh Backup Database',
      category: 'sistem',
      targetLabel: `simandja-backup-${stamp}.json`,
      details: `Backup JSON terenkripsi/tersanitasi (${db.reports.length} laporan, ${db.users.length} akun, ${db.attendance.length} absensi).`,
    });
    saveDatabase();

    // Strip all secrets/credentials (passwordHash, sessions, verificationToken, apiKeyVault, vapid privateKey)
    const sanitizedBackup = {
      schemaVersion: '1.0',
      application: 'LAPOR SiMandja - Kecamatan Mandalajati',
      exportedAt: now.toISOString(),
      exportedBy: user.namaLengkap,
      summary: {
        users: db.users.length,
        reports: db.reports.length,
        chatSessions: db.chatSessions.length,
        chatMessages: db.chatMessages.length,
        attendance: db.attendance.length,
        activityReports: db.activityReports.length,
        leaveRequests: db.leaveRequests.length,
        schedules: (db.schedules || []).length,
        ktaCards: (db.ktaCards || []).length,
        patrolReports: (db.patrolReports || []).length,
        auditLogs: (db.auditLogs || []).length,
        specialEvents: (db.specialEvents || []).length,
        eventAttendances: (db.eventAttendances || []).length,
      },
      data: {
        users: db.users.map((u) => sanitizeUser(u)),
        reports: db.reports,
        posts: db.posts,
        postComments: db.postComments || [],
        chatSessions: db.chatSessions,
        chatMessages: db.chatMessages,
        attendance: db.attendance,
        activityReports: db.activityReports,
        leaveRequests: db.leaveRequests,
        schedules: db.schedules || [],
        emergencyAlerts: db.emergencyAlerts || [],
        patrolReports: db.patrolReports || [],
        ktaCards: db.ktaCards || [],
        specialAnnouncements: db.specialAnnouncements || [],
        auditLogs: db.auditLogs || [],
        specialEvents: db.specialEvents || [],
        eventAttendances: db.eventAttendances || [],
      },
    };

    const useGzip = String(req.query.format || '').toLowerCase() === 'gz';
    const jsonText = JSON.stringify(sanitizedBackup, null, useGzip ? 0 : 2);
    if (useGzip) {
      const gzBuffer = zlib.gzipSync(Buffer.from(jsonText, 'utf8'), { level: 9 });
      const gzFilename = `simandja-backup-${stamp}.json.gz`;
      res.setHeader('Content-Type', 'application/gzip');
      res.setHeader('Content-Disposition', `attachment; filename="${gzFilename}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(gzBuffer);
      return;
    }

    const filename = `simandja-backup-${stamp}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(jsonText);
  });

  // =========================================================================
  // COMPRESSED BACKUP & OLD PHOTO ARCHIVE (6–12 BULAN / DISK >= 70%)
  // =========================================================================
  const resolvedStorageBaseDir = process.env.DATA_DIR?.trim()
    ? path.resolve(process.env.DATA_DIR.trim())
    : path.resolve(__dirname, 'data');
  const archivesDir = path.join(resolvedStorageBaseDir, 'archives');
  const SAFE_ARCHIVE_FILENAME_RE = /^simandja-(?:photo-archive-\d+m|backup|pre-restore)-\d+\.json\.gz$/;

  const ensureArchivesDir = () => {
    if (!fs.existsSync(archivesDir)) {
      fs.mkdirSync(archivesDir, { recursive: true });
    }
  };

  const getDiskUsageSnapshot = (): {
    totalBytes: number | null;
    usedBytes: number | null;
    freeBytes: number | null;
    usagePercent: number | null;
  } => {
    try {
      const targetPath = path.resolve(__dirname, 'data');
      const statFsFn = (fs as unknown as { statfsSync?: (p: string) => { blocks: number; bavail: number; bsize: number } }).statfsSync;
      if (typeof statFsFn !== 'function') {
        return { totalBytes: null, usedBytes: null, freeBytes: null, usagePercent: null };
      }
      const st = statFsFn(fs.existsSync(targetPath) ? targetPath : __dirname);
      const total = Number(st.blocks) * Number(st.bsize);
      const free = Number(st.bavail) * Number(st.bsize);
      const used = Math.max(0, total - free);
      const pct = total > 0 ? Math.round((used / total) * 1000) / 10 : null;
      return { totalBytes: total, usedBytes: used, freeBytes: free, usagePercent: pct };
    } catch {
      return { totalBytes: null, usedBytes: null, freeBytes: null, usagePercent: null };
    }
  };

  const isInlineDataPhoto = (val: unknown): val is string =>
    typeof val === 'string' && val.startsWith('data:image/');

  const computeOldPhotoCandidates = (months: number) => {
    const safeMonths = [6, 9, 12].includes(months) ? months : 6;
    const cutoffDate = new Date();
    cutoffDate.setMonth(cutoffDate.getMonth() - safeMonths);
    const cutoffMs = cutoffDate.getTime();

    const attItems: Array<{ id: string; tanggal: string; field: string; value: string }> = [];
    const evItems: Array<{ id: string; tanggal: string; field: string; value: string }> = [];
    const repItems: Array<{ id: string; ticketNumber: string; updatedAt: string; value: string }> = [];

    let attRecordCount = 0;
    let evRecordCount = 0;
    let repRecordCount = 0;
    let totalBytes = 0;

    for (const a of db.attendance || []) {
      const tMs = new Date(a.waktuMasuk || a.tanggal).getTime();
      if (!Number.isFinite(tMs) || tMs >= cutoffMs) continue;
      let hit = false;
      if (isInlineDataPhoto(a.fotoUrl)) {
        attItems.push({ id: a.id, tanggal: a.tanggal, field: 'fotoUrl', value: a.fotoUrl });
        totalBytes += Buffer.byteLength(a.fotoUrl, 'utf8');
        hit = true;
      }
      if (isInlineDataPhoto(a.foto_bukti)) {
        attItems.push({ id: a.id, tanggal: a.tanggal, field: 'foto_bukti', value: a.foto_bukti });
        totalBytes += Buffer.byteLength(a.foto_bukti, 'utf8');
        hit = true;
      }
      if (isInlineDataPhoto(a.foto_bukti_pulang)) {
        attItems.push({
          id: a.id,
          tanggal: a.tanggal,
          field: 'foto_bukti_pulang',
          value: a.foto_bukti_pulang,
        });
        totalBytes += Buffer.byteLength(a.foto_bukti_pulang, 'utf8');
        hit = true;
      }
      if (hit) attRecordCount += 1;
    }

    for (const e of db.eventAttendances || []) {
      const tMs = new Date(e.waktuMasuk || e.tanggal).getTime();
      if (!Number.isFinite(tMs) || tMs >= cutoffMs) continue;
      let hit = false;
      if (isInlineDataPhoto(e.fotoUrl)) {
        evItems.push({ id: e.id, tanggal: e.tanggal, field: 'fotoUrl', value: e.fotoUrl });
        totalBytes += Buffer.byteLength(e.fotoUrl, 'utf8');
        hit = true;
      }
      if (isInlineDataPhoto(e.fotoPulangUrl)) {
        evItems.push({ id: e.id, tanggal: e.tanggal, field: 'fotoPulangUrl', value: e.fotoPulangUrl });
        totalBytes += Buffer.byteLength(e.fotoPulangUrl, 'utf8');
        hit = true;
      }
      if (hit) evRecordCount += 1;
    }

    // Only archive photos from CLOSED/COMPLETED reports — never touch active reports
    for (const r of db.reports || []) {
      if (r.tahap !== 'Selesai' && !r.kasusDitutup) continue;
      const tMs = new Date(r.updatedAt || r.createdAt).getTime();
      if (!Number.isFinite(tMs) || tMs >= cutoffMs) continue;
      let hit = false;
      if (isInlineDataPhoto(r.fotoUrl)) {
        repItems.push({ id: r.id, ticketNumber: r.ticketNumber, updatedAt: r.updatedAt, value: r.fotoUrl });
        totalBytes += Buffer.byteLength(r.fotoUrl, 'utf8');
        hit = true;
      }
      if (Array.isArray(r.fotoUrls)) {
        for (const u of r.fotoUrls) {
          if (isInlineDataPhoto(u)) {
            repItems.push({ id: r.id, ticketNumber: r.ticketNumber, updatedAt: r.updatedAt, value: u });
            totalBytes += Buffer.byteLength(u, 'utf8');
            hit = true;
          }
        }
      }
      if (hit) repRecordCount += 1;
    }

    return {
      months: safeMonths,
      cutoffIso: cutoffDate.toISOString().slice(0, 10),
      attItems,
      evItems,
      repItems,
      counts: {
        attendanceRecords: attRecordCount,
        attendancePhotos: attItems.length,
        eventRecords: evRecordCount,
        eventPhotos: evItems.length,
        reportRecords: repRecordCount,
        reportPhotos: repItems.length,
        totalPhotos: attItems.length + evItems.length + repItems.length,
        estimatedBytes: totalBytes,
      },
    };
  };

  const listSavedArchives = () => {
    try {
      ensureArchivesDir();
      return fs
        .readdirSync(archivesDir)
        .filter((f) => SAFE_ARCHIVE_FILENAME_RE.test(f))
        .map((filename) => {
          const full = path.join(archivesDir, filename);
          const st = fs.statSync(full);
          return {
            filename,
            sizeBytes: st.size,
            createdAt: st.mtime.toISOString(),
          };
        })
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    } catch {
      return [];
    }
  };

  const formatWibCompactStamp = (d = new Date()) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
      .format(d)
      .replace(/[^\d]/g, '')
      .slice(0, 12);

  app.get('/api/admin/storage/archive-preview', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat melihat arsip penyimpanan.' });
      return;
    }
    const months = Number(req.query.months) || 6;
    const preview = computeOldPhotoCandidates(months);
    const disk = getDiskUsageSnapshot();
    res.json({
      months: preview.months,
      cutoffIso: preview.cutoffIso,
      counts: preview.counts,
      disk: {
        ...disk,
        warningThreshold70: disk.usagePercent !== null && disk.usagePercent >= 70,
      },
      archives: listSavedArchives(),
    });
  });

  app.post('/api/admin/backup/create-gz', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat membuat backup terkompresi.' });
      return;
    }
    try {
      ensureArchivesDir();
      const now = new Date();
      const stamp = formatWibCompactStamp(now);
      const filename = `simandja-backup-${stamp}.json.gz`;
      const fullPath = path.join(archivesDir, filename);
      const payload = {
        schemaVersion: '1.0',
        application: 'LAPOR SiMandja - Kecamatan Mandalajati',
        exportedAt: now.toISOString(),
        exportedBy: actor.namaLengkap,
        data: {
          users: db.users.map((u) => sanitizeUser(u)),
          reports: db.reports,
          attendance: db.attendance,
          activityReports: db.activityReports,
          schedules: db.schedules || [],
          eventAttendances: db.eventAttendances || [],
          specialEvents: db.specialEvents || [],
          auditLogs: db.auditLogs || [],
        },
      };
      const rawBuf = Buffer.from(JSON.stringify(payload), 'utf8');
      const gzBuf = zlib.gzipSync(rawBuf, { level: 9 });
      fs.writeFileSync(fullPath, gzBuf);
      recordAuditLog(actor, {
        action: 'Buat Backup Terkompresi',
        category: 'sistem',
        targetLabel: filename,
        details: `Backup terkompresi disimpan (${Math.round(gzBuf.length / 1024)} KB dari ${Math.round(rawBuf.length / 1024)} KB).`,
      });
      saveDatabase();
      res.json({
        ok: true,
        filename,
        originalBytes: rawBuf.length,
        compressedBytes: gzBuf.length,
        archives: listSavedArchives(),
      });
    } catch {
      res.status(500).json({ error: 'Gagal membuat file backup terkompresi di server.' });
    }
  });

  app.post('/api/admin/backup/restore', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan yang berwenang memulihkan backup database.',
      });
      return;
    }

    const rKey = `BR:${getClientIp(req)}`;
    const rNow = Date.now();
    const rRate = apiRateStore.get(rKey);
    if (!rRate || rRate.resetAt <= rNow) {
      pruneStore(apiRateStore);
      apiRateStore.set(rKey, { count: 1, resetAt: rNow + 15 * 60 * 1000 });
    } else {
      rRate.count += 1;
      if (rRate.count > 5) {
        res.status(429).json({
          error: 'Terlalu banyak percobaan pemulihan backup. Silakan tunggu 15 menit.',
        });
        return;
      }
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const confirmWord = String(body.confirmWord || '').trim().toUpperCase();
    if (confirmWord !== 'PULIHKAN') {
      res.status(400).json({
        error: 'Ketik kata konfirmasi PULIHKAN untuk melanjutkan pemulihan backup.',
      });
      return;
    }

    const isGzip = Boolean(body.isGzip);
    const filename = String(body.filename || 'backup').slice(0, 120);
    let jsonText = '';
    try {
      if (typeof body.contentBase64 === 'string' && body.contentBase64.trim()) {
        const rawBuf = Buffer.from(body.contentBase64.trim(), 'base64');
        if (rawBuf.length === 0) {
          res.status(400).json({ error: 'Isi file backup kosong.' });
          return;
        }
        if (isGzip) {
          const inflated = zlib.gunzipSync(rawBuf, { maxOutputLength: 60 * 1024 * 1024 });
          jsonText = inflated.toString('utf8');
        } else {
          jsonText = rawBuf.toString('utf8');
        }
      } else if (typeof body.jsonText === 'string' && body.jsonText.trim()) {
        jsonText = body.jsonText;
      } else {
        res.status(400).json({ error: 'File backup tidak ditemukan dalam permintaan.' });
        return;
      }
    } catch {
      res.status(400).json({
        error: isGzip
          ? 'File .json.gz rusak atau tidak dapat diekstrak (maks. 60 MB setelah ekstraksi).'
          : 'Gagal membaca isi file backup JSON.',
      });
      return;
    }

    let parsed: Record<string, unknown>;
    try {
      const candidate = JSON.parse(jsonText);
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
        throw new Error('Root bukan objek');
      }
      parsed = candidate as Record<string, unknown>;
    } catch {
      res.status(400).json({ error: 'Format file backup bukan JSON yang valid.' });
      return;
    }

    const backupData =
      parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data)
        ? (parsed.data as Record<string, unknown>)
        : null;
    if (!backupData) {
      res.status(400).json({
        error:
          'Struktur backup tidak dikenali (tidak memiliki properti "data"). Gunakan file backup hasil unduhan LAPOR SiMandja.',
      });
      return;
    }

    const collectionKeys = [
      'reports',
      'posts',
      'postComments',
      'chatSessions',
      'chatMessages',
      'attendance',
      'activityReports',
      'leaveRequests',
      'schedules',
      'emergencyAlerts',
      'patrolReports',
      'ktaCards',
      'specialAnnouncements',
      'auditLogs',
      'specialEvents',
      'eventAttendances',
      'patrolCheckpoints',
      'attendanceCorrections',
      'shiftSwapRequests',
      'internalChatMessages',
      'customPages',
      'homePopups',
    ] as const;

    const validCollections = collectionKeys.filter((k) => Array.isArray(backupData[k]));
    if (validCollections.length === 0) {
      res.status(400).json({
        error: 'File backup tidak berisi satu pun koleksi data yang valid.',
      });
      return;
    }

    // 1. Auto-backup kondisi database saat ini sebelum ditimpa
    let preRestoreFile = '';
    try {
      ensureArchivesDir();
      const stamp = formatWibCompactStamp(new Date());
      preRestoreFile = `simandja-pre-restore-${stamp}.json.gz`;
      const preRestorePath = path.join(archivesDir, preRestoreFile);
      const snapshot = {
        schemaVersion: '1.0',
        application: 'LAPOR SiMandja - Auto Pre-Restore Backup',
        exportedAt: new Date().toISOString(),
        exportedBy: actor.namaLengkap,
        data: {
          users: db.users.map((u) => sanitizeUser(u)),
          reports: db.reports,
          posts: db.posts,
          postComments: db.postComments || [],
          chatSessions: db.chatSessions,
          chatMessages: db.chatMessages,
          attendance: db.attendance,
          activityReports: db.activityReports,
          leaveRequests: db.leaveRequests,
          schedules: db.schedules || [],
          emergencyAlerts: db.emergencyAlerts || [],
          patrolReports: db.patrolReports || [],
          ktaCards: db.ktaCards || [],
          specialAnnouncements: db.specialAnnouncements || [],
          auditLogs: db.auditLogs || [],
          specialEvents: db.specialEvents || [],
          eventAttendances: db.eventAttendances || [],
          patrolCheckpoints: db.patrolCheckpoints || [],
          attendanceCorrections: db.attendanceCorrections || [],
          shiftSwapRequests: db.shiftSwapRequests || [],
          internalChatMessages: db.internalChatMessages || [],
          customPages: db.customPages || [],
          homePopups: db.homePopups || [],
        },
      };
      const gzPre = zlib.gzipSync(Buffer.from(JSON.stringify(snapshot), 'utf8'), { level: 6 });
      fs.writeFileSync(preRestorePath, gzPre);
    } catch {
      res.status(500).json({
        error:
          'Pemulihan dibatalkan karena server gagal membuat backup otomatis sebelum restore.',
      });
      return;
    }

    // 2. Pulihkan koleksi operasional (kredensial, API key vault, dan sesi login tetap aman!)
    const restoredCounts: Record<string, number> = {};
    const dbMutable = db as unknown as Record<string, unknown>;
    for (const key of validCollections) {
      const arr = backupData[key] as unknown[];
      dbMutable[key] = arr;
      restoredCounts[key] = arr.length;
    }

    // Perbarui profil non-rahasia pada akun yang sudah ada tanpa menyentuh passwordHash / role Super Admin
    let updatedUsers = 0;
    if (Array.isArray(backupData.users)) {
      const byId = new Map(db.users.map((u) => [u.id, u]));
      for (const rawUser of backupData.users) {
        if (!rawUser || typeof rawUser !== 'object') continue;
        const bu = rawUser as Record<string, unknown>;
        const targetId = String(bu.id || '');
        const existing = byId.get(targetId);
        if (!existing) continue;
        if (typeof bu.namaLengkap === 'string' && bu.namaLengkap.trim()) {
          existing.namaLengkap = bu.namaLengkap.trim();
        }
        if (typeof bu.unitTugas === 'string' && bu.unitTugas.trim()) {
          existing.unitTugas = bu.unitTugas.trim() as StoredUser['unitTugas'];
        }
        if (typeof bu.avatarUrl === 'string') existing.avatarUrl = bu.avatarUrl;
        updatedUsers += 1;
      }
      if (updatedUsers > 0) restoredCounts.usersUpdated = updatedUsers;
    }

    recordAuditLog(actor, {
      action: 'Pulihkan Backup Database',
      category: 'sistem',
      targetLabel: filename,
      details: `Memulihkan ${validCollections.length} koleksi dari "${filename}". Backup otomatis sebelumnya: ${preRestoreFile}.`,
    });
    saveDatabase();

    res.json({
      ok: true,
      preRestoreFile,
      restoredCounts,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null,
      message: `Backup berhasil dipulihkan (${validCollections.length} koleksi). Cadangan otomatis sebelum pemulihan disimpan sebagai ${preRestoreFile}.`,
    });
  });

  app.post('/api/admin/storage/archive-photos', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengarsipkan foto lama.' });
      return;
    }
    const rawMonths = Number(req.body?.months) || 6;
    const scan = computeOldPhotoCandidates(rawMonths);
    if (scan.counts.totalPhotos === 0) {
      res.status(400).json({
        error: `Tidak ada foto lama (lebih dari ${scan.months} bulan) yang perlu diarsipkan.`,
      });
      return;
    }

    try {
      ensureArchivesDir();
      const stamp = formatWibCompactStamp(new Date());
      const filename = `simandja-photo-archive-${scan.months}m-${stamp}.json.gz`;
      const fullPath = path.join(archivesDir, filename);

      // Step 1: Write compressed archive safely to disk BEFORE mutating live records
      const archivePayload = {
        schemaVersion: '1.0',
        type: 'old_photos_archive',
        archivedAt: new Date().toISOString(),
        archivedBy: actor.namaLengkap,
        olderThanMonths: scan.months,
        cutoffDate: scan.cutoffIso,
        counts: scan.counts,
        attendancePhotos: scan.attItems,
        eventPhotos: scan.evItems,
        reportPhotos: scan.repItems,
      };
      const rawBuf = Buffer.from(JSON.stringify(archivePayload), 'utf8');
      const gzBuf = zlib.gzipSync(rawBuf, { level: 9 });
      fs.writeFileSync(fullPath, gzBuf);
      const writtenStat = fs.statSync(fullPath);
      if (!writtenStat.size) {
        throw new Error('Archive write produced empty file');
      }

      // Step 2: Strip archived inline base64 photos from live DB (keep all metadata intact)
      const attIds = new Set(scan.attItems.map((i) => i.id));
      for (const a of db.attendance || []) {
        if (!attIds.has(a.id)) continue;
        if (isInlineDataPhoto(a.fotoUrl)) a.fotoUrl = undefined;
        if (isInlineDataPhoto(a.foto_bukti)) a.foto_bukti = undefined;
        if (isInlineDataPhoto(a.foto_bukti_pulang)) a.foto_bukti_pulang = undefined;
      }

      const evIds = new Set(scan.evItems.map((i) => i.id));
      for (const e of db.eventAttendances || []) {
        if (!evIds.has(e.id)) continue;
        if (isInlineDataPhoto(e.fotoUrl)) e.fotoUrl = '';
        if (isInlineDataPhoto(e.fotoPulangUrl)) e.fotoPulangUrl = undefined;
      }

      const repIds = new Set(scan.repItems.map((i) => i.id));
      for (const r of db.reports || []) {
        if (!repIds.has(r.id)) continue;
        if (isInlineDataPhoto(r.fotoUrl)) r.fotoUrl = undefined;
        if (Array.isArray(r.fotoUrls)) {
          r.fotoUrls = r.fotoUrls.filter((u) => !isInlineDataPhoto(u));
        }
      }

      recordAuditLog(actor, {
        action: 'Arsip & Bersihkan Foto Lama',
        category: 'sistem',
        targetLabel: filename,
        details: `Mengarsipkan ${scan.counts.totalPhotos} foto (> ${scan.months} bulan) ke ${filename} (${Math.round(gzBuf.length / 1024)} KB terkompresi).`,
      });
      saveDatabase();

      res.json({
        ok: true,
        filename,
        archivedPhotos: scan.counts.totalPhotos,
        originalBytes: scan.counts.estimatedBytes,
        compressedBytes: gzBuf.length,
        archives: listSavedArchives(),
      });
    } catch {
      res.status(500).json({ error: 'Gagal mengarsipkan foto lama. Data database tidak diubah.' });
    }
  });

  app.get('/api/admin/storage/archives/:filename', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengunduh arsip.' });
      return;
    }
    const fname = String(req.params.filename || '').trim();
    if (!SAFE_ARCHIVE_FILENAME_RE.test(fname)) {
      res.status(400).json({ error: 'Nama file arsip tidak valid.' });
      return;
    }
    const full = path.resolve(archivesDir, fname);
    if (!full.startsWith(archivesDir + path.sep) || !fs.existsSync(full)) {
      res.status(404).json({ error: 'File arsip tidak ditemukan.' });
      return;
    }
    res.setHeader('Content-Type', 'application/gzip');
    res.setHeader('Content-Disposition', `attachment; filename="${fname}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(full);
  });

  app.delete('/api/admin/storage/archives/:filename', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menghapus file arsip.' });
      return;
    }
    const fname = String(req.params.filename || '').trim();
    if (!SAFE_ARCHIVE_FILENAME_RE.test(fname)) {
      res.status(400).json({ error: 'Nama file arsip tidak valid.' });
      return;
    }
    const full = path.resolve(archivesDir, fname);
    if (!full.startsWith(archivesDir + path.sep) || !fs.existsSync(full)) {
      res.status(404).json({ error: 'File arsip tidak ditemukan.' });
      return;
    }
    try {
      fs.unlinkSync(full);
      recordAuditLog(actor, {
        action: 'Hapus File Arsip Lokal',
        category: 'sistem',
        targetLabel: fname,
        details: `Menghapus file arsip terkompresi ${fname}.`,
      });
      saveDatabase();
      res.json({ ok: true, archives: listSavedArchives() });
    } catch {
      res.status(500).json({ error: 'Gagal menghapus file arsip.' });
    }
  });

  // =========================================================================
  // SPECIAL EVENT ASSIGNMENT & EVENT ATTENDANCE (ACARA BESAR / ACARA TERTENTU)
  // =========================================================================
  const buildEventScopeLabel = (ev: SpecialEventAssignment): string => {
    if (ev.targetScope === 'semua') return 'Semua Anggota (Kecamatan + 4 Kelurahan)';
    if (ev.targetScope === 'kecamatan') return 'Hanya Satgas Linmas Kecamatan';
    if (ev.targetScope === 'kelurahan') {
      return ev.targetKelurahan
        ? `Kelurahan ${ev.targetKelurahan}`
        : 'Semua Kelurahan (4 Kelurahan)';
    }
    const count = Array.isArray(ev.targetUserIds) ? ev.targetUserIds.length : 0;
    return `Perorangan (${count} anggota)`;
  };

  const isAdminKelurahanRelevantForEvent = (
    kel: Kelurahan | undefined,
    ev: SpecialEventAssignment,
    targetedUsers: StoredUser[]
  ): boolean => {
    if (!kel) return false;
    if (ev.targetScope === 'semua') return true;
    if (ev.targetScope === 'kelurahan') {
      return !ev.targetKelurahan || ev.targetKelurahan === kel;
    }
    if (ev.targetScope === 'perorangan') {
      return targetedUsers.some((t) => t.kelurahan === kel || t.unitTugas === kel);
    }
    return false;
  };

  const broadcastEventChanged = (
    ev: SpecialEventAssignment,
    extraPayload?: Record<string, unknown>,
    precomputedTargets?: StoredUser[]
  ) => {
    const targets = precomputedTargets ?? getTargetedUsersForEvent(ev);
    const payload = {
      eventId: ev.id,
      tanggal: ev.tanggal,
      status: ev.status,
      ...(extraPayload || {}),
    };
    const data = JSON.stringify({ type: 'event:changed', payload });
    const targetIds = new Set(targets.map((u) => u.id));
    for (const client of wsClients) {
      if (client.ws.readyState !== WebSocket.OPEN || !client.userId) continue;
      const usr = db.users.find((u) => u.id === client.userId);
      if (!usr) continue;
      const allowed =
        usr.role === 'super_admin' ||
        (usr.role === 'admin_kelurahan' && isAdminKelurahanRelevantForEvent(usr.kelurahan, ev, targets)) ||
        targetIds.has(usr.id);
      if (allowed) {
        client.ws.send(data);
      }
    }
  };
  notifyEventChangedHook = broadcastEventChanged;

  app.get('/api/events', requireAuth, (req: AuthedRequest, res) => {
    runAutoClockOutSweep();
    const user = req.currentUser!;
    if (user.role === 'pelapor') {
      res.status(403).json({ error: 'Akses ditolak. Fitur ini khusus Admin dan Anggota Linmas.' });
      return;
    }

    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const dateFilter = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    const todayWib = getTodayWibIsoDate();

    let events = [...(db.specialEvents || [])];

    if (user.role === 'anggota') {
      events = events.filter((ev) => isUserTargetedByEvent(user, ev));
    } else if (user.role === 'admin_kelurahan') {
      const kel = user.kelurahan;
      if (!kel) {
        events = [];
      } else {
        events = events.filter((ev) => {
          if (ev.targetScope === 'semua') return true;
          if (ev.targetScope === 'kelurahan') {
            return !ev.targetKelurahan || ev.targetKelurahan === kel;
          }
          if (ev.targetScope === 'perorangan') {
            const targets = getTargetedUsersForEvent(ev);
            return targets.some((t) => t.kelurahan === kel || t.unitTugas === kel);
          }
          return false;
        });
      }
    }

    if (statusFilter && ['Aktif', 'Selesai', 'Dibatalkan'].includes(statusFilter)) {
      events = events.filter((ev) => ev.status === statusFilter);
    }
    if (dateFilter && /^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
      events = events.filter((ev) => ev.tanggal === dateFilter);
    }

    events.sort((a, b) => {
      const aTodayActive = a.status === 'Aktif' && a.tanggal === todayWib ? 0 : 1;
      const bTodayActive = b.status === 'Aktif' && b.tanggal === todayWib ? 0 : 1;
      if (aTodayActive !== bTodayActive) return aTodayActive - bTodayActive;
      const dateCmp = b.tanggal.localeCompare(a.tanggal);
      if (dateCmp !== 0) return dateCmp;
      return b.startTime.localeCompare(a.startTime);
    });

    const allAttendances = db.eventAttendances || [];

    const enriched = events.map((ev) => {
      const targetedUsers = getTargetedUsersForEvent(ev);
      const eventAtts = allAttendances.filter((a) => a.eventId === ev.id);

      if (user.role === 'anggota') {
        const myAttendance = eventAtts.find((a) => a.userId === user.id) || null;
        return {
          ...ev,
          targetCount: targetedUsers.length,
          attendedCount: eventAtts.length,
          completedCount: eventAtts.filter((a) => a.status === 'Selesai').length,
          myAttendance,
        };
      }

      const scopedTargets =
        user.role === 'admin_kelurahan'
          ? user.kelurahan
            ? targetedUsers.filter(
                (t) => t.kelurahan === user.kelurahan || t.unitTugas === user.kelurahan
              )
            : []
          : targetedUsers;

      const scopedAttendances =
        user.role === 'admin_kelurahan'
          ? user.kelurahan
            ? eventAtts.filter(
                (a) => a.kelurahan === user.kelurahan || a.unitTugas === user.kelurahan
              )
            : []
          : eventAtts;

      return {
        ...ev,
        targetCount: scopedTargets.length,
        attendedCount: scopedAttendances.length,
        completedCount: scopedAttendances.filter((a) => a.status === 'Selesai').length,
        targetUsersPreview: scopedTargets.slice(0, 60).map((t) => ({
          id: t.id,
          namaLengkap: t.namaLengkap,
          unitTugas: t.unitTugas,
          kelurahan: t.kelurahan,
        })),
        attendances: scopedAttendances.sort(
          (a, b) => new Date(b.waktuMasuk).getTime() - new Date(a.waktuMasuk).getTime()
        ),
      };
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      events: enriched,
      todayWib,
      dutyStatus: user.role === 'anggota' ? getAnggotaDutyStatus(user.id) : undefined,
    });
  });

  app.post('/api/events', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Admin Kecamatan (Super Admin) yang berwenang menetapkan penugasan acara.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const title = String(body.title || '').trim();
    const eventType: EventDutyType =
      body.eventType === 'Acara Besar' ? 'Acara Besar' : 'Acara';
    const targetScope = String(body.targetScope || '').trim() as EventTargetScope;
    const rawKelurahan = typeof body.targetKelurahan === 'string' ? body.targetKelurahan.trim() : '';
    const tanggal = String(body.tanggal || '').trim();
    const startTime = String(body.startTime || '').trim();
    const endTime = String(body.endTime || '').trim();
    const lokasi = String(body.lokasi || '').trim();
    const description =
      typeof body.description === 'string' ? body.description.trim().slice(0, 1000) : '';

    if (title.length < 3 || title.length > 160) {
      res.status(400).json({ error: 'Judul acara wajib diisi (3–160 karakter).' });
      return;
    }
    if (!['semua', 'kecamatan', 'kelurahan', 'perorangan'].includes(targetScope)) {
      res.status(400).json({ error: 'Target penetapan anggota tidak valid.' });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      res.status(400).json({ error: 'Format tanggal acara wajib YYYY-MM-DD.' });
      return;
    }
    const startMin = parseTimeHmToMinutes(startTime);
    const endMin = parseTimeHmToMinutes(endTime);
    if (startMin === null || endMin === null || endMin <= startMin) {
      res.status(400).json({
        error: 'Jam mulai dan jam selesai wajib valid (format HH:MM) serta jam selesai harus lebih besar dari jam mulai.',
      });
      return;
    }
    if (lokasi.length < 2 || lokasi.length > 240) {
      res.status(400).json({ error: 'Lokasi acara wajib diisi (2–240 karakter).' });
      return;
    }

    let targetKelurahan: Kelurahan | undefined;
    if (targetScope === 'kelurahan' && rawKelurahan && rawKelurahan !== 'Semua Kelurahan') {
      if (!KELURAHAN_LIST.includes(rawKelurahan as Kelurahan)) {
        res.status(400).json({ error: 'Kelurahan tujuan tidak valid.' });
        return;
      }
      targetKelurahan = rawKelurahan as Kelurahan;
    }

    let targetUserIds: string[] | undefined;
    if (targetScope === 'perorangan') {
      const rawIds = Array.isArray(body.targetUserIds)
        ? Array.from(new Set(body.targetUserIds.map((id) => String(id).trim()).filter(Boolean)))
        : [];
      const validIds = rawIds.filter((id) =>
        db.users.some((u) => u.id === id && u.role === 'anggota' && (u.status || 'Aktif') === 'Aktif')
      );
      if (validIds.length === 0) {
        res.status(400).json({
          error: 'Pilih minimal 1 anggota aktif untuk penugasan perorangan.',
        });
        return;
      }
      targetUserIds = validIds;
    }

    const nowIso = new Date().toISOString();
    const newEvent: SpecialEventAssignment = {
      id: `evt-${crypto.randomUUID().slice(0, 10)}`,
      title,
      eventType,
      targetScope,
      targetKelurahan,
      targetUserIds,
      tanggal,
      startTime,
      endTime,
      lokasi,
      description: description || undefined,
      status: 'Aktif',
      createdById: user.id,
      createdByName: user.namaLengkap,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const targetedUsers = getTargetedUsersForEvent(newEvent);
    if (targetedUsers.length === 0) {
      res.status(400).json({
        error: 'Tidak ada anggota aktif yang cocok dengan cakupan target yang dipilih.',
      });
      return;
    }

    if (!Array.isArray(db.specialEvents)) db.specialEvents = [];
    db.specialEvents.unshift(newEvent);

    recordAuditLog(user, {
      action: `Tetapkan ${eventType}`,
      category: 'sistem',
      targetId: newEvent.id,
      targetLabel: `${title} (${tanggal} ${startTime}–${endTime} WIB)`,
      details: `Target: ${buildEventScopeLabel(newEvent)} (${targetedUsers.length} anggota). Lokasi: ${lokasi}.`,
    });

    // Notify all targeted anggota (in-app + Web Push)
    targetedUsers.forEach((member) => {
      const notif: ReportNotification = {
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        userId: member.id,
        reportId: newEvent.id,
        ticketNumber: 'ACARA',
        judul: `${eventType}: ${title}`,
        tahap: 'Tindak Lanjut',
        message: `Anda ditetapkan status ${eventType} pada ${tanggal} pukul ${startTime}–${endTime} WIB di ${lokasi}. Silakan absen disertai foto bukti kehadiran.`,
        actorName: user.namaLengkap,
        type: 'event',
        read: false,
        createdAt: nowIso,
      };
      db.notifications.unshift(notif);
      broadcastToUser(member.id, { type: 'notification:created', payload: notif });
    });

    saveDatabase();
    broadcastEventChanged(newEvent);

    res.status(201).json({
      event: {
        ...newEvent,
        targetCount: targetedUsers.length,
        attendedCount: 0,
        completedCount: 0,
        attendances: [],
      },
      notifiedCount: targetedUsers.length,
    });
  });

  app.patch('/api/events/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Admin Kecamatan (Super Admin) yang berwenang mengubah penugasan acara.',
      });
      return;
    }

    const ev = (db.specialEvents || []).find((e) => e.id === req.params.id);
    if (!ev) {
      res.status(404).json({ error: 'Penugasan acara tidak ditemukan.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.title === 'string') {
      const t = body.title.trim();
      if (t.length < 3 || t.length > 160) {
        res.status(400).json({ error: 'Judul acara harus 3–160 karakter.' });
        return;
      }
      ev.title = t;
    }
    if (body.eventType === 'Acara Besar' || body.eventType === 'Acara') {
      ev.eventType = body.eventType;
    }
    if (typeof body.tanggal === 'string') {
      const d = body.tanggal.trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
        res.status(400).json({ error: 'Format tanggal acara wajib YYYY-MM-DD.' });
        return;
      }
      ev.tanggal = d;
    }
    const nextStart = typeof body.startTime === 'string' ? body.startTime.trim() : ev.startTime;
    const nextEnd = typeof body.endTime === 'string' ? body.endTime.trim() : ev.endTime;
    const startMin = parseTimeHmToMinutes(nextStart);
    const endMin = parseTimeHmToMinutes(nextEnd);
    if (startMin === null || endMin === null || endMin <= startMin) {
      res.status(400).json({
        error: 'Jam mulai & jam selesai wajib valid (HH:MM) dan jam selesai lebih besar dari jam mulai.',
      });
      return;
    }
    ev.startTime = nextStart;
    ev.endTime = nextEnd;

    if (typeof body.lokasi === 'string') {
      const l = body.lokasi.trim();
      if (l.length < 2 || l.length > 240) {
        res.status(400).json({ error: 'Lokasi acara wajib diisi (2–240 karakter).' });
        return;
      }
      ev.lokasi = l;
    }
    if (typeof body.description === 'string') {
      ev.description = body.description.trim().slice(0, 1000) || undefined;
    }
    if (typeof body.targetScope === 'string') {
      const sc = body.targetScope.trim() as EventTargetScope;
      if (!['semua', 'kecamatan', 'kelurahan', 'perorangan'].includes(sc)) {
        res.status(400).json({ error: 'Cakupan target tidak valid.' });
        return;
      }
      ev.targetScope = sc;
      if (sc === 'kelurahan') {
        const rawKel = typeof body.targetKelurahan === 'string' ? body.targetKelurahan.trim() : '';
        if (rawKel && rawKel !== 'Semua Kelurahan') {
          if (!KELURAHAN_LIST.includes(rawKel as Kelurahan)) {
            res.status(400).json({ error: 'Kelurahan tujuan tidak valid.' });
            return;
          }
          ev.targetKelurahan = rawKel as Kelurahan;
        } else {
          ev.targetKelurahan = undefined;
        }
        ev.targetUserIds = undefined;
      } else if (sc === 'perorangan') {
        const rawIds = Array.isArray(body.targetUserIds)
          ? Array.from(new Set(body.targetUserIds.map((id) => String(id).trim()).filter(Boolean)))
          : [];
        const validIds = rawIds.filter((id) =>
          db.users.some((u) => u.id === id && u.role === 'anggota' && (u.status || 'Aktif') === 'Aktif')
        );
        if (validIds.length === 0) {
          res.status(400).json({ error: 'Pilih minimal 1 anggota aktif untuk penugasan perorangan.' });
          return;
        }
        ev.targetUserIds = validIds;
        ev.targetKelurahan = undefined;
      } else {
        ev.targetKelurahan = undefined;
        ev.targetUserIds = undefined;
      }
    }
    const prevStatus = ev.status;
    if (
      body.status === 'Aktif' ||
      body.status === 'Selesai' ||
      body.status === 'Dibatalkan'
    ) {
      ev.status = body.status;
    }
    ev.updatedAt = new Date().toISOString();

    const statusAction =
      prevStatus !== ev.status && ev.status === 'Aktif'
        ? `Mulai Penugasan ${ev.eventType}`
        : prevStatus !== ev.status && ev.status === 'Selesai'
          ? `Akhiri Penugasan ${ev.eventType}`
          : `Perbarui Penugasan ${ev.eventType}`;

    recordAuditLog(user, {
      action: statusAction,
      category: 'sistem',
      targetId: ev.id,
      targetLabel: ev.title,
      details: `Status: ${prevStatus} → ${ev.status} · ${ev.tanggal} ${ev.startTime}–${ev.endTime} WIB · Target: ${buildEventScopeLabel(ev)}.`,
    });

    saveDatabase();
    broadcastEventChanged(ev);

    res.json({ event: ev });
  });

  app.delete('/api/events/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Admin Kecamatan (Super Admin) yang berwenang menghapus penugasan acara.',
      });
      return;
    }

    const list = db.specialEvents || [];
    const idx = list.findIndex((e) => e.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Penugasan acara tidak ditemukan.' });
      return;
    }

    const removed = list[idx];
    const affectedTargets = getTargetedUsersForEvent(removed);
    list.splice(idx, 1);
    db.specialEvents = list;
    db.eventAttendances = (db.eventAttendances || []).filter((a) => a.eventId !== removed.id);

    recordAuditLog(user, {
      action: `Hapus Penugasan ${removed.eventType}`,
      category: 'sistem',
      targetId: removed.id,
      targetLabel: removed.title,
      details: `Menghapus acara ${removed.title} (${removed.tanggal} ${removed.startTime}–${removed.endTime} WIB).`,
    });

    saveDatabase();
    broadcastEventChanged(removed, { deleted: true }, affectedTargets);

    res.json({ deleted: true, id: removed.id });
  });

  app.post('/api/events/:id/check-in', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({ error: 'Absensi acara hanya dapat dilakukan oleh akun Anggota Linmas.' });
      return;
    }

    const ev = (db.specialEvents || []).find((e) => e.id === req.params.id);
    if (!ev) {
      res.status(404).json({ error: 'Penugasan acara tidak ditemukan.' });
      return;
    }
    if (ev.status !== 'Aktif') {
      res.status(400).json({ error: `Acara ini berstatus ${ev.status} sehingga tidak menerima absensi.` });
      return;
    }
    if (!isUserTargetedByEvent(user, ev)) {
      res.status(403).json({
        error: 'Anda tidak termasuk dalam daftar anggota yang ditetapkan untuk acara ini.',
      });
      return;
    }
    if (getApprovedLeaveForUserToday(user.id)) {
      res.status(403).json({
        error: 'Anda sedang dalam status Izin yang disetujui Admin untuk hari ini.',
      });
      return;
    }

    const todayWib = getTodayWibIsoDate();
    if (ev.tanggal !== todayWib) {
      res.status(400).json({
        error: `Absen acara hanya dapat dilakukan pada tanggal pelaksanaan (${ev.tanggal} WIB). Hari ini ${todayWib} WIB.`,
      });
      return;
    }

    const wib = getServerWibDateParts();
    const nowMin = wib.hour * 60 + wib.minute;
    const startMin = parseTimeHmToMinutes(ev.startTime) ?? 0;
    const endMin = parseTimeHmToMinutes(ev.endTime) ?? 23 * 60 + 59;
    const openMin = Math.max(0, startMin - 60);

    if (nowMin < openMin) {
      res.status(400).json({
        error: `Absen acara dibuka 60 menit sebelum acara dimulai (mulai pukul ${formatMinutesToHm(openMin)} WIB).`,
      });
      return;
    }
    if (nowMin > endMin) {
      res.status(400).json({
        error: `Waktu absensi acara telah berakhir pada pukul ${ev.endTime} WIB.`,
      });
      return;
    }

    const existing = (db.eventAttendances || []).find(
      (a) => a.eventId === ev.id && a.userId === user.id
    );
    if (existing) {
      res.status(409).json({
        error: `Anda sudah tercatat hadir pada acara ini pukul ${existing.jamMasukWib} WIB.`,
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const imgCheck = sanitizeImageUrl(body.fotoUrl);
    if (!imgCheck.valid || !imgCheck.value) {
      res.status(400).json({
        error: 'Foto bukti kehadiran acara wajib dilampirkan (format gambar JPG/PNG/WebP valid).',
      });
      return;
    }

    const faceSettings = normalizeFaceVerificationSettings(db.faceVerificationSettings);
    const reqMetode: 'face' | 'manual' =
      body.metodeVerifikasi === 'face' ? 'face' : 'manual';
    if (reqMetode === 'manual' && faceSettings.allowFaceAttendance && !faceSettings.allowManualFallback) {
      res.status(403).json({
        error: 'Absensi acara wajib menggunakan Verifikasi Wajah.',
      });
      return;
    }
    let eventSimPct: number | undefined;
    let eventLivePct: number | undefined;
    let eventAntiPct: number | undefined;
    if (reqMetode === 'face') {
      const challengeCheck = consumeFaceScanChallenge(
        body.faceChallengeToken,
        user.id,
        'clock_in'
      );
      if (!challengeCheck.ok) {
        res.status(403).json({
          error:
            challengeCheck.error ||
            'Sesi verifikasi wajah tidak valid atau sudah kedaluwarsa. Ulangi pemindaian wajah.',
        });
        return;
      }
      const embCheck = verifyLiveFaceEmbeddingOnServer(body.liveEmbedding, user.faceEmbeddings);
      if (!embCheck.valid) {
        res.status(embCheck.exactReplay ? 403 : 400).json({
          error: embCheck.error || 'Verifikasi wajah gagal. Ulangi pemindaian.',
        });
        return;
      }
      eventSimPct = embCheck.similarityPct;
      const toPct = (v: unknown) => {
        const n = typeof v === 'number' ? v : Number(v);
        return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 10) / 10 : undefined;
      };
      eventLivePct = toPct(body.skor_liveness);
      eventAntiPct = toPct(body.skor_antispoof);
    }

    const catatan =
      typeof body.catatan === 'string' ? body.catatan.trim().slice(0, 500) : undefined;
    const latRaw = typeof body.latitude === 'number' ? body.latitude : Number(body.latitude);
    const lngRaw = typeof body.longitude === 'number' ? body.longitude : Number(body.longitude);
    const hasValidCoords =
      Number.isFinite(latRaw) &&
      Number.isFinite(lngRaw) &&
      latRaw >= -90 &&
      latRaw <= 90 &&
      lngRaw >= -180 &&
      lngRaw <= 180 &&
      (latRaw !== 0 || lngRaw !== 0);

    if (!hasValidCoords) {
      res.status(400).json({
        error:
          'Titik koordinat lokasi (GPS) wajib disertakan untuk absensi acara. Aktifkan izin lokasi perangkat Anda lalu coba lagi.',
      });
      return;
    }

    const telatMenit = nowMin > startMin ? nowMin - startMin : 0;
    const ketepatan: 'Tepat Waktu' | 'Telat' = telatMenit > 0 ? 'Telat' : 'Tepat Waktu';
    const jamMasukWib = `${String(wib.hour).padStart(2, '0')}:${String(wib.minute).padStart(2, '0')}`;
    const nowIso = new Date().toISOString();

    const record: SpecialEventAttendance = {
      id: `eva-${crypto.randomUUID().slice(0, 10)}`,
      eventId: ev.id,
      userId: user.id,
      namaAnggota: user.namaLengkap,
      unitTugas: (user.unitTugas || user.kelurahan || 'Satgas Linmas Kecamatan') as UnitAbsensi,
      kelurahan: user.kelurahan,
      tanggal: todayWib,
      waktuMasuk: nowIso,
      jamMasukWib,
      ketepatan,
      telatMenit,
      fotoUrl: imgCheck.value,
      catatan: catatan || undefined,
      latitude: hasValidCoords ? latRaw : undefined,
      longitude: hasValidCoords ? lngRaw : undefined,
      metodeVerifikasi: reqMetode,
      skorKemiripan: eventSimPct,
      skorLiveness: eventLivePct,
      skorAntispoof: eventAntiPct,
      status: 'Hadir',
    };

    if (!Array.isArray(db.eventAttendances)) db.eventAttendances = [];
    db.eventAttendances.unshift(record);

    // Notify Super Admins about event check-in
    db.users
      .filter((u) => u.role === 'super_admin' && (u.status || 'Aktif') === 'Aktif')
      .forEach((admin) => {
        const notif: ReportNotification = {
          id: `notif-${crypto.randomUUID().slice(0, 8)}`,
          userId: admin.id,
          reportId: ev.id,
          ticketNumber: 'ACARA',
          judul: `${ev.eventType}: ${ev.title}`,
          tahap: 'Tindak Lanjut',
          message: `${user.namaLengkap} (${record.unitTugas}) telah absen hadir acara pukul ${jamMasukWib} WIB (${ketepatan}) beserta foto bukti.`,
          actorName: user.namaLengkap,
          type: 'event',
          read: false,
          createdAt: nowIso,
        };
        db.notifications.unshift(notif);
        broadcastToUser(admin.id, { type: 'notification:created', payload: notif });
      });

    saveDatabase();
    broadcastEventChanged(ev);

    const tgEvCfg = getEffectiveTelegramConfig();
    if (tgEvCfg.enabled && tgEvCfg.notifyAttendance) {
      const evButtons =
        typeof record.latitude === 'number' && typeof record.longitude === 'number'
          ? [[{ text: '📍 Lihat Lokasi Absen', url: `https://maps.google.com/?q=${record.latitude},${record.longitude}` }]]
          : undefined;
      void sendTelegramAlert(
        [
          `🎉 ABSEN ${ev.eventType.toUpperCase()} — LAPOR SiMandja`,
          `Acara: ${ev.title}`,
          `Nama: ${user.namaLengkap} (${record.unitTugas})`,
          `Jam: ${jamMasukWib} WIB · ${ketepatan}`,
        ].join('\n'),
        { buttons: evButtons }
      );
    }

    res.status(201).json({
      attendance: record,
      dutyStatus: getAnggotaDutyStatus(user.id),
    });
  });

  app.post('/api/events/:id/check-out', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({ error: 'Absen selesai acara hanya dapat dilakukan oleh akun Anggota Linmas.' });
      return;
    }

    const ev = (db.specialEvents || []).find((e) => e.id === req.params.id);
    if (!ev) {
      res.status(404).json({ error: 'Penugasan acara tidak ditemukan.' });
      return;
    }

    const rec = (db.eventAttendances || []).find(
      (a) => a.eventId === ev.id && a.userId === user.id
    );
    if (!rec) {
      res.status(404).json({ error: 'Anda belum melakukan absen hadir pada acara ini.' });
      return;
    }
    if (rec.status === 'Selesai') {
      res.status(409).json({
        error: `Anda sudah menyelesaikan absen acara pukul ${rec.jamKeluarWib || ''} WIB.`,
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const faceSettings = normalizeFaceVerificationSettings(db.faceVerificationSettings);
    const reqMetode: 'face' | 'manual' =
      body.metodeVerifikasi === 'face' ? 'face' : 'manual';
    if (reqMetode === 'manual' && faceSettings.allowFaceAttendance && !faceSettings.allowManualFallback) {
      res.status(403).json({
        error: 'Absen selesai acara wajib menggunakan Verifikasi Wajah.',
      });
      return;
    }
    if (reqMetode === 'face') {
      const challengeCheck = consumeFaceScanChallenge(
        body.faceChallengeToken,
        user.id,
        'clock_out'
      );
      if (!challengeCheck.ok) {
        res.status(403).json({
          error:
            challengeCheck.error ||
            'Sesi verifikasi wajah tidak valid atau sudah kedaluwarsa. Ulangi pemindaian wajah.',
        });
        return;
      }
      const embCheck = verifyLiveFaceEmbeddingOnServer(body.liveEmbedding, user.faceEmbeddings);
      if (!embCheck.valid) {
        res.status(embCheck.exactReplay ? 403 : 400).json({
          error: embCheck.error || 'Verifikasi wajah gagal. Ulangi pemindaian.',
        });
        return;
      }
    }
    if (body.fotoPulangUrl !== undefined && body.fotoPulangUrl !== null && body.fotoPulangUrl !== '') {
      const imgCheck = sanitizeImageUrl(body.fotoPulangUrl);
      if (!imgCheck.valid) {
        res.status(400).json({ error: 'Format foto bukti selesai acara tidak valid.' });
        return;
      }
      if (rec.fotoUrl && imgCheck.value === rec.fotoUrl) {
        res.status(400).json({
          error: 'Foto selesai acara tidak boleh menggunakan foto yang sama dengan foto absen hadir.',
        });
        return;
      }
      rec.fotoPulangUrl = imgCheck.value;
    }
    if (typeof body.catatan === 'string' && body.catatan.trim()) {
      const extra = body.catatan.trim().slice(0, 300);
      rec.catatan = rec.catatan ? `${rec.catatan} · Selesai: ${extra}` : extra;
    }

    const wib = getServerWibDateParts();
    rec.waktuKeluar = new Date().toISOString();
    rec.jamKeluarWib = `${String(wib.hour).padStart(2, '0')}:${String(wib.minute).padStart(2, '0')}`;
    rec.status = 'Selesai';

    saveDatabase();
    broadcastEventChanged(ev);

    res.json({
      attendance: rec,
      dutyStatus: getAnggotaDutyStatus(user.id),
    });
  });

  // Free OSM Geocoding Proxy (Nominatim + Photon fallback, 10 min cache)
  // Proxied server-side to comply with strict connect-src 'self' CSP and Nominatim User-Agent policy.
  const geocodeCache = new Map<
    string,
    { expiresAt: number; results: Array<{ place_id: number; display_name: string; lat: string; lon: string }> }
  >();
  app.get('/api/geocode/search', async (req, res) => {
    const rawQ = String(req.query.q ?? '').trim();
    if (rawQ.length < 2) {
      res.status(400).json({ error: 'Ketik minimal 2 karakter nama jalan atau lokasi.', results: [] });
      return;
    }
    const queryText = /bandung|mandalajati/i.test(rawQ) ? rawQ : `${rawQ}, Bandung`;
    const cacheKey = queryText.toLowerCase();
    const cached = geocodeCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({ results: cached.results, cached: true });
      return;
    }

    const saveCache = (
      results: Array<{ place_id: number; display_name: string; lat: string; lon: string }>
    ) => {
      if (geocodeCache.size > 300) {
        const firstKey = geocodeCache.keys().next().value;
        if (firstKey) geocodeCache.delete(firstKey);
      }
      geocodeCache.set(cacheKey, {
        expiresAt: Date.now() + 10 * 60 * 1000,
        results,
      });
    };

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      try {
        const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=id&q=${encodeURIComponent(
          queryText
        )}`;
        const nomRes = await fetch(nomUrl, {
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
            'User-Agent': 'LAPOR-SiMandja-Mandalajati/1.0 (https://github.com/arvibahagia/MandjaFinal)',
          },
        });
        if (nomRes.ok) {
          const data = (await nomRes.json()) as Array<{
            place_id?: number;
            display_name?: string;
            lat?: string;
            lon?: string;
          }>;
          const mapped = (Array.isArray(data) ? data : [])
            .filter((item) => item && item.display_name && item.lat && item.lon)
            .map((item, idx) => ({
              place_id: Number(item.place_id) || idx + 1,
              display_name: String(item.display_name),
              lat: String(item.lat),
              lon: String(item.lon),
            }));
          if (mapped.length > 0) {
            saveCache(mapped);
            res.json({ results: mapped, source: 'nominatim' });
            return;
          }
        }
      } finally {
        clearTimeout(timeout);
      }
    } catch {
      // Fallback cleanly to Photon (free OSM-based geocoder)
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      try {
        const photonUrl = `https://photon.komoot.io/api/?limit=5&q=${encodeURIComponent(queryText)}`;
        const phRes = await fetch(photonUrl, {
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
            'User-Agent': 'LAPOR-SiMandja-Mandalajati/1.0',
          },
        });
        if (phRes.ok) {
          const data = (await phRes.json()) as {
            features?: Array<{
              geometry?: { coordinates?: [number, number] };
              properties?: {
                osm_id?: number;
                name?: string;
                street?: string;
                city?: string;
                state?: string;
                country?: string;
              };
            }>;
          };
          const mapped = (Array.isArray(data?.features) ? data.features : [])
            .filter(
              (f) =>
                Array.isArray(f?.geometry?.coordinates) &&
                f.geometry.coordinates.length >= 2
            )
            .map((f, idx) => {
              const [lon, lat] = f.geometry!.coordinates!;
              const p = f.properties || {};
              const label = [p.name, p.street, p.city, p.state, p.country]
                .filter(Boolean)
                .join(', ');
              return {
                place_id: Number(p.osm_id) || idx + 1,
                display_name: label || `${lat}, ${lon}`,
                lat: String(lat),
                lon: String(lon),
              };
            });
          if (mapped.length > 0) {
            saveCache(mapped);
          }
          res.json({ results: mapped, source: 'photon' });
          return;
        }
      } finally {
        clearTimeout(timeout);
      }
    } catch {
      // Return graceful empty response (do NOT trigger 502/503 maintenance gate)
    }

    res.json({
      results: [],
      error: 'Layanan pencarian alamat sedang sibuk. Anda tetap dapat mengetuk peta secara langsung.',
    });
  });

  // =========================================================================
  // 1. PENGAJUAN KOREKSI / SANGGAH ABSENSI
  // =========================================================================
  app.get('/api/attendance-corrections', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['anggota', 'admin_kelurahan', 'super_admin'].includes(user.role)) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    let items = (db.attendanceCorrections || [])
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    if (user.role === 'anggota') {
      items = items.filter((x) => x.userId === user.id);
    } else if (user.role === 'admin_kelurahan') {
      items = user.kelurahan ? items.filter((x) => (x.kelurahan || x.unitTugas) === user.kelurahan) : [];
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ items });
  });

  app.post('/api/attendance-corrections', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({ error: 'Pengajuan koreksi absensi khusus akun Anggota.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const tanggal = String(body.tanggal || '').trim();
    const shiftRaw = String(body.shift || 'Pagi').trim();
    const shift: 'Pagi' | 'Malam' | 'Non Shift' =
      shiftRaw === 'Malam' ? 'Malam' : shiftRaw === 'Non Shift' ? 'Non Shift' : 'Pagi';
    const jamMasukBaru = String(body.jamMasukBaru || '').trim();
    const jamKeluarBaru = String(body.jamKeluarBaru || '').trim();
    const alasan = String(body.alasan || '').trim().slice(0, 500);
    const attendanceId = typeof body.attendanceId === 'string' && body.attendanceId.trim() ? body.attendanceId.trim() : undefined;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      res.status(400).json({ error: 'Tanggal koreksi tidak valid (format YYYY-MM-DD).' });
      return;
    }
    if (!jamMasukBaru && !jamKeluarBaru) {
      res.status(400).json({ error: 'Isi minimal Jam Masuk atau Jam Pulang yang ingin dikoreksi.' });
      return;
    }
    if (alasan.length < 5) {
      res.status(400).json({ error: 'Alasan koreksi minimal 5 karakter.' });
      return;
    }
    let buktiUrl: string | undefined;
    if (body.buktiUrl) {
      const checked = sanitizeImageUrl(body.buktiUrl);
      if (!checked.valid) {
        res.status(400).json({ error: 'Format foto bukti tidak valid.' });
        return;
      }
      buktiUrl = checked.value;
    }

    const unitTugas: UnitAbsensi = user.unitTugas || user.kelurahan || 'Satgas Linmas Kecamatan';
    const kelurahan = KELURAHAN_LIST.includes(unitTugas as Kelurahan) ? (unitTugas as Kelurahan) : user.kelurahan;
    const item = {
      id: `cor-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      namaAnggota: user.namaLengkap,
      unitTugas,
      kelurahan,
      attendanceId,
      tanggal,
      shift,
      jamMasukBaru: /^\d{2}:\d{2}$/.test(jamMasukBaru) ? jamMasukBaru : undefined,
      jamKeluarBaru: /^\d{2}:\d{2}$/.test(jamKeluarBaru) ? jamKeluarBaru : undefined,
      alasan,
      buktiUrl,
      status: 'Menunggu' as const,
      createdAt: new Date().toISOString(),
    };
    if (!Array.isArray(db.attendanceCorrections)) db.attendanceCorrections = [];
    db.attendanceCorrections.unshift(item);

    // Scoped notification: kelurahan -> matching admin_kelurahan; kecamatan -> super_admin
    const recipients = kelurahan
      ? db.users.filter((u) => u.role === 'admin_kelurahan' && u.kelurahan === kelurahan && (u.status || 'Aktif') === 'Aktif')
      : db.users.filter((u) => u.role === 'super_admin' && (u.status || 'Aktif') === 'Aktif');
    const notifs: ReportNotification[] = recipients.map((r) => {
      const nf: ReportNotification = {
        id: `notif-cor-${item.id}-${r.id}`,
        reportId: '',
        ticketNumber: 'KOREKSI',
        userId: r.id,
        type: 'event',
        tahap: 'Proses Verifikasi',
        judul: `Pengajuan Koreksi Absensi · ${user.namaLengkap}`,
        message: `${user.namaLengkap} (${unitTugas}) mengajukan koreksi absensi tanggal ${tanggal} (${alasan.slice(0, 120)}).`,
        actorName: user.namaLengkap,
        createdAt: new Date().toISOString(),
        read: false,
      };
      db.notifications.unshift(nf);
      return nf;
    });

    saveDatabase();
    for (const nf of notifs) broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
    res.status(201).json({ item });
  });

  app.delete('/api/attendance-corrections/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const idx = (db.attendanceCorrections || []).findIndex((x) => x.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pengajuan koreksi tidak ditemukan.' });
      return;
    }
    const target = db.attendanceCorrections![idx];
    if (user.role === 'anggota') {
      if (target.userId !== user.id) {
        res.status(403).json({ error: 'Anda hanya dapat membatalkan pengajuan milik sendiri.' });
        return;
      }
      if (target.status !== 'Menunggu') {
        res.status(400).json({ error: 'Hanya pengajuan berstatus Menunggu yang dapat dibatalkan.' });
        return;
      }
    } else if (user.role === 'admin_kelurahan') {
      if ((target.kelurahan || target.unitTugas) !== user.kelurahan) {
        res.status(403).json({ error: 'Anda hanya dapat menghapus data kelurahan Anda.' });
        return;
      }
    } else if (user.role !== 'super_admin') {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    db.attendanceCorrections!.splice(idx, 1);
    saveDatabase();
    res.json({ ok: true });
  });

  app.patch('/api/attendance-corrections/:id/review', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['admin_kelurahan', 'super_admin'].includes(user.role)) {
      res.status(403).json({ error: 'Hanya Admin yang dapat meninjau koreksi absensi.' });
      return;
    }
    const item = (db.attendanceCorrections || []).find((x) => x.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Pengajuan koreksi tidak ditemukan.' });
      return;
    }
    if (item.status !== 'Menunggu') {
      res.status(409).json({ error: 'Pengajuan koreksi ini sudah diproses.' });
      return;
    }
    const isKelurahan = Boolean(item.kelurahan);
    if (isKelurahan && user.role === 'super_admin') {
      res.status(403).json({ error: 'Koreksi absensi anggota kelurahan hanya dapat diputuskan oleh Admin Kelurahan terkait (Super Admin mode baca saja).' });
      return;
    }
    if (user.role === 'admin_kelurahan' && item.kelurahan !== user.kelurahan) {
      res.status(403).json({ error: 'Anda hanya dapat meninjau koreksi anggota kelurahan Anda.' });
      return;
    }
    const decision = String((req.body || {}).status || '').trim();
    if (decision !== 'Disetujui' && decision !== 'Ditolak') {
      res.status(400).json({ error: 'Status keputusan harus Disetujui atau Ditolak.' });
      return;
    }
    const catatanAdmin = String((req.body || {}).catatanAdmin || '').trim().slice(0, 300);
    item.status = decision;
    item.catatanAdmin = catatanAdmin || undefined;
    item.reviewedById = user.id;
    item.reviewedByName = user.namaLengkap;
    item.reviewedAt = new Date().toISOString();

    if (decision === 'Disetujui') {
      const toWibIso = (dateStr: string, hm: string) => new Date(`${dateStr}T${hm}:00+07:00`).toISOString();
      let att =
        (item.attendanceId ? db.attendance.find((a) => a.id === item.attendanceId) : undefined) ||
        db.attendance.find((a) => a.userId === item.userId && a.tanggal === item.tanggal);
      if (att) {
        if (item.jamMasukBaru) {
          att.waktuMasuk = toWibIso(item.tanggal, item.jamMasukBaru);
          att.jamMasukWib = item.jamMasukBaru;
        }
        if (item.jamKeluarBaru) {
          att.waktuKeluar = toWibIso(item.tanggal, item.jamKeluarBaru);
          att.status = 'Selesai';
          att.metode_absen_pulang = 'manual';
        }
        const tag = `[Koreksi Disetujui oleh ${user.namaLengkap}: ${item.alasan.slice(0, 80)}]`;
        att.catatan = att.catatan ? `${att.catatan} · ${tag}` : tag;
      } else {
        const masukHm = item.jamMasukBaru || '07:00';
        const newAtt: AttendanceRecord = {
          id: `att-cor-${crypto.randomUUID().slice(0, 8)}`,
          userId: item.userId,
          namaAnggota: item.namaAnggota,
          unitTugas: item.unitTugas,
          kelurahan: item.kelurahan,
          shift: item.shift,
          jamShift: item.shift === 'Malam' ? '19:00–07:00' : item.shift === 'Non Shift' ? '08:00–16:00 (Fleksibel)' : '07:00–19:00',
          tanggal: item.tanggal,
          waktuMasuk: toWibIso(item.tanggal, masukHm),
          waktuKeluar: item.jamKeluarBaru ? toWibIso(item.tanggal, item.jamKeluarBaru) : undefined,
          jamMasukWib: masukHm,
          ketepatan: 'Tepat Waktu',
          telatMenit: 0,
          metode_absen: 'manual',
          metode_absen_pulang: item.jamKeluarBaru ? 'manual' : undefined,
          catatan: `[Koreksi Absensi Disetujui oleh ${user.namaLengkap}: ${item.alasan.slice(0, 120)}]`,
          status: item.jamKeluarBaru ? 'Selesai' : 'Bertugas',
        };
        db.attendance.unshift(newAtt);
        att = newAtt;
      }
      broadcastAttendanceScoped(att.unitTugas || att.kelurahan, att.userId);
    }

    const nf: ReportNotification = {
      id: `notif-cor-rev-${item.id}`,
      reportId: '',
      ticketNumber: 'KOREKSI',
      userId: item.userId,
      type: 'event',
      tahap: decision === 'Disetujui' ? 'Selesai' : 'Tindak Lanjut',
      judul: `Koreksi Absensi ${decision}`,
      message: `Pengajuan koreksi absensi tanggal ${item.tanggal} Anda telah ${decision.toLowerCase()} oleh ${user.namaLengkap}${catatanAdmin ? `: ${catatanAdmin}` : '.'}`,
      actorName: user.namaLengkap,
      createdAt: new Date().toISOString(),
      read: false,
    };
    db.notifications.unshift(nf);
    saveDatabase();
    broadcastToUser(item.userId, { type: 'notification:created', payload: nf });
    res.json({ item });
  });

  // =========================================================================
  // 2. TUKAR SHIFT / GANTI PIKET (SHIFT SWAP)
  // =========================================================================
  app.get('/api/shift-swaps/peers', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    const myUnit = user.unitTugas || user.kelurahan || 'Satgas Linmas Kecamatan';
    const peers = db.users
      .filter((u) => {
        if (u.id === user.id || u.role !== 'anggota' || (u.status || 'Aktif') !== 'Aktif') return false;
        const uUnit = u.unitTugas || u.kelurahan || 'Satgas Linmas Kecamatan';
        return uUnit === myUnit;
      })
      .map((u) => ({
        id: u.id,
        namaLengkap: u.namaLengkap,
        unitTugas: u.unitTugas || u.kelurahan || 'Satgas Linmas Kecamatan',
        kelurahan: u.kelurahan,
      }));
    res.json({ peers });
  });

  app.get('/api/shift-swaps', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['anggota', 'admin_kelurahan', 'super_admin'].includes(user.role)) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    let items = (db.shiftSwapRequests || [])
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    if (user.role === 'anggota') {
      items = items.filter((x) => x.requesterId === user.id || x.targetUserId === user.id);
    } else if (user.role === 'admin_kelurahan') {
      items = user.kelurahan ? items.filter((x) => (x.kelurahan || x.unitTugas) === user.kelurahan) : [];
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ items });
  });

  app.post('/api/shift-swaps', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({ error: 'Pengajuan tukar shift khusus akun Anggota.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const targetUserId = String(body.targetUserId || '').trim();
    const tanggal = String(body.tanggal || '').trim();
    const alasan = String(body.alasan || '').trim().slice(0, 400);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      res.status(400).json({ error: 'Tanggal tukar shift tidak valid.' });
      return;
    }
    if (!targetUserId || targetUserId === user.id) {
      res.status(400).json({ error: 'Pilih rekan piket yang valid.' });
      return;
    }
    if (alasan.length < 5) {
      res.status(400).json({ error: 'Alasan tukar shift minimal 5 karakter.' });
      return;
    }
    const peer = db.users.find((u) => u.id === targetUserId && u.role === 'anggota' && (u.status || 'Aktif') === 'Aktif');
    if (!peer) {
      res.status(404).json({ error: 'Rekan piket tidak ditemukan.' });
      return;
    }
    const myUnit: UnitAbsensi = user.unitTugas || user.kelurahan || 'Satgas Linmas Kecamatan';
    const peerUnit: UnitAbsensi = peer.unitTugas || peer.kelurahan || 'Satgas Linmas Kecamatan';
    if (myUnit !== peerUnit) {
      res.status(400).json({ error: 'Tukar shift hanya dapat dilakukan antar anggota dalam unit/kelurahan yang sama.' });
      return;
    }
    const kelurahan = KELURAHAN_LIST.includes(myUnit as Kelurahan) ? (myUnit as Kelurahan) : user.kelurahan;
    const item = {
      id: `swp-${crypto.randomUUID().slice(0, 8)}`,
      requesterId: user.id,
      requesterName: user.namaLengkap,
      targetUserId: peer.id,
      targetUserName: peer.namaLengkap,
      unitTugas: myUnit,
      kelurahan,
      tanggal,
      requesterShift: typeof body.requesterShift === 'string' ? body.requesterShift.trim().slice(0, 20) : undefined,
      targetShift: typeof body.targetShift === 'string' ? body.targetShift.trim().slice(0, 20) : undefined,
      alasan,
      status: 'Menunggu Rekan' as const,
      createdAt: new Date().toISOString(),
    };
    if (!Array.isArray(db.shiftSwapRequests)) db.shiftSwapRequests = [];
    db.shiftSwapRequests.unshift(item);

    const nf: ReportNotification = {
      id: `notif-swp-peer-${item.id}`,
      reportId: '',
      ticketNumber: 'TUKAR SHIFT',
      userId: peer.id,
      type: 'event',
      tahap: 'Proses Verifikasi',
      judul: `Permintaan Tukar Shift · ${user.namaLengkap}`,
      message: `${user.namaLengkap} mengajak tukar jadwal piket pada tanggal ${tanggal} (${alasan.slice(0, 120)}).`,
      actorName: user.namaLengkap,
      createdAt: new Date().toISOString(),
      read: false,
    };
    db.notifications.unshift(nf);
    saveDatabase();
    broadcastToUser(peer.id, { type: 'notification:created', payload: nf });
    res.status(201).json({ item });
  });

  app.delete('/api/shift-swaps/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const idx = (db.shiftSwapRequests || []).findIndex((x) => x.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pengajuan tukar shift tidak ditemukan.' });
      return;
    }
    const target = db.shiftSwapRequests![idx];
    if (user.role === 'anggota') {
      if (target.requesterId !== user.id) {
        res.status(403).json({ error: 'Anda hanya dapat membatalkan pengajuan milik sendiri.' });
        return;
      }
      if (!['Menunggu Rekan', 'Menunggu Admin'].includes(target.status)) {
        res.status(400).json({ error: 'Pengajuan yang sudah diputuskan tidak dapat dibatalkan.' });
        return;
      }
    } else if (user.role === 'admin_kelurahan') {
      if ((target.kelurahan || target.unitTugas) !== user.kelurahan) {
        res.status(403).json({ error: 'Anda hanya dapat menghapus data kelurahan Anda.' });
        return;
      }
    } else if (user.role !== 'super_admin') {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    db.shiftSwapRequests!.splice(idx, 1);
    saveDatabase();
    res.json({ ok: true });
  });

  app.patch('/api/shift-swaps/:id/peer', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const item = (db.shiftSwapRequests || []).find((x) => x.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Pengajuan tukar shift tidak ditemukan.' });
      return;
    }
    if (item.targetUserId !== user.id) {
      res.status(403).json({ error: 'Hanya rekan tujuan yang dapat merespons permintaan ini.' });
      return;
    }
    if (item.status !== 'Menunggu Rekan') {
      res.status(409).json({ error: 'Permintaan ini sudah direspons.' });
      return;
    }
    const accept = Boolean((req.body || {}).accept);
    item.peerRespondedAt = new Date().toISOString();
    item.status = accept ? 'Menunggu Admin' : 'Ditolak';

    const notifs: ReportNotification[] = [];
    const reqNf: ReportNotification = {
      id: `notif-swp-resp-${item.id}`,
      reportId: '',
      ticketNumber: 'TUKAR SHIFT',
      userId: item.requesterId,
      type: 'event',
      tahap: accept ? 'Proses Verifikasi' : 'Tindak Lanjut',
      judul: accept ? `Rekan Setuju Tukar Shift (${item.tanggal})` : `Rekan Menolak Tukar Shift (${item.tanggal})`,
      message: accept
        ? `${user.namaLengkap} menyetujui tukar shift tanggal ${item.tanggal}. Menunggu persetujuan Admin.`
        : `${user.namaLengkap} menolak permintaan tukar shift tanggal ${item.tanggal}.`,
      actorName: user.namaLengkap,
      createdAt: new Date().toISOString(),
      read: false,
    };
    db.notifications.unshift(reqNf);
    notifs.push(reqNf);

    if (accept) {
      const admins = item.kelurahan
        ? db.users.filter((u) => u.role === 'admin_kelurahan' && u.kelurahan === item.kelurahan && (u.status || 'Aktif') === 'Aktif')
        : db.users.filter((u) => u.role === 'super_admin' && (u.status || 'Aktif') === 'Aktif');
      for (const adm of admins) {
        const admNf: ReportNotification = {
          id: `notif-swp-adm-${item.id}-${adm.id}`,
          reportId: '',
          ticketNumber: 'TUKAR SHIFT',
          userId: adm.id,
          type: 'event',
          tahap: 'Proses Verifikasi',
          judul: `Tukar Shift Siap Disetujui (${item.tanggal})`,
          message: `${item.requesterName} & ${item.targetUserName} sepakat tukar shift tanggal ${item.tanggal}. Silakan setujui atau tolak.`,
          actorName: user.namaLengkap,
          createdAt: new Date().toISOString(),
          read: false,
        };
        db.notifications.unshift(admNf);
        notifs.push(admNf);
      }
    }

    saveDatabase();
    for (const nf of notifs) broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
    res.json({ item });
  });

  app.patch('/api/shift-swaps/:id/review', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['admin_kelurahan', 'super_admin'].includes(user.role)) {
      res.status(403).json({ error: 'Hanya Admin yang dapat memutuskan tukar shift.' });
      return;
    }
    const item = (db.shiftSwapRequests || []).find((x) => x.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Pengajuan tukar shift tidak ditemukan.' });
      return;
    }
    if (item.status !== 'Menunggu Admin') {
      res.status(409).json({ error: 'Pengajuan ini belum disetujui rekan atau sudah selesai diproses.' });
      return;
    }
    if (item.kelurahan && user.role === 'super_admin') {
      res.status(403).json({ error: 'Tukar shift kelurahan hanya diputuskan oleh Admin Kelurahan terkait (Super Admin baca saja).' });
      return;
    }
    if (user.role === 'admin_kelurahan' && item.kelurahan !== user.kelurahan) {
      res.status(403).json({ error: 'Anda hanya dapat memutuskan tukar shift di kelurahan Anda.' });
      return;
    }
    const decision = String((req.body || {}).status || '').trim();
    if (decision !== 'Disetujui' && decision !== 'Ditolak') {
      res.status(400).json({ error: 'Keputusan harus Disetujui atau Ditolak.' });
      return;
    }
    const adminNote = String((req.body || {}).adminNote || '').trim().slice(0, 300);
    item.status = decision;
    item.adminNote = adminNote || undefined;
    item.reviewedById = user.id;
    item.reviewedByName = user.namaLengkap;
    item.reviewedAt = new Date().toISOString();

    if (decision === 'Disetujui') {
      // Automatically swap shift codes in db.schedules for that date if both rows exist
      const [yStr, mStr, dStr] = item.tanggal.split('-');
      const year = Number(yStr);
      const month = Number(mStr);
      const dayIdx = Number(dStr) - 1;
      const sched = (db.schedules || []).find(
        (s) => s.unitTugas === item.unitTugas && s.year === year && s.month === month
      );
      if (sched && dayIdx >= 0 && dayIdx < 31) {
        const rowA = sched.members.find((r) => isSameServerScheduleName(r.nama, item.requesterName));
        const rowB = sched.members.find((r) => isSameServerScheduleName(r.nama, item.targetUserName));
        if (rowA && rowB && Array.isArray(rowA.days) && Array.isArray(rowB.days)) {
          const tmp = rowA.days[dayIdx];
          rowA.days[dayIdx] = rowB.days[dayIdx];
          rowB.days[dayIdx] = tmp;
          sched.updatedAt = new Date().toISOString();
        }
      }
    }

    const notifs: ReportNotification[] = [];
    for (const targetId of [item.requesterId, item.targetUserId]) {
      const nf: ReportNotification = {
        id: `notif-swp-final-${item.id}-${targetId}`,
        reportId: '',
        ticketNumber: 'TUKAR SHIFT',
        userId: targetId,
        type: 'event',
        tahap: decision === 'Disetujui' ? 'Selesai' : 'Tindak Lanjut',
        judul: `Tukar Shift ${decision} (${item.tanggal})`,
        message: `Tukar shift antara ${item.requesterName} dan ${item.targetUserName} tanggal ${item.tanggal} ${decision.toLowerCase()} oleh ${user.namaLengkap}${adminNote ? `: ${adminNote}` : '.'}`,
        actorName: user.namaLengkap,
        createdAt: new Date().toISOString(),
        read: false,
      };
      db.notifications.unshift(nf);
      notifs.push(nf);
    }

    saveDatabase();
    for (const nf of notifs) broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
    res.json({ item });
  });

  // =========================================================================
  // 3. LUPA PASSWORD / RESET PASSWORD MANDIRI
  // =========================================================================
  const resolveRequestAppBaseUrl = (req: express.Request): string => {
    const envRaw = String(process.env.APP_URL || process.env.SHARED_APP_URL || '')
      .trim()
      .replace(/\/+$/, '');
    if (/^https?:\/\//i.test(envRaw)) {
      try {
        return new URL(envRaw).origin;
      } catch {
        // fallback to request host
      }
    }
    const xfProtoRaw = req.headers['x-forwarded-proto'];
    const xfProto = Array.isArray(xfProtoRaw) ? xfProtoRaw[0] : String(xfProtoRaw || '');
    const proto = xfProto.split(',')[0].trim().toLowerCase() === 'https' ? 'https' : req.protocol || 'http';
    const xfHostRaw = req.headers['x-forwarded-host'];
    const xfHost = Array.isArray(xfHostRaw) ? xfHostRaw[0] : String(xfHostRaw || '');
    const host = (xfHost.split(',')[0] || req.headers.host || '').trim();
    if (host) {
      try {
        return new URL(`${proto}://${host}`).origin;
      } catch {
        // ignore invalid host
      }
    }
    return '';
  };

  const maskEmailAddress = (rawEmail: string): string => {
    const email = String(rawEmail || '').trim();
    const atIdx = email.indexOf('@');
    if (atIdx <= 0) return email;
    const local = email.slice(0, atIdx);
    const domain = email.slice(atIdx + 1);
    const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
    return `${visible}***@${domain}`;
  };

  app.post('/api/auth/forgot-password', async (req, res) => {
    const ip = getClientIp(req);
    const now = Date.now();
    const rate = forgotPasswordRateStore.get(ip);
    if (!rate || rate.resetAt <= now) {
      pruneStore(forgotPasswordRateStore);
      forgotPasswordRateStore.set(ip, { count: 1, resetAt: now + 30 * 60 * 1000 });
    } else {
      rate.count += 1;
      if (rate.count > 3) {
        res.status(429).json({
          error: 'Batas permintaan reset kata sandi tercapai (maks. 3 kali per 30 menit). Mohon tunggu lalu coba lagi.',
        });
        return;
      }
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const rawIdentifier =
      typeof body.identifier === 'string' && body.identifier.trim()
        ? body.identifier
        : typeof body.email === 'string'
          ? body.email
          : '';
    const identifier = rawIdentifier
      .trim()
      .toLowerCase()
      .replace(/^@(?=[^@]+$)/, '');
    if (!identifier || identifier.length > 254) {
      res.status(400).json({ error: 'Masukkan email atau username yang valid.' });
      return;
    }
    const turnstileCfg = getEffectiveTurnstileConfig();
    if (turnstileCfg.activeForPublic) {
      const rawToken = body.turnstileToken;
      const cleanToken = typeof rawToken === 'string' ? rawToken.trim() : '';
      if (!cleanToken) {
        res.status(400).json({
          error: 'Harap selesaikan verifikasi keamanan terlebih dahulu.',
          turnstileError: true,
        });
        return;
      }
      const tsCheck = await verifyTurnstileToken(cleanToken, ip);
      if (!tsCheck.ok) {
        res.status(400).json({
          error: tsCheck.error || 'Verifikasi keamanan gagal. Silakan coba lagi.',
          turnstileError: true,
        });
        return;
      }
    }
    const target = db.users.find(
      (u) =>
        (u.email || '').trim().toLowerCase() === identifier ||
        (u.username || '').trim().toLowerCase() === identifier
    );
    const rateKey = target ? `uid:${target.id}` : `id:${identifier}`;
    const emailRate = forgotPasswordEmailRateStore.get(rateKey);
    if (emailRate && emailRate.resetAt > now) {
      if (now - emailRate.lastAt < 60_000) {
        const waitSec = Math.max(1, Math.ceil((60_000 - (now - emailRate.lastAt)) / 1000));
        res.status(429).json({
          error: `Mohon tunggu ${waitSec} detik sebelum meminta tautan reset kata sandi kembali.`,
        });
        return;
      }
      if (emailRate.count >= 3) {
        res.status(429).json({
          error: 'Batas permintaan reset kata sandi untuk akun ini tercapai (maks. 3 kali per jam). Silakan coba lagi nanti.',
        });
        return;
      }
      emailRate.count += 1;
      emailRate.lastAt = now;
    } else {
      pruneStore(forgotPasswordEmailRateStore);
      forgotPasswordEmailRateStore.set(rateKey, { count: 1, lastAt: now, resetAt: now + 60 * 60 * 1000 });
    }
    if (target) {
      const rawToken = crypto.randomBytes(32).toString('base64url');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      if (!Array.isArray(db.passwordResetTokens)) db.passwordResetTokens = [];
      // Remove expired or old unused tokens for this user
      db.passwordResetTokens = db.passwordResetTokens.filter(
        (t) => t.userId !== target.id && new Date(t.expiresAt).getTime() > Date.now()
      );
      db.passwordResetTokens.unshift({
        id: `rst-${crypto.randomUUID().slice(0, 8)}`,
        userId: target.id,
        tokenHash,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        createdAt: new Date().toISOString(),
      });
      saveDatabase();

      const baseUrl = resolveRequestAppBaseUrl(req);
      const resetUrl = `${baseUrl}/reset-sandi?token=${encodeURIComponent(rawToken)}`;

      // Kirim tautan reset langsung ke Gmail/email pengguna jika SMTP aktif, fallback ke Telegram operasional bila belum aktif / gagal
      let emailSent = false;
      const smtpCfg = getEffectiveSmtpConfig();
      if (smtpCfg.configured && target.email) {
        const resetTpl = buildPasswordResetEmailTemplate({
          namaLengkap: target.namaLengkap,
          email: target.email,
          resetUrl,
        });
        const mailRes = await sendEmailViaSmtp({
          to: target.email,
          ...resetTpl,
        });
        emailSent = mailRes.ok;
      }

      if (!emailSent) {
        const tgCfg = getEffectiveTelegramConfig();
        if (tgCfg.enabled) {
          void sendTelegramAlert(
            [
              `🔐 PERMINTAAN RESET PASSWORD — LAPOR SiMandja`,
              `Nama: ${target.namaLengkap} (${target.role})`,
              `Username: ${target.username}`,
              `Email: ${target.email}`,
              `Tautan Reset (berlaku 30 menit): ${resetUrl}`,
            ].join('\n')
          );
        }
      }
    }
    res.json({
      ok: true,
      message:
        'Jika email atau username terdaftar, tautan untuk mengubah kata sandi telah dikirim ke Gmail/email akun tersebut. Silakan cek kotak masuk atau folder spam (berlaku 30 menit).',
    });
  });

  app.get('/api/auth/reset-password/verify', (req, res) => {
    const rawToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (!rawToken || rawToken.length < 16 || rawToken.length > 256) {
      res.status(400).json({
        ok: false,
        valid: false,
        error: 'Tautan reset kata sandi tidak valid atau sudah kedaluwarsa.',
      });
      return;
    }
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const rec = (db.passwordResetTokens || []).find(
      (t) =>
        t.tokenHash === tokenHash &&
        !t.usedAt &&
        new Date(t.expiresAt).getTime() > Date.now()
    );
    if (!rec) {
      res.status(400).json({
        ok: false,
        valid: false,
        error: 'Tautan reset kata sandi tidak valid, sudah digunakan, atau telah kedaluwarsa.',
      });
      return;
    }
    const target = db.users.find((u) => u.id === rec.userId);
    if (!target) {
      res.status(400).json({
        ok: false,
        valid: false,
        error: 'Akun terkait tautan ini tidak ditemukan.',
      });
      return;
    }
    res.json({
      ok: true,
      valid: true,
      username: target.username,
      maskedEmail: maskEmailAddress(target.email),
    });
  });

  app.post('/api/admin/users/:id/reset-code', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin' && actor.role !== 'cs') {
      res.status(403).json({ error: 'Hanya Super Admin atau CS yang dapat membuat kode reset password.' });
      return;
    }
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
      return;
    }
    if (actor.role === 'cs' && target.role === 'super_admin') {
      res.status(403).json({ error: 'CS tidak berwenang membuat kode reset untuk akun Super Admin.' });
      return;
    }
    const rawCode = String(crypto.randomInt(100000, 999999));
    const codeHash = crypto.createHash('sha256').update(rawCode).digest('hex');
    const tokenHash = crypto.createHash('sha256').update(`${target.id}:${rawCode}`).digest('hex');
    if (!Array.isArray(db.passwordResetTokens)) db.passwordResetTokens = [];
    db.passwordResetTokens = db.passwordResetTokens.filter(
      (t) => t.userId !== target.id && new Date(t.expiresAt).getTime() > Date.now()
    );
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    db.passwordResetTokens.unshift({
      id: `rst-${crypto.randomUUID().slice(0, 8)}`,
      userId: target.id,
      tokenHash,
      codeHash,
      expiresAt,
      createdAt: new Date().toISOString(),
      createdBy: actor.id,
    });
    recordAuditLog(actor, {
      action: 'Buat Kode Reset Password',
      category: 'akun',
      targetId: target.id,
      targetLabel: `${target.namaLengkap} (@${target.username})`,
      details: `Membuat kode reset password untuk akun @${target.username} (${target.role}).`,
    });
    saveDatabase();
    res.json({
      ok: true,
      email: target.email,
      code: rawCode,
      expiresAt,
    });
  });

  app.post('/api/admin/users/:id/send-reset-email', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'super_admin' && actor.role !== 'cs') {
      res.status(403).json({ error: 'Hanya Super Admin atau CS yang dapat mengirim tautan reset password.' });
      return;
    }
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
      return;
    }
    if (actor.role === 'cs' && target.role === 'super_admin') {
      res.status(403).json({ error: 'CS tidak berwenang mengirim tautan reset untuk akun Super Admin.' });
      return;
    }
    if (!target.email) {
      res.status(400).json({ error: 'Akun pengguna ini belum memiliki alamat email terdaftar.' });
      return;
    }

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    if (!Array.isArray(db.passwordResetTokens)) db.passwordResetTokens = [];
    db.passwordResetTokens = db.passwordResetTokens.filter(
      (t) => t.userId !== target.id && new Date(t.expiresAt).getTime() > Date.now()
    );
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    db.passwordResetTokens.unshift({
      id: `rst-${crypto.randomUUID().slice(0, 8)}`,
      userId: target.id,
      tokenHash,
      expiresAt,
      createdAt: new Date().toISOString(),
      createdBy: actor.id,
    });

    const baseUrl = resolveRequestAppBaseUrl(req);
    const resetUrl = `${baseUrl}/reset-sandi?token=${encodeURIComponent(rawToken)}`;
    let emailSent = false;
    const smtpCfg = getEffectiveSmtpConfig();
    if (smtpCfg.configured) {
      const resetTpl = buildPasswordResetEmailTemplate({
        namaLengkap: target.namaLengkap,
        email: target.email,
        resetUrl,
      });
      const mailRes = await sendEmailViaSmtp({
        to: target.email,
        ...resetTpl,
      });
      emailSent = mailRes.ok;
    }

    recordAuditLog(actor, {
      action: 'Kirim Tautan Reset Password',
      category: 'akun',
      targetId: target.id,
      targetLabel: `${target.namaLengkap} (@${target.username})`,
      details: emailSent
        ? `Mengirim tautan reset password ke email ${target.email}.`
        : `Membuat tautan reset password untuk ${target.email} (SMTP belum aktif, tautan disediakan ke petugas).`,
    });
    saveDatabase();

    res.json({
      ok: true,
      emailSent,
      email: target.email,
      expiresAt,
      resetUrl: emailSent ? undefined : resetUrl,
      message: emailSent
        ? `Tautan reset password telah dikirim ke ${target.email}.`
        : `SMTP belum aktif. Tautan reset password berhasil dibuat untuk dibagikan secara manual ke ${target.email}.`,
    });
  });

  app.post('/api/auth/reset-password', async (req, res) => {
    const ip = getClientIp(req);
    const now = Date.now();
    const rate = resetPasswordRateStore.get(ip);
    if (!rate || rate.resetAt <= now) {
      pruneStore(resetPasswordRateStore);
      resetPasswordRateStore.set(ip, { count: 1, resetAt: now + 30 * 60 * 1000 });
    } else {
      rate.count += 1;
      if (rate.count > 5) {
        res.status(429).json({
          error: 'Terlalu banyak percobaan reset kata sandi (maks. 5 kali per 30 menit). Mohon tunggu lalu coba lagi.',
        });
        return;
      }
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const rawToken = typeof body.token === 'string' ? body.token.trim() : '';
    const newPassword = String(body.newPassword || '');
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'Kata sandi baru minimal 8 karakter.' });
      return;
    }
    if (newPassword.length > 128) {
      res.status(400).json({ error: 'Kata sandi baru maksimal 128 karakter.' });
      return;
    }

    // 1. Alur utama: tautan langsung menggunakan token dari Gmail
    if (rawToken) {
      if (rawToken.length < 16 || rawToken.length > 256) {
        res.status(400).json({ error: 'Tautan reset kata sandi tidak valid atau sudah kedaluwarsa.' });
        return;
      }
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const rec = (db.passwordResetTokens || []).find(
        (t) =>
          t.tokenHash === tokenHash &&
          !t.usedAt &&
          new Date(t.expiresAt).getTime() > Date.now()
      );
      if (!rec) {
        res.status(400).json({
          error: 'Tautan reset kata sandi tidak valid, sudah digunakan, atau telah kedaluwarsa.',
        });
        return;
      }
      const target = db.users.find((u) => u.id === rec.userId);
      if (!target) {
        res.status(400).json({ error: 'Akun terkait tautan ini tidak ditemukan.' });
        return;
      }
      target.passwordHash = await bcrypt.hash(newPassword, 10);
      rec.usedAt = new Date().toISOString();
      db.sessions = (db.sessions || []).filter((s) => s.userId !== target.id);
      saveDatabase();
      res.json({
        ok: true,
        message: 'Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.',
      });
      return;
    }

    // 2. Fallback lama: kode OTP dari Super Admin
    const email = String(body.email || '').trim().toLowerCase();
    const code = String(body.code || '').trim();
    if (!email || !/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Tautan reset kata sandi tidak valid.' });
      return;
    }
    const target = db.users.find((u) => (u.email || '').trim().toLowerCase() === email);
    if (!target) {
      res.status(400).json({ error: 'Kode verifikasi tidak valid atau sudah kedaluwarsa.' });
      return;
    }
    const codeHash = crypto.createHash('sha256').update(code).digest('hex');
    const rec = (db.passwordResetTokens || []).find(
      (t) =>
        t.userId === target.id &&
        t.codeHash === codeHash &&
        !t.usedAt &&
        new Date(t.expiresAt).getTime() > Date.now()
    );
    if (!rec) {
      res.status(400).json({ error: 'Kode verifikasi tidak valid atau sudah kedaluwarsa.' });
      return;
    }
    target.passwordHash = await bcrypt.hash(newPassword, 10);
    rec.usedAt = new Date().toISOString();
    // Invalidate existing sessions for security
    db.sessions = (db.sessions || []).filter((s) => s.userId !== target.id);
    saveDatabase();
    res.json({
      ok: true,
      message: 'Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.',
    });
  });

  // =========================================================================
  // 4. TEMPLATE JAWABAN CEPAT (QUICK REPLIES) LIVE CHAT
  // =========================================================================
  const ensureDefaultQuickReplies = () => {
    if (!Array.isArray(db.quickReplies) || db.quickReplies.length === 0) {
      const now = new Date().toISOString();
      db.quickReplies = [
        {
          id: 'qr-resi',
          title: 'Minta No. Resi',
          category: 'Tindak Lanjut',
          message: 'Mohon informasikan nomor resi/tiket laporan Anda (format SMJ-...) agar kami dapat langsung menindaklanjuti.',
          createdAt: now,
        },
        {
          id: 'qr-proses',
          title: 'Sedang Dicek',
          category: 'Status',
          message: 'Terima kasih atas laporannya. Saat ini tim kami sedang melakukan pengecekan dan koordinasi di lapangan.',
          createdAt: now,
        },
        {
          id: 'qr-jam',
          title: 'Jam Layanan',
          category: 'Informasi',
          message: 'Layanan Pengaduan Langsung beroperasi setiap hari kerja pukul 08:00–16:00 WIB. Untuk keadaan darurat silakan gunakan tombol Darurat.',
          createdAt: now,
        },
        {
          id: 'qr-selesai',
          title: 'Penutup',
          category: 'Penutup',
          message: 'Terima kasih telah menghubungi Layanan Pengaduan Kecamatan Mandalajati. Jika ada keluhan lain silakan hubungi kami kembali.',
          createdAt: now,
        },
      ];
    }
  };

  app.get('/api/chat/quick-replies', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan', 'cs'].includes(user.role)) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    ensureDefaultQuickReplies();
    res.json({ items: db.quickReplies || [] });
  });

  app.post('/api/chat/quick-replies', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'cs') {
      res.status(403).json({ error: 'Hanya Super Admin atau CS yang dapat mengelola template jawaban cepat.' });
      return;
    }
    ensureDefaultQuickReplies();
    const body = (req.body || {}) as Record<string, unknown>;
    const title = String(body.title || '').trim().slice(0, 60);
    const message = String(body.message || '').trim().slice(0, 600);
    const category = String(body.category || 'Umum').trim().slice(0, 40);
    if (!title || !message) {
      res.status(400).json({ error: 'Judul dan isi template wajib diisi.' });
      return;
    }
    const item = {
      id: `qr-${crypto.randomUUID().slice(0, 8)}`,
      title,
      message,
      category,
      createdAt: new Date().toISOString(),
      createdBy: user.namaLengkap,
    };
    db.quickReplies!.unshift(item);
    saveDatabase();
    res.status(201).json({ item });
  });

  app.patch('/api/chat/quick-replies/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'cs') {
      res.status(403).json({ error: 'Hanya Super Admin atau CS yang dapat mengubah template jawaban cepat.' });
      return;
    }
    ensureDefaultQuickReplies();
    const item = db.quickReplies!.find((q) => q.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Template jawaban cepat tidak ditemukan.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.title === 'string') {
      const nextTitle = body.title.trim().slice(0, 60);
      if (!nextTitle) {
        res.status(400).json({ error: 'Judul template wajib diisi.' });
        return;
      }
      item.title = nextTitle;
    }
    if (typeof body.message === 'string') {
      const nextMsg = body.message.trim().slice(0, 600);
      if (!nextMsg) {
        res.status(400).json({ error: 'Isi pesan template wajib diisi.' });
        return;
      }
      item.message = nextMsg;
    }
    if (typeof body.category === 'string') {
      item.category = body.category.trim().slice(0, 40) || 'Umum';
    }
    saveDatabase();
    res.json({ item });
  });

  app.delete('/api/chat/quick-replies/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'cs') {
      res.status(403).json({ error: 'Hanya Super Admin atau CS yang dapat menghapus template jawaban cepat.' });
      return;
    }
    ensureDefaultQuickReplies();
    const before = db.quickReplies!.length;
    db.quickReplies = db.quickReplies!.filter((q) => q.id !== req.params.id);
    if (db.quickReplies.length === before) {
      res.status(404).json({ error: 'Template tidak ditemukan.' });
      return;
    }
    saveDatabase();
    res.json({ ok: true });
  });

  // =========================================================================
  // 5. KPI KINERJA ANGGOTA (SCOPED)
  // =========================================================================
  app.get('/api/stats/kpi', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan', 'anggota'].includes(user.role)) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    let members = db.users.filter((u) => u.role === 'anggota' && (u.status || 'Aktif') === 'Aktif');
    if (user.role === 'anggota') {
      members = members.filter((u) => u.id === user.id);
    } else if (user.role === 'admin_kelurahan') {
      members = user.kelurahan ? members.filter((u) => (u.kelurahan || u.unitTugas) === user.kelurahan) : [];
    }

    const rows = members.map((m) => {
      const atts = (db.attendance || []).filter((a) => a.userId === m.id);
      const totalHadir = atts.length;
      const tepatWaktu = atts.filter((a) => a.ketepatan !== 'Telat').length;
      const telat = atts.filter((a) => a.ketepatan === 'Telat').length;
      const punctualityPct = totalHadir > 0 ? Math.round((tepatWaktu / totalHadir) * 100) : 0;
      const acts = (db.activityReports || []).filter((x) => x.userId === m.id);
      const totalKegiatan = acts.length;
      const kegiatanTerpantau = acts.filter((x) => x.statusPantauan === 'Terpantau').length;
      const totalIzinDisetujui = (db.leaveRequests || []).filter(
        (l) => l.userId === m.id && l.status === 'Disetujui'
      ).length;
      const totalPatroli = (db.patrolLogs || []).filter((p) => p.userId === m.id).length;
      const skorKinerja = Math.min(
        100,
        Math.round(
          punctualityPct * 0.45 +
            Math.min(100, totalHadir * 5) * 0.25 +
            Math.min(100, totalKegiatan * 8 + totalPatroli * 5) * 0.3
        )
      );
      return {
        userId: m.id,
        namaLengkap: m.namaLengkap,
        unitTugas: (m.unitTugas || m.kelurahan || 'Satgas Linmas Kecamatan') as UnitAbsensi,
        kelurahan: m.kelurahan,
        totalHadir,
        tepatWaktu,
        telat,
        punctualityPct,
        totalKegiatan,
        kegiatanTerpantau,
        totalIzinDisetujui,
        totalPatroli,
        skorKinerja,
      };
    });
    rows.sort((a, b) => b.skorKinerja - a.skorKinerja || b.totalHadir - a.totalHadir);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ rows });
  });

  // =========================================================================
  // 6. PATROLI QR CHECKPOINT & INVENTARIS / SARPRAS LINMAS
  // =========================================================================
  app.get('/api/patrol-checkpoints', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan', 'anggota'].includes(user.role)) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    let items = db.patrolCheckpoints || [];
    if (user.role === 'admin_kelurahan') {
      items = user.kelurahan ? items.filter((c) => c.kelurahan === user.kelurahan) : [];
    } else if (user.role === 'anggota') {
      const myUnit = user.unitTugas || user.kelurahan || 'Satgas Linmas Kecamatan';
      items = items.filter((c) => c.active && (c.unitScope === myUnit || c.unitScope === 'Satgas Linmas Kecamatan'));
    }
    const responseItems =
      user.role === 'super_admin'
        ? items
        : items.map((c) => ({ ...c, code: '' }));
    res.json({ items: responseItems });
  });

  app.post('/api/patrol-checkpoints', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({ error: 'Hanya Admin yang dapat menambah titik patroli.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const name = String(body.name || '').trim().slice(0, 100);
    const lokasi = String(body.lokasi || '').trim().slice(0, 180);
    if (!name || !lokasi) {
      res.status(400).json({ error: 'Nama titik dan lokasi wajib diisi.' });
      return;
    }
    const unitScope: UnitAbsensi =
      user.role === 'admin_kelurahan' && user.kelurahan
        ? user.kelurahan
        : UNIT_ABSENSI_LIST.includes(String(body.unitScope) as UnitAbsensi)
          ? (String(body.unitScope) as UnitAbsensi)
          : 'Satgas Linmas Kecamatan';
    const kelurahan = KELURAHAN_LIST.includes(unitScope as Kelurahan) ? (unitScope as Kelurahan) : undefined;
    const randSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const code = `PTR-${(kelurahan || 'KEC').slice(0, 3).toUpperCase()}-${randSuffix}`;
    const nowIso = new Date().toISOString();
    const item = {
      id: `cp-${crypto.randomUUID().slice(0, 8)}`,
      code,
      name,
      lokasi,
      unitScope,
      kelurahan,
      description: String(body.description || '').trim().slice(0, 300) || undefined,
      active: true,
      lastRotatedAt: nowIso,
      createdAt: nowIso,
      createdBy: user.namaLengkap,
    };
    if (!Array.isArray(db.patrolCheckpoints)) db.patrolCheckpoints = [];
    db.patrolCheckpoints.unshift(item);
    saveDatabase();
    res.status(201).json({
      item: user.role === 'super_admin' ? item : { ...item, code: '' },
    });
  });

  app.patch('/api/patrol-checkpoints/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({ error: 'Hanya Admin yang dapat mengubah titik patroli.' });
      return;
    }
    const item = (db.patrolCheckpoints || []).find((c) => c.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Titik patroli tidak ditemukan.' });
      return;
    }
    if (user.role === 'admin_kelurahan' && item.kelurahan !== user.kelurahan) {
      res.status(403).json({ error: 'Anda hanya dapat mengubah titik patroli kelurahan Anda.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.name === 'string') {
      const nextName = body.name.trim().slice(0, 100);
      if (!nextName) {
        res.status(400).json({ error: 'Nama titik patroli wajib diisi.' });
        return;
      }
      item.name = nextName;
    }
    if (typeof body.lokasi === 'string') {
      const nextLoc = body.lokasi.trim().slice(0, 180);
      if (!nextLoc) {
        res.status(400).json({ error: 'Lokasi titik patroli wajib diisi.' });
        return;
      }
      item.lokasi = nextLoc;
    }
    if (body.description !== undefined) {
      item.description = String(body.description || '').trim().slice(0, 300) || undefined;
    }
    if (typeof body.active === 'boolean') {
      item.active = body.active;
    }
    if (user.role === 'super_admin' && typeof body.unitScope === 'string') {
      const nextScope = body.unitScope.trim() as UnitAbsensi;
      if (UNIT_ABSENSI_LIST.includes(nextScope)) {
        item.unitScope = nextScope;
        item.kelurahan = KELURAHAN_LIST.includes(nextScope as Kelurahan) ? (nextScope as Kelurahan) : undefined;
      }
    }
    saveDatabase();
    res.json({ item });
  });

  app.delete('/api/patrol-checkpoints/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    const target = (db.patrolCheckpoints || []).find((c) => c.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Titik patroli tidak ditemukan.' });
      return;
    }
    if (user.role === 'admin_kelurahan' && target.kelurahan !== user.kelurahan) {
      res.status(403).json({ error: 'Anda hanya dapat menghapus titik patroli kelurahan Anda.' });
      return;
    }
    db.patrolCheckpoints = (db.patrolCheckpoints || []).filter((c) => c.id !== target.id);
    saveDatabase();
    res.json({ ok: true });
  });

  app.post('/api/patrol-checkpoints/:id/rotate', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat memutar ulang kode QR patroli.' });
      return;
    }
    const cp = (db.patrolCheckpoints || []).find((c) => c.id === req.params.id);
    if (!cp) {
      res.status(404).json({ error: 'Titik patroli tidak ditemukan.' });
      return;
    }
    const prefix = (cp.kelurahan || 'KEC').slice(0, 3).toUpperCase();
    let nextCode = `PTR-${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    while (nextCode === cp.code) {
      nextCode = `PTR-${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    }
    cp.code = nextCode;
    cp.lastRotatedAt = new Date().toISOString();
    saveDatabase();
    res.json({ item: cp });
  });

  app.post('/api/patrol-checkpoints/:id/checkin', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({ error: 'Check-in patroli khusus akun Anggota.' });
      return;
    }
    const rawParam = String(req.params.id || '').trim();
    let extractedCode = rawParam;
    try {
      const decoded = decodeURIComponent(rawParam);
      extractedCode = decoded;
      if (/^https?:\/\//i.test(decoded)) {
        const parsedUrl = new URL(decoded);
        extractedCode =
          parsedUrl.searchParams.get('code') ||
          parsedUrl.searchParams.get('cp') ||
          parsedUrl.pathname.split('/').filter(Boolean).pop() ||
          decoded;
      }
    } catch {
      // keep rawParam
    }
    const submitted = extractedCode.trim().toUpperCase();
    const cp = (db.patrolCheckpoints || []).find(
      (c) => c.id === rawParam || c.id === extractedCode || c.code.toUpperCase() === submitted
    );
    if (!cp || !cp.active) {
      res.status(404).json({ error: 'Titik patroli tidak ditemukan atau tidak aktif.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const wib = getServerWibDateParts();
    const tanggal = getTodayWibIsoDate();
    const waktuWib = `${String(wib.hour).padStart(2, '0')}:${String(wib.minute).padStart(2, '0')}`;
    const unitTugas: UnitAbsensi = user.unitTugas || user.kelurahan || 'Satgas Linmas Kecamatan';
    const kelurahan = KELURAHAN_LIST.includes(unitTugas as Kelurahan) ? (unitTugas as Kelurahan) : user.kelurahan;
    const rawLat = Number(body.latitude);
    const rawLng = Number(body.longitude);
    const hasCoords = Number.isFinite(rawLat) && Number.isFinite(rawLng) && Math.abs(rawLat) <= 90 && Math.abs(rawLng) <= 180;
    const rawFoto = typeof body.fotoUrl === 'string' ? body.fotoUrl.trim() : '';
    const safeFoto =
      rawFoto && (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(rawFoto) && rawFoto.length <= 2_500_000)
        ? rawFoto
        : rawFoto && /^\/uploads\//.test(rawFoto)
          ? rawFoto.slice(0, 300)
          : undefined;
    const compactDate = tanggal.replace(/-/g, '').slice(2);
    const scanCode = `SCN-${compactDate}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const log = {
      id: `plog-${crypto.randomUUID().slice(0, 8)}`,
      checkpointId: cp.id,
      checkpointCode: cp.code,
      checkpointName: cp.name,
      scanCode,
      userId: user.id,
      namaAnggota: user.namaLengkap,
      unitTugas,
      kelurahan,
      tanggal,
      waktuWib,
      catatan: String(body.catatan || '').trim().slice(0, 300) || undefined,
      fotoUrl: safeFoto,
      latitude: hasCoords ? rawLat : undefined,
      longitude: hasCoords ? rawLng : undefined,
      createdAt: new Date().toISOString(),
    };
    if (!Array.isArray(db.patrolLogs)) db.patrolLogs = [];
    db.patrolLogs.unshift(log);
    saveDatabase();
    broadcastToRoles(['super_admin', 'admin_kelurahan'], {
      type: 'patrol:checked_in',
      payload: log,
    });
    res.status(201).json({ log, scanCode });
  });

  app.get('/api/patrol-logs', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan', 'anggota'].includes(user.role)) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    let items = (db.patrolLogs || []).slice(0, 200);
    if (user.role === 'anggota') {
      items = items.filter((l) => l.userId === user.id);
    } else if (user.role === 'admin_kelurahan') {
      items = user.kelurahan ? items.filter((l) => (l.kelurahan || l.unitTugas) === user.kelurahan) : [];
    }
    res.json({ items });
  });

  app.delete('/api/patrol-logs/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    const target = (db.patrolLogs || []).find((l) => l.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Log patroli tidak ditemukan.' });
      return;
    }
    if (user.role === 'admin_kelurahan' && (target.kelurahan || target.unitTugas) !== user.kelurahan) {
      res.status(403).json({ error: 'Anda hanya dapat menghapus log patroli kelurahan Anda.' });
      return;
    }
    db.patrolLogs = (db.patrolLogs || []).filter((l) => l.id !== target.id);
    saveDatabase();
    res.json({ ok: true });
  });

  app.get('/api/inventory', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan', 'anggota'].includes(user.role)) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    let items = db.inventoryItems || [];
    if (user.role === 'admin_kelurahan') {
      items = user.kelurahan ? items.filter((i) => i.kelurahan === user.kelurahan) : [];
    } else if (user.role === 'anggota') {
      const myUnit = user.unitTugas || user.kelurahan || 'Satgas Linmas Kecamatan';
      items = items.filter((i) => i.unitScope === myUnit);
    }
    res.json({ items });
  });

  app.post('/api/inventory', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({ error: 'Hanya Admin yang dapat mengelola inventaris.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const name = String(body.name || '').trim().slice(0, 120);
    const category = String(body.category || 'Perlengkapan').trim().slice(0, 60);
    const quantity = Math.max(0, Math.round(Number(body.quantity) || 1));
    const unit = String(body.unit || 'Unit').trim().slice(0, 30);
    const condRaw = String(body.condition || 'Baik');
    const condition: 'Baik' | 'Perlu Servis' | 'Rusak' =
      condRaw === 'Perlu Servis' ? 'Perlu Servis' : condRaw === 'Rusak' ? 'Rusak' : 'Baik';
    if (!name) {
      res.status(400).json({ error: 'Nama barang inventaris wajib diisi.' });
      return;
    }
    const unitScope: UnitAbsensi =
      user.role === 'admin_kelurahan' && user.kelurahan
        ? user.kelurahan
        : UNIT_ABSENSI_LIST.includes(String(body.unitScope) as UnitAbsensi)
          ? (String(body.unitScope) as UnitAbsensi)
          : 'Satgas Linmas Kecamatan';
    const kelurahan = KELURAHAN_LIST.includes(unitScope as Kelurahan) ? (unitScope as Kelurahan) : undefined;
    const item = {
      id: `inv-${crypto.randomUUID().slice(0, 8)}`,
      code: `INV-${(kelurahan || 'KEC').slice(0, 3).toUpperCase()}-${crypto.randomInt(100, 999)}`,
      name,
      category,
      quantity,
      unit,
      condition,
      unitScope,
      kelurahan,
      holderName: String(body.holderName || '').trim().slice(0, 100) || undefined,
      notes: String(body.notes || '').trim().slice(0, 300) || undefined,
      updatedAt: new Date().toISOString(),
      updatedBy: user.namaLengkap,
    };
    if (!Array.isArray(db.inventoryItems)) db.inventoryItems = [];
    db.inventoryItems.unshift(item);
    saveDatabase();
    res.status(201).json({ item });
  });

  app.patch('/api/inventory/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    const item = (db.inventoryItems || []).find((i) => i.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Barang inventaris tidak ditemukan.' });
      return;
    }
    if (user.role === 'admin_kelurahan' && item.kelurahan !== user.kelurahan) {
      res.status(403).json({ error: 'Anda hanya dapat mengubah inventaris kelurahan Anda.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.name === 'string') {
      const nextName = body.name.trim().slice(0, 120);
      if (!nextName) {
        res.status(400).json({ error: 'Nama barang inventaris wajib diisi.' });
        return;
      }
      item.name = nextName;
    }
    if (typeof body.category === 'string') {
      item.category = body.category.trim().slice(0, 60) || 'Perlengkapan';
    }
    if (typeof body.unit === 'string') {
      item.unit = body.unit.trim().slice(0, 30) || 'Unit';
    }
    if (typeof body.condition === 'string' && ['Baik', 'Perlu Servis', 'Rusak'].includes(body.condition)) {
      item.condition = body.condition as 'Baik' | 'Perlu Servis' | 'Rusak';
    }
    if (body.quantity !== undefined) item.quantity = Math.max(0, Math.round(Number(body.quantity) || 0));
    if (typeof body.holderName === 'string') item.holderName = body.holderName.trim().slice(0, 100) || undefined;
    if (typeof body.notes === 'string') item.notes = body.notes.trim().slice(0, 300) || undefined;
    if (user.role === 'super_admin' && typeof body.unitScope === 'string') {
      const nextScope = body.unitScope.trim() as UnitAbsensi;
      if (UNIT_ABSENSI_LIST.includes(nextScope)) {
        item.unitScope = nextScope;
        item.kelurahan = KELURAHAN_LIST.includes(nextScope as Kelurahan) ? (nextScope as Kelurahan) : undefined;
      }
    }
    item.updatedAt = new Date().toISOString();
    item.updatedBy = user.namaLengkap;
    saveDatabase();
    res.json({ item });
  });

  app.delete('/api/inventory/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    const target = (db.inventoryItems || []).find((i) => i.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Barang inventaris tidak ditemukan.' });
      return;
    }
    if (user.role === 'admin_kelurahan' && target.kelurahan !== user.kelurahan) {
      res.status(403).json({ error: 'Anda hanya dapat menghapus inventaris kelurahan Anda.' });
      return;
    }
    db.inventoryItems = (db.inventoryItems || []).filter((i) => i.id !== target.id);
    saveDatabase();
    res.json({ ok: true });
  });

  app.post('/api/inventory/:id/loans', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({ error: 'Hanya Admin yang dapat mencatat peminjaman barang.' });
      return;
    }
    const item = (db.inventoryItems || []).find((i) => i.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Barang inventaris tidak ditemukan.' });
      return;
    }
    if (user.role === 'admin_kelurahan' && item.kelurahan !== user.kelurahan) {
      res.status(403).json({ error: 'Anda hanya dapat mengelola inventaris kelurahan Anda.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const borrowerName = String(body.borrowerName || '').trim().slice(0, 100);
    const quantity = Math.max(1, Math.round(Number(body.quantity) || 1));
    const notes = String(body.notes || '').trim().slice(0, 200) || undefined;
    if (!borrowerName) {
      res.status(400).json({ error: 'Nama peminjam wajib diisi.' });
      return;
    }
    const loan = {
      id: `loan-${crypto.randomUUID().slice(0, 8)}`,
      borrowerName,
      quantity,
      borrowedAt: new Date().toISOString(),
      notes,
      recordedBy: user.namaLengkap,
    };
    if (!Array.isArray(item.loans)) item.loans = [];
    item.loans.unshift(loan);
    item.updatedAt = new Date().toISOString();
    item.updatedBy = user.namaLengkap;
    saveDatabase();
    res.status(201).json({ item, loan });
  });

  app.patch('/api/inventory/:id/loans/:loanId/return', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({ error: 'Hanya Admin yang dapat mencatat pengembalian barang.' });
      return;
    }
    const item = (db.inventoryItems || []).find((i) => i.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Barang inventaris tidak ditemukan.' });
      return;
    }
    if (user.role === 'admin_kelurahan' && item.kelurahan !== user.kelurahan) {
      res.status(403).json({ error: 'Anda hanya dapat mengelola inventaris kelurahan Anda.' });
      return;
    }
    const loan = (item.loans || []).find((l) => l.id === req.params.loanId);
    if (!loan) {
      res.status(404).json({ error: 'Catatan peminjaman tidak ditemukan.' });
      return;
    }
    loan.returnedAt = new Date().toISOString();
    item.updatedAt = new Date().toISOString();
    item.updatedBy = user.namaLengkap;
    saveDatabase();
    res.json({ item, loan });
  });

  // Unknown /api/* JSON 404 fallback (must stay after all /api/* routes and before Vite / SPA HTML catch-all)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  // Dynamic SEO sitemap.xml & robots.txt (auto-adapts to APP_URL / active domain + published posts)
  const resolveSeoBaseUrl = (req: express.Request): string => {
    const envUrl = String(process.env.APP_URL || '').trim().replace(/\/+$/, '');
    if (envUrl && /^https?:\/\//i.test(envUrl)) return envUrl;
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
    return `${proto}://${host}`.replace(/\/+$/, '');
  };

  app.get('/robots.txt', (req, res) => {
    const base = resolveSeoBaseUrl(req);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        'Disallow: /admin',
        'Disallow: /admin-kelurahan',
        'Disallow: /anggota',
        'Disallow: /dashboard',
        'Disallow: /pengaturan',
        'Disallow: /cs',
        'Disallow: /reset-sandi',
        '',
        `Sitemap: ${base}/sitemap.xml`,
        '',
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const base = resolveSeoBaseUrl(req);
    const xmlEsc = (s: string) =>
      String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
    const today = getTodayWibIsoDate();
    const staticPages = [
      { loc: '/', priority: '1.0', changefreq: 'daily' },
      { loc: '/lapor', priority: '0.9', changefreq: 'weekly' },
      { loc: '/cek-status', priority: '0.9', changefreq: 'daily' },
      { loc: '/statistik', priority: '0.8', changefreq: 'daily' },
      { loc: '/informasi', priority: '0.8', changefreq: 'daily' },
      { loc: '/peta-rawan-bencana', priority: '0.8', changefreq: 'weekly' },
      { loc: '/tentang', priority: '0.7', changefreq: 'monthly' },
      { loc: '/kontak', priority: '0.7', changefreq: 'monthly' },
      { loc: '/live-agent', priority: '0.6', changefreq: 'weekly' },
      { loc: '/darurat', priority: '0.9', changefreq: 'monthly' },
      { loc: '/panduan', priority: '0.8', changefreq: 'monthly' },
      { loc: '/verifikasi', priority: '0.7', changefreq: 'monthly' },
      { loc: '/privasi', priority: '0.5', changefreq: 'yearly' },
      { loc: '/syarat-ketentuan', priority: '0.5', changefreq: 'yearly' },
    ];
    const postUrls = (db.posts || [])
      .filter((p) => Boolean(p.slug))
      .slice(0, 200)
      .map((p) => ({
        loc: `/informasi/${encodeURIComponent(p.slug)}`,
        lastmod: String(p.createdAt || today).slice(0, 10),
        priority: '0.7',
        changefreq: 'weekly',
      }));
    const entries = [
      ...staticPages.map(
        (u) =>
          `  <url>\n    <loc>${xmlEsc(`${base}${u.loc}`)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
      ),
      ...postUrls.map(
        (u) =>
          `  <url>\n    <loc>${xmlEsc(`${base}${u.loc}`)}</loc>\n    <lastmod>${xmlEsc(u.lastmod)}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
      ),
    ];
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`
    );
  });

  // Direct download route for PDF Panduan Penggunaan (tidak ditampilkan di UI website/dashboard)
  app.get('/download/panduan-lapor-simandja.pdf', (_req, res) => {
    const candidates = [
      path.resolve(__dirname, 'public/Panduan_Penggunaan_LAPOR_SiMandja.pdf'),
      path.resolve(__dirname, 'dist/Panduan_Penggunaan_LAPOR_SiMandja.pdf'),
    ];
    const pdfPath = candidates.find((p) => fs.existsSync(p));
    if (!pdfPath) {
      return res.status(404).json({ error: 'File panduan PDF tidak ditemukan.' });
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="Panduan_Penggunaan_LAPOR_SiMandja.pdf"'
    );
    return res.sendFile(pdfPath);
  });

  // Vite or Static Frontend (auto-fallback to Vite if dist belum dibuat)
  const distDir = path.resolve(__dirname, 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distDir, 'index.html'));
  if (process.env.NODE_ENV !== 'production' || !hasBuiltDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Serve build-time pre-compressed .br / .gz static files directly (zero runtime CPU overhead)
    const STATIC_MIME: Record<string, string> = {
      '.js': 'application/javascript; charset=utf-8',
      '.mjs': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.html': 'text/html; charset=utf-8',
      '.svg': 'image/svg+xml',
      '.json': 'application/json; charset=utf-8',
      '.txt': 'text/plain; charset=utf-8',
      '.xml': 'application/xml; charset=utf-8',
    };
    const distPrefix = distDir.endsWith(path.sep) ? distDir : `${distDir}${path.sep}`;
    const compressedFileCache = new Map<string, { br: boolean; gz: boolean }>();
    const MAX_COMPRESSED_CACHE_ENTRIES = 512;
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      const reqPath = req.path;
      const ext = path.extname(reqPath).toLowerCase();
      // Let the RAM-cached HTML catch-all handle '/' and '.html' so live SEO, canonical, maintenance & theme injection always run
      if (!ext || ext === '.html') {
        next();
        return;
      }
      const mime = STATIC_MIME[ext];
      if (!mime) {
        next();
        return;
      }
      const resolved = path.resolve(distDir, reqPath.replace(/^\/+/, ''));
      if (!resolved.startsWith(distPrefix)) {
        next();
        return;
      }
      let avail = compressedFileCache.get(resolved);
      if (!avail) {
        avail = {
          br: fs.existsSync(`${resolved}.br`),
          gz: fs.existsSync(`${resolved}.gz`),
        };
        if (compressedFileCache.size >= MAX_COMPRESSED_CACHE_ENTRIES) {
          compressedFileCache.clear();
        }
        compressedFileCache.set(resolved, avail);
      }
      const acceptEncoding = String(req.headers['accept-encoding'] || '');
      let compressedPath: string | null = null;
      let encoding: 'br' | 'gzip' | null = null;
      if (/\bbr\b/i.test(acceptEncoding) && avail.br) {
        compressedPath = `${resolved}.br`;
        encoding = 'br';
      } else if (/\bgzip\b/i.test(acceptEncoding) && avail.gz) {
        compressedPath = `${resolved}.gz`;
        encoding = 'gzip';
      }
      if (!compressedPath || !encoding) {
        next();
        return;
      }
      res.setHeader('Content-Type', mime);
      res.setHeader('Content-Encoding', encoding);
      res.setHeader('Vary', 'Accept-Encoding');
      if (
        resolved.includes(`${path.sep}assets${path.sep}`) &&
        /[-.][a-zA-Z0-9_-]{6,}\.(js|css|wasm)$/.test(resolved)
      ) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=604800');
      }
      res.sendFile(compressedPath);
    });

    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '30d',
        etag: true,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          } else if (
            filePath.includes(`${path.sep}assets${path.sep}`) &&
            /[-.][a-zA-Z0-9_-]{6,}\.(js|css|wasm)$/.test(filePath)
          ) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=604800');
          }
        },
      })
    );
    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
    });
    let cachedIndexMtime = 0;
    let lastIndexStatAt = 0;
    let cachedIndexRaw = '';
    let cachedHtmlKey = '';
    let cachedHtmlRaw: Buffer | null = null;
    let cachedHtmlBr: Buffer | null = null;
    let cachedHtmlGz: Buffer | null = null;

    app.get('*', (req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      const acceptEncoding = String(req.headers['accept-encoding'] || '');
      // Use no-cache (not no-store) so browsers can use Back/Forward Cache (bfcache) while still revalidating fresh HTML
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      res.setHeader('Vary', 'Accept-Encoding');

      // Inject live maintenance state, theme, and absolute SEO meta URLs into RAM-cached compressed HTML so frame 1 never flashes and TTFB stays minimal
      try {
        const nowMs = Date.now();
        if (!cachedIndexRaw || nowMs - lastIndexStatAt > 2000) {
          lastIndexStatAt = nowMs;
          const stat = fs.statSync(indexHtml);
          if (stat.mtimeMs !== cachedIndexMtime || !cachedIndexRaw) {
            cachedIndexRaw = fs.readFileSync(indexHtml, 'utf8');
            cachedIndexMtime = stat.mtimeMs;
            cachedHtmlKey = '';
          }
        }
        const seoBase = resolveSeoBaseUrl(req);
        const maintPayload = db.maintenance ?? DEFAULT_MAINTENANCE_CONFIG;
        const safeJson = JSON.stringify({
          enabled: Boolean(maintPayload.enabled),
          title: String(maintPayload.title || DEFAULT_MAINTENANCE_CONFIG.title),
          message: String(maintPayload.message || DEFAULT_MAINTENANCE_CONFIG.message),
          estimatedEnd: String(maintPayload.estimatedEnd || ''),
          updatedAt: maintPayload.updatedAt || '',
        }).replace(/</g, '\\u003c');
        const effectiveThemeSettings = normalizeThemeSettings(
          db.themeSettings ?? DEFAULT_THEME_SETTINGS
        );
        const resolvedThemeNow = resolveEffectiveTheme(
          effectiveThemeSettings,
          new Date(),
          THEME_SCHEDULE
        );
        const safeThemeJson = JSON.stringify({
          theme: resolvedThemeNow.theme,
          settings: effectiveThemeSettings,
        }).replace(/</g, '\\u003c');
        const cleanPath = String(req.path || '/').replace(/["'<>&]/g, '');
        const cacheKey = `${cachedIndexMtime}|${seoBase}|${safeJson}|${safeThemeJson}`;
        if (cacheKey !== cachedHtmlKey || !cachedHtmlRaw) {
          const absLogo = `${seoBase}/assets/logo-simandja.png`;
          const injected = cachedIndexRaw
            .replace(
              'content="/assets/logo-simandja.png"',
              `content="${absLogo}"`
            )
            .replace(
              'content="/assets/logo-simandja.png"',
              `content="${absLogo}"`
            )
            .replace(
              '</head>',
              `<link rel="canonical" href="${seoBase}/" /><meta property="og:url" content="${seoBase}/" /><script>window.__SIMANDJA_MAINTENANCE__=${safeJson};window.__SIMANDJA_THEME__=${safeThemeJson};</script></head>`
            );
          cachedHtmlRaw = Buffer.from(injected, 'utf8');
          cachedHtmlBr = zlib.brotliCompressSync(cachedHtmlRaw, {
            params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 },
          });
          cachedHtmlGz = zlib.gzipSync(cachedHtmlRaw, { level: 6 });
          cachedHtmlKey = cacheKey;
        }
        if (maintPayload.enabled) {
          res.setHeader('X-Maintenance-Mode', '1');
        }
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        if (cleanPath !== '/' && cachedHtmlRaw) {
          const perPathHtml = cachedHtmlRaw
            .toString('utf8')
            .replace(
              `<link rel="canonical" href="${seoBase}/" /><meta property="og:url" content="${seoBase}/" />`,
              `<link rel="canonical" href="${seoBase}${cleanPath}" /><meta property="og:url" content="${seoBase}${cleanPath}" />`
            );
          res.send(perPathHtml);
          return;
        }
        if (/\bbr\b/i.test(acceptEncoding) && cachedHtmlBr) {
          res.setHeader('Content-Encoding', 'br');
          res.send(cachedHtmlBr);
          return;
        }
        if (/\bgzip\b/i.test(acceptEncoding) && cachedHtmlGz) {
          res.setHeader('Content-Encoding', 'gzip');
          res.send(cachedHtmlGz);
          return;
        }
        res.send(cachedHtmlRaw);
        return;
      } catch {
        // fall back to static file sending
      }

      if (/\bbr\b/i.test(acceptEncoding) && fs.existsSync(`${indexHtml}.br`)) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Content-Encoding', 'br');
        res.sendFile(`${indexHtml}.br`);
        return;
      }
      if (/\bgzip\b/i.test(acceptEncoding) && fs.existsSync(`${indexHtml}.gz`)) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Content-Encoding', 'gzip');
        res.sendFile(`${indexHtml}.gz`);
        return;
      }
      res.sendFile(indexHtml);
    });
  }

  // Automated daily SQLite backup with 7-day retention (skips scratch/test DB paths)
  const runDailySqliteBackup = () => {
    try {
      const baseDataDir = process.env.DATA_DIR?.trim()
        ? path.resolve(process.env.DATA_DIR.trim())
        : path.resolve(__dirname, 'data');
      const dbPath = path.resolve(
        process.env.SQLITE_DB_PATH?.trim() || path.join(baseDataDir, 'simandja.db')
      );
      if (dbPath.includes('/scratch/') || process.env.DB_DRIVER === 'mysql') return;
      if (!fs.existsSync(dbPath)) return;
      const backupDir = path.join(path.dirname(dbPath), 'backups');
      fs.mkdirSync(backupDir, { recursive: true });
      const dateStr = getWibTodayIso();
      const target = path.join(backupDir, `simandja-${dateStr}.db`);
      if (!fs.existsSync(target)) {
        fs.copyFileSync(dbPath, target);
        console.log(`[Backup] Backup harian SQLite dibuat: ${target}`);
      }
      const cutoff = Date.now() - 7 * 24 * 3600 * 1000;
      for (const file of fs.readdirSync(backupDir)) {
        if (!/^simandja-\d{4}-\d{2}-\d{2}\.db$/.test(file)) continue;
        const full = path.join(backupDir, file);
        if (fs.statSync(full).mtimeMs < cutoff) {
          fs.unlinkSync(full);
        }
      }
    } catch (backupErr) {
      console.warn('[Backup] Gagal membuat backup otomatis:', (backupErr as Error).message);
    }
  };
  runDailySqliteBackup();
  setInterval(runDailySqliteBackup, 6 * 3600 * 1000).unref();

  // Centralized JSON error handler with rate-limited Telegram 5xx alert (never expose stack traces)
  let lastErrorAlertAt = 0;
  let errorAlertCount = 0;
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const e = err as { type?: string; status?: number; message?: string };
    if (e?.type === 'entity.too.large') {
      res.status(413).json({ error: 'Ukuran berkas atau permintaan melebihi batas maksimum (25 MB).' });
      return;
    }
    if (err instanceof SyntaxError && e?.status === 400) {
      res.status(400).json({ error: 'Format data JSON tidak valid.' });
      return;
    }
    errorAlertCount++;
    const nowMs = Date.now();
    if (nowMs - lastErrorAlertAt > 5 * 60_000) {
      lastErrorAlertAt = nowMs;
      const countSnap = errorAlertCount;
      errorAlertCount = 0;
      const tgErrCfg = getEffectiveTelegramConfig();
      if (tgErrCfg.enabled) {
        void sendTelegramAlert(
          [
            `🚨 ERROR SERVER (500) — LAPOR SiMandja`,
            `Endpoint: ${req.method} ${req.path}`,
            `Total (5 mnt): ${countSnap} error`,
            `Pesan: ${String(e?.message || 'Internal Error').slice(0, 180)}`,
          ].join('\n')
        );
      }
    }
    res.status(500).json({ error: 'Terjadi kesalahan internal server. Silakan coba lagi.' });
  });

  const server = http.createServer(app);
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  server.requestTimeout = 60_000;
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 64 * 1024,
  });

  wss.on('connection', (ws, req) => {
    const originHeader = req.headers.origin;
    if (originHeader && !isAllowedOrigin(originHeader, req)) {
      ws.close(1008, 'Origin not allowed');
      return;
    }

    const meta: WsClientMeta = { ws, role: 'guest', msgTimestamps: [] };
    wsClients.add(meta);

    // Authenticate WebSocket immediately from HttpOnly cookies when present
    const upgradeCookies = parseCookies(req.headers.cookie);
    const applyAuthTokenToWs = (candidateToken?: string | null) => {
      if (candidateToken) {
        const session = db.sessions.find((s) => s.token === candidateToken);
        const validSession = session && !isSessionExpired(session.createdAt);
        const user = validSession
          ? db.users.find(
              (u) => u.id === session!.userId && u.emailVerified && (u.status || 'Aktif') === 'Aktif'
            )
          : undefined;
        if (user && (!db.maintenance?.enabled || user.role === 'super_admin')) {
          meta.role = user.role;
          meta.userId = user.id;
          meta.name = user.namaLengkap;
          meta.email = user.email;
          return;
        }
      }
      meta.role = 'guest';
      meta.userId = undefined;
      meta.name = undefined;
      meta.email = undefined;
    };

    if (upgradeCookies[AUTH_COOKIE_NAME]) {
      applyAuthTokenToWs(upgradeCookies[AUTH_COOKIE_NAME]);
      if (meta.role === 'super_admin') {
        broadcastAll({ type: 'presence:update', payload: getPresencePayload() });
      }
    }
    if (
      upgradeCookies[CHAT_SID_COOKIE_NAME] &&
      upgradeCookies[CHAT_KEY_COOKIE_NAME] &&
      verifyChatSessionKey(upgradeCookies[CHAT_SID_COOKIE_NAME], upgradeCookies[CHAT_KEY_COOKIE_NAME])
    ) {
      meta.sessionId = upgradeCookies[CHAT_SID_COOKIE_NAME];
    }

    ws.send(JSON.stringify({ type: 'presence:update', payload: getPresencePayload() }));
    ws.send(
      JSON.stringify({
        type: 'maintenance:updated',
        payload: db.maintenance ?? DEFAULT_MAINTENANCE_CONFIG,
      })
    );

    ws.on('message', (raw) => {
      try {
        const nowMs = Date.now();
        meta.msgTimestamps = meta.msgTimestamps.filter((t) => nowMs - t < 10_000);
        if (meta.msgTimestamps.length >= 30) {
          return;
        }
        meta.msgTimestamps.push(nowMs);

        const msg = JSON.parse(raw.toString()) as {
          type: string;
          token?: string | null;
          sessionId?: string;
          sessionKey?: string;
          ticketNumber?: string | null;
          senderName?: string;
          senderEmail?: string;
          senderRole?: 'warga' | 'admin';
          text?: string;
          isTyping?: boolean;
        };

        if (msg.type === 'track:subscribe') {
          const rawTicket = typeof msg.ticketNumber === 'string' ? msg.ticketNumber.trim().toUpperCase() : '';
          if (rawTicket && /^SMJ-\d{4}-\d{1,6}$/.test(rawTicket)) {
            meta.trackedTicket = rawTicket;
          } else {
            meta.trackedTicket = undefined;
          }
          return;
        }

        if (msg.type === 'auth:identify') {
          if (msg.token === null) {
            applyAuthTokenToWs(null);
          } else if (typeof msg.token === 'string' && msg.token.trim()) {
            applyAuthTokenToWs(msg.token.trim());
          } else if (upgradeCookies[AUTH_COOKIE_NAME]) {
            applyAuthTokenToWs(upgradeCookies[AUTH_COOKIE_NAME]);
          }
          const resolvedChatKey =
            msg.sessionKey ||
            (upgradeCookies[CHAT_SID_COOKIE_NAME] === msg.sessionId
              ? upgradeCookies[CHAT_KEY_COOKIE_NAME]
              : undefined);
          if (
            msg.sessionId &&
            isValidChatSessionId(msg.sessionId) &&
            (meta.role === 'super_admin' || verifyChatSessionKey(msg.sessionId, resolvedChatKey))
          ) {
            meta.sessionId = msg.sessionId;
          }
          broadcastAll({ type: 'presence:update', payload: getPresencePayload() });
          return;
        }

        const effectiveChatKey =
          msg.sessionKey ||
          (upgradeCookies[CHAT_SID_COOKIE_NAME] === msg.sessionId
            ? upgradeCookies[CHAT_KEY_COOKIE_NAME]
            : undefined);

        if (msg.type === 'chat:panel_state') {
          if (meta.role === 'super_admin' || meta.role === 'admin_kelurahan' || meta.role === 'cs') {
            const nextOpen = Boolean((msg as { open?: unknown }).open);
            if (meta.chatPanelOpen !== nextOpen) {
              meta.chatPanelOpen = nextOpen;
              broadcastAll({ type: 'presence:update', payload: getPresencePayload() });
            }
          }
          return;
        }

        const wsUser = meta.userId ? db.users.find((u) => u.id === meta.userId) : undefined;
        const isWsAuthorizedAdmin = Boolean(
          msg.sessionId && wsUser && canAdminAccessChatSession(wsUser, msg.sessionId)
        );
        const isAuthorizedSession =
          Boolean(msg.sessionId) &&
          isValidChatSessionId(msg.sessionId!) &&
          (isWsAuthorizedAdmin || verifyChatSessionKey(msg.sessionId!, effectiveChatKey));

        if (msg.type === 'chat:join') {
          if (!isAuthorizedSession) return;
          meta.sessionId = msg.sessionId;
          if (msg.senderName) meta.name = String(msg.senderName).trim().slice(0, 80);
          if (msg.senderEmail) meta.email = String(msg.senderEmail).trim().slice(0, 120);
          return;
        }

        if (msg.type === 'chat:typing' && msg.sessionId) {
          if (!isAuthorizedSession) return;
          const isStaffTyping =
            meta.role === 'super_admin' || meta.role === 'admin_kelurahan' || meta.role === 'cs';
          const safeTypingRole = isStaffTyping ? 'admin' : 'warga';
          const typingRoleLabel =
            meta.role === 'cs'
              ? 'CS Layanan Pengaduan'
              : meta.role === 'admin_kelurahan'
                ? 'Admin Kelurahan'
                : meta.role === 'super_admin'
                  ? 'Admin Kecamatan'
                  : 'Warga';
          broadcastToSessionAndAdmins(msg.sessionId, {
            type: 'chat:typing',
            payload: {
              sessionId: msg.sessionId,
              senderRole: safeTypingRole,
              senderName:
                meta.name ||
                wsUser?.namaLengkap ||
                String(msg.senderName || typingRoleLabel).slice(0, 80),
              senderRoleLabel: typingRoleLabel,
              isTyping: Boolean(msg.isTyping),
            },
          });
          return;
        }

        if (msg.type === 'chat:message' && msg.sessionId) {
          if (!isAuthorizedSession) return;
          const imgCheck = sanitizeChatImageUrl((msg as { imageUrl?: unknown }).imageUrl);
          if (imgCheck.error) return;
          const cleanImageUrl = imgCheck.value;
          const cleanText = String(msg.text || '').trim().slice(0, 2000);
          if (!cleanText && !cleanImageUrl) return;
          const sessionPreview = cleanText || '[Foto Lampiran]';

          const senderRole: 'admin' | 'warga' = isWsAuthorizedAdmin ? 'admin' : 'warga';

          const nowIso = new Date().toISOString();
          const rawResolvedEmail = String(msg.senderEmail || meta.email || '').trim().slice(0, 120);
          const resolvedEmail = rawResolvedEmail || undefined;
          const cleanSenderName = String(
            msg.senderName ||
              meta.name ||
              (senderRole === 'admin' ? 'Super Admin Satgas Linmas' : 'Warga')
          )
            .trim()
            .slice(0, 80);
          let chatSess = db.chatSessions.find((s) => s.sessionId === msg.sessionId);
          if (chatSess?.status === 'ditutup') return;

          if (senderRole === 'admin' && wsUser) {
            const own = getChatOwnership(msg.sessionId);
            if (own.handlerRole && !isUserChatHandlerOwner(wsUser, msg.sessionId)) {
              return;
            }
            if (!own.handlerRole) {
              claimChatOwnership(msg.sessionId, wsUser, nowIso);
            }
          }

          const newMsg: ChatMessage = {
            id: `msg-${crypto.randomUUID().slice(0, 8)}`,
            sessionId: msg.sessionId,
            senderName: cleanSenderName,
            senderEmail: senderRole === 'warga' ? resolvedEmail : undefined,
            senderRole,
            text: cleanText,
            ...(cleanImageUrl ? { imageUrl: cleanImageUrl } : {}),
            timestamp: nowIso,
          };

          db.chatMessages.push(newMsg);

          if (!chatSess) {
            chatSess = {
              sessionId: msg.sessionId,
              wargaName: senderRole === 'warga' ? newMsg.senderName : 'Warga',
              wargaEmail: senderRole === 'warga' ? resolvedEmail : undefined,
              lastMessageAt: nowIso,
              lastMessageText: sessionPreview,
              unreadByAdmin: senderRole === 'warga' ? 1 : 0,
              status: senderRole === 'admin' ? 'aktif' : 'menunggu',
              ...(senderRole === 'admin' ? { acceptedBy: cleanSenderName, acceptedAt: nowIso } : {}),
            };
            db.chatSessions.unshift(chatSess);
          } else {
            chatSess.lastMessageAt = nowIso;
            chatSess.lastMessageText = sessionPreview;
            if (senderRole === 'warga') {
              chatSess.wargaName = newMsg.senderName;
              if (resolvedEmail) chatSess.wargaEmail = resolvedEmail;
              chatSess.unreadByAdmin += 1;
              if (!chatSess.status) chatSess.status = 'menunggu';
            } else {
              chatSess.unreadByAdmin = 0;
              if (!chatSess.status || chatSess.status === 'menunggu') {
                chatSess.status = 'aktif';
                chatSess.acceptedBy = cleanSenderName;
                chatSess.acceptedAt = nowIso;
              }
            }
          }
          const wsLiveChatNotifs: ReportNotification[] = [];
          if (senderRole === 'warga') {
            const chatTarget = getChatTarget(msg.sessionId);
            const notifyAdmins = db.users.filter((u) => {
              if ((u.status || 'Aktif') !== 'Aktif') return false;
              if (u.role === 'super_admin' || u.role === 'cs') return true;
              if (
                chatTarget.targetType === 'kelurahan' &&
                chatTarget.targetKelurahan &&
                u.role === 'admin_kelurahan' &&
                u.kelurahan === chatTarget.targetKelurahan
              ) {
                return true;
              }
              return false;
            });
            const targetLabel =
              chatTarget.targetType === 'kelurahan' && chatTarget.targetKelurahan
                ? `Kel. ${chatTarget.targetKelurahan}`
                : 'Kecamatan';
            for (const adm of notifyAdmins) {
              const nf: ReportNotification = {
                id: `notif-${crypto.randomUUID().slice(0, 8)}`,
                userId: adm.id,
                reportId: msg.sessionId,
                ticketNumber: 'LIVE CHAT',
                judul: `Live Chat (${targetLabel}) · ${cleanSenderName}`,
                tahap: 'Proses Verifikasi',
                message: sessionPreview.slice(0, 140),
                actorName: cleanSenderName,
                type: 'internal_chat',
                read: false,
                createdAt: nowIso,
              };
              db.notifications.unshift(nf);
              wsLiveChatNotifs.push(nf);
            }
          } else if (chatSess.wargaEmail) {
            const targetEmail = chatSess.wargaEmail.trim().toLowerCase();
            const matchedCitizen = db.users.find(
              (u) =>
                (u.status || 'Aktif') === 'Aktif' &&
                u.role !== 'super_admin' &&
                (u.email || '').trim().toLowerCase() === targetEmail
            );
            if (matchedCitizen) {
              const nf: ReportNotification = {
                id: `notif-${crypto.randomUUID().slice(0, 8)}`,
                userId: matchedCitizen.id,
                reportId: msg.sessionId,
                ticketNumber: 'LIVE CHAT',
                judul: `Balasan Live Chat · ${cleanSenderName}`,
                tahap: 'Tindak Lanjut',
                message: sessionPreview.slice(0, 140),
                actorName: cleanSenderName,
                type: 'internal_chat',
                read: false,
                createdAt: nowIso,
              };
              db.notifications.unshift(nf);
              wsLiveChatNotifs.push(nf);
            }
          }
          saveDatabase();

          broadcastToSessionAndAdmins(msg.sessionId, {
            type: 'chat:message',
            payload: newMsg,
          });
          broadcastToSessionAndAdmins(msg.sessionId, {
            type: 'chat:session_updated',
            payload: attachChatTarget(chatSess),
          });
          for (const nf of wsLiveChatNotifs) {
            broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
          }
        }
      } catch {
        // Ignore malformed websocket frames
      }
    });

    ws.on('close', () => {
      wsClients.delete(meta);
      if (meta.role === 'super_admin' || meta.role === 'admin_kelurahan' || meta.role === 'cs') {
        broadcastAll({ type: 'presence:update', payload: getPresencePayload() });
      }
    });
  });

  let lastPresenceKey = '';
  const initialPresence = getPresencePayload();
  lastPresenceKey = `${initialPresence.adminOnline}:${initialPresence.statusLabel}:${initialPresence.mode}`;
  const presenceIntervalTimer = setInterval(() => {
    const next = getPresencePayload();
    const key = `${next.adminOnline}:${next.statusLabel}:${next.mode}`;
    if (key !== lastPresenceKey) {
      lastPresenceKey = key;
      broadcastAll({ type: 'presence:update', payload: next });
    }
  }, 30_000);

  // Periodic non-blocking WAL checkpoint so SQLite log file stays compact under public load
  const walCheckpointTimer = setInterval(() => {
    dbManager.checkpointWalPassive();
  }, 15 * 60 * 1000);

  let shuttingDown = false;
  const gracefulShutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[SiMandja] Menerima ${signal}, menutup server secara aman...`);
    clearTimeout(initialSweepTimer);
    clearInterval(sweepIntervalTimer);
    clearInterval(presenceIntervalTimer);
    clearInterval(walCheckpointTimer);
    stopTelegramPollingLoop();
    try {
      wss.close();
    } catch {
      // ignore close error
    }
    try {
      await dbManager.flushPending();
    } catch (err) {
      console.error('[SiMandja] Gagal flush database saat shutdown:', err);
    }
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.once('SIGTERM', () => {
    void gracefulShutdown('SIGTERM');
  });
  process.once('SIGINT', () => {
    void gracefulShutdown('SIGINT');
  });

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`LAPOR SiMandja server listening on http://0.0.0.0:${PORT}`);
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('[SiMandja] Unhandled promise rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[SiMandja] Uncaught exception:', err);
  void dbManager
    .flushPending()
    .catch(() => null)
    .finally(() => {
      process.exit(1);
    });
});

startServer();
