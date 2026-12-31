import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  BadgeCheck,
  Bell,
  CalendarClock,
  CalendarDays,
  CalendarOff,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Compass,
  Edit3,
  FileText,
  ImageIcon,
  Layers,
  Lock,
  LogOut,
  MapPin,
  Megaphone,
  MessageSquare,
  Navigation,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Timer,
  Trash2,
  Wifi,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import { AnggotaEventDutyCard } from '../components/AnggotaEventDutyCard';
import { AttendanceWorkspace } from '../components/AttendanceWorkspace';
import {
  DashboardMenuDropdown,
  DashboardSidebarMenu,
  type DashboardMenuGroup,
} from '../components/DashboardMenuDropdown';
import { markSessionGeoGranted } from '../components/DevicePermissionsCard';
import {
  DutyStatusBadge,
  resolveDutyBadgeFromStatus,
  type DutyBadgeDescriptor,
} from '../components/DutyStatusBadge';
import { InternalChatPanel } from '../components/InternalChatPanel';
import OperationalToolsPanel from '../components/OperationalToolsPanel';
import { KtaCardModal } from '../components/KtaCardModal';
import { useConfirm } from '../components/ConfirmProvider';
import { ModalPortal } from '../components/ModalPortal';
import { useAuth } from '../context/AuthContext';
import { apiFetch, compressImageFile, formatDateIndo, getDashboardRouteForRole } from '../lib/api';
import { isSameScheduleMemberName } from '../lib/kecamatanSchedule';
import { isRunningInIframe } from '../lib/notifications';
import { usePublicSiteConfig } from '../lib/siteConfig';
import { computeReportSla } from '../lib/sla';
import {
  OfflineDraftItem,
  enqueueOfflineDraft,
  isNetworkOfflineError,
  listOfflineDrafts,
  removeOfflineDraft,
  syncOfflineDrafts,
  useOnlineStatus,
} from '../lib/offlineQueue';
import {
  ActivityReport,
  AnggotaDutyStatus,
  getKodeWilayah,
  isLinmasRwMember,
  JENIS_IZIN_LIST,
  JENIS_KEGIATAN_LIST,
  JenisIzin,
  KELURAHAN_LIST,
  Kelurahan,
  KtaCard,
  LeaveRequest,
  OfficerStage,
  PatrolReport,
  Report,
  SpecialAnnouncement,
  TAHAPAN_TRANSPARANSI,
  TahapLaporan,
  UNIT_ABSENSI_LIST,
  UnitAbsensi,
  UnitShiftSchedule,
  URGENSI_LIST,
} from '../types';

const PATROL_KATEGORI_LIST = [
  'Infrastruktur Rusak',
  'Pohon Tumbang / Rawan',
  'Lampu Jalan Padam',
  'Saluran Air Tersumbat',
  'Gangguan Kamtibmas',
  'Potensi Bencana',
  'Lainnya',
];

const OFFICER_STAGE_STEPS: { stage: OfficerStage; title: string; subtitle: string }[] = [
  { stage: 'Menuju Lokasi', title: '1. Menuju Lokasi', subtitle: 'Sedang dalam perjalanan' },
  { stage: 'Sedang Ditangani', title: '2. Sedang Ditangani', subtitle: 'Penanganan di lokasi' },
  { stage: 'Selesai', title: '3. Selesai', subtitle: 'Kejadian tuntas ditangani' },
];

function getTodayWibDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function getCurrentWibDateParts(): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const pick = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
  return {
    year: pick('year') || 2026,
    month: pick('month') || 1,
    day: pick('day') || 1,
    hour: pick('hour') % 24,
    minute: pick('minute') % 60,
  };
}

