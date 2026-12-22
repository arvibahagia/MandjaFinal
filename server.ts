import 'dotenv/config';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import * as webpushNamespace from 'web-push';
const webpush = (
  (webpushNamespace as unknown as { default?: typeof webpushNamespace }).default || webpushNamespace
) as typeof webpushNamespace;
import { WebSocket, WebSocketServer } from 'ws';

import { GoogleGenAI, Type } from '@google/genai';
import {
  DatabaseManager,
  DEFAULT_MAINTENANCE_CONFIG,
  DEFAULT_TTE_SETTINGS,
  generateMysqlDumpSql,
  normalizeTteSettings,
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

const DEFAULT_SUPER_ADMIN_HASH =
  '$2b$10$25rg/YQQUP2y8uTlYsMDRuqXOQ9bl1nq6sEmGh3Pezj0BNjnbpqXm';
const DEFAULT_SATGAS_STAFF_HASH =
  '$2b$10$25rg/YQQUP2y8uTlYsMDRuqXOQ9bl1nq6sEmGh3Pezj0BNjnbpqXm';

function getSuperAdminPasswordHash(): string {
  const envPw = process.env.SUPER_ADMIN_PASSWORD?.trim();
  if (envPw) return bcrypt.hashSync(envPw, 10);
  return DEFAULT_SUPER_ADMIN_HASH;
}

function getSatgasDefaultPasswordHash(): string {
  const envPw = process.env.DEFAULT_STAFF_PASSWORD?.trim();
  if (envPw) return bcrypt.hashSync(envPw, 10);
  return DEFAULT_SATGAS_STAFF_HASH;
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
    } else if (process.env.SUPER_ADMIN_PASSWORD?.trim()) {
      superUsr.passwordHash = getSuperAdminPasswordHash();
    }
    superUsr.emailVerified = true;
    superUsr.status = 'Aktif';
  }
  const builtInStaffUsernames = new Set([
    'admin',
    'admin_jatihandap',
    'admin_pasirimpun',
    'admin_sindangjaya',
    'admin_karangpamulang',
    ...SATGAS_KECAMATAN_SEED_ACCOUNTS.map((a) => a.username.toLowerCase()),
  ]);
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

function sendCachedPublicJson(
  req: Request,
  res: Response,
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
    if (publicResponseCache.size > 64) {
      publicResponseCache.clear();
    }
    publicResponseCache.set(cacheKey, entry);
  }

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

