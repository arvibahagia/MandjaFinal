export type Kelurahan = 'Jatihandap' | 'Pasir Impun' | 'Sindangjaya' | 'Karangpamulang';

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

export type UnitAbsensi = 'Satgas Linmas Kecamatan' | Kelurahan;

export type MemberCategory = 'satgas' | 'satlinmas' | 'linmas_rw';

export const KODE_WILAYAH_KECAMATAN = '32.73.30';

export const KODE_WILAYAH_KELURAHAN: Record<Kelurahan, string> = {
  Jatihandap: '32.73.30.1001',
  Karangpamulang: '32.73.30.1002',
  'Pasir Impun': '32.73.30.1003',
  Sindangjaya: '32.73.30.1004',
};

export function getKodeWilayah(kelurahan?: Kelurahan | '', unitTugas?: UnitAbsensi): string {
  if (kelurahan && kelurahan in KODE_WILAYAH_KELURAHAN) {
    return KODE_WILAYAH_KELURAHAN[kelurahan as Kelurahan];
  }
  if (unitTugas && unitTugas !== 'Satgas Linmas Kecamatan' && unitTugas in KODE_WILAYAH_KELURAHAN) {
    return KODE_WILAYAH_KELURAHAN[unitTugas as Kelurahan];
  }
  return KODE_WILAYAH_KECAMATAN;
}

export function isLinmasRwMember(
  user?: { role?: UserRole; memberCategory?: MemberCategory } | null
): boolean {
  return Boolean(user && user.role === 'anggota' && user.memberCategory === 'linmas_rw');
}

export function getMemberCategoryLabel(params: {
  memberCategory?: MemberCategory;
  unitTugas?: UnitAbsensi;
  kelurahan?: Kelurahan;
  rw?: string;
}): string {
  if (params.memberCategory === 'linmas_rw') {
    const rwStr = params.rw ? ` RW ${params.rw.replace(/^RW\s*/i, '')}` : ' RW';
    const kelStr = params.kelurahan ? ` Kel. ${params.kelurahan}` : '';
    return `Linmas${rwStr}${kelStr}`;
  }
  if (params.unitTugas === 'Satgas Linmas Kecamatan') {
    return 'Satgas Linmas Kecamatan Mandalajati';
  }
  const kel = params.unitTugas || params.kelurahan;
  return kel ? `Satlinmas Kel. ${kel}` : 'Satgas Linmas Kecamatan';
}

export const KELURAHAN_LIST: Kelurahan[] = [
  'Jatihandap',
  'Pasir Impun',
  'Sindangjaya',
  'Karangpamulang',
];

export const UNIT_ABSENSI_LIST: UnitAbsensi[] = [
  'Satgas Linmas Kecamatan',
  'Jatihandap',
  'Pasir Impun',
  'Sindangjaya',
  'Karangpamulang',
];

export const URGENSI_LIST: Urgensi[] = ['Darurat', 'Tinggi', 'Sedang', 'Rendah'];

export const TAHAPAN_TRANSPARANSI: TahapLaporan[] = [
  'Tulis Laporan',
  'Proses Verifikasi',
  'Tindak Lanjut',
  'Beri Tanggapan',
  'Selesai',
];

export function getTahapOrder(tahap: TahapLaporan): number {
  return TAHAPAN_TRANSPARANSI.indexOf(tahap);
}

export function canTransitionTahap(from: TahapLaporan, to: TahapLaporan): boolean {
  const fromIdx = getTahapOrder(from);
  const toIdx = getTahapOrder(to);
  return fromIdx !== -1 && toIdx !== -1 && toIdx >= fromIdx;
}

