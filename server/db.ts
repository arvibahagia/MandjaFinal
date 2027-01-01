import fs from 'fs';
import path from 'path';
import type { Pool, PoolConnection } from 'mysql2/promise';
import type {
  AttendanceCorrectionRequest,
  ShiftSwapRequest,
  ChatQuickReply,
  PatrolCheckpoint,
  PatrolLog,
  InventoryItem,
  DispositionResponse,
} from '../src/types';
export type { DispositionResponse };

export type Kelurahan = 'Jatihandap' | 'Pasir Impun' | 'Sindangjaya' | 'Karangpamulang';
export type UnitAbsensi = 'Satgas Linmas Kecamatan' | Kelurahan;
export type Urgensi = 'Darurat' | 'Tinggi' | 'Sedang' | 'Rendah';
export type TahapLaporan =
  | 'Tulis Laporan'
  | 'Proses Verifikasi'
  | 'Tindak Lanjut'
  | 'Beri Tanggapan'
  | 'Selesai';
export type UserRole = 'pelapor' | 'anggota' | 'admin_kelurahan' | 'cs' | 'super_admin';
export type AccountStatus = 'Aktif' | 'Nonaktif' | 'Ditangguhkan';
export type OfficerStage = 'Menuju Lokasi' | 'Sedang Ditangani' | 'Selesai';
export type EscalationStatus = 'Menunggu' | 'Disetujui' | 'Ditolak';
export type JenisIzin = 'Izin Sakit' | 'Izin Cuti' | 'Izin Lainnya';
export type StatusIzin = 'Menunggu Persetujuan' | 'Disetujui' | 'Ditolak';
export type AnnouncementTargetScope = 'semua' | 'satgas' | 'satlinmas' | 'kelurahan';

export interface SpecialAnnouncement {
  id: string;
  title: string;
  content: string;
  category: string;
  targetScope: AnnouncementTargetScope;
  targetKelurahan?: Kelurahan;
  eventDate?: string;
  eventTime?: string;
  location?: string;
  isImportant: boolean;
  createdById: string;
  createdByName: string;
  createdByRole: UserRole;
  createdByKelurahan?: Kelurahan;
  createdAt: string;
}

export type HomePopupTheme = 'emerald' | 'amber' | 'rose' | 'slate';
export type HomePopupFrequency = 'once_session' | 'once_day' | 'always';