export function AnggotaDashboardPage() {
  const {
    user,
    token,
    loading,
    refreshUser,
    subscribeWsEvent,
    notifPermission,
    inAppNotifActive,
    enableDeviceNotifications,
    enableInAppNotifications,
    emergencyAlerts,
    showAuthToast,
    notifications,
    markNotificationsReadBy,
    logout,
  } = useAuth();
  const navigate = useNavigate();
  const { siteConfig } = usePublicSiteConfig();
  const jenisKegiatanOptions =
    Array.isArray(siteConfig.jenisKegiatanList) && siteConfig.jenisKegiatanList.length > 0
      ? siteConfig.jenisKegiatanList
      : JENIS_KEGIATAN_LIST;
  const handleLogoutAnggota = async () => {
    const ok = await confirmAction({
      title: 'Konfirmasi Keluar',
      message: 'Apakah kamu yakin ingin keluar?',
      confirmLabel: 'Ya, Keluar',
      cancelLabel: 'Batal',
      variant: 'danger',
    });
    if (!ok) return;
    await logout();
    navigate('/masuk');
  };
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const navState = location.state as {
    focusReportId?: string;
    focusTab?: string;
    focusItemId?: string;
    focusChannel?: 'group' | 'direct';
    focusPeerName?: string;
    navNonce?: number;
  } | null;
  const focusReportId = navState?.focusReportId || searchParams.get('reportId') || undefined;
  const focusTab = navState?.focusTab || searchParams.get('tab') || undefined;
  const rawFocusChannel = navState?.focusChannel || searchParams.get('channel') || undefined;
  const focusChannel: 'group' | 'direct' | undefined =
    rawFocusChannel === 'group' || rawFocusChannel === 'direct' ? rawFocusChannel : undefined;
  const focusPeerName = navState?.focusPeerName || searchParams.get('peerName') || undefined;
  const navNonce = navState?.navNonce;
  const initialTab = searchParams.get('tab');
  const [activeMode, setActiveMode] = useState<
    | 'pengaduan'
    | 'arsip'
    | 'absensi'
    | 'kegiatan'
    | 'patroli'
    | 'izin'
    | 'info_khusus'
    | 'chat_pimpinan'
    | 'operasional'
  >(
    initialTab === 'arsip'
      ? 'arsip'
      : initialTab === 'absensi'
        ? 'absensi'
        : initialTab === 'izin'
          ? 'izin'
          : initialTab === 'kegiatan'
            ? 'kegiatan'
            : initialTab === 'patroli'
              ? 'patroli'
              : initialTab === 'info_khusus'
                ? 'info_khusus'
                : initialTab === 'chat_pimpinan'
                  ? 'chat_pimpinan'
                  : 'pengaduan'
  );

  const isOnline = useOnlineStatus();
  const confirmAction = useConfirm();
  const [offlineDrafts, setOfflineDrafts] = useState<OfflineDraftItem[]>([]);
  const [syncingDrafts, setSyncingDrafts] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');

  // Dispatch reports state
  const [reports, setReports] = useState<Report[]>([]);
  const [dutyStatus, setDutyStatus] = useState<AnggotaDutyStatus | null>(null);
  const [schedules, setSchedules] = useState<UnitShiftSchedule[]>([]);
  const [schedulesLoaded, setSchedulesLoaded] = useState(false);
  const [wibClock, setWibClock] = useState(() => getCurrentWibDateParts());
  const [searchQuery, setSearchQuery] = useState('');
  const [filterUrgensi, setFilterUrgensi] = useState('Semua');
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [tahap, setTahap] = useState<TahapLaporan>('Tindak Lanjut');
  const [catatan, setCatatan] = useState('');
  const [fotoUrl, setFotoUrl] = useState('');
  const [reportPhotoPreview, setReportPhotoPreview] = useState<{ src: string; caption: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [stageUpdating, setStageUpdating] = useState<OfficerStage | null>(null);
  const [dispositionActionLoading, setDispositionActionLoading] = useState(false);
  const [onlyPendingConfirm, setOnlyPendingConfirm] = useState(false);
  const [showRejectDisposisiForm, setShowRejectDisposisiForm] = useState(false);
  const [rejectDisposisiReason, setRejectDisposisiReason] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Auto-generated KTA state & self-edit Nomor KTA / Tahun Pengangkatan
  const [myKta, setMyKta] = useState<KtaCard | null>(null);
  const [ktaOpen, setKtaOpen] = useState(false);
  const [ktaEditOpen, setKtaEditOpen] = useState(false);
  const [editNomorKta, setEditNomorKta] = useState('');
  const [editNikKta, setEditNikKta] = useState('');
  const [editKelurahanKta, setEditKelurahanKta] = useState<Kelurahan | ''>('');
  const [editTahunPengangkatan, setEditTahunPengangkatan] = useState('');
  const [ktaEditSaving, setKtaEditSaving] = useState(false);
  const [ktaEditMsg, setKtaEditMsg] = useState('');
  const [ktaEditErr, setKtaEditErr] = useState('');

  // Special Announcements (Acara, Daftar Ulang, Rapat, dll)
  const [specialAnnouncements, setSpecialAnnouncements] = useState<SpecialAnnouncement[]>([]);
  const [internalChatUnread, setInternalChatUnread] = useState(0);

  // Routine patrol findings state
  const [patrolFindings, setPatrolFindings] = useState<PatrolReport[]>([]);
  const [patrolJudul, setPatrolJudul] = useState('');
  const [patrolKelurahan, setPatrolKelurahan] = useState<Kelurahan>(
    user?.kelurahan || 'Jatihandap'
  );
  const [patrolKategori, setPatrolKategori] = useState<string>(PATROL_KATEGORI_LIST[0]);
  const [patrolUrgensi, setPatrolUrgensi] = useState<PatrolReport['urgensi']>('Sedang');
  const [patrolLokasi, setPatrolLokasi] = useState('');
  const [patrolDeskripsi, setPatrolDeskripsi] = useState('');
  const [patrolFotoUrl, setPatrolFotoUrl] = useState('');
  const [patrolLat, setPatrolLat] = useState<number | undefined>(undefined);
  const [patrolLng, setPatrolLng] = useState<number | undefined>(undefined);
  const [patrolGpsLoading, setPatrolGpsLoading] = useState(false);
  const [patrolSubmitting, setPatrolSubmitting] = useState(false);
  const [patrolMessage, setPatrolMessage] = useState('');
  const [patrolError, setPatrolError] = useState('');

  // Activity reports state (single + multi-photo + batch queue)
  const [activities, setActivities] = useState<ActivityReport[]>([]);
  const [actUnit, setActUnit] = useState<UnitAbsensi>(
    user?.unitTugas || user?.kelurahan || 'Satgas Linmas Kecamatan'
  );
  const [actNamaAnggota, setActNamaAnggota] = useState('');
  const [actJudul, setActJudul] = useState('');
  const [actDeskripsi, setActDeskripsi] = useState('');
  const [actLokasi, setActLokasi] = useState('');
  const [actJenis, setActJenis] = useState<string>(JENIS_KEGIATAN_LIST[0]);
  const [actJenisLainnya, setActJenisLainnya] = useState('');
  const [actFotoUrls, setActFotoUrls] = useState<string[]>([]);
  const [actBatchQueue, setActBatchQueue] = useState<
    {
      id: string;
      judul: string;
      deskripsi?: string;
      lokasi: string;
      jenisKegiatan: string;
      jenisLainnya?: string;
      fotoUrls: string[];
    }[]
  >([]);
  const [actFilterUnit, setActFilterUnit] = useState('Semua');
  const [actSubmitting, setActSubmitting] = useState(false);
  const [actMessage, setActMessage] = useState('');
  const [actError, setActError] = useState('');

  // Leave request (Menu Izin Anggota: Sakit / Cuti / Lainnya)
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [leaveUnit, setLeaveUnit] = useState<UnitAbsensi>(
    user?.unitTugas || user?.kelurahan || 'Satgas Linmas Kecamatan'
  );
  const [leaveNamaAnggota, setLeaveNamaAnggota] = useState('');
  const [leaveJenis, setLeaveJenis] = useState<JenisIzin>('Izin Sakit');
  const [leaveJenisLainnya, setLeaveJenisLainnya] = useState('');
  const [leaveTglMulai, setLeaveTglMulai] = useState(getTodayWibDate);
  const [leaveTglSelesai, setLeaveTglSelesai] = useState(getTodayWibDate);
  const [leaveKeterangan, setLeaveKeterangan] = useState('');
  const [leaveFotoUrl, setLeaveFotoUrl] = useState('');
  const [leaveFilterJenis, setLeaveFilterJenis] = useState('Semua');
  const [leaveSubmitting, setLeaveSubmitting] = useState(false);
  const [leaveMessage, setLeaveMessage] = useState('');
  const [leaveError, setLeaveError] = useState('');

  const refreshOfflineDrafts = useCallback(async () => {
    const items = await listOfflineDrafts(user?.id);
    setOfflineDrafts(items);
  }, [user?.id]);

  const fetchReports = useCallback(() => {
    apiFetch<{ reports: Report[]; dutyStatus?: AnggotaDutyStatus }>('/api/reports', {
      cache: 'no-store',
    })
      .then((res) => {
        setReports(res.reports);
        if (res.dutyStatus) setDutyStatus(res.dutyStatus);
        setSelectedReport((curr) => {
          if (curr) {
            return res.reports.find((r) => r.id === curr.id) || res.reports[0] || null;
          }
          return res.reports[0] || null;
        });
      })
      .catch(() => null);
  }, []);

  const fetchSchedules = useCallback(() => {
    apiFetch<{ schedules: UnitShiftSchedule[] }>('/api/schedules', { cache: 'no-store' })
      .then((res) => {
        setSchedules(Array.isArray(res.schedules) ? res.schedules : []);
      })
      .catch(() => null)
      .finally(() => setSchedulesLoaded(true));
  }, []);

  const fetchActivities = useCallback(() => {
    apiFetch<{ activities: ActivityReport[] }>('/api/activities', { cache: 'no-store' })
      .then((res) => setActivities(res.activities))
      .catch(() => null);
  }, []);

  const fetchLeaves = useCallback(() => {
    apiFetch<{ leaves: LeaveRequest[] }>('/api/leaves', { cache: 'no-store' })
      .then((res) => setLeaves(res.leaves))
      .catch(() => null);
  }, []);

  const fetchPatrolFindings = useCallback(() => {
    apiFetch<{ findings: PatrolReport[] }>('/api/patrol-findings', { cache: 'no-store' })
      .then((res) => setPatrolFindings(res.findings || []))
      .catch(() => null);
  }, []);

  const fetchSpecialAnnouncements = useCallback(() => {
    apiFetch<{ announcements: SpecialAnnouncement[] }>('/api/special-announcements', {
      cache: 'no-store',
    })
      .then((res) => setSpecialAnnouncements(res.announcements || []))
      .catch(() => null);
    apiFetch<{ totalUnread?: number }>('/api/internal-chat/bootstrap', { cache: 'no-store' })
      .then((res) => setInternalChatUnread(Number(res.totalUnread) || 0))
      .catch(() => null);
  }, []);

  const handleSyncDrafts = useCallback(async () => {
    if (!user || syncingDrafts) return;
    setSyncingDrafts(true);
    setSyncNotice('');
    try {
      const result = await syncOfflineDrafts(token, user.id);
      setOfflineDrafts(result.remaining);
      if (result.syncedCount > 0) {
        fetchReports();
        fetchActivities();
        fetchPatrolFindings();
        setSyncNotice(
          `${result.syncedCount} draft laporan offline berhasil dikirim otomatis ke server.${
            result.failedCount > 0 ? ` (${result.failedCount} draft masih tertunda)` : ''
          }`
        );
      } else if (result.failedCount > 0) {
        setSyncNotice(
          `${result.failedCount} draft gagal dikirim saat ini. Pastikan sinyal stabil lalu coba sinkronkan ulang.`
        );
      }
    } finally {
      setSyncingDrafts(false);
    }
  }, [user, token, syncingDrafts, fetchReports, fetchActivities, fetchPatrolFindings]);

  useEffect(() => {
    refreshOfflineDrafts();
  }, [refreshOfflineDrafts]);

  useEffect(() => {
    if (isOnline && user && offlineDrafts.length > 0 && !syncingDrafts) {
      handleSyncDrafts();
    }
  }, [isOnline, user, offlineDrafts.length, syncingDrafts, handleSyncDrafts]);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (
      tabParam === 'absensi' ||
      tabParam === 'arsip' ||
      tabParam === 'izin' ||
      tabParam === 'kegiatan' ||
      tabParam === 'patroli' ||
      tabParam === 'info_khusus' ||
      tabParam === 'chat_pimpinan' ||
      tabParam === 'pengaduan'
    ) {
      setActiveMode(tabParam);
    }
  }, [searchParams]);

  const fetchMyKta = useCallback(() => {
    apiFetch<{ kta: KtaCard | null }>('/api/kta/me', { cache: 'no-store' })
      .then((res) => setMyKta(res.kta || null))
      .catch(() => null);
  }, []);

  useEffect(() => {
    if (user && user.role === 'anggota') {
      fetchReports();
      fetchSchedules();
      fetchActivities();
      fetchLeaves();
      fetchPatrolFindings();
      fetchMyKta();
      fetchSpecialAnnouncements();
      const defaultUnit = user.unitTugas || user.kelurahan || 'Satgas Linmas Kecamatan';
      setActUnit(defaultUnit);
      setActNamaAnggota(user.namaLengkap);
      setLeaveUnit(defaultUnit);
      setLeaveNamaAnggota(user.namaLengkap);
      if (user.kelurahan) {
        setPatrolKelurahan(user.kelurahan);
      }
    }
  }, [
    user,
    fetchReports,
    fetchSchedules,
    fetchActivities,
    fetchLeaves,
    fetchPatrolFindings,
    fetchMyKta,
    fetchSpecialAnnouncements,
  ]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setWibClock(getCurrentWibDateParts());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (selectedReport) {
      setTahap(selectedReport.tahap);
    }
  }, [selectedReport]);

  useEffect(() => {
    return subscribeWsEvent((evt) => {
      if (
        evt.type === 'report:created' ||
        evt.type === 'report:updated' ||
        evt.type === 'report:deleted' ||
        evt.type === 'attendance:updated' ||
        evt.type === 'event:changed' ||
        evt.type === 'notification:created'
      ) {
        fetchReports();
      }
      if (evt.type === 'attendance:updated') {
        fetchMyKta();
        void refreshUser();
      }
      if (evt.type === 'schedule:updated' || evt.type === 'ws:open') {
        fetchSchedules();
        fetchReports();
      }
      if (evt.type === 'activity:created' || evt.type === 'activity:updated' || evt.type === 'activity:deleted') {
        fetchActivities();
      }
      if (evt.type === 'leave:created' || evt.type === 'leave:updated') {
        fetchLeaves();
        fetchReports();
      }
      if (evt.type === 'patrol:created' || evt.type === 'patrol:updated') {
        fetchPatrolFindings();
      }
      if (
        evt.type === 'special_announcement:created' ||
        evt.type === 'special_announcement:deleted'
      ) {
        fetchSpecialAnnouncements();
      }
      if (
        evt.type === 'ws:open' ||
        evt.type === 'internal_chat:message' ||
        evt.type === 'internal_chat:read' ||
        evt.type === 'internal_chat:deleted' ||
        evt.type === 'internal_chat:cleared' ||
        evt.type === 'internal_chat:thread_updated'
      ) {
        apiFetch<{ totalUnread?: number }>('/api/internal-chat/bootstrap')
          .then((res) => setInternalChatUnread(Number(res.totalUnread) || 0))
          .catch(() => null);
      }
    });
  }, [
    subscribeWsEvent,
    fetchReports,
    fetchSchedules,
    fetchActivities,
    fetchLeaves,
    fetchPatrolFindings,
    fetchMyKta,
    fetchSpecialAnnouncements,
  ]);

  const { activeReports, archivedReports } = useMemo(() => {
    const urgWeight: Record<string, number> = {
      Darurat: 0,
      Tinggi: 1,
      Sedang: 2,
      Rendah: 3,
    };
    const sortByUrgencyAndNewest = (a: Report, b: Report) => {
      const ua = urgWeight[a.urgensi] ?? 9;
      const ub = urgWeight[b.urgensi] ?? 9;
      if (ua !== ub) return ua - ub;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    };
    const isCompleted = (r: Report) => r.tahap === 'Selesai' || Boolean(r.kasusDitutup);
    return {
      activeReports: reports.filter((r) => !isCompleted(r)).slice().sort(sortByUrgencyAndNewest),
      archivedReports: reports.filter((r) => isCompleted(r)).slice().sort(sortByUrgencyAndNewest),
    };
  }, [reports]);

  const isNeedsMyConfirmation = (rep: Report) =>
    Boolean(
      user?.id &&
        Array.isArray(rep.assignedUserIds) &&
        rep.assignedUserIds.includes(user.id) &&
        !rep.dispositionResponses?.[user.id]
    );

  const pendingConfirmCount = useMemo(
    () => activeReports.filter((r) => isNeedsMyConfirmation(r)).length,
    [activeReports, user?.id]
  );

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const source = activeMode === 'arsip' ? archivedReports : activeReports;
    return source.filter((rep) => {
      if (activeMode !== 'arsip' && onlyPendingConfirm && !isNeedsMyConfirmation(rep)) return false;
      if (filterUrgensi !== 'Semua' && rep.urgensi !== filterUrgensi) return false;
      if (!q) return true;
      return (
        rep.ticketNumber.toLowerCase().includes(q) ||
        rep.judul.toLowerCase().includes(q) ||
        rep.lokasi.toLowerCase().includes(q) ||
        rep.kelurahan.toLowerCase().includes(q)
      );
    });
  }, [activeMode, activeReports, archivedReports, searchQuery, filterUrgensi, onlyPendingConfirm, user?.id]);

  useEffect(() => {
    if (activeMode !== 'pengaduan' && activeMode !== 'arsip') return;
    if (filteredReports.length === 0) {
      if (selectedReport !== null) setSelectedReport(null);
      return;
    }
    if (!selectedReport || !filteredReports.some((r) => r.id === selectedReport.id)) {
      setSelectedReport(filteredReports[0]);
    }
  }, [activeMode, filteredReports, selectedReport]);

  useEffect(() => {
    setShowRejectDisposisiForm(false);
    setRejectDisposisiReason('');
  }, [selectedReport?.id]);

  const filteredActivities = useMemo(() => {
    if (actFilterUnit === 'Semua') return activities;
    if (actFilterUnit === 'Satlinmas Kelurahan') {
      return activities.filter((a) => a.unitTugas !== 'Satgas Linmas Kecamatan');
    }
    return activities.filter((a) => a.unitTugas === actFilterUnit);
  }, [activities, actFilterUnit]);

  const filteredLeaves = useMemo(() => {
    if (leaveFilterJenis === 'Semua') return leaves;
    return leaves.filter((l) => l.jenisIzin === leaveFilterJenis);
  }, [leaves, leaveFilterJenis]);

  // Modern pop-up notifications (toast) for all dashboard success/error alerts
  useEffect(() => {
    if (message) showAuthToast({ type: 'success', title: 'Berhasil', message });
  }, [message, showAuthToast]);
  useEffect(() => {
    if (error) showAuthToast({ type: 'error', title: 'Gagal', message: error });
  }, [error, showAuthToast]);
  useEffect(() => {
    if (ktaEditMsg) showAuthToast({ type: 'success', title: 'Berhasil', message: ktaEditMsg });
  }, [ktaEditMsg, showAuthToast]);
  useEffect(() => {
    if (ktaEditErr) showAuthToast({ type: 'error', title: 'Gagal', message: ktaEditErr });
  }, [ktaEditErr, showAuthToast]);
  useEffect(() => {
    if (patrolMessage) showAuthToast({ type: 'success', title: 'Berhasil', message: patrolMessage });
  }, [patrolMessage, showAuthToast]);
  useEffect(() => {
    if (patrolError) showAuthToast({ type: 'error', title: 'Gagal', message: patrolError });
  }, [patrolError, showAuthToast]);
  useEffect(() => {
    if (actMessage) showAuthToast({ type: 'success', title: 'Berhasil', message: actMessage });
  }, [actMessage, showAuthToast]);
  useEffect(() => {
    if (actError) showAuthToast({ type: 'error', title: 'Gagal', message: actError });
  }, [actError, showAuthToast]);
  useEffect(() => {
    if (leaveMessage) showAuthToast({ type: 'success', title: 'Berhasil', message: leaveMessage });
  }, [leaveMessage, showAuthToast]);
  useEffect(() => {
    if (leaveError) showAuthToast({ type: 'error', title: 'Gagal', message: leaveError });
  }, [leaveError, showAuthToast]);

  useEffect(() => {
    if (!focusTab) return;
    const validTabs: Array<typeof activeMode> = [
      'pengaduan',
      'arsip',
      'absensi',
      'kegiatan',
      'patroli',
      'izin',
      'info_khusus',
      'chat_pimpinan',
    ];
    if (validTabs.includes(focusTab as typeof activeMode)) {
      setActiveMode(focusTab as typeof activeMode);
    }
  }, [focusTab, navNonce]);

  useEffect(() => {
    if (!focusReportId || reports.length === 0) return;
    const target = reports.find((r) => r.id === focusReportId);
    if (target) {
      const isCompleted = target.tahap === 'Selesai' || Boolean(target.kasusDitutup);
      setActiveMode(isCompleted ? 'arsip' : 'pengaduan');
      setSearchQuery('');
      setFilterUrgensi('Semua');
      setSelectedReport(target);
    }
  }, [focusReportId, navNonce, reports]);

  useEffect(() => {
    if ((activeMode === 'pengaduan' || activeMode === 'arsip') && selectedReport?.id) {
      void markNotificationsReadBy((n) => n.reportId === selectedReport.id);
    } else if (activeMode === 'info_khusus') {
      void markNotificationsReadBy((n) => n.ticketNumber === 'INFO KHUSUS');
    } else if (activeMode === 'izin') {
      void markNotificationsReadBy((n) => n.type === 'leave' || n.ticketNumber === 'IZIN');
    } else if (activeMode === 'absensi') {
      void markNotificationsReadBy((n) => n.type === 'attendance_dinas_luar');
    } else if (activeMode === 'patroli' && patrolFindings.length > 0) {
      const patrolIds = new Set(patrolFindings.map((f) => f.id));
      void markNotificationsReadBy(
        (n) => patrolIds.has(n.reportId) || n.ticketNumber === 'PATROLI'
      );
    }
  }, [activeMode, selectedReport?.id, patrolFindings, notifications, markNotificationsReadBy]);

  const memberScheduleBadge = useMemo<DutyBadgeDescriptor | null>(() => {
    if (!user || (!schedulesLoaded && !dutyStatus && leaves.length === 0)) return null;

    const todayWibStr = `${wibClock.year}-${String(wibClock.month).padStart(2, '0')}-${String(
      wibClock.day
    ).padStart(2, '0')}`;

    const formatShortDate = (iso: string) => {
      const parts = iso.split('-');
      if (parts.length !== 3) return iso;
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      const mIdx = Math.max(0, Math.min(11, Number(parts[1]) - 1));
      return `${Number(parts[2])} ${monthNames[mIdx]}`;
    };

    const approvedLeaveToday = leaves.find(
      (l) =>
        l.status === 'Disetujui' &&
        l.tanggalMulai <= todayWibStr &&
        todayWibStr <= l.tanggalSelesai
    );

    // 1. Prioritas utama: izin resmi yang disetujui untuk hari ini
    if (approvedLeaveToday || dutyStatus?.dutyType === 'Izin') {
      const leaveKind = approvedLeaveToday
        ? approvedLeaveToday.jenisIzin === 'Izin Lainnya' && approvedLeaveToday.jenisLainnya
          ? approvedLeaveToday.jenisLainnya
          : approvedLeaveToday.jenisIzin
        : dutyStatus?.label.split('(')[0]?.trim() || 'Izin';
      const rangeShort = approvedLeaveToday
        ? approvedLeaveToday.tanggalMulai === approvedLeaveToday.tanggalSelesai
          ? `Disetujui · ${formatShortDate(approvedLeaveToday.tanggalMulai)}`
          : `Disetujui · ${formatShortDate(approvedLeaveToday.tanggalMulai)}–${formatShortDate(
              approvedLeaveToday.tanggalSelesai
            )}`
        : dutyStatus?.label.match(/\(([^)]+)\)/)?.[1] || 'Disetujui Admin';
      const tooltipDetail = approvedLeaveToday
        ? `${leaveKind} Disetujui (${approvedLeaveToday.tanggalMulai} s/d ${approvedLeaveToday.tanggalSelesai})${
            approvedLeaveToday.catatanAdmin ? ` · Catatan: ${approvedLeaveToday.catatanAdmin}` : ''
          }`
        : dutyStatus?.label || 'Izin Disetujui Admin';
      return {
        variant: 'izin',
        label: leaveKind.length <= 18 ? leaveKind : 'Izin',
        sublabel: rangeShort,
        code: 'IZIN',
        title: tooltipDetail,
        isLive: false,
      };
    }

    // 2. Prioritas penugasan Acara Besar / Acara dari Admin Kecamatan hari ini
    if (dutyStatus?.dutyType === 'Acara Besar') {
      return {
        variant: 'acara_besar',
        label: 'Acara Besar',
        sublabel: dutyStatus.eventTimeRange || dutyStatus.eventTitle || 'Penugasan Acara Besar',
        code: 'ACARA BESAR',
        title: dutyStatus.label,
        isLive: true,
      };
    }
    if (dutyStatus?.dutyType === 'Acara') {
      return {
        variant: 'acara',
        label: 'Acara',
        sublabel: dutyStatus.eventTimeRange || dutyStatus.eventTitle || 'Penugasan Acara',
        code: 'ACARA',
        title: dutyStatus.label,
        isLive: true,
      };
    }

    const isActivelyClockedIn = Boolean(
      dutyStatus?.isOnDuty && (dutyStatus.label || '').startsWith('Sedang ')
    );

    // 2. Jika anggota sedang absen masuk (clock-in) hari ini, tampilkan shift aktifnya
    if (isActivelyClockedIn && dutyStatus) {
      if (dutyStatus.dutyType === 'Piket Pagi') {
        return {
          variant: 'piket_pagi',
          label: 'Piket Pagi',
          sublabel: 'Aktif · 07:00–19:00 WIB',
          code: 'SHIFT P',
          title: dutyStatus.label,
          isLive: true,
        };
      }
      if (dutyStatus.dutyType === 'Piket Malam') {
        return {
          variant: 'piket_malam',
          label: 'Piket Malam',
          sublabel: 'Aktif · 19:00–07:00 WIB',
          code: 'SHIFT M',
          title: dutyStatus.label,
          isLive: true,
        };
      }
      return {
        variant: 'non_shift',
        label: 'Non Shift',
        sublabel: 'Aktif · 08:00–16:00 WIB',
        code: 'SHIFT N',
        title: dutyStatus.label,
        isLive: true,
      };
    }

    // 2b. Jika server menyatakan anggota sudah selesai piket / tidak bertugas (mis. setelah klik Akhiri Piket -> Lepas Piket / Libur),
    // hormati status server dan jangan timpa kembali ke Piket dari kode jadwal harian.
    if (dutyStatus && !dutyStatus.isOnDuty) {
      return resolveDutyBadgeFromStatus(dutyStatus);
    }

    const targetUnits = Array.from(
      new Set(
        [user.unitTugas, user.kelurahan].filter((u): u is UnitAbsensi => Boolean(u))
      )
    );
    const unitSchedules = schedules.filter((s) =>
      targetUnits.length > 0 ? targetUnits.includes(s.unitTugas) : true
    );

    const findCodeOnDate = (year: number, month: number, day: number) => {
      const monthSchedules = unitSchedules.filter((s) => s.year === year && s.month === month);
      for (const sched of monthSchedules) {
        const member = sched.members.find((m) =>
          isSameScheduleMemberName(user.namaLengkap, m.nama)
        );
        if (member) {
          const idx = Math.min((member.days.length || 31) - 1, Math.max(0, day - 1));
          return member.days[idx] || 'L';
        }
      }
      return null;
    };

    const todayCode = findCodeOnDate(wibClock.year, wibClock.month, wibClock.day);
    const prevDate = new Date(Date.UTC(wibClock.year, wibClock.month - 1, wibClock.day - 1));
    const prevCode = findCodeOnDate(
      prevDate.getUTCFullYear(),
      prevDate.getUTCMonth() + 1,
      prevDate.getUTCDate()
    );

    const nowMinutes = wibClock.hour * 60 + wibClock.minute;
    const isMorningWindow = nowMinutes >= 7 * 60 && nowMinutes < 19 * 60; // 07:00–18:59 WIB
    const isContinuingPrevNight = prevCode === 'M' && nowMinutes < 7 * 60; // 00:00–06:59 WIB lanjutan shift malam kemarin

    const hasActiveDisposisi = activeReports.some(
      (r) => Array.isArray(r.assignedUserIds) && r.assignedUserIds.includes(user.id)
    );
    const isDisposisiOnly =
      Boolean(dutyStatus?.isOnDuty && dutyStatus.label.toLowerCase().includes('disposisi'));

    // 1. Lanjutan Piket Malam kemarin (00:00–06:59 WIB)
    if (isContinuingPrevNight) {
      return {
        variant: 'piket_malam',
        label: 'Piket Malam',
        sublabel: '19:00–07:00 WIB',
        code: 'SHIFT M',
        title: 'Lanjutan jadwal Piket Malam kemarin (berakhir pukul 07:00 WIB)',
        isLive: true,
      };
    }

    // 2. Hari ini jadwal Piket Pagi (P): aktif 07:00–18:59 WIB, selain itu Lepas Piket
    if (todayCode === 'P') {
      if (isMorningWindow) {
        return {
          variant: 'piket_pagi',
          label: 'Piket Pagi',
          sublabel: '07:00–19:00 WIB',
          code: 'SHIFT P',
          title: 'Jadwal hari ini: Piket Pagi (07:00–19:00 WIB)',
          isLive: true,
        };
      }
      return {
        variant: 'lepas_piket',
        label: 'Lepas Piket',
        sublabel: nowMinutes >= 19 * 60 ? 'Selesai · 19:00–07:00 WIB' : 'Piket Pagi mulai 07:00 WIB',
        code: 'LP',
        title:
          nowMinutes >= 19 * 60
            ? 'Lepas Piket setelah Piket Pagi (19:00–07:00 WIB)'
            : 'Lepas Piket hingga Piket Pagi dimulai pukul 07:00 WIB',
        isLive: false,
      };
    }

    // 3. Hari ini jadwal Piket Malam (M): aktif mulai 19:00 WIB hingga 06:59 WIB besok, selain itu Lepas Piket
    if (todayCode === 'M') {
      if (nowMinutes >= 19 * 60) {
        return {
          variant: 'piket_malam',
          label: 'Piket Malam',
          sublabel: '19:00–07:00 WIB',
          code: 'SHIFT M',
          title: 'Jadwal hari ini: Piket Malam (19:00–07:00 WIB)',
          isLive: true,
        };
      }
      return {
        variant: 'lepas_piket',
        label: 'Lepas Piket',
        sublabel: 'Piket Malam mulai 19:00 WIB',
        code: 'LP',
        title: 'Lepas Piket hingga Piket Malam dimulai pukul 19:00 WIB',
        isLive: false,
      };
    }

    // Fallback bila belum ada kode jadwal harian di client tetapi server menyatakan Piket Pagi / Malam
    if (!todayCode && dutyStatus?.dutyType === 'Piket Pagi') {
      if (isMorningWindow) {
        return {
          variant: 'piket_pagi',
          label: 'Piket Pagi',
          sublabel: '07:00–19:00 WIB',
          code: 'SHIFT P',
          title: dutyStatus.label || 'Jadwal hari ini: Piket Pagi (07:00–19:00 WIB)',
          isLive: true,
        };
      }
      return {
        variant: 'lepas_piket',
        label: 'Lepas Piket',
        sublabel: nowMinutes >= 19 * 60 ? 'Selesai · 19:00–07:00 WIB' : 'Piket Pagi mulai 07:00 WIB',
        code: 'LP',
        title: 'Lepas Piket di luar jam Piket Pagi (07:00–19:00 WIB)',
        isLive: false,
      };
    }

    if (!todayCode && dutyStatus?.dutyType === 'Piket Malam') {
      if (nowMinutes >= 19 * 60) {
        return {
          variant: 'piket_malam',
          label: 'Piket Malam',
          sublabel: '19:00–07:00 WIB',
          code: 'SHIFT M',
          title: dutyStatus.label || 'Jadwal hari ini: Piket Malam (19:00–07:00 WIB)',
          isLive: true,
        };
      }
      return {
        variant: 'lepas_piket',
        label: 'Lepas Piket',
        sublabel: 'Piket Malam mulai 19:00 WIB',
        code: 'LP',
        title: 'Lepas Piket hingga Piket Malam dimulai pukul 19:00 WIB',
        isLive: false,
      };
    }

    if (
      todayCode === 'N' ||
      (dutyStatus?.isOnDuty && dutyStatus.dutyType === 'Non Shift' && !isDisposisiOnly)
    ) {
      return {
        variant: 'non_shift',
        label: 'Non Shift',
        sublabel: '08:00–16:00 WIB',
        code: 'SHIFT N',
        title:
          dutyStatus?.isOnDuty && dutyStatus.label
            ? dutyStatus.label
            : 'Jadwal hari ini: Non Shift (08:00–16:00 WIB)',
        isLive: true,
      };
    }

    if (hasActiveDisposisi || dutyStatus?.isOnDuty) {
      return {
        variant: 'disposisi',
        label: 'Bertugas · Disposisi',
        sublabel: hasActiveDisposisi
          ? `${activeReports.length} Penugasan Aktif`
          : 'Penugasan Admin',
        code: 'TUGAS',
        title:
          hasActiveDisposisi
            ? `Aktif menangani ${activeReports.length} disposisi pengaduan dari Admin Kecamatan / Kelurahan`
            : dutyStatus?.label || 'Sedang Bertugas',
        isLive: true,
      };
    }

    if (todayCode === 'L' && prevCode === 'M') {
      return {
        variant: 'lepas_piket',
        label: 'Lepas Piket',
        sublabel: 'Selesai Piket Malam',
        code: 'LP',
        title: 'Jadwal hari ini: Lepas Piket (selesai Piket Malam)',
        isLive: false,
      };
    }

    if (todayCode === 'L') {
      return {
        variant: 'libur',
        label: 'Libur',
        sublabel: 'Sesuai Jadwal Piket',
        code: 'LIBUR',
        title: 'Jadwal hari ini: Libur',
        isLive: false,
      };
    }

    return {
      variant: 'tidak_piket',
      label: 'Tidak Piket',
      sublabel: 'Tidak Terjadwal Hari Ini',
      code: 'OFF',
      title: dutyStatus?.label || 'Tidak sedang piket pada jadwal hari ini',
      isLive: false,
    };
  }, [
    user,
    schedules,
    schedulesLoaded,
    dutyStatus,
    leaves,
    activeReports,
    wibClock.year,
    wibClock.month,
    wibClock.day,
    wibClock.hour,
    wibClock.minute,
  ]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="h-72 bg-white border border-slate-200/80 rounded-3xl animate-pulse" />
      </div>
    );
  }

  if (!user) return <Navigate to="/masuk" state={{ from: '/anggota' }} replace />;
  if (user.role !== 'anggota') {
    return <Navigate to={getDashboardRouteForRole(user.role)} replace />;
  }

  const lockedUnit: UnitAbsensi = user.unitTugas || user.kelurahan || 'Satgas Linmas Kecamatan';
  const isLinmasRw = isLinmasRwMember(user);

  const unitLabel = isLinmasRw
    ? `Linmas RW ${user.rw || '-'} · Kel. ${user.kelurahan || lockedUnit}`
    : user.unitTugas === 'Satgas Linmas Kecamatan'
      ? 'Satgas Linmas Kecamatan Mandalajati'
      : user.unitTugas
        ? `Satlinmas Kel. ${user.unitTugas}`
        : user.kelurahan
          ? `Satlinmas Kel. ${user.kelurahan}`
          : 'Satgas Linmas Kecamatan';

  const isSatgasKecamatanUser =
    !isLinmasRw &&
    (user.memberCategory === 'satgas' ||
      user.unitTugas === 'Satgas Linmas Kecamatan' ||
      (!user.kelurahan && user.memberCategory !== 'satlinmas'));

  const handleOpenEditKta = async () => {
    setKtaEditMsg('');
    setKtaEditErr('');
    let card = myKta;
    if (!card) {
      try {
        const res = await apiFetch<{ kta: KtaCard | null }>('/api/kta/me', { cache: 'no-store' });
        card = res.kta || null;
        if (card) setMyKta(card);
      } catch (err) {
        setKtaEditErr(
          err instanceof Error
            ? err.message
            : 'Gagal memuat data KTA dari server. Periksa koneksi Anda lalu coba lagi.'
        );
      }
    }
    if (!card) {
      setKtaEditErr((prev) =>
        prev || 'Data KTA Anda belum tersedia atau telah dihapus oleh Super Admin Kecamatan.'
      );
    }
    setEditNomorKta(card?.nomorKta || '');
    setEditNikKta((card?.nik || '').replace(/\D/g, '').slice(0, 16));
    setEditTahunPengangkatan(card?.tahunPengangkatan || user.tahunPengangkatan || '');
    setEditKelurahanKta(card?.kelurahan || user.kelurahan || '');
    setKtaEditOpen(true);
  };

  const handleSaveMyKta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ktaEditSaving) return;
    setKtaEditMsg('');
    setKtaEditErr('');
    if (!editKelurahanKta) {
      setKtaEditErr('Kelurahan wajib dipilih sebagai acuan kode wilayah nomor KTA.');
      return;
    }
    const cleanNomorKta = editNomorKta.trim().toUpperCase();
    if (cleanNomorKta && (cleanNomorKta.length < 4 || cleanNomorKta.length > 48 || /[<>{}]/.test(cleanNomorKta))) {
      setKtaEditErr('Nomor KTA harus berisi 4 hingga 48 karakter yang valid.');
      return;
    }
    const cleanNik = editNikKta.replace(/\D/g, '');
    if (cleanNik && cleanNik.length !== 16) {
      setKtaEditErr('NIK harus berisi tepat 16 digit angka (atau kosongkan jika belum ada).');
      return;
    }
    if (editTahunPengangkatan.trim() && !/^(19|20)\d{2}$/.test(editTahunPengangkatan.trim())) {
      setKtaEditErr('Tahun pengangkatan harus 4 digit angka yang valid (contoh: 2024).');
      return;
    }
    const confirmed = await confirmAction({
      title: 'Konfirmasi Perubahan KTA',
      message: 'Apakah Anda yakin perubahan Kelurahan, Nomor KTA, NIK, dan Tahun Pengangkatan sudah benar?',
      confirmLabel: 'Ya, Sudah Benar',
      variant: 'primary',
    });
    if (!confirmed) return;

    setKtaEditSaving(true);
    try {
      const kelChanged = editKelurahanKta !== (user.kelurahan || '');
      const originalNomorKta = (myKta?.nomorKta || '').trim().toUpperCase();
      const nomorEditedManually = Boolean(cleanNomorKta && cleanNomorKta !== originalNomorKta);

      await apiFetch<{ user: unknown }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ kelurahan: editKelurahanKta }),
      });

      const res = await apiFetch<{ kta: KtaCard }>('/api/kta/me', {
        method: 'PATCH',
        body: JSON.stringify({
          nomorKta: kelChanged && !nomorEditedManually ? undefined : cleanNomorKta || undefined,
          nik: cleanNik,
          tahunPengangkatan: editTahunPengangkatan.trim() || undefined,
        }),
      });
      setMyKta(res.kta);
      setEditNomorKta(res.kta.nomorKta || '');
      await refreshUser();
      setKtaEditMsg('Kelurahan, Nomor KTA, NIK & Tahun Pengangkatan berhasil diperbarui dan tersimpan permanen.');
    } catch (err) {
      setKtaEditErr((err as Error).message);
    } finally {
      setKtaEditSaving(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Lampiran progres harus berupa file gambar (JPG/PNG/WebP).');
      return;
    }
    setError('');
    try {
      const compressed = await compressImageFile(file);
      setFotoUrl(compressed);
    } catch {
      setError('Gagal memproses foto bukti. Pastikan file gambar tidak rusak lalu coba lagi.');
    }
  };

  const handleActivityPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    const remaining = Math.max(0, 8 - actFotoUrls.length);
    if (remaining === 0) {
      setActError('Maksimal 8 foto dokumentasi per laporan kegiatan.');
      return;
    }
    setActError('');
    const picked = files.slice(0, remaining);
    const compressedList: string[] = [];
    let failedCount = 0;
    for (const f of picked) {
      if (!f.type.startsWith('image/')) {
        failedCount += 1;
        continue;
      }
      try {
        const compressed = await compressImageFile(f, 920);
        compressedList.push(compressed);
      } catch {
        failedCount += 1;
      }
    }
    if (compressedList.length > 0) {
      setActFotoUrls((prev) => [...prev, ...compressedList].slice(0, 8));
    }
    if (failedCount > 0) {
      setActError(
        `${failedCount} file dilewati karena bukan gambar valid atau gagal diproses.`
      );
    }
  };

  const handleAddActivityToBatch = () => {
    setActMessage('');
    setActError('');
    if (actJudul.trim().length < 3 || actLokasi.trim().length < 3) {
      setActError('Isi Judul Kegiatan dan Lokasi Kegiatan (min. 3 huruf) sebelum menambah ke antrean.');
      return;
    }
    if (actFotoUrls.length === 0) {
      setActError('Tambahkan minimal 1 foto dokumentasi kegiatan sebelum menambah ke antrean.');
      return;
    }
    if (actJenis === 'Lainnya' && !actJenisLainnya.trim()) {
      setActError('Sebutkan jenis kegiatan pada kolom Lainnya.');
      return;
    }
    if (actBatchQueue.length >= 10) {
      setActError('Maksimal 10 laporan kegiatan sekaligus dalam satu kali kirim.');
      return;
    }
    setActBatchQueue((prev) => [
      ...prev,
      {
        id: `batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        judul: actJudul.trim(),
        deskripsi: actDeskripsi.trim() || undefined,
        lokasi: actLokasi.trim(),
        jenisKegiatan: actJenis,
        jenisLainnya: actJenis === 'Lainnya' ? actJenisLainnya.trim() : undefined,
        fotoUrls: [...actFotoUrls],
      },
    ]);
    setActJudul('');
    setActDeskripsi('');
    setActLokasi('');
    setActJenisLainnya('');
    setActFotoUrls([]);
    setActMessage('Kegiatan ditambahkan ke daftar kirim sekaligus. Anda dapat menambah kegiatan lain atau langsung klik Kirim Semua.');
  };

  const handleSubmitBatchActivities = async () => {
    if (actBatchQueue.length === 0) return;
    setActMessage('');
    setActError('');
    setActSubmitting(true);
    try {
      const items = actBatchQueue.map((item) => ({
        judul: item.judul,
        deskripsi: item.deskripsi,
        lokasi: item.lokasi,
        jenisKegiatan: item.jenisKegiatan,
        jenisLainnya: item.jenisLainnya,
        fotoUrl: item.fotoUrls[0],
        fotoUrls: item.fotoUrls,
        unitTugas: actUnit,
        namaAnggota: actNamaAnggota || user.namaLengkap,
      }));
      const res = await apiFetch<{ activities: ActivityReport[]; count: number }>(
        '/api/activities/batch',
        {
          method: 'POST',
          body: JSON.stringify({ items }),
        }
      );
      setActivities((prev) => [...res.activities, ...prev]);
      setActBatchQueue([]);
      setActMessage(
        `${res.count} laporan kegiatan beserta seluruh fotonya berhasil dikirim langsung ke grup koordinasi.`
      );
    } catch (err) {
      setActError((err as Error).message);
    } finally {
      setActSubmitting(false);
    }
  };

  const handleDetectPatrolGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setPatrolError('Perangkat ini tidak mendukung deteksi GPS lokasi.');
      return;
    }
    setPatrolGpsLoading(true);
    setPatrolError('');

    const onSuccess = (pos: GeolocationPosition) => {
      setPatrolLat(Number(pos.coords.latitude.toFixed(6)));
      setPatrolLng(Number(pos.coords.longitude.toFixed(6)));
      markSessionGeoGranted();
      setPatrolGpsLoading(false);
    };

    const onFinalError = (err: GeolocationPositionError) => {
      setPatrolGpsLoading(false);
      if (err.code === 1) {
        setPatrolError(
          isRunningInIframe()
            ? 'Izin lokasi GPS ditolak atau diblokir di frame pratinjau. Izinkan lewat kartu Izin Perangkat di atas atau buka di tab baru.'
            : 'Izin lokasi GPS ditolak browser. Aktifkan izin lokasi lewat ikon gembok bilah alamat atau tuliskan lokasi secara manual.'
        );
      } else {
        setPatrolError('Sinyal GPS belum terbaca. Pastikan GPS/Wi-Fi aktif lalu coba lagi, atau tuliskan lokasi secara manual.');
      }
    };

    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (err) => {
        if (err.code !== err.PERMISSION_DENIED) {
          navigator.geolocation.getCurrentPosition(onSuccess, onFinalError, {
            enableHighAccuracy: false,
            timeout: 10000,
            maximumAge: 120000,
          });
        } else {
          onFinalError(err);
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handlePatrolPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPatrolError('Lampiran temuan patroli harus berupa file gambar (JPG/PNG/WebP).');
      return;
    }
    setPatrolError('');
    try {
      const compressed = await compressImageFile(file, 960);
      setPatrolFotoUrl(compressed);
    } catch {
      setPatrolError('Gagal memproses foto temuan patroli. Coba pilih foto lain.');
    }
  };

  const handleRespondDisposition = async (decision: 'Diterima' | 'Ditolak') => {
    if (!selectedReport || dispositionActionLoading) return;
    const trimmedReason = rejectDisposisiReason.trim();
    if (decision === 'Ditolak' && trimmedReason.length < 3) {
      setError('Alasan penolakan disposisi wajib diisi (minimal 3 karakter).');
      return;
    }
    setDispositionActionLoading(true);
    setMessage('');
    setError('');
    try {
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodeURIComponent(selectedReport.id)}/assign/respond`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            decision,
            reason: decision === 'Ditolak' ? trimmedReason : undefined,
          }),
        }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      setShowRejectDisposisiForm(false);
      setRejectDisposisiReason('');
      setMessage(
        decision === 'Diterima'
          ? `Disposisi tiket ${res.report.ticketNumber} telah Anda terima. Silakan lanjutkan tindak lanjut lapangan.`
          : `Pengajuan penolakan disposisi tiket ${res.report.ticketNumber} telah dikirim. Status disposisi tetap aktif sampai disetujui oleh Super Admin / Admin Kelurahan.`
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setDispositionActionLoading(false);
    }
  };

  const handleOfficerStageStep = async (stage: OfficerStage) => {
    if (!selectedReport) return;
    const stageOrder: OfficerStage[] = ['Menuju Lokasi', 'Sedang Ditangani', 'Selesai'];
    const currentIdx = selectedReport.officerStage
      ? stageOrder.indexOf(selectedReport.officerStage)
      : -1;
    const targetIdx = stageOrder.indexOf(stage);
    if (targetIdx <= currentIdx) return;

    const ok = await confirmAction({
      title: 'Konfirmasi Status Lapangan',
      message: `Apakah Anda yakin ingin mengubah status menjadi ${stage}?`,
      confirmLabel: 'Ya, Lanjutkan',
      cancelLabel: 'Batal',
      variant: stage === 'Selesai' ? 'primary' : 'warning',
    });
    if (!ok) return;

    setStageUpdating(stage);
    setMessage('');
    setError('');
    const encodedReportId = encodeURIComponent(selectedReport.id);
    const payload = {
      stage,
      catatan: catatan.trim() || undefined,
      fotoUrl: fotoUrl || undefined,
    };

    const queueStageDraft = async () => {
      await enqueueOfflineDraft({
        userId: user.id,
        type: 'officer_stage',
        endpoint: `/api/reports/${encodedReportId}/officer-stage`,
        method: 'PATCH',
        body: payload,
        label: `Status ${stage} · ${selectedReport.ticketNumber}`,
      });
      await refreshOfflineDrafts();
      setCatatan('');
      setFotoUrl('');
      setMessage(
        `Sinyal sedang blank spot / offline. Pembaruan status "${stage}" (${selectedReport.ticketNumber}) disimpan di Draft Lokal dan akan otomatis terkirim saat sinyal kembali stabil.`
      );
    };

    if (!navigator.onLine) {
      await queueStageDraft();
      setStageUpdating(null);
      return;
    }

    try {
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodedReportId}/officer-stage`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      setTahap(res.report.tahap);
      setCatatan('');
      setFotoUrl('');
      setMessage(
        stage === 'Selesai'
          ? `Tiket ${res.report.ticketNumber} selesai ditangani dan masuk ke Arsip Pengaduan.`
          : `Status petugas pada tiket ${res.report.ticketNumber} diperbarui: ${stage}.`
      );
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        await queueStageDraft();
      } else {
        setError((err as Error).message);
      }
    } finally {
      setStageUpdating(null);
    }
  };

  const handleSubmitUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReport) return;
    setSubmitting(true);
    setMessage('');
    setError('');
    const encodedReportId = encodeURIComponent(selectedReport.id);
    const payload = {
      tahap,
      catatan,
      fotoUrl: fotoUrl || undefined,
    };

    const queueProgressDraft = async () => {
      await enqueueOfflineDraft({
        userId: user.id,
        type: 'report_progress',
        endpoint: `/api/reports/${encodedReportId}/progress`,
        method: 'POST',
        body: payload,
        label: `Progres ${selectedReport.ticketNumber} (${tahap})`,
      });
      await refreshOfflineDrafts();
      setCatatan('');
      setFotoUrl('');
      setMessage(
        `Sinyal sedang blank spot / offline. Catatan & foto progres ${selectedReport.ticketNumber} disimpan di Draft Lokal HP dan akan otomatis terkirim saat sinyal stabil.`
      );
    };

    if (!navigator.onLine) {
      await queueProgressDraft();
      setSubmitting(false);
      return;
    }

    try {
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodedReportId}/progress`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      setCatatan('');
      setFotoUrl('');
      setMessage(
        tahap === 'Selesai'
          ? `Laporan ${res.report.ticketNumber} selesai ditangani dan masuk ke Arsip Pengaduan.`
          : `Update progres laporan ${res.report.ticketNumber} berhasil dikirim.`
      );
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        await queueProgressDraft();
      } else {
        setError((err as Error).message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    setActMessage('');
    setActError('');

    if (actBatchQueue.length > 0) {
      const formHasData = Boolean(
        actJudul.trim() || actLokasi.trim() || actDeskripsi.trim() || actFotoUrls.length > 0
      );
      const batchItems = actBatchQueue.map((item) => ({
        judul: item.judul,
        deskripsi: item.deskripsi,
        lokasi: item.lokasi,
        jenisKegiatan: item.jenisKegiatan,
        jenisLainnya: item.jenisLainnya,
        fotoUrl: item.fotoUrls[0],
        fotoUrls: item.fotoUrls,
        unitTugas: actUnit,
        namaAnggota: actNamaAnggota || user.namaLengkap,
      }));
      if (formHasData) {
        if (actJudul.trim().length < 3 || actLokasi.trim().length < 3) {
          setActError(
            'Lengkapi Judul & Lokasi Kegiatan di form aktif (min. 3 huruf), atau kosongkan form untuk langsung mengirim seluruh antrean.'
          );
          return;
        }
        if (actFotoUrls.length === 0) {
          setActError(
            'Tambahkan minimal 1 foto pada form aktif, atau kosongkan form untuk langsung mengirim seluruh antrean.'
          );
          return;
        }
        if (actJenis === 'Lainnya' && !actJenisLainnya.trim()) {
          setActError('Sebutkan jenis kegiatan pada kolom Lainnya.');
          return;
        }
        batchItems.push({
          judul: actJudul.trim(),
          deskripsi: actDeskripsi.trim() || undefined,
          lokasi: actLokasi.trim(),
          jenisKegiatan: actJenis,
          jenisLainnya: actJenis === 'Lainnya' ? actJenisLainnya.trim() : undefined,
          fotoUrl: actFotoUrls[0],
          fotoUrls: [...actFotoUrls],
          unitTugas: actUnit,
          namaAnggota: actNamaAnggota || user.namaLengkap,
        });
      }
      setActSubmitting(true);
      try {
        const res = await apiFetch<{ activities: ActivityReport[]; count: number }>(
          '/api/activities/batch',
          {
            method: 'POST',
            body: JSON.stringify({ items: batchItems }),
          }
        );
        setActivities((prev) => [...res.activities, ...prev]);
        setActBatchQueue([]);
        if (formHasData) {
          setActJudul('');
          setActDeskripsi('');
          setActLokasi('');
          setActJenisLainnya('');
          setActFotoUrls([]);
        }
        setActMessage(
          `${res.count} laporan kegiatan dalam antrean berhasil dikirim sekaligus.`
        );
      } catch (err) {
        setActError((err as Error).message);
      } finally {
        setActSubmitting(false);
      }
      return;
    }

    if (actFotoUrls.length === 0) {
      setActError('Minimal 1 foto kegiatan wajib dilampirkan sebelum mengirim laporan.');
      return;
    }
    if (actJenis === 'Lainnya' && !actJenisLainnya.trim()) {
      setActError('Sebutkan jenis kegiatan pada kolom Lainnya.');
      return;
    }

    const payload = {
      judul: actJudul,
      deskripsi: actDeskripsi || undefined,
      fotoUrl: actFotoUrls[0],
      fotoUrls: actFotoUrls,
      lokasi: actLokasi,
      jenisKegiatan: actJenis,
      jenisLainnya: actJenis === 'Lainnya' ? actJenisLainnya : undefined,
      unitTugas: actUnit,
      namaAnggota: actNamaAnggota || user.namaLengkap,
    };

    const queueActivityDraft = async () => {
      await enqueueOfflineDraft({
        userId: user.id,
        type: 'activity',
        endpoint: '/api/activities',
        method: 'POST',
        body: payload,
        label: `Giat: ${actJudul}`,
      });
      await refreshOfflineDrafts();
      setActJudul('');
      setActDeskripsi('');
      setActLokasi('');
      setActJenisLainnya('');
      setActFotoUrls([]);
      setActMessage(
        'Sinyal sedang blank spot / offline. Foto dan catatan kegiatan disimpan di Draft Lokal HP dan otomatis terkirim saat sinyal kembali stabil.'
      );
    };

    setActSubmitting(true);
    if (!navigator.onLine) {
      await queueActivityDraft();
      setActSubmitting(false);
      return;
    }

    try {
      const res = await apiFetch<{ activity: ActivityReport; sentGroups?: string[] }>('/api/activities', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setActivities((prev) => [res.activity, ...prev]);
      setActJudul('');
      setActDeskripsi('');
      setActLokasi('');
      setActJenisLainnya('');
      setActFotoUrls([]);
      const targetText = res.sentGroups?.some((g) => g.startsWith('group:kelurahan:'))
        ? 'Grup Kelurahan & Grup Koordinasi Gabungan'
        : 'Grup Koordinasi Gabungan & Grup Satgas Linmas';
      setActMessage(
        `Laporan kegiatan lapangan (${actFotoUrls.length} foto) terkirim langsung ke Admin dan ${targetText}.`
      );
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        await queueActivityDraft();
      } else {
        setActError((err as Error).message);
      }
    } finally {
      setActSubmitting(false);
    }
  };

  const handleSubmitPatrol = async (e: React.FormEvent) => {
    e.preventDefault();
    setPatrolMessage('');
    setPatrolError('');

    if (patrolJudul.trim().length < 4 || patrolLokasi.trim().length < 4 || patrolDeskripsi.trim().length < 8) {
      setPatrolError('Judul (min. 4 huruf), lokasi (min. 4 huruf), dan uraian temuan (min. 8 huruf) wajib diisi lengkap.');
      return;
    }

    const payload = {
      judul: patrolJudul.trim(),
      kelurahan: patrolKelurahan,
      kategori: patrolKategori,
      urgensi: patrolUrgensi,
      lokasi: patrolLokasi.trim(),
      deskripsi: patrolDeskripsi.trim(),
      latitude: patrolLat,
      longitude: patrolLng,
      fotoUrl: patrolFotoUrl || undefined,
    };

    const queuePatrolDraft = async () => {
      await enqueueOfflineDraft({
        userId: user.id,
        type: 'patrol',
        endpoint: '/api/patrol-findings',
        method: 'POST',
        body: payload,
        label: `Temuan Patroli: ${patrolJudul.trim()}`,
      });
      await refreshOfflineDrafts();
      setPatrolJudul('');
      setPatrolLokasi('');
      setPatrolDeskripsi('');
      setPatrolFotoUrl('');
      setPatrolMessage(
        'Area susah sinyal / offline terdeteksi. Foto & catatan temuan patroli disimpan aman di Draft Lokal HP dan otomatis terkirim saat sinyal stabil.'
      );
    };

    setPatrolSubmitting(true);
    if (!navigator.onLine) {
      await queuePatrolDraft();
      setPatrolSubmitting(false);
      return;
    }

    try {
      const res = await apiFetch<{ finding: PatrolReport; sentGroups?: string[] }>('/api/patrol-findings', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setPatrolFindings((prev) => [res.finding, ...prev]);
      setPatrolJudul('');
      setPatrolLokasi('');
      setPatrolDeskripsi('');
      setPatrolFotoUrl('');
      const targetText = res.sentGroups?.some((g) => g.startsWith('group:kelurahan:'))
        ? 'Grup Kelurahan & Grup Koordinasi Gabungan'
        : 'Grup Koordinasi Gabungan & Grup Satgas Linmas';
      setPatrolMessage(
        `Temuan kejadian berhasil dikirim langsung ke Admin dan ${targetText}.`
      );
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        await queuePatrolDraft();
      } else {
        setPatrolError((err as Error).message);
      }
    } finally {
      setPatrolSubmitting(false);
    }
  };

  const handleLeavePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setLeaveError('Lampiran bukti izin harus berupa file gambar (JPG/PNG/WebP).');
      return;
    }
    setLeaveError('');
    try {
      const compressed = await compressImageFile(file, 960);
      setLeaveFotoUrl(compressed);
    } catch {
      setLeaveError('Gagal memproses foto lampiran izin. Coba pilih file gambar lain.');
    }
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeaveMessage('');
    setLeaveError('');

    if (leaveJenis === 'Izin Lainnya' && !leaveJenisLainnya.trim()) {
      setLeaveError('Sebutkan jenis keperluan pada kolom Izin Lainnya.');
      return;
    }
    if (leaveTglSelesai < leaveTglMulai) {
      setLeaveError('Tanggal selesai tidak boleh lebih awal dari tanggal mulai izin.');
      return;
    }

    setLeaveSubmitting(true);
    try {
      const res = await apiFetch<{ leave: LeaveRequest }>('/api/leaves', {
        method: 'POST',
        body: JSON.stringify({
          jenisIzin: leaveJenis,
          jenisLainnya: leaveJenis === 'Izin Lainnya' ? leaveJenisLainnya : undefined,
          tanggalMulai: leaveTglMulai,
          tanggalSelesai: leaveTglSelesai,
          keterangan: leaveKeterangan,
          unitTugas: leaveUnit,
          namaAnggota: leaveNamaAnggota || user.namaLengkap,
          fotoUrl: leaveFotoUrl || undefined,
        }),
      });
      setLeaves((prev) => [res.leave, ...prev]);
      setLeaveJenisLainnya('');
      setLeaveKeterangan('');
      setLeaveFotoUrl('');
      setLeaveMessage(`Pengajuan ${res.leave.jenisIzin} berhasil dikirim dan menunggu persetujuan Admin.`);
    } catch (err) {
      setLeaveError((err as Error).message);
    } finally {
      setLeaveSubmitting(false);
    }
  };

  const switchMode = (
    mode:
      | 'pengaduan'
      | 'arsip'
      | 'absensi'
      | 'kegiatan'
      | 'patroli'
      | 'izin'
      | 'info_khusus'
      | 'chat_pimpinan'
      | 'operasional'
  ) => {
    setActiveMode(mode);
    setSearchParams(mode === 'pengaduan' ? {} : { tab: mode });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const anggotaMenuGroups: DashboardMenuGroup[] = [
    {
      title: 'Tugas & Laporan',
      items: [
        {
          id: 'pengaduan',
          label: 'Tindak Lanjut Pengaduan',
          icon: FileText,
          badge: activeReports.length,
          onClick: () => switchMode('pengaduan'),
        },
        {
          id: 'arsip',
          label: 'Arsip Pengaduan',
          icon: Archive,
          badge: archivedReports.length,
          onClick: () => switchMode('arsip'),
        },
        {
          id: 'patroli',
          label: 'Temuan Patroli Rutin',
          icon: Compass,
          badge: patrolFindings.length,
          onClick: () => switchMode('patroli'),
        },
      ],
    },
    {
      title: 'Absensi & Kegiatan',
      items: [
        {
          id: 'absensi',
          label: 'Absensi & Jadwal Piket',
          icon: CalendarClock,
          onClick: () => switchMode('absensi'),
        },
        {
          id: 'kegiatan',
          label: 'Laporan Kegiatan Lapangan',
          icon: ClipboardCheck,
          badge: activities.length,
          onClick: () => switchMode('kegiatan'),
        },
        {
          id: 'izin',
          label: 'Menu Izin Anggota',
          icon: CalendarOff,
          badge: leaves.length,
          onClick: () => switchMode('izin'),
        },
        {
          id: 'operasional',
          label: 'Koreksi, Tukar Shift & Alat',
          icon: Wrench,
          onClick: () => switchMode('operasional'),
        },
      ],
    },
    {
      title: 'Komunikasi',
      items: [
        {
          id: 'chat_pimpinan',
          label: 'Chat Pimpinan',
          icon: MessageSquare,
          badge: internalChatUnread > 0 ? internalChatUnread : undefined,
          badgeTone: internalChatUnread > 0 ? 'amber' : 'default',
          onClick: () => switchMode('chat_pimpinan'),
        },
      ],
    },
  ];

  return (
    <div className="page-canvas">
      <div
        className={`relative mx-auto w-full ${
          activeMode === 'chat_pimpinan'
            ? 'space-y-2.5 px-2.5 py-2.5 sm:px-4 sm:py-3 lg:px-5 lg:py-3'
            : 'space-y-5 px-4 py-5 sm:px-6 lg:px-5 lg:py-6'
        }`}
      >
      {/* Top bar petugas lapangan (mobile/tablet) */}
      <header className="theme-hero-panel relative z-30 rounded-2xl border p-3 text-white sm:p-3.5 lg:hidden">
        <div className="flex flex-col gap-2.5">
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-mint-400/25 bg-mint-400/15 text-mint-300">
                <ShieldCheck className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-mono text-[10px] font-bold tracking-wider text-mint-300 uppercase">
                  {isLinmasRw ? `Linmas RW ${user.rw || '-'}` : unitLabel}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <h1 className="font-display max-w-full truncate text-sm font-extrabold leading-tight text-white">
                    {user.namaLengkap}
                  </h1>
                  {!isLinmasRw && memberScheduleBadge && (
                    <DutyStatusBadge
                      variant={memberScheduleBadge.variant}
                      label={memberScheduleBadge.label}
                      sublabel={memberScheduleBadge.sublabel}
                      code={memberScheduleBadge.code}
                      title={memberScheduleBadge.title}
                      surface="dark"
                      size="sm"
                      className="shrink-0"
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Menu Dropdown Utama di Atas (Mobile/Tablet) */}
            <nav aria-label="Menu Dashboard Anggota" className="shrink-0">
              <DashboardMenuDropdown
                ariaLabel="Menu Dashboard Anggota"
                caption="Pilih Menu Anggota"
                activeId={activeMode}
                theme="dark"
                wide
                alertCount={internalChatUnread}
                groups={anggotaMenuGroups}
              />
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2">
            <button
              type="button"
              onClick={async () => {
                if (myKta) {
                  setKtaOpen(true);
                  return;
                }
                try {
                  const res = await apiFetch<{ kta: KtaCard | null }>('/api/kta/me', {
                    cache: 'no-store',
                  });
                  if (res.kta) {
                    setMyKta(res.kta);
                    setKtaOpen(true);
                  } else {
                    setError('Data KTA Anda belum tersedia atau telah dihapus oleh Super Admin.');
                  }
                } catch (err) {
                  setError(
                    err instanceof Error ? err.message : 'Gagal memuat data KTA dari server.'
                  );
                }
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-mint-300/40 bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap text-white transition-colors hover:bg-emerald-500"
            >
              <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-lime-glow" />
              <span>{isLinmasRw ? 'KTA RW' : 'KTA'}</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode('pengaduan')}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors ${
                activeMode === 'pengaduan'
                  ? 'border-amber-300/70 bg-amber-500/30 text-white'
                  : 'border-amber-300/40 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
              }`}
            >
              <FileText className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span>Pengaduan</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode('absensi')}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                activeMode === 'absensi'
                  ? 'border-mint-300/60 bg-mint-400/20 text-white'
                  : 'border-white/15 bg-white/[0.08] text-slate-100 hover:bg-white/[0.15]'
              }`}
            >
              <CalendarClock className="h-3.5 w-3.5 shrink-0 text-mint-300" />
              <span>Absensi</span>
            </button>
            <Link
              to="/pengaturan"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-slate-200 transition-colors hover:bg-slate-800"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Profil</span>
            </Link>
            <button
              type="button"
              onClick={() => void handleLogoutAnggota()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-red-400/35 bg-red-500/15 px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-red-200 transition-colors hover:bg-red-500/25"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Desktop 2-column layout */}
      <div className="lg:flex lg:items-start lg:gap-4">
        <aside className="hidden shrink-0 self-start lg:sticky lg:top-[4.5rem] lg:block lg:max-h-[calc(100dvh-5.25rem)] lg:w-[248px] lg:overflow-y-auto lg:pr-0.5 sidebar-scroll xl:w-[260px]">
          <DashboardSidebarMenu
            ariaLabel="Menu Dashboard Anggota"
            caption="Pilih Menu Anggota"
            activeId={activeMode}
            theme="dark"
            groups={anggotaMenuGroups}
            headerSlot={
              <div className="space-y-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-mint-400/25 bg-mint-400/15 text-mint-300">
                    <ShieldCheck className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-mono text-[10px] font-bold tracking-wider text-mint-300 uppercase">
                      {isLinmasRw ? `Linmas RW ${user.rw || '-'}` : unitLabel}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                      <h1 className="font-display max-w-full truncate text-sm font-extrabold leading-tight text-white">
                        {user.namaLengkap}
                      </h1>
                      {!isLinmasRw && memberScheduleBadge && (
                        <DutyStatusBadge
                          variant={memberScheduleBadge.variant}
                          label={memberScheduleBadge.label}
                          sublabel={memberScheduleBadge.sublabel}
                          code={memberScheduleBadge.code}
                          title={memberScheduleBadge.title}
                          surface="dark"
                          size="sm"
                          className="shrink-0"
                        />
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      if (myKta) {
                        setKtaOpen(true);
                        return;
                      }
                      try {
                        const res = await apiFetch<{ kta: KtaCard | null }>('/api/kta/me', {
                          cache: 'no-store',
                        });
                        if (res.kta) {
                          setMyKta(res.kta);
                          setKtaOpen(true);
                        } else {
                          setError('Data KTA Anda belum tersedia atau telah dihapus oleh Super Admin.');
                        }
                      } catch (err) {
                        setError(
                          err instanceof Error ? err.message : 'Gagal memuat data KTA dari server.'
                        );
                      }
                    }}
                    className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-mint-300/40 bg-emerald-600 px-2 py-1.5 text-[11px] font-bold whitespace-nowrap text-white transition-colors hover:bg-emerald-500"
                  >
                    <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-lime-glow" />
                    <span>{isLinmasRw ? 'KTA RW' : 'Lihat KTA'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('pengaduan')}
                    className={`inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors ${
                      activeMode === 'pengaduan'
                        ? 'border-amber-300/70 bg-amber-500/30 text-white'
                        : 'border-amber-300/40 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span>Laporan Pengaduan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('absensi')}
                    className={`inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      activeMode === 'absensi'
                        ? 'border-mint-300/60 bg-mint-400/20 text-white'
                        : 'border-white/15 bg-white/[0.08] text-slate-100 hover:bg-white/[0.15]'
                    }`}
                  >
                    <CalendarClock className="h-3.5 w-3.5 shrink-0 text-mint-300" />
                    <span>Absensi</span>
                  </button>
                  <Link
                    to="/pengaturan"
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap text-slate-200 transition-colors hover:bg-slate-800"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    <span>Profil</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleLogoutAnggota()}
                    className="col-span-2 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-red-400/35 bg-red-500/15 px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap text-red-200 transition-colors hover:bg-red-500/25"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Logout Keluar Akun</span>
                  </button>
                </div>
              </div>
            }
          />
        </aside>

        <div className="min-w-0 flex-1 space-y-5">

      {/* Instruksi Darurat Massal dari Super Admin */}
      {emergencyAlerts.length > 0 && (
        <section className="rounded-xl border border-red-800 bg-red-700 p-4 text-white">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Siren className="h-5 w-5 animate-pulse text-amber-200" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-red-950 uppercase">
                    {emergencyAlerts[0].severity}
                  </span>
                  <span className="text-[11px] font-mono text-red-100 tabular-nums">
                    {formatDateIndo(emergencyAlerts[0].createdAt, true)}
                  </span>
                </div>
                <h2 className="font-display text-sm font-extrabold sm:text-base">
                  {emergencyAlerts[0].title}
                </h2>
                <p className="text-xs leading-relaxed text-red-50">{emergencyAlerts[0].message}</p>
                <p className="text-[11px] text-red-200">
                  Instruksi oleh: <strong className="text-white">{emergencyAlerts[0].createdBy}</strong>
                </p>
              </div>
            </div>
            {emergencyAlerts.length > 1 && (
              <span className="self-start rounded-full bg-black/25 px-3 py-1 text-[11px] font-semibold whitespace-nowrap text-red-100">
                +{emergencyAlerts.length - 1} siaran darurat lainnya
              </span>
            )}
          </div>
        </section>
      )}

      {/* Penugasan Acara Besar / Acara Khusus Hari Ini dari Admin Kecamatan */}
      {activeMode !== 'absensi' && activeMode !== 'chat_pimpinan' && (
        <AnggotaEventDutyCard
          compact={activeMode !== 'pengaduan'}
          onAttendanceChanged={(nextStatus) => {
            if (nextStatus) setDutyStatus(nextStatus);
            void fetchReports();
          }}
        />
      )}

      {/* Info Khusus Anggota tampil eksklusif sebagai Pop-up & Teks Berjalan (Marquee) di GlobalLayout */}

      {/* Status Koneksi & Draft Offline Lokal (Blank Spot Auto-Sync) */}
      {(!isOnline || offlineDrafts.length > 0 || syncNotice) && (
        <section
          className={`rounded-2xl border p-4 space-y-3 ${
            !isOnline
              ? 'border-amber-300 bg-amber-50 text-amber-950'
              : offlineDrafts.length > 0
                ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                : 'border-emerald-200 bg-white text-emerald-900'
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  !isOnline ? 'bg-amber-400 text-slate-950' : 'bg-emerald-700 text-white'
                }`}
              >
                {isOnline ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
              </div>
              <div className="space-y-0.5 text-xs">
                <p className="font-bold">
                  {!isOnline
                    ? 'Mode Offline Aktif (Area Susah Sinyal / Blank Spot)'
                    : offlineDrafts.length > 0
                      ? `${offlineDrafts.length} Draft Laporan Siap Dikirim ke Server`
                      : 'Sinkronisasi Draft Lokal Selesai'}
                </p>
                <p className="opacity-90 leading-relaxed">
                  {syncNotice ||
                    (!isOnline
                      ? 'Foto dan catatan kegiatan/patroli/progres tetap dapat dikirim dan disimpan aman di memori HP. Sistem akan mengirim otomatis begitu sinyal stabil.'
                      : 'Tekan tombol sinkronkan atau tunggu beberapa detik hingga semua draft lokal terkirim.')}
                </p>
              </div>
            </div>

            {offlineDrafts.length > 0 && isOnline && (
              <button
                type="button"
                onClick={handleSyncDrafts}
                disabled={syncingDrafts}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-900 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncingDrafts ? 'animate-spin' : ''}`} />
                {syncingDrafts ? 'Mengirim Draft...' : `Kirim ${offlineDrafts.length} Draft Sekarang`}
              </button>
            )}
          </div>

          {offlineDrafts.length > 0 && (
            <div className="space-y-1.5 border-t border-black/10 pt-2.5">
              {offlineDrafts.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white/80 px-3 py-2 text-xs border border-slate-200"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{d.label}</p>
                    <p className="text-[11px] text-slate-500">
                      Disimpan {formatDateIndo(d.createdAt, true)}
                      {d.lastError ? ` · Gagal sementara: ${d.lastError}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await removeOfflineDraft(d.id);
                      refreshOfflineDrafts();
                    }}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50"
                    title="Hapus draft lokal"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Banner notifikasi HP dan browser (tab pengaduan) */}
      {activeMode === 'pengaduan' && notifPermission !== 'granted' && !inAppNotifActive && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <p className="text-xs text-amber-950 leading-relaxed">
              {notifPermission === 'default'
                ? 'Aktifkan notifikasi perangkat agar disposisi laporan langsung muncul di HP dan lonceng.'
                : 'Aktifkan Mode Aplikasi agar bunyi peringatan dan pop-up disposisi tetap aktif di layar.'}
            </p>
          </div>
          {notifPermission === 'default' ? (
            <button
              type="button"
              onClick={() => enableDeviceNotifications()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold whitespace-nowrap text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl shrink-0 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              Aktifkan Notifikasi HP
            </button>
          ) : (
            <button
              type="button"
              onClick={() => enableInAppNotifications({ playSound: true, showToast: true })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold whitespace-nowrap text-white bg-ink-950 hover:bg-emerald-900 rounded-xl shrink-0 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 text-mint-300" />
              Aktifkan Mode Aplikasi
            </button>
          )}
        </div>
      )}

      {activeMode === 'info_khusus' ? (
        <section className="rounded-3xl border border-slate-200/80 bg-white p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-800 text-mint-300">
                <Megaphone className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-lg font-extrabold text-ink-950">
                  Informasi Khusus &amp; Pengumuman Resmi ({specialAnnouncements.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Acara kegiatan, jadwal rapat, daftar ulang / lamaran per tahun, dan arahan khusus untuk{' '}
                  <strong>{unitLabel}</strong>.
                </p>
              </div>
            </div>
          </div>

          {specialAnnouncements.length === 0 ? (
            <div className="py-9 text-center rounded-2xl border border-dashed border-slate-200 text-sm text-slate-500">
              Belum ada informasi khusus atau pengumuman resmi yang ditujukan untuk satuan tugas Anda saat ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {specialAnnouncements.map((ann) => {
                const targetBadge =
                  ann.targetScope === 'semua'
                    ? 'Semua (Satgas & Satlinmas)'
                    : ann.targetScope === 'satgas'
                      ? 'Khusus Satgas Linmas Kecamatan'
                      : ann.targetScope === 'satlinmas'
                        ? 'Khusus Satlinmas Kelurahan'
                        : `Khusus Satlinmas Kel. ${ann.targetKelurahan}`;
                return (
                  <article
                    key={ann.id}
                    className={`rounded-2xl border p-5 space-y-3 ${
                      ann.isImportant
                        ? 'border-amber-300 bg-amber-50/40'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {ann.isImportant && (
                          <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-extrabold text-ink-950 uppercase">
                            Penting
                          </span>
                        )}
                        <span className="rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-900">
                          {ann.category}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-500">
                        {formatDateIndo(ann.createdAt, true)}
                      </span>
                    </div>

                    <h3 className="font-display text-base font-extrabold text-ink-950">
                      {ann.title}
                    </h3>

                    {(ann.eventDate || ann.eventTime || ann.location) && (
                      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700">
                        {ann.eventDate && (
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays className="h-3.5 w-3.5 text-emerald-700" />
                            {ann.eventDate}
                          </span>
                        )}
                        {ann.eventTime && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-emerald-700" />
                            {ann.eventTime}
                          </span>
                        )}
                        {ann.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-emerald-700" />
                            {ann.location}
                          </span>
                        )}
                      </div>
                    )}

                    <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
                      {ann.content}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-[11px] text-slate-500">
                      <span>
                        Dari: <strong className="text-slate-700">{ann.createdByName}</strong>
                        {ann.createdByKelurahan
                          ? ` (Admin Satlinmas Kel. ${ann.createdByKelurahan})`
                          : ' (Super Admin Kecamatan)'}
                      </span>
                      <span className="rounded-full bg-slate-200/70 px-2.5 py-0.5 font-semibold text-slate-700">
                        {targetBadge}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : activeMode === 'chat_pimpinan' ? (
        <InternalChatPanel
          onUnreadChange={setInternalChatUnread}
          focusChannel={focusChannel}
          focusPeerName={focusPeerName}
          focusNonce={navNonce}
        />
      ) : activeMode === 'operasional' ? (
        <div className="rounded-3xl border border-slate-200 bg-white/95 p-4 sm:p-6 shadow-sm">
          <OperationalToolsPanel
            role="anggota"
            userId={user.id}
            userKelurahan={user.kelurahan}
          />
        </div>
      ) : activeMode === 'absensi' ? (
        <div className="space-y-5">
          <AnggotaEventDutyCard
            onAttendanceChanged={(nextStatus) => {
              if (nextStatus) setDutyStatus(nextStatus);
              void fetchReports();
            }}
          />
          <AttendanceWorkspace
            onAttendanceChanged={(nextStatus) => {
              if (nextStatus) setDutyStatus(nextStatus);
              void fetchReports();
              void refreshUser();
            }}
          />
        </div>
      ) : activeMode === 'pengaduan' || activeMode === 'arsip' ? (
        activeMode === 'pengaduan' &&
        user.role === 'anggota' &&
        !isLinmasRw &&
        dutyStatus &&
        !dutyStatus.isOnDuty &&
        activeReports.length === 0 ? (
          <section
            className={`relative space-y-4 overflow-hidden rounded-3xl border p-8 text-center sm:p-10 ${
              dutyStatus.dutyType === 'Izin'
                ? 'border-violet-200/80 bg-gradient-to-br from-violet-50 via-white to-white'
                : 'border-amber-200/70 bg-gradient-to-br from-amber-50 via-white to-white'
            }`}
          >
            <div
              className={`relative mx-auto flex h-14 w-14 items-center justify-center rounded-2xl shadow-lg ${
                dutyStatus.dutyType === 'Izin'
                  ? 'bg-violet-600 text-white shadow-violet-600/25'
                  : 'bg-amber-400 text-ink-950 shadow-amber-500/20'
              }`}
            >
              {dutyStatus.dutyType === 'Izin' ? (
                <CalendarOff className="h-7 w-7" />
              ) : (
                <ShieldAlert className="h-7 w-7" />
              )}
            </div>
            <div className="relative mx-auto max-w-xl space-y-2">
              {memberScheduleBadge && (
                <div className="flex justify-center">
                  <DutyStatusBadge
                    variant={memberScheduleBadge.variant}
                    label={memberScheduleBadge.label}
                    sublabel={memberScheduleBadge.sublabel}
                    code={memberScheduleBadge.code}
                    title={memberScheduleBadge.title}
                    surface="light"
                    size="sm"
                  />
                </div>
              )}
              <h2 className="font-display text-lg font-extrabold text-ink-950">
                {dutyStatus.dutyType === 'Izin'
                  ? 'Sedang Dalam Masa Izin (Disetujui Admin)'
                  : 'Tidak Ada Tindak Lanjut Pengaduan Aktif'}
              </h2>
              <p className="text-sm text-slate-600">
                Saat ini akun Anda berstatus <strong>{dutyStatus.label}</strong> dan belum memiliki
                disposisi pengaduan aktif. Jika Anda mendapat disposisi dari Admin Kecamatan atau
                Admin Kelurahan, laporan akan otomatis tampil di sini.
              </p>
            </div>
            <div className="relative flex flex-wrap items-center justify-center gap-3 pt-1">
              {dutyStatus.dutyType === 'Izin' ? (
                <button
                  type="button"
                  onClick={() => switchMode('izin')}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-violet-700 px-5 py-2.5 text-xs font-bold text-white transition-all hover:bg-violet-800"
                >
                  <CalendarOff className="h-4 w-4 text-violet-200" />
                  Lihat Detail Izin Saya
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => switchMode('absensi')}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-ink-950 px-5 py-2.5 text-xs font-bold text-white transition-all hover:bg-ink-800"
                >
                  <CalendarClock className="h-4 w-4 text-mint-300" />
                  Buka Absensi &amp; Jadwal Piket
                </button>
              )}
              <button
                type="button"
                onClick={() => switchMode('kegiatan')}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
              >
                <ClipboardCheck className="h-4 w-4" />
                Buka Laporan Kegiatan Lapangan
              </button>
            </div>
          </section>
        ) : (activeMode === 'pengaduan' ? activeReports.length === 0 : archivedReports.length === 0) ? (
          <section className="relative space-y-3 overflow-hidden rounded-3xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50 via-white to-white p-8 text-center sm:p-10">
            <div className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-lg shadow-emerald-700/20">
              {activeMode === 'arsip' ? (
                <Archive className="h-7 w-7" />
              ) : (
                <ClipboardCheck className="h-7 w-7" />
              )}
            </div>
            <div className="relative mx-auto max-w-xl space-y-1.5">
              <h2 className="font-display text-lg font-extrabold text-ink-950">
                {activeMode === 'arsip'
                  ? 'Belum Ada Arsip Pengaduan Selesai'
                  : archivedReports.length > 0
                    ? 'Semua Pengaduan Aktif Sudah Selesai Ditangani'
                    : isLinmasRw
                      ? 'Belum Ada Disposisi Pengaduan dari Admin Kelurahan'
                      : 'Belum Ada Pengaduan yang Ditunjuk'}
              </h2>
              <p className="text-sm text-slate-600">
                {activeMode === 'arsip'
                  ? 'Tugas pengaduan yang telah Anda selesaikan akan tersimpan otomatis di arsip ini.'
                  : archivedReports.length > 0
                    ? `Seluruh ${archivedReports.length} tugas pengaduan yang ditunjuk telah selesai dan masuk ke Arsip Pengaduan.`
                    : isLinmasRw
                      ? `Sebagai Linmas RW ${user.rw || '-'} Kel. ${user.kelurahan || lockedUnit}, Anda memiliki akses terbatas di tingkat RW dan hanya menerima laporan masyarakat yang didisposisikan oleh Admin Kelurahan.`
                      : `Status Anda saat ini aktif (${dutyStatus?.label || 'Bertugas'}), namun belum ada laporan pengaduan aktif yang ditunjuk untuk ditangani akun Anda.`}
              </p>
              {activeMode === 'pengaduan' && archivedReports.length > 0 && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => switchMode('arsip')}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                  >
                    <Archive className="h-4 w-4" />
                    Buka Arsip Pengaduan ({archivedReports.length})
                  </button>
                </div>
              )}
            </div>
          </section>
        ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left List of Reports */}
          <div className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-5 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold tracking-wider text-ink-950 uppercase">
                {activeMode === 'arsip'
                  ? `Arsip Selesai (${filteredReports.length})`
                  : `Tugas Aktif (${filteredReports.length})`}
              </h2>
              <select
                value={filterUrgensi}
                onChange={(e) => setFilterUrgensi(e.target.value)}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-emerald-500 focus:outline-none"
              >
                <option value="Semua">Semua Urgensi</option>
                {URGENSI_LIST.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari tiket, lokasi, atau kelurahan..."
                className="field py-2 pl-9 text-xs"
              />
            </div>

            {activeMode !== 'arsip' && (pendingConfirmCount > 0 || onlyPendingConfirm) && (
              <button
                type="button"
                onClick={() => setOnlyPendingConfirm((v) => !v)}
                className={`w-full cursor-pointer rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-colors ${
                  onlyPendingConfirm
                    ? 'border-amber-500 bg-amber-500 text-white'
                    : 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
                }`}
              >
                {onlyPendingConfirm
                  ? `Menampilkan Menunggu Konfirmasi Saya (${pendingConfirmCount}): Klik untuk Semua`
                  : `Menunggu Konfirmasi Saya (${pendingConfirmCount})`}
              </button>
            )}

            <div className="max-h-[640px] space-y-2.5 overflow-y-auto pr-0.5">
              {filteredReports.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  Tidak ada laporan yang cocok dengan filter pencarian.
                </div>
              ) : (
              filteredReports.map((rep) => {
                const active = selectedReport?.id === rep.id;
                const isDone = rep.tahap === 'Selesai' || Boolean(rep.kasusDitutup);
                const isDaruratActive = rep.urgensi === 'Darurat' && !isDone;
                const isTinggiActive = rep.urgensi === 'Tinggi' && !isDone;
                const isAssignedToMe =
                  Array.isArray(rep.assignedUserIds) && rep.assignedUserIds.includes(user.id);
                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => {
                      setSelectedReport(rep);
                      setTahap(rep.tahap);
                      setMessage('');
                      setError('');
                    }}
                    className={`relative w-full cursor-pointer space-y-1 overflow-hidden rounded-2xl border p-4 text-left transition-all ${
                      active
                        ? isDaruratActive
                          ? 'border-red-500 bg-red-50/90'
                          : isTinggiActive
                            ? 'border-amber-500 bg-amber-50/85'
                            : 'border-emerald-500/40 bg-emerald-50/70'
                        : isDaruratActive
                          ? 'border-red-300 bg-red-50/60 hover:-translate-y-0.5 hover:border-red-400 hover:bg-red-50'
                          : isTinggiActive
                            ? 'border-amber-300 bg-amber-50/45 hover:-translate-y-0.5 hover:border-amber-400 hover:bg-amber-50/80'
                            : 'border-slate-200/80 bg-slate-50/70 hover:-translate-y-0.5 hover:border-emerald-300/60 hover:bg-white'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute inset-y-0 left-0 w-1.5 ${
                        isDaruratActive
                          ? 'bg-gradient-to-b from-red-600 via-rose-500 to-amber-500'
                          : isTinggiActive
                            ? 'bg-gradient-to-b from-amber-500 via-orange-400 to-amber-300'
                            : active
                              ? 'bg-gradient-to-b from-emerald-500 via-mint-400 to-lime-glow'
                              : 'bg-transparent'
                      }`}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold text-emerald-800">{rep.ticketNumber}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide ${
                            isAssignedToMe
                              ? 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                              : 'bg-sky-100 text-sky-900 border border-sky-200'
                          }`}
                        >
                          {isAssignedToMe ? 'Disposisi Anda' : 'Pantauan Piket'}
                        </span>
                        {!isDone && isAssignedToMe && !rep.dispositionResponses?.[user.id] && (
                          <span className="rounded-full border border-amber-400 bg-amber-100 px-2 py-0.5 text-[9px] font-extrabold uppercase text-amber-950">
                            Belum Konfirmasi
                          </span>
                        )}
                        {!isDone &&
                          isAssignedToMe &&
                          rep.dispositionResponses?.[user.id]?.status === 'Ditolak' &&
                          (!rep.dispositionResponses[user.id].approvalStatus ||
                            rep.dispositionResponses[user.id].approvalStatus === 'Menunggu') && (
                            <span className="rounded-full border border-amber-500 bg-amber-200 px-2 py-0.5 text-[9px] font-extrabold uppercase text-amber-950">
                              Menunggu Persetujuan
                            </span>
                          )}
                        {!isDone && (() => {
                          const sla = computeReportSla(rep);
                          return (
                            <span
                              title={sla.label}
                              className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                                sla.state === 'overdue'
                                  ? 'border-red-300 bg-red-100 text-red-800'
                                  : sla.state === 'warning'
                                    ? 'border-amber-300 bg-amber-100 text-amber-900'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              }`}
                            >
                              <Timer className="h-2.5 w-2.5" />
                              {sla.shortLabel}
                            </span>
                          );
                        })()}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          rep.urgensi === 'Darurat'
                            ? isDone
                              ? 'bg-red-100 text-red-700'
                              : 'bg-red-600 text-white shadow-sm'
                            : rep.urgensi === 'Tinggi'
                              ? isDone
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-amber-500 text-white shadow-sm'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {isDaruratActive && <Siren className="h-3 w-3 animate-pulse" />}
                        {isTinggiActive && <AlertTriangle className="h-3 w-3" />}
                        {isDaruratActive
                          ? 'PRIORITAS DARURAT'
                          : isTinggiActive
                            ? 'PRIORITAS TINGGI'
                            : rep.urgensi}
                      </span>
                    </div>
                    <p className="font-display mt-1 line-clamp-2 text-sm font-bold text-ink-950">
                      {rep.judul}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>
                        Kel. {rep.kelurahan} · <strong className={isDone ? 'text-emerald-700' : 'text-slate-700'}>{rep.tahap}</strong>
                      </span>
                      <span className="shrink-0 text-[10px]">{formatDateIndo(rep.createdAt, true)}</span>
                    </div>
                  </button>
                );
              })
              )}
            </div>
          </div>

          {/* Right Update Progress Form */}
          <div className="min-w-0 space-y-5 rounded-3xl border border-slate-200/80 bg-white p-6 lg:col-span-7">
            {!selectedReport ? (
              <p className="py-9 text-center text-sm text-slate-500">
                Pilih laporan di sebelah kiri untuk memperbarui progres penanganan lapangan.
              </p>
            ) : (
              <>
                <div className="min-w-0 space-y-2 border-b border-slate-200 pb-4">
                  <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono font-bold text-emerald-800">
                      {selectedReport.ticketNumber}
                    </span>
                    {selectedReport.urgensi === 'Darurat' && selectedReport.tahap !== 'Selesai' && !selectedReport.kasusDitutup && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white uppercase">
                        <Siren className="h-3 w-3 animate-pulse" />
                        Prioritas Utama Darurat
                      </span>
                    )}
                    {(() => {
                      const detailSla = computeReportSla(selectedReport);
                      return (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            detailSla.state === 'overdue'
                              ? 'border-red-300 bg-red-50 text-red-800'
                              : detailSla.state === 'warning'
                                ? 'border-amber-300 bg-amber-50 text-amber-900'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          }`}
                        >
                          <Timer className="h-3 w-3" />
                          {detailSla.label}
                        </span>
                      );
                    })()}
                    <span aria-hidden="true">·</span>
                    <span>Kel. {selectedReport.kelurahan}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex min-w-0 max-w-full items-start gap-1 break-words [overflow-wrap:anywhere]">
                      <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                      <span className="min-w-0 break-words [overflow-wrap:anywhere]">{selectedReport.lokasi}</span>
                    </span>
                    {typeof selectedReport.latitude === 'number' &&
                      typeof selectedReport.longitude === 'number' && (
                        <a
                          href={`https://www.google.com/maps?q=${selectedReport.latitude},${selectedReport.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          <Navigation className="h-3 w-3" />
                          Petunjuk Arah GPS
                        </a>
                      )}
                  </div>
                  <h2 className="font-display text-xl font-extrabold break-words [overflow-wrap:anywhere] text-ink-950">
                    {selectedReport.judul}
                  </h2>
                  <p className="mt-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-700 whitespace-pre-line break-words [overflow-wrap:anywhere]">
                    {selectedReport.isiLaporan}
                  </p>
                  {(() => {
                    const citizenPhotos =
                      Array.isArray(selectedReport.fotoUrls) && selectedReport.fotoUrls.length > 0
                        ? selectedReport.fotoUrls.slice(0, 3)
                        : selectedReport.fotoUrl
                          ? [selectedReport.fotoUrl]
                          : [];
                    if (citizenPhotos.length === 0) return null;
                    return (
                      <div className="mt-3 space-y-2">
                        <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-slate-500 uppercase">
                          Foto Bukti Kejadian dari Pelapor ({citizenPhotos.length} Foto)
                        </p>
                        <div
                          className={`grid gap-2.5 ${
                            citizenPhotos.length === 1
                              ? 'grid-cols-1 max-w-sm'
                              : citizenPhotos.length === 2
                                ? 'grid-cols-2 max-w-lg'
                                : 'grid-cols-2 sm:grid-cols-3'
                          }`}
                        >
                          {citizenPhotos.map((src, idx) => (
                            <button
                              key={`${idx}-${src.slice(0, 24)}`}
                              type="button"
                              onClick={() =>
                                setReportPhotoPreview({
                                  src,
                                  caption: `Foto bukti ${idx + 1}/${citizenPhotos.length} · ${selectedReport.ticketNumber}`,
                                })
                              }
                              className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 cursor-pointer text-left"
                            >
                              <img
                                src={src}
                                alt={`Foto bukti kejadian ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                className="h-40 w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
width={640} height={400} />
                              <span className="absolute bottom-2 left-2 rounded-md bg-ink-950/75 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                                Foto {idx + 1}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {activeMode === 'arsip' ? (
                  <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950">
                    <Archive className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    <div>
                      <p className="font-bold">Laporan Sudah Selesai &amp; Tersimpan di Arsip Pengaduan</p>
                      <p className="mt-0.5 text-[11px] text-emerald-800">
                        Penanganan lapangan untuk tiket ini telah selesai. Riwayat progres lengkap
                        tercatat di bawah ini.
                      </p>
                    </div>
                  </div>
                ) : !(
                    Array.isArray(selectedReport.assignedUserIds) &&
                    selectedReport.assignedUserIds.includes(user.id)
                  ) ? (
                  <div className="flex items-start gap-2.5 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-xs text-sky-950">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
                    <div>
                      <p className="font-bold">Mode Pantauan Anggota Piket</p>
                      <p className="mt-0.5 text-[11px] text-sky-800">
                        Anda dapat memantau detail kejadian dan progres laporan ini karena sedang bertugas piket.
                        {selectedReport.assignedNames && selectedReport.assignedNames.length > 0
                          ? ` Petugas disposisi saat ini: ${selectedReport.assignedNames.join(', ')}.`
                          : ' Pembaruan progres lapangan aktif setelah Admin mendisposisikan tiket ini ke akun Anda.'}
                      </p>
                    </div>
                  </div>
                ) : (
                <>
                {/* Konfirmasi Terima / Tolak Disposisi Tugas */}
                {(() => {
                  const myResp = selectedReport.dispositionResponses?.[user.id];
                  const isAccepted = myResp?.status === 'Diterima';
                  const isPendingReject =
                    myResp?.status === 'Ditolak' &&
                    (!myResp.approvalStatus || myResp.approvalStatus === 'Menunggu');
                  const isRejectDenied =
                    myResp?.status === 'Ditolak' && myResp.approvalStatus === 'Ditolak';
                  return (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-extrabold uppercase tracking-wider text-amber-950">
                            Konfirmasi Disposisi Tugas
                          </p>
                          <p className="text-[11px] text-amber-900">
                            {isAccepted
                              ? 'Anda telah menerima disposisi tugas untuk tiket ini.'
                              : isPendingReject
                                ? 'Pengajuan penolakan sedang menunggu persetujuan Super Admin / Admin Kelurahan. Status disposisi masih AKTIF sampai disetujui.'
                                : isRejectDenied
                                  ? `Pengajuan penolakan Anda ditolak${myResp?.approvedBy ? ` oleh ${myResp.approvedBy}` : ''}. Status disposisi tetap AKTIF.${myResp?.approvalNote ? ` Catatan: ${myResp.approvalNote}` : ''}`
                                  : 'Konfirmasikan apakah Anda siap menerima atau perlu mengajukan penolakan disposisi beserta alasannya (wajib persetujuan atasan).'}
                          </p>
                          {isPendingReject && myResp?.reason && (
                            <p className="mt-1 text-[11px] font-medium text-amber-950">
                              Alasan diajukan: {myResp.reason}
                            </p>
                          )}
                        </div>
                        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                          {isAccepted ? (
                            <>
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100 px-3 py-1 text-[11px] font-bold text-emerald-900">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Disposisi Diterima
                              </span>
                              <button
                                type="button"
                                disabled={dispositionActionLoading}
                                onClick={() => setShowRejectDisposisiForm((v) => !v)}
                                className="cursor-pointer rounded-xl border border-rose-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                              >
                                {showRejectDisposisiForm ? 'Batal' : 'Ajukan Tolak / Lepas Tugas'}
                              </button>
                            </>
                          ) : isPendingReject ? (
                            <>
                              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400 bg-amber-200/80 px-3 py-1 text-[11px] font-bold text-amber-950">
                                Menunggu Persetujuan Tolak
                              </span>
                              <button
                                type="button"
                                disabled={dispositionActionLoading}
                                onClick={() => handleRespondDisposition('Diterima')}
                                className="cursor-pointer rounded-xl bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                              >
                                {dispositionActionLoading ? 'Memproses...' : 'Batalkan & Terima'}
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={dispositionActionLoading}
                                onClick={() => handleRespondDisposition('Diterima')}
                                className="cursor-pointer rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                              >
                                {dispositionActionLoading ? 'Memproses...' : 'Terima Disposisi'}
                              </button>
                              <button
                                type="button"
                                disabled={dispositionActionLoading}
                                onClick={() => setShowRejectDisposisiForm((v) => !v)}
                                className="cursor-pointer rounded-xl border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                              >
                                {showRejectDisposisiForm ? 'Batal' : 'Tolak Disposisi'}
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {showRejectDisposisiForm && (
                        <div className="rounded-xl border border-rose-200 bg-white p-3 space-y-2">
                          <label className="block text-[11px] font-bold text-rose-900">
                            Alasan Penolakan Disposisi (Wajib)
                          </label>
                          <textarea
                            rows={2}
                            maxLength={300}
                            value={rejectDisposisiReason}
                            onChange={(e) => setRejectDisposisiReason(e.target.value)}
                            placeholder="Contoh: Sedang menangani kejadian darurat lain di lokasi berbeda / sedang sakit / di luar jangkauan."
                            className="w-full rounded-lg border border-rose-200 px-3 py-2 text-xs text-slate-800 focus:border-rose-400 focus:outline-none"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setShowRejectDisposisiForm(false);
                                setRejectDisposisiReason('');
                              }}
                              className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Tutup
                            </button>
                            <button
                              type="button"
                              disabled={dispositionActionLoading || rejectDisposisiReason.trim().length < 3}
                              onClick={() => handleRespondDisposition('Ditolak')}
                              className="cursor-pointer rounded-xl bg-rose-600 px-3.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                            >
                              {dispositionActionLoading ? 'Mengirim...' : 'Kirim Penolakan'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Tombol Alur Cepat 1x Tekan: Menuju Lokasi -> Sedang Ditangani -> Selesai */}
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Wrench className="h-4 w-4 text-emerald-800" />
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-950">
                        Update Cepat Status Lapangan (1x Tekan)
                      </h3>
                    </div>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-emerald-900 border border-emerald-200">
                      Status Saat Ini: {selectedReport.officerStage || 'Belum Dimulai'}
                    </span>
                  </div>

                  {selectedReport.dispositionResponses?.[user.id]?.status === 'Ditolak' &&
                    (!selectedReport.dispositionResponses[user.id].approvalStatus ||
                      selectedReport.dispositionResponses[user.id].approvalStatus === 'Menunggu') && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-950">
                        Pengajuan penolakan disposisi Anda masih menunggu persetujuan atasan. Jika Anda tetap melanjutkan penanganan, tekan tombol <strong>Batalkan &amp; Terima</strong> di atas agar status tercatat jelas.
                      </div>
                    )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {OFFICER_STAGE_STEPS.map((item, idx) => {
                      const currentIdx = OFFICER_STAGE_STEPS.findIndex(
                        (s) => s.stage === selectedReport.officerStage
                      );
                      const isDoneOrActive = currentIdx >= idx;
                      const isCurrent = selectedReport.officerStage === item.stage;
                      const isLocked = currentIdx >= idx || selectedReport.tahap === 'Selesai';
                      const isLoading = stageUpdating === item.stage;
                      return (
                        <button
                          key={item.stage}
                          type="button"
                          disabled={stageUpdating !== null || isLocked}
                          onClick={() => handleOfficerStageStep(item.stage)}
                          title={isLocked ? `Tahap ${item.stage} sudah terkunci` : `Ubah status ke ${item.stage}`}
                          className={`flex flex-col items-start gap-0.5 rounded-xl border p-3 text-left transition-all ${
                            isLocked ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'
                          } disabled:opacity-65 ${
                            isCurrent
                              ? 'border-emerald-700 bg-emerald-800 text-white shadow-sm'
                              : isDoneOrActive
                                ? 'border-emerald-400 bg-emerald-100 text-emerald-950'
                                : 'border-slate-300 bg-white text-slate-800 hover:border-emerald-500 hover:bg-emerald-50'
                          }`}
                        >
                          <span className="text-xs font-extrabold flex items-center gap-1.5">
                            {isCurrent || isDoneOrActive ? (
                              <CheckCircle2 className={`h-3.5 w-3.5 shrink-0 ${isCurrent ? 'text-mint-300' : 'text-emerald-700'}`} />
                            ) : null}
                            {isLoading ? 'Memproses...' : item.title}
                          </span>
                          <span
                            className={`text-[11px] ${
                              isCurrent ? 'text-emerald-100' : 'text-slate-500'
                            }`}
                          >
                            {item.subtitle}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-emerald-900">
                    Tekan langsung tombol di atas untuk memperbarui progres secara berurutan (catatan/foto di bawah opsional ikut terlampir jika diisi).
                  </p>
                </div>

                {message && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{message}</span>
                  </div>
                )}

                {error && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleSubmitUpdate} className="space-y-4">
                  <div>
                    <label className="field-label">Perbarui Tahapan Penanganan</label>
                    <select
                      value={tahap}
                      onChange={(e) => setTahap(e.target.value as TahapLaporan)}
                      className="field font-medium"
                    >
                      {TAHAPAN_TRANSPARANSI.map((t, idx) => {
                        const curIdx = TAHAPAN_TRANSPARANSI.indexOf(selectedReport.tahap);
                        const isBackward = curIdx !== -1 && idx < curIdx;
                        return (
                          <option key={t} value={t} disabled={isBackward}>
                            {isBackward ? `${t} (sudah dilewati)` : t}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label className="field-label">Laporan Update Progres Lapangan</label>
                    <textarea
                      required
                      rows={3}
                      value={catatan}
                      onChange={(e) => setCatatan(e.target.value)}
                      placeholder="Jelaskan tindakan penanganan yang dilakukan di lokasi..."
                      className="field"
                    />
                  </div>

                  <div>
                    <label className="field-label">Foto Dokumentasi Lapangan</label>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-ink-950 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-900">
                        <Camera className="h-4 w-4 text-mint-300" />
                        Ambil Kamera Langsung
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handlePhotoUpload}
                          className="hidden"
                        />
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-200">
                        <ImageIcon className="h-4 w-4" />
                        Pilih dari Galeri
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handlePhotoUpload}
                          className="hidden"
                        />
                      </label>
                      {fotoUrl && (
                        <img
                          src={fotoUrl}
                          alt="Pratinjau dokumentasi"
                          className="h-16 w-16 rounded-xl border border-slate-300 object-cover"
width={64} height={64} />
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-ink-950 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Send className="h-4 w-4 text-mint-300" />
                      {submitting ? 'Mengirim Progres...' : 'Kirim Update Progres'}
                    </button>
                  </div>
                </form>
                </>
                )}

                <div className="space-y-2.5 border-t border-slate-200 pt-4">
                  <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Riwayat Progres Sebelumnya
                  </h3>
                  {selectedReport.progressHistory.map((item) => (
                    <div
                      key={item.id}
                      className="space-y-1 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span className="text-emerald-900">{item.tahap}</span>
                        <span className="font-mono text-slate-500 tabular-nums">
                          {formatDateIndo(item.timestamp, true)}
                        </span>
                      </div>
                      <p className="text-slate-700">{item.catatan}</p>
                      <p className="text-slate-500">Oleh: {item.updatedBy}</p>
                      {item.fotoUrl && (
                        <img
                          src={item.fotoUrl}
                          alt="Dokumentasi"
                          referrerPolicy="no-referrer"
                          className="mt-1.5 max-h-36 rounded-lg border border-slate-200"
width={640} height={400} />
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
        )
      ) : activeMode === 'kegiatan' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Form: Laporan Kegiatan Satgas Linmas & Satlinmas */}
          <section className="lg:col-span-5 bg-white border border-slate-200/80 rounded-3xl p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Tambah Laporan Kegiatan
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Dokumentasi giat lapangan Satgas Linmas Kecamatan maupun Satlinmas Kelurahan yang langsung dipantau Super Admin.
              </p>
            </div>

            {actMessage && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{actMessage}</span>
              </div>
            )}

            {actError && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{actError}</span>
              </div>
            )}

            <form
              onSubmit={handleSubmitActivity}
              noValidate={actBatchQueue.length > 0}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Satuan Pelaksana (Otomatis Sesuai Akun)
                </label>
                <div className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold bg-slate-100 text-slate-900 flex items-center justify-between gap-2">
                  <span>{unitLabel}</span>
                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Personel Pelaksana (Otomatis Sesuai Akun)
                </label>
                <div className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-bold bg-slate-100 text-slate-900 flex items-center justify-between gap-2">
                  <span>{user.namaLengkap}</span>
                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Judul Kegiatan *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={actJudul}
                  onChange={(e) => setActJudul(e.target.value)}
                  placeholder="Contoh: Monitoring PKL Jalan Pasir Impun"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Jenis Kegiatan *
                </label>
                <select
                  value={actJenis}
                  onChange={(e) => setActJenis(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium bg-white focus:outline-none focus:border-emerald-700"
                >
                  {jenisKegiatanOptions.map((j) => (
                    <option key={j} value={j}>
                      {j}
                    </option>
                  ))}
                </select>

                {actJenis === 'Lainnya' && (
                  <input
                    type="text"
                    required
                    value={actJenisLainnya}
                    onChange={(e) => setActJenisLainnya(e.target.value)}
                    placeholder="Tuliskan jenis kegiatan lainnya..."
                    className="mt-2.5 w-full px-3.5 py-2.5 border border-emerald-400 bg-emerald-50/40 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Lokasi Kegiatan *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={actLokasi}
                  onChange={(e) => setActLokasi(e.target.value)}
                  placeholder="Contoh: Simpang Jl. Pasir Impun - Sindangjaya"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Deskripsi Kegiatan (Opsional)
                </label>
                <textarea
                  rows={3}
                  value={actDeskripsi}
                  onChange={(e) => setActDeskripsi(e.target.value)}
                  placeholder="Catatan pelaksanaan kegiatan, situasi lapangan, atau hasil penertiban (boleh dikosongkan)..."
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Foto Dokumentasi Kegiatan * (Bisa Banyak Foto, Maks. 8)
                  </label>
                  <span className="font-mono text-[11px] font-bold text-emerald-800">
                    {actFotoUrls.length}/8 foto
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl cursor-pointer transition-colors">
                    <Camera className="w-3.5 h-3.5 text-mint-300" />
                    Ambil Kamera
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleActivityPhotoUpload}
                      className="hidden"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl cursor-pointer transition-colors">
                    <ImageIcon className="w-3.5 h-3.5" />
                    Pilih Banyak Foto Galeri
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleActivityPhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {actFotoUrls.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActFotoUrls([])}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Hapus Semua
                    </button>
                  )}
                </div>
                {actFotoUrls.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1">
                    {actFotoUrls.map((url, idx) => (
                      <div key={`act-photo-${idx}`} className="relative group">
                        <img
                          src={url}
                          alt={`Foto kegiatan ${idx + 1}`}
                          className="h-20 w-full object-cover rounded-xl border border-slate-200"
width={640} height={400} />
                        <button
                          type="button"
                          onClick={() =>
                            setActFotoUrls((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label={`Hapus foto ${idx + 1}`}
                          className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white shadow-sm cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="submit"
                  disabled={actSubmitting}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-xs font-bold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {actSubmitting
                    ? 'Mengirim...'
                    : actBatchQueue.length > 0
                      ? `Kirim Semua (${actBatchQueue.length} Antrean)`
                      : 'Kirim 1 Laporan'}
                </button>
                <button
                  type="button"
                  disabled={actSubmitting}
                  onClick={handleAddActivityToBatch}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-xs font-bold text-emerald-950 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  + Antrekan Sekaligus ({actBatchQueue.length})
                </button>
              </div>
            </form>

            {actBatchQueue.length > 0 && (
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-950">
                    <Layers className="w-4 h-4 text-emerald-700" />
                    Antrean Laporan Sekaligus ({actBatchQueue.length} kegiatan)
                  </div>
                  <button
                    type="button"
                    onClick={() => setActBatchQueue([])}
                    className="text-[11px] font-semibold text-red-700 hover:underline cursor-pointer"
                  >
                    Kosongkan
                  </button>
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {actBatchQueue.map((item, idx) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-white border border-emerald-200 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-900">
                          {idx + 1}. {item.judul}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">
                          {item.lokasi} · {item.fotoUrls.length} foto
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setActBatchQueue((prev) => prev.filter((q) => q.id !== item.id))
                        }
                        className="shrink-0 text-red-600 hover:text-red-800 cursor-pointer p-1"
                        title="Hapus dari antrean"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={actSubmitting}
                  onClick={handleSubmitBatchActivities}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-extrabold text-ink-950 bg-mint-400 hover:bg-mint-300 disabled:opacity-60 rounded-xl shadow-xs cursor-pointer transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  {actSubmitting
                    ? 'Mengirim Semua Laporan...'
                    : `Kirim Semua (${actBatchQueue.length} Laporan) Sekaligus`}
                </button>
              </div>
            )}
          </section>

          {/* Right Log: Daftar Laporan Kegiatan Terkirim */}
          <section className="lg:col-span-7 bg-white border border-slate-200/80 rounded-3xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Riwayat Laporan Kegiatan ({filteredActivities.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pantauan laporan kegiatan Satgas Linmas Kecamatan &amp; Satlinmas Kelurahan.
                </p>
              </div>
              <select
                value={actFilterUnit}
                onChange={(e) => setActFilterUnit(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold bg-white"
              >
                <option value="Semua">Semua Satuan</option>
                <option value="Satgas Linmas Kecamatan">Satgas Linmas Kecamatan</option>
                <option value="Satlinmas Kelurahan">Semua Satlinmas Kelurahan</option>
                {UNIT_ABSENSI_LIST.filter((u) => u !== 'Satgas Linmas Kecamatan').map((u) => (
                  <option key={u} value={u}>
                    Satlinmas Kel. {u}
                  </option>
                ))}
              </select>
            </div>

            {filteredActivities.length === 0 ? (
              <div className="py-9 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
                Belum ada laporan kegiatan untuk filter satuan yang dipilih.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredActivities.map((act) => {
                  const jenisLabel =
                    act.jenisKegiatan === 'Lainnya' && act.jenisLainnya
                      ? `Lainnya: ${act.jenisLainnya}`
                      : act.jenisKegiatan;
                  const unitDisplay =
                    act.unitTugas === 'Satgas Linmas Kecamatan'
                      ? 'Satgas Linmas Kecamatan'
                      : `Satlinmas Kel. ${act.unitTugas}`;

                  return (
                    <article
                      key={act.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-bold text-emerald-900">{unitDisplay}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-700">{jenisLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatDateIndo(act.createdAt, true)}
                            </span>
                          </div>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            {act.judul}
                          </h3>
                        </div>

                        <span
                          className={`text-xs font-bold shrink-0 ${
                            act.statusPantauan === 'Terpantau'
                              ? 'text-emerald-800'
                              : 'text-amber-700'
                          }`}
                        >
                          {act.statusPantauan === 'Terpantau'
                            ? 'Terpantau Super Admin'
                            : 'Menunggu Pantauan'}
                        </span>
                      </div>

                      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span>
                          Personel: <strong className="text-slate-900">{act.namaAnggota}</strong>
                        </span>
                        <span className="inline-flex min-w-0 max-w-full items-start gap-1 break-words [overflow-wrap:anywhere]">
                          <MapPin className="mt-0.5 w-3.5 h-3.5 shrink-0 text-slate-400" />
                          <span className="min-w-0 break-words [overflow-wrap:anywhere]">{act.lokasi}</span>
                        </span>
                      </div>

                      {act.deskripsi && (
                        <p className="text-xs text-slate-700 leading-relaxed break-words [overflow-wrap:anywhere] bg-white p-3 rounded-lg border border-slate-200">
                          {act.deskripsi}
                        </p>
                      )}

                      {(() => {
                        const photos =
                          Array.isArray(act.fotoUrls) && act.fotoUrls.length > 0
                            ? act.fotoUrls
                            : act.fotoUrl
                              ? [act.fotoUrl]
                              : [];
                        if (photos.length === 0) {
                          return (
                            <div className="flex items-center gap-2 text-xs text-slate-500 bg-white px-3 py-2.5 rounded-lg border border-slate-200">
                              <ImageIcon className="w-4 h-4 text-slate-400 shrink-0" />
                              <span>Arsip kegiatan lapangan (tanpa lampiran foto)</span>
                            </div>
                          );
                        }
                        if (photos.length === 1) {
                          return (
                            <img
                              src={photos[0]}
                              alt={act.judul}
                              referrerPolicy="no-referrer"
                              className="w-full max-h-56 object-cover rounded-xl border border-slate-200"
width={640} height={400} />
                          );
                        }
                        return (
                          <div className="space-y-1.5">
                            <p className="text-[11px] font-semibold text-slate-500">
                              {photos.length} Foto Dokumentasi Kegiatan
                            </p>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                              {photos.map((src, idx) => (
                                <img
                                  key={`${act.id}-p-${idx}`}
                                  src={src}
                                  alt={`${act.judul} (${idx + 1})`}
                                  referrerPolicy="no-referrer"
                                  className="h-32 w-full object-cover rounded-xl border border-slate-200"
width={640} height={400} />
                              ))}
                            </div>
                          </div>
                        );
                      })()}

                      {act.catatanAdmin && (
                        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950">
                          <strong>Arahan Super Admin:</strong> {act.catatanAdmin}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {activeMode === 'patroli' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Form: Lapor Temuan Masalah Saat Patroli Rutin */}
          <section className="lg:col-span-5 bg-white border border-slate-200/80 rounded-3xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Lapor Temuan Patroli Rutin
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Catat kendala atau potensi kerawanan di lapangan saat patroli rutin meski belum ada laporan warga. Mendukung mode offline (Draft Lokal).
                </p>
              </div>
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                  isOnline
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-100 text-amber-900 border border-amber-300'
                }`}
              >
                {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                {isOnline ? 'Online' : 'Offline Draft'}
              </span>
            </div>

            {patrolMessage && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{patrolMessage}</span>
              </div>
            )}

            {patrolError && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{patrolError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitPatrol} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Judul Temuan Lapangan *
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  value={patrolJudul}
                  onChange={(e) => setPatrolJudul(e.target.value)}
                  placeholder="Contoh: Pohon Rawan Tumbang di Bahu Jalan"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Kelurahan Wilayah *
                  </label>
                  <select
                    value={isSatgasKecamatanUser ? patrolKelurahan : user.kelurahan || patrolKelurahan}
                    disabled={!isSatgasKecamatanUser}
                    onChange={(e) => setPatrolKelurahan(e.target.value as Kelurahan)}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium bg-white focus:outline-none focus:border-emerald-700 disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed"
                  >
                    {KELURAHAN_LIST.map((k) => (
                      <option key={k} value={k}>
                        Kel. {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Tingkat Urgensi *
                  </label>
                  <select
                    value={patrolUrgensi}
                    onChange={(e) => setPatrolUrgensi(e.target.value as PatrolReport['urgensi'])}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium bg-white focus:outline-none focus:border-emerald-700"
                  >
                    {URGENSI_LIST.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Kategori Temuan *
                </label>
                <select
                  value={patrolKategori}
                  onChange={(e) => setPatrolKategori(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium bg-white focus:outline-none focus:border-emerald-700"
                >
                  {PATROL_KATEGORI_LIST.map((kat) => (
                    <option key={kat} value={kat}>
                      {kat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Lokasi / Titik Koordinat *
                  </label>
                  <button
                    type="button"
                    onClick={handleDetectPatrolGps}
                    disabled={patrolGpsLoading}
                    className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-60"
                  >
                    <Navigation className="h-3 w-3 shrink-0" />
                    <span>{patrolGpsLoading ? 'Mengambil...' : 'Ambil GPS'}</span>
                  </button>
                </div>
                <input
                  type="text"
                  required
                  minLength={4}
                  value={patrolLokasi}
                  onChange={(e) => setPatrolLokasi(e.target.value)}
                  placeholder="Contoh: Jl. Sindangjaya RT 03/RW 05 dekat Jembatan"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
                />
                {typeof patrolLat === 'number' && typeof patrolLng === 'number' && (
                  <p className="font-mono text-[11px] text-emerald-800">
                    Koordinat GPS terpasang: {patrolLat}, {patrolLng}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Uraian Temuan Masalah *
                </label>
                <textarea
                  required
                  minLength={8}
                  rows={3}
                  value={patrolDeskripsi}
                  onChange={(e) => setPatrolDeskripsi(e.target.value)}
                  placeholder="Jelaskan kondisi di lapangan, potensi bahaya, dan kebutuhan tindak lanjut..."
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Foto Dokumentasi Temuan (Opsional)
                </label>
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl cursor-pointer transition-colors">
                    <Camera className="w-4 h-4 text-mint-300" />
                    Ambil Foto Kamera
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePatrolPhotoUpload}
                      className="hidden"
                    />
                  </label>
                  <label className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl cursor-pointer transition-colors">
                    <ImageIcon className="w-4 h-4" />
                    {patrolFotoUrl ? 'Ganti dari Galeri' : 'Pilih dari Galeri'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePatrolPhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {patrolFotoUrl && (
                    <button
                      type="button"
                      onClick={() => setPatrolFotoUrl('')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Hapus Foto
                    </button>
                  )}
                </div>
                {patrolFotoUrl && (
                  <img
                    src={patrolFotoUrl}
                    alt="Pratinjau Temuan Patroli"
                    className="mt-2 w-full max-h-52 object-cover rounded-xl border border-slate-200"
width={640} height={400} />
                )}
              </div>

              <button
                type="submit"
                disabled={patrolSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-white bg-emerald-900 hover:bg-emerald-950 disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {patrolSubmitting
                  ? 'Menyimpan...'
                  : isOnline
                    ? 'Kirim Temuan Patroli'
                    : 'Simpan ke Draft Lokal (Offline)'}
              </button>
            </form>
          </section>

          {/* Right Log: Daftar Temuan Patroli Rutin */}
          <section className="lg:col-span-7 bg-white border border-slate-200/80 rounded-3xl p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Riwayat Temuan Patroli Saya ({patrolFindings.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Temuan langsung dipantau oleh Admin Kelurahan terkait dan Super Admin Kecamatan Mandalajati.
              </p>
            </div>

            {patrolFindings.length === 0 ? (
              <div className="py-9 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
                Belum ada temuan patroli rutin yang dilaporkan dari akun Anda.
              </div>
            ) : (
              <div className="space-y-4">
                {patrolFindings.map((item) => {
                  const statusTone =
                    item.status === 'Selesai'
                      ? 'bg-emerald-100 text-emerald-900 border-emerald-200'
                      : item.status === 'Ditindaklanjuti'
                        ? 'bg-amber-100 text-amber-900 border-amber-200'
                        : 'bg-slate-100 text-slate-800 border-slate-200';
                  return (
                    <article
                      key={item.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-bold text-emerald-900">Kel. {item.kelurahan}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-700">{item.kategori}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                item.urgensi === 'Darurat'
                                  ? 'bg-red-100 text-red-700'
                                  : item.urgensi === 'Tinggi'
                                    ? 'bg-amber-100 text-amber-700'
                                    : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {item.urgensi}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatDateIndo(item.createdAt, true)}
                            </span>
                          </div>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            {item.judul}
                          </h3>
                        </div>

                        <span className={`text-xs font-bold px-2.5 py-1 rounded-lg border shrink-0 ${statusTone}`}>
                          {item.status}
                        </span>
                      </div>

                      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex min-w-0 max-w-full items-start gap-1 break-words [overflow-wrap:anywhere]">
                          <MapPin className="mt-0.5 w-3.5 h-3.5 shrink-0 text-slate-400" />
                          <span className="min-w-0 break-words [overflow-wrap:anywhere]">{item.lokasi}</span>
                        </span>
                        {typeof item.latitude === 'number' && typeof item.longitude === 'number' && (
                          <a
                            href={`https://www.google.com/maps?q=${item.latitude},${item.longitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-800 hover:underline"
                          >
                            <Navigation className="w-3 h-3" />
                            {item.latitude}, {item.longitude}
                          </a>
                        )}
                      </div>

                      <p className="text-xs text-slate-700 leading-relaxed bg-white p-3 rounded-lg border border-slate-200">
                        {item.deskripsi}
                      </p>

                      {item.fotoUrl && (
                        <img
                          src={item.fotoUrl}
                          alt={item.judul}
                          referrerPolicy="no-referrer"
                          className="w-full max-h-56 object-cover rounded-xl border border-slate-200"
width={640} height={400} />
                      )}

                      {item.catatanAdmin && (
                        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950">
                          <strong>Tindak Lanjut {item.ditindakOleh || 'Admin'}:</strong> {item.catatanAdmin}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {activeMode === 'izin' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Form: Pengajuan Izin Anggota Satgas Linmas & Satlinmas Kelurahan */}
          <section className="lg:col-span-5 bg-white border border-slate-200/80 rounded-3xl p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Ajukan Izin Anggota
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Formulir izin resmi Anggota Satgas Linmas Kecamatan &amp; Satlinmas Kelurahan (Izin
                Sakit, Izin Cuti, dan Izin Lainnya).
              </p>
            </div>

            {leaveMessage && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{leaveMessage}</span>
              </div>
            )}

            {leaveError && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{leaveError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitLeave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Satuan Tugas (Otomatis Sesuai Akun)
                </label>
                <div className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold bg-slate-100 text-slate-900 flex items-center justify-between gap-2">
                  <span>{unitLabel}</span>
                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Personel (Otomatis Sesuai Akun)
                </label>
                <div className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-bold bg-slate-100 text-slate-900 flex items-center justify-between gap-2">
                  <span>{user.namaLengkap}</span>
                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Jenis Izin *
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {JENIS_IZIN_LIST.map((jenis) => (
                    <button
                      key={jenis}
                      type="button"
                      onClick={() => setLeaveJenis(jenis)}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        leaveJenis === jenis
                          ? 'bg-amber-50 border-amber-600 text-amber-950'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {jenis}
                    </button>
                  ))}
                </div>

                {leaveJenis === 'Izin Lainnya' && (
                  <input
                    type="text"
                    required
                    value={leaveJenisLainnya}
                    onChange={(e) => setLeaveJenisLainnya(e.target.value)}
                    placeholder="Tuliskan jenis izin lainnya (misal: Urusan Keluarga / Dinas Luar)..."
                    className="mt-2.5 w-full px-3.5 py-2.5 border border-amber-400 bg-amber-50/40 rounded-xl text-sm focus:outline-none focus:border-amber-700"
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Tanggal Mulai *
                  </label>
                  <input
                    type="date"
                    required
                    value={leaveTglMulai}
                    onChange={(e) => setLeaveTglMulai(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Tanggal Selesai *
                  </label>
                  <input
                    type="date"
                    required
                    min={leaveTglMulai}
                    value={leaveTglSelesai}
                    onChange={(e) => setLeaveTglSelesai(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:border-emerald-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Keterangan / Alasan Izin *
                </label>
                <textarea
                  required
                  rows={3}
                  value={leaveKeterangan}
                  onChange={(e) => setLeaveKeterangan(e.target.value)}
                  placeholder="Jelaskan alasan pengajuan izin secara singkat dan jelas..."
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Lampiran Surat Dokter / Bukti Pendukung (Opsional)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl cursor-pointer transition-colors">
                    <Camera className="w-4 h-4" />
                    {leaveFotoUrl ? 'Ganti Lampiran Foto' : 'Unggah Foto / Surat Izin'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLeavePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {leaveFotoUrl && (
                    <button
                      type="button"
                      onClick={() => setLeaveFotoUrl('')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Hapus Lampiran
                    </button>
                  )}
                </div>
                {leaveFotoUrl && (
                  <img
                    src={leaveFotoUrl}
                    alt="Lampiran izin"
                    className="mt-2 w-full max-h-48 object-cover rounded-xl border border-slate-200"
width={640} height={400} />
                )}
              </div>

              <button
                type="submit"
                disabled={leaveSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {leaveSubmitting ? 'Mengirim Pengajuan...' : 'Kirim Pengajuan Izin'}
              </button>
            </form>
          </section>

          {/* Right Log: Riwayat Pengajuan Izin */}
          <section className="lg:col-span-7 bg-white border border-slate-200/80 rounded-3xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Riwayat Pengajuan Izin ({filteredLeaves.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pantau status persetujuan Izin Sakit, Izin Cuti, dan Izin Lainnya oleh Admin.
                </p>
              </div>
              <select
                value={leaveFilterJenis}
                onChange={(e) => setLeaveFilterJenis(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold bg-white"
              >
                <option value="Semua">Semua Jenis Izin</option>
                {JENIS_IZIN_LIST.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>

            {filteredLeaves.length === 0 ? (
              <div className="py-9 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
                Belum ada pengajuan izin yang tercatat pada akun Anda.
              </div>
            ) : (
              <div className="space-y-3.5">
                {filteredLeaves.map((lv) => {
                  const unitDisplay =
                    lv.unitTugas === 'Satgas Linmas Kecamatan'
                      ? 'Satgas Linmas Kecamatan'
                      : `Satlinmas Kel. ${lv.unitTugas}`;
                  const statusTone =
                    lv.status === 'Disetujui'
                      ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                      : lv.status === 'Ditolak'
                        ? 'text-red-800 bg-red-50 border-red-200'
                        : 'text-amber-800 bg-amber-50 border-amber-200';
                  return (
                    <article
                      key={lv.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-bold text-slate-900">{lv.namaAnggota}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-emerald-900">{unitDisplay}</span>
                          </div>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            {lv.jenisIzin}
                            {lv.jenisIzin === 'Izin Lainnya' && lv.jenisLainnya
                              ? `: ${lv.jenisLainnya}`
                              : ''}
                          </h3>
                        </div>

                        <span className={`text-xs font-bold px-2.5 py-1 rounded-lg border shrink-0 ${statusTone}`}>
                          {lv.status}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 font-mono tabular-nums">
                        Periode: <strong>{lv.tanggalMulai}</strong> s/d{' '}
                        <strong>{lv.tanggalSelesai}</strong>
                      </p>

                      <p className="text-xs text-slate-700 bg-white p-3 rounded-lg border border-slate-200">
                        {lv.keterangan}
                      </p>

                      {lv.fotoUrl && (
                        <img
                          src={lv.fotoUrl}
                          alt="Lampiran izin"
                          referrerPolicy="no-referrer"
                          className="max-h-48 rounded-xl border border-slate-200 object-cover"
width={640} height={400} />
                      )}

                      {lv.catatanAdmin && (
                        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950">
                          <strong>Catatan {lv.diprosesOleh || 'Admin'}:</strong> {lv.catatanAdmin}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
        </div>
      </div>
      </div>
      {ktaOpen && myKta && (
        <KtaCardModal
          kta={myKta}
          onClose={() => setKtaOpen(false)}
          onEdit={() => {
            setKtaOpen(false);
            void handleOpenEditKta();
          }}
        />
      )}
      {ktaEditOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-ink-950/75 p-3 backdrop-blur-sm sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Edit Nomor KTA, NIK, dan Tahun Pengangkatan"
          >
            <div className="flex max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:max-w-md sm:rounded-3xl">
              <div className="flex shrink-0 items-center justify-between gap-2 bg-ink-950 px-4 py-3 text-white">
                <div className="flex min-w-0 items-center gap-2">
                  <BadgeCheck className="h-4 w-4 shrink-0 text-mint-300" />
                  <h3 className="font-display truncate text-xs font-extrabold sm:text-sm">
                    Edit Nomor KTA, NIK &amp; Tahun Pengangkatan
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setKtaEditOpen(false)}
                  aria-label="Tutup modal edit KTA"
                  className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form onSubmit={handleSaveMyKta} className="space-y-4 overflow-y-auto p-4 sm:p-5">
                {ktaEditMsg && (
                  <div className="break-words rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
                    {ktaEditMsg}
                  </div>
                )}
                {ktaEditErr && (
                  <div className="break-words rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800">
                    {ktaEditErr}
                  </div>
                )}
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-bold text-slate-700">Nomor KTA</label>
                  <input
                    type="text"
                    required
                    value={editNomorKta}
                    onChange={(e) => setEditNomorKta(e.target.value)}
                    placeholder="Contoh: 32.73.30.1001.2024.0001"
                    className="w-full min-w-0 rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    NIK (16 Digit)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={16}
                    value={editNikKta}
                    onChange={(e) =>
                      setEditNikKta(e.target.value.replace(/\D/g, '').slice(0, 16))
                    }
                    placeholder="Contoh: 3273300101900001"
                    className="w-full min-w-0 rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Tahun Pengangkatan (4 Digit)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={editTahunPengangkatan}
                    onChange={(e) =>
                      setEditTahunPengangkatan(e.target.value.replace(/\D/g, '').slice(0, 4))
                    }
                    placeholder="Contoh: 2024"
                    className="w-full min-w-0 rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Kelurahan (Acuan Nomor KTA) <span className="text-rose-600">* Wajib</span>
                  </label>
                  <select
                    required
                    value={editKelurahanKta}
                    onChange={(e) => setEditKelurahanKta(e.target.value as Kelurahan | '')}
                    className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:border-emerald-700 focus:outline-none"
                  >
                    <option value="">-- Pilih Kelurahan --</option>
                    {KELURAHAN_LIST.map((k) => (
                      <option key={k} value={k}>
                        Kelurahan {k}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-500">
                  {user.memberCategory === 'satgas' || user.unitTugas === 'Satgas Linmas Kecamatan'
                    ? `Khusus Satgas Kecamatan: kelurahan hanya dipakai sebagai acuan kode desa/kelurahan pada nomor KTA (${getKodeWilayah(editKelurahanKta || undefined, user.unitTugas)}), satuan tugas tetap Satgas Linmas Kecamatan. Foto KTA mengacu pada Foto Profil Anda.`
                    : `Kode Wilayah otomatis mengikuti kelurahan di profil Anda (${getKodeWilayah(editKelurahanKta || undefined, user.unitTugas)}). Foto KTA mengacu pada Foto Profil Anda.`}
                </p>
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setKtaEditOpen(false)}
                    className="cursor-pointer rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    Tutup
                  </button>
                  <button
                    type="submit"
                    disabled={ktaEditSaving}
                    className="cursor-pointer rounded-xl bg-emerald-800 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-900 disabled:opacity-60"
                  >
                    {ktaEditSaving ? 'Menyimpan...' : 'Simpan Perubahan KTA'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}
      {reportPhotoPreview && (
        <ModalPortal>
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setReportPhotoPreview(null)}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-4xl w-full overflow-hidden rounded-3xl border border-white/15 bg-slate-950 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-white">
                <p className="text-xs font-semibold truncate">{reportPhotoPreview.caption}</p>
                <button
                  type="button"
                  onClick={() => setReportPhotoPreview(null)}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex max-h-[80vh] items-center justify-center bg-black/50 p-3">
                <img
                  src={reportPhotoPreview.src}
                  alt={reportPhotoPreview.caption}
                  referrerPolicy="no-referrer"
                  className="max-h-[75vh] w-auto rounded-2xl object-contain"
width={640} height={400} />
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