function saveDatabase() {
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
interface LoginAttemptState {
  count: number;
  lockUntil: number;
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
    parts.push('Secure', 'SameSite=None', 'Partitioned');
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
  if (!/[A-Z]/.test(pw)) return false;
  if (!/[a-z]/.test(pw)) return false;
  if (!/[0-9]/.test(pw)) return false;
  return true;
}

function getServerClockOutLock(
  shift: 'Pagi' | 'Malam' | 'Non Shift',
  waktuMasukIso: string,
  now = new Date()
): { allowed: boolean; reason?: string } {
  if (shift === 'Non Shift') return { allowed: true };
  const inMs = new Date(waktuMasukIso).getTime();
  if (Number.isNaN(inMs)) return { allowed: true };

  const WIB_OFFSET_MS = 7 * 3600 * 1000;
  const nowWibMs = now.getTime() + WIB_OFFSET_MS;
  const inWib = new Date(inMs + WIB_OFFSET_MS);
  const y = inWib.getUTCFullYear();
  const m = inWib.getUTCMonth();
  const d = inWib.getUTCDate();
  const h = inWib.getUTCHours();

  if (shift === 'Pagi') {
    const unlockWibMs = Date.UTC(y, m, d, 19, 0, 0);
    if (nowWibMs < unlockWibMs) {
      return {
        allowed: false,
        reason:
          'Absensi Shift Pagi (07:00–19:00 WIB) pulang pukul 19:00 WIB. Sebelum pukul 19:00 WIB belum bisa absen pulang.',
      };
    }
    return { allowed: true };
  }

  const unlockWibMs = h >= 12 ? Date.UTC(y, m, d + 1, 7, 0, 0) : Date.UTC(y, m, d, 7, 0, 0);
  if (nowWibMs < unlockWibMs) {
    return {
      allowed: false,
      reason:
        'Absensi Shift Malam (19:00–07:00 WIB) pulang pukul 07:00 WIB. Sebelum pukul 07:00 WIB belum bisa absen pulang.',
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
  // Lanjutan Piket Malam (termasuk lepas piket malam kedua) tetap aktif menerima laporan hingga pukul 07:00 WIB
  const isNightShiftCarryover =
    (!todayCode || todayCode === 'L') &&
    prevCode === 'M' &&
    (wib.hour < 7 || (wib.hour === 7 && wib.minute === 0));

  return { todayCode, prevCode, isNightShiftCarryover };
}

function getTodayWibIsoDate(): string {
  const wib = getServerWibDateParts();
  return `${wib.year}-${String(wib.month).padStart(2, '0')}-${String(wib.day).padStart(2, '0')}`;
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
  if (!schedInfo) return false;
  return (
    schedInfo.todayCode === 'P' ||
    schedInfo.todayCode === 'M' ||
    schedInfo.todayCode === 'N' ||
    schedInfo.isNightShiftCarryover
  );
}

function canUserViewReport(user: StoredUser, report: Report): boolean {
  if (user.role === 'super_admin') return true;
  if (user.role === 'pelapor') return report.userId === user.id;
  if (user.role === 'admin_kelurahan') {
    return !user.kelurahan || report.kelurahan === user.kelurahan;
  }
  if (user.role === 'anggota') {
    const isAssigned =
      Array.isArray(report.assignedUserIds) && report.assignedUserIds.includes(user.id);
    if (isLinmasRwUser(user)) {
      return (!user.kelurahan || report.kelurahan === user.kelurahan) && isAssigned;
    }
    if (isAssigned) return true;
    // Anggota Satgas Linmas Kecamatan / Satlinmas Kelurahan yang sedang piket/bertugas dapat memantau
    // semua kejadian laporan non-spam di wilayah tugasnya; anggota yang sedang libur/lepas piket/izin tidak.
    if (!report.isSpam && isAnggotaScheduledOrClockedIn(user.id)) {
      const isSatgasKecamatan =
        user.memberCategory === 'satgas' ||
        user.unitTugas === 'Satgas Linmas Kecamatan' ||
        !user.kelurahan;
      if (isSatgasKecamatan) return true;
      return report.kelurahan === (user.kelurahan || user.unitTugas);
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

  // 2. Cek absensi aktif (sedang clock-in / bertugas)
  const active = db.attendance
    .filter((a) => a.userId === userId && a.status === 'Bertugas')
    .sort((a, b) => new Date(b.waktuMasuk).getTime() - new Date(a.waktuMasuk).getTime())[0];

  if (active) {
    if (active.shift === 'Non Shift') {
      return {
        isOnDuty: true,
        dutyType: 'Non Shift',
        label: 'Sedang Non Shift (08:00–16:00 WIB / Fleksibel)',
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

const OFFICE_GEOFENCE_RADIUS_METERS = 150;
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
  accuracyMeters?: number
): {
  inside: boolean;
  nearestKelurahan: Kelurahan;
  nearestOfficeName: string;
  distanceMeters: number;
  distanceKm: number;
  maxRadiusMeters: number;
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

  let nearestOffice = MANDALAJATI_OFFICE_POINTS[0];
  let minDistMeters = Infinity;
  let insideAnyOffice = false;

  for (const office of MANDALAJATI_OFFICE_POINTS) {
    const distMeters = haversineDistanceMeters(lat, lng, office.lat, office.lng);
    if (distMeters < minDistMeters) {
      minDistMeters = distMeters;
      nearestOffice = office;
    }
    if (!accuracyTooLow && distMeters <= office.radiusMeters + accuracyBufferMeters) {
      insideAnyOffice = true;
    }
  }

  const roundedMeters = Number.isFinite(minDistMeters) ? Math.round(minDistMeters) : 999999;

  return {
    inside: insideAnyOffice,
    nearestKelurahan: nearestOffice.kelurahan,
    nearestOfficeName: nearestOffice.officeName,
    distanceMeters: roundedMeters,
    distanceKm: Math.round((roundedMeters / 1000) * 100) / 100,
    maxRadiusMeters: nearestOffice.radiusMeters,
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
    if (Math.abs(now - s.timestamp) > 90_000) {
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

function sanitizeUser(u: StoredUser) {
  const resolvedUnit = u.unitTugas || u.kelurahan;
  const resolvedCategory: MemberCategory | undefined =
    u.role === 'anggota'
      ? u.memberCategory ||
        (resolvedUnit === 'Satgas Linmas Kecamatan' || !u.kelurahan ? 'satgas' : 'satlinmas')
      : undefined;
  return {
    id: u.id,
    username: u.username,
    namaLengkap: u.namaLengkap,
    email: u.email,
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
    faceRegistered: Boolean(u.faceRegistered),
    faceSampleUrl: u.faceSampleUrl,
    faceRegisteredAt: u.faceRegisteredAt,
    dutyStatus: u.role === 'anggota' ? getAnggotaDutyStatus(u.id) : undefined,
    activeSessionCount: db.sessions.filter(
      (s) => s.userId === u.id && !isSessionExpired(s.createdAt)
    ).length,
    createdAt: u.createdAt,
  };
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
  msgTimestamps: number[];
}

const wsClients = new Set<WsClientMeta>();

function getPresencePayload() {
  let connectedAdmins = 0;
  for (const client of wsClients) {
    if (client.ws.readyState === WebSocket.OPEN && client.role === 'super_admin') {
      connectedAdmins += 1;
    }
  }
  const scheduled = getScheduledChatStatus();
  const mode = db.chatPresenceMode || 'auto';
  const adminOnline =
    mode === 'online'
      ? true
      : mode === 'standby'
        ? false
        : scheduled.adminOnline;
  const reason =
    mode === 'online'
      ? 'Mode Online manual diaktifkan oleh Super Admin'
      : mode === 'standby'
        ? 'Mode Siap Siaga manual diaktifkan oleh Super Admin'
        : scheduled.reason;
  return {
    adminOnline,
    statusLabel: adminOnline ? 'Online' : 'Siap Siaga Untuk Anda',
    connectedAdmins: adminOnline ? Math.max(connectedAdmins, 1) : connectedAdmins,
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

function runSlaEscalationSweep() {
  try {
    if (!Array.isArray(db.slaAlertedKeys)) db.slaAlertedKeys = [];
    const nowMs = Date.now();
    let changed = false;
    const pushedNotifs: ReportNotification[] = [];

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

      recordAuditLog(null, {
        action: 'Eskalasi SLA Otomatis',
        category: 'laporan',
        targetId: report.id,
        targetLabel: report.ticketNumber,
        details: `Tiket ${report.ticketNumber} (${report.urgensi}, ${report.kelurahan}) melewati target SLA +${overdueStr} di tahap ${report.tahap}.`,
      });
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
  const officerData = JSON.stringify({
    type: 'report:updated',
    payload: sanitizeReportForTracking(report),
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
      (usr.role === 'admin_kelurahan' && (!usr.kelurahan || usr.kelurahan === activity.unitTugas)) ||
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
      (usr.role === 'admin_kelurahan' && (!usr.kelurahan || usr.kelurahan === leave.unitTugas)) ||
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
        (!usr.kelurahan ||
          usr.kelurahan === finding.kelurahan ||
          usr.kelurahan === finding.unitTugas)) ||
      usr.id === finding.userId;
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

function broadcastToSessionAndAdmins(sessionId: string, event: Record<string, unknown>) {
  const adminData = JSON.stringify(event);
  let nonAdminData = adminData;
  if (event.type === 'chat:message' && event.payload && typeof event.payload === 'object') {
    const { senderEmail: _email, ...publicMsg } = event.payload as Record<string, unknown>;
    nonAdminData = JSON.stringify({ ...event, payload: publicMsg });
  } else if (event.type === 'chat:session_updated' && event.payload && typeof event.payload === 'object') {
    const { wargaEmail: _email, ...publicSess } = event.payload as Record<string, unknown>;
    nonAdminData = JSON.stringify({ ...event, payload: publicSess });
  }
  for (const client of wsClients) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    if (client.role === 'super_admin') {
      client.ws.send(adminData);
    } else if (client.sessionId === sessionId) {
      client.ws.send(nonAdminData);
    }
  }
  if (
    event.type === 'chat:message' &&
    event.payload &&
    typeof event.payload === 'object' &&
    (event.payload as { senderRole?: string }).senderRole === 'warga'
  ) {
    const p = event.payload as { senderName?: string; text?: string; id?: string };
    const superAdmins = db.users.filter((u) => u.role === 'super_admin' && (u.status || 'Aktif') === 'Aktif');
    for (const sa of superAdmins) {
      void sendWebPushToUser(sa.id, {
        title: `Pesan Warga · ${p.senderName || 'Pengunjung'}`,
        body: p.text ? p.text.slice(0, 140) : 'Mengirim foto lampiran di Layanan Pengaduan Langsung.',
        url: '/admin?tab=chat',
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
      req.path === '/api/auth/me' ||
      req.path.startsWith('/api/reports') ||
      req.path.startsWith('/api/attendance') ||
      req.path.startsWith('/api/internal-chat') ||
      req.path.startsWith('/api/chat/sessions') ||
      req.path.startsWith('/api/chat/messages')
    ) {
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('Pragma', 'no-cache');
    }
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob: https: https://*.basemaps.cartocdn.com https://server.arcgisonline.com https://*.tile.openstreetmap.org",
        "connect-src 'self' ws: wss:",
        "frame-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ')
    );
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
      p === '/api/auth/profile'
    ) {
      uploadJsonParser(req, res, next);
      return;
    }
    defaultJsonParser(req, res, next);
  });

  app.get('/api/health', (_req, res) => {
    const status = dbManager.getStatus(db);
    res.json({ ok: true, database: status.label, driver: status.driver });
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
      res.status(503).json({
        error: 'Data perkiraan cuaca real-time sementara tidak dapat diambil. Silakan coba lagi.',
        detail: err instanceof Error ? err.message : 'weather_unavailable',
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

    // Real geographic hazard registry grounded in BPBD Kota Bandung, BPS Podes, & KBU topography
    const hazardZones = [
      {
        id: 'hz-jt-01',
        name: 'Koridor Tebingan & Kirmir Jl. Jatihandap Utara',
        kelurahan: 'Jatihandap',
        hazardType: 'Tanah Longsor',
        riskLevel: 'Tinggi',
        lat: -6.8898,
        lng: 107.6648,
        radiusMeters: 360,
        elevationNote: 'Kontur lereng curam penyangga Kawasan Bandung Utara (KBU)',
        mitigation: 'Pantau retakan tebing & kirmir saat hujan berdurasi >2 jam; siapkan jalur evakuasi RW.',
      },
      {
        id: 'hz-jt-02',
        name: 'Bantaran Sungai Cidurian / Cikadut — Jatihandap',
        kelurahan: 'Jatihandap',
        hazardType: 'Banjir / Genangan',
        riskLevel: 'Tinggi',
        lat: -6.8962,
        lng: 107.6665,
        radiusMeters: 320,
        elevationNote: 'Titik limpasan banjir cileuncang dan sedimentasi lumpur dari hulu',
        mitigation: 'Jaga kebersihan gorong-gorong; hindari melintas saat debit aliran sungai meningkat tajam.',
      },
      {
        id: 'hz-jt-03',
        name: 'Akses Perbukitan Cicaheum – Jatihandap Barat',
        kelurahan: 'Jatihandap',
        hazardType: 'Angin Kencang',
        riskLevel: 'Sedang',
        lat: -6.8948,
        lng: 107.6621,
        radiusMeters: 280,
        elevationNote: 'Pepohonan tinggi di sepanjang bahu jalan rawan dahan patah saat pancaroba',
        mitigation: 'Hindari berteduh di bawah pohon besar/baliho saat angin kencang disertai hujan.',
      },
      {
        id: 'hz-pi-01',
        name: 'Lereng Utara KBU — Pasir Impun Atas',
        kelurahan: 'Pasir Impun',
        hazardType: 'Tanah Longsor',
        riskLevel: 'Tinggi',
        lat: -6.8879,
        lng: 107.6788,
        radiusMeters: 400,
        elevationNote: 'Zona perbukitan utara dengan kemiringan tinggi dan limpasan air permukaan',
        mitigation: 'Cek stabilitas tembok penahan tanah (TPT) dan saluran resapan secara berkala.',
      },
      {
        id: 'hz-pi-02',
        name: 'Saluran Drainase Utama Jl. Pasir Impun Tengah',
        kelurahan: 'Pasir Impun',
        hazardType: 'Banjir / Genangan',
        riskLevel: 'Sedang',
        lat: -6.8935,
        lng: 107.6768,
        radiusMeters: 300,
        elevationNote: 'Aliran air cepat dari utara menuruni jalur jalan menuju A.H. Nasution',
        mitigation: 'Kerja bakti normalisasi sedimentasi dan pembukaan mulut air sebelum puncak hujan.',
      },
      {
        id: 'hz-pi-03',
        name: 'Jalur Pohon Penyangga Pasir Impun Timur',
        kelurahan: 'Pasir Impun',
        hazardType: 'Angin Kencang',
        riskLevel: 'Sedang',
        lat: -6.8922,
        lng: 107.6805,
        radiusMeters: 270,
        elevationNote: 'Koridor angin lembah lereng utara rawan pohon tumbang',
        mitigation: 'Koordinasikan pemangkasan berkala pohon rapuh bersama Satgas Linmas & DPKP.',
      },
      {
        id: 'hz-sj-01',
        name: 'Tebingan Permukiman Sindangjaya Utara (Perbatasan KBU)',
        kelurahan: 'Sindangjaya',
        hazardType: 'Tanah Longsor',
        riskLevel: 'Tinggi',
        lat: -6.8946,
        lng: 107.6868,
        radiusMeters: 380,
        elevationNote: 'Kontur berbukit menuju Sindanglaya rawan kirmir roboh & erosi tebing',
        mitigation: 'Laporkan segera retakan tanah atau rembesan air keruh di dinding penahan tanah.',
      },
      {
        id: 'hz-sj-02',
        name: 'Simpul Drainase Jl. Sindangjaya – Arcamanik',
        kelurahan: 'Sindangjaya',
        hazardType: 'Banjir / Genangan',
        riskLevel: 'Sedang',
        lat: -6.9021,
        lng: 107.6844,
        radiusMeters: 300,
        elevationNote: 'Titik pertemuan aliran permukaan saat curah hujan intensitas tinggi',
        mitigation: 'Pantau elevasi air di jembatan kecil dan pastikan bebas tumpukan sampah.',
      },
      {
        id: 'hz-sj-03',
        name: 'Kawasan Terbuka Sindangjaya Timur',
        kelurahan: 'Sindangjaya',
        hazardType: 'Angin Kencang',
        riskLevel: 'Sedang',
        lat: -6.8988,
        lng: 107.6889,
        radiusMeters: 290,
        elevationNote: 'Hembusan angin kencang musiman dari kaki Gunung Manglayang',
        mitigation: 'Periksa kekuatan atap seng/kanopi ringan dan jaringan kabel udara sekitar rumah.',
      },
      {
        id: 'hz-kp-01',
        name: 'Koridor Genangan Jl. A.H. Nasution – Pasir Impun Barat',
        kelurahan: 'Karangpamulang',
        hazardType: 'Banjir / Genangan',
        riskLevel: 'Tinggi',
        lat: -6.9016,
        lng: 107.6736,
        radiusMeters: 340,
        elevationNote: 'Titik cekungan penerima aliran air dari Pasir Impun dan Jatihandap',
        mitigation: 'Waspadai genangan cepat saat hujan deras; atur lalu lintas bersama Linmas & Dishub.',
      },
      {
        id: 'hz-kp-02',
        name: 'Permukiman Padat Karangpamulang RW 02 – RW 05',
        kelurahan: 'Karangpamulang',
        hazardType: 'Kebakaran',
        riskLevel: 'Sedang',
        lat: -6.8976,
        lng: 107.6725,
        radiusMeters: 280,
        elevationNote: 'Kepadatan hunian tinggi dengan gang sempit memerlukan kesiagaan APAR & hidran',
        mitigation: 'Periksa instalasi listrik berkala, sediakan APAR tingkat RW, dan jaga akses mobil damkar.',
      },
      {
        id: 'hz-kp-03',
        name: 'Saluran Pembatas Karangpamulang Selatan',
        kelurahan: 'Karangpamulang',
        hazardType: 'Banjir / Genangan',
        riskLevel: 'Sedang',
        lat: -6.9001,
        lng: 107.6778,
        radiusMeters: 270,
        elevationNote: 'Penyempitan saluran drainase permukiman saat hujan deras berkepanjangan',
        mitigation: 'Laksanakan gerebek sedimen rutin dan hindari pembuangan sampah ke saluran air.',
      },
    ];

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

    const cleanUsername = String(req.query.username ?? '')
      .trim()
      .toLowerCase()
      .replace(/^@+/, '');
    const cleanEmail = String(req.query.email ?? '').trim().toLowerCase();

    const usernameTaken = Boolean(
      cleanUsername &&
        db.users.some((u) => u.username.trim().toLowerCase() === cleanUsername)
    );
    const emailTaken = Boolean(
      cleanEmail && db.users.some((u) => u.email.trim().toLowerCase() === cleanEmail)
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
    const challengeId = `mc-${crypto.randomBytes(12).toString('hex')}`;
    mathChallengeStore.set(challengeId, {
      a,
      b,
      answer: a + b,
      expiresAt: now + MATH_CHALLENGE_TTL_MS,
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

  // Auth: Register (Strict Validation, Strong Password, IP Rate Limit, Server-Verified Addition Math Verification)
  app.post('/api/auth/register', async (req, res) => {
    const ip = getClientIp(req);
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;
    const regState = registerAttemptStore.get(ip) || { timestamps: [] };
    regState.timestamps = regState.timestamps.filter((t) => now - t < windowMs);
    if (regState.timestamps.length >= 5) {
      res.status(429).json({
        error:
          'Batas pendaftaran dari perangkat ini tercapai sementara. Silakan coba lagi dalam beberapa menit.',
      });
      return;
    }

    const {
      username,
      namaLengkap,
      email,
      password,
      confirmPassword,
      mathChallengeId,
      mathAnswer,
    } = req.body ?? {};
    const cleanUsername = String(username ?? '')
      .trim()
      .toLowerCase()
      .replace(/^@+/, '');
    const cleanName = String(namaLengkap ?? '').trim().replace(/\s+/g, ' ');
    const cleanEmail = String(email ?? '').trim().toLowerCase();
    const rawPassword = String(password ?? '');

    if (!/^[a-z0-9_]{4,24}$/.test(cleanUsername)) {
      res.status(400).json({
        error:
          'Username harus 4–24 karakter dan hanya boleh huruf kecil, angka, atau garis bawah (_).',
      });
      return;
    }
    if (!cleanName || cleanName.length < 3 || /[<>{}]/.test(cleanName)) {
      res.status(400).json({ error: 'Nama Lengkap sesuai KTP wajib diisi minimal 3 karakter.' });
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Format email aktif tidak valid.' });
      return;
    }
    if (!isStrongPassword(rawPassword)) {
      res.status(400).json({
        error:
          'Kata sandi harus minimal 8 karakter serta mengandung huruf besar, huruf kecil, dan angka.',
      });
      return;
    }
    if (rawPassword !== String(confirmPassword ?? '')) {
      res.status(400).json({ error: 'Kata sandi dan Ulangi Kata Sandi tidak cocok.' });
      return;
    }

    // Server-side addition math verification (single-use, expiring, max 3 wrong guesses)
    const cleanChallengeId = String(mathChallengeId ?? '').trim();
    const rawAnswerStr = String(mathAnswer ?? '').trim();
    if (!cleanChallengeId || !/^-?\d{1,4}$/.test(rawAnswerStr)) {
      res.status(400).json({
        error: 'Harap isi jawaban verifikasi matematika pertambahan dengan angka yang benar.',
        mathError: true,
      });
      return;
    }
    const challenge = mathChallengeStore.get(cleanChallengeId);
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

    const usernameTaken = db.users.some((u) => u.username.trim().toLowerCase() === cleanUsername);
    const emailTaken = db.users.some((u) => u.email.trim().toLowerCase() === cleanEmail);
    if (usernameTaken || emailTaken) {
      let duplicateMessage = 'Username / email sudah terdaftar. Akun Anda tetap aman tersimpan, silakan login.';
      if (usernameTaken && emailTaken) {
        duplicateMessage =
          'Username / email sudah terdaftar. Akun yang sudah ada tidak dapat dibuat kembali, silakan login.';
      } else if (usernameTaken) {
        duplicateMessage =
          'Username sudah terdaftar. Silakan gunakan username lain atau masuk ke akun Anda.';
      } else if (emailTaken) {
        duplicateMessage =
          'Email sudah terdaftar. Akun yang sudah ada tidak dapat dibuat kembali, silakan login.';
      }
      res.status(409).json({
        error: duplicateMessage,
        alreadyRegistered: true,
        usernameTaken,
        emailTaken,
      });
      return;
    }

    // Consume single-use math challenge so it cannot be replayed
    mathChallengeStore.delete(cleanChallengeId);

    regState.timestamps.push(now);
    pruneStore(registerAttemptStore);
    registerAttemptStore.set(ip, regState);

    const newUser: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      username: cleanUsername,
      namaLengkap: cleanName,
      email: cleanEmail,
      passwordHash: bcrypt.hashSync(rawPassword, 10),
      role: 'pelapor',
      status: 'Aktif',
      emailVerified: true,
      verificationToken: undefined,
      createdAt: new Date().toISOString(),
    };

    db.users.push(newUser);
    saveDatabase();

    res.status(201).json({
      message:
        'Selamat akun Anda berhasil didaftarkan! Silakan masuk menggunakan username atau email Anda.',
      email: cleanEmail,
      username: cleanUsername,
      verified: true,
    });
  });

  // Retired Legacy WhatsApp / Email Verification Endpoints (replaced by Addition Math Verification at registration)
  app.post('/api/auth/verify-whatsapp', (_req, res) => {
    res.status(410).json({
      error:
        'Verifikasi WhatsApp telah dinonaktifkan. Verifikasi sekarang menggunakan soal matematika pertambahan saat pendaftaran.',
    });
  });

  app.post('/api/auth/verify-email', (_req, res) => {
    res.status(410).json({
      error:
        'Verifikasi kode email telah dinonaktifkan. Verifikasi sekarang menggunakan soal matematika pertambahan saat pendaftaran.',
    });
  });

  app.post('/api/auth/resend-verification', (_req, res) => {
    res.status(410).json({
      error:
        'Kirim ulang kode verifikasi telah dinonaktifkan. Akun yang terdaftar melalui verifikasi matematika langsung aktif.',
    });
  });

  // Auth: Login (No Verification Step — Brute-Force Lockout + Account Status + HttpOnly Session Cookie)
  app.post('/api/auth/login', async (req, res) => {
    const { identifier, password, rememberMe } = req.body ?? {};
    const cleanId = String(identifier ?? '')
      .trim()
      .toLowerCase()
      .replace(/^@(?=[^@]+$)/, '');
    const rawPassword = String(password ?? '');
    const ip = getClientIp(req);

    if (!cleanId || !rawPassword) {
      res.status(400).json({ error: 'Username/Email dan Kata Sandi wajib diisi.' });
      return;
    }

    const accountAttemptKey = `acct:${ip}:${cleanId}`;
    const ipAttemptKey = `ip:${ip}`;
    const now = Date.now();
    const currentAccountAttempt = loginAttemptStore.get(accountAttemptKey);
    const currentIpAttempt = loginAttemptStore.get(ipAttemptKey);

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

    const user = db.users.find(
      (u) => u.username.toLowerCase() === cleanId || u.email.toLowerCase() === cleanId
    );

    const passwordMatched = user
      ? bcrypt.compareSync(rawPassword, user.passwordHash)
      : (() => {
          bcrypt.compareSync(rawPassword, DEFAULT_SATGAS_STAFF_HASH);
          return false;
        })();

    if (!user || !passwordMatched) {
      const prevAccountCount =
        currentAccountAttempt && currentAccountAttempt.lockUntil === 0
          ? currentAccountAttempt.count
          : 0;
      const nextAccountCount = prevAccountCount + 1;

      const prevIpCount =
        currentIpAttempt && currentIpAttempt.lockUntil === 0 ? currentIpAttempt.count : 0;
      const nextIpCount = prevIpCount + 1;

      pruneStore(loginAttemptStore);

      if (nextIpCount >= 20) {
        loginAttemptStore.set(ipAttemptKey, {
          count: nextIpCount,
          lockUntil: now + 15 * 60 * 1000,
        });
      } else {
        loginAttemptStore.set(ipAttemptKey, { count: nextIpCount, lockUntil: 0 });
      }

      if (nextAccountCount >= 5) {
        loginAttemptStore.set(accountAttemptKey, {
          count: nextAccountCount,
          lockUntil: now + 10 * 60 * 1000,
        });
        res.status(429).json({
          error:
            'Terlalu banyak percobaan masuk yang gagal (5 kali). Akses masuk dikunci sementara selama 10 menit.',
        });
        return;
      }
      loginAttemptStore.set(accountAttemptKey, { count: nextAccountCount, lockUntil: 0 });

      if (nextIpCount >= 20) {
        res.status(429).json({
          error:
            'Terlalu banyak percobaan masuk yang gagal dari jaringan ini. Akses masuk dikunci sementara selama 15 menit.',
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
      user.emailVerified = true;
      user.verificationToken = undefined;
    }

    loginAttemptStore.delete(accountAttemptKey);

    db.sessions = db.sessions.filter((s) => !isSessionExpired(s.createdAt));
    const token = crypto.randomBytes(32).toString('hex');
    db.sessions.push({ token, userId: user.id, createdAt: new Date().toISOString() });
    saveDatabase();

    setAuthCookie(res, req, token, rememberMe !== false);
    res.json({ token, user: sanitizeUser(user) });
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

  // Auth: Update Profile (Requires currentPassword on password change + revokes other sessions)
  app.patch('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const {
      namaLengkap,
      avatarUrl,
      currentPassword,
      newPassword,
      kelurahan,
      rw,
      tahunPengangkatan,
    } = req.body ?? {};
    if (namaLengkap !== undefined) {
      const cleanName = String(namaLengkap).trim().replace(/\s+/g, ' ');
      if (cleanName.length < 3 || /[<>{}]/.test(cleanName)) {
        res.status(400).json({ error: 'Nama Lengkap minimal 3 karakter dan tidak boleh mengandung karakter khusus HTML.' });
        return;
      }
      user.namaLengkap = cleanName;
    }
    if (avatarUrl !== undefined) {
      const checkAvatar = sanitizeImageUrl(avatarUrl);
      if (!checkAvatar.valid) {
        res.status(400).json({ error: 'Format foto profil tidak diizinkan (gunakan gambar PNG/JPG/WebP yang valid).' });
        return;
      }
      user.avatarUrl = checkAvatar.value;
    }
    if (kelurahan !== undefined && kelurahan !== '' && kelurahan !== null) {
      if (!KELURAHAN_LIST.includes(kelurahan)) {
        res.status(400).json({ error: 'Pilihan kelurahan tidak valid.' });
        return;
      }
      if (user.role === 'admin_kelurahan' || user.role === 'anggota') {
        if (user.kelurahan && kelurahan !== user.kelurahan) {
          res.status(403).json({
            error:
              'Wilayah kelurahan tugas hanya dapat diubah oleh Super Admin Kecamatan demi menjaga batas kewenangan wilayah.',
          });
          return;
        }
      } else {
        user.kelurahan = kelurahan;
      }
    }
    if (rw !== undefined && isLinmasRwUser(user)) {
      user.rw = normalizeRwValue(rw);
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
      const curPw = String(currentPassword ?? '');
      if (!curPw || !bcrypt.compareSync(curPw, user.passwordHash)) {
        res.status(401).json({
          error: 'Kata sandi saat ini salah atau belum diisi.',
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
          if (user.memberCategory !== 'satgas') {
            ownedKta.unitTugas = user.kelurahan;
          }
        }
        if (isLinmasRwUser(user)) {
          ownedKta.rw = user.rw;
          ownedKta.memberCategory = 'linmas_rw';
        }
        if (tahunPengangkatan !== undefined) {
          ownedKta.tahunPengangkatan = user.tahunPengangkatan || ownedKta.tanggalTerbit.slice(0, 4);
        }
        syncExistingKtaWithUser(ownedKta, user);
        ownedKta.updatedAt = new Date().toISOString();
      }
    }
    saveDatabase();
    res.json({ user: sanitizeUser(user) });
  });

  // Public Statistics (RAM-cached + pre-compressed + ETag 304 for high citizen concurrency)
  app.get('/api/reports/public-stats', (req, res) => {
    sendCachedPublicJson(req, res, 'public-stats', 15, 60, () => {
      const total = db.reports.length;
      const selesai = db.reports.filter((r) => r.tahap === 'Selesai').length;
      const darurat = db.reports.filter((r) => r.urgensi === 'Darurat').length;
      const diproses = total - selesai;

      const byKelurahan = KELURAHAN_LIST.map((kel) => {
        const count = db.reports.filter((r) => r.kelurahan === kel).length;
        return {
          kelurahan: kel,
          count,
          percentage: total > 0 ? Math.round((count / total) * 100) : 0,
        };
      });

      const jenisCounts = new Map<string, number>();
      for (const j of JENIS_LAPORAN_LIST) jenisCounts.set(j, 0);
      for (const r of db.reports) {
        const key = JENIS_LAPORAN_LIST.includes(r.jenisLaporan) ? r.jenisLaporan : 'Lainnya (Sebutkan)';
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
        count: db.reports.filter((r) => r.tahap === tahap).length,
      }));

      const urgensiList: Urgensi[] = ['Darurat', 'Tinggi', 'Sedang', 'Rendah'];
      const byUrgensi = urgensiList.map((urgensi) => ({
        urgensi,
        count: db.reports.filter((r) => r.urgensi === urgensi).length,
      }));

      return {
        total,
        selesai,
        diproses,
        darurat,
        byKelurahan,
        byJenis,
        byTahap,
        byUrgensi,
      };
    });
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
          isSpam: false,
          progressHistory: [],
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        }));
      return { reports: publicReports };
    });
  });

  // Public Ticket Tracking (Rate-limited + strips reporter internal userId)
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
      if (user.role === 'super_admin' || user.role === 'admin_kelurahan') {
        return r;
      }
      if (user.role === 'anggota') {
        return sanitizeReportForTracking(r);
      }
      return sanitizeReportForPublic(r);
    });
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

    if (!judul || !kelurahan || !tanggalKejadian || !jenisLaporan || !isiLaporan || !lokasi || !urgensi) {
      res.status(400).json({ error: 'Harap lengkapi seluruh kolom wajib formulir laporan.' });
      return;
    }

    if (
      String(judul).trim().length > 200 ||
      String(isiLaporan).trim().length > 5000 ||
      String(lokasi).trim().length > 400 ||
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

    db.ticketCounter += 1;
    const ticketNumber = `SMJ-2026-${String(db.ticketCounter).padStart(3, '0')}`;
    const now = new Date();
    const nowIso = now.toISOString();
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
      lokasi: String(lokasi).trim(),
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
    for (const n of staffNotifs) {
      broadcastToUser(n.userId, { type: 'notification:created', payload: n });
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

  // Super Admin & Scoped Admin Kelurahan: Designate (Tunjuk) Anggota + Notify On-Duty / Non-Shift Anggota
  app.patch('/api/reports/:id/assign', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'admin_kelurahan') {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin Kelurahan yang berwenang menunjuk anggota penanganan.',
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
    if (user.role === 'admin_kelurahan' && user.kelurahan && report.kelurahan !== user.kelurahan) {
      res.status(403).json({
        error: `Admin Kelurahan ${user.kelurahan} hanya dapat mendisposisikan laporan wilayah ${user.kelurahan}.`,
      });
      return;
    }

    const { assignedUserIds } = req.body ?? {};
    const idList = Array.isArray(assignedUserIds)
      ? Array.from(new Set(assignedUserIds.map((v) => String(v))))
      : [];

    const validAnggota = db.users.filter((u) => {
      if (u.role !== 'anggota' || !idList.includes(u.id)) return false;
      if (user.role === 'admin_kelurahan' && user.kelurahan) {
        return (u.unitTugas || u.kelurahan) === user.kelurahan;
      }
      return true;
    });

    report.assignedUserIds = validAnggota.map((u) => u.id);
    report.assignedNames = validAnggota.map((u) => u.namaLengkap);
    report.assignedBy = validAnggota.length > 0 ? user.namaLengkap : undefined;
    report.assignedAt = validAnggota.length > 0 ? new Date().toISOString() : undefined;
    report.updatedAt = new Date().toISOString();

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

    saveDatabase();

    broadcastReportScoped(report);
    if (notifPelapor) {
      broadcastToUser(report.userId, { type: 'notification:created', payload: notifPelapor });
    }
    for (const agNotif of anggotaNotifs) {
      broadcastToUser(agNotif.userId, { type: 'notification:created', payload: agNotif });
    }

    res.json({ report });
  });

  // Update Report Progress (Admin / Designated On-Duty Anggota)
  app.post('/api/reports/:id/progress', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan', 'anggota'].includes(user.role)) {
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

    if (user.role === 'admin_kelurahan' && user.kelurahan && report.kelurahan !== user.kelurahan) {
      res.status(403).json({
        error: `Admin Kelurahan ${user.kelurahan} hanya dapat memproses laporan di wilayah ${user.kelurahan}.`,
      });
      return;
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
          ? db.users.filter((u) => u.role === 'anggota' && targetAnggotaIds.includes(u.id))
          : db.users.filter((u) => {
              if (u.role !== 'anggota') return false;
              const unit = u.unitTugas || u.kelurahan || 'Satgas Linmas Kecamatan';
              if (user.role === 'admin_kelurahan') {
                return unit === report.kelurahan;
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

    saveDatabase();

    broadcastReportScoped(report);
    broadcastToUser(report.userId, { type: 'notification:created', payload: notif });
    for (const agNotif of dispatchAnggotaNotifs) {
      broadcastToUser(agNotif.userId, { type: 'notification:created', payload: agNotif });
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

  // Notifications (only unseen/unread notifications are returned so seen ones never reappear)
  app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
    const list = db.notifications
      .filter((n) => n.userId === req.currentUser!.id && !n.read)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json({ notifications: list, unreadCount: list.length });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
    const target = db.notifications.find(
      (n) => n.id === req.params.id && n.userId === req.currentUser!.id
    );
    if (!target) {
      res.status(404).json({ error: 'Notifikasi tidak ditemukan.' });
      return;
    }
    target.read = true;
    saveDatabase();
    res.json({ notification: target });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    for (const n of db.notifications) {
      if (n.userId === req.currentUser!.id) n.read = true;
    }
    saveDatabase();
    res.json({ ok: true });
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
    let count = 0;
    for (const n of db.notifications) {
      if (n.userId === req.currentUser!.id && !n.read && idSet.has(n.id)) {
        n.read = true;
        count += 1;
      }
    }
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

    res.status(201).json({ report: sanitized, review });
  });

  app.post('/api/reports/:id/reviews/reply', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin') {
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
    if (user.role !== 'super_admin') {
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

    res.json({ report });
  });

  // Admin Kecamatan / Kelurahan: Mark or Unmark Report as Spam
  app.patch('/api/reports/:id/spam', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin' && user.role !== 'admin_kelurahan') {
      res.status(403).json({ error: 'Hanya Admin Kecamatan atau Admin Kelurahan yang dapat mengelola filter spam.' });
      return;
    }
    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Laporan tidak ditemukan.' });
      return;
    }
    if (user.role === 'admin_kelurahan' && user.kelurahan && report.kelurahan !== user.kelurahan) {
      res.status(403).json({
        error: `Admin Kelurahan ${user.kelurahan} hanya dapat memfilter laporan wilayah ${user.kelurahan}.`,
      });
      return;
    }
    const { isSpam, spamReason, reason } = req.body ?? {};
    const nextSpam = Boolean(isSpam);
    report.isSpam = nextSpam;
    report.spamReason = nextSpam
      ? String(spamReason || reason || 'Ditandai sebagai spam oleh admin').trim()
      : undefined;
    report.updatedAt = new Date().toISOString();
    saveDatabase();

    broadcastReportScoped(report);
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
    if (report.kasusDitutup) {
      res.status(400).json({
        error: 'Kasus laporan ini telah ditutup resmi oleh Super Admin sehingga eskalasi tidak dapat diajukan.',
      });
      return;
    }
    if (user.kelurahan && report.kelurahan !== user.kelurahan) {
      res.status(403).json({
        error: `Anda hanya dapat mengajukan bantuan untuk laporan wilayah Kelurahan ${user.kelurahan}.`,
      });
      return;
    }
    const { reason } = req.body ?? {};
    const cleanReason = String(reason ?? '').trim();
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
    if (user.role !== 'super_admin') {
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
    const cleanNote = String(note ?? '').trim() || (decision === 'Disetujui'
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
      (u) => u.role === 'admin_kelurahan' && u.kelurahan === report.kelurahan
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

    const { stage, catatan, fotoUrl } = req.body ?? {};
    const validStages: OfficerStage[] = ['Menuju Lokasi', 'Sedang Ditangani', 'Selesai'];
    if (!validStages.includes(stage)) {
      res.status(400).json({ error: 'Tahap petugas harus Menuju Lokasi, Sedang Ditangani, atau Selesai.' });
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
    const finalNote = String(catatan ?? '').trim() || defaultNotes[stage as OfficerStage];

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

    res.json({ report: responseReport });
  });

  // Super Admin & Scoped Admin Kelurahan: Anggota Directory / User Management
  app.get('/api/admin/users', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role === 'super_admin') {
      res.json({ users: db.users.map(sanitizeUser) });
      return;
    }
    if (user.role === 'admin_kelurahan' && user.kelurahan) {
      const scopedUsers = db.users
        .filter(
          (u) => u.role === 'anggota' && (u.unitTugas || u.kelurahan) === user.kelurahan
        )
        .map(sanitizeUser);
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
    const isAllowedKelurahanMember =
      actor.role === 'admin_kelurahan' &&
      Boolean(actor.kelurahan) &&
      target.role === 'anggota' &&
      (target.unitTugas || target.kelurahan) === actor.kelurahan;
    if (actor.role !== 'super_admin' && !isAllowedKelurahanMember) {
      res.status(403).json({
        error: 'Anda hanya berwenang mencabut sesi aktif akun Anggota di kelurahan Anda sendiri.',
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

  app.patch('/api/admin/users/:id', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    const isKelAdmin = actor.role === 'admin_kelurahan' && Boolean(actor.kelurahan);
    const targetBelongsToKel =
      target.role === 'anggota' && (target.unitTugas || target.kelurahan) === actor.kelurahan;
    if (actor.role !== 'super_admin' && (!isKelAdmin || !targetBelongsToKel)) {
      res.status(403).json({
        error: 'Anda hanya berwenang mengelola akun Anggota di kelurahan Anda sendiri.',
      });
      return;
    }

    const {
      namaLengkap,
      username,
      email,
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
    } = req.body ?? {};
    const nextRole: UserRole =
      actor.role === 'super_admin'
        ? role && ['pelapor', 'anggota', 'admin_kelurahan', 'super_admin'].includes(role)
          ? role
          : target.role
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

    let revokeTargetSessions = nextStatus !== 'Aktif';
    if (actor.role === 'super_admin' && typeof emailVerified === 'boolean') {
      target.emailVerified = emailVerified;
      if (!emailVerified) revokeTargetSessions = true;
    }
    if (password !== undefined && String(password).trim() !== '') {
      if (!isStrongPassword(String(password))) {
        res.status(400).json({
          error: 'Kata sandi baru minimal 8 karakter serta mengandung huruf besar, huruf kecil, dan angka.',
        });
        return;
      }
      target.passwordHash = bcrypt.hashSync(String(password), 10);
      revokeTargetSessions = true;
    }

    if (revokeTargetSessions) {
      db.sessions = db.sessions.filter(
        (s) => s.userId !== target.id || (target.id === actor.id && s.token === req.sessionToken)
      );
      if (target.id !== actor.id) {
        broadcastToUser(target.id, {
          type: 'session:revoked',
          payload: {
            userId: target.id,
            reason:
              nextStatus !== 'Aktif'
                ? `Status akun Anda diubah menjadi "${nextStatus}" oleh Admin.`
                : 'Kredensial akun Anda diperbarui oleh Admin.',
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
        }
        syncExistingKtaWithUser(existingKta, target);
      } else {
        ensureKtaForUser(db, target);
      }
    }
    saveDatabase();
    res.json({ user: sanitizeUser(target) });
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
      const remainingSuper = db.users.filter((u) => u.role === 'super_admin' && u.id !== target.id);
      if (remainingSuper.length === 0) {
        res.status(400).json({ error: 'Minimal harus terdapat satu akun Super Admin di sistem.' });
        return;
      }
    }

    db.users.splice(idx, 1);
    db.sessions = db.sessions.filter((s) => s.userId !== target.id);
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

  app.post('/api/admin/users', requireAuth, (req: AuthedRequest, res) => {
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
    if (!password || !isStrongPassword(String(password))) {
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
        ? role && ['pelapor', 'anggota', 'admin_kelurahan', 'super_admin'].includes(role)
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

    const created: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      username: cleanUser,
      namaLengkap: cleanName,
      email: cleanEmail,
      passwordHash: bcrypt.hashSync(String(password), 10),
      role: resolvedRole,
      status: resolvedStatus,
      kelurahan: resolvedKel,
      unitTugas: resolvedUnit,
      memberCategory: resolvedCategory,
      rw: resolvedRw,
      tahunPengangkatan: resolvedTahun,
      emailVerified: true,
      createdAt: new Date().toISOString(),
    };
    db.users.push(created);
    if (created.role === 'anggota') {
      ensureKtaForUser(db, created, { forceRecreate: true });
    }
    saveDatabase();
    res.status(201).json({ user: sanitizeUser(created) });
  });

  // Super Admin Database Status & SQL Backup Export (XAMPP / phpMyAdmin)
  app.get('/api/admin/database/status', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengakses status database.' });
      return;
    }
    res.json({ status: dbManager.getStatus(db) });
  });

  app.get('/api/admin/database/export-sql', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengekspor database SQL.' });
      return;
    }
    const sqlDump = generateMysqlDumpSql(db, dbManager.getMysqlDatabaseName());
    const dateStamp = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    res.setHeader('Content-Type', 'application/sql; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="simandja_xampp_${dateStamp}.sql"`
    );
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
    const cleanSlug =
      String(slug ?? '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-') ||
      String(judul)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') +
        '-' +
        Date.now().toString().slice(-4);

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
      post.slug = String(slug)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-');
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
    db.posts = db.posts.filter((p) => p.id !== req.params.id);
    db.postComments = db.postComments.filter((c) => c.postId !== req.params.id);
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

    res.json({ records, pattern: POLA_JADWAL_PIKET });
  });

  // Shift Schedules API (Kecamatan & 4 Kelurahans; Admin Kelurahan strictly scoped to own kelurahan for mutations)
  app.get('/api/schedules', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['anggota', 'admin_kelurahan', 'super_admin'].includes(user.role)) {
      res.status(403).json({
        error: 'Jadwal piket hanya tersedia untuk Anggota Satgas Linmas, Satlinmas Kelurahan, dan Admin.',
      });
      return;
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
    saveDatabase();

    broadcastToRoles(['super_admin', 'admin_kelurahan', 'anggota'], {
      type: 'schedule:updated',
      payload: schedule,
    });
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
        error: `Admin Kelurahan ${user.kelurahan || ''} hanya dapat menghapus jadwal piket di wilayah Kelurahan ${user.kelurahan || ''}.`,
      });
      return;
    }
    db.schedules.splice(idx, 1);
    saveDatabase();
    broadcastToRoles(['super_admin', 'admin_kelurahan', 'anggota'], {
      type: 'schedule:updated',
      payload: { deletedId: target.id },
    });
    res.json({ ok: true, id: target.id });
  });

  app.post('/api/schedules/extract-from-photo', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin Kelurahan yang dapat mengimpor jadwal piket dari foto.',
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
      res.status(400).json({ error: 'Unit tugas tujuan tidak valid.' });
      return;
    }
    if (user.role === 'admin_kelurahan' && requestedUnit !== user.kelurahan) {
      res.status(403).json({
        error: `Admin Kelurahan ${user.kelurahan} hanya dapat mengunggah foto jadwal untuk wilayah Kelurahan ${user.kelurahan}.`,
      });
      return;
    }

    const imageDataUrl = String(body.imageDataUrl ?? '').trim();
    const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(
      imageDataUrl
    );
    if (!match) {
      res.status(400).json({ error: 'Unggah foto jadwal piket dalam format PNG, JPG, atau WebP yang valid.' });
      return;
    }

    const apiKey = getServerApiKey('GEMINI_API_KEY');
    if (!apiKey) {
      res.status(503).json({
        error: 'Layanan ekstraksi foto jadwal berbasis AI belum dikonfigurasi. Super Admin dapat menambahkannya di Pengaturan Situs → API Key.',
      });
      return;
    }

    const hintYear = Number(body.year) || undefined;
    const hintMonth = Number(body.month) || undefined;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'LAPOR-SiMandja/1.0' } },
      });

      const promptText = `Anda adalah sistem OCR & ekstraksi tabel jadwal piket resmi Satgas Linmas / Satlinmas Kecamatan Mandalajati Kota Bandung.
Analisis foto tabel jadwal piket ini secara SANGAT TELITI sel per sel dan baris per baris.

Aturan pembacaan kode sel warna atau huruf di tabel:
- Sel warna HIJAU atau tertulis huruf "P" / "PAGI" = "P" (Masuk Pagi 07.00 - 19.00 WIB)
- Sel warna MERAH atau tertulis huruf "M" / "MALAM" = "M" (Masuk Malam 19.00 - 07.00 WIB)
- Sel warna KUNING atau tertulis huruf "L" / "LIBUR" / "LEPAS" = "L" (Lepas Piket / Libur)
- Sel warna BIRU atau tertulis huruf "N" / "NON SHIFT" = "N" (Non Shift)
- Jika kolom NO dan NAMA diarsir ABU-ABU (keterangan PPPK PW), set pppkPw = true, jika putih set pppkPw = false.

Pastikan jumlah elemen pada array days setiap anggota SAMA PERSIS dengan jumlah tanggal pada bulan tersebut (28/29/30/31 sesuai header tanggal pada gambar).
${hintYear ? `Tahun referensi dari admin: ${hintYear}.` : ''}
${hintMonth ? `Bulan referensi dari admin: ${hintMonth}.` : ''}
Kembalikan seluruh baris anggota sesuai urutan NO dan NAMA yang persis tertulis pada foto.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              { text: promptText },
              {
                inlineData: {
                  mimeType: match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1],
                  data: match[2],
                },
              },
            ],
          },
        ],
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              year: { type: Type.INTEGER },
              month: { type: Type.INTEGER },
              note: { type: Type.STRING },
              signatoryTitle: { type: Type.STRING },
              signatoryName: { type: Type.STRING },
              signatoryNip: { type: Type.STRING },
              members: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    no: { type: Type.INTEGER },
                    nama: { type: Type.STRING },
                    pppkPw: { type: Type.BOOLEAN },
                    days: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: ['no', 'nama', 'days'],
                },
              },
            },
            required: ['title', 'year', 'month', 'members'],
          },
        },
      });

      const rawText = response.text?.trim() || '';
      if (!rawText) {
        res.status(502).json({ error: 'Model AI tidak mengembalikan hasil pembacaan jadwal dari foto.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        title?: string;
        year?: number;
        month?: number;
        note?: string;
        signatoryTitle?: string;
        signatoryName?: string;
        signatoryNip?: string;
        members?: Array<{ no?: number; nama?: string; pppkPw?: boolean; days?: string[] }>;
      };

      const year = Math.max(2024, Math.min(2035, hintYear || Number(parsed.year) || 2026));
      const month = Math.max(1, Math.min(12, hintMonth || Number(parsed.month) || 12));
      const totalDays = getDaysInMonth(year, month);

      const members: ScheduleMemberRow[] = (Array.isArray(parsed.members) ? parsed.members : [])
        .map((m, idx) => {
          const nama = String(m.nama ?? '').trim().toUpperCase();
          if (!nama) return null;
          const srcDays = Array.isArray(m.days) ? m.days : [];
          const days: ShiftCode[] = Array.from({ length: totalDays }, (_, dIdx) =>
            normalizeShiftCode(srcDays[dIdx] ?? 'L')
          );
          return {
            no: Number(m.no) || idx + 1,
            nama,
            pppkPw: Boolean(m.pppkPw),
            days,
          };
        })
        .filter(Boolean) as ScheduleMemberRow[];

      if (members.length === 0) {
        res.status(422).json({
          error: 'Tabel jadwal tidak terbaca dari foto. Pastikan gambar jelas, terang, dan tidak terpotong.',
        });
        return;
      }

      const unitTitlePart =
        requestedUnit === 'Satgas Linmas Kecamatan'
          ? 'SATGAS LINMAS KECAMATAN MANDALAJATI'
          : `SATLINMAS KELURAHAN ${requestedUnit.toUpperCase()}`;

      const scheduleId = `${requestedUnit}::${year}-${String(month).padStart(2, '0')}`;
      const signTitle = parsed.signatoryTitle ? String(parsed.signatoryTitle).trim() : undefined;
      const signName = parsed.signatoryName ? String(parsed.signatoryName).trim() : undefined;
      const signNip = parsed.signatoryNip ? String(parsed.signatoryNip).trim() : undefined;

      const schedule: UnitShiftSchedule = {
        id: scheduleId,
        unitTugas: requestedUnit,
        year,
        month,
        title:
          String(parsed.title ?? '').trim() ||
          `JADWAL PIKET ANGGOTA ${unitTitlePart} BULAN ${formatMonthYearId(year, month)}`,
        note: parsed.note ? String(parsed.note).trim() : undefined,
        signatoryTitle: signTitle,
        signatoryName: signName,
        signatoryNip: signNip,
        tte: buildScheduleAutomaticTte({
          scheduleId,
          unitTugas: requestedUnit,
          year,
          month,
          memberCount: members.length,
          signerName: signName,
          signerTitle: signTitle,
          signerNip: signNip,
          fallbackSignerName: user.namaLengkap,
        }),
        members,
        sourceType: 'photo',
        updatedBy: user.namaLengkap,
        updatedAt: new Date().toISOString(),
      };

      if (body.autoSave === true) {
        if (!Array.isArray(db.schedules)) db.schedules = [];
        const existingIdx = db.schedules.findIndex((s) => s.id === schedule.id);
        if (existingIdx >= 0) db.schedules[existingIdx] = schedule;
        else db.schedules.unshift(schedule);
        saveDatabase();
        broadcastToRoles(['super_admin', 'admin_kelurahan', 'anggota'], {
          type: 'schedule:updated',
          payload: schedule,
        });
      }

      res.json({ schedule });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengekstrak jadwal piket dari foto.';
      res.status(502).json({ error: `Gagal memproses foto jadwal piket: ${msg}` });
    }
  });

  app.post('/api/schedules/auto-generate-next', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan'].includes(user.role)) {
      res.status(403).json({
        error: 'Hanya Super Admin atau Admin Kelurahan yang dapat melakukan auto-generate jadwal bulan berikutnya.',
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

    broadcastToRoles(['super_admin', 'admin_kelurahan', 'anggota'], {
      type: 'schedule:updated',
      payload: generatedSchedule,
    });

    res.status(201).json({
      schedule: generatedSchedule,
      cycleMode: useOverride ? 'override' : 'continued',
    });
  });

  // Face Registration (Optional reference only — does NOT overwrite KTA photo!)
  app.post('/api/attendance/face-register', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'anggota') {
      res.status(403).json({
        error: 'Pendaftaran referensi foto hanya tersedia untuk akun Anggota.',
      });
      return;
    }
    const { fotoUrl } = req.body ?? {};
    const checkFoto = sanitizeImageUrl(fotoUrl);
    if (!checkFoto.valid || !checkFoto.value) {
      res.status(400).json({ error: 'Ambil foto yang jelas sebelum menyimpan.' });
      return;
    }
    const nowIso = new Date().toISOString();
    user.faceRegistered = true;
    user.faceSampleUrl = checkFoto.value;
    user.faceRegisteredAt = nowIso;
    saveDatabase();
    res.json({
      message: 'Foto referensi absensi berhasil disimpan.',
      user: sanitizeUser(user),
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

    const {
      shift,
      catatan,
      fotoUrl,
      kegiatanFleksibel,
      latitude,
      longitude,
      accuracyMeters,
      geoSamples,
      geoTampered,
      isDinasLuar,
      dinasLuarLokasi,
      dinasLuarKeterangan,
    } = req.body ?? {};

    const checkFoto = sanitizeImageUrl(fotoUrl);
    if (!checkFoto.valid || !checkFoto.value) {
      res.status(400).json({
        error: 'Foto bukti kehadiran di lokasi wajib dilampirkan saat absen.',
      });
      return;
    }

    const dinasLuarMode = Boolean(isDinasLuar);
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

    // Deteksi Fake GPS / Mock Location langsung di server (berlaku untuk semua mode)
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
      if (!dinasLuarMode && parsedAccuracy === undefined) {
        res.status(403).json({
          error:
            'Data akurasi GPS tidak terbaca (indikasi manipulasi lokasi). Aktifkan GPS akurasi tinggi dan deteksi ulang lokasi.',
          fakeGpsDetected: true,
        });
        return;
      }

      const geo = checkMandalajatiGeofenceServer(parsedLat, parsedLng, parsedAccuracy);
      detectedKelurahan = geo.nearestKelurahan;
      distanceKm = geo.distanceKm;

      // Simpan histori titik GPS valid untuk deteksi lompatan lokasi (teleportasi) berikutnya
      if (attendanceGeoHistoryStore.size > 500) {
        attendanceGeoHistoryStore.clear();
      }
      attendanceGeoHistoryStore.set(user.id, { lat: parsedLat, lng: parsedLng, at: Date.now() });

      if (!dinasLuarMode && geo.accuracyTooLow) {
        res.status(403).json({
          error: `Sinyal GPS terlalu lemah (±${Math.round(
            parsedAccuracy ?? 0
          )} m, batas maksimal ${MAX_ALLOWED_GPS_ACCURACY_METERS} m). Pindah ke area terbuka dekat kantor lalu deteksi GPS ulang.`,
          accuracyTooLow: true,
        });
        return;
      }

      if (!dinasLuarMode && !geo.inside) {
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
    } else if (!dinasLuarMode) {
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

    const validShift: 'Pagi' | 'Malam' | 'Non Shift' =
      shift === 'Malam' ? 'Malam' : shift === 'Non Shift' ? 'Non Shift' : 'Pagi';
    const jamShift: AttendanceRecord['jamShift'] =
      validShift === 'Pagi'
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

    // Wajib sesuai jadwal piket hari ini KECUALI mengaktifkan Mode Dinas Luar
    // atau lanjutan pagi (00:00–11:59 WIB) dari jadwal Piket Malam hari sebelumnya
    if (!dinasLuarMode) {
      const normalizedUser = user.namaLengkap.trim().toUpperCase();
      const getMemberCode = (year: number, month: number, day: number): string | null => {
        const sched = (db.schedules || []).find(
          (s) => s.unitTugas === targetUnit && s.year === year && s.month === month
        );
        const member = sched?.members.find((m) => {
          const mName = m.nama.trim().toUpperCase();
          return (
            mName === normalizedUser ||
            normalizedUser.includes(mName) ||
            mName.includes(normalizedUser)
          );
        });
        if (!member) return null;
        const idx = Math.min((member.days.length || 31) - 1, Math.max(0, day - 1));
        return member.days[idx] || 'L';
      };

      const todayCode = getMemberCode(wibYear, wibMonth, wibDay);
      const prevDate = new Date(Date.UTC(wibYear, wibMonth - 1, wibDay - 1));
      const prevCode = getMemberCode(
        prevDate.getUTCFullYear(),
        prevDate.getUTCMonth() + 1,
        prevDate.getUTCDate()
      );
      const isNightShiftCarryover =
        (!todayCode || todayCode === 'L') && prevCode === 'M' && wibHour < 12;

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

    // Aturan buka absen Shift Pagi: masuk 07:00 WIB, dibuka mulai 06:00 WIB
    if (validShift === 'Pagi' && totalMins < 6 * 60) {
      res.status(403).json({
        error: 'Absensi Shift Pagi (masuk 07:00 WIB) baru dapat dibuka mulai pukul 06:00 WIB.',
      });
      return;
    }

    let ketepatan: 'Tepat Waktu' | 'Telat' = 'Tepat Waktu';
    let telatMenit = 0;

    if (validShift === 'Pagi') {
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
      } else if (totalMins < 12 * 60) {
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

    // Blokir absen masuk ganda jika anggota masih berstatus Bertugas atau sudah absen pada tanggal & shift yang sama
    const activeAttendance = db.attendance.find(
      (a) => a.userId === user.id && a.status === 'Bertugas'
    );
    if (activeAttendance) {
      res.status(409).json({
        error: `Anda masih memiliki absensi aktif (${activeAttendance.shift} tanggal ${activeAttendance.tanggal}). Selesaikan absen pulang terlebih dahulu sebelum absen masuk kembali.`,
      });
      return;
    }
    const duplicateAttendance = db.attendance.find(
      (a) => a.userId === user.id && a.tanggal === tanggalWib && a.shift === validShift
    );
    if (duplicateAttendance) {
      res.status(409).json({
        error: `Anda sudah melakukan absensi Shift ${validShift} pada tanggal ${tanggalWib}.`,
      });
      return;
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
      catatan: catatan ? String(catatan).trim().slice(0, 300) : undefined,
      kegiatanFleksibel: validShift === 'Non Shift' ? Boolean(kegiatanFleksibel) : undefined,
      ketepatan,
      telatMenit,
      jamMasukWib,
      latitude: parsedLat,
      longitude: parsedLng,
      detectedKelurahan: dinasLuarMode ? 'Luar Wilayah Mandalajati' : detectedKelurahan,
      distanceKm,
      isDinasLuar: dinasLuarMode,
      dinasLuarLokasi: dinasLuarMode ? cleanDinasLokasi : undefined,
      dinasLuarKeterangan: dinasLuarMode ? cleanDinasKet : undefined,
      faceVerified: Boolean(user.faceRegistered && checkFoto.value),
      status: 'Bertugas',
    };
    db.attendance.unshift(record);

    // Kirim notifikasi lonceng otomatis ke Super Admin & Admin Kelurahan terkait saat anggota absen Dinas Luar
    const dinasNotifs: ReportNotification[] = [];
    if (dinasLuarMode) {
      const targetLeaders = db.users.filter((u) => {
        if ((u.status || 'Aktif') !== 'Aktif' || u.id === user.id) return false;
        if (u.role === 'super_admin') return true;
        if (u.role === 'admin_kelurahan') {
          const memberKel = record.kelurahan || user.kelurahan;
          return Boolean(memberKel && u.kelurahan === memberKel);
        }
        return false;
      });
      const previewKet =
        cleanDinasKet.length > 120 ? `${cleanDinasKet.slice(0, 117)}...` : cleanDinasKet;
      for (const leader of targetLeaders) {
        const nf: ReportNotification = {
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          userId: leader.id,
          reportId: record.id,
          ticketNumber: 'DINAS LUAR',
          judul: `Absensi Dinas Luar — ${user.namaLengkap}`,
          tahap: 'Tindak Lanjut',
          message: `${targetUnit} (${validShift} · ${jamMasukWib} WIB) · Lokasi: ${cleanDinasLokasi} — ${previewKet}`,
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
    broadcastToRoles(['super_admin', 'admin_kelurahan', 'anggota'], {
      type: 'attendance:updated',
      payload: { userId: user.id },
    });
    for (const nf of dinasNotifs) {
      broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
    }
    res.status(201).json({ record });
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
      latitude,
      longitude,
      accuracyMeters,
      geoSamples,
      geoTampered,
    } = req.body ?? {};
    const record = db.attendance.find((a) => a.id === recordId && a.userId === user.id);
    if (!record) {
      res.status(404).json({ error: 'Data absensi piket tidak ditemukan.' });
      return;
    }
    if (record.status === 'Selesai') {
      res.json({ record });
      return;
    }
    const lock = getServerClockOutLock(record.shift, record.waktuMasuk);
    if (!lock.allowed) {
      res.status(400).json({ error: lock.reason });
      return;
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

    if (parsedLat === undefined || parsedLng === undefined) {
      res.status(400).json({
        error:
          'Akses lokasi GPS akurasi tinggi wajib aktif untuk mengakhiri piket. Pastikan Anda berada di dekat Kantor Kecamatan Mandalajati atau Kantor Kelurahan.',
      });
      return;
    }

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

    if (parsedAccuracy === undefined) {
      res.status(403).json({
        error:
          'Data akurasi GPS tidak terbaca (indikasi manipulasi lokasi). Aktifkan GPS akurasi tinggi lalu coba akhiri piket ulang.',
        fakeGpsDetected: true,
      });
      return;
    }

    const geo = checkMandalajatiGeofenceServer(parsedLat, parsedLng, parsedAccuracy);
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

    if (attendanceGeoHistoryStore.size > 500) {
      attendanceGeoHistoryStore.clear();
    }
    attendanceGeoHistoryStore.set(user.id, { lat: parsedLat, lng: parsedLng, at: Date.now() });

    record.waktuKeluar = new Date().toISOString();
    record.status = 'Selesai';
    if (catatan) record.catatan = String(catatan).trim();
    saveDatabase();
    broadcastToRoles(['super_admin', 'admin_kelurahan', 'anggota'], {
      type: 'attendance:updated',
      payload: { userId: user.id },
    });
    res.json({ record });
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

    const validJenis = JENIS_KEGIATAN_LIST.includes(String(jenisKegiatan ?? '').trim())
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
    saveDatabase();

    broadcastActivityScoped('activity:created', built.activity);

    res.status(201).json({ activity: built.activity });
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
    for (let i = created.length - 1; i >= 0; i -= 1) {
      db.activityReports.unshift(created[i]);
    }
    saveDatabase();

    for (const act of created) {
      broadcastActivityScoped('activity:created', act);
    }

    res.status(201).json({ activities: created, count: created.length });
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
    if (user.role === 'admin_kelurahan' && user.kelurahan && target.unitTugas !== user.kelurahan) {
      res.status(403).json({
        error: `Admin Kelurahan ${user.kelurahan} hanya dapat memantau kegiatan di wilayah ${user.kelurahan}.`,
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
    if (user.role === 'admin_kelurahan' && user.kelurahan && target.unitTugas !== user.kelurahan) {
      res.status(403).json({
        error: `Admin Kelurahan ${user.kelurahan} hanya dapat mengedit laporan kegiatan di wilayah ${user.kelurahan}.`,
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
      const validJenis = JENIS_KEGIATAN_LIST.includes(String(jenisKegiatan).trim())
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
    if (user.role === 'admin_kelurahan' && user.kelurahan && target.unitTugas !== user.kelurahan) {
      res.status(403).json({
        error: `Admin Kelurahan ${user.kelurahan} hanya dapat menghapus laporan kegiatan di wilayah ${user.kelurahan}.`,
      });
      return;
    }

    db.activityReports.splice(idx, 1);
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
    } else if (user.role === 'admin_kelurahan' && user.kelurahan) {
      list = list.filter((l) => l.unitTugas === user.kelurahan);
    }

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
    if (jenisIzin === 'Izin Lainnya' && (!jenisLainnya || String(jenisLainnya).trim().length < 2)) {
      res.status(400).json({ error: 'Sebutkan jenis keperluan izin pada kolom Izin Lainnya.' });
      return;
    }
    if (!tanggalMulai || !tanggalSelesai) {
      res.status(400).json({ error: 'Tanggal mulai dan tanggal selesai izin wajib diisi.' });
      return;
    }
    if (String(tanggalSelesai) < String(tanggalMulai)) {
      res.status(400).json({ error: 'Tanggal selesai izin tidak boleh lebih awal dari tanggal mulai.' });
      return;
    }
    if (!keterangan || String(keterangan).trim().length < 3) {
      res.status(400).json({ error: 'Keterangan atau alasan pengajuan izin wajib diisi.' });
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
      jenisLainnya: jenisIzin === 'Izin Lainnya' ? String(jenisLainnya).trim() : undefined,
      tanggalMulai: String(tanggalMulai),
      tanggalSelesai: String(tanggalSelesai),
      keterangan: String(keterangan).trim(),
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
    const adminRecipients = db.users.filter(
      (u) =>
        (u.status || 'Aktif') === 'Aktif' &&
        (u.role === 'super_admin' ||
          (u.role === 'admin_kelurahan' && u.kelurahan && u.kelurahan === leave.unitTugas))
    );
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
    if (user.role === 'admin_kelurahan' && user.kelurahan && leave.unitTugas !== user.kelurahan) {
      res.status(403).json({
        error: `Admin Kelurahan ${user.kelurahan} hanya dapat memproses izin anggota Kelurahan ${user.kelurahan}.`,
      });
      return;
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

  // Info Khusus Anggota (Acara, Daftar Ulang/Lamaran Tahunan, Rapat, dll)
  const canViewSpecialAnnouncement = (usr: StoredUser, item: SpecialAnnouncement): boolean => {
    if (usr.role === 'super_admin') return true;
    if (usr.role === 'admin_kelurahan') {
      if (item.targetScope === 'semua' || item.targetScope === 'satlinmas') return true;
      if (item.targetScope === 'kelurahan' && item.targetKelurahan === usr.kelurahan) return true;
      return item.createdById === usr.id;
    }
    if (usr.role === 'anggota') {
      const unit = usr.unitTugas || usr.kelurahan || 'Satgas Linmas Kecamatan';
      if (item.targetScope === 'semua') return true;
      if (item.targetScope === 'satgas') return unit === 'Satgas Linmas Kecamatan';
      if (item.targetScope === 'satlinmas') return unit !== 'Satgas Linmas Kecamatan';
      if (item.targetScope === 'kelurahan') {
        return unit === item.targetKelurahan || usr.kelurahan === item.targetKelurahan;
      }
      return false;
    }
    return false;
  };

  app.get('/api/special-announcements', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan', 'anggota'].includes(user.role)) {
      res.json({ announcements: [] });
      return;
    }
    const announcements = (db.specialAnnouncements || [])
      .filter(
        (item) =>
          item.createdByRole === 'super_admin' && canViewSpecialAnnouncement(user, item)
      )
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json({ announcements });
  });

  app.post('/api/special-announcements', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin') {
      res.status(403).json({
        error: 'Pengumuman dan informasi khusus hanya dapat dibuat langsung dari Dashboard Super Admin.',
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

    const requestedScope = String(targetScope ?? 'semua').trim() as AnnouncementTargetScope;
    if (!['semua', 'satgas', 'satlinmas', 'kelurahan'].includes(requestedScope)) {
      res.status(400).json({ error: 'Target informasi tidak valid.' });
      return;
    }
    const resolvedScope: AnnouncementTargetScope = requestedScope;
    let resolvedKelurahan: Kelurahan | undefined = undefined;
    if (resolvedScope === 'kelurahan') {
      const kel = String(targetKelurahan ?? '').trim() as Kelurahan;
      if (!KELURAHAN_LIST.includes(kel)) {
        res.status(400).json({ error: 'Pilih kelurahan tujuan untuk informasi khusus kelurahan.' });
        return;
      }
      resolvedKelurahan = kel;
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

    const targetLabel =
      announcement.targetScope === 'semua'
        ? 'Semua Satgas & Satlinmas'
        : announcement.targetScope === 'satgas'
          ? 'Satgas Linmas Kecamatan'
          : announcement.targetScope === 'satlinmas'
            ? 'Seluruh Satlinmas Kelurahan'
            : `Satlinmas Kel. ${announcement.targetKelurahan}`;

    const recipients = db.users.filter((u) => {
      if ((u.status || 'Aktif') !== 'Aktif') return false;
      if (u.id === user.id) return false;
      if (u.role === 'anggota' || u.role === 'admin_kelurahan') {
        return canViewSpecialAnnouncement(u, announcement);
      }
      return false;
    });

    const createdNotifs: ReportNotification[] = [];
    for (const target of recipients) {
      const nf: ReportNotification = {
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        userId: target.id,
        reportId: announcement.id,
        ticketNumber: 'INFO KHUSUS',
        judul: `[${announcement.category}] ${announcement.title}`,
        tahap: 'Tindak Lanjut',
        message: `${announcement.content.slice(0, 140)} (${targetLabel})`,
        actorName: user.namaLengkap,
        type: announcement.isImportant ? 'emergency' : 'progress',
        read: false,
        createdAt: announcement.createdAt,
      };
      db.notifications.unshift(nf);
      createdNotifs.push(nf);
    }

    saveDatabase();
    broadcastToRoles(['super_admin', 'admin_kelurahan', 'anggota'], {
      type: 'special_announcement:created',
      payload: announcement,
    });
    for (const nf of createdNotifs) {
      broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
    }

    res.status(201).json({ announcement, recipientCount: recipients.length });
  });

  app.delete('/api/special-announcements/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Super Admin yang berwenang menghapus informasi khusus.',
      });
      return;
    }
    const idx = (db.specialAnnouncements || []).findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Informasi khusus tidak ditemukan.' });
      return;
    }
    const target = db.specialAnnouncements![idx];

    db.specialAnnouncements!.splice(idx, 1);
    saveDatabase();
    broadcastToRoles(['super_admin', 'admin_kelurahan', 'anggota'], {
      type: 'special_announcement:deleted',
      payload: { id: target.id },
    });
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
  };

  const API_KEY_PRESETS: Array<{ name: string; label: string; description: string }> = [
    {
      name: 'GEMINI_API_KEY',
      label: 'Gemini AI API Key',
      description: 'Dipakai di server untuk fitur ekstraksi foto jadwal piket otomatis.',
    },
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
      updatedAt: new Date().toISOString(),
      updatedBy: req.currentUser!.namaLengkap,
    };

    db.siteConfig = nextConfig;
    saveDatabase();
    broadcastAll({ type: 'site_config:updated', payload: { updatedAt: nextConfig.updatedAt } });
    res.json({ siteConfig: nextConfig });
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

  app.get('/api/internal-chat/bootstrap', requireAuth, (req: AuthedRequest, res) => {
    const me = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan', 'anggota'].includes(me.role)) {
      res.status(403).json({ error: 'Akses chat koordinasi hanya untuk petugas dan pimpinan.' });
      return;
    }

    const onlineSet = getOnlineUserIdSet();
    const allMsgs = Array.isArray(db.internalChatMessages) ? db.internalChatMessages : [];
    const canUseGroup = me.role === 'super_admin' || me.role === 'admin_kelurahan';

    let groupInfo = null;
    let totalUnread = 0;

    if (canUseGroup) {
      const groupMembers = db.users
        .filter(
          (u) =>
            (u.status || 'Aktif') === 'Aktif' &&
            (u.role === 'super_admin' || u.role === 'admin_kelurahan')
        )
        .sort((a, b) => {
          const w = getPeerDisplayRoleWeight(a.role) - getPeerDisplayRoleWeight(b.role);
          if (w !== 0) return w;
          return (a.kelurahan || '').localeCompare(b.kelurahan || '') ||
            a.namaLengkap.localeCompare(b.namaLengkap);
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
        .filter((m) => m.channelType === 'group' && m.channelKey === INTERNAL_GROUP_KEY)
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      const lastGroupMsg = groupMsgs[groupMsgs.length - 1];
      const groupUnread = groupMsgs.filter(
        (m) => m.senderId !== me.id && !m.readByIds.includes(me.id)
      ).length;
      totalUnread += groupUnread;

      groupInfo = {
        channelKey: INTERNAL_GROUP_KEY,
        name: 'Grup Koordinasi Kecamatan & 4 Kelurahan',
        description: 'Super Admin & Admin Satlinmas Jatihandap, Pasir Impun, Sindangjaya, Karangpamulang',
        memberCount: groupMembers.length,
        onlineCount: groupMembers.filter((m) => m.online).length,
        unreadCount: groupUnread,
        lastMessageAt: lastGroupMsg?.createdAt,
        lastMessagePreview: previewMsgText(lastGroupMsg),
        lastSenderName: lastGroupMsg?.senderName,
        members: groupMembers,
      };
    }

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
    res.json({ canUseGroup, group: groupInfo, contacts, totalUnread });
  });

  app.get('/api/internal-chat/messages', requireAuth, (req: AuthedRequest, res) => {
    const me = req.currentUser!;
    if (!['super_admin', 'admin_kelurahan', 'anggota'].includes(me.role)) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }

    const type = String(req.query.type || '').trim();
    const peerId = String(req.query.peerId || '').trim();
    if (!Array.isArray(db.internalChatMessages)) {
      db.internalChatMessages = [];
    }

    let channelKey = '';
    let channelType: InternalChatChannelType = 'direct';
    let peer: StoredUser | undefined;

    if (type === 'group') {
      if (me.role !== 'super_admin' && me.role !== 'admin_kelurahan') {
        res.status(403).json({
          error: 'Grup koordinasi hanya dapat diakses oleh Super Admin dan Admin 4 Kelurahan.',
        });
        return;
      }
      channelType = 'group';
      channelKey = INTERNAL_GROUP_KEY;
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
      .filter((m) => m.channelType === channelType && m.channelKey === channelKey)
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
        broadcastToRoles(['super_admin', 'admin_kelurahan'], readEvt);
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
      if (me.role !== 'super_admin' && me.role !== 'admin_kelurahan') {
        res.status(403).json({
          error: 'Grup koordinasi hanya untuk Super Admin dan Admin 4 Kelurahan.',
        });
        return;
      }
      channelType = 'group';
      channelKey = INTERNAL_GROUP_KEY;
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
        ? db.users.filter(
            (u) =>
              (u.status || 'Aktif') === 'Aktif' &&
              (u.role === 'super_admin' || u.role === 'admin_kelurahan') &&
              u.id !== me.id
          )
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
      broadcastToRoles(['super_admin', 'admin_kelurahan'], eventPayload);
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
      if (me.role !== 'super_admin' && me.role !== 'admin_kelurahan') {
        res.status(403).json({ error: 'Akses ditolak.' });
        return;
      }
      channelType = 'group';
      channelKey = INTERNAL_GROUP_KEY;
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
      if (
        m.channelType === channelType &&
        m.channelKey === channelKey &&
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
        broadcastToRoles(['super_admin', 'admin_kelurahan'], evt);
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
      broadcastToRoles(['super_admin', 'admin_kelurahan'], evt);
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
    let channelType: 'group' | 'direct';
    let channelKey: string;
    if (type === 'group') {
      channelType = 'group';
      channelKey = INTERNAL_GROUP_KEY;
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
    db.internalChatMessages = (db.internalChatMessages || []).filter(
      (m) => !(m.channelType === channelType && m.channelKey === channelKey)
    );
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
      broadcastToRoles(['super_admin', 'admin_kelurahan'], evt);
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
    } else if (user.role === 'admin_kelurahan' && user.kelurahan) {
      findings = findings.filter((p) => p.kelurahan === user.kelurahan || p.unitTugas === user.kelurahan);
    }
    findings.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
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
    const resolvedKel: Kelurahan = KELURAHAN_LIST.includes(kelurahan)
      ? kelurahan
      : user.kelurahan || 'Pasir Impun';
    const validUrg: Urgensi[] = ['Darurat', 'Tinggi', 'Sedang', 'Rendah'];
    const resolvedUrg: Urgensi = validUrg.includes(urgensi) ? urgensi : 'Sedang';
    const cleanCat = String(kategori ?? 'Ketertiban & Keamanan Patroli').trim();

    if (cleanJudul.length < 4 || cleanDesc.length < 8 || cleanLoc.length < 4) {
      res.status(400).json({ error: 'Judul, lokasi, dan uraian temuan patroli wajib diisi lengkap.' });
      return;
    }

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
      kategori: cleanCat,
      urgensi: resolvedUrg,
      latitude: typeof latitude === 'number' && Number.isFinite(latitude) ? latitude : undefined,
      longitude: typeof longitude === 'number' && Number.isFinite(longitude) ? longitude : undefined,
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

    saveDatabase();
    broadcastPatrolScoped('patrol:created', finding);
    for (const nf of staffNotifs) {
      broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
    }
    res.status(201).json({ finding });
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
    if (user.role === 'admin_kelurahan' && user.kelurahan && finding.kelurahan !== user.kelurahan) {
      res.status(403).json({
        error: `Admin Kelurahan ${user.kelurahan} hanya dapat memproses temuan wilayah ${user.kelurahan}.`,
      });
      return;
    }
    const { status, catatanAdmin } = req.body ?? {};
    const validStatus: PatrolReport['status'][] = ['Dilaporkan', 'Ditindaklanjuti', 'Selesai'];
    if (status && validStatus.includes(status)) {
      finding.status = status;
    }
    if (catatanAdmin !== undefined) {
      finding.catatanAdmin = String(catatanAdmin).trim() || undefined;
    }
    finding.ditindakOleh = user.namaLengkap;
    saveDatabase();
    broadcastPatrolScoped('patrol:updated', finding);
    res.json({ finding });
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
    if (req.currentUser!.role !== 'super_admin') {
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
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({
        error: 'Layanan Pengaduan Langsung hanya dapat diakses oleh Super Admin Kecamatan.',
      });
      return;
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    const sessions = db.chatSessions
      .slice()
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
    const { sessionId, sessionKey, forceNew } = req.body ?? {};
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
      setChatCookies(res, req, candidateId, candidateKey);
      res.json({ sessionId: candidateId, sessionKey: candidateKey });
      return;
    }
    const freshId = `chat-${crypto.randomUUID()}`;
    const freshKey = signChatSession(freshId);
    setChatCookies(res, req, freshId, freshKey);
    res.json({ sessionId: freshId, sessionKey: freshKey });
  });

  app.get('/api/chat/messages/:sessionId', (req, res) => {
    const targetSessionId = String(req.params.sessionId ?? '').trim();
    if (!isValidChatSessionId(targetSessionId)) {
      res.status(400).json({ error: 'ID sesi percakapan tidak valid.' });
      return;
    }
    const { user } = getUserFromRequest(req);
    const isSuperAdmin = user?.role === 'super_admin';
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
    const session = rawSession
      ? isSuperAdmin
        ? rawSession
        : (() => {
            const { wargaEmail: _email, ...publicSess } = rawSession;
            return publicSess;
          })()
      : null;
    res.json({ messages, session });
  });

  app.post('/api/chat/sessions/:sessionId/read', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({
        error: 'Layanan Pengaduan Langsung hanya dapat diakses oleh Super Admin Kecamatan.',
      });
      return;
    }
    const session = db.chatSessions.find((s) => s.sessionId === req.params.sessionId);
    if (session) {
      session.unreadByAdmin = 0;
      saveDatabase();
    }
    res.json({ ok: true });
  });

  app.post('/api/chat/sessions/:sessionId/accept', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({
        error: 'Layanan Pengaduan Langsung hanya dapat diakses oleh Super Admin Kecamatan.',
      });
      return;
    }
    const targetSessionId = String(req.params.sessionId ?? '').trim();
    const session = db.chatSessions.find((s) => s.sessionId === targetSessionId);
    if (!session) {
      res.status(404).json({ error: 'Sesi percakapan tidak ditemukan.' });
      return;
    }
    if (session.status === 'ditutup') {
      res.status(409).json({ error: 'Percakapan ini sudah ditutup dan berada di arsip.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const adminName = req.currentUser!.namaLengkap || 'Super Admin Satgas Linmas';
    session.status = 'aktif';
    session.acceptedBy = adminName;
    session.acceptedAt = nowIso;
    session.unreadByAdmin = 0;
    saveDatabase();

    broadcastToSessionAndAdmins(targetSessionId, {
      type: 'chat:session_updated',
      payload: session,
    });
    res.json({ session });
  });

  app.post('/api/chat/sessions/:sessionId/close', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({
        error: 'Layanan Pengaduan Langsung hanya dapat diakses oleh Super Admin Kecamatan.',
      });
      return;
    }
    const targetSessionId = String(req.params.sessionId ?? '').trim();
    const session = db.chatSessions.find((s) => s.sessionId === targetSessionId);
    if (!session) {
      res.status(404).json({ error: 'Sesi percakapan tidak ditemukan.' });
      return;
    }
    if (session.status === 'ditutup') {
      res.json({ session });
      return;
    }
    const nowIso = new Date().toISOString();
    const adminName = req.currentUser!.namaLengkap || 'Super Admin Satgas Linmas';
    const closingText = 'Percakapan ini telah diakhiri dan ditutup oleh Admin. Sesi dipindahkan ke Arsip Chat.';
    const closingMsg: ChatMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      sessionId: targetSessionId,
      senderName: adminName,
      senderRole: 'admin',
      text: closingText,
      timestamp: nowIso,
    };
    db.chatMessages.push(closingMsg);
    session.status = 'ditutup';
    session.closedBy = adminName;
    session.closedAt = nowIso;
    session.lastMessageAt = nowIso;
    session.lastMessageText = 'Percakapan ditutup oleh Admin';
    session.unreadByAdmin = 0;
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
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({
        error: 'Layanan Pengaduan Langsung hanya dapat diakses oleh Super Admin Kecamatan.',
      });
      return;
    }
    const targetSessionId = String(req.params.sessionId ?? '').trim();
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
    if (idx !== -1) {
      db.chatSessions.splice(idx, 1);
    }
    db.chatMessages = db.chatMessages.filter((m) => m.sessionId !== targetSessionId);
    saveDatabase();

    broadcastToSessionAndAdmins(targetSessionId, {
      type: 'chat:session_deleted',
      payload: { sessionId: targetSessionId },
    });
    res.json({ ok: true, sessionId: targetSessionId });
  });

  app.delete('/api/chat/messages/:id', requireAuth, (req: AuthedRequest, res) => {
    if (req.currentUser!.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Super Admin Kecamatan yang dapat menghapus pesan layanan pengaduan.',
      });
      return;
    }
    const targetId = String(req.params.id ?? '').trim();
    const idx = db.chatMessages.findIndex((m) => m.id === targetId);
    if (idx === -1) {
      res.status(404).json({ error: 'Pesan tidak ditemukan.' });
      return;
    }
    const removed = db.chatMessages[idx];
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
        payload: sess,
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
    const isSuperAdmin = user?.role === 'super_admin';
    const cookies = parseCookies(req.headers.cookie);
    const bodyKey = typeof body.sessionKey === 'string' ? body.sessionKey : '';
    const headerKey = typeof req.headers['x-chat-key'] === 'string' ? req.headers['x-chat-key'] : '';
    const cookieKey =
      cookies[CHAT_SID_COOKIE_NAME] === targetSessionId ? cookies[CHAT_KEY_COOKIE_NAME] || '' : '';
    const hasValidKey = verifyChatSessionKey(targetSessionId, bodyKey || headerKey || cookieKey);

    if (!isSuperAdmin && !hasValidKey) {
      res.status(403).json({ error: 'Sesi percakapan tidak sah atau telah berakhir.' });
      return;
    }

    const senderRole: 'admin' | 'warga' = isSuperAdmin ? 'admin' : 'warga';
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
    saveDatabase();

    broadcastToSessionAndAdmins(targetSessionId, {
      type: 'chat:message',
      payload: newMsg,
    });
    broadcastToSessionAndAdmins(targetSessionId, {
      type: 'chat:session_updated',
      payload: chatSess,
    });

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
          signatureCode: expectedTte,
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
      if (nextNo.length < 4 || nextNo.length > 48) {
        res.status(400).json({ error: 'Nomor KTA harus berisi 4 hingga 48 karakter.' });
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
    }
    if (nik !== undefined) {
      const cleanNik = String(nik).replace(/\D/g, '');
      if (cleanNik && cleanNik.length !== 16) {
        res.status(400).json({ error: 'NIK harus terdiri dari tepat 16 digit angka.' });
        return;
      }
      card.nik = cleanNik || undefined;
    }
    if (golonganDarah !== undefined) {
      card.golonganDarah = String(golonganDarah).trim().toUpperCase() || undefined;
    }
    if (alamat !== undefined) card.alamat = String(alamat).trim() || undefined;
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
      const nextNo = String(nomorKta).trim().toUpperCase();
      if (nextNo.length < 4) {
        res.status(400).json({ error: 'Nomor KTA tidak valid.' });
        return;
      }
      if ((db.ktaCards || []).some((k) => k.id !== card.id && k.nomorKta.toUpperCase() === nextNo)) {
        res.status(409).json({ error: `Nomor KTA "${nextNo}" sudah digunakan.` });
        return;
      }
      card.nomorKta = nextNo;
    }
    if (namaLengkap !== undefined) {
      const nextName = String(namaLengkap).trim();
      if (nextName.length < 3) {
        res.status(400).json({ error: 'Nama lengkap pada KTA minimal 3 karakter.' });
        return;
      }
      card.namaLengkap = nextName;
    }
    if (jabatan !== undefined && String(jabatan).trim()) {
      card.jabatan = String(jabatan).trim();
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
    }
    if (nik !== undefined) card.nik = String(nik).trim() || undefined;
    if (golonganDarah !== undefined) {
      card.golonganDarah = String(golonganDarah).trim().toUpperCase() || undefined;
    }
    if (alamat !== undefined) card.alamat = String(alamat).trim() || undefined;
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
      card.tanggalTerbit = String(tanggalTerbit).trim();
    }
    if (berlakuHingga !== undefined && String(berlakuHingga).trim()) {
      card.berlakuHingga = String(berlakuHingga).trim();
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
        maxAge: '1d',
        setHeaders: (res) => {
          res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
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
  setTimeout(() => runSlaEscalationSweep(), 15_000);
  setInterval(() => runSlaEscalationSweep(), 5 * 60 * 1000);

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
      user.role === 'anggota' ? '/anggota' : user.role === 'pelapor' ? '/dashboard' : '/admin';
    const result = await sendWebPushToUser(user.id, {
      title: 'Uji Push LAPOR SiMandja',
      body: `Halo ${user.namaLengkap}, notifikasi push dan suara peringatan sudah aktif di perangkat ini.`,
      url: targetUrl,
      tag: `simandja-test-${Date.now()}`,
      urgent: false,
      sound: 'default',
    });
    res.json({ ok: result.sent > 0, ...result });
  });

  // =========================================================================
  // 1-CLICK KONVERSI LIVE CHAT WARGA -> TIKET LAPORAN RESMI (SUPER ADMIN)
  // =========================================================================
  app.post('/api/chat/sessions/:sessionId/convert-to-report', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'super_admin') {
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

    db.ticketCounter += 1;
    const ticketNumber = `SMJ-2026-${String(db.ticketCounter).padStart(3, '0')}`;
    const now = new Date();
    const nowIso = now.toISOString();
    const wibDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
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

    broadcastReportCreatedScoped(newReport);
    broadcastToSessionAndAdmins(sessionId, { type: 'chat:message', payload: confirmMsg });
    broadcastToSessionAndAdmins(sessionId, { type: 'chat:session_updated', payload: session });
    for (const nf of createdNotifs) {
      broadcastToUser(nf.userId, { type: 'notification:created', payload: nf });
    }

    res.status(201).json({ report: newReport, chatMessage: confirmMsg, session });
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
    if (user.role === 'admin_kelurahan' && user.kelurahan) {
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
        users: db.users.map(sanitizeUser),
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

    const filename = `simandja-backup-${stamp}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(JSON.stringify(sanitizedBackup, null, 2));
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

  const broadcastEventChanged = (ev: SpecialEventAssignment) => {
    broadcastToRoles(['super_admin', 'admin_kelurahan'], {
      type: 'event:changed',
      payload: { eventId: ev.id, tanggal: ev.tanggal, status: ev.status },
    });
    const targets = getTargetedUsersForEvent(ev);
    targets.forEach((u) => {
      broadcastToUser(u.id, {
        type: 'event:changed',
        payload: { eventId: ev.id, tanggal: ev.tanggal, status: ev.status },
      });
    });
  };

  app.get('/api/events', requireAuth, (req: AuthedRequest, res) => {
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
      events = events.filter((ev) => {
        if (ev.targetScope === 'semua') return true;
        if (ev.targetScope === 'kelurahan') {
          return !ev.targetKelurahan || ev.targetKelurahan === kel;
        }
        if (ev.targetScope === 'perorangan') {
          const targets = getTargetedUsersForEvent(ev);
          return targets.some((t) => !kel || t.kelurahan === kel || t.unitTugas === kel);
        }
        return false;
      });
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
        user.role === 'admin_kelurahan' && user.kelurahan
          ? targetedUsers.filter(
              (t) => t.kelurahan === user.kelurahan || t.unitTugas === user.kelurahan
            )
          : targetedUsers;

      const scopedAttendances =
        user.role === 'admin_kelurahan' && user.kelurahan
          ? eventAtts.filter(
              (a) => a.kelurahan === user.kelurahan || a.unitTugas === user.kelurahan
            )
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
    if (
      body.status === 'Aktif' ||
      body.status === 'Selesai' ||
      body.status === 'Dibatalkan'
    ) {
      ev.status = body.status;
    }
    ev.updatedAt = new Date().toISOString();

    recordAuditLog(user, {
      action: `Perbarui Penugasan ${ev.eventType}`,
      category: 'sistem',
      targetId: ev.id,
      targetLabel: ev.title,
      details: `Status: ${ev.status} · ${ev.tanggal} ${ev.startTime}–${ev.endTime} WIB · Target: ${buildEventScopeLabel(ev)}.`,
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
    broadcastToRoles(['super_admin', 'admin_kelurahan'], {
      type: 'event:changed',
      payload: { eventId: removed.id, deleted: true },
    });
    affectedTargets.forEach((u) => {
      broadcastToUser(u.id, {
        type: 'event:changed',
        payload: { eventId: removed.id, deleted: true },
      });
    });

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
    if (body.fotoPulangUrl !== undefined && body.fotoPulangUrl !== null && body.fotoPulangUrl !== '') {
      const imgCheck = sanitizeImageUrl(body.fotoPulangUrl);
      if (!imgCheck.valid) {
        res.status(400).json({ error: 'Format foto bukti selesai acara tidak valid.' });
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

  // Unknown /api/* JSON 404 fallback (must stay after all /api/* routes and before Vite / SPA HTML catch-all)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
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
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      const reqPath = req.path === '/' ? '/index.html' : req.path;
      const ext = path.extname(reqPath).toLowerCase();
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
      const acceptEncoding = String(req.headers['accept-encoding'] || '');
      let compressedPath: string | null = null;
      let encoding: 'br' | 'gzip' | null = null;
      if (/\bbr\b/i.test(acceptEncoding) && fs.existsSync(`${resolved}.br`)) {
        compressedPath = `${resolved}.br`;
        encoding = 'br';
      } else if (/\bgzip\b/i.test(acceptEncoding) && fs.existsSync(`${resolved}.gz`)) {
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
      if (ext === '.html') {
        res.setHeader('Cache-Control', 'no-cache');
      } else if (
        resolved.includes(`${path.sep}assets${path.sep}`) &&
        /\.[a-zA-Z0-9_-]{6,}\.(js|css)$/.test(resolved)
      ) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
      }
      res.sendFile(compressedPath);
    });

    app.use(
      express.static(distDir, {
        maxAge: '1d',
        etag: true,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (
            filePath.includes(`${path.sep}assets${path.sep}`) &&
            /\.[a-zA-Z0-9_-]{6,}\.(js|css)$/.test(filePath)
          ) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      const acceptEncoding = String(req.headers['accept-encoding'] || '');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Vary', 'Accept-Encoding');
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

  // Centralized JSON error handler (never expose stack traces)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const e = err as { type?: string; status?: number };
    if (e?.type === 'entity.too.large') {
      res.status(413).json({ error: 'Ukuran berkas atau permintaan melebihi batas maksimum (25 MB).' });
      return;
    }
    if (err instanceof SyntaxError && e?.status === 400) {
      res.status(400).json({ error: 'Format data JSON tidak valid.' });
      return;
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

        const isAuthorizedSession =
          Boolean(msg.sessionId) &&
          isValidChatSessionId(msg.sessionId!) &&
          (meta.role === 'super_admin' || verifyChatSessionKey(msg.sessionId!, effectiveChatKey));

        if (msg.type === 'chat:join') {
          if (!isAuthorizedSession) return;
          meta.sessionId = msg.sessionId;
          if (msg.senderName) meta.name = String(msg.senderName).trim().slice(0, 80);
          if (msg.senderEmail) meta.email = String(msg.senderEmail).trim().slice(0, 120);
          return;
        }

        if (msg.type === 'chat:typing' && msg.sessionId) {
          if (!isAuthorizedSession) return;
          const safeTypingRole = meta.role === 'super_admin' ? 'admin' : 'warga';
          broadcastToSessionAndAdmins(msg.sessionId, {
            type: 'chat:typing',
            payload: {
              sessionId: msg.sessionId,
              senderRole: safeTypingRole,
              senderName: meta.name || String(msg.senderName || 'Warga').slice(0, 80),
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

          // Only Super Admin Kecamatan can reply as Admin on Layanan Pengaduan Langsung
          const senderRole: 'admin' | 'warga' = meta.role === 'super_admin' ? 'admin' : 'warga';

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
          saveDatabase();

          broadcastToSessionAndAdmins(msg.sessionId, {
            type: 'chat:message',
            payload: newMsg,
          });
          broadcastToSessionAndAdmins(msg.sessionId, {
            type: 'chat:session_updated',
            payload: chatSess,
          });
        }
      } catch {
        // Ignore malformed websocket frames
      }
    });

    ws.on('close', () => {
      wsClients.delete(meta);
      if (meta.role === 'super_admin') {
        broadcastAll({ type: 'presence:update', payload: getPresencePayload() });
      }
    });
  });

  let lastPresenceKey = '';
  const initialPresence = getPresencePayload();
  lastPresenceKey = `${initialPresence.adminOnline}:${initialPresence.statusLabel}:${initialPresence.mode}`;
  setInterval(() => {
    const next = getPresencePayload();
    const key = `${next.adminOnline}:${next.statusLabel}:${next.mode}`;
    if (key !== lastPresenceKey) {
      lastPresenceKey = key;
      broadcastAll({ type: 'presence:update', payload: next });
    }
  }, 30_000);

  // Periodic non-blocking WAL checkpoint so SQLite log file stays compact under public load
  setInterval(() => {
    dbManager.checkpointWalPassive();
  }, 15 * 60 * 1000);

  if (process.env.NODE_ENV === 'production') {
    const missingProdEnv: string[] = [];
    if (!process.env.SUPER_ADMIN_PASSWORD?.trim()) missingProdEnv.push('SUPER_ADMIN_PASSWORD');
    if (!process.env.DEFAULT_STAFF_PASSWORD?.trim()) missingProdEnv.push('DEFAULT_STAFF_PASSWORD');
    if (!process.env.CHAT_SECRET?.trim() || process.env.CHAT_SECRET.trim().length < 16) {
      missingProdEnv.push('CHAT_SECRET (min 16 char)');
    }
    if (missingProdEnv.length > 0) {
      console.warn(
        `[SiMandja] Peringatan produksi: variabel berikut belum diset: ${missingProdEnv.join(', ')}`
      );
    }
  }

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
});

startServer();