export interface HomePopupAnnouncement {
  id: string;
  badge: string;
  title: string;
  content: string;
  imageUrl?: string;
  buttonLabel?: string;
  buttonUrl?: string;
  theme: HomePopupTheme;
  active: boolean;
  frequency: HomePopupFrequency;
  startDate?: string;
  endDate?: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type InternalChatChannelType = 'group' | 'direct';
export type InternalChatThreadStatus = 'open' | 'ended';

export interface InternalChatMessage {
  id: string;
  channelType: InternalChatChannelType;
  channelKey: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  senderKelurahan?: Kelurahan;
  senderAvatarUrl?: string;
  text: string;
  imageUrl?: string;
  isSystem?: boolean;
  reportTicket?: string;
  reportId?: string;
  readByIds: string[];
  createdAt: string;
}

export interface InternalChatThreadMeta {
  channelKey: string;
  status: InternalChatThreadStatus;
  startedById?: string;
  startedByName?: string;
  startedAt?: string;
  endedById?: string;
  endedByName?: string;
  endedAt?: string;
  updatedAt: string;
}

export interface OfficialChannelItem {
  id: string;
  label: string;
  value: string;
  url: string;
  active: boolean;
}

export interface SocialLinkItem {
  id: string;
  platform: string;
  label: string;
  url: string;
  active: boolean;
}

export type EmergencyPhoneCategory =
  | 'pemkot'
  | 'polisi'
  | 'damkar'
  | 'medis'
  | 'sar'
  | 'listrik'
  | 'sosial'
  | 'lainnya';

export interface EmergencyPhoneItem {
  id: string;
  name: string;
  subtitle: string;
  primaryNumber: string;
  secondaryNumber?: string;
  whatsappNumber?: string;
  logoUrl?: string;
  category: EmergencyPhoneCategory;
  active: boolean;
}

export interface OperationalHourItem {
  id: string;
  label: string;
  hours: string;
  note?: string;
}

export interface ShiftHoursConfig {
  pagiStart: string;
  pagiEnd: string;
  malamStart: string;
  malamEnd: string;
  nonShiftStart: string;
  nonShiftEnd: string;
  earlyClockInMinutes: number;
  reminderBeforeMinutes: number;
}

export const DEFAULT_SHIFT_HOURS: ShiftHoursConfig = {
  pagiStart: '07:00',
  pagiEnd: '19:00',
  malamStart: '19:00',
  malamEnd: '07:00',
  nonShiftStart: '08:00',
  nonShiftEnd: '16:00',
  earlyClockInMinutes: 60,
  reminderBeforeMinutes: 60,
};

export interface SiteConfig {
  whatsappNumber: string;
  whatsappDisplay: string;
  whatsappLabel: string;
  officialEmail: string;
  officialAddress: string;
  officialChannels: OfficialChannelItem[];
  socialLinks: SocialLinkItem[];
  emergencyPhones: EmergencyPhoneItem[];
  operationalHours: OperationalHourItem[];
  shiftHours?: ShiftHoursConfig;
  showHeroLiveBadge?: boolean;
  pageTexts?: Record<string, string>;
  hiddenSections?: Record<string, boolean>;
  jenisKegiatanList?: string[];
  jenisLaporanList?: string[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface CustomPageItem {
  id: string;
  title: string;
  slug: string;
  category: string;
  summary: string;
  content: string;
  showInFooter: boolean;
  showInNav: boolean;
  isPublished: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EncryptedApiKeyRecord {
  name: string;
  label?: string;
  description?: string;
  ciphertext: string;
  iv: string;
  authTag: string;
  last4: string;
  updatedAt: string;
  updatedBy: string;
}

export type MemberCategory = 'satgas' | 'satlinmas' | 'linmas_rw';

export interface StoredUser {
  id: string;
  username: string;
  namaLengkap: string;
  email: string;
  noHp?: string;
  nik?: string;
  passwordHash: string;
  role: UserRole;
  memberCategory?: MemberCategory;
  status?: AccountStatus;
  kelurahan?: Kelurahan;
  rw?: string;
  unitTugas?: UnitAbsensi;
  tahunPengangkatan?: string;
  avatarUrl?: string;
  emailVerified: boolean;
  verificationToken?: string;
  googleLinked?: boolean;
  faceRegistered?: boolean;
  faceEmbeddings?: number[][];
  faceSampleUrl?: string;
  faceRegisteredAt?: string;
  allowFaceReenroll?: boolean;
  isP3k?: boolean;
  createdAt: string;
}

export interface FaceVerificationSettings {
  minSimilarity: number;
  minLiveness: number;
  minAntispoof: number;
  allowFaceAttendance: boolean;
  allowManualFallback: boolean;
  requireActiveLiveness?: boolean;
  challengeCount?: 1 | 2;
  strictAntiSpoof?: boolean;
  preferredEngine?: 'auto' | 'human' | 'onnx';
  arcfaceOnnxUrl?: string;
  minifasnetOnnxUrl?: string;
  minAttendanceRadiusMeters?: number;
  maxAttendanceRadiusMeters?: number;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_ARCFACE_ONNX_URL =
  'https://huggingface.co/aabahagia/Absensi/resolve/main/w600k_r50.onnx';
export const DEFAULT_MINIFASNET_ONNX_URL =
  'https://huggingface.co/aabahagia/Absensi/resolve/main/minifasnet_v2.onnx';
export const DEFAULT_MIN_ATTENDANCE_RADIUS_METERS = 0;
export const DEFAULT_MAX_ATTENDANCE_RADIUS_METERS = 100;

function sanitizeOnnxModelUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 500);
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

export const DEFAULT_FACE_VERIFICATION_SETTINGS: FaceVerificationSettings = {
  minSimilarity: 0.7,
  minLiveness: 0.6,
  minAntispoof: 0.6,
  allowFaceAttendance: true,
  allowManualFallback: true,
  requireActiveLiveness: true,
  challengeCount: 1,
  strictAntiSpoof: false,
  preferredEngine: 'auto',
  arcfaceOnnxUrl: DEFAULT_ARCFACE_ONNX_URL,
  minifasnetOnnxUrl: DEFAULT_MINIFASNET_ONNX_URL,
  minAttendanceRadiusMeters: DEFAULT_MIN_ATTENDANCE_RADIUS_METERS,
  maxAttendanceRadiusMeters: DEFAULT_MAX_ATTENDANCE_RADIUS_METERS,
};

export function normalizeFaceVerificationSettings(
  input?: Partial<FaceVerificationSettings> | null
): FaceVerificationSettings {
  const clamp = (val: unknown, min: number, max: number, fallback: number): number => {
    const num = typeof val === 'number' ? val : Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.round(Math.min(max, Math.max(min, num)) * 100) / 100;
  };
  let allowFaceAttendance =
    typeof input?.allowFaceAttendance === 'boolean'
      ? input.allowFaceAttendance
      : DEFAULT_FACE_VERIFICATION_SETTINGS.allowFaceAttendance;
  const allowManualFallback =
    typeof input?.allowManualFallback === 'boolean'
      ? input.allowManualFallback
      : DEFAULT_FACE_VERIFICATION_SETTINGS.allowManualFallback;

  // Pastikan minimal satu metode absensi (Wajah atau Manual) selalu aktif
  if (!allowFaceAttendance && !allowManualFallback) {
    allowFaceAttendance = true;
  }

  const requireActiveLiveness =
    typeof input?.requireActiveLiveness === 'boolean'
      ? input.requireActiveLiveness
      : Boolean(DEFAULT_FACE_VERIFICATION_SETTINGS.requireActiveLiveness);
  const challengeCount: 1 | 2 = input?.challengeCount === 2 ? 2 : 1;
  const strictAntiSpoof =
    typeof input?.strictAntiSpoof === 'boolean'
      ? input.strictAntiSpoof
      : Boolean(DEFAULT_FACE_VERIFICATION_SETTINGS.strictAntiSpoof);
  const preferredEngine: 'auto' | 'human' | 'onnx' =
    input?.preferredEngine === 'human' || input?.preferredEngine === 'onnx'
      ? input.preferredEngine
      : 'auto';

  const envArcface =
    typeof process !== 'undefined' ? sanitizeOnnxModelUrl(process.env.VITE_ARCFACE_ONNX_URL) : '';
  const envMinifasnet =
    typeof process !== 'undefined' ? sanitizeOnnxModelUrl(process.env.VITE_MINIFASNET_ONNX_URL) : '';

  const arcfaceOnnxUrl =
    typeof input?.arcfaceOnnxUrl === 'string'
      ? sanitizeOnnxModelUrl(input.arcfaceOnnxUrl)
      : envArcface || DEFAULT_ARCFACE_ONNX_URL;
  const minifasnetOnnxUrl =
    typeof input?.minifasnetOnnxUrl === 'string'
      ? sanitizeOnnxModelUrl(input.minifasnetOnnxUrl)
      : envMinifasnet || DEFAULT_MINIFASNET_ONNX_URL;

  const rawMinRadius = Math.round(
    clamp(
      input?.minAttendanceRadiusMeters,
      0,
      5000,
      DEFAULT_MIN_ATTENDANCE_RADIUS_METERS
    )
  );
  const rawMaxRadius = Math.round(
    clamp(
      input?.maxAttendanceRadiusMeters,
      10,
      10000,
      DEFAULT_MAX_ATTENDANCE_RADIUS_METERS
    )
  );
  const minAttendanceRadiusMeters = Math.min(rawMinRadius, Math.max(0, rawMaxRadius - 10));
  const maxAttendanceRadiusMeters = Math.max(rawMaxRadius, minAttendanceRadiusMeters + 10);

  return {
    minSimilarity: clamp(
      input?.minSimilarity,
      0.5,
      0.95,
      DEFAULT_FACE_VERIFICATION_SETTINGS.minSimilarity
    ),
    minLiveness: clamp(
      input?.minLiveness,
      0.3,
      0.9,
      DEFAULT_FACE_VERIFICATION_SETTINGS.minLiveness
    ),
    minAntispoof: clamp(
      input?.minAntispoof,
      0.3,
      0.9,
      DEFAULT_FACE_VERIFICATION_SETTINGS.minAntispoof
    ),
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
    updatedAt: input?.updatedAt ? String(input.updatedAt) : undefined,
    updatedBy: input?.updatedBy ? String(input.updatedBy) : undefined,
  };
}

export interface HazardZone {
  id: string;
  name: string;
  kelurahan: Kelurahan;
  hazardType: 'Tanah Longsor' | 'Banjir / Genangan' | 'Angin Kencang' | 'Kebakaran';
  riskLevel: 'Tinggi' | 'Sedang' | 'Rendah';
  lat: number;
  lng: number;
  radiusMeters: number;
  elevationNote: string;
  mitigation: string;
}

export const DEFAULT_HAZARD_ZONES: HazardZone[] = [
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

const VALID_KELURAHAN_SET = new Set<string>([
  'Jatihandap',
  'Pasir Impun',
  'Sindangjaya',
  'Karangpamulang',
]);
const VALID_HAZARD_TYPES = new Set<string>([
  'Tanah Longsor',
  'Banjir / Genangan',
  'Angin Kencang',
  'Kebakaran',
]);
const VALID_RISK_LEVELS = new Set<string>(['Tinggi', 'Sedang', 'Rendah']);

export function normalizeHazardZoneItem(raw: unknown, fallbackId?: string): HazardZone | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 160) : '';
  const kelurahan = typeof obj.kelurahan === 'string' ? obj.kelurahan.trim() : '';
  const hazardType = typeof obj.hazardType === 'string' ? obj.hazardType.trim() : '';
  const riskLevel = typeof obj.riskLevel === 'string' ? obj.riskLevel.trim() : '';
  const lat = Number(obj.lat);
  const lng = Number(obj.lng);
  const radiusMeters = Math.round(Number(obj.radiusMeters));
  if (
    !name ||
    !VALID_KELURAHAN_SET.has(kelurahan) ||
    !VALID_HAZARD_TYPES.has(hazardType) ||
    !VALID_RISK_LEVELS.has(riskLevel) ||
    !Number.isFinite(lat) ||
    lat < -90 ||
    lat > 90 ||
    !Number.isFinite(lng) ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  const safeId =
    typeof obj.id === 'string' && obj.id.trim()
      ? obj.id.trim().slice(0, 80)
      : fallbackId || `hz-${Date.now().toString(36)}`;
  return {
    id: safeId,
    name,
    kelurahan: kelurahan as Kelurahan,
    hazardType: hazardType as HazardZone['hazardType'],
    riskLevel: riskLevel as HazardZone['riskLevel'],
    lat: Math.round(lat * 1_000_000) / 1_000_000,
    lng: Math.round(lng * 1_000_000) / 1_000_000,
    radiusMeters: Number.isFinite(radiusMeters)
      ? Math.max(50, Math.min(5000, radiusMeters))
      : 300,
    elevationNote:
      typeof obj.elevationNote === 'string' ? obj.elevationNote.trim().slice(0, 300) : '',
    mitigation: typeof obj.mitigation === 'string' ? obj.mitigation.trim().slice(0, 400) : '',
  };
}

export function normalizeHazardZones(raw: unknown): HazardZone[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_HAZARD_ZONES.map((z) => ({ ...z }));
  }
  const result: HazardZone[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = normalizeHazardZoneItem(raw[i], `hz-${i + 1}`);
    if (item) result.push(item);
  }
  return result;
}

export interface KtaCard {
  id: string;
  userId: string;
  nomorKta: string;
  namaLengkap: string;
  jabatan: string;
  unitTugas: UnitAbsensi;
  memberCategory?: MemberCategory;
  kelurahan?: Kelurahan;
  rw?: string;
  tahunPengangkatan?: string;
  nik?: string;
  golonganDarah?: string;
  alamat?: string;
  fotoUrl?: string;
  tanggalTerbit: string;
  berlakuHingga: string;
  status: 'Aktif' | 'Nonaktif';
  tte?: ScheduleElectronicSignature;
  createdAt: string;
  updatedAt: string;
}

export interface ReportProgress {
  id: string;
  tahap: TahapLaporan;
  catatan: string;
  updatedBy: string;
  updatedByRole: string;
  fotoUrl?: string;
  timestamp: string;
}

export interface ReportReview {
  id: string;
  authorRole: 'pelapor' | 'super_admin';
  authorName: string;
  rating?: number;
  komentar: string;
  createdAt: string;
}

export interface ReportNotification {
  id: string;
  userId: string;
  reportId: string;
  ticketNumber: string;
  judul: string;
  tahap: TahapLaporan;
  message: string;
  actorName: string;
  type:
    | 'progress'
    | 'assign'
    | 'review_reply'
    | 'case_closed'
    | 'new_report'
    | 'new_review'
    | 'emergency'
    | 'escalation'
    | 'internal_chat'
    | 'attendance_dinas_luar'
    | 'leave'
    | 'event';
  read: boolean;
  createdAt: string;
}

export interface Report {
  id: string;
  ticketNumber: string;
  userId: string;
  namaPelapor: string;
  isAnonim: boolean;
  whatsappNumber?: string;
  deviceId?: string;
  judul: string;
  kelurahan: Kelurahan;
  tanggalKejadian: string;
  jamKejadian?: string;
  jenisLaporan: string;
  jenisLainnya?: string;
  isiLaporan: string;
  fotoUrl?: string;
  fotoUrls?: string[];
  lokasi: string;
  latitude?: number;
  longitude?: number;
  urgensi: Urgensi;
  tahap: TahapLaporan;
  officerStage?: OfficerStage;
  isSpam?: boolean;
  spamReason?: string;
  escalationStatus?: EscalationStatus;
  escalationReason?: string;
  escalationRequestedBy?: string;
  escalationRequestedAt?: string;
  escalationDecisionBy?: string;
  escalationDecisionNote?: string;
  escalationDecisionAt?: string;
  assignedUserIds?: string[];
  assignedNames?: string[];
  assignedBy?: string;
  assignedAt?: string;
  disposedByUserId?: string;
  disposedByRole?: UserRole;
  disposedByName?: string;
  disposedAt?: string;
  reviews?: ReportReview[];
  kasusDitutup?: boolean;
  kasusDitutupAt?: string;
  kasusDitutupOleh?: string;
  followUpCount?: number;
  lastFollowUpAt?: string;
  lastFollowUpBy?: string;
  lastFollowUpNote?: string;
  progressHistory: ReportProgress[];
  createdAt: string;
  updatedAt: string;
}

export interface PublicPost {
  id: string;
  slug: string;
  judul: string;
  deskripsi: string;
  isi: string;
  gambarUrl?: string;
  tags: string[];
  seoTitle?: string;
  seoDescription?: string;
  authorName: string;
  createdAt: string;
  published: boolean;
}

export interface PostCommentRecord {
  id: string;
  postId: string;
  authorName: string;
  authorEmail: string;
  text: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  senderName: string;
  senderEmail?: string;
  senderRole: 'warga' | 'admin';
  text: string;
  imageUrl?: string;
  timestamp: string;
}

export interface ChatSession {
  sessionId: string;
  wargaName: string;
  wargaEmail?: string;
  lastMessageAt: string;
  lastMessageText: string;
  unreadByAdmin: number;
  status?: 'menunggu' | 'aktif' | 'ditutup';
  acceptedBy?: string;
  acceptedAt?: string;
  closedBy?: string;
  closedAt?: string;
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  namaAnggota: string;
  unitTugas: UnitAbsensi;
  kelurahan?: Kelurahan;
  shift: 'Pagi' | 'Malam' | 'Non Shift';
  jamShift: '07:00–19:00' | '19:00–07:00' | '08:00–16:00 (Fleksibel)' | (string & {});
  tanggal: string;
  waktuMasuk: string;
  waktuKeluar?: string;
  fotoUrl?: string;
  catatan?: string;
  kegiatanFleksibel?: boolean;
  ketepatan?: 'Tepat Waktu' | 'Telat' | 'Mandiri';
  telatMenit?: number;
  jamMasukWib?: string;
  latitude?: number;
  longitude?: number;
  detectedKelurahan?: string;
  distanceKm?: number;
  isDinasLuar?: boolean;
  dinasLuarLokasi?: string;
  dinasLuarKeterangan?: string;
  dinasLuarTanggalMulai?: string;
  dinasLuarTanggalSelesai?: string;
  dinasLuarJamMulai?: string;
  dinasLuarJamSelesai?: string;
  isWfh?: boolean;
  wfhKeterangan?: string;
  wfhTanggalList?: string[];
  faceVerified?: boolean;
  metode_absen?: 'wajah' | 'manual';
  foto_bukti?: string;
  skor_kemiripan?: number;
  skor_liveness?: number;
  skor_antispoof?: number;
  metode_absen_pulang?: 'wajah' | 'manual';
  foto_bukti_pulang?: string;
  skor_kemiripan_pulang?: number;
  skor_liveness_pulang?: number;
  skor_antispoof_pulang?: number;
  autoClockOutDisabled?: boolean;
  status: 'Bertugas' | 'Selesai';
}

export interface ActivityReport {
  id: string;
  userId: string;
  namaAnggota: string;
  unitTugas: UnitAbsensi;
  judul: string;
  deskripsi?: string;
  fotoUrl?: string;
  fotoUrls?: string[];
  lokasi: string;
  jenisKegiatan: string;
  jenisLainnya?: string;
  statusPantauan: 'Menunggu Pantauan' | 'Terpantau';
  catatanAdmin?: string;
  dipantauOleh?: string;
  dipantauAt?: string;
  createdAt: string;
}

export interface LeaveRequest {
  id: string;
  userId: string;
  namaAnggota: string;
  unitTugas: UnitAbsensi;
  jenisIzin: JenisIzin;
  jenisLainnya?: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  keterangan: string;
  fotoUrl?: string;
  status: StatusIzin;
  catatanAdmin?: string;
  diprosesOleh?: string;
  diprosesAt?: string;
  createdAt: string;
}

export interface SessionRecord {
  token: string;
  userId: string;
  createdAt: string;
}

export interface MaintenanceConfig {
  enabled: boolean;
  title: string;
  message: string;
  estimatedEnd?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_MAINTENANCE_CONFIG: MaintenanceConfig = {
  enabled: false,
  title: 'Sistem Sedang Dalam Pemeliharaan (Maintenance)',
  message:
    'Portal LAPOR SiMandja Satgas Linmas Kecamatan Mandalajati sedang menjalani pemeliharaan terjadwal untuk peningkatan layanan dan keamanan. Silakan kembali beberapa saat lagi atau hubungi posko Mako di WhatsApp 0811131025 untuk keadaan darurat.',
  estimatedEnd: '',
};

export interface TteSignatory {
  title: string;
  name: string;
  nip: string;
  enabled: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface TteSettings {
  kecamatan: TteSignatory;
  kelurahan: Record<Kelurahan, TteSignatory>;
}

export const DEFAULT_TTE_SETTINGS: TteSettings = {
  kecamatan: {
    title: 'Kasi. Trantib Kec. Mandalajati',
    name: 'OLEH SOLIHIN, SHI',
    nip: 'NIP. 19690519 199803 1 004',
    enabled: true,
  },
  kelurahan: {
    Jatihandap: {
      title: 'Kasi. Pemerintahan Kel. Jatihandap',
      name: '',
      nip: '',
      enabled: true,
    },
    'Pasir Impun': {
      title: 'Kasi. Pemerintahan Kel. Pasir Impun',
      name: '',
      nip: '',
      enabled: true,
    },
    Sindangjaya: {
      title: 'Kasi. Pemerintahan Kel. Sindangjaya',
      name: '',
      nip: '',
      enabled: true,
    },
    Karangpamulang: {
      title: 'Kasi. Pemerintahan Kel. Karangpamulang',
      name: '',
      nip: '',
      enabled: true,
    },
  },
};

export function normalizeTteSettings(raw?: Partial<TteSettings> | null): TteSettings {
  const kelurahanList: Kelurahan[] = ['Jatihandap', 'Pasir Impun', 'Sindangjaya', 'Karangpamulang'];
  const srcKec = raw?.kecamatan;
  const kecamatan: TteSignatory = {
    title: String(srcKec?.title || DEFAULT_TTE_SETTINGS.kecamatan.title).trim(),
    name: String(srcKec?.name || DEFAULT_TTE_SETTINGS.kecamatan.name).trim(),
    nip: String(srcKec?.nip ?? DEFAULT_TTE_SETTINGS.kecamatan.nip).trim(),
    enabled: srcKec?.enabled !== undefined ? Boolean(srcKec.enabled) : true,
    ...(srcKec?.updatedAt ? { updatedAt: String(srcKec.updatedAt) } : {}),
    ...(srcKec?.updatedBy ? { updatedBy: String(srcKec.updatedBy) } : {}),
  };
  const kelurahan = {} as Record<Kelurahan, TteSignatory>;
  for (const kel of kelurahanList) {
    const def = DEFAULT_TTE_SETTINGS.kelurahan[kel];
    const srcKel = raw?.kelurahan?.[kel];
    kelurahan[kel] = {
      title: String(srcKel?.title || def.title).trim(),
      name: String(srcKel?.name ?? def.name).trim(),
      nip: String(srcKel?.nip ?? def.nip).trim(),
      enabled: srcKel?.enabled !== undefined ? Boolean(srcKel.enabled) : true,
      ...(srcKel?.updatedAt ? { updatedAt: String(srcKel.updatedAt) } : {}),
      ...(srcKel?.updatedBy ? { updatedBy: String(srcKel.updatedBy) } : {}),
    };
  }
  return { kecamatan, kelurahan };
}

export type ShiftCode = 'P' | 'M' | 'L' | 'N';

export interface ScheduleMemberRow {
  no: number;
  nama: string;
  pppkPw?: boolean;
  assignmentType?: 'shift' | 'non_shift';
  days: ShiftCode[];
}

export interface ScheduleElectronicSignature {
  enabled: boolean;
  signerName: string;
  signerTitle: string;
  signerNip?: string;
  signatureCode: string;
  signedAt: string;
  issuerUnit: string;
}

export interface ShiftLegendEntry {
  color: string;
  label: string;
}

export type ShiftLegendMap = Partial<Record<ShiftCode, ShiftLegendEntry>>;

export interface UnitShiftSchedule {
  id: string;
  unitTugas: UnitAbsensi;
  year: number;
  month: number;
  title: string;
  note?: string;
  signatoryTitle?: string;
  signatoryName?: string;
  signatoryNip?: string;
  signatureMode?: 'tte' | 'manual';
  tte?: ScheduleElectronicSignature;
  shiftLegend?: ShiftLegendMap;
  members: ScheduleMemberRow[];
  sourceType?: 'seed' | 'photo' | 'auto' | 'manual';
  updatedBy?: string;
  updatedAt: string;
}

export interface EmergencyAlert {
  id: string;
  title: string;
  message: string;
  severity: 'Siaga 1' | 'Darurat' | 'Peringatan';
  createdBy: string;
  createdAt: string;
}

export interface PatrolReport {
  id: string;
  userId: string;
  namaAnggota: string;
  unitTugas: UnitAbsensi;
  judul: string;
  deskripsi: string;
  lokasi: string;
  kelurahan: Kelurahan;
  kategori: string;
  urgensi: Urgensi;
  latitude?: number;
  longitude?: number;
  fotoUrl?: string;
  status: 'Dilaporkan' | 'Ditindaklanjuti' | 'Selesai';
  catatanAdmin?: string;
  ditindakOleh?: string;
  createdAt: string;
}

export interface StoredPushSubscription {
  id: string;
  userId: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent?: string;
  createdAt: string;
}

export interface StoredVapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export type AuditLogCategory = 'laporan' | 'chat' | 'akun' | 'izin' | 'darurat' | 'sistem';

export interface AdminAuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  category: AuditLogCategory;
  targetId?: string;
  targetLabel?: string;
  details: string;
  createdAt: string;
}

export type EventDutyType = 'Acara Besar' | 'Acara';
export type EventTargetScope = 'semua' | 'kecamatan' | 'kelurahan' | 'perorangan';
export type EventStatus = 'Aktif' | 'Selesai' | 'Dibatalkan';

export interface SpecialEventAssignment {
  id: string;
  title: string;
  eventType: EventDutyType;
  targetScope: EventTargetScope;
  targetKelurahan?: Kelurahan;
  targetUserIds?: string[];
  tanggal: string;
  startTime: string;
  endTime: string;
  lokasi: string;
  description?: string;
  status: EventStatus;
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface SpecialEventAttendance {
  id: string;
  eventId: string;
  userId: string;
  namaAnggota: string;
  unitTugas: UnitAbsensi;
  kelurahan?: Kelurahan;
  tanggal: string;
  waktuMasuk: string;
  waktuKeluar?: string;
  jamMasukWib: string;
  jamKeluarWib?: string;
  ketepatan: 'Tepat Waktu' | 'Telat' | 'Mandiri';
  telatMenit: number;
  fotoUrl: string;
  fotoPulangUrl?: string;
  catatan?: string;
  latitude?: number;
  longitude?: number;
  metodeVerifikasi?: 'face' | 'manual';
  skorKemiripan?: number;
  skorLiveness?: number;
  skorAntispoof?: number;
  status: 'Hadir' | 'Selesai';
}

export interface DatabaseSchema {
  users: StoredUser[];
  sessions: SessionRecord[];
  reports: Report[];
  posts: PublicPost[];
  postComments: PostCommentRecord[];
  chatSessions: ChatSession[];
  chatMessages: ChatMessage[];
  attendance: AttendanceRecord[];
  activityReports: ActivityReport[];
  leaveRequests: LeaveRequest[];
  notifications: ReportNotification[];
  schedules: UnitShiftSchedule[];
  emergencyAlerts: EmergencyAlert[];
  patrolReports: PatrolReport[];
  ktaCards?: KtaCard[];
  deletedKtaUserIds?: string[];
  appliedMigrations?: string[];
  specialAnnouncements?: SpecialAnnouncement[];
  homePopups?: HomePopupAnnouncement[];
  internalChatMessages?: InternalChatMessage[];
  internalChatThreads?: InternalChatThreadMeta[];
  siteConfig?: SiteConfig;
  customPages?: CustomPageItem[];
  apiKeyVault?: EncryptedApiKeyRecord[];
  telegramSettings?: {
    enabled: boolean;
    chatId: string;
    notifyAllReports: boolean;
    notifyDisposisi: boolean;
    notifySlaEscalation: boolean;
    notifyAttendance?: boolean;
    notifyReviews?: boolean;
    notifyDailyRecap?: boolean;
    webhookSecret?: string;
    webhookEnabled?: boolean;
    updatedAt?: string;
    updatedBy?: string;
  };
  pushSubscriptions?: StoredPushSubscription[];
  vapidKeys?: StoredVapidKeys;
  auditLogs?: AdminAuditLog[];
  slaAlertedKeys?: string[];
  specialEvents?: SpecialEventAssignment[];
  eventAttendances?: SpecialEventAttendance[];
  autoClockOutDisabledIds?: string[];
  attendanceCorrections?: AttendanceCorrectionRequest[];
  shiftSwapRequests?: ShiftSwapRequest[];
  passwordResetTokens?: Array<{
    id: string;
    userId: string;
    tokenHash: string;
    codeHash?: string;
    expiresAt: string;
    usedAt?: string;
    createdAt: string;
    createdBy?: string;
  }>;
  quickReplies?: ChatQuickReply[];
  patrolCheckpoints?: PatrolCheckpoint[];
  patrolLogs?: PatrolLog[];
  inventoryItems?: InventoryItem[];
  smtpSettings?: {
    enabled?: boolean;
    host?: string;
    port?: number;
    user?: string;
    passEnc?: { ciphertext: string; iv: string; authTag: string; last4: string };
    from?: string;
    updatedAt?: string;
    updatedBy?: string;
  };
  whatsappSettings?: {
    enabled?: boolean;
    provider?: 'fonnte' | 'wablas' | 'meta' | 'custom';
    apiUrl?: string;
    phoneNumberId?: string;
    apiKeyEnc?: { ciphertext: string; iv: string; authTag: string; last4: string };
    groupForwardEnabled?: boolean;
    groupIds?: {
      semuanya?: string;
      kecamatan?: string;
      kelurahan?: Partial<Record<Kelurahan, string>>;
    };
    updatedAt?: string;
    updatedBy?: string;
  };
  turnstileSettings?: {
    enabled?: boolean;
    siteKey?: string;
    secretKeyEnc?: { ciphertext: string; iv: string; authTag: string; last4: string };
    theme?: 'auto' | 'light' | 'dark';
    updatedAt?: string;
    updatedBy?: string;
  };
  googleOAuthSettings?: {
    enabled?: boolean;
    clientId?: string;
    clientSecretEnc?: { ciphertext: string; iv: string; authTag: string; last4: string };
    redirectUri?: string;
    updatedAt?: string;
    updatedBy?: string;
  };
  hazardZones?: HazardZone[];
  themeSettings?: {
    theme_mode: 'auto' | 'manual';
    active_manual_theme:
      | 'default'
      | 'ramadhan'
      | 'idul-fitri'
      | 'kemerdekaan'
      | 'natal'
      | 'tahun-baru'
      | 'imlek'
      | 'linmas-mendagri';
    show_theme_banner: boolean;
    theme_decoration_level?: 'full' | 'minimal' | 'colors';
    theme_greetings?: Record<string, string>;
    updated_by?: string;
    updated_at?: string;
  };
  reportDispositionResponses?: Record<string, Record<string, DispositionResponse>>;
  chatSessionTargets?: Record<
    string,
    {
      targetType: 'kecamatan' | 'kelurahan';
      targetKelurahan?: Kelurahan;
      handlerRole?: 'cs' | 'super_admin' | 'admin_kelurahan';
      handlerUserId?: string;
      handlerName?: string;
      handlerKelurahan?: Kelurahan;
      handledAt?: string;
      transferredFromRole?: 'cs' | 'super_admin' | 'admin_kelurahan';
      transferredFromName?: string;
      transferredFromKelurahan?: Kelurahan;
      transferredAt?: string;
      hiddenForKeys?: string[];
    }
  >;
  ticketCounter: number;
  maintenance?: MaintenanceConfig;
  tteSettings?: TteSettings;
  faceVerificationSettings?: FaceVerificationSettings;
  chatPresenceMode?: 'auto' | 'online' | 'standby';
}

export type ActiveDbDriver = 'mysql' | 'sqlite' | 'json';

export interface DatabaseStatusInfo {
  driver: ActiveDbDriver;
  label: string;
  location: string;
  tables: Record<string, number>;
}

interface SqliteStatement {
  run(...params: Array<string | number | bigint | Uint8Array | null>): unknown;
  all(...params: Array<string | number | bigint | Uint8Array | null>): Array<Record<string, unknown>>;
  get(...params: Array<string | number | bigint | Uint8Array | null>): Record<string, unknown> | undefined;
}

interface SqliteDatabaseLike {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
}

const s = (v: unknown): string | null =>
  v === undefined || v === null || v === '' ? null : String(v);
const sKeepEmpty = (v: unknown): string => (v === undefined || v === null ? '' : String(v));
const n = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;
const b = (v: unknown): number => (v ? 1 : 0);

function parseJsonArray(raw: unknown): string[] | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : undefined;
  } catch {
    return undefined;
  }
}

function parseFaceEmbeddings(raw: unknown): number[][] | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return undefined;
    const valid = parsed
      .filter((vec): vec is number[] => Array.isArray(vec) && vec.length >= 64)
      .map((vec) => vec.map((v) => Number(v)))
      .filter((vec) => vec.every((v) => Number.isFinite(v)));
    return valid.length > 0 ? valid.slice(0, 5) : undefined;
  } catch {
    return undefined;
  }
}

function sqlVal(v: unknown): string {
  if (v === undefined || v === null) return 'NULL';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  if (typeof v === 'boolean') return v ? '1' : '0';
  const str = String(v)
    .replace(/\\/g, '\\\\')
    .replace(/\u0000/g, '\\0')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\x1a/g, '\\Z')
    .replace(/'/g, "\\'");
  return `'${str}'`;
}

const SQLITE_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  nama_lengkap TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  member_category TEXT,
  status TEXT NOT NULL DEFAULT 'Aktif',
  kelurahan TEXT,
  rw TEXT,
  unit_tugas TEXT,
  tahun_pengangkatan TEXT,
  avatar_url TEXT,
  email_verified INTEGER NOT NULL DEFAULT 0,
  verification_token TEXT,
  google_linked INTEGER NOT NULL DEFAULT 0,
  face_registered INTEGER NOT NULL DEFAULT 0,
  face_embeddings_json TEXT,
  face_sample_url TEXT,
  face_registered_at TEXT,
  allow_face_reenroll INTEGER NOT NULL DEFAULT 0,
  is_p3k INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  ticket_number TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  nama_pelapor TEXT NOT NULL,
  is_anonim INTEGER NOT NULL DEFAULT 0,
  whatsapp_number TEXT,
  device_id TEXT,
  judul TEXT NOT NULL,
  kelurahan TEXT NOT NULL,
  tanggal_kejadian TEXT NOT NULL,
  jam_kejadian TEXT,
  jenis_laporan TEXT NOT NULL,
  jenis_lainnya TEXT,
  isi_laporan TEXT NOT NULL,
  foto_url TEXT,
  foto_urls_json TEXT,
  lokasi TEXT NOT NULL,
  latitude REAL,
  longitude REAL,
  urgensi TEXT NOT NULL,
  tahap TEXT NOT NULL,
  officer_stage TEXT,
  is_spam INTEGER NOT NULL DEFAULT 0,
  spam_reason TEXT,
  escalation_status TEXT,
  escalation_reason TEXT,
  escalation_requested_by TEXT,
  escalation_requested_at TEXT,
  escalation_decision_by TEXT,
  escalation_decision_note TEXT,
  escalation_decision_at TEXT,
  assigned_user_ids_json TEXT,
  assigned_names_json TEXT,
  assigned_by TEXT,
  assigned_at TEXT,
  kasus_ditutup INTEGER NOT NULL DEFAULT 0,
  kasus_ditutup_at TEXT,
  kasus_ditutup_oleh TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reports_user ON reports(user_id);
CREATE INDEX IF NOT EXISTS idx_reports_kelurahan ON reports(kelurahan);

CREATE TABLE IF NOT EXISTS report_progress (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  tahap TEXT NOT NULL,
  catatan TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  updated_by_role TEXT NOT NULL,
  foto_url TEXT,
  timestamp TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_progress_report ON report_progress(report_id);

CREATE TABLE IF NOT EXISTS report_reviews (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  author_role TEXT NOT NULL,
  author_name TEXT NOT NULL,
  rating INTEGER,
  komentar TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reviews_report ON report_reviews(report_id);

CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  judul TEXT NOT NULL,
  deskripsi TEXT NOT NULL,
  isi TEXT NOT NULL,
  gambar_url TEXT,
  tags_json TEXT NOT NULL,
  seo_title TEXT,
  seo_description TEXT,
  author_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS post_comments (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_email TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_post_comments_post ON post_comments(post_id);

CREATE TABLE IF NOT EXISTS chat_sessions (
  session_id TEXT PRIMARY KEY,
  warga_name TEXT NOT NULL,
  warga_email TEXT,
  last_message_at TEXT NOT NULL,
  last_message_text TEXT NOT NULL,
  unread_by_admin INTEGER NOT NULL DEFAULT 0,
  status TEXT,
  accepted_by TEXT,
  accepted_at TEXT,
  closed_by TEXT,
  closed_at TEXT
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  sender_name TEXT NOT NULL,
  sender_email TEXT,
  sender_role TEXT NOT NULL,
  text TEXT NOT NULL,
  image_url TEXT,
  timestamp TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chat_msg_session ON chat_messages(session_id);

CREATE TABLE IF NOT EXISTS attendance (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  nama_anggota TEXT NOT NULL,
  unit_tugas TEXT NOT NULL,
  kelurahan TEXT,
  shift TEXT NOT NULL,
  jam_shift TEXT NOT NULL,
  tanggal TEXT NOT NULL,
  waktu_masuk TEXT NOT NULL,
  waktu_keluar TEXT,
  foto_url TEXT,
  catatan TEXT,
  kegiatan_fleksibel INTEGER NOT NULL DEFAULT 0,
  ketepatan TEXT,
  telat_menit INTEGER,
  jam_masuk_wib TEXT,
  latitude REAL,
  longitude REAL,
  detected_kelurahan TEXT,
  distance_km REAL,
  is_dinas_luar INTEGER NOT NULL DEFAULT 0,
  dinas_luar_lokasi TEXT,
  dinas_luar_keterangan TEXT,
  is_wfh INTEGER NOT NULL DEFAULT 0,
  wfh_keterangan TEXT,
  face_verified INTEGER NOT NULL DEFAULT 0,
  metode_absen TEXT,
  foto_bukti TEXT,
  skor_kemiripan REAL,
  skor_liveness REAL,
  skor_antispoof REAL,
  metode_absen_pulang TEXT,
  foto_bukti_pulang TEXT,
  skor_kemiripan_pulang REAL,
  skor_liveness_pulang REAL,
  skor_antispoof_pulang REAL,
  status TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attendance_user ON attendance(user_id);

CREATE TABLE IF NOT EXISTS activity_reports (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  nama_anggota TEXT NOT NULL,
  unit_tugas TEXT NOT NULL,
  judul TEXT NOT NULL,
  deskripsi TEXT,
  foto_url TEXT,
  foto_urls_json TEXT,
  lokasi TEXT NOT NULL,
  jenis_kegiatan TEXT NOT NULL,
  jenis_lainnya TEXT,
  status_pantauan TEXT NOT NULL,
  catatan_admin TEXT,
  dipantau_oleh TEXT,
  dipantau_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_reports(user_id);

CREATE TABLE IF NOT EXISTS leave_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  nama_anggota TEXT NOT NULL,
  unit_tugas TEXT NOT NULL,
  jenis_izin TEXT NOT NULL,
  jenis_lainnya TEXT,
  tanggal_mulai TEXT NOT NULL,
  tanggal_selesai TEXT NOT NULL,
  keterangan TEXT NOT NULL,
  foto_url TEXT,
  status TEXT NOT NULL,
  catatan_admin TEXT,
  diproses_oleh TEXT,
  diproses_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_leave_user ON leave_requests(user_id);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  report_id TEXT NOT NULL,
  ticket_number TEXT NOT NULL,
  judul TEXT NOT NULL,
  tahap TEXT NOT NULL,
  message TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  type TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id);

CREATE TABLE IF NOT EXISTS schedules (
  id TEXT PRIMARY KEY,
  unit_tugas TEXT NOT NULL,
  year INTEGER NOT NULL,
  month INTEGER NOT NULL,
  title TEXT NOT NULL,
  note TEXT,
  signatory_title TEXT,
  signatory_name TEXT,
  signatory_nip TEXT,
  tte_json TEXT,
  legend_json TEXT,
  members_json TEXT NOT NULL,
  source_type TEXT,
  updated_by TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS emergency_alerts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  severity TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS patrol_reports (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  nama_anggota TEXT NOT NULL,
  unit_tugas TEXT NOT NULL,
  judul TEXT NOT NULL,
  deskripsi TEXT NOT NULL,
  lokasi TEXT NOT NULL,
  kelurahan TEXT NOT NULL,
  kategori TEXT NOT NULL,
  urgensi TEXT NOT NULL,
  latitude REAL,
  longitude REAL,
  foto_url TEXT,
  status TEXT NOT NULL,
  catatan_admin TEXT,
  ditindak_oleh TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_patrol_user ON patrol_reports(user_id);

CREATE TABLE IF NOT EXISTS kta_cards (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  nomor_kta TEXT NOT NULL UNIQUE,
  nama_lengkap TEXT NOT NULL,
  jabatan TEXT NOT NULL,
  unit_tugas TEXT NOT NULL,
  member_category TEXT,
  kelurahan TEXT,
  rw TEXT,
  tahun_pengangkatan TEXT,
  nik TEXT,
  golongan_darah TEXT,
  alamat TEXT,
  foto_url TEXT,
  tanggal_terbit TEXT NOT NULL,
  berlaku_hingga TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Aktif',
  tte_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_kta_user ON kta_cards(user_id);

CREATE TABLE IF NOT EXISTS special_announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  category TEXT NOT NULL,
  target_scope TEXT NOT NULL,
  target_kelurahan TEXT,
  event_date TEXT,
  event_time TEXT,
  location TEXT,
  is_important INTEGER NOT NULL DEFAULT 0,
  created_by_id TEXT NOT NULL,
  created_by_name TEXT NOT NULL,
  created_by_role TEXT NOT NULL,
  created_by_kelurahan TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_special_ann_created ON special_announcements(created_at);

CREATE TABLE IF NOT EXISTS app_meta (
  meta_key TEXT PRIMARY KEY,
  meta_value TEXT NOT NULL
);
`;

export const MYSQL_TABLES_DDL: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    username VARCHAR(64) NOT NULL UNIQUE,
    nama_lengkap VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(32) NOT NULL,
    member_category VARCHAR(32) NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'Aktif',
    kelurahan VARCHAR(64) NULL,
    rw VARCHAR(32) NULL,
    unit_tugas VARCHAR(100) NULL,
    tahun_pengangkatan VARCHAR(16) NULL,
    avatar_url LONGTEXT NULL,
    email_verified TINYINT(1) NOT NULL DEFAULT 0,
    verification_token VARCHAR(64) NULL,
    google_linked TINYINT(1) NOT NULL DEFAULT 0,
    face_registered TINYINT(1) NOT NULL DEFAULT 0,
    face_embeddings_json LONGTEXT NULL,
    face_sample_url LONGTEXT NULL,
    face_registered_at VARCHAR(40) NULL,
    allow_face_reenroll TINYINT(1) NOT NULL DEFAULT 0,
    is_p3k TINYINT(1) NOT NULL DEFAULT 0,
    created_at VARCHAR(40) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS sessions (
    token VARCHAR(128) NOT NULL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    created_at VARCHAR(40) NOT NULL,
    INDEX idx_sessions_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS reports (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    ticket_number VARCHAR(64) NOT NULL UNIQUE,
    user_id VARCHAR(64) NOT NULL,
    nama_pelapor VARCHAR(255) NOT NULL,
    is_anonim TINYINT(1) NOT NULL DEFAULT 0,
    whatsapp_number VARCHAR(32) NULL,
    device_id VARCHAR(128) NULL,
    judul VARCHAR(255) NOT NULL,
    kelurahan VARCHAR(64) NOT NULL,
    tanggal_kejadian VARCHAR(32) NOT NULL,
    jam_kejadian VARCHAR(32) NULL,
    jenis_laporan VARCHAR(255) NOT NULL,
    jenis_lainnya VARCHAR(255) NULL,
    isi_laporan TEXT NOT NULL,
    foto_url LONGTEXT NULL,
    foto_urls_json LONGTEXT NULL,
    lokasi VARCHAR(255) NOT NULL,
    latitude DOUBLE NULL,
    longitude DOUBLE NULL,
    urgensi VARCHAR(32) NOT NULL,
    tahap VARCHAR(64) NOT NULL,
    officer_stage VARCHAR(64) NULL,
    is_spam TINYINT(1) NOT NULL DEFAULT 0,
    spam_reason TEXT NULL,
    escalation_status VARCHAR(32) NULL,
    escalation_reason TEXT NULL,
    escalation_requested_by VARCHAR(255) NULL,
    escalation_requested_at VARCHAR(40) NULL,
    escalation_decision_by VARCHAR(255) NULL,
    escalation_decision_note TEXT NULL,
    escalation_decision_at VARCHAR(40) NULL,
    assigned_user_ids_json TEXT NULL,
    assigned_names_json TEXT NULL,
    assigned_by VARCHAR(255) NULL,
    assigned_at VARCHAR(40) NULL,
    kasus_ditutup TINYINT(1) NOT NULL DEFAULT 0,
    kasus_ditutup_at VARCHAR(40) NULL,
    kasus_ditutup_oleh VARCHAR(255) NULL,
    created_at VARCHAR(40) NOT NULL,
    updated_at VARCHAR(40) NOT NULL,
    INDEX idx_reports_user (user_id),
    INDEX idx_reports_kelurahan (kelurahan)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS report_progress (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    report_id VARCHAR(64) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    tahap VARCHAR(64) NOT NULL,
    catatan TEXT NOT NULL,
    updated_by VARCHAR(255) NOT NULL,
    updated_by_role VARCHAR(64) NOT NULL,
    foto_url LONGTEXT NULL,
    timestamp VARCHAR(40) NOT NULL,
    INDEX idx_progress_report (report_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS report_reviews (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    report_id VARCHAR(64) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    author_role VARCHAR(32) NOT NULL,
    author_name VARCHAR(255) NOT NULL,
    rating INT NULL,
    komentar TEXT NOT NULL,
    created_at VARCHAR(40) NOT NULL,
    INDEX idx_reviews_report (report_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS posts (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    slug VARCHAR(255) NOT NULL UNIQUE,
    judul VARCHAR(255) NOT NULL,
    deskripsi TEXT NOT NULL,
    isi LONGTEXT NOT NULL,
    gambar_url LONGTEXT NULL,
    tags_json TEXT NOT NULL,
    seo_title VARCHAR(255) NULL,
    seo_description TEXT NULL,
    author_name VARCHAR(255) NOT NULL,
    created_at VARCHAR(40) NOT NULL,
    published TINYINT(1) NOT NULL DEFAULT 1
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS post_comments (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    post_id VARCHAR(64) NOT NULL,
    author_name VARCHAR(255) NOT NULL,
    author_email VARCHAR(255) NOT NULL,
    text TEXT NOT NULL,
    created_at VARCHAR(40) NOT NULL,
    INDEX idx_post_comments_post (post_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS chat_sessions (
    session_id VARCHAR(128) NOT NULL PRIMARY KEY,
    warga_name VARCHAR(255) NOT NULL,
    warga_email VARCHAR(255) NULL,
    last_message_at VARCHAR(40) NOT NULL,
    last_message_text TEXT NOT NULL,
    unread_by_admin INT NOT NULL DEFAULT 0,
    status VARCHAR(32) NULL,
    accepted_by VARCHAR(255) NULL,
    accepted_at VARCHAR(40) NULL,
    closed_by VARCHAR(255) NULL,
    closed_at VARCHAR(40) NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS chat_messages (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    session_id VARCHAR(128) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    sender_name VARCHAR(255) NOT NULL,
    sender_email VARCHAR(255) NULL,
    sender_role VARCHAR(32) NOT NULL,
    text TEXT NOT NULL,
    image_url LONGTEXT NULL,
    timestamp VARCHAR(40) NOT NULL,
    INDEX idx_chat_msg_session (session_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS attendance (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    nama_anggota VARCHAR(255) NOT NULL,
    unit_tugas VARCHAR(100) NOT NULL,
    kelurahan VARCHAR(64) NULL,
    shift VARCHAR(32) NOT NULL,
    jam_shift VARCHAR(64) NOT NULL,
    tanggal VARCHAR(32) NOT NULL,
    waktu_masuk VARCHAR(40) NOT NULL,
    waktu_keluar VARCHAR(40) NULL,
    foto_url LONGTEXT NULL,
    catatan TEXT NULL,
    kegiatan_fleksibel TINYINT(1) NOT NULL DEFAULT 0,
    ketepatan VARCHAR(32) NULL,
    telat_menit INT NULL,
    jam_masuk_wib VARCHAR(16) NULL,
    latitude DOUBLE NULL,
    longitude DOUBLE NULL,
    detected_kelurahan VARCHAR(64) NULL,
    distance_km DOUBLE NULL,
    is_dinas_luar TINYINT(1) NOT NULL DEFAULT 0,
    dinas_luar_lokasi VARCHAR(255) NULL,
    dinas_luar_keterangan TEXT NULL,
    is_wfh TINYINT(1) NOT NULL DEFAULT 0,
    wfh_keterangan TEXT NULL,
    face_verified TINYINT(1) NOT NULL DEFAULT 0,
    metode_absen VARCHAR(16) NULL,
    foto_bukti LONGTEXT NULL,
    skor_kemiripan DOUBLE NULL,
    skor_liveness DOUBLE NULL,
    skor_antispoof DOUBLE NULL,
    metode_absen_pulang VARCHAR(16) NULL,
    foto_bukti_pulang LONGTEXT NULL,
    skor_kemiripan_pulang DOUBLE NULL,
    skor_liveness_pulang DOUBLE NULL,
    skor_antispoof_pulang DOUBLE NULL,
    status VARCHAR(32) NOT NULL,
    INDEX idx_attendance_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS activity_reports (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    nama_anggota VARCHAR(255) NOT NULL,
    unit_tugas VARCHAR(100) NOT NULL,
    judul VARCHAR(255) NOT NULL,
    deskripsi TEXT NULL,
    foto_url LONGTEXT NULL,
    foto_urls_json LONGTEXT NULL,
    lokasi VARCHAR(255) NOT NULL,
    jenis_kegiatan VARCHAR(128) NOT NULL,
    jenis_lainnya VARCHAR(255) NULL,
    status_pantauan VARCHAR(64) NOT NULL,
    catatan_admin TEXT NULL,
    dipantau_oleh VARCHAR(255) NULL,
    dipantau_at VARCHAR(40) NULL,
    created_at VARCHAR(40) NOT NULL,
    INDEX idx_activity_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS leave_requests (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    nama_anggota VARCHAR(255) NOT NULL,
    unit_tugas VARCHAR(100) NOT NULL,
    jenis_izin VARCHAR(64) NOT NULL,
    jenis_lainnya VARCHAR(255) NULL,
    tanggal_mulai VARCHAR(32) NOT NULL,
    tanggal_selesai VARCHAR(32) NOT NULL,
    keterangan TEXT NOT NULL,
    foto_url LONGTEXT NULL,
    status VARCHAR(64) NOT NULL,
    catatan_admin TEXT NULL,
    diproses_oleh VARCHAR(255) NULL,
    diproses_at VARCHAR(40) NULL,
    created_at VARCHAR(40) NOT NULL,
    INDEX idx_leave_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS notifications (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    report_id VARCHAR(64) NOT NULL,
    ticket_number VARCHAR(64) NOT NULL,
    judul VARCHAR(255) NOT NULL,
    tahap VARCHAR(64) NOT NULL,
    message TEXT NOT NULL,
    actor_name VARCHAR(255) NOT NULL,
    type VARCHAR(32) NOT NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    created_at VARCHAR(40) NOT NULL,
    INDEX idx_notif_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS schedules (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    unit_tugas VARCHAR(100) NOT NULL,
    year INT NOT NULL,
    month INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    note TEXT NULL,
    signatory_title VARCHAR(255) NULL,
    signatory_name VARCHAR(255) NULL,
    signatory_nip VARCHAR(128) NULL,
    tte_json LONGTEXT NULL,
    legend_json LONGTEXT NULL,
    members_json LONGTEXT NOT NULL,
    source_type VARCHAR(32) NULL,
    updated_by VARCHAR(255) NULL,
    updated_at VARCHAR(40) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS emergency_alerts (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    severity VARCHAR(32) NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    created_at VARCHAR(40) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS patrol_reports (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    nama_anggota VARCHAR(255) NOT NULL,
    unit_tugas VARCHAR(100) NOT NULL,
    judul VARCHAR(255) NOT NULL,
    deskripsi TEXT NOT NULL,
    lokasi VARCHAR(255) NOT NULL,
    kelurahan VARCHAR(64) NOT NULL,
    kategori VARCHAR(128) NOT NULL,
    urgensi VARCHAR(32) NOT NULL,
    latitude DOUBLE NULL,
    longitude DOUBLE NULL,
    foto_url LONGTEXT NULL,
    status VARCHAR(32) NOT NULL,
    catatan_admin TEXT NULL,
    ditindak_oleh VARCHAR(255) NULL,
    created_at VARCHAR(40) NOT NULL,
    INDEX idx_patrol_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS kta_cards (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL UNIQUE,
    nomor_kta VARCHAR(64) NOT NULL UNIQUE,
    nama_lengkap VARCHAR(255) NOT NULL,
    jabatan VARCHAR(255) NOT NULL,
    unit_tugas VARCHAR(100) NOT NULL,
    member_category VARCHAR(32) NULL,
    kelurahan VARCHAR(64) NULL,
    rw VARCHAR(32) NULL,
    tahun_pengangkatan VARCHAR(16) NULL,
    nik VARCHAR(64) NULL,
    golongan_darah VARCHAR(16) NULL,
    alamat TEXT NULL,
    foto_url LONGTEXT NULL,
    tanggal_terbit VARCHAR(32) NOT NULL,
    berlaku_hingga VARCHAR(32) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'Aktif',
    tte_json LONGTEXT NULL,
    created_at VARCHAR(40) NOT NULL,
    updated_at VARCHAR(40) NOT NULL,
    INDEX idx_kta_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS special_announcements (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    category VARCHAR(128) NOT NULL,
    target_scope VARCHAR(32) NOT NULL,
    target_kelurahan VARCHAR(64) NULL,
    event_date VARCHAR(32) NULL,
    event_time VARCHAR(32) NULL,
    location VARCHAR(255) NULL,
    is_important TINYINT(1) NOT NULL DEFAULT 0,
    created_by_id VARCHAR(64) NOT NULL,
    created_by_name VARCHAR(255) NOT NULL,
    created_by_role VARCHAR(32) NOT NULL,
    created_by_kelurahan VARCHAR(64) NULL,
    created_at VARCHAR(40) NOT NULL,
    INDEX idx_special_ann_created (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS app_meta (
    meta_key VARCHAR(64) NOT NULL PRIMARY KEY,
    meta_value TEXT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

function hydrateFromRows(rows: {
  users: Array<Record<string, unknown>>;
  sessions: Array<Record<string, unknown>>;
  reports: Array<Record<string, unknown>>;
  progress: Array<Record<string, unknown>>;
  reviews: Array<Record<string, unknown>>;
  posts: Array<Record<string, unknown>>;
  postComments?: Array<Record<string, unknown>>;
  chatSessions: Array<Record<string, unknown>>;
  chatMessages: Array<Record<string, unknown>>;
  attendance: Array<Record<string, unknown>>;
  activityReports: Array<Record<string, unknown>>;
  leaveRequests: Array<Record<string, unknown>>;
  notifications: Array<Record<string, unknown>>;
  schedules?: Array<Record<string, unknown>>;
  emergencyAlerts?: Array<Record<string, unknown>>;
  patrolReports?: Array<Record<string, unknown>>;
  ktaCards?: Array<Record<string, unknown>>;
  specialAnnouncements?: Array<Record<string, unknown>>;
  meta: Array<Record<string, unknown>>;
}): DatabaseSchema {
  const progressByReport = new Map<string, ReportProgress[]>();
  for (const row of rows.progress) {
    const rid = String(row.report_id);
    const list = progressByReport.get(rid) || [];
    list.push({
      id: String(row.id),
      tahap: row.tahap as TahapLaporan,
      catatan: String(row.catatan ?? ''),
      updatedBy: String(row.updated_by ?? ''),
      updatedByRole: String(row.updated_by_role ?? ''),
      fotoUrl: row.foto_url ? String(row.foto_url) : undefined,
      timestamp: String(row.timestamp ?? ''),
    });
    progressByReport.set(rid, list);
  }

  const reviewsByReport = new Map<string, ReportReview[]>();
  for (const row of rows.reviews) {
    const rid = String(row.report_id);
    const list = reviewsByReport.get(rid) || [];
    list.push({
      id: String(row.id),
      authorRole: row.author_role as 'pelapor' | 'super_admin',
      authorName: String(row.author_name ?? ''),
      rating: typeof row.rating === 'number' ? row.rating : undefined,
      komentar: String(row.komentar ?? ''),
      createdAt: String(row.created_at ?? ''),
    });
    reviewsByReport.set(rid, list);
  }

  const ticketMeta = rows.meta.find((m) => String(m.meta_key) === 'ticketCounter');
  const ticketCounter = ticketMeta ? Math.max(1, Number(ticketMeta.meta_value) || 5) : 5;

  const maintMeta = rows.meta.find((m) => String(m.meta_key) === 'maintenanceConfig');
  let maintenance: MaintenanceConfig = { ...DEFAULT_MAINTENANCE_CONFIG };
  if (maintMeta && typeof maintMeta.meta_value === 'string') {
    try {
      const parsedMaint = JSON.parse(maintMeta.meta_value) as Partial<MaintenanceConfig>;
      maintenance = {
        enabled: Boolean(parsedMaint.enabled),
        title: String(parsedMaint.title || DEFAULT_MAINTENANCE_CONFIG.title),
        message: String(parsedMaint.message || DEFAULT_MAINTENANCE_CONFIG.message),
        estimatedEnd: String(parsedMaint.estimatedEnd || ''),
        updatedAt: parsedMaint.updatedAt ? String(parsedMaint.updatedAt) : undefined,
        updatedBy: parsedMaint.updatedBy ? String(parsedMaint.updatedBy) : undefined,
      };
    } catch {
      maintenance = { ...DEFAULT_MAINTENANCE_CONFIG };
    }
  }

  const chatPresenceMeta = rows.meta.find((m) => String(m.meta_key) === 'chatPresenceMode');
  const rawPresence = chatPresenceMeta ? String(chatPresenceMeta.meta_value) : 'auto';
  const chatPresenceMode: 'auto' | 'online' | 'standby' =
    rawPresence === 'online' || rawPresence === 'standby' ? rawPresence : 'auto';

  const deletedKtaMeta = rows.meta.find((m) => String(m.meta_key) === 'deletedKtaUserIds');
  const deletedKtaUserIds = parseJsonArray(deletedKtaMeta?.meta_value) || [];

  const homePopupsMeta = rows.meta.find((m) => String(m.meta_key) === 'homePopups');
  let rawHomePopups: unknown[] = [];
  if (homePopupsMeta && typeof homePopupsMeta.meta_value === 'string') {
    try {
      const parsedPopups = JSON.parse(homePopupsMeta.meta_value);
      if (Array.isArray(parsedPopups)) rawHomePopups = parsedPopups;
    } catch {
      rawHomePopups = [];
    }
  }
  const homePopups: HomePopupAnnouncement[] = rawHomePopups
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: String(item.id || ''),
      badge: String(item.badge || 'Pengumuman'),
      title: String(item.title || ''),
      content: String(item.content || ''),
      imageUrl: item.imageUrl ? String(item.imageUrl) : undefined,
      buttonLabel: item.buttonLabel ? String(item.buttonLabel) : undefined,
      buttonUrl: item.buttonUrl ? String(item.buttonUrl) : undefined,
      theme: (['emerald', 'amber', 'rose', 'slate'].includes(String(item.theme))
        ? String(item.theme)
        : 'emerald') as HomePopupTheme,
      active: Boolean(item.active),
      frequency: (['once_session', 'once_day', 'always'].includes(String(item.frequency))
        ? String(item.frequency)
        : 'once_session') as HomePopupFrequency,
      startDate: item.startDate ? String(item.startDate) : undefined,
      endDate: item.endDate ? String(item.endDate) : undefined,
      createdById: String(item.createdById || ''),
      createdByName: String(item.createdByName || 'Super Admin'),
      createdAt: String(item.createdAt || new Date().toISOString()),
      updatedAt: String(item.updatedAt || item.createdAt || new Date().toISOString()),
    }))
    .filter((item) => Boolean(item.id && item.title));

  const internalChatMsgsMeta = rows.meta.find(
    (m) => String(m.meta_key) === 'internalChatMessages'
  );
  let rawInternalMsgs: unknown[] = [];
  if (internalChatMsgsMeta && typeof internalChatMsgsMeta.meta_value === 'string') {
    try {
      const parsedMsgs = JSON.parse(internalChatMsgsMeta.meta_value);
      if (Array.isArray(parsedMsgs)) rawInternalMsgs = parsedMsgs;
    } catch {
      rawInternalMsgs = [];
    }
  }
  const internalChatMessages: InternalChatMessage[] = rawInternalMsgs
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: String(item.id || ''),
      channelType: (item.channelType === 'group' ? 'group' : 'direct') as InternalChatChannelType,
      channelKey: String(item.channelKey || ''),
      senderId: String(item.senderId || ''),
      senderName: String(item.senderName || 'Pengguna'),
      senderRole: String(item.senderRole || 'anggota') as UserRole,
      senderKelurahan: item.senderKelurahan
        ? (String(item.senderKelurahan) as Kelurahan)
        : undefined,
      senderAvatarUrl: item.senderAvatarUrl ? String(item.senderAvatarUrl) : undefined,
      text: String(item.text || ''),
      imageUrl: item.imageUrl ? String(item.imageUrl) : undefined,
      readByIds: Array.isArray(item.readByIds)
        ? item.readByIds.map((id) => String(id)).filter(Boolean)
        : [],
      createdAt: String(item.createdAt || new Date().toISOString()),
    }))
    .filter((item) => Boolean(item.id && item.channelKey && item.senderId));

  const internalChatThreadsMeta = rows.meta.find(
    (m) => String(m.meta_key) === 'internalChatThreads'
  );
  let rawInternalThreads: unknown[] = [];
  if (internalChatThreadsMeta && typeof internalChatThreadsMeta.meta_value === 'string') {
    try {
      const parsedThreads = JSON.parse(internalChatThreadsMeta.meta_value);
      if (Array.isArray(parsedThreads)) rawInternalThreads = parsedThreads;
    } catch {
      rawInternalThreads = [];
    }
  }
  const internalChatThreads: InternalChatThreadMeta[] = rawInternalThreads
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      channelKey: String(item.channelKey || ''),
      status: (item.status === 'ended' ? 'ended' : 'open') as InternalChatThreadStatus,
      startedById: item.startedById ? String(item.startedById) : undefined,
      startedByName: item.startedByName ? String(item.startedByName) : undefined,
      startedAt: item.startedAt ? String(item.startedAt) : undefined,
      endedById: item.endedById ? String(item.endedById) : undefined,
      endedByName: item.endedByName ? String(item.endedByName) : undefined,
      endedAt: item.endedAt ? String(item.endedAt) : undefined,
      updatedAt: String(item.updatedAt || new Date().toISOString()),
    }))
    .filter((item) => Boolean(item.channelKey));

  let siteConfig: SiteConfig | undefined;
  const siteConfigMeta = rows.meta.find((m) => String(m.meta_key) === 'siteConfig');
  if (siteConfigMeta && typeof siteConfigMeta.meta_value === 'string') {
    try {
      const parsedCfg = JSON.parse(siteConfigMeta.meta_value);
      if (parsedCfg && typeof parsedCfg === 'object') {
        siteConfig = parsedCfg as SiteConfig;
      }
    } catch {
      siteConfig = undefined;
    }
  }

  let customPages: CustomPageItem[] = [];
  const customPagesMeta = rows.meta.find((m) => String(m.meta_key) === 'customPages');
  if (customPagesMeta && typeof customPagesMeta.meta_value === 'string') {
    try {
      const parsedPages = JSON.parse(customPagesMeta.meta_value);
      if (Array.isArray(parsedPages)) {
        customPages = parsedPages
          .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
          .map((p) => ({
            id: String(p.id || ''),
            title: String(p.title || ''),
            slug: String(p.slug || ''),
            category: String(p.category || 'Informasi'),
            summary: String(p.summary || ''),
            content: String(p.content || ''),
            showInFooter: Boolean(p.showInFooter),
            showInNav: Boolean(p.showInNav),
            isPublished: Boolean(p.isPublished),
            createdBy: String(p.createdBy || 'Super Admin'),
            createdAt: String(p.createdAt || new Date().toISOString()),
            updatedAt: String(p.updatedAt || p.createdAt || new Date().toISOString()),
          }))
          .filter((p) => Boolean(p.id && p.title && p.slug));
      }
    } catch {
      customPages = [];
    }
  }

  let apiKeyVault: EncryptedApiKeyRecord[] = [];
  const apiKeyVaultMeta = rows.meta.find((m) => String(m.meta_key) === 'apiKeyVault');
  if (apiKeyVaultMeta && typeof apiKeyVaultMeta.meta_value === 'string') {
    try {
      const parsedKeys = JSON.parse(apiKeyVaultMeta.meta_value);
      if (Array.isArray(parsedKeys)) {
        apiKeyVault = parsedKeys
          .filter((k): k is Record<string, unknown> => Boolean(k && typeof k === 'object'))
          .map((k) => ({
            name: String(k.name || ''),
            label: k.label ? String(k.label) : undefined,
            description: k.description ? String(k.description) : undefined,
            ciphertext: String(k.ciphertext || ''),
            iv: String(k.iv || ''),
            authTag: String(k.authTag || ''),
            last4: String(k.last4 || ''),
            updatedAt: String(k.updatedAt || new Date().toISOString()),
            updatedBy: String(k.updatedBy || 'Super Admin'),
          }))
          .filter((k) => Boolean(k.name && k.ciphertext && k.iv && k.authTag));
      }
    } catch {
      apiKeyVault = [];
    }
  }

  let pushSubscriptions: StoredPushSubscription[] = [];
  const pushSubsMeta = rows.meta.find((m) => String(m.meta_key) === 'pushSubscriptions');
  if (pushSubsMeta && typeof pushSubsMeta.meta_value === 'string') {
    try {
      const parsed = JSON.parse(pushSubsMeta.meta_value);
      if (Array.isArray(parsed)) {
        pushSubscriptions = parsed
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => {
            const keysObj =
              item.keys && typeof item.keys === 'object'
                ? (item.keys as Record<string, unknown>)
                : {};
            return {
              id: String(item.id || ''),
              userId: String(item.userId || ''),
              endpoint: String(item.endpoint || ''),
              keys: {
                p256dh: String(keysObj.p256dh || ''),
                auth: String(keysObj.auth || ''),
              },
              userAgent: item.userAgent ? String(item.userAgent) : undefined,
              createdAt: String(item.createdAt || new Date().toISOString()),
            };
          })
          .filter((item) => Boolean(item.id && item.userId && item.endpoint && item.keys.p256dh && item.keys.auth));
      }
    } catch {
      pushSubscriptions = [];
    }
  }

  let vapidKeys: StoredVapidKeys | undefined;
  const vapidMeta = rows.meta.find((m) => String(m.meta_key) === 'vapidKeys');
  if (vapidMeta && typeof vapidMeta.meta_value === 'string') {
    try {
      const parsed = JSON.parse(vapidMeta.meta_value) as Partial<StoredVapidKeys>;
      if (parsed?.publicKey && parsed?.privateKey) {
        vapidKeys = {
          publicKey: String(parsed.publicKey),
          privateKey: String(parsed.privateKey),
          subject: String(parsed.subject || 'mailto:laporsimandja@gmail.com'),
        };
      }
    } catch {
      vapidKeys = undefined;
    }
  }

  let auditLogs: AdminAuditLog[] = [];
  const auditLogsMeta = rows.meta.find((m) => String(m.meta_key) === 'auditLogs');
  if (auditLogsMeta && typeof auditLogsMeta.meta_value === 'string') {
    try {
      const parsed = JSON.parse(auditLogsMeta.meta_value);
      if (Array.isArray(parsed)) {
        auditLogs = parsed
          .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
          .map((a) => ({
            id: String(a.id || ''),
            actorId: String(a.actorId || ''),
            actorName: String(a.actorName || 'Sistem'),
            actorRole: (String(a.actorRole || 'super_admin') as UserRole),
            action: String(a.action || ''),
            category: (String(a.category || 'sistem') as AuditLogCategory),
            targetId: a.targetId ? String(a.targetId) : undefined,
            targetLabel: a.targetLabel ? String(a.targetLabel) : undefined,
            details: String(a.details || ''),
            createdAt: String(a.createdAt || new Date().toISOString()),
          }))
          .filter((a) => Boolean(a.id && a.action));
      }
    } catch {
      auditLogs = [];
    }
  }

  const slaAlertedMeta = rows.meta.find((m) => String(m.meta_key) === 'slaAlertedKeys');
  const slaAlertedKeys = parseJsonArray(slaAlertedMeta?.meta_value) || [];

  let telegramSettings: DatabaseSchema['telegramSettings'] = undefined;
  const telegramSettingsMeta = rows.meta.find((m) => String(m.meta_key) === 'telegramSettings');
  if (telegramSettingsMeta && typeof telegramSettingsMeta.meta_value === 'string') {
    try {
      const parsedTg = JSON.parse(telegramSettingsMeta.meta_value);
      if (parsedTg && typeof parsedTg === 'object') {
        telegramSettings = {
          enabled: Boolean(parsedTg.enabled),
          chatId: String(parsedTg.chatId || ''),
          notifyAllReports: Boolean(parsedTg.notifyAllReports),
          notifyDisposisi: parsedTg.notifyDisposisi !== false,
          notifySlaEscalation: parsedTg.notifySlaEscalation !== false,
          notifyAttendance: Boolean(parsedTg.notifyAttendance),
          notifyReviews: parsedTg.notifyReviews !== false,
          notifyDailyRecap: parsedTg.notifyDailyRecap !== false,
          webhookSecret: parsedTg.webhookSecret ? String(parsedTg.webhookSecret) : undefined,
          webhookEnabled: Boolean(parsedTg.webhookEnabled),
          updatedAt: parsedTg.updatedAt ? String(parsedTg.updatedAt) : undefined,
          updatedBy: parsedTg.updatedBy ? String(parsedTg.updatedBy) : undefined,
        };
      }
    } catch {
      telegramSettings = undefined;
    }
  }

  let specialEvents: SpecialEventAssignment[] = [];
  const specialEventsMeta = rows.meta.find((m) => String(m.meta_key) === 'specialEvents');
  if (specialEventsMeta && typeof specialEventsMeta.meta_value === 'string') {
    try {
      const parsed = JSON.parse(specialEventsMeta.meta_value);
      if (Array.isArray(parsed)) {
        specialEvents = parsed
          .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
          .map((e): SpecialEventAssignment => ({
            id: String(e.id || ''),
            title: String(e.title || ''),
            eventType: (e.eventType === 'Acara Besar' ? 'Acara Besar' : 'Acara') as EventDutyType,
            targetScope: (['semua', 'kecamatan', 'kelurahan', 'perorangan'].includes(
              String(e.targetScope)
            )
              ? String(e.targetScope)
              : 'semua') as EventTargetScope,
            targetKelurahan: e.targetKelurahan
              ? (String(e.targetKelurahan) as Kelurahan)
              : undefined,
            targetUserIds: Array.isArray(e.targetUserIds)
              ? e.targetUserIds.map((id) => String(id))
              : undefined,
            tanggal: String(e.tanggal || ''),
            startTime: String(e.startTime || '08:00'),
            endTime: String(e.endTime || '16:00'),
            lokasi: String(e.lokasi || ''),
            description: e.description ? String(e.description) : undefined,
            status: (['Aktif', 'Selesai', 'Dibatalkan'].includes(String(e.status))
              ? String(e.status)
              : 'Aktif') as EventStatus,
            createdById: String(e.createdById || ''),
            createdByName: String(e.createdByName || 'Admin Kecamatan'),
            createdAt: String(e.createdAt || new Date().toISOString()),
            updatedAt: String(e.updatedAt || e.createdAt || new Date().toISOString()),
          }))
          .filter((e) => Boolean(e.id && e.title && e.tanggal));
      }
    } catch {
      specialEvents = [];
    }
  }

  let eventAttendances: SpecialEventAttendance[] = [];
  const eventAttendancesMeta = rows.meta.find((m) => String(m.meta_key) === 'eventAttendances');
  if (eventAttendancesMeta && typeof eventAttendancesMeta.meta_value === 'string') {
    try {
      const parsed = JSON.parse(eventAttendancesMeta.meta_value);
      if (Array.isArray(parsed)) {
        eventAttendances = parsed
          .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
          .map((a): SpecialEventAttendance => ({
            id: String(a.id || ''),
            eventId: String(a.eventId || ''),
            userId: String(a.userId || ''),
            namaAnggota: String(a.namaAnggota || ''),
            unitTugas: (String(a.unitTugas || 'Satgas Linmas Kecamatan') as UnitAbsensi),
            kelurahan: a.kelurahan ? (String(a.kelurahan) as Kelurahan) : undefined,
            tanggal: String(a.tanggal || ''),
            waktuMasuk: String(a.waktuMasuk || new Date().toISOString()),
            waktuKeluar: a.waktuKeluar ? String(a.waktuKeluar) : undefined,
            jamMasukWib: String(a.jamMasukWib || ''),
            jamKeluarWib: a.jamKeluarWib ? String(a.jamKeluarWib) : undefined,
            ketepatan: (a.ketepatan === 'Telat'
              ? 'Telat'
              : a.ketepatan === 'Mandiri'
                ? 'Mandiri'
                : 'Tepat Waktu') as 'Tepat Waktu' | 'Telat' | 'Mandiri',
            telatMenit: typeof a.telatMenit === 'number' && Number.isFinite(a.telatMenit) ? a.telatMenit : 0,
            fotoUrl: String(a.fotoUrl || ''),
            fotoPulangUrl: a.fotoPulangUrl ? String(a.fotoPulangUrl) : undefined,
            catatan: a.catatan ? String(a.catatan) : undefined,
            latitude: typeof a.latitude === 'number' && Number.isFinite(a.latitude) ? a.latitude : undefined,
            longitude: typeof a.longitude === 'number' && Number.isFinite(a.longitude) ? a.longitude : undefined,
            status: (a.status === 'Selesai' ? 'Selesai' : 'Hadir') as 'Hadir' | 'Selesai',
          }))
          .filter((a) => Boolean(a.id && a.eventId && a.userId));
      }
    } catch {
      eventAttendances = [];
    }
  }

  const readMetaArray = <T>(key: string): T[] => {
    const entry = rows.meta.find((m) => String(m.meta_key) === key);
    if (!entry || typeof entry.meta_value !== 'string') return [];
    try {
      const parsed = JSON.parse(entry.meta_value);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  };
  const autoClockOutDisabledIds = readMetaArray<string>('autoClockOutDisabledIds');
  const attendanceCorrections = readMetaArray<AttendanceCorrectionRequest>('attendanceCorrections');
  const shiftSwapRequests = readMetaArray<ShiftSwapRequest>('shiftSwapRequests');
  const passwordResetTokens = readMetaArray<NonNullable<DatabaseSchema['passwordResetTokens']>[number]>('passwordResetTokens');
  const quickReplies = readMetaArray<ChatQuickReply>('quickReplies');
  const patrolCheckpoints = readMetaArray<PatrolCheckpoint>('patrolCheckpoints');
  const patrolLogs = readMetaArray<PatrolLog>('patrolLogs');
  const inventoryItems = readMetaArray<InventoryItem>('inventoryItems');
  let smtpSettings: DatabaseSchema['smtpSettings'] = undefined;
  const smtpMeta = rows.meta.find((m) => String(m.meta_key) === 'smtpSettings');
  if (smtpMeta && typeof smtpMeta.meta_value === 'string') {
    try {
      const parsed = JSON.parse(smtpMeta.meta_value);
      if (parsed && typeof parsed === 'object') smtpSettings = parsed as DatabaseSchema['smtpSettings'];
    } catch {
      smtpSettings = undefined;
    }
  }
  let whatsappSettings: DatabaseSchema['whatsappSettings'] = undefined;
  const waMeta = rows.meta.find((m) => String(m.meta_key) === 'whatsappSettings');
  if (waMeta && typeof waMeta.meta_value === 'string') {
    try {
      const parsed = JSON.parse(waMeta.meta_value);
      if (parsed && typeof parsed === 'object') whatsappSettings = parsed as DatabaseSchema['whatsappSettings'];
    } catch {
      whatsappSettings = undefined;
    }
  }
  let turnstileSettings: DatabaseSchema['turnstileSettings'] = undefined;
  const tsMeta = rows.meta.find((m) => String(m.meta_key) === 'turnstileSettings');
  if (tsMeta && typeof tsMeta.meta_value === 'string') {
    try {
      const parsed = JSON.parse(tsMeta.meta_value);
      if (parsed && typeof parsed === 'object') turnstileSettings = parsed as DatabaseSchema['turnstileSettings'];
    } catch {
      turnstileSettings = undefined;
    }
  }
  let googleOAuthSettings: DatabaseSchema['googleOAuthSettings'] = undefined;
  const goMeta = rows.meta.find((m) => String(m.meta_key) === 'googleOAuthSettings');
  if (goMeta && typeof goMeta.meta_value === 'string') {
    try {
      const parsed = JSON.parse(goMeta.meta_value);
      if (parsed && typeof parsed === 'object') googleOAuthSettings = parsed as DatabaseSchema['googleOAuthSettings'];
    } catch {
      googleOAuthSettings = undefined;
    }
  }
  let hazardZones: HazardZone[] = normalizeHazardZones(undefined);
  const hazardZonesMeta = rows.meta.find((m) => String(m.meta_key) === 'hazardZones');
  if (hazardZonesMeta?.meta_value) {
    try {
      hazardZones = normalizeHazardZones(JSON.parse(String(hazardZonesMeta.meta_value)));
    } catch {
      hazardZones = normalizeHazardZones(undefined);
    }
  }

  let themeSettings: DatabaseSchema['themeSettings'] = undefined;
  const themeMeta = rows.meta.find((m) => String(m.meta_key) === 'themeSettings');
  if (themeMeta && typeof themeMeta.meta_value === 'string') {
    try {
      const parsed = JSON.parse(themeMeta.meta_value);
      if (parsed && typeof parsed === 'object') themeSettings = parsed as DatabaseSchema['themeSettings'];
    } catch {
      themeSettings = undefined;
    }
  }
  let reportDispositionResponses: Record<string, Record<string, DispositionResponse>> = {};
  const dispMeta = rows.meta.find((m) => String(m.meta_key) === 'reportDispositionResponses');
  if (dispMeta && typeof dispMeta.meta_value === 'string') {
    try {
      const parsed = JSON.parse(dispMeta.meta_value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        reportDispositionResponses = parsed as Record<string, Record<string, DispositionResponse>>;
      }
    } catch {
      reportDispositionResponses = {};
    }
  }
  let chatSessionTargets: NonNullable<DatabaseSchema['chatSessionTargets']> = {};
  const chatTargetMeta = rows.meta.find((m) => String(m.meta_key) === 'chatSessionTargets');
  if (chatTargetMeta && typeof chatTargetMeta.meta_value === 'string') {
    try {
      const parsed = JSON.parse(chatTargetMeta.meta_value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        chatSessionTargets = parsed as NonNullable<DatabaseSchema['chatSessionTargets']>;
      }
    } catch {
      chatSessionTargets = {};
    }
  }

  const appliedMigrationsMeta = rows.meta.find((m) => String(m.meta_key) === 'appliedMigrations');
  const appliedMigrations = parseJsonArray(appliedMigrationsMeta?.meta_value) || [];

  let tteSettings: TteSettings = normalizeTteSettings(null);
  const tteMeta = rows.meta.find((m) => String(m.meta_key) === 'tteSettings');
  if (tteMeta?.meta_value) {
    try {
      tteSettings = normalizeTteSettings(JSON.parse(String(tteMeta.meta_value)));
    } catch {
      tteSettings = normalizeTteSettings(null);
    }
  }

  let faceVerificationSettings: FaceVerificationSettings = normalizeFaceVerificationSettings(null);
  const faceSettingsMeta = rows.meta.find(
    (m) => String(m.meta_key) === 'faceVerificationSettings'
  );
  if (faceSettingsMeta?.meta_value) {
    try {
      faceVerificationSettings = normalizeFaceVerificationSettings(
        JSON.parse(String(faceSettingsMeta.meta_value))
      );
    } catch {
      faceVerificationSettings = normalizeFaceVerificationSettings(null);
    }
  }

  return {
    users: rows.users.map((u) => {
      const parsedEmbeddings = parseFaceEmbeddings(u.face_embeddings_json);
      return {
        id: String(u.id),
        username: String(u.username),
        namaLengkap: String(u.nama_lengkap),
        email: String(u.email),
        passwordHash: String(u.password_hash),
        role: u.role as UserRole,
        memberCategory: u.member_category ? (String(u.member_category) as MemberCategory) : undefined,
        status: u.status ? (String(u.status) as AccountStatus) : 'Aktif',
        kelurahan: u.kelurahan ? (String(u.kelurahan) as Kelurahan) : undefined,
        rw: u.rw ? String(u.rw) : undefined,
        unitTugas: u.unit_tugas ? (String(u.unit_tugas) as UnitAbsensi) : undefined,
        tahunPengangkatan: u.tahun_pengangkatan ? String(u.tahun_pengangkatan) : undefined,
        avatarUrl: u.avatar_url ? String(u.avatar_url) : undefined,
        emailVerified: Boolean(u.email_verified),
        verificationToken: u.verification_token ? String(u.verification_token) : undefined,
        googleLinked: Boolean(u.google_linked),
        faceRegistered: Boolean(u.face_registered) || Boolean(parsedEmbeddings && parsedEmbeddings.length > 0),
        faceEmbeddings: parsedEmbeddings,
        faceSampleUrl: u.face_sample_url ? String(u.face_sample_url) : undefined,
        faceRegisteredAt: u.face_registered_at ? String(u.face_registered_at) : undefined,
        allowFaceReenroll: Boolean(u.allow_face_reenroll),
        isP3k: Boolean(u.is_p3k),
        createdAt: String(u.created_at),
      };
    }),
    sessions: rows.sessions.map((sess) => ({
      token: String(sess.token),
      userId: String(sess.user_id),
      createdAt: String(sess.created_at),
    })),
    reports: rows.reports.map((r) => {
      const id = String(r.id);
      const reviews = reviewsByReport.get(id);
      return {
        id,
        ticketNumber: String(r.ticket_number),
        userId: String(r.user_id),
        namaPelapor: String(r.nama_pelapor),
        isAnonim: Boolean(r.is_anonim),
        whatsappNumber: r.whatsapp_number ? String(r.whatsapp_number) : undefined,
        deviceId: r.device_id ? String(r.device_id) : undefined,
        judul: String(r.judul),
        kelurahan: String(r.kelurahan) as Kelurahan,
        tanggalKejadian: String(r.tanggal_kejadian),
        jamKejadian: r.jam_kejadian ? String(r.jam_kejadian) : undefined,
        jenisLaporan: String(r.jenis_laporan),
        jenisLainnya: r.jenis_lainnya ? String(r.jenis_lainnya) : undefined,
        isiLaporan: String(r.isi_laporan),
        fotoUrl: r.foto_url ? String(r.foto_url) : undefined,
        fotoUrls: (() => {
          const parsed = parseJsonArray(r.foto_urls_json);
          if (parsed && parsed.length > 0) return parsed.slice(0, 3);
          return r.foto_url ? [String(r.foto_url)] : undefined;
        })(),
        lokasi: String(r.lokasi),
        latitude: typeof r.latitude === 'number' ? r.latitude : undefined,
        longitude: typeof r.longitude === 'number' ? r.longitude : undefined,
        urgensi: String(r.urgensi) as Urgensi,
        tahap: String(r.tahap) as TahapLaporan,
        officerStage: r.officer_stage ? (String(r.officer_stage) as OfficerStage) : undefined,
        isSpam: Boolean(r.is_spam),
        spamReason: r.spam_reason ? String(r.spam_reason) : undefined,
        escalationStatus: r.escalation_status
          ? (String(r.escalation_status) as EscalationStatus)
          : undefined,
        escalationReason: r.escalation_reason ? String(r.escalation_reason) : undefined,
        escalationRequestedBy: r.escalation_requested_by
          ? String(r.escalation_requested_by)
          : undefined,
        escalationRequestedAt: r.escalation_requested_at
          ? String(r.escalation_requested_at)
          : undefined,
        escalationDecisionBy: r.escalation_decision_by
          ? String(r.escalation_decision_by)
          : undefined,
        escalationDecisionNote: r.escalation_decision_note
          ? String(r.escalation_decision_note)
          : undefined,
        escalationDecisionAt: r.escalation_decision_at
          ? String(r.escalation_decision_at)
          : undefined,
        assignedUserIds: parseJsonArray(r.assigned_user_ids_json),
        assignedNames: parseJsonArray(r.assigned_names_json),
        assignedBy: r.assigned_by ? String(r.assigned_by) : undefined,
        assignedAt: r.assigned_at ? String(r.assigned_at) : undefined,
        kasusDitutup: Boolean(r.kasus_ditutup),
        kasusDitutupAt: r.kasus_ditutup_at ? String(r.kasus_ditutup_at) : undefined,
        kasusDitutupOleh: r.kasus_ditutup_oleh ? String(r.kasus_ditutup_oleh) : undefined,
        reviews: reviews && reviews.length > 0 ? reviews : undefined,
        progressHistory: progressByReport.get(id) || [],
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      };
    }),
    posts: rows.posts.map((p) => ({
      id: String(p.id),
      slug: String(p.slug),
      judul: String(p.judul),
      deskripsi: String(p.deskripsi),
      isi: String(p.isi),
      gambarUrl: p.gambar_url ? String(p.gambar_url) : undefined,
      tags: parseJsonArray(p.tags_json) || [],
      seoTitle: p.seo_title ? String(p.seo_title) : undefined,
      seoDescription: p.seo_description ? String(p.seo_description) : undefined,
      authorName: String(p.author_name),
      createdAt: String(p.created_at),
      published: Boolean(p.published),
    })),
    postComments: (rows.postComments || []).map((pc) => ({
      id: String(pc.id),
      postId: String(pc.post_id),
      authorName: String(pc.author_name),
      authorEmail: String(pc.author_email),
      text: String(pc.text),
      createdAt: String(pc.created_at),
    })),
    chatSessions: rows.chatSessions.map((cs) => ({
      sessionId: String(cs.session_id),
      wargaName: String(cs.warga_name),
      wargaEmail: cs.warga_email ? String(cs.warga_email) : undefined,
      lastMessageAt: String(cs.last_message_at),
      lastMessageText: String(cs.last_message_text),
      unreadByAdmin: Number(cs.unread_by_admin) || 0,
      status: cs.status ? (String(cs.status) as ChatSession['status']) : undefined,
      acceptedBy: cs.accepted_by ? String(cs.accepted_by) : undefined,
      acceptedAt: cs.accepted_at ? String(cs.accepted_at) : undefined,
      closedBy: cs.closed_by ? String(cs.closed_by) : undefined,
      closedAt: cs.closed_at ? String(cs.closed_at) : undefined,
    })),
    chatMessages: rows.chatMessages.map((cm) => ({
      id: String(cm.id),
      sessionId: String(cm.session_id),
      senderName: String(cm.sender_name),
      senderEmail: cm.sender_email ? String(cm.sender_email) : undefined,
      senderRole: cm.sender_role as 'warga' | 'admin',
      text: String(cm.text),
      imageUrl: cm.image_url ? String(cm.image_url) : undefined,
      timestamp: String(cm.timestamp),
    })),
    attendance: rows.attendance.map((a) => ({
      id: String(a.id),
      userId: String(a.user_id),
      namaAnggota: String(a.nama_anggota),
      unitTugas: String(a.unit_tugas) as UnitAbsensi,
      kelurahan: a.kelurahan ? (String(a.kelurahan) as Kelurahan) : undefined,
      shift: String(a.shift) as AttendanceRecord['shift'],
      jamShift: String(a.jam_shift) as AttendanceRecord['jamShift'],
      tanggal: String(a.tanggal),
      waktuMasuk: String(a.waktu_masuk),
      waktuKeluar: a.waktu_keluar ? String(a.waktu_keluar) : undefined,
      fotoUrl: a.foto_url ? String(a.foto_url) : undefined,
      catatan: a.catatan ? String(a.catatan) : undefined,
      kegiatanFleksibel: Boolean(a.kegiatan_fleksibel),
      ketepatan: a.ketepatan ? (String(a.ketepatan) as 'Tepat Waktu' | 'Telat' | 'Mandiri') : undefined,
      telatMenit: typeof a.telat_menit === 'number' ? a.telat_menit : undefined,
      jamMasukWib: a.jam_masuk_wib ? String(a.jam_masuk_wib) : undefined,
      latitude: typeof a.latitude === 'number' ? a.latitude : undefined,
      longitude: typeof a.longitude === 'number' ? a.longitude : undefined,
      detectedKelurahan: a.detected_kelurahan ? String(a.detected_kelurahan) : undefined,
      distanceKm: typeof a.distance_km === 'number' ? a.distance_km : undefined,
      isDinasLuar: Boolean(a.is_dinas_luar),
      dinasLuarLokasi: a.dinas_luar_lokasi ? String(a.dinas_luar_lokasi) : undefined,
      dinasLuarKeterangan: a.dinas_luar_keterangan ? String(a.dinas_luar_keterangan) : undefined,
      isWfh: Boolean(a.is_wfh),
      wfhKeterangan: a.wfh_keterangan ? String(a.wfh_keterangan) : undefined,
      faceVerified: Boolean(a.face_verified),
      metode_absen:
        a.metode_absen === 'wajah' || a.metode_absen === 'manual'
          ? (String(a.metode_absen) as 'wajah' | 'manual')
          : Boolean(a.face_verified)
            ? 'wajah'
            : 'manual',
      foto_bukti: a.foto_bukti
        ? String(a.foto_bukti)
        : a.foto_url
          ? String(a.foto_url)
          : undefined,
      skor_kemiripan: typeof a.skor_kemiripan === 'number' ? a.skor_kemiripan : undefined,
      skor_liveness: typeof a.skor_liveness === 'number' ? a.skor_liveness : undefined,
      skor_antispoof: typeof a.skor_antispoof === 'number' ? a.skor_antispoof : undefined,
      metode_absen_pulang:
        a.metode_absen_pulang === 'wajah' || a.metode_absen_pulang === 'manual'
          ? (String(a.metode_absen_pulang) as 'wajah' | 'manual')
          : undefined,
      foto_bukti_pulang: a.foto_bukti_pulang ? String(a.foto_bukti_pulang) : undefined,
      skor_kemiripan_pulang:
        typeof a.skor_kemiripan_pulang === 'number' ? a.skor_kemiripan_pulang : undefined,
      skor_liveness_pulang:
        typeof a.skor_liveness_pulang === 'number' ? a.skor_liveness_pulang : undefined,
      skor_antispoof_pulang:
        typeof a.skor_antispoof_pulang === 'number' ? a.skor_antispoof_pulang : undefined,
      status: String(a.status) as AttendanceRecord['status'],
    })),
    activityReports: rows.activityReports.map((act) => {
      const parsedUrls = parseJsonArray(act.foto_urls_json);
      const primaryUrl = act.foto_url ? String(act.foto_url) : parsedUrls?.[0];
      return {
        id: String(act.id),
        userId: String(act.user_id),
        namaAnggota: String(act.nama_anggota),
        unitTugas: String(act.unit_tugas) as UnitAbsensi,
        judul: String(act.judul),
        deskripsi: act.deskripsi ? String(act.deskripsi) : undefined,
        fotoUrl: primaryUrl,
        fotoUrls: parsedUrls && parsedUrls.length > 0 ? parsedUrls : primaryUrl ? [primaryUrl] : undefined,
        lokasi: String(act.lokasi),
        jenisKegiatan: String(act.jenis_kegiatan),
        jenisLainnya: act.jenis_lainnya ? String(act.jenis_lainnya) : undefined,
        statusPantauan: String(act.status_pantauan) as ActivityReport['statusPantauan'],
        catatanAdmin: act.catatan_admin ? String(act.catatan_admin) : undefined,
        dipantauOleh: act.dipantau_oleh ? String(act.dipantau_oleh) : undefined,
        dipantauAt: act.dipantau_at ? String(act.dipantau_at) : undefined,
        createdAt: String(act.created_at),
      };
    }),
    leaveRequests: rows.leaveRequests.map((l) => ({
      id: String(l.id),
      userId: String(l.user_id),
      namaAnggota: String(l.nama_anggota),
      unitTugas: String(l.unit_tugas) as UnitAbsensi,
      jenisIzin: String(l.jenis_izin) as JenisIzin,
      jenisLainnya: l.jenis_lainnya ? String(l.jenis_lainnya) : undefined,
      tanggalMulai: String(l.tanggal_mulai),
      tanggalSelesai: String(l.tanggal_selesai),
      keterangan: String(l.keterangan),
      fotoUrl: l.foto_url ? String(l.foto_url) : undefined,
      status: String(l.status) as StatusIzin,
      catatanAdmin: l.catatan_admin ? String(l.catatan_admin) : undefined,
      diprosesOleh: l.diproses_oleh ? String(l.diproses_oleh) : undefined,
      diprosesAt: l.diproses_at ? String(l.diproses_at) : undefined,
      createdAt: String(l.created_at),
    })),
    notifications: rows.notifications.map((nf) => ({
      id: String(nf.id),
      userId: String(nf.user_id),
      reportId: String(nf.report_id),
      ticketNumber: String(nf.ticket_number),
      judul: String(nf.judul),
      tahap: String(nf.tahap) as TahapLaporan,
      message: String(nf.message),
      actorName: String(nf.actor_name),
      type: String(nf.type) as ReportNotification['type'],
      read: Boolean(nf.is_read),
      createdAt: String(nf.created_at),
    })),
    schedules: (rows.schedules || []).map((sch) => {
      let members: ScheduleMemberRow[] = [];
      try {
        const parsed = JSON.parse(String(sch.members_json || '[]'));
        if (Array.isArray(parsed)) members = parsed as ScheduleMemberRow[];
      } catch {
        members = [];
      }
      let tte: ScheduleElectronicSignature | undefined;
      if (sch.tte_json) {
        try {
          const parsedTte = JSON.parse(String(sch.tte_json)) as Partial<ScheduleElectronicSignature>;
          if (parsedTte && parsedTte.enabled) {
            tte = {
              enabled: true,
              signerName: String(parsedTte.signerName || ''),
              signerTitle: String(parsedTte.signerTitle || ''),
              signerNip: parsedTte.signerNip ? String(parsedTte.signerNip) : undefined,
              signatureCode: String(parsedTte.signatureCode || ''),
              signedAt: String(parsedTte.signedAt || ''),
              issuerUnit: String(parsedTte.issuerUnit || ''),
            };
          }
        } catch {
          tte = undefined;
        }
      }
      let shiftLegend: ShiftLegendMap | undefined;
      if (sch.legend_json) {
        try {
          const parsedLegend = JSON.parse(String(sch.legend_json)) as Record<
            string,
            { color?: unknown; label?: unknown }
          >;
          if (parsedLegend && typeof parsedLegend === 'object') {
            const cleaned: ShiftLegendMap = {};
            for (const code of ['P', 'M', 'L', 'N'] as ShiftCode[]) {
              const entry = parsedLegend[code];
              if (entry && typeof entry === 'object') {
                const color = typeof entry.color === 'string' ? entry.color.trim() : '';
                const label = typeof entry.label === 'string' ? entry.label.trim() : '';
                if (/^#[0-9a-fA-F]{6}$/.test(color) && label) {
                  cleaned[code] = { color: color.toLowerCase(), label };
                }
              }
            }
            if (Object.keys(cleaned).length > 0) shiftLegend = cleaned;
          }
        } catch {
          shiftLegend = undefined;
        }
      }
      return {
        id: String(sch.id),
        unitTugas: String(sch.unit_tugas) as UnitAbsensi,
        year: Number(sch.year) || 2026,
        month: Number(sch.month) || 12,
        title: String(sch.title || ''),
        note: sch.note ? String(sch.note) : undefined,
        signatoryTitle: sch.signatory_title ? String(sch.signatory_title) : undefined,
        signatoryName: sch.signatory_name ? String(sch.signatory_name) : undefined,
        signatoryNip: sch.signatory_nip ? String(sch.signatory_nip) : undefined,
        tte,
        shiftLegend,
        members,
        sourceType: (sch.source_type ? String(sch.source_type) : undefined) as UnitShiftSchedule['sourceType'],
        updatedBy: sch.updated_by ? String(sch.updated_by) : undefined,
        updatedAt: String(sch.updated_at || new Date().toISOString()),
      };
    }),
    emergencyAlerts: (rows.emergencyAlerts || []).map((ea) => ({
      id: String(ea.id),
      title: String(ea.title),
      message: String(ea.message),
      severity: String(ea.severity) as EmergencyAlert['severity'],
      createdBy: String(ea.created_by),
      createdAt: String(ea.created_at),
    })),
    patrolReports: (rows.patrolReports || []).map((pr) => ({
      id: String(pr.id),
      userId: String(pr.user_id),
      namaAnggota: String(pr.nama_anggota),
      unitTugas: String(pr.unit_tugas) as UnitAbsensi,
      judul: String(pr.judul),
      deskripsi: String(pr.deskripsi),
      lokasi: String(pr.lokasi),
      kelurahan: String(pr.kelurahan) as Kelurahan,
      kategori: String(pr.kategori),
      urgensi: String(pr.urgensi) as Urgensi,
      latitude: typeof pr.latitude === 'number' ? pr.latitude : undefined,
      longitude: typeof pr.longitude === 'number' ? pr.longitude : undefined,
      fotoUrl: pr.foto_url ? String(pr.foto_url) : undefined,
      status: String(pr.status) as PatrolReport['status'],
      catatanAdmin: pr.catatan_admin ? String(pr.catatan_admin) : undefined,
      ditindakOleh: pr.ditindak_oleh ? String(pr.ditindak_oleh) : undefined,
      createdAt: String(pr.created_at),
    })),
    ktaCards: (rows.ktaCards || []).map((k) => {
      let tte: ScheduleElectronicSignature | undefined;
      if (k.tte_json) {
        try {
          const parsedTte = JSON.parse(String(k.tte_json)) as Partial<ScheduleElectronicSignature>;
          if (parsedTte && parsedTte.enabled) {
            tte = {
              enabled: true,
              signerName: String(parsedTte.signerName || ''),
              signerTitle: String(parsedTte.signerTitle || ''),
              signerNip: parsedTte.signerNip ? String(parsedTte.signerNip) : undefined,
              signatureCode: String(parsedTte.signatureCode || ''),
              signedAt: String(parsedTte.signedAt || ''),
              issuerUnit: String(parsedTte.issuerUnit || ''),
            };
          }
        } catch {
          tte = undefined;
        }
      }
      return {
        id: String(k.id),
        userId: String(k.user_id),
        nomorKta: String(k.nomor_kta),
        namaLengkap: String(k.nama_lengkap),
        jabatan: String(k.jabatan),
        unitTugas: String(k.unit_tugas) as UnitAbsensi,
        memberCategory: k.member_category ? (String(k.member_category) as MemberCategory) : undefined,
        kelurahan: k.kelurahan ? (String(k.kelurahan) as Kelurahan) : undefined,
        rw: k.rw ? String(k.rw) : undefined,
        tahunPengangkatan: k.tahun_pengangkatan ? String(k.tahun_pengangkatan) : undefined,
        nik: k.nik ? String(k.nik) : undefined,
        golonganDarah: k.golongan_darah ? String(k.golongan_darah) : undefined,
        alamat: k.alamat ? String(k.alamat) : undefined,
        fotoUrl: k.foto_url ? String(k.foto_url) : undefined,
        tanggalTerbit: String(k.tanggal_terbit),
        berlakuHingga: String(k.berlaku_hingga),
        status: String(k.status) === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
        tte,
        createdAt: String(k.created_at),
        updatedAt: String(k.updated_at),
      };
    }),
    deletedKtaUserIds,
    appliedMigrations,
    specialAnnouncements: (rows.specialAnnouncements || []).map((sa) => ({
      id: String(sa.id),
      title: String(sa.title),
      content: String(sa.content),
      category: String(sa.category),
      targetScope: String(sa.target_scope) as AnnouncementTargetScope,
      targetKelurahan: sa.target_kelurahan ? (String(sa.target_kelurahan) as Kelurahan) : undefined,
      eventDate: sa.event_date ? String(sa.event_date) : undefined,
      eventTime: sa.event_time ? String(sa.event_time) : undefined,
      location: sa.location ? String(sa.location) : undefined,
      isImportant: Boolean(sa.is_important),
      createdById: String(sa.created_by_id),
      createdByName: String(sa.created_by_name),
      createdByRole: String(sa.created_by_role) as UserRole,
      createdByKelurahan: sa.created_by_kelurahan
        ? (String(sa.created_by_kelurahan) as Kelurahan)
        : undefined,
      createdAt: String(sa.created_at),
    })),
    homePopups,
    internalChatMessages,
    internalChatThreads,
    siteConfig,
    customPages,
    apiKeyVault,
    pushSubscriptions,
    vapidKeys,
    auditLogs,
    slaAlertedKeys,
    telegramSettings,
    specialEvents,
    eventAttendances,
    autoClockOutDisabledIds,
    attendanceCorrections,
    shiftSwapRequests,
    passwordResetTokens,
    quickReplies,
    patrolCheckpoints,
    patrolLogs,
    inventoryItems,
    smtpSettings,
    whatsappSettings,
    turnstileSettings,
    googleOAuthSettings,
    hazardZones,
    themeSettings,
    reportDispositionResponses,
    chatSessionTargets,
    ticketCounter,
    maintenance,
    tteSettings,
    faceVerificationSettings,
    chatPresenceMode,
  };
}

function computeTableSignatures(data: DatabaseSchema): Record<string, string> {
  return {
    users: JSON.stringify(data.users),
    sessions: JSON.stringify(data.sessions),
    reports: JSON.stringify(data.reports),
    posts: JSON.stringify(data.posts),
    postComments: JSON.stringify(data.postComments || []),
    chatSessions: JSON.stringify(data.chatSessions),
    chatMessages: JSON.stringify(data.chatMessages),
    attendance: JSON.stringify(data.attendance),
    activityReports: JSON.stringify(data.activityReports),
    leaveRequests: JSON.stringify(data.leaveRequests),
    notifications: JSON.stringify(data.notifications),
    schedules: JSON.stringify(data.schedules || []),
    emergencyAlerts: JSON.stringify(data.emergencyAlerts || []),
    patrolReports: JSON.stringify(data.patrolReports || []),
    ktaCards: JSON.stringify(data.ktaCards || []),
    specialAnnouncements: JSON.stringify(data.specialAnnouncements || []),
    meta: JSON.stringify({
      ticketCounter: data.ticketCounter,
      maintenance: data.maintenance ?? DEFAULT_MAINTENANCE_CONFIG,
      tteSettings: normalizeTteSettings(data.tteSettings),
      faceVerificationSettings: normalizeFaceVerificationSettings(data.faceVerificationSettings),
      chatPresenceMode: data.chatPresenceMode ?? 'auto',
      deletedKtaUserIds: data.deletedKtaUserIds ?? [],
      appliedMigrations: data.appliedMigrations ?? [],
      homePopups: data.homePopups ?? [],
      internalChatMessages: data.internalChatMessages ?? [],
      internalChatThreads: data.internalChatThreads ?? [],
      siteConfig: data.siteConfig ?? null,
      customPages: data.customPages ?? [],
      apiKeyVault: data.apiKeyVault ?? [],
      pushSubscriptions: data.pushSubscriptions ?? [],
      vapidKeys: data.vapidKeys ?? null,
      auditLogs: data.auditLogs ?? [],
      slaAlertedKeys: data.slaAlertedKeys ?? [],
      telegramSettings: data.telegramSettings ?? null,
      specialEvents: data.specialEvents ?? [],
      eventAttendances: data.eventAttendances ?? [],
      autoClockOutDisabledIds: data.autoClockOutDisabledIds ?? [],
      attendanceCorrections: data.attendanceCorrections ?? [],
      shiftSwapRequests: data.shiftSwapRequests ?? [],
      passwordResetTokens: data.passwordResetTokens ?? [],
      quickReplies: data.quickReplies ?? [],
      patrolCheckpoints: data.patrolCheckpoints ?? [],
      patrolLogs: data.patrolLogs ?? [],
      inventoryItems: data.inventoryItems ?? [],
      smtpSettings: data.smtpSettings ?? null,
      whatsappSettings: data.whatsappSettings ?? null,
      turnstileSettings: data.turnstileSettings ?? null,
      googleOAuthSettings: data.googleOAuthSettings ?? null,
      hazardZones: normalizeHazardZones(data.hazardZones),
      themeSettings: data.themeSettings ?? null,
      reportDispositionResponses: data.reportDispositionResponses ?? {},
      chatSessionTargets: data.chatSessionTargets ?? {},
    }),
  };
}

function writeSqliteSchemaData(
  sqliteDb: SqliteDatabaseLike,
  data: DatabaseSchema,
  prevSignatures?: Map<string, string>
) {
  const nextSignatures = computeTableSignatures(data);
  const isDirty = (key: string) =>
    !prevSignatures || prevSignatures.get(key) !== nextSignatures[key];

  const dirtyKeys = Object.keys(nextSignatures).filter((k) => isDirty(k));
  if (dirtyKeys.length === 0) {
    return;
  }

  sqliteDb.exec('BEGIN IMMEDIATE');
  try {
    if (isDirty('users')) {
      sqliteDb.exec('DELETE FROM users');
      const insUser = sqliteDb.prepare(
        `INSERT INTO users (id, username, nama_lengkap, email, password_hash, role, member_category, status, kelurahan, rw, unit_tugas, tahun_pengangkatan, avatar_url, email_verified, verification_token, google_linked, face_registered, face_embeddings_json, face_sample_url, face_registered_at, allow_face_reenroll, is_p3k, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const u of data.users) {
        insUser.run(
          u.id,
          u.username,
          u.namaLengkap,
          u.email,
          u.passwordHash,
          u.role,
          s(u.memberCategory),
          u.status || 'Aktif',
          s(u.kelurahan),
          s(u.rw),
          s(u.unitTugas),
          s(u.tahunPengangkatan),
          s(u.avatarUrl),
          b(u.emailVerified),
          s(u.verificationToken),
          b(u.googleLinked),
          b(u.faceRegistered),
          Array.isArray(u.faceEmbeddings) && u.faceEmbeddings.length > 0
            ? JSON.stringify(u.faceEmbeddings)
            : null,
          s(u.faceSampleUrl),
          s(u.faceRegisteredAt),
          b(u.allowFaceReenroll),
          b(u.isP3k),
          u.createdAt
        );
      }
    }

    if (isDirty('sessions')) {
      sqliteDb.exec('DELETE FROM sessions');
      const insSess = sqliteDb.prepare(
        `INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)`
      );
      for (const sess of data.sessions) {
        insSess.run(sess.token, sess.userId, sess.createdAt);
      }
    }

    if (isDirty('reports')) {
      sqliteDb.exec('DELETE FROM report_reviews');
      sqliteDb.exec('DELETE FROM report_progress');
      sqliteDb.exec('DELETE FROM reports');
      const insRep = sqliteDb.prepare(
      `INSERT INTO reports (
        id, ticket_number, user_id, nama_pelapor, is_anonim, whatsapp_number, device_id,
        judul, kelurahan, tanggal_kejadian, jam_kejadian, jenis_laporan, jenis_lainnya,
        isi_laporan, foto_url, foto_urls_json, lokasi, latitude, longitude, urgensi, tahap, officer_stage,
        is_spam, spam_reason, escalation_status, escalation_reason, escalation_requested_by,
        escalation_requested_at, escalation_decision_by, escalation_decision_note, escalation_decision_at,
        assigned_user_ids_json, assigned_names_json, assigned_by, assigned_at, kasus_ditutup,
        kasus_ditutup_at, kasus_ditutup_oleh, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insProg = sqliteDb.prepare(
      `INSERT INTO report_progress (id, report_id, sort_order, tahap, catatan, updated_by, updated_by_role, foto_url, timestamp)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insRev = sqliteDb.prepare(
      `INSERT INTO report_reviews (id, report_id, sort_order, author_role, author_name, rating, komentar, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const r of data.reports) {
      const normalizedReportPhotos =
        Array.isArray(r.fotoUrls) && r.fotoUrls.length > 0
          ? r.fotoUrls.filter((u) => typeof u === 'string' && u.trim()).slice(0, 3)
          : r.fotoUrl
            ? [r.fotoUrl]
            : undefined;
      insRep.run(
        r.id,
        r.ticketNumber,
        r.userId,
        r.namaPelapor,
        b(r.isAnonim),
        s(r.whatsappNumber),
        s(r.deviceId),
        r.judul,
        r.kelurahan,
        r.tanggalKejadian,
        s(r.jamKejadian),
        r.jenisLaporan,
        s(r.jenisLainnya),
        r.isiLaporan,
        s(r.fotoUrl || normalizedReportPhotos?.[0]),
        normalizedReportPhotos ? JSON.stringify(normalizedReportPhotos) : null,
        r.lokasi,
        n(r.latitude),
        n(r.longitude),
        r.urgensi,
        r.tahap,
        s(r.officerStage),
        b(r.isSpam),
        s(r.spamReason),
        s(r.escalationStatus),
        s(r.escalationReason),
        s(r.escalationRequestedBy),
        s(r.escalationRequestedAt),
        s(r.escalationDecisionBy),
        s(r.escalationDecisionNote),
        s(r.escalationDecisionAt),
        r.assignedUserIds ? JSON.stringify(r.assignedUserIds) : null,
        r.assignedNames ? JSON.stringify(r.assignedNames) : null,
        s(r.assignedBy),
        s(r.assignedAt),
        b(r.kasusDitutup),
        s(r.kasusDitutupAt),
        s(r.kasusDitutupOleh),
        r.createdAt,
        r.updatedAt
      );
      r.progressHistory.forEach((p, idx) => {
        insProg.run(
          p.id,
          r.id,
          idx,
          p.tahap,
          p.catatan,
          p.updatedBy,
          p.updatedByRole,
          s(p.fotoUrl),
          p.timestamp
        );
      });
      (r.reviews || []).forEach((rev, idx) => {
        insRev.run(
          rev.id,
          r.id,
          idx,
          rev.authorRole,
          rev.authorName,
          n(rev.rating),
          rev.komentar,
          rev.createdAt
        );
      });
      }
    }

    if (isDirty('posts')) {
      sqliteDb.exec('DELETE FROM posts');
      const insPost = sqliteDb.prepare(
        `INSERT INTO posts (id, slug, judul, deskripsi, isi, gambar_url, tags_json, seo_title, seo_description, author_name, created_at, published)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const p of data.posts) {
        insPost.run(
          p.id,
          p.slug,
          p.judul,
          p.deskripsi,
          p.isi,
          s(p.gambarUrl),
          JSON.stringify(p.tags || []),
          s(p.seoTitle),
          s(p.seoDescription),
          p.authorName,
          p.createdAt,
          b(p.published)
        );
      }
    }

    if (isDirty('postComments')) {
      sqliteDb.exec('DELETE FROM post_comments');
      const insPostComment = sqliteDb.prepare(
        `INSERT INTO post_comments (id, post_id, author_name, author_email, text, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const pc of data.postComments || []) {
        insPostComment.run(
          pc.id,
          pc.postId,
          pc.authorName,
          pc.authorEmail,
          pc.text,
          pc.createdAt
        );
      }
    }

    if (isDirty('chatSessions')) {
      sqliteDb.exec('DELETE FROM chat_sessions');
      const insChatSess = sqliteDb.prepare(
      `INSERT INTO chat_sessions (session_id, warga_name, warga_email, last_message_at, last_message_text, unread_by_admin, status, accepted_by, accepted_at, closed_by, closed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
      for (const cs of data.chatSessions) {
        insChatSess.run(
          cs.sessionId,
          cs.wargaName,
          s(cs.wargaEmail),
          cs.lastMessageAt,
          cs.lastMessageText,
          cs.unreadByAdmin || 0,
          s(cs.status),
          s(cs.acceptedBy),
          s(cs.acceptedAt),
          s(cs.closedBy),
          s(cs.closedAt)
        );
      }
    }

    if (isDirty('chatMessages')) {
      sqliteDb.exec('DELETE FROM chat_messages');
      const insChatMsg = sqliteDb.prepare(
        `INSERT INTO chat_messages (id, session_id, sort_order, sender_name, sender_email, sender_role, text, image_url, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      data.chatMessages.forEach((cm, idx) => {
        insChatMsg.run(
          cm.id,
          cm.sessionId,
          idx,
          cm.senderName,
          s(cm.senderEmail),
          cm.senderRole,
          cm.text,
          s(cm.imageUrl),
          cm.timestamp
        );
      });
    }

    if (isDirty('attendance')) {
      sqliteDb.exec('DELETE FROM attendance');
      const insAtt = sqliteDb.prepare(
      `INSERT INTO attendance (id, user_id, nama_anggota, unit_tugas, kelurahan, shift, jam_shift, tanggal, waktu_masuk, waktu_keluar, foto_url, catatan, kegiatan_fleksibel, ketepatan, telat_menit, jam_masuk_wib, latitude, longitude, detected_kelurahan, distance_km, is_dinas_luar, dinas_luar_lokasi, dinas_luar_keterangan, is_wfh, wfh_keterangan, face_verified, metode_absen, foto_bukti, skor_kemiripan, skor_liveness, skor_antispoof, metode_absen_pulang, foto_bukti_pulang, skor_kemiripan_pulang, skor_liveness_pulang, skor_antispoof_pulang, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
      for (const a of data.attendance) {
        insAtt.run(
          a.id,
          a.userId,
          a.namaAnggota,
          a.unitTugas,
          s(a.kelurahan),
          a.shift,
          a.jamShift,
          a.tanggal,
          a.waktuMasuk,
          s(a.waktuKeluar),
          s(a.fotoUrl || a.foto_bukti),
          s(a.catatan),
          b(a.kegiatanFleksibel),
          s(a.ketepatan),
          n(a.telatMenit),
          s(a.jamMasukWib),
          n(a.latitude),
          n(a.longitude),
          s(a.detectedKelurahan),
          n(a.distanceKm),
          b(a.isDinasLuar),
          s(a.dinasLuarLokasi),
          s(a.dinasLuarKeterangan),
          b(a.isWfh),
          s(a.wfhKeterangan),
          b(a.faceVerified),
          s(a.metode_absen || (a.faceVerified ? 'wajah' : 'manual')),
          s(a.foto_bukti || a.fotoUrl),
          n(a.skor_kemiripan),
          n(a.skor_liveness),
          n(a.skor_antispoof),
          s(a.metode_absen_pulang),
          s(a.foto_bukti_pulang),
          n(a.skor_kemiripan_pulang),
          n(a.skor_liveness_pulang),
          n(a.skor_antispoof_pulang),
          a.status
        );
      }
    }

    if (isDirty('activityReports')) {
      sqliteDb.exec('DELETE FROM activity_reports');
      const insAct = sqliteDb.prepare(
      `INSERT INTO activity_reports (id, user_id, nama_anggota, unit_tugas, judul, deskripsi, foto_url, foto_urls_json, lokasi, jenis_kegiatan, jenis_lainnya, status_pantauan, catatan_admin, dipantau_oleh, dipantau_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
      for (const act of data.activityReports) {
        const normalizedUrls =
          Array.isArray(act.fotoUrls) && act.fotoUrls.length > 0
            ? act.fotoUrls
            : act.fotoUrl
              ? [act.fotoUrl]
              : null;
        insAct.run(
          act.id,
          act.userId,
          act.namaAnggota,
          act.unitTugas,
          act.judul,
          s(act.deskripsi),
          s(act.fotoUrl || normalizedUrls?.[0]),
          normalizedUrls ? JSON.stringify(normalizedUrls) : null,
          act.lokasi,
          act.jenisKegiatan,
          s(act.jenisLainnya),
          act.statusPantauan,
          s(act.catatanAdmin),
          s(act.dipantauOleh),
          s(act.dipantauAt),
          act.createdAt
        );
      }
    }

    if (isDirty('leaveRequests')) {
      sqliteDb.exec('DELETE FROM leave_requests');
      const insLeave = sqliteDb.prepare(
      `INSERT INTO leave_requests (id, user_id, nama_anggota, unit_tugas, jenis_izin, jenis_lainnya, tanggal_mulai, tanggal_selesai, keterangan, foto_url, status, catatan_admin, diproses_oleh, diproses_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
      for (const l of data.leaveRequests) {
        insLeave.run(
          l.id,
          l.userId,
          l.namaAnggota,
          l.unitTugas,
          l.jenisIzin,
          s(l.jenisLainnya),
          l.tanggalMulai,
          l.tanggalSelesai,
          l.keterangan,
          s(l.fotoUrl),
          l.status,
          s(l.catatanAdmin),
          s(l.diprosesOleh),
          s(l.diprosesAt),
          l.createdAt
        );
      }
    }

    if (isDirty('notifications')) {
      sqliteDb.exec('DELETE FROM notifications');
      const insNotif = sqliteDb.prepare(
        `INSERT INTO notifications (id, user_id, report_id, ticket_number, judul, tahap, message, actor_name, type, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const nf of data.notifications) {
        insNotif.run(
          nf.id,
          nf.userId,
          nf.reportId,
          nf.ticketNumber,
          nf.judul,
          nf.tahap,
          nf.message,
          nf.actorName,
          nf.type,
          b(nf.read),
          nf.createdAt
        );
      }
    }

    if (isDirty('schedules')) {
      sqliteDb.exec('DELETE FROM schedules');
      const insSch = sqliteDb.prepare(
      `INSERT INTO schedules (id, unit_tugas, year, month, title, note, signatory_title, signatory_name, signatory_nip, tte_json, legend_json, members_json, source_type, updated_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
      for (const sch of data.schedules || []) {
        insSch.run(
          sch.id,
          sch.unitTugas,
          sch.year,
          sch.month,
          sch.title,
          s(sch.note),
          s(sch.signatoryTitle),
          s(sch.signatoryName),
          s(sch.signatoryNip),
          sch.tte && sch.tte.enabled ? JSON.stringify(sch.tte) : null,
          sch.shiftLegend && Object.keys(sch.shiftLegend).length > 0
            ? JSON.stringify(sch.shiftLegend)
            : null,
          JSON.stringify(sch.members || []),
          s(sch.sourceType),
          s(sch.updatedBy),
          sch.updatedAt
        );
      }
    }

    if (isDirty('emergencyAlerts')) {
      sqliteDb.exec('DELETE FROM emergency_alerts');
      const insAlert = sqliteDb.prepare(
        `INSERT INTO emergency_alerts (id, title, message, severity, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const ea of data.emergencyAlerts || []) {
        insAlert.run(ea.id, ea.title, ea.message, ea.severity, ea.createdBy, ea.createdAt);
      }
    }

    if (isDirty('patrolReports')) {
      sqliteDb.exec('DELETE FROM patrol_reports');
      const insPatrol = sqliteDb.prepare(
        `INSERT INTO patrol_reports (id, user_id, nama_anggota, unit_tugas, judul, deskripsi, lokasi, kelurahan, kategori, urgensi, latitude, longitude, foto_url, status, catatan_admin, ditindak_oleh, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const pr of data.patrolReports || []) {
        insPatrol.run(
          pr.id,
          pr.userId,
          pr.namaAnggota,
          pr.unitTugas,
          pr.judul,
          pr.deskripsi,
          pr.lokasi,
          pr.kelurahan,
          pr.kategori,
          pr.urgensi,
          n(pr.latitude),
          n(pr.longitude),
          s(pr.fotoUrl),
          pr.status,
          s(pr.catatanAdmin),
          s(pr.ditindakOleh),
          pr.createdAt
        );
      }
    }

    if (isDirty('ktaCards')) {
      sqliteDb.exec('DELETE FROM kta_cards');
      const insKta = sqliteDb.prepare(
      `INSERT INTO kta_cards (id, user_id, nomor_kta, nama_lengkap, jabatan, unit_tugas, member_category, kelurahan, rw, tahun_pengangkatan, nik, golongan_darah, alamat, foto_url, tanggal_terbit, berlaku_hingga, status, tte_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
      for (const k of data.ktaCards || []) {
        insKta.run(
          k.id,
          k.userId,
          k.nomorKta,
          k.namaLengkap,
          k.jabatan,
          k.unitTugas,
          s(k.memberCategory),
          s(k.kelurahan),
          s(k.rw),
          s(k.tahunPengangkatan),
          s(k.nik),
          s(k.golonganDarah),
          s(k.alamat),
          s(k.fotoUrl),
          k.tanggalTerbit,
          k.berlakuHingga,
          k.status,
          k.tte && k.tte.enabled ? JSON.stringify(k.tte) : null,
          k.createdAt,
          k.updatedAt
        );
      }
    }

    if (isDirty('specialAnnouncements')) {
      sqliteDb.exec('DELETE FROM special_announcements');
      const insAnn = sqliteDb.prepare(
        `INSERT INTO special_announcements (id, title, content, category, target_scope, target_kelurahan, event_date, event_time, location, is_important, created_by_id, created_by_name, created_by_role, created_by_kelurahan, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const sa of data.specialAnnouncements || []) {
        insAnn.run(
          sa.id,
          sa.title,
          sa.content,
          sa.category,
          sa.targetScope,
          s(sa.targetKelurahan),
          s(sa.eventDate),
          s(sa.eventTime),
          s(sa.location),
          b(sa.isImportant),
          sa.createdById,
          sa.createdByName,
          sa.createdByRole,
          s(sa.createdByKelurahan),
          sa.createdAt
        );
      }
    }

    if (isDirty('meta')) {
      sqliteDb.exec('DELETE FROM app_meta');
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('ticketCounter', String(data.ticketCounter));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('maintenanceConfig', JSON.stringify(data.maintenance ?? DEFAULT_MAINTENANCE_CONFIG));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('chatPresenceMode', data.chatPresenceMode ?? 'auto');
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('deletedKtaUserIds', JSON.stringify(data.deletedKtaUserIds ?? []));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('appliedMigrations', JSON.stringify(data.appliedMigrations ?? []));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('tteSettings', JSON.stringify(normalizeTteSettings(data.tteSettings)));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('homePopups', JSON.stringify(data.homePopups ?? []));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('internalChatMessages', JSON.stringify(data.internalChatMessages ?? []));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('internalChatThreads', JSON.stringify(data.internalChatThreads ?? []));
      if (data.siteConfig) {
        sqliteDb
          .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
          .run('siteConfig', JSON.stringify(data.siteConfig));
      }
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('customPages', JSON.stringify(data.customPages ?? []));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('apiKeyVault', JSON.stringify(data.apiKeyVault ?? []));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('pushSubscriptions', JSON.stringify(data.pushSubscriptions ?? []));
      if (data.vapidKeys) {
        sqliteDb
          .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
          .run('vapidKeys', JSON.stringify(data.vapidKeys));
      }
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('auditLogs', JSON.stringify(data.auditLogs ?? []));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('slaAlertedKeys', JSON.stringify(data.slaAlertedKeys ?? []));
      if (data.telegramSettings) {
        sqliteDb
          .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
          .run('telegramSettings', JSON.stringify(data.telegramSettings));
      }
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('specialEvents', JSON.stringify(data.specialEvents ?? []));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('eventAttendances', JSON.stringify(data.eventAttendances ?? []));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('autoClockOutDisabledIds', JSON.stringify(data.autoClockOutDisabledIds ?? []));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('attendanceCorrections', JSON.stringify(data.attendanceCorrections ?? []));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('shiftSwapRequests', JSON.stringify(data.shiftSwapRequests ?? []));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('passwordResetTokens', JSON.stringify(data.passwordResetTokens ?? []));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('quickReplies', JSON.stringify(data.quickReplies ?? []));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('patrolCheckpoints', JSON.stringify(data.patrolCheckpoints ?? []));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('patrolLogs', JSON.stringify(data.patrolLogs ?? []));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('inventoryItems', JSON.stringify(data.inventoryItems ?? []));
      if (data.smtpSettings) {
        sqliteDb
          .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
          .run('smtpSettings', JSON.stringify(data.smtpSettings));
      }
      if (data.whatsappSettings) {
        sqliteDb
          .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
          .run('whatsappSettings', JSON.stringify(data.whatsappSettings));
      }
      if (data.turnstileSettings) {
        sqliteDb
          .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
          .run('turnstileSettings', JSON.stringify(data.turnstileSettings));
      }
      if (data.googleOAuthSettings) {
        sqliteDb
          .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
          .run('googleOAuthSettings', JSON.stringify(data.googleOAuthSettings));
      }
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('hazardZones', JSON.stringify(normalizeHazardZones(data.hazardZones)));
      if (data.themeSettings) {
        sqliteDb
          .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
          .run('themeSettings', JSON.stringify(data.themeSettings));
      }
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('reportDispositionResponses', JSON.stringify(data.reportDispositionResponses ?? {}));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run('chatSessionTargets', JSON.stringify(data.chatSessionTargets ?? {}));
      sqliteDb
        .prepare(`INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`)
        .run(
          'faceVerificationSettings',
          JSON.stringify(normalizeFaceVerificationSettings(data.faceVerificationSettings))
        );
    }

    sqliteDb.exec('COMMIT');
    if (prevSignatures) {
      for (const [key, sig] of Object.entries(nextSignatures)) {
        prevSignatures.set(key, sig);
      }
    }
  } catch (err) {
    try {
      sqliteDb.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

function readSqliteSchemaData(sqliteDb: SqliteDatabaseLike): DatabaseSchema {
  return hydrateFromRows({
    users: sqliteDb.prepare('SELECT * FROM users').all(),
    sessions: sqliteDb.prepare('SELECT * FROM sessions').all(),
    reports: sqliteDb.prepare('SELECT * FROM reports').all(),
    progress: sqliteDb
      .prepare('SELECT * FROM report_progress ORDER BY report_id ASC, sort_order ASC')
      .all(),
    reviews: sqliteDb
      .prepare('SELECT * FROM report_reviews ORDER BY report_id ASC, sort_order ASC')
      .all(),
    posts: sqliteDb.prepare('SELECT * FROM posts').all(),
    postComments: sqliteDb.prepare('SELECT * FROM post_comments ORDER BY created_at ASC').all(),
    chatSessions: sqliteDb.prepare('SELECT * FROM chat_sessions').all(),
    chatMessages: sqliteDb.prepare('SELECT * FROM chat_messages ORDER BY sort_order ASC').all(),
    attendance: sqliteDb.prepare('SELECT * FROM attendance').all(),
    activityReports: sqliteDb.prepare('SELECT * FROM activity_reports').all(),
    leaveRequests: sqliteDb.prepare('SELECT * FROM leave_requests').all(),
    notifications: sqliteDb.prepare('SELECT * FROM notifications').all(),
    schedules: sqliteDb.prepare('SELECT * FROM schedules').all(),
    emergencyAlerts: sqliteDb.prepare('SELECT * FROM emergency_alerts ORDER BY created_at DESC').all(),
    patrolReports: sqliteDb.prepare('SELECT * FROM patrol_reports ORDER BY created_at DESC').all(),
    ktaCards: sqliteDb.prepare('SELECT * FROM kta_cards ORDER BY created_at DESC').all(),
    specialAnnouncements: sqliteDb
      .prepare('SELECT * FROM special_announcements ORDER BY created_at DESC')
      .all(),
    meta: sqliteDb.prepare('SELECT * FROM app_meta').all(),
  });
}

async function writeMysqlSchemaData(conn: PoolConnection, data: DatabaseSchema) {
  await conn.beginTransaction();
  try {
    const clearTables = [
      'report_reviews',
      'report_progress',
      'reports',
      'sessions',
      'users',
      'post_comments',
      'posts',
      'chat_messages',
      'chat_sessions',
      'attendance',
      'activity_reports',
      'leave_requests',
      'notifications',
      'schedules',
      'emergency_alerts',
      'patrol_reports',
      'kta_cards',
      'special_announcements',
      'app_meta',
    ];
    for (const tbl of clearTables) {
      await conn.query(`DELETE FROM ${tbl}`);
    }

    for (const u of data.users) {
      await conn.execute(
        `INSERT INTO users (id, username, nama_lengkap, email, password_hash, role, member_category, status, kelurahan, rw, unit_tugas, tahun_pengangkatan, avatar_url, email_verified, verification_token, google_linked, face_registered, face_embeddings_json, face_sample_url, face_registered_at, allow_face_reenroll, is_p3k, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          u.id,
          u.username,
          u.namaLengkap,
          u.email,
          u.passwordHash,
          u.role,
          s(u.memberCategory),
          u.status || 'Aktif',
          s(u.kelurahan),
          s(u.rw),
          s(u.unitTugas),
          s(u.tahunPengangkatan),
          s(u.avatarUrl),
          b(u.emailVerified),
          s(u.verificationToken),
          b(u.googleLinked),
          b(u.faceRegistered),
          Array.isArray(u.faceEmbeddings) && u.faceEmbeddings.length > 0
            ? JSON.stringify(u.faceEmbeddings)
            : null,
          s(u.faceSampleUrl),
          s(u.faceRegisteredAt),
          b(u.allowFaceReenroll),
          b(u.isP3k),
          u.createdAt,
        ]
      );
    }

    for (const sess of data.sessions) {
      await conn.execute(
        `INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)`,
        [sess.token, sess.userId, sess.createdAt]
      );
    }

    for (const r of data.reports) {
      const normalizedReportPhotos =
        Array.isArray(r.fotoUrls) && r.fotoUrls.length > 0
          ? r.fotoUrls.filter((u) => typeof u === 'string' && u.trim()).slice(0, 3)
          : r.fotoUrl
            ? [r.fotoUrl]
            : undefined;
      await conn.execute(
        `INSERT INTO reports (
          id, ticket_number, user_id, nama_pelapor, is_anonim, whatsapp_number, device_id,
          judul, kelurahan, tanggal_kejadian, jam_kejadian, jenis_laporan, jenis_lainnya,
          isi_laporan, foto_url, foto_urls_json, lokasi, latitude, longitude, urgensi, tahap, officer_stage,
          is_spam, spam_reason, escalation_status, escalation_reason, escalation_requested_by,
          escalation_requested_at, escalation_decision_by, escalation_decision_note, escalation_decision_at,
          assigned_user_ids_json, assigned_names_json, assigned_by, assigned_at, kasus_ditutup,
          kasus_ditutup_at, kasus_ditutup_oleh, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          r.id,
          r.ticketNumber,
          r.userId,
          r.namaPelapor,
          b(r.isAnonim),
          s(r.whatsappNumber),
          s(r.deviceId),
          r.judul,
          r.kelurahan,
          r.tanggalKejadian,
          s(r.jamKejadian),
          r.jenisLaporan,
          s(r.jenisLainnya),
          r.isiLaporan,
          s(r.fotoUrl || normalizedReportPhotos?.[0]),
          normalizedReportPhotos ? JSON.stringify(normalizedReportPhotos) : null,
          r.lokasi,
          n(r.latitude),
          n(r.longitude),
          r.urgensi,
          r.tahap,
          s(r.officerStage),
          b(r.isSpam),
          s(r.spamReason),
          s(r.escalationStatus),
          s(r.escalationReason),
          s(r.escalationRequestedBy),
          s(r.escalationRequestedAt),
          s(r.escalationDecisionBy),
          s(r.escalationDecisionNote),
          s(r.escalationDecisionAt),
          r.assignedUserIds ? JSON.stringify(r.assignedUserIds) : null,
          r.assignedNames ? JSON.stringify(r.assignedNames) : null,
          s(r.assignedBy),
          s(r.assignedAt),
          b(r.kasusDitutup),
          s(r.kasusDitutupAt),
          s(r.kasusDitutupOleh),
          r.createdAt,
          r.updatedAt,
        ]
      );

      for (let idx = 0; idx < r.progressHistory.length; idx++) {
        const p = r.progressHistory[idx];
        await conn.execute(
          `INSERT INTO report_progress (id, report_id, sort_order, tahap, catatan, updated_by, updated_by_role, foto_url, timestamp)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            p.id,
            r.id,
            idx,
            p.tahap,
            p.catatan,
            p.updatedBy,
            p.updatedByRole,
            s(p.fotoUrl),
            p.timestamp,
          ]
        );
      }

      const revs = r.reviews || [];
      for (let idx = 0; idx < revs.length; idx++) {
        const rev = revs[idx];
        await conn.execute(
          `INSERT INTO report_reviews (id, report_id, sort_order, author_role, author_name, rating, komentar, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            rev.id,
            r.id,
            idx,
            rev.authorRole,
            rev.authorName,
            n(rev.rating),
            rev.komentar,
            rev.createdAt,
          ]
        );
      }
    }

    for (const p of data.posts) {
      await conn.execute(
        `INSERT INTO posts (id, slug, judul, deskripsi, isi, gambar_url, tags_json, seo_title, seo_description, author_name, created_at, published)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          p.id,
          p.slug,
          p.judul,
          p.deskripsi,
          p.isi,
          s(p.gambarUrl),
          JSON.stringify(p.tags || []),
          s(p.seoTitle),
          s(p.seoDescription),
          p.authorName,
          p.createdAt,
          b(p.published),
        ]
      );
    }

    for (const pc of data.postComments || []) {
      await conn.execute(
        `INSERT INTO post_comments (id, post_id, author_name, author_email, text, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [pc.id, pc.postId, pc.authorName, pc.authorEmail, pc.text, pc.createdAt]
      );
    }

    for (const cs of data.chatSessions) {
      await conn.execute(
        `INSERT INTO chat_sessions (session_id, warga_name, warga_email, last_message_at, last_message_text, unread_by_admin, status, accepted_by, accepted_at, closed_by, closed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          cs.sessionId,
          cs.wargaName,
          s(cs.wargaEmail),
          cs.lastMessageAt,
          cs.lastMessageText,
          cs.unreadByAdmin || 0,
          s(cs.status),
          s(cs.acceptedBy),
          s(cs.acceptedAt),
          s(cs.closedBy),
          s(cs.closedAt),
        ]
      );
    }

    for (let idx = 0; idx < data.chatMessages.length; idx++) {
      const cm = data.chatMessages[idx];
      await conn.execute(
        `INSERT INTO chat_messages (id, session_id, sort_order, sender_name, sender_email, sender_role, text, image_url, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          cm.id,
          cm.sessionId,
          idx,
          cm.senderName,
          s(cm.senderEmail),
          cm.senderRole,
          cm.text,
          s(cm.imageUrl),
          cm.timestamp,
        ]
      );
    }

    for (const a of data.attendance) {
      await conn.execute(
        `INSERT INTO attendance (id, user_id, nama_anggota, unit_tugas, kelurahan, shift, jam_shift, tanggal, waktu_masuk, waktu_keluar, foto_url, catatan, kegiatan_fleksibel, ketepatan, telat_menit, jam_masuk_wib, latitude, longitude, detected_kelurahan, distance_km, is_dinas_luar, dinas_luar_lokasi, dinas_luar_keterangan, is_wfh, wfh_keterangan, face_verified, metode_absen, foto_bukti, skor_kemiripan, skor_liveness, skor_antispoof, metode_absen_pulang, foto_bukti_pulang, skor_kemiripan_pulang, skor_liveness_pulang, skor_antispoof_pulang, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          a.id,
          a.userId,
          a.namaAnggota,
          a.unitTugas,
          s(a.kelurahan),
          a.shift,
          a.jamShift,
          a.tanggal,
          a.waktuMasuk,
          s(a.waktuKeluar),
          s(a.fotoUrl || a.foto_bukti),
          s(a.catatan),
          b(a.kegiatanFleksibel),
          s(a.ketepatan),
          n(a.telatMenit),
          s(a.jamMasukWib),
          n(a.latitude),
          n(a.longitude),
          s(a.detectedKelurahan),
          n(a.distanceKm),
          b(a.isDinasLuar),
          s(a.dinasLuarLokasi),
          s(a.dinasLuarKeterangan),
          b(a.isWfh),
          s(a.wfhKeterangan),
          b(a.faceVerified),
          s(a.metode_absen || (a.faceVerified ? 'wajah' : 'manual')),
          s(a.foto_bukti || a.fotoUrl),
          n(a.skor_kemiripan),
          n(a.skor_liveness),
          n(a.skor_antispoof),
          s(a.metode_absen_pulang),
          s(a.foto_bukti_pulang),
          n(a.skor_kemiripan_pulang),
          n(a.skor_liveness_pulang),
          n(a.skor_antispoof_pulang),
          a.status,
        ]
      );
    }

    for (const act of data.activityReports) {
      const normalizedUrls =
        Array.isArray(act.fotoUrls) && act.fotoUrls.length > 0
          ? act.fotoUrls
          : act.fotoUrl
            ? [act.fotoUrl]
            : null;
      await conn.execute(
        `INSERT INTO activity_reports (id, user_id, nama_anggota, unit_tugas, judul, deskripsi, foto_url, foto_urls_json, lokasi, jenis_kegiatan, jenis_lainnya, status_pantauan, catatan_admin, dipantau_oleh, dipantau_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          act.id,
          act.userId,
          act.namaAnggota,
          act.unitTugas,
          act.judul,
          s(act.deskripsi),
          s(act.fotoUrl || normalizedUrls?.[0]),
          normalizedUrls ? JSON.stringify(normalizedUrls) : null,
          act.lokasi,
          act.jenisKegiatan,
          s(act.jenisLainnya),
          act.statusPantauan,
          s(act.catatanAdmin),
          s(act.dipantauOleh),
          s(act.dipantauAt),
          act.createdAt,
        ]
      );
    }

    for (const l of data.leaveRequests) {
      await conn.execute(
        `INSERT INTO leave_requests (id, user_id, nama_anggota, unit_tugas, jenis_izin, jenis_lainnya, tanggal_mulai, tanggal_selesai, keterangan, foto_url, status, catatan_admin, diproses_oleh, diproses_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          l.id,
          l.userId,
          l.namaAnggota,
          l.unitTugas,
          l.jenisIzin,
          s(l.jenisLainnya),
          l.tanggalMulai,
          l.tanggalSelesai,
          l.keterangan,
          s(l.fotoUrl),
          l.status,
          s(l.catatanAdmin),
          s(l.diprosesOleh),
          s(l.diprosesAt),
          l.createdAt,
        ]
      );
    }

    for (const nf of data.notifications) {
      await conn.execute(
        `INSERT INTO notifications (id, user_id, report_id, ticket_number, judul, tahap, message, actor_name, type, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          nf.id,
          nf.userId,
          nf.reportId,
          nf.ticketNumber,
          nf.judul,
          nf.tahap,
          nf.message,
          nf.actorName,
          nf.type,
          b(nf.read),
          nf.createdAt,
        ]
      );
    }

    for (const sch of data.schedules || []) {
      await conn.execute(
        `INSERT INTO schedules (id, unit_tugas, year, month, title, note, signatory_title, signatory_name, signatory_nip, tte_json, legend_json, members_json, source_type, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          sch.id,
          sch.unitTugas,
          sch.year,
          sch.month,
          sch.title,
          s(sch.note),
          s(sch.signatoryTitle),
          s(sch.signatoryName),
          s(sch.signatoryNip),
          sch.tte && sch.tte.enabled ? JSON.stringify(sch.tte) : null,
          sch.shiftLegend && Object.keys(sch.shiftLegend).length > 0
            ? JSON.stringify(sch.shiftLegend)
            : null,
          JSON.stringify(sch.members || []),
          s(sch.sourceType),
          s(sch.updatedBy),
          sch.updatedAt,
        ]
      );
    }

    for (const ea of data.emergencyAlerts || []) {
      await conn.execute(
        `INSERT INTO emergency_alerts (id, title, message, severity, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [ea.id, ea.title, ea.message, ea.severity, ea.createdBy, ea.createdAt]
      );
    }

    for (const pr of data.patrolReports || []) {
      await conn.execute(
        `INSERT INTO patrol_reports (id, user_id, nama_anggota, unit_tugas, judul, deskripsi, lokasi, kelurahan, kategori, urgensi, latitude, longitude, foto_url, status, catatan_admin, ditindak_oleh, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          pr.id,
          pr.userId,
          pr.namaAnggota,
          pr.unitTugas,
          pr.judul,
          pr.deskripsi,
          pr.lokasi,
          pr.kelurahan,
          pr.kategori,
          pr.urgensi,
          n(pr.latitude),
          n(pr.longitude),
          s(pr.fotoUrl),
          pr.status,
          s(pr.catatanAdmin),
          s(pr.ditindakOleh),
          pr.createdAt,
        ]
      );
    }

    for (const k of data.ktaCards || []) {
      await conn.execute(
        `INSERT INTO kta_cards (id, user_id, nomor_kta, nama_lengkap, jabatan, unit_tugas, member_category, kelurahan, rw, tahun_pengangkatan, nik, golongan_darah, alamat, foto_url, tanggal_terbit, berlaku_hingga, status, tte_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          k.id,
          k.userId,
          k.nomorKta,
          k.namaLengkap,
          k.jabatan,
          k.unitTugas,
          s(k.memberCategory),
          s(k.kelurahan),
          s(k.rw),
          s(k.tahunPengangkatan),
          s(k.nik),
          s(k.golonganDarah),
          s(k.alamat),
          s(k.fotoUrl),
          k.tanggalTerbit,
          k.berlakuHingga,
          k.status,
          k.tte && k.tte.enabled ? JSON.stringify(k.tte) : null,
          k.createdAt,
          k.updatedAt,
        ]
      );
    }

    for (const sa of data.specialAnnouncements || []) {
      await conn.execute(
        `INSERT INTO special_announcements (id, title, content, category, target_scope, target_kelurahan, event_date, event_time, location, is_important, created_by_id, created_by_name, created_by_role, created_by_kelurahan, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          sa.id,
          sa.title,
          sa.content,
          sa.category,
          sa.targetScope,
          s(sa.targetKelurahan),
          s(sa.eventDate),
          s(sa.eventTime),
          s(sa.location),
          b(sa.isImportant),
          sa.createdById,
          sa.createdByName,
          sa.createdByRole,
          s(sa.createdByKelurahan),
          sa.createdAt,
        ]
      );
    }

    await conn.execute(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
      ['ticketCounter', String(data.ticketCounter)]
    );
    await conn.execute(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
      ['maintenanceConfig', JSON.stringify(data.maintenance ?? DEFAULT_MAINTENANCE_CONFIG)]
    );
    await conn.execute(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
      ['chatPresenceMode', data.chatPresenceMode ?? 'auto']
    );
    await conn.execute(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
      ['deletedKtaUserIds', JSON.stringify(data.deletedKtaUserIds ?? [])]
    );
    await conn.execute(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
      ['appliedMigrations', JSON.stringify(data.appliedMigrations ?? [])]
    );
    await conn.execute(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
      ['homePopups', JSON.stringify(data.homePopups ?? [])]
    );
    await conn.execute(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
      ['internalChatMessages', JSON.stringify(data.internalChatMessages ?? [])]
    );
    await conn.execute(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
      ['internalChatThreads', JSON.stringify(data.internalChatThreads ?? [])]
    );
    await conn.execute(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
      ['tteSettings', JSON.stringify(normalizeTteSettings(data.tteSettings))]
    );
    if (data.siteConfig) {
      await conn.execute(
        `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
        ['siteConfig', JSON.stringify(data.siteConfig)]
      );
    }
    await conn.execute(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
      ['customPages', JSON.stringify(data.customPages ?? [])]
    );
    await conn.execute(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
      ['apiKeyVault', JSON.stringify(data.apiKeyVault ?? [])]
    );
    await conn.execute(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
      ['pushSubscriptions', JSON.stringify(data.pushSubscriptions ?? [])]
    );
    if (data.vapidKeys) {
      await conn.execute(
        `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
        ['vapidKeys', JSON.stringify(data.vapidKeys)]
      );
    }
    await conn.execute(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
      ['auditLogs', JSON.stringify(data.auditLogs ?? [])]
    );
    await conn.execute(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
      ['slaAlertedKeys', JSON.stringify(data.slaAlertedKeys ?? [])]
    );
    if (data.telegramSettings) {
      await conn.execute(
        `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
        ['telegramSettings', JSON.stringify(data.telegramSettings)]
      );
    }
    await conn.execute(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
      ['specialEvents', JSON.stringify(data.specialEvents ?? [])]
    );
    await conn.execute(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
      ['eventAttendances', JSON.stringify(data.eventAttendances ?? [])]
    );
    const extraMetaEntries: Array<[string, unknown]> = [
      ['autoClockOutDisabledIds', data.autoClockOutDisabledIds ?? []],
      ['attendanceCorrections', data.attendanceCorrections ?? []],
      ['shiftSwapRequests', data.shiftSwapRequests ?? []],
      ['passwordResetTokens', data.passwordResetTokens ?? []],
      ['quickReplies', data.quickReplies ?? []],
      ['patrolCheckpoints', data.patrolCheckpoints ?? []],
      ['patrolLogs', data.patrolLogs ?? []],
      ['inventoryItems', data.inventoryItems ?? []],
      ...(data.smtpSettings ? [['smtpSettings', data.smtpSettings] as [string, unknown]] : []),
      ...(data.whatsappSettings ? [['whatsappSettings', data.whatsappSettings] as [string, unknown]] : []),
      ...(data.turnstileSettings ? [['turnstileSettings', data.turnstileSettings] as [string, unknown]] : []),
      ...(data.googleOAuthSettings ? [['googleOAuthSettings', data.googleOAuthSettings] as [string, unknown]] : []),
      ['hazardZones', normalizeHazardZones(data.hazardZones)],
      ...(data.themeSettings ? [['themeSettings', data.themeSettings] as [string, unknown]] : []),
      ['reportDispositionResponses', data.reportDispositionResponses ?? {}],
      ['chatSessionTargets', data.chatSessionTargets ?? {}],
    ];
    for (const [k, v] of extraMetaEntries) {
      await conn.execute(
        `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
        [k, JSON.stringify(v)]
      );
    }
    await conn.execute(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)`,
      [
        'faceVerificationSettings',
        JSON.stringify(normalizeFaceVerificationSettings(data.faceVerificationSettings)),
      ]
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  }
}

async function readMysqlSchemaData(pool: Pool): Promise<DatabaseSchema> {
  const [users] = await pool.query('SELECT * FROM users');
  const [sessions] = await pool.query('SELECT * FROM sessions');
  const [reports] = await pool.query('SELECT * FROM reports');
  const [progress] = await pool.query(
    'SELECT * FROM report_progress ORDER BY report_id ASC, sort_order ASC'
  );
  const [reviews] = await pool.query(
    'SELECT * FROM report_reviews ORDER BY report_id ASC, sort_order ASC'
  );
  const [posts] = await pool.query('SELECT * FROM posts');
  const [postComments] = await pool.query('SELECT * FROM post_comments ORDER BY created_at ASC');
  const [chatSessions] = await pool.query('SELECT * FROM chat_sessions');
  const [chatMessages] = await pool.query('SELECT * FROM chat_messages ORDER BY sort_order ASC');
  const [attendance] = await pool.query('SELECT * FROM attendance');
  const [activityReports] = await pool.query('SELECT * FROM activity_reports');
  const [leaveRequests] = await pool.query('SELECT * FROM leave_requests');
  const [notifications] = await pool.query('SELECT * FROM notifications');
  const [schedules] = await pool.query('SELECT * FROM schedules');
  const [emergencyAlerts] = await pool.query('SELECT * FROM emergency_alerts ORDER BY created_at DESC');
  const [patrolReports] = await pool.query('SELECT * FROM patrol_reports ORDER BY created_at DESC');
  const [ktaCards] = await pool.query('SELECT * FROM kta_cards ORDER BY created_at DESC');
  const [specialAnnouncements] = await pool.query(
    'SELECT * FROM special_announcements ORDER BY created_at DESC'
  );
  const [meta] = await pool.query('SELECT * FROM app_meta');

  return hydrateFromRows({
    users: users as Array<Record<string, unknown>>,
    sessions: sessions as Array<Record<string, unknown>>,
    reports: reports as Array<Record<string, unknown>>,
    progress: progress as Array<Record<string, unknown>>,
    reviews: reviews as Array<Record<string, unknown>>,
    posts: posts as Array<Record<string, unknown>>,
    postComments: postComments as Array<Record<string, unknown>>,
    chatSessions: chatSessions as Array<Record<string, unknown>>,
    chatMessages: chatMessages as Array<Record<string, unknown>>,
    attendance: attendance as Array<Record<string, unknown>>,
    activityReports: activityReports as Array<Record<string, unknown>>,
    leaveRequests: leaveRequests as Array<Record<string, unknown>>,
    notifications: notifications as Array<Record<string, unknown>>,
    schedules: schedules as Array<Record<string, unknown>>,
    emergencyAlerts: emergencyAlerts as Array<Record<string, unknown>>,
    patrolReports: patrolReports as Array<Record<string, unknown>>,
    ktaCards: ktaCards as Array<Record<string, unknown>>,
    specialAnnouncements: specialAnnouncements as Array<Record<string, unknown>>,
    meta: meta as Array<Record<string, unknown>>,
  });
}

export function generateMysqlDumpSql(
  data: DatabaseSchema,
  dbName = 'simandja_db'
): string {
  const safeDb = /^[a-zA-Z0-9_]{1,64}$/.test(dbName) ? dbName : 'simandja_db';
  const lines: string[] = [
    `-- =====================================================================`,
    `-- LAPOR SiMandja - Backup Database MySQL / MariaDB (XAMPP / phpMyAdmin)`,
    `-- Satgas Linmas Kecamatan Mandalajati, Kota Bandung`,
    `-- Diekspor pada: ${new Date().toISOString()}`,
    `-- =====================================================================`,
    ``,
    `SET NAMES utf8mb4;`,
    `SET FOREIGN_KEY_CHECKS = 0;`,
    ``,
    `CREATE DATABASE IF NOT EXISTS \`${safeDb}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
    `USE \`${safeDb}\`;`,
    ``,
    ...MYSQL_TABLES_DDL.map((ddl) => `${ddl};`),
    ``,
    `-- Kosongkan tabel agar import ulang berjalan bersih`,
    `TRUNCATE TABLE report_reviews;`,
    `TRUNCATE TABLE report_progress;`,
    `TRUNCATE TABLE reports;`,
    `TRUNCATE TABLE sessions;`,
    `TRUNCATE TABLE users;`,
    `TRUNCATE TABLE post_comments;`,
    `TRUNCATE TABLE posts;`,
    `TRUNCATE TABLE chat_messages;`,
    `TRUNCATE TABLE chat_sessions;`,
    `TRUNCATE TABLE attendance;`,
    `TRUNCATE TABLE activity_reports;`,
    `TRUNCATE TABLE leave_requests;`,
    `TRUNCATE TABLE notifications;`,
    `TRUNCATE TABLE schedules;`,
    `TRUNCATE TABLE emergency_alerts;`,
    `TRUNCATE TABLE patrol_reports;`,
    `TRUNCATE TABLE kta_cards;`,
    `TRUNCATE TABLE special_announcements;`,
    `TRUNCATE TABLE app_meta;`,
    ``,
  ];

  for (const u of data.users) {
    lines.push(
      `INSERT INTO users (id, username, nama_lengkap, email, password_hash, role, member_category, status, kelurahan, rw, unit_tugas, tahun_pengangkatan, avatar_url, email_verified, verification_token, google_linked, face_registered, face_embeddings_json, face_sample_url, face_registered_at, allow_face_reenroll, is_p3k, created_at) VALUES (${sqlVal(u.id)}, ${sqlVal(u.username)}, ${sqlVal(u.namaLengkap)}, ${sqlVal(u.email)}, ${sqlVal(u.passwordHash)}, ${sqlVal(u.role)}, ${sqlVal(s(u.memberCategory))}, ${sqlVal(u.status || 'Aktif')}, ${sqlVal(s(u.kelurahan))}, ${sqlVal(s(u.rw))}, ${sqlVal(s(u.unitTugas))}, ${sqlVal(s(u.tahunPengangkatan))}, ${sqlVal(s(u.avatarUrl))}, ${b(u.emailVerified)}, NULL, ${b(u.googleLinked)}, ${b(u.faceRegistered)}, ${sqlVal(Array.isArray(u.faceEmbeddings) && u.faceEmbeddings.length > 0 ? JSON.stringify(u.faceEmbeddings) : null)}, ${sqlVal(s(u.faceSampleUrl))}, ${sqlVal(s(u.faceRegisteredAt))}, ${b(u.allowFaceReenroll)}, ${b(u.isP3k)}, ${sqlVal(u.createdAt)});`
    );
  }

  for (const r of data.reports) {
    const normalizedReportPhotos =
      Array.isArray(r.fotoUrls) && r.fotoUrls.length > 0
        ? r.fotoUrls.filter((u) => typeof u === 'string' && u.trim()).slice(0, 3)
        : r.fotoUrl
          ? [r.fotoUrl]
          : undefined;
    lines.push(
      `INSERT INTO reports (id, ticket_number, user_id, nama_pelapor, is_anonim, whatsapp_number, device_id, judul, kelurahan, tanggal_kejadian, jam_kejadian, jenis_laporan, jenis_lainnya, isi_laporan, foto_url, foto_urls_json, lokasi, latitude, longitude, urgensi, tahap, officer_stage, is_spam, spam_reason, escalation_status, escalation_reason, escalation_requested_by, escalation_requested_at, escalation_decision_by, escalation_decision_note, escalation_decision_at, assigned_user_ids_json, assigned_names_json, assigned_by, assigned_at, kasus_ditutup, kasus_ditutup_at, kasus_ditutup_oleh, created_at, updated_at) VALUES (${sqlVal(r.id)}, ${sqlVal(r.ticketNumber)}, ${sqlVal(r.userId)}, ${sqlVal(r.namaPelapor)}, ${b(r.isAnonim)}, ${sqlVal(s(r.whatsappNumber))}, ${sqlVal(s(r.deviceId))}, ${sqlVal(r.judul)}, ${sqlVal(r.kelurahan)}, ${sqlVal(r.tanggalKejadian)}, ${sqlVal(s(r.jamKejadian))}, ${sqlVal(r.jenisLaporan)}, ${sqlVal(s(r.jenisLainnya))}, ${sqlVal(r.isiLaporan)}, ${sqlVal(s(r.fotoUrl || normalizedReportPhotos?.[0]))}, ${sqlVal(normalizedReportPhotos ? JSON.stringify(normalizedReportPhotos) : null)}, ${sqlVal(r.lokasi)}, ${n(r.latitude) ?? 'NULL'}, ${n(r.longitude) ?? 'NULL'}, ${sqlVal(r.urgensi)}, ${sqlVal(r.tahap)}, ${sqlVal(s(r.officerStage))}, ${b(r.isSpam)}, ${sqlVal(s(r.spamReason))}, ${sqlVal(s(r.escalationStatus))}, ${sqlVal(s(r.escalationReason))}, ${sqlVal(s(r.escalationRequestedBy))}, ${sqlVal(s(r.escalationRequestedAt))}, ${sqlVal(s(r.escalationDecisionBy))}, ${sqlVal(s(r.escalationDecisionNote))}, ${sqlVal(s(r.escalationDecisionAt))}, ${sqlVal(r.assignedUserIds ? JSON.stringify(r.assignedUserIds) : null)}, ${sqlVal(r.assignedNames ? JSON.stringify(r.assignedNames) : null)}, ${sqlVal(s(r.assignedBy))}, ${sqlVal(s(r.assignedAt))}, ${b(r.kasusDitutup)}, ${sqlVal(s(r.kasusDitutupAt))}, ${sqlVal(s(r.kasusDitutupOleh))}, ${sqlVal(r.createdAt)}, ${sqlVal(r.updatedAt)});`
    );
    r.progressHistory.forEach((p, idx) => {
      lines.push(
        `INSERT INTO report_progress (id, report_id, sort_order, tahap, catatan, updated_by, updated_by_role, foto_url, timestamp) VALUES (${sqlVal(p.id)}, ${sqlVal(r.id)}, ${idx}, ${sqlVal(p.tahap)}, ${sqlVal(p.catatan)}, ${sqlVal(p.updatedBy)}, ${sqlVal(p.updatedByRole)}, ${sqlVal(s(p.fotoUrl))}, ${sqlVal(p.timestamp)});`
      );
    });
    (r.reviews || []).forEach((rev, idx) => {
      lines.push(
        `INSERT INTO report_reviews (id, report_id, sort_order, author_role, author_name, rating, komentar, created_at) VALUES (${sqlVal(rev.id)}, ${sqlVal(r.id)}, ${idx}, ${sqlVal(rev.authorRole)}, ${sqlVal(rev.authorName)}, ${n(rev.rating) ?? 'NULL'}, ${sqlVal(rev.komentar)}, ${sqlVal(rev.createdAt)});`
      );
    });
  }

  for (const p of data.posts) {
    lines.push(
      `INSERT INTO posts (id, slug, judul, deskripsi, isi, gambar_url, tags_json, seo_title, seo_description, author_name, created_at, published) VALUES (${sqlVal(p.id)}, ${sqlVal(p.slug)}, ${sqlVal(p.judul)}, ${sqlVal(p.deskripsi)}, ${sqlVal(p.isi)}, ${sqlVal(s(p.gambarUrl))}, ${sqlVal(JSON.stringify(p.tags || []))}, ${sqlVal(s(p.seoTitle))}, ${sqlVal(s(p.seoDescription))}, ${sqlVal(p.authorName)}, ${sqlVal(p.createdAt)}, ${b(p.published)});`
    );
  }

  for (const pc of data.postComments || []) {
    lines.push(
      `INSERT INTO post_comments (id, post_id, author_name, author_email, text, created_at) VALUES (${sqlVal(pc.id)}, ${sqlVal(pc.postId)}, ${sqlVal(pc.authorName)}, ${sqlVal(pc.authorEmail)}, ${sqlVal(pc.text)}, ${sqlVal(pc.createdAt)});`
    );
  }

  for (const cs of data.chatSessions) {
    lines.push(
      `INSERT INTO chat_sessions (session_id, warga_name, warga_email, last_message_at, last_message_text, unread_by_admin, status, accepted_by, accepted_at, closed_by, closed_at) VALUES (${sqlVal(cs.sessionId)}, ${sqlVal(cs.wargaName)}, ${sqlVal(s(cs.wargaEmail))}, ${sqlVal(cs.lastMessageAt)}, ${sqlVal(cs.lastMessageText)}, ${cs.unreadByAdmin || 0}, ${sqlVal(s(cs.status))}, ${sqlVal(s(cs.acceptedBy))}, ${sqlVal(s(cs.acceptedAt))}, ${sqlVal(s(cs.closedBy))}, ${sqlVal(s(cs.closedAt))});`
    );
  }

  data.chatMessages.forEach((cm, idx) => {
    lines.push(
      `INSERT INTO chat_messages (id, session_id, sort_order, sender_name, sender_email, sender_role, text, image_url, timestamp) VALUES (${sqlVal(cm.id)}, ${sqlVal(cm.sessionId)}, ${idx}, ${sqlVal(cm.senderName)}, ${sqlVal(s(cm.senderEmail))}, ${sqlVal(cm.senderRole)}, ${sqlVal(cm.text)}, ${sqlVal(s(cm.imageUrl))}, ${sqlVal(cm.timestamp)});`
    );
  });

  for (const a of data.attendance) {
    lines.push(
      `INSERT INTO attendance (id, user_id, nama_anggota, unit_tugas, kelurahan, shift, jam_shift, tanggal, waktu_masuk, waktu_keluar, foto_url, catatan, kegiatan_fleksibel, ketepatan, telat_menit, jam_masuk_wib, latitude, longitude, detected_kelurahan, distance_km, is_dinas_luar, dinas_luar_lokasi, dinas_luar_keterangan, is_wfh, wfh_keterangan, face_verified, metode_absen, foto_bukti, skor_kemiripan, skor_liveness, skor_antispoof, metode_absen_pulang, foto_bukti_pulang, skor_kemiripan_pulang, skor_liveness_pulang, skor_antispoof_pulang, status) VALUES (${sqlVal(a.id)}, ${sqlVal(a.userId)}, ${sqlVal(a.namaAnggota)}, ${sqlVal(a.unitTugas)}, ${sqlVal(s(a.kelurahan))}, ${sqlVal(a.shift)}, ${sqlVal(a.jamShift)}, ${sqlVal(a.tanggal)}, ${sqlVal(a.waktuMasuk)}, ${sqlVal(s(a.waktuKeluar))}, ${sqlVal(s(a.fotoUrl || a.foto_bukti))}, ${sqlVal(s(a.catatan))}, ${b(a.kegiatanFleksibel)}, ${sqlVal(s(a.ketepatan))}, ${n(a.telatMenit) ?? 'NULL'}, ${sqlVal(s(a.jamMasukWib))}, ${n(a.latitude) ?? 'NULL'}, ${n(a.longitude) ?? 'NULL'}, ${sqlVal(s(a.detectedKelurahan))}, ${n(a.distanceKm) ?? 'NULL'}, ${b(a.isDinasLuar)}, ${sqlVal(s(a.dinasLuarLokasi))}, ${sqlVal(s(a.dinasLuarKeterangan))}, ${b(a.isWfh)}, ${sqlVal(s(a.wfhKeterangan))}, ${b(a.faceVerified)}, ${sqlVal(s(a.metode_absen || (a.faceVerified ? 'wajah' : 'manual')))}, ${sqlVal(s(a.foto_bukti || a.fotoUrl))}, ${n(a.skor_kemiripan) ?? 'NULL'}, ${n(a.skor_liveness) ?? 'NULL'}, ${n(a.skor_antispoof) ?? 'NULL'}, ${sqlVal(s(a.metode_absen_pulang))}, ${sqlVal(s(a.foto_bukti_pulang))}, ${n(a.skor_kemiripan_pulang) ?? 'NULL'}, ${n(a.skor_liveness_pulang) ?? 'NULL'}, ${n(a.skor_antispoof_pulang) ?? 'NULL'}, ${sqlVal(a.status)});`
    );
  }

  for (const act of data.activityReports) {
    const normalizedUrls =
      Array.isArray(act.fotoUrls) && act.fotoUrls.length > 0
        ? act.fotoUrls
        : act.fotoUrl
          ? [act.fotoUrl]
          : null;
    lines.push(
      `INSERT INTO activity_reports (id, user_id, nama_anggota, unit_tugas, judul, deskripsi, foto_url, foto_urls_json, lokasi, jenis_kegiatan, jenis_lainnya, status_pantauan, catatan_admin, dipantau_oleh, dipantau_at, created_at) VALUES (${sqlVal(act.id)}, ${sqlVal(act.userId)}, ${sqlVal(act.namaAnggota)}, ${sqlVal(act.unitTugas)}, ${sqlVal(act.judul)}, ${sqlVal(s(act.deskripsi))}, ${sqlVal(s(act.fotoUrl || normalizedUrls?.[0]))}, ${sqlVal(normalizedUrls ? JSON.stringify(normalizedUrls) : null)}, ${sqlVal(act.lokasi)}, ${sqlVal(act.jenisKegiatan)}, ${sqlVal(s(act.jenisLainnya))}, ${sqlVal(act.statusPantauan)}, ${sqlVal(s(act.catatanAdmin))}, ${sqlVal(s(act.dipantauOleh))}, ${sqlVal(s(act.dipantauAt))}, ${sqlVal(act.createdAt)});`
    );
  }

  for (const l of data.leaveRequests) {
    lines.push(
      `INSERT INTO leave_requests (id, user_id, nama_anggota, unit_tugas, jenis_izin, jenis_lainnya, tanggal_mulai, tanggal_selesai, keterangan, foto_url, status, catatan_admin, diproses_oleh, diproses_at, created_at) VALUES (${sqlVal(l.id)}, ${sqlVal(l.userId)}, ${sqlVal(l.namaAnggota)}, ${sqlVal(l.unitTugas)}, ${sqlVal(l.jenisIzin)}, ${sqlVal(s(l.jenisLainnya))}, ${sqlVal(l.tanggalMulai)}, ${sqlVal(l.tanggalSelesai)}, ${sqlVal(l.keterangan)}, ${sqlVal(s(l.fotoUrl))}, ${sqlVal(l.status)}, ${sqlVal(s(l.catatanAdmin))}, ${sqlVal(s(l.diprosesOleh))}, ${sqlVal(s(l.diprosesAt))}, ${sqlVal(l.createdAt)});`
    );
  }

  for (const nf of data.notifications) {
    lines.push(
      `INSERT INTO notifications (id, user_id, report_id, ticket_number, judul, tahap, message, actor_name, type, is_read, created_at) VALUES (${sqlVal(nf.id)}, ${sqlVal(nf.userId)}, ${sqlVal(nf.reportId)}, ${sqlVal(nf.ticketNumber)}, ${sqlVal(nf.judul)}, ${sqlVal(nf.tahap)}, ${sqlVal(nf.message)}, ${sqlVal(nf.actorName)}, ${sqlVal(nf.type)}, ${b(nf.read)}, ${sqlVal(nf.createdAt)});`
    );
  }

  for (const sch of data.schedules || []) {
    lines.push(
      `INSERT INTO schedules (id, unit_tugas, year, month, title, note, signatory_title, signatory_name, signatory_nip, tte_json, members_json, source_type, updated_by, updated_at) VALUES (${sqlVal(sch.id)}, ${sqlVal(sch.unitTugas)}, ${sch.year}, ${sch.month}, ${sqlVal(sch.title)}, ${sqlVal(s(sch.note))}, ${sqlVal(s(sch.signatoryTitle))}, ${sqlVal(s(sch.signatoryName))}, ${sqlVal(s(sch.signatoryNip))}, ${sqlVal(sch.tte && sch.tte.enabled ? JSON.stringify(sch.tte) : null)}, ${sqlVal(JSON.stringify(sch.members || []))}, ${sqlVal(s(sch.sourceType))}, ${sqlVal(s(sch.updatedBy))}, ${sqlVal(sch.updatedAt)});`
    );
  }

  for (const ea of data.emergencyAlerts || []) {
    lines.push(
      `INSERT INTO emergency_alerts (id, title, message, severity, created_by, created_at) VALUES (${sqlVal(ea.id)}, ${sqlVal(ea.title)}, ${sqlVal(ea.message)}, ${sqlVal(ea.severity)}, ${sqlVal(ea.createdBy)}, ${sqlVal(ea.createdAt)});`
    );
  }

  for (const pr of data.patrolReports || []) {
    lines.push(
      `INSERT INTO patrol_reports (id, user_id, nama_anggota, unit_tugas, judul, deskripsi, lokasi, kelurahan, kategori, urgensi, latitude, longitude, foto_url, status, catatan_admin, ditindak_oleh, created_at) VALUES (${sqlVal(pr.id)}, ${sqlVal(pr.userId)}, ${sqlVal(pr.namaAnggota)}, ${sqlVal(pr.unitTugas)}, ${sqlVal(pr.judul)}, ${sqlVal(pr.deskripsi)}, ${sqlVal(pr.lokasi)}, ${sqlVal(pr.kelurahan)}, ${sqlVal(pr.kategori)}, ${sqlVal(pr.urgensi)}, ${n(pr.latitude) ?? 'NULL'}, ${n(pr.longitude) ?? 'NULL'}, ${sqlVal(s(pr.fotoUrl))}, ${sqlVal(pr.status)}, ${sqlVal(s(pr.catatanAdmin))}, ${sqlVal(s(pr.ditindakOleh))}, ${sqlVal(pr.createdAt)});`
    );
  }

  for (const k of data.ktaCards || []) {
    lines.push(
      `INSERT INTO kta_cards (id, user_id, nomor_kta, nama_lengkap, jabatan, unit_tugas, member_category, kelurahan, rw, tahun_pengangkatan, nik, golongan_darah, alamat, foto_url, tanggal_terbit, berlaku_hingga, status, tte_json, created_at, updated_at) VALUES (${sqlVal(k.id)}, ${sqlVal(k.userId)}, ${sqlVal(k.nomorKta)}, ${sqlVal(k.namaLengkap)}, ${sqlVal(k.jabatan)}, ${sqlVal(k.unitTugas)}, ${sqlVal(s(k.memberCategory))}, ${sqlVal(s(k.kelurahan))}, ${sqlVal(s(k.rw))}, ${sqlVal(s(k.tahunPengangkatan))}, ${sqlVal(s(k.nik))}, ${sqlVal(s(k.golonganDarah))}, ${sqlVal(s(k.alamat))}, ${sqlVal(s(k.fotoUrl))}, ${sqlVal(k.tanggalTerbit)}, ${sqlVal(k.berlakuHingga)}, ${sqlVal(k.status)}, ${sqlVal(k.tte && k.tte.enabled ? JSON.stringify(k.tte) : null)}, ${sqlVal(k.createdAt)}, ${sqlVal(k.updatedAt)});`
    );
  }

  for (const sa of data.specialAnnouncements || []) {
    lines.push(
      `INSERT INTO special_announcements (id, title, content, category, target_scope, target_kelurahan, event_date, event_time, location, is_important, created_by_id, created_by_name, created_by_role, created_by_kelurahan, created_at) VALUES (${sqlVal(sa.id)}, ${sqlVal(sa.title)}, ${sqlVal(sa.content)}, ${sqlVal(sa.category)}, ${sqlVal(sa.targetScope)}, ${sqlVal(s(sa.targetKelurahan))}, ${sqlVal(s(sa.eventDate))}, ${sqlVal(s(sa.eventTime))}, ${sqlVal(s(sa.location))}, ${b(sa.isImportant)}, ${sqlVal(sa.createdById)}, ${sqlVal(sa.createdByName)}, ${sqlVal(sa.createdByRole)}, ${sqlVal(s(sa.createdByKelurahan))}, ${sqlVal(sa.createdAt)});`
    );
  }

  lines.push(
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('ticketCounter', ${sqlVal(String(data.ticketCounter))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('maintenanceConfig', ${sqlVal(JSON.stringify(data.maintenance ?? DEFAULT_MAINTENANCE_CONFIG))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('chatPresenceMode', ${sqlVal(data.chatPresenceMode ?? 'auto')});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('deletedKtaUserIds', ${sqlVal(JSON.stringify(data.deletedKtaUserIds ?? []))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('appliedMigrations', ${sqlVal(JSON.stringify(data.appliedMigrations ?? []))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('tteSettings', ${sqlVal(JSON.stringify(normalizeTteSettings(data.tteSettings)))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('homePopups', ${sqlVal(JSON.stringify(data.homePopups ?? []))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('internalChatMessages', ${sqlVal(JSON.stringify(data.internalChatMessages ?? []))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('internalChatThreads', ${sqlVal(JSON.stringify(data.internalChatThreads ?? []))});`,
    ...(data.siteConfig
      ? [
          `INSERT INTO app_meta (meta_key, meta_value) VALUES ('siteConfig', ${sqlVal(JSON.stringify(data.siteConfig))});`,
        ]
      : []),
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('customPages', ${sqlVal(JSON.stringify(data.customPages ?? []))});`,
    `-- apiKeyVault dan pushSubscriptions dikosongkan demi keamanan kredensial saat ekspor backup`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('apiKeyVault', '[]');`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('pushSubscriptions', '[]');`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('auditLogs', ${sqlVal(JSON.stringify(data.auditLogs ?? []))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('slaAlertedKeys', ${sqlVal(JSON.stringify(data.slaAlertedKeys ?? []))});`,
    ...(data.telegramSettings
      ? [
          `INSERT INTO app_meta (meta_key, meta_value) VALUES ('telegramSettings', ${sqlVal(JSON.stringify(data.telegramSettings))});`,
        ]
      : []),
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('specialEvents', ${sqlVal(JSON.stringify(data.specialEvents ?? []))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('eventAttendances', ${sqlVal(JSON.stringify(data.eventAttendances ?? []))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('autoClockOutDisabledIds', ${sqlVal(JSON.stringify(data.autoClockOutDisabledIds ?? []))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('attendanceCorrections', ${sqlVal(JSON.stringify(data.attendanceCorrections ?? []))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('shiftSwapRequests', ${sqlVal(JSON.stringify(data.shiftSwapRequests ?? []))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('passwordResetTokens', ${sqlVal(JSON.stringify(data.passwordResetTokens ?? []))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('quickReplies', ${sqlVal(JSON.stringify(data.quickReplies ?? []))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('patrolCheckpoints', ${sqlVal(JSON.stringify(data.patrolCheckpoints ?? []))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('patrolLogs', ${sqlVal(JSON.stringify(data.patrolLogs ?? []))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('inventoryItems', ${sqlVal(JSON.stringify(data.inventoryItems ?? []))});`,
    ...(data.smtpSettings
      ? [
          `INSERT INTO app_meta (meta_key, meta_value) VALUES ('smtpSettings', ${sqlVal(JSON.stringify(data.smtpSettings))});`,
        ]
      : []),
    ...(data.whatsappSettings
      ? [
          `INSERT INTO app_meta (meta_key, meta_value) VALUES ('whatsappSettings', ${sqlVal(JSON.stringify(data.whatsappSettings))});`,
        ]
      : []),
    ...(data.turnstileSettings
      ? [
          `INSERT INTO app_meta (meta_key, meta_value) VALUES ('turnstileSettings', ${sqlVal(JSON.stringify(data.turnstileSettings))});`,
        ]
      : []),
    ...(data.googleOAuthSettings
      ? [
          `INSERT INTO app_meta (meta_key, meta_value) VALUES ('googleOAuthSettings', ${sqlVal(JSON.stringify(data.googleOAuthSettings))});`,
        ]
      : []),
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('hazardZones', ${sqlVal(JSON.stringify(normalizeHazardZones(data.hazardZones)))});`,
    ...(data.themeSettings
      ? [
          `INSERT INTO app_meta (meta_key, meta_value) VALUES ('themeSettings', ${sqlVal(JSON.stringify(data.themeSettings))});`,
        ]
      : []),
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('reportDispositionResponses', ${sqlVal(JSON.stringify(data.reportDispositionResponses ?? {}))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('chatSessionTargets', ${sqlVal(JSON.stringify(data.chatSessionTargets ?? {}))});`,
    `INSERT INTO app_meta (meta_key, meta_value) VALUES ('faceVerificationSettings', ${sqlVal(JSON.stringify(normalizeFaceVerificationSettings(data.faceVerificationSettings)))});`,
    ``,
    `SET FOREIGN_KEY_CHECKS = 1;`
  );

  return lines.join('\n');
}

function ensureSqliteColumns(sqliteDb: SqliteDatabaseLike) {
  const ensure = (table: string, col: string, alterSql: string) => {
    const cols = sqliteDb.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.some((c) => String(c.name) === col)) {
      sqliteDb.exec(alterSql);
    }
  };
  ensure('users', 'status', `ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'Aktif'`);
  ensure('users', 'face_registered', `ALTER TABLE users ADD COLUMN face_registered INTEGER NOT NULL DEFAULT 0`);
  ensure('users', 'face_sample_url', `ALTER TABLE users ADD COLUMN face_sample_url TEXT`);
  ensure('users', 'face_registered_at', `ALTER TABLE users ADD COLUMN face_registered_at TEXT`);
  ensure('attendance', 'latitude', `ALTER TABLE attendance ADD COLUMN latitude REAL`);
  ensure('attendance', 'longitude', `ALTER TABLE attendance ADD COLUMN longitude REAL`);
  ensure('attendance', 'detected_kelurahan', `ALTER TABLE attendance ADD COLUMN detected_kelurahan TEXT`);
  ensure('attendance', 'distance_km', `ALTER TABLE attendance ADD COLUMN distance_km REAL`);
  ensure('attendance', 'is_dinas_luar', `ALTER TABLE attendance ADD COLUMN is_dinas_luar INTEGER NOT NULL DEFAULT 0`);
  ensure('attendance', 'dinas_luar_lokasi', `ALTER TABLE attendance ADD COLUMN dinas_luar_lokasi TEXT`);
  ensure('attendance', 'dinas_luar_keterangan', `ALTER TABLE attendance ADD COLUMN dinas_luar_keterangan TEXT`);
  ensure('attendance', 'face_verified', `ALTER TABLE attendance ADD COLUMN face_verified INTEGER NOT NULL DEFAULT 0`);
  ensure('reports', 'foto_urls_json', `ALTER TABLE reports ADD COLUMN foto_urls_json TEXT`);
  ensure('reports', 'latitude', `ALTER TABLE reports ADD COLUMN latitude REAL`);
  ensure('reports', 'longitude', `ALTER TABLE reports ADD COLUMN longitude REAL`);
  ensure('reports', 'officer_stage', `ALTER TABLE reports ADD COLUMN officer_stage TEXT`);
  ensure('reports', 'is_spam', `ALTER TABLE reports ADD COLUMN is_spam INTEGER NOT NULL DEFAULT 0`);
  ensure('reports', 'spam_reason', `ALTER TABLE reports ADD COLUMN spam_reason TEXT`);
  ensure('reports', 'escalation_status', `ALTER TABLE reports ADD COLUMN escalation_status TEXT`);
  ensure('reports', 'escalation_reason', `ALTER TABLE reports ADD COLUMN escalation_reason TEXT`);
  ensure(
    'reports',
    'escalation_requested_by',
    `ALTER TABLE reports ADD COLUMN escalation_requested_by TEXT`
  );
  ensure(
    'reports',
    'escalation_requested_at',
    `ALTER TABLE reports ADD COLUMN escalation_requested_at TEXT`
  );
  ensure(
    'reports',
    'escalation_decision_by',
    `ALTER TABLE reports ADD COLUMN escalation_decision_by TEXT`
  );
  ensure(
    'reports',
    'escalation_decision_note',
    `ALTER TABLE reports ADD COLUMN escalation_decision_note TEXT`
  );
  ensure(
    'reports',
    'escalation_decision_at',
    `ALTER TABLE reports ADD COLUMN escalation_decision_at TEXT`
  );
  ensure('schedules', 'tte_json', `ALTER TABLE schedules ADD COLUMN tte_json TEXT`);
  ensure('schedules', 'legend_json', `ALTER TABLE schedules ADD COLUMN legend_json TEXT`);
  ensure('kta_cards', 'tte_json', `ALTER TABLE kta_cards ADD COLUMN tte_json TEXT`);
  ensure('users', 'member_category', `ALTER TABLE users ADD COLUMN member_category TEXT`);
  ensure('users', 'rw', `ALTER TABLE users ADD COLUMN rw TEXT`);
  ensure('users', 'tahun_pengangkatan', `ALTER TABLE users ADD COLUMN tahun_pengangkatan TEXT`);
  ensure('kta_cards', 'member_category', `ALTER TABLE kta_cards ADD COLUMN member_category TEXT`);
  ensure('kta_cards', 'rw', `ALTER TABLE kta_cards ADD COLUMN rw TEXT`);
  ensure('kta_cards', 'tahun_pengangkatan', `ALTER TABLE kta_cards ADD COLUMN tahun_pengangkatan TEXT`);
  ensure('activity_reports', 'foto_urls_json', `ALTER TABLE activity_reports ADD COLUMN foto_urls_json TEXT`);
  ensure('chat_sessions', 'status', `ALTER TABLE chat_sessions ADD COLUMN status TEXT`);
  ensure('chat_sessions', 'accepted_by', `ALTER TABLE chat_sessions ADD COLUMN accepted_by TEXT`);
  ensure('chat_sessions', 'accepted_at', `ALTER TABLE chat_sessions ADD COLUMN accepted_at TEXT`);
  ensure('chat_sessions', 'closed_by', `ALTER TABLE chat_sessions ADD COLUMN closed_by TEXT`);
  ensure('chat_sessions', 'closed_at', `ALTER TABLE chat_sessions ADD COLUMN closed_at TEXT`);
  ensure('chat_messages', 'image_url', `ALTER TABLE chat_messages ADD COLUMN image_url TEXT`);
  ensure('users', 'face_embeddings_json', `ALTER TABLE users ADD COLUMN face_embeddings_json TEXT`);
  ensure('users', 'allow_face_reenroll', `ALTER TABLE users ADD COLUMN allow_face_reenroll INTEGER NOT NULL DEFAULT 0`);
  ensure('users', 'is_p3k', `ALTER TABLE users ADD COLUMN is_p3k INTEGER NOT NULL DEFAULT 0`);
  ensure('attendance', 'is_wfh', `ALTER TABLE attendance ADD COLUMN is_wfh INTEGER NOT NULL DEFAULT 0`);
  ensure('attendance', 'wfh_keterangan', `ALTER TABLE attendance ADD COLUMN wfh_keterangan TEXT`);
  ensure('attendance', 'metode_absen', `ALTER TABLE attendance ADD COLUMN metode_absen TEXT`);
  ensure('attendance', 'foto_bukti', `ALTER TABLE attendance ADD COLUMN foto_bukti TEXT`);
  ensure('attendance', 'skor_kemiripan', `ALTER TABLE attendance ADD COLUMN skor_kemiripan REAL`);
  ensure('attendance', 'skor_liveness', `ALTER TABLE attendance ADD COLUMN skor_liveness REAL`);
  ensure('attendance', 'skor_antispoof', `ALTER TABLE attendance ADD COLUMN skor_antispoof REAL`);
  ensure('attendance', 'metode_absen_pulang', `ALTER TABLE attendance ADD COLUMN metode_absen_pulang TEXT`);
  ensure('attendance', 'foto_bukti_pulang', `ALTER TABLE attendance ADD COLUMN foto_bukti_pulang TEXT`);
  ensure('attendance', 'skor_kemiripan_pulang', `ALTER TABLE attendance ADD COLUMN skor_kemiripan_pulang REAL`);
  ensure('attendance', 'skor_liveness_pulang', `ALTER TABLE attendance ADD COLUMN skor_liveness_pulang REAL`);
  ensure('attendance', 'skor_antispoof_pulang', `ALTER TABLE attendance ADD COLUMN skor_antispoof_pulang REAL`);
}

async function ensureMysqlColumns(pool: Pool) {
  const ensure = async (table: string, col: string, alterSql: string) => {
    const [cols] = await pool.query(`SHOW COLUMNS FROM \`${table}\` LIKE ?`, [col]);
    if (!Array.isArray(cols) || cols.length === 0) {
      await pool.query(alterSql);
    }
  };
  await ensure(
    'users',
    'status',
    `ALTER TABLE users ADD COLUMN status VARCHAR(32) NOT NULL DEFAULT 'Aktif'`
  );
  await ensure('users', 'face_registered', `ALTER TABLE users ADD COLUMN face_registered TINYINT(1) NOT NULL DEFAULT 0`);
  await ensure('users', 'face_sample_url', `ALTER TABLE users ADD COLUMN face_sample_url LONGTEXT NULL`);
  await ensure('users', 'face_registered_at', `ALTER TABLE users ADD COLUMN face_registered_at VARCHAR(40) NULL`);
  await ensure('attendance', 'latitude', `ALTER TABLE attendance ADD COLUMN latitude DOUBLE NULL`);
  await ensure('attendance', 'longitude', `ALTER TABLE attendance ADD COLUMN longitude DOUBLE NULL`);
  await ensure('attendance', 'detected_kelurahan', `ALTER TABLE attendance ADD COLUMN detected_kelurahan VARCHAR(64) NULL`);
  await ensure('attendance', 'distance_km', `ALTER TABLE attendance ADD COLUMN distance_km DOUBLE NULL`);
  await ensure('attendance', 'is_dinas_luar', `ALTER TABLE attendance ADD COLUMN is_dinas_luar TINYINT(1) NOT NULL DEFAULT 0`);
  await ensure('attendance', 'dinas_luar_lokasi', `ALTER TABLE attendance ADD COLUMN dinas_luar_lokasi VARCHAR(255) NULL`);
  await ensure('attendance', 'dinas_luar_keterangan', `ALTER TABLE attendance ADD COLUMN dinas_luar_keterangan TEXT NULL`);
  await ensure('attendance', 'face_verified', `ALTER TABLE attendance ADD COLUMN face_verified TINYINT(1) NOT NULL DEFAULT 0`);
  await ensure('reports', 'foto_urls_json', `ALTER TABLE reports ADD COLUMN foto_urls_json LONGTEXT NULL`);
  await ensure('reports', 'latitude', `ALTER TABLE reports ADD COLUMN latitude DOUBLE NULL`);
  await ensure('reports', 'longitude', `ALTER TABLE reports ADD COLUMN longitude DOUBLE NULL`);
  await ensure(
    'reports',
    'officer_stage',
    `ALTER TABLE reports ADD COLUMN officer_stage VARCHAR(64) NULL`
  );
  await ensure(
    'reports',
    'is_spam',
    `ALTER TABLE reports ADD COLUMN is_spam TINYINT(1) NOT NULL DEFAULT 0`
  );
  await ensure('reports', 'spam_reason', `ALTER TABLE reports ADD COLUMN spam_reason TEXT NULL`);
  await ensure(
    'reports',
    'escalation_status',
    `ALTER TABLE reports ADD COLUMN escalation_status VARCHAR(32) NULL`
  );
  await ensure(
    'reports',
    'escalation_reason',
    `ALTER TABLE reports ADD COLUMN escalation_reason TEXT NULL`
  );
  await ensure(
    'reports',
    'escalation_requested_by',
    `ALTER TABLE reports ADD COLUMN escalation_requested_by VARCHAR(255) NULL`
  );
  await ensure(
    'reports',
    'escalation_requested_at',
    `ALTER TABLE reports ADD COLUMN escalation_requested_at VARCHAR(40) NULL`
  );
  await ensure(
    'reports',
    'escalation_decision_by',
    `ALTER TABLE reports ADD COLUMN escalation_decision_by VARCHAR(255) NULL`
  );
  await ensure(
    'reports',
    'escalation_decision_note',
    `ALTER TABLE reports ADD COLUMN escalation_decision_note TEXT NULL`
  );
  await ensure(
    'reports',
    'escalation_decision_at',
    `ALTER TABLE reports ADD COLUMN escalation_decision_at VARCHAR(40) NULL`
  );
  await ensure('schedules', 'tte_json', `ALTER TABLE schedules ADD COLUMN tte_json LONGTEXT NULL`);
  await ensure('schedules', 'legend_json', `ALTER TABLE schedules ADD COLUMN legend_json LONGTEXT NULL`);
  await ensure('kta_cards', 'tte_json', `ALTER TABLE kta_cards ADD COLUMN tte_json LONGTEXT NULL`);
  await ensure('users', 'member_category', `ALTER TABLE users ADD COLUMN member_category VARCHAR(32) NULL`);
  await ensure('users', 'rw', `ALTER TABLE users ADD COLUMN rw VARCHAR(32) NULL`);
  await ensure('users', 'tahun_pengangkatan', `ALTER TABLE users ADD COLUMN tahun_pengangkatan VARCHAR(16) NULL`);
  await ensure('kta_cards', 'member_category', `ALTER TABLE kta_cards ADD COLUMN member_category VARCHAR(32) NULL`);
  await ensure('kta_cards', 'rw', `ALTER TABLE kta_cards ADD COLUMN rw VARCHAR(32) NULL`);
  await ensure('kta_cards', 'tahun_pengangkatan', `ALTER TABLE kta_cards ADD COLUMN tahun_pengangkatan VARCHAR(16) NULL`);
  await ensure('activity_reports', 'foto_urls_json', `ALTER TABLE activity_reports ADD COLUMN foto_urls_json LONGTEXT NULL`);
  await ensure('chat_sessions', 'status', `ALTER TABLE chat_sessions ADD COLUMN status VARCHAR(32) NULL`);
  await ensure('chat_sessions', 'accepted_by', `ALTER TABLE chat_sessions ADD COLUMN accepted_by VARCHAR(255) NULL`);
  await ensure('chat_sessions', 'accepted_at', `ALTER TABLE chat_sessions ADD COLUMN accepted_at VARCHAR(40) NULL`);
  await ensure('chat_sessions', 'closed_by', `ALTER TABLE chat_sessions ADD COLUMN closed_by VARCHAR(255) NULL`);
  await ensure('chat_sessions', 'closed_at', `ALTER TABLE chat_sessions ADD COLUMN closed_at VARCHAR(40) NULL`);
  await ensure('chat_messages', 'image_url', `ALTER TABLE chat_messages ADD COLUMN image_url LONGTEXT NULL`);
  await ensure('users', 'face_embeddings_json', `ALTER TABLE users ADD COLUMN face_embeddings_json LONGTEXT NULL`);
  await ensure('users', 'allow_face_reenroll', `ALTER TABLE users ADD COLUMN allow_face_reenroll TINYINT(1) NOT NULL DEFAULT 0`);
  await ensure('users', 'is_p3k', `ALTER TABLE users ADD COLUMN is_p3k TINYINT(1) NOT NULL DEFAULT 0`);
  await ensure('attendance', 'is_wfh', `ALTER TABLE attendance ADD COLUMN is_wfh TINYINT(1) NOT NULL DEFAULT 0`);
  await ensure('attendance', 'wfh_keterangan', `ALTER TABLE attendance ADD COLUMN wfh_keterangan TEXT NULL`);
  await ensure('attendance', 'metode_absen', `ALTER TABLE attendance ADD COLUMN metode_absen VARCHAR(16) NULL`);
  await ensure('attendance', 'foto_bukti', `ALTER TABLE attendance ADD COLUMN foto_bukti LONGTEXT NULL`);
  await ensure('attendance', 'skor_kemiripan', `ALTER TABLE attendance ADD COLUMN skor_kemiripan DOUBLE NULL`);
  await ensure('attendance', 'skor_liveness', `ALTER TABLE attendance ADD COLUMN skor_liveness DOUBLE NULL`);
  await ensure('attendance', 'skor_antispoof', `ALTER TABLE attendance ADD COLUMN skor_antispoof DOUBLE NULL`);
  await ensure('attendance', 'metode_absen_pulang', `ALTER TABLE attendance ADD COLUMN metode_absen_pulang VARCHAR(16) NULL`);
  await ensure('attendance', 'foto_bukti_pulang', `ALTER TABLE attendance ADD COLUMN foto_bukti_pulang LONGTEXT NULL`);
  await ensure('attendance', 'skor_kemiripan_pulang', `ALTER TABLE attendance ADD COLUMN skor_kemiripan_pulang DOUBLE NULL`);
  await ensure('attendance', 'skor_liveness_pulang', `ALTER TABLE attendance ADD COLUMN skor_liveness_pulang DOUBLE NULL`);
  await ensure('attendance', 'skor_antispoof_pulang', `ALTER TABLE attendance ADD COLUMN skor_antispoof_pulang DOUBLE NULL`);
}

export class DatabaseManager {
  private dataDir: string;
  private backupDir: string;
  private jsonFile: string;
  private sqliteFile: string;
  private driver: ActiveDbDriver = 'json';
  private sqliteDb: SqliteDatabaseLike | null = null;
  private mysqlPool: Pool | null = null;
  private mysqlDbName = 'simandja_db';
  private mysqlLocation = '';
  private flushQueue: Promise<void> = Promise.resolve();

  constructor(rootDir: string) {
    const customDataDir = sKeepEmpty(process.env.DATA_DIR).trim();
    const customSqlitePath = sKeepEmpty(process.env.SQLITE_DB_PATH).trim();
    this.dataDir = customDataDir ? path.resolve(customDataDir) : path.resolve(rootDir, 'data');
    this.backupDir = path.join(this.dataDir, 'backups');
    this.jsonFile = path.join(this.dataDir, 'simandja-db.json');
    this.sqliteFile = customSqlitePath
      ? path.resolve(customSqlitePath)
      : path.join(this.dataDir, 'simandja.db');
  }

  private parseMysqlConfig(): {
    host: string;
    port: number;
    user: string;
    password: string;
    dbName: string;
    ssl?: { rejectUnauthorized: boolean };
  } {
    const rawUrl = sKeepEmpty(process.env.DATABASE_URL).trim();
    if (rawUrl && /^mysql2?:\/\//i.test(rawUrl)) {
      const parsed = new URL(rawUrl);
      const dbName = decodeURIComponent(parsed.pathname.replace(/^\/+/, '')) || 'simandja_db';
      const sslParam = parsed.searchParams.get('ssl') || parsed.searchParams.get('ssl-mode') || '';
      const useSsl =
        /^(true|1|required|verify_ca|verify_identity)$/i.test(sslParam) ||
        /^true|1$/i.test(sKeepEmpty(process.env.MYSQL_SSL).trim());
      const rejectUnauthorized =
        sKeepEmpty(process.env.MYSQL_SSL_REJECT_UNAUTHORIZED).trim().toLowerCase() !== 'false';
      return {
        host: parsed.hostname || '127.0.0.1',
        port: Number(parsed.port) || 3306,
        user: decodeURIComponent(parsed.username || 'root'),
        password: decodeURIComponent(parsed.password || ''),
        dbName,
        ...(useSsl ? { ssl: { rejectUnauthorized } } : {}),
      };
    }

    const useSsl = /^true|1$/i.test(sKeepEmpty(process.env.MYSQL_SSL).trim());
    const rejectUnauthorized =
      sKeepEmpty(process.env.MYSQL_SSL_REJECT_UNAUTHORIZED).trim().toLowerCase() !== 'false';
    return {
      host: sKeepEmpty(process.env.MYSQL_HOST).trim() || '127.0.0.1',
      port: Number(process.env.MYSQL_PORT) || 3306,
      user: sKeepEmpty(process.env.MYSQL_USER).trim() || 'root',
      password: sKeepEmpty(process.env.MYSQL_PASSWORD),
      dbName: sKeepEmpty(process.env.MYSQL_DATABASE).trim() || 'simandja_db',
      ...(useSsl ? { ssl: { rejectUnauthorized } } : {}),
    };
  }

  private writeBackupSnapshot(data: DatabaseSchema) {
    try {
      if (!fs.existsSync(this.backupDir)) {
        fs.mkdirSync(this.backupDir, { recursive: true });
      }
      const safeSnapshot: DatabaseSchema = {
        ...data,
        sessions: [],
      };
      const target = path.join(this.backupDir, 'simandja-backup-latest.json');
      const tmp = `${target}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(safeSnapshot, null, 2), 'utf8');
      fs.renameSync(tmp, target);
    } catch {
      // Non-fatal backup error
    }
  }

  async init(
    createSeed: () => DatabaseSchema,
    migrateSchema: (raw: DatabaseSchema) => DatabaseSchema
  ): Promise<DatabaseSchema> {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
    const sqliteParent = path.dirname(this.sqliteFile);
    if (!fs.existsSync(sqliteParent)) {
      fs.mkdirSync(sqliteParent, { recursive: true });
    }

    const requestedDriver = sKeepEmpty(process.env.DB_DRIVER).trim().toLowerCase();
    const hasMysqlUrl = /^mysql2?:\/\//i.test(sKeepEmpty(process.env.DATABASE_URL).trim());
    const hasMysqlHost = Boolean(sKeepEmpty(process.env.MYSQL_HOST).trim());
    const useMysql =
      requestedDriver === 'mysql' || (requestedDriver === '' && (hasMysqlHost || hasMysqlUrl));

    if (useMysql) {
      try {
        const mysqlMod = await import('mysql2/promise');
        const { host, port, user, password, dbName, ssl } = this.parseMysqlConfig();

        if (!/^[a-zA-Z0-9_-]{1,64}$/.test(dbName)) {
          throw new Error(`Nama database MySQL tidak valid: ${dbName}`);
        }

        try {
          const bootstrapConn = await mysqlMod.createConnection({
            host,
            port,
            user,
            password,
            ...(ssl ? { ssl } : {}),
          });
          await bootstrapConn.query(
            `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
          );
          await bootstrapConn.end();
        } catch {
          // Managed hosting often pre-creates the database and restricts CREATE DATABASE privilege
        }

        const pool = mysqlMod.createPool({
          host,
          port,
          user,
          password,
          database: dbName,
          waitForConnections: true,
          connectionLimit: 10,
          charset: 'utf8mb4',
          ...(ssl ? { ssl } : {}),
        });

        for (const ddl of MYSQL_TABLES_DDL) {
          await pool.query(ddl);
        }
        await ensureMysqlColumns(pool);

        this.mysqlPool = pool;
        this.mysqlDbName = dbName;
        this.mysqlLocation = `${host}:${port}/${dbName}`;
        this.driver = 'mysql';

        const [countRows] = await pool.query('SELECT COUNT(*) AS cnt FROM users');
        const existingCount = Number((countRows as Array<{ cnt: number }>)[0]?.cnt || 0);

        if (existingCount > 0) {
          const loaded = migrateSchema(await readMysqlSchemaData(pool));
          this.writeBackupSnapshot(loaded);
          console.log(`[Database] Terhubung permanen ke MySQL/MariaDB (${this.mysqlLocation})`);
          return loaded;
        }

        // Import from SQLite or JSON if migrating to MySQL for the first time
        const initial = await this.loadFallbackSeedOrImport(createSeed, migrateSchema);
        const conn = await pool.getConnection();
        try {
          await writeMysqlSchemaData(conn, initial);
        } finally {
          conn.release();
        }
        console.log(`[Database] MySQL siap & data awal dimigrasi ke ${this.mysqlLocation}`);
        return initial;
      } catch (err) {
        console.error(
          '[Database] Gagal terhubung ke MySQL, beralih ke database SQLite lokal:',
          err instanceof Error ? err.message : err
        );
      }
    }

    if (requestedDriver !== 'json') {
      try {
        const sqliteMod = await import('node:sqlite');
        const sqliteDb = new sqliteMod.DatabaseSync(this.sqliteFile) as unknown as SqliteDatabaseLike;
        sqliteDb.exec('PRAGMA journal_mode = WAL;');
        sqliteDb.exec('PRAGMA synchronous = NORMAL;');
        sqliteDb.exec('PRAGMA busy_timeout = 15000;');
        sqliteDb.exec('PRAGMA temp_store = MEMORY;');
        sqliteDb.exec('PRAGMA cache_size = -16000;');
        sqliteDb.exec(SQLITE_SCHEMA_SQL);
        ensureSqliteColumns(sqliteDb);

        this.sqliteDb = sqliteDb;
        this.driver = 'sqlite';

        const row = sqliteDb.prepare('SELECT COUNT(*) AS cnt FROM users').get();
        const existingCount = Number(row?.cnt || 0);
        if (existingCount > 0) {
          const rawLoaded = readSqliteSchemaData(sqliteDb);
          this.seedSqliteSignatures(rawLoaded);
          const loaded = migrateSchema(rawLoaded);
          this.writeBackupSnapshot(loaded);
          this.registerShutdownHooks();
          console.log(`[Database] Aktif permanen menggunakan SQLite (${this.sqliteFile})`);
          return loaded;
        }

        const initial = await this.loadFallbackSeedOrImport(createSeed, migrateSchema);
        writeSqliteSchemaData(sqliteDb, initial, this.sqliteTableSignatures);
        this.writeBackupSnapshot(initial);
        this.registerShutdownHooks();
        console.log(`[Database] SQLite permanen diinisialisasi di ${this.sqliteFile}`);
        return initial;
      } catch (err) {
        console.warn(
          '[Database] SQLite tidak tersedia pada runtime ini, menggunakan JSON lokal:',
          err instanceof Error ? err.message : err
        );
      }
    }

    this.driver = 'json';
    const initial = await this.loadFallbackSeedOrImport(createSeed, migrateSchema);
    fs.writeFileSync(this.jsonFile, JSON.stringify(initial, null, 2), 'utf8');
    console.log(`[Database] Aktif menggunakan JSON lokal (${this.jsonFile})`);
    return initial;
  }

  private async loadFallbackSeedOrImport(
    createSeed: () => DatabaseSchema,
    migrateSchema: (raw: DatabaseSchema) => DatabaseSchema
  ): Promise<DatabaseSchema> {
    if (fs.existsSync(this.sqliteFile) && this.driver !== 'sqlite') {
      try {
        const sqliteMod = await import('node:sqlite');
        const tmpDb = new sqliteMod.DatabaseSync(this.sqliteFile) as unknown as SqliteDatabaseLike;
        const row = tmpDb.prepare('SELECT COUNT(*) AS cnt FROM users').get();
        if (Number(row?.cnt || 0) > 0) {
          return migrateSchema(readSqliteSchemaData(tmpDb));
        }
      } catch {
        // ignore and try JSON
      }
    }

    if (fs.existsSync(this.jsonFile)) {
      try {
        const raw = fs.readFileSync(this.jsonFile, 'utf8');
        const parsed = JSON.parse(raw) as DatabaseSchema;
        if (Array.isArray(parsed.users) && parsed.users.length > 0) {
          return migrateSchema(parsed);
        }
      } catch {
        // fallback to fresh seed
      }
    }

    return createSeed();
  }

  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingSqliteData: DatabaseSchema | null = null;
  private sqliteTableSignatures = new Map<string, string>();
  private shutdownHookRegistered = false;

  private seedSqliteSignatures(data: DatabaseSchema) {
    this.sqliteTableSignatures.clear();
    for (const [key, sig] of Object.entries(computeTableSignatures(data))) {
      this.sqliteTableSignatures.set(key, sig);
    }
  }

  private registerShutdownHooks() {
    if (this.shutdownHookRegistered) return;
    this.shutdownHookRegistered = true;
    const flushSync = () => {
      if (this.saveTimer) {
        clearTimeout(this.saveTimer);
        this.saveTimer = null;
      }
      if (this.sqliteDb) {
        if (this.pendingSqliteData) {
          const target = this.pendingSqliteData;
          this.pendingSqliteData = null;
          try {
            this.writeSqliteWithRetry(this.sqliteDb, target);
          } catch {
            // ignore on shutdown
          }
        }
        try {
          this.sqliteDb.exec('PRAGMA wal_checkpoint(TRUNCATE);');
        } catch {
          // ignore checkpoint error on shutdown
        }
      }
    };
    process.once('beforeExit', flushSync);
    process.once('SIGINT', () => {
      flushSync();
      process.exit(0);
    });
    process.once('SIGTERM', () => {
      flushSync();
      process.exit(0);
    });
  }

  private writeSqliteWithRetry(sqliteDb: SqliteDatabaseLike, data: DatabaseSchema) {
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        writeSqliteSchemaData(sqliteDb, data, this.sqliteTableSignatures);
        return;
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (!/SQLITE_BUSY|database is locked/i.test(msg)) {
          throw err;
        }
      }
    }
    if (lastErr) {
      console.error('[Database] Gagal menyimpan SQLite setelah beberapa percobaan:', lastErr);
    }
  }

  save(data: DatabaseSchema) {
    if (this.driver === 'mysql' && this.mysqlPool) {
      const snapshot: DatabaseSchema = structuredClone(data);
      const pool = this.mysqlPool;
      this.flushQueue = this.flushQueue
        .then(async () => {
          const conn = await pool.getConnection();
          try {
            await writeMysqlSchemaData(conn, snapshot);
          } finally {
            conn.release();
          }
        })
        .catch((err) => {
          console.error('[Database] Gagal menyimpan perubahan ke MySQL:', err);
        });
      return;
    }

    if (this.driver === 'sqlite' && this.sqliteDb) {
      // Dirty-table-only write with safe retry/coalescing under concurrent bursts
      try {
        this.writeSqliteWithRetry(this.sqliteDb, data);
      } catch (err) {
        console.error('[Database] Kesalahan penyimpanan SQLite, menjadwalkan ulang:', err);
        this.pendingSqliteData = data;
        if (!this.saveTimer) {
          this.saveTimer = setTimeout(() => {
            this.saveTimer = null;
            if (this.sqliteDb && this.pendingSqliteData) {
              const target = this.pendingSqliteData;
              this.pendingSqliteData = null;
              try {
                this.writeSqliteWithRetry(this.sqliteDb, target);
              } catch (retryErr) {
                console.error('[Database] Retry penyimpanan SQLite gagal:', retryErr);
              }
            }
          }, 120);
        }
      }
      return;
    }

    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
    const tmpFile = `${this.jsonFile}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpFile, this.jsonFile);
  }

  saveSchedule(data: DatabaseSchema, schedule: UnitShiftSchedule) {
    if (this.driver === 'sqlite' && this.sqliteDb) {
      try {
        const stmt = this.sqliteDb.prepare(
          `INSERT OR REPLACE INTO schedules (
            id, unit_tugas, year, month, title, note, signatory_title, signatory_name, signatory_nip,
            tte_json, legend_json, members_json, source_type, updated_by, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        stmt.run(
          schedule.id,
          schedule.unitTugas,
          schedule.year,
          schedule.month,
          schedule.title,
          s(schedule.note),
          s(schedule.signatoryTitle),
          s(schedule.signatoryName),
          s(schedule.signatoryNip),
          schedule.tte && schedule.tte.enabled ? JSON.stringify(schedule.tte) : null,
          schedule.shiftLegend && Object.keys(schedule.shiftLegend).length > 0
            ? JSON.stringify(schedule.shiftLegend)
            : null,
          JSON.stringify(schedule.members || []),
          s(schedule.sourceType),
          s(schedule.updatedBy),
          schedule.updatedAt
        );
        this.sqliteTableSignatures.set('schedules', JSON.stringify(data.schedules || []));
        return;
      } catch (err) {
        console.error('[Database] Fast upsert schedules gagal, fallback save penuh:', err);
      }
    }
    this.save(data);
  }

  async flushPending(): Promise<void> {
    if (this.saveTimer && this.sqliteDb && this.pendingSqliteData) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
      const target = this.pendingSqliteData;
      this.pendingSqliteData = null;
      this.writeSqliteWithRetry(this.sqliteDb, target);
    }
    await this.flushQueue;
  }

  checkpointWalPassive() {
    if (this.driver === 'sqlite' && this.sqliteDb) {
      try {
        this.sqliteDb.exec('PRAGMA wal_checkpoint(PASSIVE);');
      } catch {
        // Non-fatal passive checkpoint error
      }
    }
  }

  getStatus(data: DatabaseSchema): DatabaseStatusInfo {
    const labelMap: Record<ActiveDbDriver, string> = {
      mysql: 'MySQL / MariaDB (Permanen)',
      sqlite: 'SQLite Database WAL (Permanen)',
      json: 'JSON File Store (Fallback)',
    };
    const locationMap: Record<ActiveDbDriver, string> = {
      mysql: this.mysqlLocation || '127.0.0.1:3306/simandja_db',
      sqlite: path.relative(process.cwd(), this.sqliteFile) || this.sqliteFile,
      json: path.relative(process.cwd(), this.jsonFile) || this.jsonFile,
    };

    return {
      driver: this.driver,
      label: labelMap[this.driver],
      location: locationMap[this.driver],
      tables: {
        users: data.users.length,
        reports: data.reports.length,
        attendance: data.attendance.length,
        activityReports: data.activityReports.length,
        leaveRequests: data.leaveRequests.length,
        patrolReports: (data.patrolReports || []).length,
        emergencyAlerts: (data.emergencyAlerts || []).length,
        ktaCards: (data.ktaCards || []).length,
        specialAnnouncements: (data.specialAnnouncements || []).length,
        posts: data.posts.length,
        postComments: (data.postComments || []).length,
        chatSessions: data.chatSessions.length,
        chatMessages: data.chatMessages.length,
        notifications: data.notifications.length,
        sessions: data.sessions.length,
      },
    };
  }

  getMysqlDatabaseName(): string {
    return this.mysqlDbName;
  }
}