export const JENIS_LAPORAN_LIST: string[] = [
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

export const POLA_JADWAL_PIKET: ('PAGI' | 'MALAM' | 'LIBUR')[] = [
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
  month: number; // 1..12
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

export type AnnouncementTargetScope = 'semua' | 'satgas' | 'satlinmas' | 'kelurahan';

export const ANNOUNCEMENT_CATEGORY_LIST = [
  'Acara & Kegiatan',
  'Daftar Ulang / Lamaran Tahunan',
  'Jadwal Rapat & Briefing',
  'Instruksi & Pengumuman Khusus',
  'Lainnya',
] as const;

export type AnnouncementCategory = (typeof ANNOUNCEMENT_CATEGORY_LIST)[number];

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

export interface InternalChatParticipant {
  id: string;
  namaLengkap: string;
  username: string;
  role: UserRole;
  kelurahan?: Kelurahan;
  unitTugas?: UnitAbsensi;
  avatarUrl?: string;
  online: boolean;
  unreadCount: number;
  lastMessageAt?: string;
  lastMessagePreview?: string;
  threadStatus: InternalChatThreadStatus;
  endedAt?: string;
  endedByName?: string;
}

export interface InternalChatGroupInfo {
  channelKey: string;
  name: string;
  description: string;
  groupScope?: 'semuanya' | 'kecamatan' | 'kelurahan';
  kelurahan?: Kelurahan;
  memberCount: number;
  onlineCount: number;
  unreadCount: number;
  lastMessageAt?: string;
  lastMessagePreview?: string;
  lastSenderName?: string;
  members: Array<{
    id: string;
    namaLengkap: string;
    role: UserRole;
    kelurahan?: Kelurahan;
    avatarUrl?: string;
    online: boolean;
  }>;
}

export type EventDutyType = 'Acara Besar' | 'Acara';
export type EventTargetScope = 'semua' | 'kecamatan' | 'kelurahan' | 'perorangan';
export type EventStatus = 'Aktif' | 'Selesai' | 'Dibatalkan';

export interface AnggotaDutyStatus {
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

export interface PublicUser {
  id: string;
  username: string;
  namaLengkap: string;
  email: string;
  noHp?: string;
  nik?: string;
  role: UserRole;
  memberCategory?: MemberCategory;
  kelurahan?: Kelurahan;
  rw?: string;
  unitTugas?: UnitAbsensi;
  tahunPengangkatan?: string;
  avatarUrl?: string;
  emailVerified: boolean;
  status?: AccountStatus;
  googleLinked?: boolean;
  dutyStatus?: AnggotaDutyStatus;
  activeSessionCount?: number;
  faceRegistered?: boolean;
  deviceLockEnabled?: boolean;
  allowDeviceChange?: boolean;
  registeredDeviceCount?: number;
  faceSampleCount?: number;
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

export type DispositionDecisionStatus = 'Menunggu' | 'Diterima' | 'Ditolak';
export type DispositionRejectionApprovalStatus = 'Menunggu' | 'Disetujui' | 'Ditolak';

export interface DispositionResponse {
  userId: string;
  userName: string;
  status: DispositionDecisionStatus;
  reason?: string;
  respondedAt: string;
  isKelurahanMember?: boolean;
  memberKelurahan?: string;
  approvalStatus?: DispositionRejectionApprovalStatus;
  approvedBy?: string;
  approvedAt?: string;
  approvalNote?: string;
}

export interface Report {
  id: string;
  ticketNumber: string;
  userId: string;
  namaPelapor: string;
  isAnonim: boolean;
  whatsappNumber?: string;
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
  dispositionResponses?: Record<string, DispositionResponse>;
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
  commentCount?: number;
}

export interface PostComment {
  id: string;
  postId: string;
  authorName: string;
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

export interface ChatSessionSummary {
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
  targetType?: 'kecamatan' | 'kelurahan';
  targetKelurahan?: Kelurahan;
  handlerRole?: 'cs' | 'super_admin' | 'admin_kelurahan';
  handlerUserId?: string;
  handlerName?: string;
  handlerKelurahan?: Kelurahan;
  handledAt?: string;
  transferredFromRole?: 'cs' | 'super_admin' | 'admin_kelurahan';
  transferredFromName?: string;
  transferredAt?: string;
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

export const JENIS_KEGIATAN_LIST = [
  'Monitoring PKL',
  'Penertiban PKL',
  'Monitoring Pasar',
  'Penertiban Sepanduk',
  'Lainnya',
] as const;

export type JenisKegiatan = (typeof JENIS_KEGIATAN_LIST)[number];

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

export const JENIS_IZIN_LIST = ['Izin Sakit', 'Izin Cuti', 'Izin Lainnya'] as const;

export type JenisIzin = (typeof JENIS_IZIN_LIST)[number];
export type StatusIzin = 'Menunggu Persetujuan' | 'Disetujui' | 'Ditolak';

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

export interface ReportStats {
  total: number;
  selesai: number;
  diproses: number;
  darurat: number;
  byKelurahan: { kelurahan: Kelurahan; count: number; percentage: number }[];
  byJenis: { jenis: string; count: number; percentage: number }[];
  byTahap: { tahap: TahapLaporan; count: number }[];
  byUrgensi: { urgensi: Urgensi; count: number }[];
  satisfaction?: {
    avgRating: number;
    totalReviews: number;
    distribution: { star: number; count: number; percentage: number }[];
  };
}

export interface TelegramNotificationSettings {
  enabled: boolean;
  chatId: string;
  notifyAllReports: boolean;
  notifyDisposisi: boolean;
  notifySlaEscalation: boolean;
  notifyAttendance?: boolean;
  notifyReviews?: boolean;
  notifyDailyRecap?: boolean;
  webhookEnabled?: boolean;
  hasBotToken?: boolean;
  tokenLast4?: string;
  source?: 'vault' | 'env' | 'none';
  updatedAt?: string;
  updatedBy?: string;
}

export interface MaintenanceConfig {
  enabled: boolean;
  title: string;
  message: string;
  estimatedEnd?: string;
  updatedAt?: string;
  updatedBy?: string;
}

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

export interface ApiKeyEntryMeta {
  name: string;
  label: string;
  description: string;
  hasValue: boolean;
  source: 'dashboard' | 'env' | 'none';
  maskedPreview: string;
  isPreset: boolean;
  updatedAt?: string;
  updatedBy?: string;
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

export type SlaState = 'ok' | 'warning' | 'overdue' | 'completed';

export interface ReportSlaInfo {
  state: SlaState;
  targetMinutes: number;
  elapsedMinutes: number;
  remainingMinutes: number;
  label: string;
  shortLabel: string;
}

export interface SpecialEventAssignment {
  id: string;
  title: string;
  eventType: EventDutyType;
  targetScope: EventTargetScope;
  targetKelurahan?: Kelurahan;
  targetUserIds?: string[];
  tanggal: string; // YYYY-MM-DD (WIB)
  startTime: string; // HH:MM (WIB)
  endTime: string; // HH:MM (WIB)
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
  tanggal: string; // YYYY-MM-DD (WIB)
  waktuMasuk: string; // ISO
  waktuKeluar?: string; // ISO
  jamMasukWib: string; // HH:MM
  jamKeluarWib?: string; // HH:MM
  ketepatan: 'Tepat Waktu' | 'Telat';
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
  autoClockOutDisabled?: boolean;
  status: 'Hadir' | 'Selesai';
}

export interface SpecialEventWithStats extends SpecialEventAssignment {
  targetCount: number;
  attendedCount: number;
  completedCount: number;
  targetUsersPreview?: Array<{
    id: string;
    namaLengkap: string;
    unitTugas?: UnitAbsensi;
    kelurahan?: Kelurahan;
  }>;
  attendances?: SpecialEventAttendance[];
  myAttendance?: SpecialEventAttendance | null;
}

export type CorrectionStatus = 'Menunggu' | 'Disetujui' | 'Ditolak';

export interface AttendanceCorrectionRequest {
  id: string;
  userId: string;
  namaAnggota: string;
  unitTugas: UnitAbsensi;
  kelurahan?: Kelurahan;
  attendanceId?: string;
  tanggal: string; // YYYY-MM-DD
  shift: 'Pagi' | 'Malam' | 'Non Shift';
  jamMasukBaru?: string; // HH:MM
  jamKeluarBaru?: string; // HH:MM
  alasan: string;
  buktiUrl?: string;
  status: CorrectionStatus;
  catatanAdmin?: string;
  reviewedById?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  createdAt: string;
}

export type ShiftSwapStatus = 'Menunggu Rekan' | 'Menunggu Admin' | 'Disetujui' | 'Ditolak';

export interface ShiftSwapRequest {
  id: string;
  requesterId: string;
  requesterName: string;
  targetUserId: string;
  targetUserName: string;
  unitTugas: UnitAbsensi;
  kelurahan?: Kelurahan;
  tanggal: string; // YYYY-MM-DD
  requesterShift?: string;
  targetShift?: string;
  alasan: string;
  status: ShiftSwapStatus;
  peerRespondedAt?: string;
  adminNote?: string;
  reviewedById?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface ChatQuickReply {
  id: string;
  title: string;
  message: string;
  category?: string;
  createdAt: string;
  createdBy?: string;
}

export interface PatrolCheckpoint {
  id: string;
  code: string;
  name: string;
  lokasi: string;
  unitScope: UnitAbsensi;
  kelurahan?: Kelurahan;
  description?: string;
  active: boolean;
  lastRotatedAt?: string;
  createdAt: string;
  createdBy?: string;
}

export interface PatrolLog {
  id: string;
  checkpointId: string;
  checkpointCode: string;
  checkpointName: string;
  scanCode?: string;
  userId: string;
  namaAnggota: string;
  unitTugas: UnitAbsensi;
  kelurahan?: Kelurahan;
  tanggal: string;
  waktuWib: string;
  catatan?: string;
  fotoUrl?: string;
  latitude?: number;
  longitude?: number;
  createdAt: string;
}

export type InventoryCondition = 'Baik' | 'Perlu Servis' | 'Rusak';

export interface InventoryLoan {
  id: string;
  borrowerName: string;
  quantity: number;
  borrowedAt: string;
  returnedAt?: string;
  notes?: string;
  recordedBy?: string;
}

export interface InventoryItem {
  id: string;
  code: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  condition: InventoryCondition;
  unitScope: UnitAbsensi;
  kelurahan?: Kelurahan;
  holderName?: string;
  notes?: string;
  loans?: InventoryLoan[];
  updatedAt: string;
  updatedBy?: string;
}

export interface MemberKpiRow {
  userId: string;
  namaLengkap: string;
  unitTugas: UnitAbsensi;
  kelurahan?: Kelurahan;
  totalHadir: number;
  tepatWaktu: number;
  telat: number;
  punctualityPct: number;
  totalKegiatan: number;
  kegiatanTerpantau: number;
  totalIzinDisetujui: number;
  totalPatroli: number;
  skorKinerja: number;
}
