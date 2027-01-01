import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Award,
  BadgeCheck,
  Ban,
  CalendarClock,
  CalendarDays,
  CalendarOff,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Compass,
  Database,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FilePlus2,
  FileSpreadsheet,
  Flag,
  HandHelping,
  History,
  Home,
  ImageIcon,
  Inbox,
  ListChecks,
  ArrowRightLeft,
  Lock,
  LogOut,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Megaphone,
  MessageSquare,
  Minimize2,
  Printer,
  Radio,
  RefreshCw,
  RotateCcw,
  ScanFace,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Star,
  Timer,
  Trash2,
  UserCog,
  UserPlus,
  Users,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { AdminFaceSettingsPanel } from '../components/AdminFaceSettingsPanel';
import LiveChatQuickReplies from '../components/LiveChatQuickReplies';
import {
  ChatLockBanner,
  ChatTransferModal,
  getChatHandlerBadgeLabel,
  isChatSessionLockedForUser,
  type ChatTransferTargetRole,
} from '../components/ChatTransferModal';
import OperationalToolsPanel from '../components/OperationalToolsPanel';
import {
  DashboardMenuDropdown,
  DashboardSidebarMenu,
  type DashboardMenuGroup,
} from '../components/DashboardMenuDropdown';
import { DutyStatusBadge, resolveDutyBadgeFromStatus } from '../components/DutyStatusBadge';
import { ModalPortal } from '../components/ModalPortal';
import { DeviceLockModal } from '../components/DeviceLockModal';
import {
  AdminBulkDeleteModal,
  type BulkDeleteTarget,
} from '../components/AdminBulkDeleteModal';
import { useConfirm } from '../components/ConfirmProvider';
import { useAuth } from '../context/AuthContext';
import {
  apiFetch,
  compressImageFile,
  formatDateIndo,
  getAuthToken,
  getDashboardRouteForRole,
} from '../lib/api';
import { DEFAULT_FACE_SETTINGS } from '../lib/faceVerification';
import {
  downloadKtaPdf,
  downloadKtaSideImage,
  downloadUsersPdf,
} from '../lib/pdfGenerator';
import { computeReportSla, downloadCsvFile } from '../lib/sla';
import { usePublicSiteConfig } from '../lib/siteConfig';
import {
  AccountStatus,
  ActivityReport,
  AdminAuditLog,
  ANNOUNCEMENT_CATEGORY_LIST,
  AnnouncementTargetScope,
  AttendanceRecord,
  AuditLogCategory,
  ChatMessage,
  ChatSessionSummary,
  FaceVerificationSettings,
  getKodeWilayah,
  getMemberCategoryLabel,
  isLinmasRwMember,
  JENIS_IZIN_LIST,
  JENIS_KEGIATAN_LIST,
  JENIS_LAPORAN_LIST,
  KELURAHAN_LIST,
  Kelurahan,
  KtaCard,
  LeaveRequest,
  MemberCategory,
  PatrolReport,
  PublicUser,
  Report,
  SpecialAnnouncement,
  TAHAPAN_TRANSPARANSI,
  TahapLaporan,
  UNIT_ABSENSI_LIST,
  UnitAbsensi,
  URGENSI_LIST,
  Urgensi,
  UserRole,
} from '../types';

const DistrictReportMap = lazy(() =>
  import('../components/DistrictReportMap').then((m) => ({ default: m.DistrictReportMap }))
);
const AdminEventDutyPanel = lazy(() =>
  import('../components/AdminEventDutyPanel').then((m) => ({ default: m.AdminEventDutyPanel }))
);
const HomePopupManagerPanel = lazy(() =>
  import('../components/HomePopupManagerPanel').then((m) => ({ default: m.HomePopupManagerPanel }))
);
const InternalChatPanel = lazy(() =>
  import('../components/InternalChatPanel').then((m) => ({ default: m.InternalChatPanel }))
);
const KtaCardModal = lazy(() =>
  import('../components/KtaCardModal').then((m) => ({ default: m.KtaCardModal }))
);
const ReceiptModal = lazy(() =>
  import('../components/ReceiptModal').then((m) => ({ default: m.ReceiptModal }))
);
const RecapPrintModal = lazy(() =>
  import('../components/RecapPrintModal').then((m) => ({ default: m.RecapPrintModal }))
);
const ExecutiveMonthlyReportCard = lazy(() =>
  import('../components/ExecutiveMonthlyReportCard').then((m) => ({
    default: m.ExecutiveMonthlyReportCard,
  }))
);
const ScheduleManagerPanel = lazy(() =>
  import('../components/ScheduleManagerPanel').then((m) => ({ default: m.ScheduleManagerPanel }))
);
const SiteConfigManagerPanel = lazy(() =>
  import('../components/SiteConfigManagerPanel').then((m) => ({ default: m.SiteConfigManagerPanel }))
);
const AdminHazardZonesPanel = lazy(() =>
  import('../components/AdminHazardZonesPanel').then((m) => ({ default: m.AdminHazardZonesPanel }))
);
const TteSettingsPanel = lazy(() =>
  import('../components/TteSettingsPanel').then((m) => ({ default: m.TteSettingsPanel }))
);
const SystemHealthPanel = lazy(() =>
  import('../components/SystemHealthPanel').then((m) => ({ default: m.SystemHealthPanel }))
);

function LazyPanelFallback({ label = 'Memuat panel...' }: { label?: string }) {
  return (
    <div className="flex min-h-[220px] items-center justify-center rounded-3xl border border-slate-200/80 bg-white p-8 shadow-sm">
      <div className="flex items-center gap-3 text-xs font-semibold text-slate-500">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
        <span>{label}</span>
      </div>
    </div>
  );
}

const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Admin Kecamatan',
  cs: 'CUSTOMER SERVICE LAPOR SIMANDJA',
  admin_kelurahan: 'Admin Kelurahan',
  anggota: 'Anggota Linmas',
  pelapor: 'Warga / Pelapor',
};

export function AdminDashboardPage() {
  const {
    user,
    loading,
    logout,
    presence,
    refreshPresence,
    updatePresence,
    showAuthToast,
    wsRef,
    subscribeWsEvent,
    maintenance,
    refreshMaintenance,
    emergencyAlerts,
    refreshEmergencyAlerts,
    notifications,
    markNotificationsReadBy,
  } = useAuth();
  const confirmAction = useConfirm();
  const navigate = useNavigate();
  const location = useLocation();
  const navState = location.state as {
    focusReportId?: string;
    focusTab?: string;
    focusItemId?: string;
    focusChannel?: 'group' | 'direct';
    focusPeerName?: string;
    navNonce?: number;
  } | null;
  const queryParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const focusReportId = navState?.focusReportId || queryParams.get('reportId') || undefined;
  const focusTab = navState?.focusTab || queryParams.get('tab') || undefined;
  const focusItemId =
    navState?.focusItemId || queryParams.get('sessionId') || queryParams.get('itemId') || undefined;
  const rawFocusChannel = navState?.focusChannel || queryParams.get('channel') || undefined;
  const focusChannel: 'group' | 'direct' | undefined =
    rawFocusChannel === 'group' || rawFocusChannel === 'direct' ? rawFocusChannel : undefined;
  const focusPeerName = navState?.focusPeerName || queryParams.get('peerName') || undefined;
  const navNonce = navState?.navNonce;

  const isSuperAdmin = user?.role === 'super_admin';
  const isCs = user?.role === 'cs';
  const isFullReportAdmin = isSuperAdmin || isCs;
  const canManageUsers = isSuperAdmin || user?.role === 'admin_kelurahan';
  const [activeTab, setActiveTab] = useState<
    | 'laporan'
    | 'arsip'
    | 'peta'
    | 'kegiatan'
    | 'absensi'
    | 'acara'
    | 'kinerja'
    | 'jadwal'
    | 'izin'
    | 'info_khusus'
    | 'operasional'
    | 'koordinasi'
    | 'popup_home'
    | 'darurat'
    | 'chat'
    | 'kta'
    | 'akun'
    | 'tte'
    | 'site_config'
    | 'maintenance'
    | 'system_health'
  >('laporan');

  const selectTab = (tab: typeof activeTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const isChatTab = activeTab === 'koordinasi' || activeTab === 'chat';

  useEffect(() => {
    if (activeTab === 'chat') {
      document.body.classList.add('chat-fullpage-mode');
      return () => {
        document.body.classList.remove('chat-fullpage-mode');
      };
    }
  }, [activeTab]);

  const activeTabLabel: Record<typeof activeTab, string> = {
    laporan: 'Pusat Pengaduan Warga',
    arsip: 'Arsip Laporan Pengaduan',
    peta: 'Peta Kejadian & Heatmap',
    kegiatan: 'Laporan Kegiatan Lapangan',
    absensi: 'Absensi & Piket Anggota',
    acara: 'Penugasan Acara Besar & Absensi Acara',
    kinerja: 'Riwayat Kinerja & Patroli Individu',
    jadwal: 'Kelola Jadwal Piket Manual & TTE',
    izin: 'Izin Anggota Satlinmas',
    info_khusus: 'Informasi Khusus Anggota Satgas & Satlinmas',
    operasional: 'Operasional, KPI & Ekspor CSV',
    koordinasi: 'Chat Koordinasi & Pesan Anggota',
    popup_home: 'Pop-up Pengumuman Beranda',
    darurat: 'Notifikasi Darurat Massal',
    chat: 'Layanan Pengaduan Langsung',
    kta: 'Kartu Tanda Anggota (KTA)',
    akun: 'Manajemen Akun & Akses',
    tte: isSuperAdmin ? 'Data Kasi Trantib & TTE Elektronik' : 'Data Kasi Pemerintahan & TTE',
    site_config: 'Pengaturan Situs, Halaman & API Key',
    maintenance: 'Mode Maintenance Portal',
    system_health: 'Cek Kesehatan Website & Server',
  };

  // Reports State
  const [reports, setReports] = useState<Report[]>([]);
  const [bulkDeleteTarget, setBulkDeleteTarget] = useState<BulkDeleteTarget | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterKelurahan, setFilterKelurahan] = useState<string>('Semua');
  const [filterUrgensi, setFilterUrgensi] = useState<string>('Semua');
  const [filterTahap, setFilterTahap] = useState<string>('Semua');
  const [filterSpam, setFilterSpam] = useState<'valid' | 'all' | 'spam'>('valid');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [filterSla, setFilterSla] = useState<'Semua' | 'overdue' | 'warning'>('Semua');
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [nextTahap, setNextTahap] = useState<TahapLaporan>('Proses Verifikasi');
  const [catatan, setCatatan] = useState('');
  const [fotoUrl, setFotoUrl] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [printReport, setPrintReport] = useState<Report | null>(null);
  const [printRecapType, setPrintRecapType] = useState<'kegiatan' | 'absensi' | null>(null);
  const [printAnggotaFilter, setPrintAnggotaFilter] = useState<string>('Semua');
  const [assignedIds, setAssignedIds] = useState<string[]>([]);
  const [assignSaving, setAssignSaving] = useState(false);
  const [showDisposisiPicker, setShowDisposisiPicker] = useState(false);
  const [showCancelDisposisi, setShowCancelDisposisi] = useState(false);
  const [cancelDisposisiReason, setCancelDisposisiReason] = useState('');
  const [cancelDisposisiSaving, setCancelDisposisiSaving] = useState(false);
  const [rejectDecisionLoadingId, setRejectDecisionLoadingId] = useState<string | null>(null);
  const [rejectDecisionNotes, setRejectDecisionNotes] = useState<Record<string, string>>({});
  const [showDispStatsPanel, setShowDispStatsPanel] = useState(false);
  const [dispStatsLoading, setDispStatsLoading] = useState(false);
  const [dispStatsOfficers, setDispStatsOfficers] = useState<
    Array<{
      userId: string;
      userName: string;
      diterima: number;
      ajukanTolak: number;
      tolakDisetujui: number;
      menungguKonfirmasi: number;
    }>
  >([]);
  const [showReviewsPanel, setShowReviewsPanel] = useState(false);
  const [reportPhotoPreview, setReportPhotoPreview] = useState<{ src: string; caption: string } | null>(null);

  // Chat-to-Ticket Conversion Modal State
  const [convertChatOpen, setConvertChatOpen] = useState(false);
  const [convertChatForm, setConvertChatForm] = useState<{
    judul: string;
    jenisLaporan: string;
    kelurahan: Kelurahan;
    lokasi: string;
    urgensi: Urgensi;
    deskripsi: string;
    includePhotos: boolean;
  }>({
    judul: '',
    jenisLaporan: JENIS_LAPORAN_LIST[0],
    kelurahan: KELURAHAN_LIST[0],
    lokasi: 'Wilayah Kecamatan Mandalajati',
    urgensi: 'Sedang',
    deskripsi: '',
    includePhotos: true,
  });
  const [convertingChat, setConvertingChat] = useState(false);

  // Follow Up Report Modal State (Live Chat -> Admin Kelurahan)
  const [followUpOpen, setFollowUpOpen] = useState(false);
  const [followUpReportId, setFollowUpReportId] = useState('');
  const [followUpSearch, setFollowUpSearch] = useState('');
  const [followUpNote, setFollowUpNote] = useState('');
  const [sendingFollowUp, setSendingFollowUp] = useState(false);

  // JSON Backup & Audit Logs State
  const [exportingJsonBackup, setExportingJsonBackup] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [auditLogsLoading, setAuditLogsLoading] = useState(false);
  const [auditCategoryFilter, setAuditCategoryFilter] = useState<'Semua' | AuditLogCategory>('Semua');
  const [auditSearch, setAuditSearch] = useState('');

  // Escalation & Spam Controls
  const [escalationReason, setEscalationReason] = useState('');
  const [escalationDecisionNote, setEscalationDecisionNote] = useState('');
  const [escalationLoading, setEscalationLoading] = useState(false);
  const [spamLoading, setSpamLoading] = useState(false);

  // Live Agent Admin State
  const [chatSessions, setChatSessions] = useState<ChatSessionSummary[]>([]);
  const [activeChatSession, setActiveChatSession] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatPendingImage, setChatPendingImage] = useState('');
  const [chatCompressing, setChatCompressing] = useState(false);
  const [chatLightboxImage, setChatLightboxImage] = useState<string | null>(null);
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState('');
  const [wargaTyping, setWargaTyping] = useState(false);
  const [togglingPresence, setTogglingPresence] = useState(false);
  const [chatView, setChatView] = useState<'masuk' | 'arsip'>('masuk');
  const [acceptingChatId, setAcceptingChatId] = useState<string | null>(null);
  const [showTransferChatModal, setShowTransferChatModal] = useState(false);
  const [transferringChat, setTransferringChat] = useState(false);
  const [confirmCloseChat, setConfirmCloseChat] = useState<ChatSessionSummary | null>(null);
  const [closingChat, setClosingChat] = useState(false);
  const [confirmDeleteChat, setConfirmDeleteChat] = useState<ChatSessionSummary | null>(null);
  const [deletingChat, setDeletingChat] = useState(false);
  const [deletingChatMsgId, setDeletingChatMsgId] = useState<string | null>(null);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [liveChatScrollMode, setLiveChatScrollMode] = useState<'chat' | 'web'>('chat');
  const [liveChatFullscreen, setLiveChatFullscreen] = useState(false);
  const typingTimerRef = useRef<number | undefined>(undefined);
  const chatMessagesContainerRef = useRef<HTMLDivElement | null>(null);
  const liveChatListContainerRef = useRef<HTMLDivElement | null>(null);
  const savedLiveChatMsgTopRef = useRef<number | null>(null);
  const savedLiveChatListTopRef = useRef<number | null>(null);
  const chatFileInputRef = useRef<HTMLInputElement | null>(null);
  const appliedChatFocusKeyRef = useRef<string | null>(null);

  const switchLiveChatScrollMode = useCallback((nextMode: 'chat' | 'web') => {
    if (nextMode === 'web') {
      if (chatMessagesContainerRef.current) {
        savedLiveChatMsgTopRef.current = chatMessagesContainerRef.current.scrollTop;
      }
      if (liveChatListContainerRef.current) {
        savedLiveChatListTopRef.current = liveChatListContainerRef.current.scrollTop;
      }
      setLiveChatScrollMode('web');
      return;
    }
    setLiveChatScrollMode('chat');
    window.requestAnimationFrame(() => {
      if (chatMessagesContainerRef.current && savedLiveChatMsgTopRef.current !== null) {
        chatMessagesContainerRef.current.scrollTop = savedLiveChatMsgTopRef.current;
      }
      if (liveChatListContainerRef.current && savedLiveChatListTopRef.current !== null) {
        liveChatListContainerRef.current.scrollTop = savedLiveChatListTopRef.current;
      }
    });
  }, []);

  useEffect(() => {
    if (!liveChatFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLiveChatFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [liveChatFullscreen]);

  useEffect(() => {
    if (activeTab !== 'chat' && liveChatFullscreen) {
      setLiveChatFullscreen(false);
    }
  }, [activeTab, liveChatFullscreen]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) {
        window.clearTimeout(typingTimerRef.current);
        typingTimerRef.current = undefined;
      }
    };
  }, []);

  // User Management State (Super Admin & Scoped Admin Kelurahan)
  const [usersList, setUsersList] = useState<PublicUser[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'Semua' | 'anggota' | 'pelapor' | 'admin_kelurahan' | 'cs'>('Semua');
  const [exportingUsersPdf, setExportingUsersPdf] = useState(false);
  const [userMode, setUserMode] = useState<'edit' | 'create'>('edit');
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<PublicUser | null>(null);
  const [editNama, setEditNama] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('anggota');
  const [editStatus, setEditStatus] = useState<AccountStatus>('Aktif');
  const [editKelurahan, setEditKelurahan] = useState<Kelurahan | ''>('');
  const [editUnitTugas, setEditUnitTugas] = useState<UnitAbsensi>('Satgas Linmas Kecamatan');
  const [editMemberCategory, setEditMemberCategory] = useState<MemberCategory>('satgas');
  const [editRw, setEditRw] = useState('');
  const [editTahunPengangkatan, setEditTahunPengangkatan] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editAvatar, setEditAvatar] = useState('');
  const [editIsP3k, setEditIsP3k] = useState(false);
  const [resettingFaceUserId, setResettingFaceUserId] = useState<string | null>(null);
  const [togglingFaceAllowUserId, setTogglingFaceAllowUserId] = useState<string | null>(null);
  const [previewFaceRefUser, setPreviewFaceRefUser] = useState<PublicUser | null>(null);
  const [userSaveMsg, setUserSaveMsg] = useState('');
  const [userErrorMsg, setUserErrorMsg] = useState('');
  const [savingUser, setSavingUser] = useState(false);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<PublicUser | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);

  // KTA Management State (Super Admin Only)
  const [ktaList, setKtaList] = useState<KtaCard[]>([]);
  const [ktaSearch, setKtaSearch] = useState('');
  const [ktaUnitFilter, setKtaUnitFilter] = useState<string>('Semua');
  const [ktaMode, setKtaMode] = useState<'edit' | 'create'>('create');
  const [ktaModalOpen, setKtaModalOpen] = useState(false);
  const [editingKta, setEditingKta] = useState<KtaCard | null>(null);
  const [previewKta, setPreviewKta] = useState<KtaCard | null>(null);
  const [ktaUserId, setKtaUserId] = useState('');
  const [ktaNomor, setKtaNomor] = useState('');
  const [ktaNama, setKtaNama] = useState('');
  const [ktaJabatan, setKtaJabatan] = useState('');
  const [ktaUnit, setKtaUnit] = useState<UnitAbsensi>('Satgas Linmas Kecamatan');
  const [ktaMemberCategory, setKtaMemberCategory] = useState<MemberCategory>('satgas');
  const [ktaRw, setKtaRw] = useState('');
  const [ktaTahunPengangkatan, setKtaTahunPengangkatan] = useState(() =>
    String(new Date().getFullYear())
  );
  const [ktaNik, setKtaNik] = useState('');
  const { siteConfig } = usePublicSiteConfig();
  const jenisKegiatanOptions =
    Array.isArray(siteConfig.jenisKegiatanList) && siteConfig.jenisKegiatanList.length > 0
      ? siteConfig.jenisKegiatanList
      : JENIS_KEGIATAN_LIST;
  const [selectedActIds, setSelectedActIds] = useState<string[]>([]);
  const [actBulkSaving, setActBulkSaving] = useState(false);
  const [ktaAlamat, setKtaAlamat] = useState('');
  const [ktaFoto, setKtaFoto] = useState('');
  const [ktaTerbit, setKtaTerbit] = useState(() => new Date().toISOString().slice(0, 10));
  const [ktaBerlaku, setKtaBerlaku] = useState(() => {
    const d = new Date();
    return `${d.getFullYear() + 1}-${d.toISOString().slice(5, 10)}`;
  });
  const [ktaStatus, setKtaStatus] = useState<'Aktif' | 'Nonaktif'>('Aktif');
  const [ktaSaving, setKtaSaving] = useState(false);
  const [ktaGenerating, setKtaGenerating] = useState(false);
  const [ktaDownloadingKey, setKtaDownloadingKey] = useState<string | null>(null);
  const [ktaMsg, setKtaMsg] = useState('');
  const [ktaError, setKtaError] = useState('');
  const [confirmDeleteKta, setConfirmDeleteKta] = useState<KtaCard | null>(null);
  const [deletingKta, setDeletingKta] = useState(false);

  // Patrol Findings & Individual Performance History State
  const [patrolFindings, setPatrolFindings] = useState<PatrolReport[]>([]);
  const [kinerjaSearch, setKinerjaSearch] = useState('');
  const [kinerjaUnitFilter, setKinerjaUnitFilter] = useState('Semua');
  const [selectedOfficerId, setSelectedOfficerId] = useState<string>('');

  // Mass Emergency Alert Broadcast State (Super Admin)
  const [alertTitle, setAlertTitle] = useState('');
  const [alertSeverity, setAlertSeverity] = useState<'Siaga 1' | 'Darurat' | 'Peringatan'>('Darurat');
  const [alertMessage, setAlertMessage] = useState('');
  const [alertSending, setAlertSending] = useState(false);
  const [alertNotice, setAlertNotice] = useState('');
  const [alertError, setAlertError] = useState('');
  const [editingAlertId, setEditingAlertId] = useState<string | null>(null);

  // Special Announcements State (Super Admin: Satgas/Satlinmas/Semua/Kelurahan; Admin Kel: Kel. Sendiri)
  const [specialAnnouncements, setSpecialAnnouncements] = useState<SpecialAnnouncement[]>([]);
  const [annTitle, setAnnTitle] = useState('');
  const [annCategory, setAnnCategory] = useState<string>(ANNOUNCEMENT_CATEGORY_LIST[0]);
  const [annTargetScope, setAnnTargetScope] = useState<AnnouncementTargetScope>('semua');
  const [annTargetKelurahan, setAnnTargetKelurahan] = useState<Kelurahan>(KELURAHAN_LIST[0]);
  const [siteConfigInitialTab, setSiteConfigInitialTab] = useState<'kontak' | 'kategori'>('kontak');
  const [annEventDate, setAnnEventDate] = useState('');
  const [annEventTime, setAnnEventTime] = useState('');
  const [annLocation, setAnnLocation] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [annIsImportant, setAnnIsImportant] = useState(false);
  const [annSending, setAnnSending] = useState(false);
  const [homePopupCount, setHomePopupCount] = useState(0);
  const [internalChatUnread, setInternalChatUnread] = useState(0);
  const [annNotice, setAnnNotice] = useState('');
  const [annError, setAnnError] = useState('');
  const [annFilterTarget, setAnnFilterTarget] = useState<string>('Semua');

  // Database Status & Backup SQL State (Super Admin)
  const [dbStatus, setDbStatus] = useState<{
    driver: 'mysql' | 'sqlite' | 'json';
    label: string;
    location: string;
    tables: Record<string, number>;
  } | null>(null);
  const [exportingSql, setExportingSql] = useState(false);
  const [exportSqlFeedback, setExportSqlFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Activity Reports Monitoring, Edit & Delete State (Super Admin & Scoped Admin Kelurahan)
  const [activities, setActivities] = useState<ActivityReport[]>([]);
  const [selectedActivity, setSelectedActivity] = useState<ActivityReport | null>(null);
  const [actSearch, setActSearch] = useState('');
  const [actFilterUnit, setActFilterUnit] = useState('Semua');
  const [actFilterJenis, setActFilterJenis] = useState('Semua');
  const [actFilterStatus, setActFilterStatus] = useState('Semua');
  const [actAdminNote, setActAdminNote] = useState('');
  const [actReviewMsg, setActReviewMsg] = useState('');
  const [editingActivity, setEditingActivity] = useState<ActivityReport | null>(null);
  const [editActJudul, setEditActJudul] = useState('');
  const [editActJenis, setEditActJenis] = useState('');
  const [editActJenisLainnya, setEditActJenisLainnya] = useState('');
  const [editActLokasi, setEditActLokasi] = useState('');
  const [editActDeskripsi, setEditActDeskripsi] = useState('');
  const [editActSaving, setEditActSaving] = useState(false);
  const [confirmDeleteActivity, setConfirmDeleteActivity] = useState<ActivityReport | null>(null);
  const [deletingActivity, setDeletingActivity] = useState(false);

  // Attendance Monitoring State (Super Admin Read-Only; Super Admin never submits attendance)
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [attSearch, setAttSearch] = useState('');
  const [absensiView, setAbsensiView] = useState<'piket' | 'acara'>('piket');
  const [attFilterUnit, setAttFilterUnit] = useState('Semua');
  const [attFilterShift, setAttFilterShift] = useState('Semua');
  const [attFilterKetepatan, setAttFilterKetepatan] = useState('Semua');
  const [attFilterMethod, setAttFilterMethod] = useState<
    'Semua' | 'wajah' | 'manual' | 'wfh' | 'mencurigakan'
  >('Semua');
  const [faceSettings, setFaceSettings] = useState<FaceVerificationSettings>(DEFAULT_FACE_SETTINGS);
  const [previewAttendance, setPreviewAttendance] = useState<AttendanceRecord | null>(null);
  const [deviceLockUser, setDeviceLockUser] = useState<PublicUser | null>(null);
  const [togglingDeviceLockUserId, setTogglingDeviceLockUserId] = useState<string | null>(null);

  // Leave Requests State (Izin Anggota Satgas Linmas & Satlinmas Kelurahan)
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [leaveSearch, setLeaveSearch] = useState('');
  const [leaveFilterUnit, setLeaveFilterUnit] = useState('Semua');
  const [leaveFilterJenis, setLeaveFilterJenis] = useState('Semua');
  const [leaveFilterStatus, setLeaveFilterStatus] = useState('Semua');
  const [leaveNotes, setLeaveNotes] = useState<Record<string, string>>({});
  const [leaveMsg, setLeaveMsg] = useState('');

  // Super Admin Reply to Pelapor Review & Case Closure State
  const [reviewReplyText, setReviewReplyText] = useState('');
  const [reviewReplyLoading, setReviewReplyLoading] = useState(false);

  // Mode Maintenance Management State (Super Admin Only)
  const [maintTitle, setMaintTitle] = useState(maintenance.title);
  const [maintMessage, setMaintMessage] = useState(maintenance.message);
  const [maintEta, setMaintEta] = useState(maintenance.estimatedEnd || '');
  const [maintSaving, setMaintSaving] = useState(false);
  const [maintNotice, setMaintNotice] = useState('');
  const [maintError, setMaintError] = useState('');

  useEffect(() => {
    setMaintTitle(maintenance.title);
    setMaintMessage(maintenance.message);
    setMaintEta(maintenance.estimatedEnd || '');
  }, [maintenance.title, maintenance.message, maintenance.estimatedEnd]);

  const fetchAttendance = () => {
    if (!user || !['super_admin', 'admin_kelurahan'].includes(user.role)) return;
    apiFetch<{ records: AttendanceRecord[] }>('/api/attendance')
      .then((res) => setAttendanceRecords(res.records))
      .catch(() => null);
    apiFetch<{ settings?: FaceVerificationSettings }>('/api/attendance/face-settings')
      .then((res) => {
        if (res.settings) setFaceSettings(res.settings);
      })
      .catch(() => null);
  };

  const fetchLeaves = () => {
    apiFetch<{ leaves: LeaveRequest[] }>('/api/leaves')
      .then((res) => setLeaves(res.leaves))
      .catch(() => null);
  };

  const fetchActivities = () => {
    if (!user || !['super_admin', 'admin_kelurahan'].includes(user.role)) return;
    apiFetch<{ activities: ActivityReport[] }>('/api/activities')
      .then((res) => {
        setActivities(res.activities);
        setSelectedActivity((curr) => {
          if (curr) {
            return res.activities.find((a) => a.id === curr.id) || res.activities[0] || null;
          }
          return res.activities[0] || null;
        });
      })
      .catch(() => null);
  };

  const fetchReports = () => {
    const params = new URLSearchParams();
    if (isSuperAdmin && filterKelurahan !== 'Semua') {
      params.set('kelurahan', filterKelurahan);
    }
    apiFetch<{ reports: Report[] }>(`/api/reports?${params.toString()}`)
      .then((res) => {
        setReports(res.reports);
        setSelectedReport((curr) => {
          if (focusReportId) {
            const focused = res.reports.find((r) => r.id === focusReportId);
            if (focused) return focused;
          }
          if (curr) {
            return res.reports.find((r) => r.id === curr.id) || res.reports[0] || null;
          }
          return res.reports[0] || null;
        });
      })
      .catch(() => null);
  };

  const fetchChatSessions = () => {
    if (!user || !['super_admin', 'cs', 'admin_kelurahan'].includes(user.role)) return;
    apiFetch<{ sessions: ChatSessionSummary[] }>('/api/chat/sessions', { cache: 'no-store' })
      .then((res) => {
        const incoming = Array.isArray(res.sessions) ? res.sessions : [];
        setChatSessions((prev) => {
          if (
            prev.length === incoming.length &&
            prev.every((p, idx) => {
              const n = incoming[idx];
              return (
                p.sessionId === n.sessionId &&
                p.status === n.status &&
                p.lastMessageAt === n.lastMessageAt &&
                p.lastMessageText === n.lastMessageText &&
                p.unreadByAdmin === n.unreadByAdmin &&
                p.acceptedBy === n.acceptedBy &&
                p.handlerRole === n.handlerRole &&
                p.handlerKelurahan === n.handlerKelurahan &&
                p.handlerName === n.handlerName &&
                p.targetType === n.targetType &&
                p.targetKelurahan === n.targetKelurahan &&
                p.transferredAt === n.transferredAt
              );
            })
          ) {
            return prev;
          }
          return incoming;
        });
      })
      .catch(() => null);
  };

  const fetchUsers = () => {
    if (!user || !['super_admin', 'cs', 'admin_kelurahan'].includes(user.role)) return;
    apiFetch<{ users: PublicUser[] }>('/api/admin/users')
      .then((res) => setUsersList(res.users))
      .catch(() => null);
  };

  const fetchPatrolFindings = () => {
    if (!user || !['super_admin', 'admin_kelurahan'].includes(user.role)) return;
    apiFetch<{ findings: PatrolReport[] }>('/api/patrol-findings')
      .then((res) => setPatrolFindings(res.findings || []))
      .catch(() => null);
  };

  const fetchSpecialAnnouncements = () => {
    if (!user || !['super_admin', 'admin_kelurahan'].includes(user.role)) return;
    apiFetch<{ announcements: SpecialAnnouncement[] }>('/api/special-announcements')
      .then((res) => setSpecialAnnouncements(res.announcements || []))
      .catch(() => null);
    if (user.role === 'super_admin') {
      apiFetch<{ popups: Array<{ id: string }> }>('/api/home-popups')
        .then((res) => setHomePopupCount((res.popups || []).length))
        .catch(() => null);
    }
    apiFetch<{ totalUnread?: number }>('/api/internal-chat/bootstrap')
      .then((res) => setInternalChatUnread(Number(res.totalUnread) || 0))
      .catch(() => null);
  };

  const fetchDbStatus = () => {
    if (!isSuperAdmin) return;
    apiFetch<{
      status: {
        driver: 'mysql' | 'sqlite' | 'json';
        label: string;
        location: string;
        tables: Record<string, number>;
      };
    }>('/api/admin/database/status')
      .then((res) => setDbStatus(res.status))
      .catch(() => null);
  };

  const handleExportSql = async () => {
    setExportingSql(true);
    setExportSqlFeedback(null);
    try {
      const token = getAuthToken();
      const res = await fetch('/api/admin/database/export-sql', {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({} as { error?: string }));
        throw new Error(errBody?.error || 'Gagal mengunduh SQL backup. Silakan coba lagi.');
      }
      const sqlText = await res.text();
      const blob = new Blob([sqlText], { type: 'application/sql;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateWib = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
      a.href = url;
      a.download = `simandja_xampp_${dateWib}.sql`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1500);
      setExportSqlFeedback({
        type: 'ok',
        text: `Backup SQL berhasil diunduh (${a.download}).`,
      });
    } catch (err) {
      setExportSqlFeedback({
        type: 'err',
        text: (err as Error)?.message || 'Gagal mengunduh file backup SQL.',
      });
    } finally {
      setExportingSql(false);
    }
  };

  const fetchAuditLogs = useCallback(async () => {
    setAuditLogsLoading(true);
    try {
      const res = await apiFetch<{ logs: AdminAuditLog[] }>('/api/admin/audit-logs?limit=150');
      setAuditLogs(Array.isArray(res.logs) ? res.logs : []);
    } catch {
      // ignore transient error
    } finally {
      setAuditLogsLoading(false);
    }
  }, []);

  const handleDownloadJsonBackup = async () => {
    setExportingJsonBackup(true);
    setExportSqlFeedback(null);
    try {
      const token = getAuthToken();
      const res = await fetch('/api/admin/backup/download', {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({} as { error?: string }));
        throw new Error(errBody?.error || 'Gagal mengunduh backup JSON.');
      }
      const jsonText = await res.text();
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateWib = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
      a.href = url;
      a.download = `simandja_backup_${dateWib}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setExportSqlFeedback({
        type: 'ok',
        text: `Backup JSON aman berhasil diunduh (${a.download}).`,
      });
      void fetchAuditLogs();
    } catch (err) {
      setExportSqlFeedback({
        type: 'err',
        text: (err as Error)?.message || 'Gagal mengunduh file backup JSON.',
      });
    } finally {
      setExportingJsonBackup(false);
    }
  };

  const openConvertChatModal = () => {
    if (!selectedChatSession) return;
    const wargaMsgs = chatMessages.filter((m) => m.senderRole === 'warga' && m.text.trim());
    const firstSnippet = wargaMsgs[0]?.text.trim() || `Pengaduan Warga (${selectedChatSession.wargaName})`;
    const cleanJudul =
      firstSnippet.length > 96 ? `${firstSnippet.slice(0, 93).trim()}...` : firstSnippet;
    const transcript = chatMessages
      .filter((m) => m.text.trim())
      .map((m) => `${m.senderRole === 'admin' ? '[Admin]' : '[Warga]'} ${m.text.trim()}`)
      .join('\n');
    setConvertChatForm({
      judul: cleanJudul,
      jenisLaporan: JENIS_LAPORAN_LIST[0],
      kelurahan: KELURAHAN_LIST[0],
      lokasi: 'Wilayah Kecamatan Mandalajati',
      urgensi: 'Sedang',
      deskripsi: transcript || firstSnippet,
      includePhotos: true,
    });
    setConvertChatOpen(true);
  };

  const handleConvertChatToReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChatSession) return;
    setConvertingChat(true);
    setChatError('');
    try {
      const res = await apiFetch<{ report: Report; message: string }>(
        `/api/chat/sessions/${encodeURIComponent(selectedChatSession.sessionId)}/convert-to-report`,
        {
          method: 'POST',
          body: JSON.stringify({
            judul: convertChatForm.judul,
            jenisLaporan: convertChatForm.jenisLaporan,
            kelurahan: convertChatForm.kelurahan,
            lokasi: convertChatForm.lokasi,
            urgensi: convertChatForm.urgensi,
            isiLaporan: convertChatForm.deskripsi,
            includeChatPhotos: convertChatForm.includePhotos,
          }),
        }
      );
      setConvertChatOpen(false);
      setReports((prev) => [res.report, ...prev.filter((r) => r.id !== res.report.id)]);
      setSelectedReport(res.report);
      showAuthToast({
        type: 'success',
        title: `Tiket ${res.report.ticketNumber} Dibuat`,
        message: 'Percakapan warga berhasil dikonversi menjadi tiket pengaduan resmi.',
      });
      // Refresh active chat messages so admin immediately sees the confirmation bubble
      apiFetch<{ messages: ChatMessage[] }>(
        `/api/chat/messages/${encodeURIComponent(selectedChatSession.sessionId)}`
      )
        .then((msgRes) => {
          if (Array.isArray(msgRes.messages)) setChatMessages(msgRes.messages);
        })
        .catch(() => null);
      void fetchAuditLogs();
    } catch (err) {
      setChatError((err as Error)?.message || 'Gagal mengonversi chat menjadi tiket laporan.');
    } finally {
      setConvertingChat(false);
    }
  };

  const openFollowUpModal = () => {
    if (!selectedChatSession) return;
    setChatError('');
    const allText = chatMessages.map((m) => m.text || '').join(' ');
    const ticketMatches = allText.toUpperCase().match(/SMJ-[A-Z0-9-]+/g) || [];
    const sessionEmailLower = (selectedChatSession.wargaEmail || '').trim().toLowerCase();
    const matchedUserIds = new Set(
      sessionEmailLower
        ? usersList
            .filter((u) => (u.email || '').trim().toLowerCase() === sessionEmailLower)
            .map((u) => u.id)
        : []
    );
    const matchedByTicket = reports.find(
      (r) => !r.isSpam && ticketMatches.some((t) => r.ticketNumber.toUpperCase() === t)
    );
    const matchedByAccount =
      !matchedByTicket && matchedUserIds.size > 0
        ? reports
            .filter((r) => !r.isSpam && r.userId && matchedUserIds.has(r.userId))
            .sort((a, b) => {
              const aDone = a.tahap === 'Selesai' || Boolean(a.kasusDitutup) ? 1 : 0;
              const bDone = b.tahap === 'Selesai' || Boolean(b.kasusDitutup) ? 1 : 0;
              if (aDone !== bDone) return aDone - bDone;
              return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
            })[0]
        : undefined;
    const preselected = matchedByTicket || matchedByAccount;
    setFollowUpReportId(preselected?.id || '');
    setFollowUpSearch('');
    setFollowUpNote(
      `Mohon segera dipercepat penanganannya: pelapor (${selectedChatSession.wargaName}) menghubungi Layanan Pengaduan Langsung untuk follow up laporan ini.`
    );
    setFollowUpOpen(true);
  };

  const followUpCandidates = useMemo(() => {
    const q = followUpSearch.trim().toLowerCase();
    const allText = chatMessages.map((m) => m.text || '').join(' ').toUpperCase();
    const currentSession = chatSessions.find((s) => s.sessionId === activeChatSession) || null;
    const sessionEmailLower = (currentSession?.wargaEmail || '').trim().toLowerCase();
    const matchedUserIds = new Set(
      sessionEmailLower
        ? usersList
            .filter((u) => (u.email || '').trim().toLowerCase() === sessionEmailLower)
            .map((u) => u.id)
        : []
    );
    const list = reports.filter((r) => {
      if (r.isSpam) return false;
      const mentioned = Boolean(r.ticketNumber) && allText.includes(r.ticketNumber.toUpperCase());
      const owned = Boolean(r.userId && matchedUserIds.has(r.userId));
      return mentioned || owned;
    });
    const filtered = q
      ? list.filter(
          (r) =>
            r.ticketNumber.toLowerCase().includes(q) ||
            r.judul.toLowerCase().includes(q) ||
            r.namaPelapor.toLowerCase().includes(q) ||
            r.kelurahan.toLowerCase().includes(q)
        )
      : list;
    return filtered
      .slice()
      .sort((a, b) => {
        const aMention = allText.includes(a.ticketNumber.toUpperCase()) ? 1 : 0;
        const bMention = allText.includes(b.ticketNumber.toUpperCase()) ? 1 : 0;
        if (aMention !== bMention) return bMention - aMention;
        const aDone = a.tahap === 'Selesai' || Boolean(a.kasusDitutup) ? 1 : 0;
        const bDone = b.tahap === 'Selesai' || Boolean(b.kasusDitutup) ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      })
      .slice(0, 25);
  }, [reports, followUpSearch, chatMessages, chatSessions, activeChatSession, usersList]);

  const handleSubmitFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChatSession) return;
    if (!followUpReportId) {
      setChatError('Pilih salah satu laporan yang ingin di-follow up terlebih dahulu.');
      return;
    }
    setSendingFollowUp(true);
    setChatError('');
    try {
      const res = await apiFetch<{
        report: Report;
        chatMessage: ChatMessage;
        session: (typeof chatSessions)[number];
        notifiedAdmins: string[];
      }>(`/api/chat/sessions/${encodeURIComponent(selectedChatSession.sessionId)}/follow-up`, {
        method: 'POST',
        body: JSON.stringify({
          reportId: followUpReportId,
          note: followUpNote.trim(),
        }),
      });
      setFollowUpOpen(false);
      setReports((prev) => [res.report, ...prev.filter((r) => r.id !== res.report.id)]);
      setSelectedReport(res.report);
      if (res.chatMessage) {
        setChatMessages((prev) =>
          prev.some((m) => m.id === res.chatMessage.id) ? prev : [...prev, res.chatMessage]
        );
      }
      if (res.session) {
        setChatSessions((prev) =>
          prev.map((s) => (s.sessionId === res.session.sessionId ? res.session : s))
        );
      }
      showAuthToast({
        type: 'success',
        title: `Follow Up ${res.report.ticketNumber} Terkirim`,
        message: `Resi & laporan dikirim ke Admin Kel. ${res.report.kelurahan} dan diposisikan paling atas.`,
      });
      void fetchAuditLogs();
    } catch (err) {
      setChatError((err as Error)?.message || 'Gagal mengirim follow up laporan.');
    } finally {
      setSendingFollowUp(false);
    }
  };

  const fetchKtaList = () => {
    if (!isSuperAdmin) return;
    apiFetch<{ ktaCards: KtaCard[] }>('/api/kta')
      .then((res) => setKtaList(res.ktaCards || []))
      .catch(() => null);
  };

  useEffect(() => {
    if (user && (user.role === 'super_admin' || user.role === 'cs' || user.role === 'admin_kelurahan')) {
      fetchReports();
      fetchUsers();
      fetchChatSessions();
      if (user.role === 'super_admin' || user.role === 'admin_kelurahan') {
        fetchLeaves();
        fetchActivities();
        fetchAttendance();
        fetchPatrolFindings();
        void fetchAuditLogs();
      }
      if (isSuperAdmin) {
        fetchSpecialAnnouncements();
        fetchDbStatus();
        fetchKtaList();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, filterKelurahan]);

  useEffect(() => {
    if (activeTab === 'akun' && canManageUsers) {
      void fetchAuditLogs();
    }
  }, [activeTab, canManageUsers, fetchAuditLogs]);

  const SUPER_ADMIN_ONLY_TABS = useMemo(
    () =>
      new Set<typeof activeTab>([
        'peta',
        'popup_home',
        'darurat',
        'kta',
        'site_config',
        'maintenance',
        'system_health',
      ]),
    []
  );

  useEffect(() => {
    if (!user || !['super_admin', 'admin_kelurahan'].includes(user.role)) return;
    const sendPanelState = (open: boolean) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'chat:panel_state', open }));
      }
    };
    const isOpen = activeTab === 'chat';
    sendPanelState(isOpen);
    const heartbeat = window.setInterval(() => sendPanelState(isOpen), 10_000);
    return () => {
      window.clearInterval(heartbeat);
      sendPanelState(false);
    };
  }, [activeTab, user?.role, wsRef]);

  useEffect(() => {
    if (isCs && activeTab !== 'chat' && activeTab !== 'laporan' && activeTab !== 'arsip') {
      setActiveTab('chat');
      return;
    }
    if (!isSuperAdmin && SUPER_ADMIN_ONLY_TABS.has(activeTab)) {
      setActiveTab('laporan');
    }
  }, [isSuperAdmin, isCs, activeTab, SUPER_ADMIN_ONLY_TABS]);

  // Modern pop-up notifications (toast) for all dashboard success/error alerts
  useEffect(() => {
    if (statusMsg) showAuthToast({ type: 'success', title: 'Berhasil', message: statusMsg });
  }, [statusMsg, showAuthToast]);
  useEffect(() => {
    if (errorMsg) showAuthToast({ type: 'error', title: 'Gagal', message: errorMsg });
  }, [errorMsg, showAuthToast]);
  useEffect(() => {
    if (chatError) showAuthToast({ type: 'error', title: 'Gagal', message: chatError });
  }, [chatError, showAuthToast]);
  useEffect(() => {
    if (userSaveMsg) showAuthToast({ type: 'success', title: 'Berhasil', message: userSaveMsg });
  }, [userSaveMsg, showAuthToast]);
  useEffect(() => {
    if (userErrorMsg) showAuthToast({ type: 'error', title: 'Gagal', message: userErrorMsg });
  }, [userErrorMsg, showAuthToast]);
  useEffect(() => {
    if (ktaMsg) showAuthToast({ type: 'success', title: 'Berhasil', message: ktaMsg });
  }, [ktaMsg, showAuthToast]);
  useEffect(() => {
    if (ktaError) showAuthToast({ type: 'error', title: 'Gagal', message: ktaError });
  }, [ktaError, showAuthToast]);
  useEffect(() => {
    if (alertNotice) showAuthToast({ type: 'success', title: 'Berhasil', message: alertNotice });
  }, [alertNotice, showAuthToast]);
  useEffect(() => {
    if (alertError) showAuthToast({ type: 'error', title: 'Gagal', message: alertError });
  }, [alertError, showAuthToast]);
  useEffect(() => {
    if (annNotice) showAuthToast({ type: 'success', title: 'Berhasil', message: annNotice });
  }, [annNotice, showAuthToast]);
  useEffect(() => {
    if (annError) showAuthToast({ type: 'error', title: 'Gagal', message: annError });
  }, [annError, showAuthToast]);
  useEffect(() => {
    if (actReviewMsg) {
      const isErr = /gagal|tidak|wajib|minimal/i.test(actReviewMsg);
      showAuthToast({
        type: isErr ? 'error' : 'success',
        title: isErr ? 'Gagal' : 'Berhasil',
        message: actReviewMsg,
      });
    }
  }, [actReviewMsg, showAuthToast]);
  useEffect(() => {
    if (leaveMsg) {
      const isErr = /gagal|tidak|wajib/i.test(leaveMsg);
      showAuthToast({
        type: isErr ? 'error' : 'success',
        title: isErr ? 'Gagal' : 'Berhasil',
        message: leaveMsg,
      });
    }
  }, [leaveMsg, showAuthToast]);
  useEffect(() => {
    if (maintNotice) showAuthToast({ type: 'success', title: 'Berhasil', message: maintNotice });
  }, [maintNotice, showAuthToast]);
  useEffect(() => {
    if (maintError) showAuthToast({ type: 'error', title: 'Gagal', message: maintError });
  }, [maintError, showAuthToast]);
  useEffect(() => {
    if (exportSqlFeedback?.text) {
      showAuthToast({
        type: exportSqlFeedback.type === 'ok' ? 'success' : 'error',
        title: exportSqlFeedback.type === 'ok' ? 'Berhasil' : 'Gagal',
        message: exportSqlFeedback.text,
      });
    }
  }, [exportSqlFeedback, showAuthToast]);

  useEffect(() => {
    if (focusReportId && reports.length > 0) {
      const target = reports.find((r) => r.id === focusReportId);
      if (target) {
        const isDone = !target.isSpam && (target.tahap === 'Selesai' || Boolean(target.kasusDitutup));
        setSearchQuery('');
        if (isSuperAdmin) setFilterKelurahan('Semua');
        setFilterUrgensi('Semua');
        setFilterTahap('Semua');
        if (target.isSpam) {
          setFilterSpam('all');
        }
        setActiveTab(isDone ? 'arsip' : 'laporan');
        setSelectedReport(target);
      }
    }
  }, [focusReportId, navNonce, reports]);

  useEffect(() => {
    if (!focusTab) return;
    const allTabs: Array<typeof activeTab> = [
      'laporan',
      'arsip',
      'peta',
      'kegiatan',
      'absensi',
      'acara',
      'kinerja',
      'jadwal',
      'izin',
      'info_khusus',
      'operasional',
      'koordinasi',
      'popup_home',
      'darurat',
      'chat',
      'kta',
      'akun',
      'tte',
      'site_config',
      'maintenance',
      'system_health',
    ];
    if (allTabs.includes(focusTab as typeof activeTab)) {
      if (!isSuperAdmin && SUPER_ADMIN_ONLY_TABS.has(focusTab as typeof activeTab)) {
        setActiveTab('laporan');
      } else {
        setActiveTab(focusTab as typeof activeTab);
      }
    }
  }, [focusTab, navNonce, isSuperAdmin, SUPER_ADMIN_ONLY_TABS]);

  useEffect(() => {
    if (selectedReport) {
      setNextTahap(selectedReport.tahap);
      setAssignedIds(selectedReport.assignedUserIds || []);
      setReviewReplyText('');
    }
  }, [selectedReport?.id, selectedReport?.assignedUserIds]);

  useEffect(() => {
    setShowCancelDisposisi(false);
    setCancelDisposisiReason('');
    setRejectDecisionNotes({});
  }, [selectedReport?.id]);

  const loadDispositionStats = async () => {
    setDispStatsLoading(true);
    try {
      const res = await apiFetch<{
        officers?: Array<{
          userId: string;
          userName: string;
          diterima: number;
          ajukanTolak: number;
          tolakDisetujui: number;
          menungguKonfirmasi: number;
        }>;
      }>('/api/reports/disposition-stats');
      setDispStatsOfficers(Array.isArray(res.officers) ? res.officers : []);
    } catch {
      setDispStatsOfficers([]);
    } finally {
      setDispStatsLoading(false);
    }
  };

  const handleExportDispositionStatsCsv = () => {
    const headers = ['Nama Anggota', 'Diterima', 'Menunggu Konfirmasi', 'Ajukan Tolak', 'Tolak Disetujui'];
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = dispStatsOfficers.map((r) =>
      [r.userName, r.diterima, r.menungguKonfirmasi, r.ajukanTolak, r.tolakDisetujui].map(esc).join(',')
    );
    const csv = `\uFEFF${[headers.map(esc).join(','), ...rows].join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rekap-disposisi-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (selectedActivity) {
      setActAdminNote(selectedActivity.catatanAdmin || '');
    }
  }, [selectedActivity?.id]);

  useEffect(() => {
    if (!isSuperAdmin || focusTab !== 'chat' || !focusItemId) return;
    const focusKey = `${focusItemId}:${navNonce ?? ''}`;
    if (appliedChatFocusKeyRef.current === focusKey) return;
    const matched = chatSessions.find((s) => s.sessionId === focusItemId);
    if (matched) {
      appliedChatFocusKeyRef.current = focusKey;
      setChatView(matched.status === 'ditutup' ? 'arsip' : 'masuk');
      setActiveChatSession(matched.sessionId);
      setMobileChatOpen(true);
    } else if (chatSessions.length === 0) {
      setActiveChatSession(focusItemId);
      setMobileChatOpen(true);
    } else {
      appliedChatFocusKeyRef.current = focusKey;
      setActiveChatSession(focusItemId);
      setMobileChatOpen(true);
    }
  }, [isSuperAdmin, focusTab, focusItemId, navNonce, chatSessions]);

  useEffect(() => {
    if (!isSuperAdmin || activeTab !== 'chat') return;
    const list =
      chatView === 'arsip'
        ? chatSessions.filter((s) => s.status === 'ditutup')
        : chatSessions.filter((s) => s.status !== 'ditutup');
    if (list.length === 0) {
      if (activeChatSession !== null && (!focusItemId || chatSessions.length > 0)) {
        setActiveChatSession(null);
        setChatMessages([]);
      }
      return;
    }
    const focusKey = focusItemId ? `${focusItemId}:${navNonce ?? ''}` : null;
    if (
      focusItemId &&
      focusKey &&
      appliedChatFocusKeyRef.current !== focusKey &&
      list.some((s) => s.sessionId === focusItemId)
    ) {
      appliedChatFocusKeyRef.current = focusKey;
      if (activeChatSession !== focusItemId) {
        setActiveChatSession(focusItemId);
      }
      return;
    }
    if (!activeChatSession || !list.some((s) => s.sessionId === activeChatSession)) {
      if (focusItemId && activeChatSession === focusItemId && appliedChatFocusKeyRef.current !== focusKey) {
        return;
      }
      if (typeof window === 'undefined' || window.innerWidth >= 1024) {
        setActiveChatSession(list[0].sessionId);
      } else {
        setActiveChatSession(null);
        setMobileChatOpen(false);
      }
    }
  }, [isSuperAdmin, activeTab, chatView, chatSessions, activeChatSession, focusItemId, navNonce]);

  useEffect(() => {
    if (!activeChatSession) return;
    setChatError('');
    apiFetch<{ messages: ChatMessage[] }>(
      `/api/chat/messages/${encodeURIComponent(activeChatSession)}`
    )
      .then((res) => setChatMessages(res.messages))
      .catch(() => null);
    apiFetch(`/api/chat/sessions/${encodeURIComponent(activeChatSession)}/read`, {
      method: 'POST',
    })
      .then(() => fetchChatSessions())
      .catch(() => null);
  }, [activeChatSession]);

  useEffect(() => {
    return subscribeWsEvent((evt) => {
      if (evt.type === 'ws:open' && isSuperAdmin) {
        fetchChatSessions();
        if (activeTab === 'chat' && activeChatSession) {
          apiFetch<{ messages: ChatMessage[] }>(
            `/api/chat/messages/${encodeURIComponent(activeChatSession)}`
          )
            .then((res) => setChatMessages(res.messages))
            .catch(() => null);
        }
      }
      if (
        evt.type === 'report:created' ||
        evt.type === 'report:updated' ||
        evt.type === 'report:deleted' ||
        evt.type === 'report:review_added'
      ) {
        fetchReports();
      }
      if (
        evt.type === 'activity:created' ||
        evt.type === 'activity:updated' ||
        evt.type === 'activity:deleted'
      ) {
        fetchActivities();
      }
      if (evt.type === 'attendance:updated') {
        fetchUsers();
        fetchAttendance();
      }
      if (evt.type === 'leave:created' || evt.type === 'leave:updated') {
        fetchLeaves();
        fetchUsers();
      }
      if (isSuperAdmin && evt.type === 'chat:session_updated') {
        fetchChatSessions();
      }
      if (isSuperAdmin && evt.type === 'chat:session_deleted') {
        const p = evt.payload as { sessionId?: string };
        if (p?.sessionId) {
          setChatSessions((prev) => prev.filter((s) => s.sessionId !== p.sessionId));
          if (p.sessionId === activeChatSession) {
            setActiveChatSession(null);
            setChatMessages([]);
            setMobileChatOpen(false);
          }
        }
      }
      if (isSuperAdmin && evt.type === 'chat:message_deleted') {
        const p = evt.payload as { id?: string; sessionId?: string };
        if (p?.id && p.sessionId === activeChatSession) {
          setChatMessages((prev) => prev.filter((m) => m.id !== p.id));
        }
        fetchChatSessions();
      }
      if (isSuperAdmin && evt.type === 'chat:message') {
        const msg = evt.payload as ChatMessage;
        if (msg.sessionId === activeChatSession) {
          setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          if (msg.senderRole === 'warga') {
            setWargaTyping(false);
            if (activeTab === 'chat') {
              apiFetch(`/api/chat/sessions/${encodeURIComponent(activeChatSession)}/read`, {
                method: 'POST',
              })
                .then(() => fetchChatSessions())
                .catch(() => null);
              return;
            }
          }
        }
        fetchChatSessions();
      }
      if (evt.type === 'patrol:created' || evt.type === 'patrol:updated') {
        fetchPatrolFindings();
      }
      if (evt.type === 'emergency:alert') {
        refreshEmergencyAlerts();
      }
      if (
        isSuperAdmin &&
        (evt.type === 'special_announcement:created' ||
          evt.type === 'special_announcement:deleted')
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
      if (evt.type === 'face_settings:updated' && evt.payload) {
        setFaceSettings(evt.payload as FaceVerificationSettings);
      }
      if ((isSuperAdmin || user?.role === 'admin_kelurahan') && evt.type === 'chat:typing') {
        const p = evt.payload as { sessionId: string; senderRole: string; isTyping: boolean };
        if (p.sessionId === activeChatSession && p.senderRole === 'warga') {
          setWargaTyping(p.isTyping);
        }
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subscribeWsEvent, activeChatSession, activeTab, isSuperAdmin]);

  useEffect(() => {
    const container = chatMessagesContainerRef.current;
    if (!container) return;
    window.requestAnimationFrame(() => {
      container.scrollTo({ top: container.scrollHeight, behavior: 'auto' });
    });
  }, [chatMessages, wargaTyping, activeChatSession]);

  // Gentle polling fallback for Live Chat Warga -> Super Admin (WebSocket pushes messages in real time)
  useEffect(() => {
    if (!isSuperAdmin) return;
    const poll = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchChatSessions();
      if (activeTab === 'chat' && activeChatSession) {
        apiFetch<{ messages: ChatMessage[] }>(
          `/api/chat/messages/${encodeURIComponent(activeChatSession)}`,
          { cache: 'no-store' }
        )
          .then((res) => {
            if (Array.isArray(res.messages)) {
              const incoming = res.messages;
              setChatMessages((prev) => {
                if (
                  prev.length === incoming.length &&
                  prev.every((m, idx) => {
                    const n = incoming[idx];
                    return (
                      m.id === n.id &&
                      m.text === n.text &&
                      m.imageUrl === n.imageUrl
                    );
                  })
                ) {
                  return prev;
                }
                return incoming;
              });
              const lastMsg = incoming[incoming.length - 1];
              if (lastMsg?.senderRole === 'warga') {
                apiFetch(`/api/chat/sessions/${encodeURIComponent(activeChatSession)}/read`, {
                  method: 'POST',
                }).catch(() => null);
              }
            }
          })
          .catch(() => null);
      }
    };
    const intervalMs = activeTab === 'chat' ? 18_000 : 45_000;
    const id = window.setInterval(poll, intervalMs);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuperAdmin, activeTab, activeChatSession]);

  const spamReportsCount = useMemo(() => reports.filter((r) => r.isSpam).length, [reports]);
  const pendingEscalationCount = useMemo(
    () => reports.filter((r) => r.escalationStatus === 'Menunggu').length,
    [reports]
  );

  const ACTIVE_REPORT_STATUSES: TahapLaporan[] = [
    'Tulis Laporan',
    'Proses Verifikasi',
    'Tindak Lanjut',
    'Beri Tanggapan',
  ];

  const slaSummary = useMemo(() => {
    let overdueCount = 0;
    let warningCount = 0;
    for (const r of reports) {
      if (r.isSpam) continue;
      if (isSuperAdmin && filterKelurahan !== 'Semua' && r.kelurahan !== filterKelurahan) continue;
      const sla = computeReportSla(r);
      if (sla.state === 'overdue') overdueCount += 1;
      else if (sla.state === 'warning') warningCount += 1;
    }
    return { overdueCount, warningCount };
  }, [reports, isSuperAdmin, filterKelurahan]);

  const baseFilteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((r) => {
      if (filterSpam === 'valid' && r.isSpam) return false;
      if (filterSpam === 'spam' && !r.isSpam) return false;
      if (isSuperAdmin && filterKelurahan !== 'Semua' && r.kelurahan !== filterKelurahan) {
        return false;
      }
      if (filterUrgensi !== 'Semua' && r.urgensi !== filterUrgensi) return false;
      if (filterDateFrom || filterDateTo) {
        const refDate = (r.tanggalKejadian || r.createdAt || '').slice(0, 10);
        if (filterDateFrom && refDate < filterDateFrom) return false;
        if (filterDateTo && refDate > filterDateTo) return false;
      }
      if (filterSla !== 'Semua') {
        const slaState = computeReportSla(r).state;
        if (filterSla === 'overdue' && slaState !== 'overdue') return false;
        if (filterSla === 'warning' && slaState !== 'warning' && slaState !== 'overdue') {
          return false;
        }
      }
      if (!q) return true;
      return (
        r.ticketNumber.toLowerCase().includes(q) ||
        r.judul.toLowerCase().includes(q) ||
        r.lokasi.toLowerCase().includes(q) ||
        r.namaPelapor.toLowerCase().includes(q)
      );
    });
  }, [
    reports,
    searchQuery,
    filterSpam,
    isSuperAdmin,
    filterKelurahan,
    filterUrgensi,
    filterDateFrom,
    filterDateTo,
    filterSla,
  ]);

  const reportStatusSections = useMemo(() => {
    const urgWeight: Record<string, number> = {
      Darurat: 0,
      Tinggi: 1,
      Sedang: 2,
      Rendah: 3,
    };
    const sortByUrgencyAndNewest = (a: Report, b: Report) => {
      const aDone = a.isSpam || a.tahap === 'Selesai' || Boolean(a.kasusDitutup) ? 1 : 0;
      const bDone = b.isSpam || b.tahap === 'Selesai' || Boolean(b.kasusDitutup) ? 1 : 0;
      if (aDone === 0 && bDone === 0) {
        const aFollow = a.lastFollowUpAt ? new Date(a.lastFollowUpAt).getTime() : 0;
        const bFollow = b.lastFollowUpAt ? new Date(b.lastFollowUpAt).getTime() : 0;
        if (aFollow !== bFollow) return bFollow - aFollow;
      }
      const ua = urgWeight[a.urgensi] ?? 9;
      const ub = urgWeight[b.urgensi] ?? 9;
      if (ua !== ub) return ua - ub;
      const createdDiff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      if (createdDiff !== 0) return createdDiff;
      return (
        new Date(b.updatedAt || b.createdAt).getTime() -
        new Date(a.updatedAt || a.createdAt).getTime()
      );
    };

    const isCompletedReport = (r: Report) =>
      !r.isSpam && (r.tahap === 'Selesai' || Boolean(r.kasusDitutup));

    const activeGroups = ACTIVE_REPORT_STATUSES.map((status) => {
      const items = baseFilteredReports
        .filter((r) => !r.isSpam && !isCompletedReport(r) && r.tahap === status)
        .slice()
        .sort(sortByUrgencyAndNewest);
      const daruratCount = items.filter((r) => r.urgensi === 'Darurat').length;
      const tinggiCount = items.filter((r) => r.urgensi === 'Tinggi').length;
      return { status, items, daruratCount, tinggiCount };
    });

    const completedReports = baseFilteredReports
      .filter((r) => isCompletedReport(r))
      .slice()
      .sort(sortByUrgencyAndNewest);

    const spamReports = baseFilteredReports
      .filter((r) => Boolean(r.isSpam))
      .slice()
      .sort(sortByUrgencyAndNewest);

    const activeTotal = activeGroups.reduce((acc, g) => acc + g.items.length, 0);

    return {
      activeGroups,
      completedReports,
      spamReports,
      activeTotal,
      totalCount: baseFilteredReports.length,
    };
  }, [baseFilteredReports]);

  const hasPendingRejection = (rep: Report) =>
    !rep.kasusDitutup &&
    Boolean(
      rep.dispositionResponses &&
        Object.values(rep.dispositionResponses).some(
          (resp) => resp.status === 'Ditolak' && (!resp.approvalStatus || resp.approvalStatus === 'Menunggu')
        )
    );

  const pendingRejectionCount = useMemo(
    () => baseFilteredReports.filter((r) => hasPendingRejection(r)).length,
    [baseFilteredReports]
  );

  const dispositionSummaryStats = useMemo(() => {
    let diterima = 0;
    let menungguTolak = 0;
    let menungguKonfirmasi = 0;
    for (const r of baseFilteredReports) {
      if (r.isSpam || r.kasusDitutup || r.tahap === 'Selesai') continue;
      const respMap = r.dispositionResponses || {};
      for (const resp of Object.values(respMap)) {
        if (resp.status === 'Diterima') diterima++;
        else if (resp.status === 'Ditolak' && (!resp.approvalStatus || resp.approvalStatus === 'Menunggu')) {
          menungguTolak++;
        }
      }
      if (Array.isArray(r.assignedUserIds)) {
        for (const uid of r.assignedUserIds) {
          if (!respMap[uid]) menungguKonfirmasi++;
        }
      }
    }
    return { diterima, menungguTolak, menungguKonfirmasi };
  }, [baseFilteredReports]);

  const filteredReports = useMemo(() => {
    if (filterTahap === 'MenungguTolak') {
      return baseFilteredReports.filter((r) => hasPendingRejection(r));
    }
    if (filterTahap === 'SemuaTotal') {
      return [
        ...reportStatusSections.activeGroups.flatMap((g) => g.items),
        ...reportStatusSections.completedReports,
      ];
    }
    if (filterTahap === 'Perlu Tindakan') {
      return reportStatusSections.activeGroups
        .filter((g) => g.status === 'Tulis Laporan' || g.status === 'Proses Verifikasi')
        .flatMap((g) => g.items);
    }
    if (filterTahap === 'Semua' || filterTahap === 'Selesai') {
      return [
        ...reportStatusSections.activeGroups.flatMap((g) => g.items),
        ...reportStatusSections.spamReports,
      ];
    }
    const group = reportStatusSections.activeGroups.find((g) => g.status === filterTahap);
    return group ? group.items : [];
  }, [filterTahap, reportStatusSections]);

  const handleKpiCardClick = (target: 'total' | 'perlu_tindakan' | 'darurat' | 'selesai') => {
    setSearchQuery('');
    if (isSuperAdmin) setFilterKelurahan('Semua');
    setFilterSpam('valid');
    if (target === 'total') {
      setActiveTab('laporan');
      setFilterUrgensi('Semua');
      setFilterTahap('SemuaTotal');
    } else if (target === 'perlu_tindakan') {
      setActiveTab('laporan');
      setFilterUrgensi('Semua');
      setFilterTahap('Perlu Tindakan');
    } else if (target === 'darurat') {
      setActiveTab('laporan');
      setFilterUrgensi('Darurat');
      setFilterTahap('Semua');
    } else {
      setActiveTab('arsip');
      setFilterUrgensi('Semua');
      setFilterTahap('Semua');
    }
    window.requestAnimationFrame(() => {
      document.getElementById('admin-reports-workspace')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  };

  const archivedReports = reportStatusSections.completedReports;

  const visibleReports = useMemo(
    () => (activeTab === 'arsip' ? archivedReports : filteredReports),
    [activeTab, archivedReports, filteredReports]
  );

  const handleExportReportsCsv = () => {
    const rows = visibleReports.map((r) => {
      const sla = computeReportSla(r);
      return [
        r.ticketNumber,
        formatDateIndo(r.createdAt, true),
        r.tanggalKejadian || '',
        r.kelurahan,
        r.judul,
        r.jenisLaporan,
        r.lokasi,
        r.urgensi,
        r.tahap,
        sla.label,
        r.namaPelapor,
        (r.assignedNames || []).join('; '),
        r.kasusDitutup ? 'Ya' : 'Tidak',
      ];
    });
    const dateTag = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const prefix = activeTab === 'arsip' ? 'arsip_laporan' : 'laporan_pengaduan';
    downloadCsvFile(
      `simandja_${prefix}_${dateTag}.csv`,
      [
        'No. Tiket',
        'Waktu Dibuat',
        'Tanggal Kejadian',
        'Kelurahan',
        'Judul',
        'Kategori',
        'Lokasi',
        'Urgensi',
        'Tahap',
        'Status SLA',
        'Pelapor',
        'Petugas Ditugaskan',
        'Kasus Ditutup',
      ],
      rows
    );
    showAuthToast({
      type: 'success',
      title: 'Ekspor CSV Berhasil',
      message: `${rows.length} data laporan diunduh dalam format Excel/CSV.`,
    });
  };

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      if (auditCategoryFilter !== 'Semua' && entry.category !== auditCategoryFilter) return false;
      if (!q) return true;
      return (
        entry.actorName.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q) ||
        (entry.targetLabel || '').toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditCategoryFilter, auditSearch]);

  useEffect(() => {
    if (activeTab !== 'laporan' && activeTab !== 'arsip') return;
    if (visibleReports.length === 0) {
      if (selectedReport !== null) setSelectedReport(null);
      return;
    }
    if (!selectedReport || !visibleReports.some((r) => r.id === selectedReport.id)) {
      setSelectedReport(visibleReports[0]);
    }
  }, [activeTab, visibleReports, selectedReport]);

  useEffect(() => {
    if ((activeTab === 'laporan' || activeTab === 'arsip') && selectedReport?.id) {
      void markNotificationsReadBy((n) => n.reportId === selectedReport.id);
    } else if (activeTab === 'absensi') {
      void markNotificationsReadBy((n) => n.type === 'attendance_dinas_luar');
    } else if (activeTab === 'izin') {
      void markNotificationsReadBy((n) => n.type === 'leave' || n.ticketNumber === 'IZIN');
    } else if (activeTab === 'kinerja') {
      void markNotificationsReadBy(
        (n) => n.ticketNumber === 'PATROLI' || n.reportId.startsWith('ptr-')
      );
    } else if (activeTab === 'info_khusus') {
      void markNotificationsReadBy((n) => n.ticketNumber === 'INFO KHUSUS');
    } else if (activeTab === 'darurat') {
      void markNotificationsReadBy(
        (n) => n.type === 'emergency' && n.ticketNumber !== 'INFO KHUSUS'
      );
    }
  }, [activeTab, selectedReport?.id, notifications, markNotificationsReadBy]);

  const kpiSummary = useMemo(() => {
    const validReports = reports.filter((r) => !r.isSpam);
    const total = validReports.length;
    const isCompleted = (r: Report) => r.tahap === 'Selesai' || Boolean(r.kasusDitutup);
    const perluVerifikasi = validReports.filter(
      (r) => !isCompleted(r) && (r.tahap === 'Tulis Laporan' || r.tahap === 'Proses Verifikasi')
    ).length;
    const darurat = validReports.filter((r) => r.urgensi === 'Darurat' && !isCompleted(r)).length;
    const selesai = validReports.filter((r) => isCompleted(r)).length;
    return { total, perluVerifikasi, darurat, selesai };
  }, [reports]);

  const officerList = useMemo(() => {
    const q = kinerjaSearch.trim().toLowerCase();
    return usersList
      .filter((u) => u.role === 'anggota')
      .filter((u) => {
        const unit = u.unitTugas || u.kelurahan || 'Satgas Linmas Kecamatan';
        if (kinerjaUnitFilter !== 'Semua') {
          if (kinerjaUnitFilter === 'Kelurahan' && unit === 'Satgas Linmas Kecamatan') return false;
          if (kinerjaUnitFilter !== 'Kelurahan' && unit !== kinerjaUnitFilter) return false;
        }
        if (!q) return true;
        return (
          u.namaLengkap.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          unit.toLowerCase().includes(q)
        );
      });
  }, [usersList, kinerjaSearch, kinerjaUnitFilter]);

  useEffect(() => {
    if (officerList.length > 0 && !officerList.some((o) => o.id === selectedOfficerId)) {
      setSelectedOfficerId(officerList[0].id);
    }
  }, [officerList, selectedOfficerId]);

  const selectedOfficer = useMemo(
    () => officerList.find((o) => o.id === selectedOfficerId) || officerList[0] || null,
    [officerList, selectedOfficerId]
  );

  const activeChatSessions = useMemo(
    () => chatSessions.filter((s) => s.status !== 'ditutup'),
    [chatSessions]
  );

  const archivedChatSessions = useMemo(
    () => chatSessions.filter((s) => s.status === 'ditutup'),
    [chatSessions]
  );

  const displayedChatSessions = chatView === 'arsip' ? archivedChatSessions : activeChatSessions;

  const selectedChatSession = useMemo(
    () => chatSessions.find((s) => s.sessionId === activeChatSession) || null,
    [chatSessions, activeChatSession]
  );

  const totalUnreadChats = useMemo(
    () => activeChatSessions.reduce((acc, s) => acc + (s.unreadByAdmin || 0), 0),
    [activeChatSessions]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return usersList.filter((u) => {
      if (isSuperAdmin && userRoleFilter !== 'Semua' && u.role !== userRoleFilter) return false;
      if (!q) return true;
      return (
        u.namaLengkap.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.unitTugas || '').toLowerCase().includes(q) ||
        (u.kelurahan || '').toLowerCase().includes(q)
      );
    });
  }, [usersList, userSearch, isSuperAdmin, userRoleFilter]);

  const filteredKta = useMemo(() => {
    const q = ktaSearch.trim().toLowerCase();
    return ktaList.filter((k) => {
      if (ktaUnitFilter !== 'Semua' && k.unitTugas !== ktaUnitFilter) return false;
      if (!q) return true;
      return (
        k.nomorKta.toLowerCase().includes(q) ||
        k.namaLengkap.toLowerCase().includes(q) ||
        k.jabatan.toLowerCase().includes(q) ||
        k.unitTugas.toLowerCase().includes(q)
      );
    });
  }, [ktaList, ktaSearch, ktaUnitFilter]);

  const filteredActivities = useMemo(() => {
    const q = actSearch.trim().toLowerCase();
    return activities.filter((a) => {
      if (actFilterUnit !== 'Semua') {
        if (actFilterUnit === 'Satlinmas Kelurahan' && a.unitTugas === 'Satgas Linmas Kecamatan') {
          return false;
        }
        if (actFilterUnit !== 'Satlinmas Kelurahan' && a.unitTugas !== actFilterUnit) {
          return false;
        }
      }
      if (actFilterJenis !== 'Semua' && a.jenisKegiatan !== actFilterJenis) return false;
      if (actFilterStatus !== 'Semua' && a.statusPantauan !== actFilterStatus) return false;
      if (!q) return true;
      return (
        a.judul.toLowerCase().includes(q) ||
        a.namaAnggota.toLowerCase().includes(q) ||
        a.lokasi.toLowerCase().includes(q) ||
        (a.jenisLainnya || '').toLowerCase().includes(q)
      );
    });
  }, [activities, actSearch, actFilterUnit, actFilterJenis, actFilterStatus]);

  const pendingActivitiesCount = useMemo(
    () => activities.filter((a) => a.statusPantauan === 'Menunggu Pantauan').length,
    [activities]
  );

  const isSuspiciousAttendance = useCallback(
    (rec: AttendanceRecord): boolean => {
      const method = rec.metode_absen || (rec.faceVerified ? 'wajah' : 'manual');
      if (method === 'manual' && !faceSettings.allowManualFallback) return true;
      if (method === 'wajah' && faceSettings.allowFaceAttendance === false) return true;
      if (method === 'wajah') {
        const minSimPct = Math.round(faceSettings.minSimilarity * 100);
        const minLivePct = Math.round(faceSettings.minLiveness * 100);
        const minAntiPct = Math.round(faceSettings.minAntispoof * 100);
        if (typeof rec.skor_kemiripan === 'number' && rec.skor_kemiripan < minSimPct + 4) {
          return true;
        }
        if (typeof rec.skor_liveness === 'number' && rec.skor_liveness < minLivePct + 4) {
          return true;
        }
        if (typeof rec.skor_antispoof === 'number' && rec.skor_antispoof < minAntiPct + 4) {
          return true;
        }
      }
      if (!rec.isWfh && !rec.isDinasLuar && typeof rec.distanceKm === 'number' && rec.distanceKm > 0.15) {
        return true;
      }
      return false;
    },
    [faceSettings]
  );

  const filteredAttendance = useMemo(() => {
    const q = attSearch.trim().toLowerCase();
    return attendanceRecords.filter((rec) => {
      const unit = rec.unitTugas || rec.kelurahan || 'Satgas Linmas Kecamatan';
      if (attFilterUnit !== 'Semua') {
        if (attFilterUnit === 'Kelurahan' && unit === 'Satgas Linmas Kecamatan') return false;
        if (attFilterUnit !== 'Kelurahan' && unit !== attFilterUnit) return false;
      }
      if (attFilterShift !== 'Semua' && rec.shift !== attFilterShift) return false;
      const ket = rec.ketepatan || 'Tepat Waktu';
      if (attFilterKetepatan !== 'Semua' && ket !== attFilterKetepatan) return false;
      const method = rec.metode_absen || (rec.faceVerified ? 'wajah' : 'manual');
      if (attFilterMethod === 'wajah' && method !== 'wajah') return false;
      if (attFilterMethod === 'manual' && method !== 'manual') return false;
      if (attFilterMethod === 'wfh' && !rec.isWfh) return false;
      if (attFilterMethod === 'mencurigakan' && !isSuspiciousAttendance(rec)) return false;
      if (!q) return true;
      return (
        rec.namaAnggota.toLowerCase().includes(q) ||
        unit.toLowerCase().includes(q) ||
        (rec.catatan || '').toLowerCase().includes(q) ||
        (rec.wfhKeterangan || '').toLowerCase().includes(q)
      );
    });
  }, [
    attendanceRecords,
    attSearch,
    attFilterUnit,
    attFilterShift,
    attFilterKetepatan,
    attFilterMethod,
    isSuspiciousAttendance,
  ]);

  const filteredLeaves = useMemo(() => {
    const q = leaveSearch.trim().toLowerCase();
    return leaves.filter((lv) => {
      if (leaveFilterUnit !== 'Semua') {
        if (leaveFilterUnit === 'Kelurahan' && lv.unitTugas === 'Satgas Linmas Kecamatan') {
          return false;
        }
        if (leaveFilterUnit !== 'Kelurahan' && lv.unitTugas !== leaveFilterUnit) {
          return false;
        }
      }
      if (leaveFilterJenis !== 'Semua' && lv.jenisIzin !== leaveFilterJenis) return false;
      if (leaveFilterStatus !== 'Semua' && lv.status !== leaveFilterStatus) return false;
      if (!q) return true;
      return (
        lv.namaAnggota.toLowerCase().includes(q) ||
        lv.keterangan.toLowerCase().includes(q) ||
        lv.unitTugas.toLowerCase().includes(q) ||
        (lv.jenisLainnya || '').toLowerCase().includes(q)
      );
    });
  }, [leaves, leaveSearch, leaveFilterUnit, leaveFilterJenis, leaveFilterStatus]);

  const pendingLeavesCount = useMemo(
    () => leaves.filter((l) => l.status === 'Menunggu Persetujuan').length,
    [leaves]
  );

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-10">
        <div className="h-[520px] bg-white border border-slate-200/80 rounded-3xl animate-pulse" />
      </div>
    );
  }

  if (!user) return <Navigate to="/masuk" state={{ from: location.pathname }} replace />;
  if (user.role !== 'super_admin' && user.role !== 'cs' && user.role !== 'admin_kelurahan') {
    return <Navigate to={getDashboardRouteForRole(user.role)} replace />;
  }
  if (user.role === 'cs' && location.pathname !== '/cs') {
    return <Navigate to="/cs" replace />;
  }
  if (user.role === 'admin_kelurahan' && location.pathname !== '/admin-kelurahan') {
    return <Navigate to="/admin-kelurahan" replace />;
  }
  if (user.role === 'super_admin' && location.pathname !== '/admin') {
    return <Navigate to="/admin" replace />;
  }

  const handleLogout = async () => {
    const ok = await confirmAction({
      title: 'Konfirmasi Keluar',
      message: 'Apakah kamu yakin ingin keluar?',
      confirmLabel: 'Ya, Keluar',
      cancelLabel: 'Batal',
      variant: 'danger',
    });
    if (!ok) return;
    await logout();
    navigate('/');
  };

  const handleReportUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReport) return;
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await apiFetch<{
        report: Report;
      }>(`/api/reports/${encodeURIComponent(selectedReport.id)}/progress`, {
        method: 'POST',
        body: JSON.stringify({
          tahap: nextTahap,
          catatan,
          fotoUrl: fotoUrl || undefined,
        }),
      });
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      setCatatan('');
      setFotoUrl('');
      setStatusMsg(
        nextTahap === 'Selesai'
          ? `Tiket ${res.report.ticketNumber} telah selesai ditangani dan dipindahkan ke Arsip Laporan Pengaduan.`
          : `Progres tiket ${res.report.ticketNumber} diperbarui ke tahap ${nextTahap}.`
      );
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleSaveAssignment = async () => {
    if (!selectedReport) return;
    const confirmed = await confirmAction({
      title: 'Konfirmasi Disposisi Laporan',
      message:
        'Apakah Anda yakin ingin mendisposisikan laporan ini kepada anggota terpilih? Status tiket otomatis berubah ke Proses Verifikasi.',
      confirmLabel: 'Ya, Disposisikan',
      variant: 'primary',
    });
    if (!confirmed) return;
    setAssignSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodeURIComponent(selectedReport.id)}/assign`,
        {
          method: 'PATCH',
          body: JSON.stringify({ assignedUserIds: assignedIds }),
        }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      setStatusMsg(
        res.report.assignedNames && res.report.assignedNames.length > 0
          ? `Tiket ${res.report.ticketNumber} ditunjuk kepada ${res.report.assignedNames.join(', ')}.`
          : `Penunjukan anggota pada tiket ${res.report.ticketNumber} telah dikosongkan.`
      );
      if (showDispStatsPanel) void loadDispositionStats();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setAssignSaving(false);
    }
  };

  const handleCancelAssignment = async () => {
    if (!selectedReport || cancelDisposisiSaving) return;
    setCancelDisposisiSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodeURIComponent(selectedReport.id)}/assign/cancel`,
        {
          method: 'PATCH',
          body: JSON.stringify({ reason: cancelDisposisiReason.trim() || undefined }),
        }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      setAssignedIds([]);
      setShowDisposisiPicker(false);
      setShowCancelDisposisi(false);
      setCancelDisposisiReason('');
      setStatusMsg(`Disposisi pada tiket ${res.report.ticketNumber} telah dibatalkan.`);
      if (showDispStatsPanel) void loadDispositionStats();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setCancelDisposisiSaving(false);
    }
  };

  const handleRejectDispositionDecision = async (
    anggotaUserId: string,
    decision: 'Setujui' | 'Tolak'
  ) => {
    if (!selectedReport || rejectDecisionLoadingId) return;
    setRejectDecisionLoadingId(anggotaUserId);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const note = (rejectDecisionNotes[anggotaUserId] || '').trim();
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodeURIComponent(selectedReport.id)}/assign/reject-decision`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            anggotaUserId,
            decision,
            note: note || undefined,
          }),
        }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      setAssignedIds(res.report.assignedUserIds || []);
      setRejectDecisionNotes((prev) => {
        const next = { ...prev };
        delete next[anggotaUserId];
        return next;
      });
      if (decision === 'Setujui' && (!res.report.assignedUserIds || res.report.assignedUserIds.length === 0)) {
        setShowDisposisiPicker(true);
      }
      setStatusMsg(
        decision === 'Setujui'
          ? !res.report.assignedUserIds || res.report.assignedUserIds.length === 0
            ? `Penolakan disposisi disetujui & petugas dilepas. Silakan pilih petugas pengganti.`
            : `Penolakan disposisi disetujui. Status disposisi anggota telah dilepas.`
          : `Pengajuan penolakan ditolak. Anggota tetap berstatus ditugaskan.`
      );
      if (showDispStatsPanel) void loadDispositionStats();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setRejectDecisionLoadingId(null);
    }
  };

  const handleSetPresenceMode = async (mode: 'auto' | 'online' | 'standby') => {
    if (togglingPresence) return;
    setTogglingPresence(true);
    setStatusMsg('');
    setErrorMsg('');
    setChatError('');
    try {
      const nextPresence = await apiFetch<{
        adminOnline: boolean;
        statusLabel: string;
        connectedAdmins: number;
        manualStandby: boolean;
        mode?: 'auto' | 'online' | 'standby';
        reason?: string;
        scheduleWindow?: string;
      }>('/api/chat/admin-status', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          ...(mode === 'standby' ? { standby: true } : mode === 'online' ? { standby: false } : {}),
        }),
      });
      updatePresence(nextPresence);
      await refreshPresence();
      const msg =
        mode === 'auto'
          ? `Mode Jadwal Otomatis diaktifkan (Senin–Jumat 08.00–15.00 WIB · Saat ini: ${nextPresence.statusLabel}).`
          : `Status Layanan Pengaduan Langsung diubah menjadi ${nextPresence.statusLabel}.`;
      setStatusMsg(msg);
      showAuthToast({
        type: 'success',
        title:
          mode === 'auto'
            ? 'Jadwal Otomatis Aktif'
            : nextPresence.adminOnline
              ? 'Mode Online Aktif'
              : 'Mode Siap Siaga Aktif',
        message: msg,
      });
    } catch (err) {
      const errText = (err as Error).message || 'Gagal mengubah status Layanan Pengaduan Langsung.';
      setErrorMsg(errText);
      setChatError(errText);
      showAuthToast({
        type: 'error',
        title: 'Gagal Mengubah Status',
        message: errText,
      });
    } finally {
      setTogglingPresence(false);
    }
  };

  const handleToggleStandby = () =>
    handleSetPresenceMode(presence.adminOnline ? 'standby' : 'online');

  const handleAdminTyping = (val: string) => {
    setChatInput(val);
    if (!activeChatSession || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'chat:typing',
        sessionId: activeChatSession,
        senderRole: 'admin',
        senderName: user.namaLengkap,
        isTyping: true,
      })
    );
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'chat:typing',
            sessionId: activeChatSession,
            senderRole: 'admin',
            senderName: user.namaLengkap,
            isTyping: false,
          })
        );
      }
    }, 1500);
  };

  const handleSelectAdminChatPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setChatError('Lampiran harus berupa file gambar (JPG, PNG, atau WebP).');
      return;
    }
    setChatError('');
    setChatCompressing(true);
    try {
      const compressed = await compressImageFile(file, 960, 0.78);
      setChatPendingImage(compressed);
    } catch (err) {
      setChatError((err as Error).message || 'Gagal memproses foto lampiran.');
    } finally {
      setChatCompressing(false);
    }
  };

  const handleSendAdminChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    const imgToSend = chatPendingImage;
    if (!activeChatSession || selectedChatSession?.status === 'ditutup' || (!text && !imgToSend) || sendingChat) return;
    setSendingChat(true);
    setChatError('');
    setChatInput('');
    setChatPendingImage('');
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'chat:typing',
          sessionId: activeChatSession,
          senderRole: 'admin',
          senderName: user.namaLengkap,
          isTyping: false,
        })
      );
    }
    try {
      const res = await apiFetch<{ message: ChatMessage; session?: ChatSessionSummary }>(
        '/api/chat/messages',
        {
          method: 'POST',
          body: JSON.stringify({
            sessionId: activeChatSession,
            senderName: user.namaLengkap,
            text,
            ...(imgToSend ? { imageUrl: imgToSend } : {}),
          }),
        }
      );
      if (res.message) {
        setChatMessages((prev) =>
          prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
        );
      }
      if (res.session) {
        setChatSessions((prev) => {
          const filtered = prev.filter((s) => s.sessionId !== res.session!.sessionId);
          return [res.session!, ...filtered];
        });
      } else {
        fetchChatSessions();
      }
    } catch (err) {
      const errText = (err as Error).message || 'Gagal mengirim balasan chat.';
      setChatInput(text);
      if (imgToSend) setChatPendingImage(imgToSend);
      setChatError(errText);
      setErrorMsg(errText);
    } finally {
      setSendingChat(false);
    }
  };

  const handleAcceptChat = async (sess: ChatSessionSummary) => {
    if (acceptingChatId) return;
    setAcceptingChatId(sess.sessionId);
    setChatError('');
    try {
      const res = await apiFetch<{ session: ChatSessionSummary }>(
        `/api/chat/sessions/${encodeURIComponent(sess.sessionId)}/accept`,
        { method: 'POST' }
      );
      if (res.session) {
        setChatSessions((prev) =>
          prev.map((s) => (s.sessionId === res.session.sessionId ? res.session : s))
        );
      } else {
        fetchChatSessions();
      }
      setActiveChatSession(sess.sessionId);
      setChatView('masuk');
    } catch (err) {
      const errText = (err as Error).message || 'Gagal menerima chat.';
      setChatError(errText);
      setErrorMsg(errText);
    } finally {
      setAcceptingChatId(null);
    }
  };

  const handleTransferChat = async (payload: {
    targetRole: ChatTransferTargetRole;
    targetKelurahan?: string;
    note?: string;
  }) => {
    if (!selectedChatSession || transferringChat) return;
    setTransferringChat(true);
    setChatError('');
    try {
      const res = await apiFetch<{ session: ChatSessionSummary; message?: ChatMessage }>(
        `/api/chat/sessions/${encodeURIComponent(selectedChatSession.sessionId)}/transfer`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      if (res.session) {
        setChatSessions((prev) =>
          prev.map((s) => (s.sessionId === res.session.sessionId ? res.session : s))
        );
      }
      if (res.message) {
        setChatMessages((prev) =>
          prev.some((m) => m.id === res.message!.id) ? prev : [...prev, res.message!]
        );
      }
      setShowTransferChatModal(false);
      void fetchChatSessions();
      const targetText =
        payload.targetRole === 'super_admin'
          ? 'Admin Kecamatan'
          : payload.targetRole === 'admin_kelurahan'
            ? `Admin Kelurahan ${payload.targetKelurahan || ''}`
            : 'Customer Service Lapor Simandja';
      showAuthToast({
        type: 'success',
        title: 'Chat Dialihkan',
        message: `Percakapan berhasil dialihkan ke ${targetText}.`,
      });
    } catch (err) {
      const errText = (err as Error).message || 'Gagal mengalihkan percakapan.';
      setChatError(errText);
      setErrorMsg(errText);
    } finally {
      setTransferringChat(false);
    }
  };

  const handleConfirmCloseChat = async () => {
    if (!confirmCloseChat || closingChat) return;
    setClosingChat(true);
    setChatError('');
    try {
      const targetId = confirmCloseChat.sessionId;
      const res = await apiFetch<{ session: ChatSessionSummary; message?: ChatMessage }>(
        `/api/chat/sessions/${encodeURIComponent(targetId)}/close`,
        { method: 'POST' }
      );
      if (res.session) {
        setChatSessions((prev) =>
          prev.map((s) => (s.sessionId === res.session.sessionId ? res.session : s))
        );
      } else {
        fetchChatSessions();
      }
      if (res.message && activeChatSession === targetId) {
        setChatMessages((prev) =>
          prev.some((m) => m.id === res.message!.id) ? prev : [...prev, res.message!]
        );
      }
      setConfirmCloseChat(null);
      setChatView('arsip');
      setActiveChatSession(targetId);
    } catch (err) {
      const errText = (err as Error).message || 'Gagal mengakhiri chat.';
      setChatError(errText);
      setErrorMsg(errText);
    } finally {
      setClosingChat(false);
    }
  };

  const handleConfirmDeleteChat = async () => {
    if (!confirmDeleteChat || deletingChat) return;
    setDeletingChat(true);
    setChatError('');
    const targetId = confirmDeleteChat.sessionId;
    try {
      const res = await apiFetch<{ hiddenOnly?: boolean; message?: string }>(
        `/api/chat/sessions/${encodeURIComponent(targetId)}`,
        {
          method: 'DELETE',
        }
      );
      setChatSessions((prev) => prev.filter((s) => s.sessionId !== targetId));
      if (activeChatSession === targetId) {
        setActiveChatSession(null);
        setChatMessages([]);
        setMobileChatOpen(false);
      }
      setConfirmDeleteChat(null);
      void fetchChatSessions();
      showAuthToast({
        type: 'success',
        title: res?.hiddenOnly ? 'Dihapus dari Dashboard Anda' : 'Chat Dihapus',
        message: res?.hiddenOnly
          ? res.message ||
            'Percakapan disembunyikan dari dashboard Anda. Petugas tujuan tetap menangani chat ini.'
          : 'Sesi percakapan berhasil dihapus.',
      });
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      if (status === 404) {
        setChatSessions((prev) => prev.filter((s) => s.sessionId !== targetId));
        if (activeChatSession === targetId) {
          setActiveChatSession(null);
          setChatMessages([]);
          setMobileChatOpen(false);
        }
        setConfirmDeleteChat(null);
        void fetchChatSessions();
      } else {
        const errText = (err as Error).message || 'Gagal menghapus percakapan.';
        setChatError(errText);
        setErrorMsg(errText);
      }
    } finally {
      setDeletingChat(false);
    }
  };

  const handleDeleteLiveChatMessage = async (msgId: string) => {
    const confirmed = await confirmAction({
      title: 'Konfirmasi Hapus Pesan',
      message: 'Apakah Anda yakin ingin menghapus pesan live chat ini?',
      confirmLabel: 'Ya, Hapus',
      variant: 'danger',
    });
    if (!confirmed) return;
    if (deletingChatMsgId) return;
    setDeletingChatMsgId(msgId);
    setChatError('');
    try {
      await apiFetch(`/api/chat/messages/${encodeURIComponent(msgId)}`, {
        method: 'DELETE',
      });
      setChatMessages((prev) => prev.filter((m) => m.id !== msgId));
      void fetchChatSessions();
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      if (status === 404) {
        setChatMessages((prev) => prev.filter((m) => m.id !== msgId));
        void fetchChatSessions();
      } else {
        setChatError((err as Error).message || 'Gagal menghapus pesan.');
      }
    } finally {
      setDeletingChatMsgId(null);
    }
  };

  const startEditUser = (u: PublicUser) => {
    setUserMode('edit');
    setEditingUser(u);
    setEditNama(u.namaLengkap);
    setEditUsername(u.username);
    setEditEmail(u.email);
    setEditRole(u.role);
    setEditStatus(u.status || 'Aktif');
    setEditKelurahan(u.kelurahan || '');
    const resolvedUnit = u.unitTugas || u.kelurahan || 'Satgas Linmas Kecamatan';
    setEditUnitTugas(resolvedUnit);
    setEditMemberCategory(
      u.memberCategory ||
        (resolvedUnit === 'Satgas Linmas Kecamatan' ? 'satgas' : 'satlinmas')
    );
    setEditRw(u.rw || '');
    setEditTahunPengangkatan(u.tahunPengangkatan || '');
    setEditAvatar(u.avatarUrl || '');
    setEditIsP3k(Boolean(u.isP3k));
    setEditPassword('');
    setUserSaveMsg('');
    setUserErrorMsg('');
    setUserModalOpen(true);
  };

  const startCreateUser = () => {
    setUserMode('create');
    setEditingUser(null);
    setEditNama('');
    setEditUsername('');
    setEditEmail('');
    setEditRole('anggota');
    setEditStatus('Aktif');
    setEditKelurahan(!isSuperAdmin && user?.kelurahan ? user.kelurahan : '');
    setEditUnitTugas(
      !isSuperAdmin && user?.kelurahan
        ? (user.kelurahan as UnitAbsensi)
        : 'Satgas Linmas Kecamatan'
    );
    setEditMemberCategory(!isSuperAdmin ? 'satlinmas' : 'satgas');
    setEditRw('');
    setEditTahunPengangkatan(String(new Date().getFullYear()));
    setEditAvatar('');
    setEditIsP3k(false);
    setEditPassword('');
    setUserSaveMsg('');
    setUserErrorMsg('');
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const confirmed = await confirmAction({
      title: userMode === 'create' ? 'Konfirmasi Buat Akun' : 'Konfirmasi Edit Akun',
      message:
        userMode === 'create'
          ? 'Apakah Anda yakin data akun personel baru ini sudah benar?'
          : `Apakah Anda yakin perubahan akun @${editingUser?.username || ''} sudah benar?`,
      confirmLabel: userMode === 'create' ? 'Ya, Buat Akun' : 'Ya, Sudah Benar',
      variant: 'primary',
    });
    if (!confirmed) return;
    if (savingUser) return;
    setUserSaveMsg('');
    setUserErrorMsg('');
    const effectiveRole: UserRole = isSuperAdmin ? editRole : 'anggota';
    const effectiveCategory: MemberCategory | undefined =
      effectiveRole === 'anggota'
        ? isSuperAdmin
          ? editMemberCategory
          : editMemberCategory === 'linmas_rw'
            ? 'linmas_rw'
            : 'satlinmas'
        : undefined;

    if (effectiveRole === 'anggota' && effectiveCategory === 'linmas_rw' && !editRw.trim()) {
      setUserErrorMsg('Wilayah RW wajib diisi untuk akun anggota Linmas RW (contoh: 01 atau 05).');
      return;
    }
    if (editTahunPengangkatan.trim() && !/^\d{4}$/.test(editTahunPengangkatan.trim())) {
      setUserErrorMsg('Tahun pengangkatan harus berupa 4 digit angka (contoh: 2024).');
      return;
    }
    if (editPassword && new TextEncoder().encode(editPassword).length > 72) {
      setUserErrorMsg('Kata sandi terlalu panjang (maksimal 72 byte).');
      return;
    }

    if (!isSuperAdmin && !user?.kelurahan) {
      setUserErrorMsg(
        'Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan sebelum mengelola akun anggota.'
      );
      return;
    }

    const effectiveKelurahan: Kelurahan | '' = isSuperAdmin
      ? effectiveRole === 'anggota' && effectiveCategory !== 'satgas'
        ? (editKelurahan ||
            (editUnitTugas !== 'Satgas Linmas Kecamatan' ? (editUnitTugas as Kelurahan) : 'Jatihandap'))
        : editKelurahan
      : user?.kelurahan || '';

    const effectiveUnitTugas: UnitAbsensi | undefined =
      effectiveRole === 'anggota'
        ? effectiveCategory === 'satgas' && isSuperAdmin
          ? 'Satgas Linmas Kecamatan'
          : isSuperAdmin
            ? ((effectiveKelurahan ||
                (editUnitTugas !== 'Satgas Linmas Kecamatan' ? editUnitTugas : 'Jatihandap')) as UnitAbsensi)
            : (user?.kelurahan as UnitAbsensi)
        : undefined;

    setSavingUser(true);
    try {
      if (userMode === 'create') {
        const res = await apiFetch<{ user: PublicUser }>('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify({
            namaLengkap: editNama,
            username: editUsername,
            email: editEmail,
            role: effectiveRole,
            status: editStatus,
            kelurahan: effectiveKelurahan || undefined,
            unitTugas: effectiveUnitTugas,
            memberCategory: effectiveCategory,
            rw: effectiveCategory === 'linmas_rw' ? editRw.trim() : undefined,
            tahunPengangkatan:
              effectiveRole === 'anggota' && editTahunPengangkatan.trim()
                ? editTahunPengangkatan.trim()
                : undefined,
            isP3k: effectiveRole === 'anggota' ? editIsP3k : undefined,
            password: editPassword,
          }),
        });
        setUsersList((prev) => [res.user, ...prev]);
        startEditUser(res.user);
        if (isSuperAdmin) fetchKtaList();
        setUserSaveMsg(
          `Akun @${res.user.username} (${
            effectiveCategory === 'linmas_rw'
              ? `Linmas RW ${res.user.rw || editRw.trim()}`
              : ROLE_LABELS[res.user.role]
          }) berhasil ditambahkan.`
        );
      } else {
        if (!editingUser) return;
        const res = await apiFetch<{ user: PublicUser }>(
          `/api/admin/users/${encodeURIComponent(editingUser.id)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              namaLengkap: editNama,
              username: editUsername,
              email: editEmail,
              role: effectiveRole,
              status: editStatus,
              kelurahan: effectiveKelurahan,
              unitTugas: effectiveUnitTugas,
              memberCategory: effectiveCategory,
              rw: effectiveCategory === 'linmas_rw' ? editRw.trim() : '',
              tahunPengangkatan:
                effectiveRole === 'anggota' ? editTahunPengangkatan.trim() : undefined,
              isP3k: effectiveRole === 'anggota' ? editIsP3k : false,
              avatarUrl: editAvatar,
              password: editPassword || undefined,
            }),
          }
        );
        setUsersList((prev) => prev.map((u) => (u.id === res.user.id ? res.user : u)));
        setEditingUser(res.user);
        setEditPassword('');
        if (isSuperAdmin) fetchKtaList();
        setUserSaveMsg('Perubahan akun pengguna berhasil disimpan.');
      }
    } catch (err) {
      setUserErrorMsg((err as Error).message);
    } finally {
      setSavingUser(false);
    }
  };

  const handleResetUserFace = async (targetUser: PublicUser) => {
    setResettingFaceUserId(targetUser.id);
    setUserSaveMsg('');
    setUserErrorMsg('');
    try {
      const res = await apiFetch<{ message?: string; user?: PublicUser }>(
        `/api/admin/users/${encodeURIComponent(targetUser.id)}/face-reset`,
        { method: 'DELETE' }
      );
      setUsersList((prev) =>
        prev.map((u) =>
          u.id === targetUser.id
            ? {
                ...u,
                ...(res.user || {}),
                faceRegistered: false,
                faceSampleCount: 0,
                faceRegisteredAt: undefined,
              }
            : u
        )
      );
      if (editingUser?.id === targetUser.id) {
        setEditingUser((prev) =>
          prev
            ? { ...prev, faceRegistered: false, faceSampleCount: 0, faceRegisteredAt: undefined }
            : prev
        );
      }
      setUserSaveMsg(
        res.message ||
          `Data wajah biometrik milik ${targetUser.namaLengkap} berhasil direset. Pegawai dapat mendaftar ulang.`
      );
    } catch (err) {
      setUserErrorMsg((err as Error).message || 'Gagal mereset data wajah pegawai.');
    } finally {
      setResettingFaceUserId(null);
    }
  };

  const handleToggleDeviceLock = async (targetUser: PublicUser) => {
    const nextEnabled = !targetUser.deviceLockEnabled;
    setTogglingDeviceLockUserId(targetUser.id);
    setUserSaveMsg('');
    setUserErrorMsg('');
    try {
      const res = await apiFetch<{ ok: boolean; deviceLockEnabled: boolean; user?: PublicUser }>(
        `/api/admin/users/${encodeURIComponent(targetUser.id)}/device-lock`,
        {
          method: 'PATCH',
          body: JSON.stringify({ enabled: nextEnabled }),
        }
      );
      setUsersList((prev) =>
        prev.map((u) =>
          u.id === targetUser.id
            ? { ...u, ...(res.user || {}), deviceLockEnabled: res.deviceLockEnabled }
            : u
        )
      );
      setUserSaveMsg(
        res.deviceLockEnabled
          ? `Fitur Lock ID perangkat diaktifkan untuk ${targetUser.namaLengkap}.`
          : `Fitur Lock ID perangkat dinonaktifkan untuk ${targetUser.namaLengkap}.`
      );
    } catch (err) {
      setUserErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengubah status Lock ID perangkat.'
      );
    } finally {
      setTogglingDeviceLockUserId(null);
    }
  };

  const handleToggleAllowFaceChange = async (targetUser: PublicUser) => {
    const nextAllow = !targetUser.allowFaceReenroll;
    setTogglingFaceAllowUserId(targetUser.id);
    setUserSaveMsg('');
    setUserErrorMsg('');
    try {
      const res = await apiFetch<{ message?: string; user?: PublicUser }>(
        `/api/admin/users/${encodeURIComponent(targetUser.id)}/face-allow-change`,
        {
          method: 'POST',
          body: JSON.stringify({ allow: nextAllow }),
        }
      );
      setUsersList((prev) =>
        prev.map((u) =>
          u.id === targetUser.id
            ? {
                ...u,
                ...(res.user || {}),
                allowFaceReenroll: nextAllow,
              }
            : u
        )
      );
      if (editingUser?.id === targetUser.id) {
        setEditingUser((prev) =>
          prev ? { ...prev, allowFaceReenroll: nextAllow } : prev
        );
      }
      setUserSaveMsg(
        res.message ||
          (nextAllow
            ? `Izin ubah wajah dibuka untuk ${targetUser.namaLengkap}. Wajah yang sudah terdaftar tetap dipertahankan sampai pegawai mendaftar ulang.`
            : `Izin ubah wajah untuk ${targetUser.namaLengkap} dikunci kembali.`)
      );
    } catch (err) {
      setUserErrorMsg((err as Error).message || 'Gagal memperbarui izin ubah wajah pegawai.');
    } finally {
      setTogglingFaceAllowUserId(null);
    }
  };

  const handleDeleteUser = async () => {
    if (!confirmDeleteUser) return;
    setDeletingUser(true);
    setUserSaveMsg('');
    setUserErrorMsg('');
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(confirmDeleteUser.id)}`, {
        method: 'DELETE',
      });
      setUsersList((prev) => prev.filter((u) => u.id !== confirmDeleteUser.id));
      if (editingUser?.id === confirmDeleteUser.id) {
        setEditingUser(null);
      }
      setUserSaveMsg(`Akun @${confirmDeleteUser.username} berhasil dihapus permanen.`);
      setConfirmDeleteUser(null);
    } catch (err) {
      setUserErrorMsg((err as Error).message);
    } finally {
      setDeletingUser(false);
    }
  };

  const handleGenerateUserResetCode = async (target: PublicUser) => {
    const ok = await confirmAction({
      title: 'Buat Kode OTP Reset Sandi?',
      message: `Apakah Anda yakin ingin membuat kode OTP reset sandi sekali pakai untuk @${target.username} (${target.email})?`,
      confirmLabel: 'Yakin, Buat OTP',
      cancelLabel: 'Tidak',
      variant: 'warning',
    });
    if (!ok) {
      return;
    }
    setUserSaveMsg('');
    setUserErrorMsg('');
    try {
      const res = await apiFetch<{ ok: boolean; email: string; code: string; expiresAt: string }>(
        `/api/admin/users/${encodeURIComponent(target.id)}/reset-code`,
        { method: 'POST' }
      );
      try {
        await navigator.clipboard?.writeText(res.code);
      } catch {
        // ignore clipboard errors
      }
      setUserSaveMsg(
        `Kode OTP reset sandi untuk @${target.username} (${res.email}): ${res.code} (berlaku 30 menit, disalin ke clipboard jika didukung).`
      );
    } catch (err) {
      setUserErrorMsg((err as Error).message || 'Gagal membuat kode reset sandi.');
    }
  };

  const handleForceLogoutUser = async (targetUser: PublicUser) => {
    setUserSaveMsg('');
    setUserErrorMsg('');
    try {
      const res = await apiFetch<{ message?: string; revokedCount: number }>(
        `/api/admin/users/${encodeURIComponent(targetUser.id)}/sessions`,
        { method: 'DELETE' }
      );
      setUsersList((prev) =>
        prev.map((u) => (u.id === targetUser.id ? { ...u, activeSessionCount: 0 } : u))
      );
      setUserSaveMsg(
        res.message ||
          `Berhasil mencabut ${res.revokedCount} sesi aktif milik @${targetUser.username}.`
      );
    } catch (err) {
      setUserErrorMsg((err as Error).message);
    }
  };

  const handleExportUsersCsv = () => {
    const headers = ['No', 'Nama Lengkap', 'Username', 'Email', 'Peran', 'Unit / Kelurahan', 'Status', 'Verifikasi Wajah'];
    const rows = filteredUsers.map((u, idx) => [
      String(idx + 1),
      u.namaLengkap,
      `@${u.username}`,
      u.email,
      ROLE_LABELS[u.role] || u.role,
      u.unitTugas || (u.kelurahan ? `Kel. ${u.kelurahan}` : 'Kec. Mandalajati'),
      u.status || 'Aktif',
      u.role === 'anggota' ? (u.faceRegistered ? 'Terdaftar' : 'Belum Daftar') : '-',
    ]);
    const sanitizeCsvCell = (val: unknown) => {
      const str = String(val ?? '');
      const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csv = [headers, ...rows]
      .map((cols) => cols.map(sanitizeCsvCell).join(','))
      .join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const labelSlug = (userRoleFilter === 'Semua' ? 'semua-akun' : userRoleFilter).replace(/[^a-z0-9_-]/gi, '-');
    const dateWib = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    a.href = url;
    a.download = `data-akun-${labelSlug}-${dateWib}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1500);
  };

  const handleExportUsersPdf = async () => {
    setExportingUsersPdf(true);
    setUserErrorMsg('');
    try {
      const filterLabel =
        userRoleFilter === 'Semua'
          ? 'Semua Akun (Anggota, Warga, Admin Kelurahan & Super Admin)'
          : ROLE_LABELS[userRoleFilter];
      const fname = await downloadUsersPdf({
        users: filteredUsers,
        filterLabel,
        printedBy: user.namaLengkap,
      });
      setUserSaveMsg(`PDF data akun berhasil diunduh: ${fname}`);
    } catch (err) {
      setUserErrorMsg((err as Error).message || 'Gagal mengunduh PDF data akun.');
    } finally {
      setExportingUsersPdf(false);
    }
  };

  const startCreateKta = () => {
    const today = new Date().toISOString().slice(0, 10);
    const exp = `${new Date().getFullYear() + 1}-${today.slice(5)}`;
    setKtaMode('create');
    setEditingKta(null);
    setKtaUserId('');
    setKtaNomor('');
    setKtaNama('');
    setKtaJabatan('Anggota Satgas Linmas Kecamatan');
    setKtaUnit('Satgas Linmas Kecamatan');
    setKtaMemberCategory('satgas');
    setKtaRw('');
    setKtaTahunPengangkatan(String(new Date().getFullYear()));
    setKtaNik('');
    setKtaAlamat('');
    setKtaFoto('');
    setKtaTerbit(today);
    setKtaBerlaku(exp);
    setKtaStatus('Aktif');
    setKtaMsg('');
    setKtaError('');
    setKtaModalOpen(true);
  };

  const startEditKta = (card: KtaCard) => {
    setKtaMode('edit');
    setEditingKta(card);
    setKtaUserId(card.userId);
    setKtaNomor(card.nomorKta);
    setKtaNama(card.namaLengkap);
    setKtaJabatan(card.jabatan);
    setKtaUnit(card.unitTugas);
    setKtaMemberCategory(
      card.memberCategory ||
        (card.unitTugas === 'Satgas Linmas Kecamatan' ? 'satgas' : 'satlinmas')
    );
    setKtaRw(card.rw || '');
    setKtaTahunPengangkatan(
      card.tahunPengangkatan || card.tanggalTerbit?.slice(0, 4) || String(new Date().getFullYear())
    );
    setKtaNik(card.nik || '');
    setKtaAlamat(card.alamat || '');
    setKtaFoto(card.fotoUrl || '');
    setKtaTerbit(card.tanggalTerbit);
    setKtaBerlaku(card.berlakuHingga);
    setKtaStatus(card.status);
    setKtaMsg('');
    setKtaError('');
    setKtaModalOpen(true);
  };

  const handleSelectKtaAccount = (uid: string) => {
    setKtaUserId(uid);
    const found = usersList.find((u) => u.id === uid);
    if (found) {
      const unit: UnitAbsensi = found.unitTugas || found.kelurahan || 'Satgas Linmas Kecamatan';
      const cat: MemberCategory =
        found.memberCategory ||
        (unit === 'Satgas Linmas Kecamatan' ? 'satgas' : 'satlinmas');
      setKtaNama(found.namaLengkap);
      setKtaUnit(unit);
      setKtaMemberCategory(cat);
      setKtaRw(found.rw || '');
      if (found.tahunPengangkatan) setKtaTahunPengangkatan(found.tahunPengangkatan);
      setKtaJabatan(
        cat === 'linmas_rw'
          ? `Linmas RW ${found.rw || '-'}`
          : unit === 'Satgas Linmas Kecamatan'
            ? 'Anggota Satgas Linmas Kecamatan'
            : `Anggota Satlinmas Kel. ${unit}`
      );
      setKtaFoto(found.avatarUrl || '');
    }
  };

  const handleDownloadKtaPngDirect = async (card: KtaCard, side: 'front' | 'back') => {
    const key = `${card.id}-${side}`;
    if (ktaDownloadingKey) return;
    setKtaDownloadingKey(key);
    setKtaMsg('');
    setKtaError('');
    try {
      const filename = await downloadKtaSideImage(card, side);
      setKtaMsg(
        `Gambar PNG KTA Sisi ${side === 'front' ? 'Depan' : 'Belakang'} (${card.namaLengkap}) berhasil diunduh: ${filename}`
      );
    } catch (err) {
      setKtaError((err as Error)?.message || 'Gagal mengunduh gambar KTA.');
    } finally {
      setKtaDownloadingKey(null);
    }
  };

  const handleDownloadKtaPdfDirect = async (card: KtaCard) => {
    const key = `${card.id}-pdf`;
    if (ktaDownloadingKey) return;
    setKtaDownloadingKey(key);
    setKtaMsg('');
    setKtaError('');
    try {
      const filename = await downloadKtaPdf(card);
      setKtaMsg(`PDF KTA (${card.namaLengkap}) berhasil diunduh: ${filename}`);
    } catch (err) {
      setKtaError((err as Error)?.message || 'Gagal mengunduh PDF KTA.');
    } finally {
      setKtaDownloadingKey(null);
    }
  };

  const handleAutoGenerateKta = async () => {
    setKtaGenerating(true);
    setKtaMsg('');
    setKtaError('');
    try {
      const res = await apiFetch<{ createdCount: number; ktaCards: KtaCard[] }>(
        '/api/kta/auto-generate',
        { method: 'POST', body: JSON.stringify({}) }
      );
      setKtaList(res.ktaCards || []);
      setKtaMsg(
        res.createdCount > 0
          ? `${res.createdCount} Kartu Tanda Anggota baru berhasil dibuat otomatis.`
          : 'Seluruh akun anggota (Satgas, Satlinmas & Linmas RW) sudah memiliki KTA aktif.'
      );
    } catch (err) {
      setKtaError((err as Error).message);
    } finally {
      setKtaGenerating(false);
    }
  };

  const handleSaveKta = async (e: React.FormEvent) => {
    e.preventDefault();
    const confirmed = await confirmAction({
      title: ktaMode === 'create' ? 'Konfirmasi Terbitkan KTA' : 'Konfirmasi Edit KTA',
      message:
        ktaMode === 'create'
          ? 'Apakah Anda yakin data Kartu Tanda Anggota baru ini sudah benar?'
          : `Apakah Anda yakin perubahan KTA ${editingKta?.nomorKta || ''} sudah benar?`,
      confirmLabel: ktaMode === 'create' ? 'Ya, Terbitkan' : 'Ya, Sudah Benar',
      variant: 'primary',
    });
    if (!confirmed) return;
    if (ktaTahunPengangkatan.trim() && !/^\d{4}$/.test(ktaTahunPengangkatan.trim())) {
      setKtaError('Tahun pengangkatan harus berupa 4 digit angka (contoh: 2024).');
      return;
    }
    setKtaSaving(true);
    setKtaMsg('');
    setKtaError('');
    try {
      const effectiveUnit: UnitAbsensi =
        ktaMemberCategory === 'satgas'
          ? 'Satgas Linmas Kecamatan'
          : ktaUnit === 'Satgas Linmas Kecamatan'
            ? 'Jatihandap'
            : ktaUnit;
      if (ktaMode === 'create') {
        const res = await apiFetch<{ kta: KtaCard }>('/api/kta', {
          method: 'POST',
          body: JSON.stringify({
            userId: ktaUserId || undefined,
            nomorKta: ktaNomor.trim() || undefined,
            namaLengkap: ktaNama.trim(),
            jabatan: ktaJabatan.trim(),
            unitTugas: effectiveUnit,
            kelurahan: effectiveUnit !== 'Satgas Linmas Kecamatan' ? effectiveUnit : undefined,
            memberCategory: ktaMemberCategory,
            rw: ktaMemberCategory === 'linmas_rw' ? ktaRw.trim() : undefined,
            tahunPengangkatan: ktaTahunPengangkatan.trim() || undefined,
            nik: ktaNik.trim() || undefined,
            alamat: ktaAlamat.trim() || undefined,
            fotoUrl: ktaFoto || undefined,
            tanggalTerbit: ktaTerbit,
            berlakuHingga: ktaBerlaku,
            status: ktaStatus,
          }),
        });
        setKtaList((prev) => [res.kta, ...prev]);
        startEditKta(res.kta);
        setKtaMsg(`KTA ${res.kta.nomorKta} untuk ${res.kta.namaLengkap} berhasil dibuat.`);
      } else if (editingKta) {
        const res = await apiFetch<{ kta: KtaCard }>(
          `/api/kta/${encodeURIComponent(editingKta.id)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              nomorKta: ktaNomor.trim(),
              namaLengkap: ktaNama.trim(),
              jabatan: ktaJabatan.trim(),
              unitTugas: effectiveUnit,
              kelurahan: effectiveUnit !== 'Satgas Linmas Kecamatan' ? effectiveUnit : undefined,
              memberCategory: ktaMemberCategory,
              rw: ktaMemberCategory === 'linmas_rw' ? ktaRw.trim() : '',
              tahunPengangkatan: ktaTahunPengangkatan.trim() || undefined,
              nik: ktaNik.trim(),
              alamat: ktaAlamat.trim(),
              fotoUrl: ktaFoto,
              tanggalTerbit: ktaTerbit,
              berlakuHingga: ktaBerlaku,
              status: ktaStatus,
            }),
          }
        );
        setKtaList((prev) => prev.map((k) => (k.id === res.kta.id ? res.kta : k)));
        setEditingKta(res.kta);
        setKtaMsg(`Perubahan KTA ${res.kta.nomorKta} berhasil disimpan.`);
      }
    } catch (err) {
      setKtaError((err as Error).message);
    } finally {
      setKtaSaving(false);
    }
  };

  const handleConfirmDeleteKta = async () => {
    if (!confirmDeleteKta) return;
    setDeletingKta(true);
    setKtaMsg('');
    setKtaError('');
    try {
      await apiFetch(`/api/kta/${encodeURIComponent(confirmDeleteKta.id)}`, { method: 'DELETE' });
      setKtaList((prev) => prev.filter((k) => k.id !== confirmDeleteKta.id));
      if (editingKta?.id === confirmDeleteKta.id) {
        startCreateKta();
      }
      setKtaMsg(`KTA ${confirmDeleteKta.nomorKta} berhasil dihapus permanen.`);
      setConfirmDeleteKta(null);
    } catch (err) {
      setKtaError((err as Error).message);
    } finally {
      setDeletingKta(false);
    }
  };

  const handleToggleSpam = async (rep: Report) => {
    setSpamLoading(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const nextSpam = !rep.isSpam;
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodeURIComponent(rep.id)}/spam`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            isSpam: nextSpam,
            spamReason: nextSpam ? 'Ditandai spam oleh Admin' : '',
          }),
        }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      setStatusMsg(
        nextSpam
          ? `Tiket ${res.report.ticketNumber} dipindahkan ke filter Spam.`
          : `Tiket ${res.report.ticketNumber} dipulihkan sebagai laporan valid.`
      );
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSpamLoading(false);
    }
  };

  const handleRequestEscalation = async () => {
    if (!selectedReport) return;
    if (!isSuperAdmin && !user?.kelurahan) {
      setErrorMsg('Wilayah kelurahan akun Anda belum ditetapkan. Hubungi Super Admin Kecamatan.');
      return;
    }
    if (selectedReport.isSpam || selectedReport.kasusDitutup || selectedReport.tahap === 'Selesai') {
      setErrorMsg('Laporan yang sudah selesai, ditutup, atau spam tidak dapat dieskalasikan.');
      return;
    }
    const trimmedReason = escalationReason.trim();
    if (trimmedReason.length < 5) {
      setErrorMsg('Tuliskan alasan atau kebutuhan bantuan Kecamatan minimal 5 karakter.');
      return;
    }
    setEscalationLoading(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodeURIComponent(selectedReport.id)}/escalate`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: trimmedReason }),
        }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      setEscalationReason('');
      setStatusMsg(
        `Permintaan bantuan Kecamatan untuk tiket ${res.report.ticketNumber} telah dikirim.`
      );
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setEscalationLoading(false);
    }
  };

  const handleEscalationDecision = async (decision: 'Disetujui' | 'Ditolak') => {
    if (!selectedReport) return;
    setEscalationLoading(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodeURIComponent(selectedReport.id)}/escalate-decision`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            decision,
            note: escalationDecisionNote.trim() || undefined,
          }),
        }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      setEscalationDecisionNote('');
      setStatusMsg(
        decision === 'Disetujui'
          ? `Permintaan bantuan Kel. ${res.report.kelurahan} DISETUJUI. Anda dapat langsung menunjuk Satgas Kecamatan.`
          : `Permintaan bantuan Kel. ${res.report.kelurahan} ditolak.`
      );
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setEscalationLoading(false);
    }
  };

  const handleStartEditAlert = (al: (typeof emergencyAlerts)[number]) => {
    setEditingAlertId(al.id);
    setAlertTitle(al.title);
    setAlertMessage(al.message);
    setAlertSeverity(al.severity);
    setAlertNotice('');
    setAlertError('');
  };

  const handleCancelEditAlert = () => {
    setEditingAlertId(null);
    setAlertTitle('');
    setAlertMessage('');
    setAlertSeverity('Darurat');
  };

  const handleDeleteEmergencyAlert = async (al: (typeof emergencyAlerts)[number]) => {
    const ok = await confirmAction({
      title: 'Hapus Broadcast Darurat?',
      message: `Siaran "${al.title}" beserta notifikasi terkait akan dihapus permanen untuk seluruh anggota.`,
      confirmLabel: 'Hapus',
      cancelLabel: 'Batal',
      variant: 'danger',
    });
    if (!ok) return;
    setAlertNotice('');
    setAlertError('');
    try {
      await apiFetch(`/api/emergency-alerts/${encodeURIComponent(al.id)}`, {
        method: 'DELETE',
      });
      if (editingAlertId === al.id) handleCancelEditAlert();
      await refreshEmergencyAlerts();
      setAlertNotice('Siaran darurat berhasil dihapus.');
    } catch (err) {
      setAlertError((err as Error).message);
    }
  };

  const handleSendEmergencyAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlertSending(true);
    setAlertNotice('');
    setAlertError('');
    try {
      if (editingAlertId) {
        await apiFetch(`/api/emergency-alerts/${encodeURIComponent(editingAlertId)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title: alertTitle.trim(),
            message: alertMessage.trim(),
            severity: alertSeverity,
          }),
        });
        await refreshEmergencyAlerts();
        handleCancelEditAlert();
        setAlertNotice('Siaran darurat berhasil diperbarui.');
      } else {
        await apiFetch('/api/emergency-alerts', {
          method: 'POST',
          body: JSON.stringify({
            title: alertTitle.trim(),
            message: alertMessage.trim(),
            severity: alertSeverity,
          }),
        });
        await refreshEmergencyAlerts();
        setAlertTitle('');
        setAlertMessage('');
        setAlertNotice(
          'Notifikasi darurat massal sudah dikirim ke seluruh dashboard Anggota.'
        );
      }
    } catch (err) {
      setAlertError((err as Error).message);
    } finally {
      setAlertSending(false);
    }
  };

  const handleSendSpecialAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setAnnSending(true);
    setAnnNotice('');
    setAnnError('');
    try {
      const payloadScope: AnnouncementTargetScope = isSuperAdmin ? annTargetScope : 'kelurahan';
      const payloadKelurahan: Kelurahan | undefined = isSuperAdmin
        ? annTargetScope === 'kelurahan'
          ? annTargetKelurahan
          : undefined
        : user.kelurahan;

      const res = await apiFetch<{ announcement: SpecialAnnouncement; recipientCount: number }>(
        '/api/special-announcements',
        {
          method: 'POST',
          body: JSON.stringify({
            title: annTitle.trim(),
            content: annContent.trim(),
            category: annCategory,
            targetScope: payloadScope,
            targetKelurahan: payloadKelurahan,
            eventDate: annEventDate.trim() || undefined,
            eventTime: annEventTime.trim() || undefined,
            location: annLocation.trim() || undefined,
            isImportant: annIsImportant,
          }),
        }
      );
      setSpecialAnnouncements((prev) => [
        res.announcement,
        ...prev.filter((item) => item.id !== res.announcement.id),
      ]);
      setAnnTitle('');
      setAnnContent('');
      setAnnEventDate('');
      setAnnEventTime('');
      setAnnLocation('');
      setAnnIsImportant(false);
      setAnnNotice(
        `Informasi khusus berhasil dikirim dan diteruskan ke ${res.recipientCount} akun terkait.`
      );
    } catch (err) {
      setAnnError((err as Error).message);
    } finally {
      setAnnSending(false);
    }
  };

  const handleDeleteSpecialAnnouncement = async (id: string) => {
    const confirmed = await confirmAction({
      title: 'Konfirmasi Hapus Pengumuman',
      message: 'Apakah Anda yakin ingin menghapus pengumuman / arahan khusus ini?',
      confirmLabel: 'Ya, Hapus',
      variant: 'danger',
    });
    if (!confirmed) return;
    setAnnNotice('');
    setAnnError('');
    try {
      await apiFetch(`/api/special-announcements/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      setSpecialAnnouncements((prev) => prev.filter((item) => item.id !== id));
      setAnnNotice('Informasi khusus telah dihapus.');
    } catch (err) {
      setAnnError((err as Error).message);
    }
  };

  const handleUpdatePatrolStatus = async (
    findingId: string,
    status: 'Dilaporkan' | 'Ditindaklanjuti' | 'Selesai'
  ) => {
    setErrorMsg('');
    try {
      const res = await apiFetch<{ finding: PatrolReport }>(
        `/api/patrol-findings/${encodeURIComponent(findingId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        }
      );
      setPatrolFindings((prev) =>
        prev.map((p) => (p.id === res.finding.id ? res.finding : p))
      );
      setStatusMsg(`Status temuan patroli diperbarui menjadi "${status}".`);
    } catch (err) {
      setErrorMsg((err as Error).message || 'Gagal memperbarui status temuan patroli.');
    }
  };

  const handleReviewActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedActivity) return;
    setActReviewMsg('');
    try {
      const res = await apiFetch<{ activity: ActivityReport }>(
        `/api/activities/${encodeURIComponent(selectedActivity.id)}/review`,
        {
          method: 'PATCH',
          body: JSON.stringify({ catatanAdmin: actAdminNote }),
        }
      );
      setActivities((prev) => prev.map((a) => (a.id === res.activity.id ? res.activity : a)));
      setSelectedActivity(res.activity);
      setActReviewMsg('Status laporan kegiatan ditandai Terpantau.');
    } catch (err) {
      setActReviewMsg((err as Error).message);
    }
  };

  const handleBulkReviewActivities = async (markAll: boolean) => {
    const waitingFiltered = filteredActivities.filter((a) => a.statusPantauan !== 'Terpantau');
    if (markAll && waitingFiltered.length === 0) {
      setActReviewMsg('Tidak ada laporan kegiatan yang menunggu pantauan pada filter saat ini.');
      return;
    }
    if (!markAll && selectedActIds.length === 0) return;

    const ok = await confirmAction({
      title: markAll ? 'Tandai Terpantau Semua?' : `Tandai Terpantau (${selectedActIds.length})?`,
      message: markAll
        ? `Tandai ${waitingFiltered.length} laporan kegiatan yang belum terpantau sebagai "Terpantau"?`
        : `Tandai ${selectedActIds.length} laporan kegiatan terpilih sebagai "Terpantau"?`,
      confirmLabel: 'Ya, Tandai Terpantau',
    });
    if (!ok) return;

    setActBulkSaving(true);
    setActReviewMsg('');
    try {
      const res = await apiFetch<{ updatedCount: number; activities: ActivityReport[] }>(
        '/api/activities/review-bulk',
        {
          method: 'POST',
          body: JSON.stringify(
            markAll
              ? {
                  markAll: true,
                  unitTugas: isSuperAdmin ? actFilterUnit : user?.kelurahan,
                  jenisKegiatan: actFilterJenis,
                }
              : { ids: selectedActIds }
          ),
        }
      );
      const updatedMap = new Map(res.activities.map((a) => [a.id, a]));
      setActivities((prev) => prev.map((a) => updatedMap.get(a.id) || a));
      if (selectedActivity && updatedMap.has(selectedActivity.id)) {
        setSelectedActivity(updatedMap.get(selectedActivity.id)!);
      }
      setSelectedActIds([]);
      setActReviewMsg(`${res.updatedCount} laporan kegiatan berhasil ditandai Terpantau.`);
      showAuthToast({
        type: 'success',
        title: 'Berhasil',
        message: `${res.updatedCount} laporan kegiatan ditandai Terpantau.`,
      });
    } catch (err) {
      setActReviewMsg((err as Error).message || 'Gagal memproses tandai terpantau massal.');
    } finally {
      setActBulkSaving(false);
    }
  };

  const openEditActivityModal = (act: ActivityReport) => {
    setEditingActivity(act);
    setEditActJudul(act.judul);
    setEditActJenis(act.jenisKegiatan);
    setEditActJenisLainnya(act.jenisLainnya || '');
    setEditActLokasi(act.lokasi);
    setEditActDeskripsi(act.deskripsi || '');
    setActReviewMsg('');
  };

  const handleSaveEditActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    const confirmed = await confirmAction({
      title: 'Konfirmasi Edit Kegiatan',
      message: 'Apakah Anda yakin perubahan laporan kegiatan ini sudah benar?',
      confirmLabel: 'Ya, Sudah Benar',
      variant: 'primary',
    });
    if (!confirmed) return;
    if (!editingActivity) return;
    setEditActSaving(true);
    try {
      const res = await apiFetch<{ activity: ActivityReport }>(
        `/api/activities/${encodeURIComponent(editingActivity.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            judul: editActJudul,
            jenisKegiatan: editActJenis,
            jenisLainnya: editActJenis === 'Lainnya' ? editActJenisLainnya : undefined,
            lokasi: editActLokasi,
            deskripsi: editActDeskripsi,
          }),
        }
      );
      setActivities((prev) => prev.map((a) => (a.id === res.activity.id ? res.activity : a)));
      setSelectedActivity(res.activity);
      setEditingActivity(null);
      setActReviewMsg(`Laporan kegiatan "${res.activity.judul}" berhasil diperbarui.`);
    } catch (err) {
      setActReviewMsg((err as Error).message);
    } finally {
      setEditActSaving(false);
    }
  };

  const handleConfirmDeleteActivity = async () => {
    if (!confirmDeleteActivity) return;
    setDeletingActivity(true);
    try {
      await apiFetch(`/api/activities/${encodeURIComponent(confirmDeleteActivity.id)}`, {
        method: 'DELETE',
      });
      const remaining = activities.filter((a) => a.id !== confirmDeleteActivity.id);
      setActivities(remaining);
      setSelectedActivity(remaining[0] || null);
      setActReviewMsg(`Laporan kegiatan "${confirmDeleteActivity.judul}" berhasil dihapus.`);
      setConfirmDeleteActivity(null);
    } catch (err) {
      setActReviewMsg((err as Error).message);
    } finally {
      setDeletingActivity(false);
    }
  };

  const handleLeaveDecision = async (leaveId: string, status: 'Disetujui' | 'Ditolak') => {
    setLeaveMsg('');
    try {
      const res = await apiFetch<{ leave: LeaveRequest }>(
        `/api/leaves/${encodeURIComponent(leaveId)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status,
            catatanAdmin: leaveNotes[leaveId] || undefined,
          }),
        }
      );
      setLeaves((prev) => prev.map((l) => (l.id === res.leave.id ? res.leave : l)));
      void fetchUsers();
      setLeaveMsg(`Pengajuan ${res.leave.jenisIzin} atas nama ${res.leave.namaAnggota} ditandai ${status}.`);
    } catch (err) {
      setLeaveMsg((err as Error).message);
    }
  };

  const handleSendReviewReply = async (tutupKasus: boolean) => {
    if (!selectedReport || !isSuperAdmin || !reviewReplyText.trim()) return;
    setReviewReplyLoading(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodeURIComponent(selectedReport.id)}/reviews/reply`,
        {
          method: 'POST',
          body: JSON.stringify({
            komentar: reviewReplyText.trim(),
            tutupKasus,
          }),
        }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      setReviewReplyText('');
      setStatusMsg(
        tutupKasus
          ? `Balasan terkirim dan kasus ${res.report.ticketNumber} resmi ditutup.`
          : `Balasan ulasan pelapor pada ${res.report.ticketNumber} berhasil dikirim.`
      );
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setReviewReplyLoading(false);
    }
  };

  const handleCloseCaseDirect = async () => {
    if (!selectedReport || !isSuperAdmin) return;
    setReviewReplyLoading(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodeURIComponent(selectedReport.id)}/close`,
        {
          method: 'PATCH',
          body: JSON.stringify({}),
        }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      setStatusMsg(`Kasus ${res.report.ticketNumber} resmi ditutup oleh Super Admin.`);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setReviewReplyLoading(false);
    }
  };

  const handleSaveMaintenance = async (nextEnabled: boolean) => {
    const confirmed = await confirmAction({
      title: nextEnabled ? 'Aktifkan Mode Maintenance?' : 'Nonaktifkan Mode Maintenance?',
      message: nextEnabled
        ? 'Apakah Anda yakin ingin mengaktifkan mode Maintenance? Pengguna non-admin akan diarahkan ke halaman pemeliharaan.'
        : 'Apakah Anda yakin ingin menonaktifkan mode Maintenance dan membuka kembali akses situs?',
      confirmLabel: nextEnabled ? 'Ya, Aktifkan' : 'Ya, Nonaktifkan',
      variant: nextEnabled ? 'warning' : 'primary',
    });
    if (!confirmed) return;
    setMaintSaving(true);
    setMaintNotice('');
    setMaintError('');
    try {
      await apiFetch('/api/admin/maintenance', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: nextEnabled,
          title: maintTitle,
          message: maintMessage,
          estimatedEnd: maintEta,
        }),
      });
      await refreshMaintenance();
      setMaintNotice(
        nextEnabled
          ? 'Mode Maintenance AKTIF. Seluruh pengunjung non-Super Admin kini diarahkan ke halaman pemeliharaan.'
          : 'Mode Maintenance NONAKTIF. Portal LAPOR SiMandja kembali dibuka normal untuk masyarakat dan anggota.'
      );
    } catch (err) {
      setMaintError((err as Error).message);
    } finally {
      setMaintSaving(false);
    }
  };

  const adminMenuGroups: DashboardMenuGroup[] = isCs
    ? [
        {
          title: 'Layanan CS & Pengaduan',
          items: [
            {
              id: 'chat',
              label: 'Layanan Pengaduan Langsung',
              icon: MessageSquare,
              badge:
                totalUnreadChats > 0
                  ? `${totalUnreadChats} baru`
                  : activeChatSessions.length,
              badgeTone: totalUnreadChats > 0 ? ('amber' as const) : ('default' as const),
              onClick: () => selectTab('chat'),
            },
            {
              id: 'laporan',
              label: 'Pusat Pengaduan',
              icon: Inbox,
              badge:
                pendingEscalationCount > 0
                  ? `${pendingEscalationCount} bantuan`
                  : reportStatusSections.activeTotal,
              badgeTone: pendingEscalationCount > 0 ? ('amber' as const) : ('default' as const),
              onClick: () => selectTab('laporan'),
            },
            {
              id: 'arsip',
              label: 'Arsip Pengaduan',
              icon: Archive,
              badge: archivedReports.length,
              onClick: () => selectTab('arsip'),
            },
          ],
        },
        {
          title: 'Akun',
          items: [
            {
              id: 'pengaturan',
              label: 'Pengaturan Akun',
              icon: Settings,
              onClick: () => navigate('/pengaturan'),
            },
          ],
        },
      ]
    : [
    {
      title: 'Pengaduan & Wilayah',
      items: [
        {
          id: 'laporan',
          label: 'Pusat Pengaduan',
          icon: Inbox,
          badge:
            pendingEscalationCount > 0
              ? `${pendingEscalationCount} bantuan`
              : reportStatusSections.activeTotal,
          badgeTone: pendingEscalationCount > 0 ? 'amber' : 'default',
          onClick: () => selectTab('laporan'),
        },
        {
          id: 'arsip',
          label: 'Arsip Pengaduan',
          icon: Archive,
          badge: archivedReports.length,
          onClick: () => selectTab('arsip'),
        },
        ...(isSuperAdmin
          ? [
              {
                id: 'peta',
                label: 'Peta & Heatmap',
                icon: MapIcon,
                badge: 'Live',
                badgeTone: 'emerald' as const,
                onClick: () => selectTab('peta'),
              },
            ]
          : []),
      ],
    },
    {
      title: 'Operasional & Anggota',
      items: [
        {
          id: 'kegiatan',
          label: 'Laporan Kegiatan',
          icon: ClipboardCheck,
          badge:
            pendingActivitiesCount > 0
              ? `${pendingActivitiesCount} baru`
              : activities.length,
          badgeTone: pendingActivitiesCount > 0 ? 'amber' : 'default',
          onClick: () => selectTab('kegiatan'),
        },
        {
          id: 'absensi',
          label: 'Absensi Anggota',
          icon: CalendarClock,
          badge: attendanceRecords.length,
          onClick: () => selectTab('absensi'),
        },
        {
          id: 'acara',
          label: 'Penugasan Acara',
          icon: Flag,
          badge: isSuperAdmin ? 'Acara Besar' : 'Pantau',
          badgeTone: isSuperAdmin ? 'emerald' : 'default',
          onClick: () => selectTab('acara'),
        },
        {
          id: 'kinerja',
          label: 'Riwayat Kinerja',
          icon: Award,
          badge: officerList.length,
          onClick: () => selectTab('kinerja'),
        },
        {
          id: 'jadwal',
          label: 'Jadwal Piket',
          icon: CalendarDays,
          badge: isSuperAdmin ? 'Kec + 4 Kel' : user.kelurahan,
          onClick: () => selectTab('jadwal'),
        },
        {
          id: 'izin',
          label: 'Izin Anggota',
          icon: CalendarOff,
          badge:
            pendingLeavesCount > 0
              ? `${pendingLeavesCount} baru`
              : leaves.length,
          badgeTone: pendingLeavesCount > 0 ? 'amber' : 'default',
          onClick: () => selectTab('izin'),
        },
      ],
    },
    {
      title: 'Komunikasi & Informasi',
      items: [
        {
          id: 'info_khusus',
          label: isSuperAdmin ? 'Info Khusus Anggota' : `Info Khusus ${user.kelurahan || 'Kel.'}`,
          icon: Megaphone,
          badge: specialAnnouncements.length,
          onClick: () => selectTab('info_khusus'),
        },
        {
          id: 'operasional',
          label: 'Operasional, KPI & CSV',
          icon: Wrench,
          onClick: () => selectTab('operasional'),
        },
        {
          id: 'koordinasi',
          label: 'Chat Koordinasi',
          icon: MessageSquare,
          badge: internalChatUnread > 0 ? internalChatUnread : 'Grup',
          badgeTone: internalChatUnread > 0 ? 'amber' : 'emerald',
          onClick: () => selectTab('koordinasi'),
        },
        ...(isSuperAdmin
          ? [
              {
                id: 'popup_home',
                label: 'Pop-up Beranda',
                icon: CalendarClock,
                badge: homePopupCount,
                onClick: () => selectTab('popup_home'),
              },
              {
                id: 'darurat',
                label: 'Notifikasi Darurat',
                icon: Siren,
                badge: emergencyAlerts.length,
                badgeTone: emergencyAlerts.length > 0 ? ('red' as const) : ('default' as const),
                variant: 'danger' as const,
                onClick: () => selectTab('darurat'),
              },
            ]
          : []),
        {
          id: 'chat',
          label: isSuperAdmin ? 'Layanan Pengaduan Langsung' : `Live Chat Kel. ${user.kelurahan || ''}`.trim(),
          icon: MessageSquare,
          badge:
            totalUnreadChats > 0
              ? `${totalUnreadChats} baru`
              : activeChatSessions.length,
          badgeTone: totalUnreadChats > 0 ? ('amber' as const) : ('default' as const),
          onClick: () => selectTab('chat'),
        },
      ],
    },
    {
      title: 'Akun & Pengaturan',
      items: [
        ...(isSuperAdmin
          ? [
              {
                id: 'kta',
                label: 'Kartu Tanda Anggota (KTA)',
                icon: BadgeCheck,
                badge: ktaList.length,
                onClick: () => selectTab('kta'),
              },
            ]
          : []),
        ...(canManageUsers
          ? [
              {
                id: 'akun',
                label: isSuperAdmin ? 'Manajemen Akun' : 'Akun Anggota',
                icon: Users,
                badge: usersList.length,
                onClick: () => selectTab('akun'),
              },
              {
                id: 'tte',
                label: isSuperAdmin
                  ? 'Kasi Trantib & TTE'
                  : 'Kasi Pemerintahan & TTE',
                icon: ShieldCheck,
                badge: 'TTE',
                onClick: () => selectTab('tte'),
              },
            ]
          : []),
        ...(isSuperAdmin
          ? [
              {
                id: 'site_config_kategori',
                label: 'Jenis Laporan & Kegiatan',
                icon: ClipboardList,
                badge: 'KATEGORI',
                onClick: () => {
                  setSiteConfigInitialTab('kategori');
                  selectTab('site_config');
                },
              },
              {
                id: 'site_config',
                label: 'Pengaturan Situs & API',
                icon: Settings,
                badge: 'CMS',
                onClick: () => {
                  setSiteConfigInitialTab('kontak');
                  selectTab('site_config');
                },
              },
              {
                id: 'maintenance',
                label: 'Mode Maintenance',
                icon: Wrench,
                badge: maintenance.enabled ? 'AKTIF' : 'Normal',
                badgeTone: maintenance.enabled ? ('amber' as const) : ('default' as const),
                onClick: () => selectTab('maintenance'),
              },
              {
                id: 'system_health',
                label: 'Kesehatan Server',
                icon: Activity,
                badge: 'LIVE',
                onClick: () => selectTab('system_health'),
              },
            ]
          : []),
      ],
    },
    ...(isSuperAdmin
      ? [
          {
            title: 'Redaksi Informasi Publik',
            items: [
              {
                id: 'link_posts',
                label: 'Kelola & Edit Postingan',
                icon: ListChecks,
                to: '/admin/postingan',
              },
              {
                id: 'link_new_post',
                label: 'Tambah Postingan Baru',
                icon: FilePlus2,
                variant: 'amber' as const,
                to: '/admin/tambah-postingan',
              },
            ],
          },
        ]
      : []),
  ];

  const adminMenuCaption = isSuperAdmin ? 'Pilih Menu Super Admin' : 'Pilih Menu Admin Kelurahan';

  return (
    <div className="page-canvas">
      <div
        className={`relative mx-auto w-full ${
          isChatTab
            ? 'px-2.5 py-2.5 sm:px-4 sm:py-3 lg:px-5 lg:py-3'
            : 'px-4 py-5 sm:px-6 lg:px-5 lg:py-6'
        }`}
      >
      <div
        className={`${isChatTab ? 'space-y-2.5' : 'space-y-5'} ${
          printReport || printRecapType ? 'no-print' : ''
        }`}
      >
        {/* Top command bar (mobile/tablet) */}
        <header className="theme-hero-panel relative z-30 rounded-2xl border p-3 text-white sm:p-3.5 lg:hidden">
          <div className="flex flex-col gap-2.5">
            {/* Identity + Mobile Compact Circular Menu Dropdown */}
            <div className="flex min-w-0 flex-1 items-center justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-mint-400/25 bg-mint-400/15 text-mint-300">
                  <ShieldCheck className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-mono text-[10px] font-bold tracking-wider text-mint-300 uppercase">
                    {isSuperAdmin ? 'Super Admin' : `Admin Kel. ${user.kelurahan || 'Belum Ditetapkan'}`}
                  </p>
                  <h1 className="font-display truncate text-sm font-extrabold leading-tight text-white">
                    {user.namaLengkap}
                  </h1>
                </div>
              </div>

              <nav aria-label="Menu Ruang Komando Admin" className="shrink-0">
                <DashboardMenuDropdown
                  ariaLabel="Menu Ruang Komando Admin"
                  caption={adminMenuCaption}
                  activeId={activeTab}
                  theme="dark"
                  wide
                  alertCount={
                    pendingEscalationCount +
                    pendingActivitiesCount +
                    pendingLeavesCount +
                    internalChatUnread +
                    (isSuperAdmin ? totalUnreadChats : 0)
                  }
                  groups={adminMenuGroups}
                />
              </nav>
            </div>

            {/* Compact Right Controls: Mini Layanan Langsung (Super Admin) + Profil & Keluar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
              {isSuperAdmin && (
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5">
                  <Radio
                    className={`h-3 w-3 shrink-0 ${
                      presence.adminOnline ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  />
                  <span className="text-[10px] font-semibold text-slate-300">Layanan:</span>
                  <span
                    className={`text-[10px] font-extrabold ${
                      presence.adminOnline ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {presence.adminOnline ? 'Online' : 'Siaga'}
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleStandby}
                    disabled={togglingPresence}
                    title={
                      presence.adminOnline
                        ? 'Ubah Layanan Langsung ke Siap Siaga'
                        : 'Aktifkan Mode Online Layanan Langsung'
                    }
                    className="ml-0.5 cursor-pointer rounded-lg border border-slate-600 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-100 transition-colors hover:bg-slate-700 disabled:opacity-60"
                  >
                    {togglingPresence ? '...' : presence.adminOnline ? 'Siaga' : 'Online'}
                  </button>
                  {presence.mode && presence.mode !== 'auto' && (
                    <button
                      type="button"
                      onClick={() => handleSetPresenceMode('auto')}
                      disabled={togglingPresence}
                      title="Kembali ke jadwal otomatis (Sen–Jum 08.00–15.00 WIB)"
                      className="cursor-pointer rounded-lg border border-emerald-700/60 bg-emerald-950/80 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 hover:bg-emerald-900/80 disabled:opacity-60"
                    >
                      Auto
                    </button>
                  )}
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <Link
                  to="/pengaturan"
                  title="Pengaturan Akun"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition-colors hover:bg-slate-800"
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Akun</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Logout Sesi Admin"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-900/70 bg-red-950/60 px-2.5 py-1.5 text-[11px] font-semibold text-red-200 transition-colors hover:bg-red-900/75"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Keluar</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Desktop 2-column layout */}
        <div className="lg:flex lg:items-start lg:gap-4">
          <aside className="hidden shrink-0 self-start lg:sticky lg:top-[4.5rem] lg:block lg:max-h-[calc(100dvh-5.25rem)] lg:w-[248px] lg:overflow-y-auto lg:pr-0.5 sidebar-scroll xl:w-[260px]">
            <DashboardSidebarMenu
              ariaLabel="Menu Ruang Komando Admin"
              caption={adminMenuCaption}
              activeId={activeTab}
              theme="dark"
              groups={adminMenuGroups}
              headerSlot={
                <div className="space-y-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-mint-400/25 bg-mint-400/15 text-mint-300">
                      <ShieldCheck className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-mono text-[10px] font-bold tracking-wider text-mint-300 uppercase">
                        {isSuperAdmin ? 'Super Admin' : `Admin Kel. ${user.kelurahan || 'Belum Ditetapkan'}`}
                      </p>
                      <h1 className="font-display truncate text-sm font-extrabold leading-tight text-white">
                        {user.namaLengkap}
                      </h1>
                    </div>
                  </div>

                  {isSuperAdmin && (
                    <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5">
                      <span className="inline-flex items-center gap-1.5">
                        <Radio
                          className={`h-3 w-3 shrink-0 ${
                            presence.adminOnline ? 'text-emerald-400' : 'text-amber-300'
                          }`}
                        />
                        <span className="text-[10px] font-semibold text-slate-300">Layanan:</span>
                        <span
                          className={`text-[10px] font-extrabold ${
                            presence.adminOnline ? 'text-emerald-400' : 'text-amber-300'
                          }`}
                        >
                          {presence.adminOnline ? 'Online' : 'Siaga'}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={handleToggleStandby}
                          disabled={togglingPresence}
                          title={
                            presence.adminOnline
                              ? 'Ubah Layanan Langsung ke Siap Siaga'
                              : 'Aktifkan Mode Online Layanan Langsung'
                          }
                          className="cursor-pointer rounded-lg border border-slate-600 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-100 transition-colors hover:bg-slate-700 disabled:opacity-60"
                        >
                          {togglingPresence ? '...' : presence.adminOnline ? 'Siaga' : 'Online'}
                        </button>
                        {presence.mode && presence.mode !== 'auto' && (
                          <button
                            type="button"
                            onClick={() => handleSetPresenceMode('auto')}
                            disabled={togglingPresence}
                            title="Kembali ke jadwal otomatis (Sen–Jum 08.00–15.00 WIB)"
                            className="cursor-pointer rounded-lg border border-emerald-700/60 bg-emerald-950/80 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 hover:bg-emerald-900/80 disabled:opacity-60"
                          >
                            Auto
                          </button>
                        )}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-1.5">
                    <Link
                      to="/pengaturan"
                      title="Pengaturan Akun"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition-colors hover:bg-slate-800"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      <span>Akun</span>
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      title="Logout Sesi Admin"
                      className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-red-900/70 bg-red-950/60 px-2.5 py-1.5 text-[11px] font-semibold text-red-200 transition-colors hover:bg-red-900/75"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Keluar</span>
                    </button>
                  </div>
                </div>
              }
            />
          </aside>

          {/* Main workspace */}
          <div className="min-w-0 flex-1 space-y-5">
          {!isSuperAdmin && !user.kelurahan && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs font-semibold text-amber-950 shadow-sm">
              Wilayah kelurahan untuk akun Admin Kelurahan ini belum ditetapkan. Seluruh data wilayah dikunci demi keamanan. Hubungi Super Admin Kecamatan untuk melengkapi wilayah tugas Anda.
            </div>
          )}
          {/* Operational KPI strip (pusat & arsip pengaduan) */}
          {(activeTab === 'laporan' || activeTab === 'arsip') && (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
              <button
                type="button"
                onClick={() => handleKpiCardClick('total')}
                className={`card-lift relative w-full cursor-pointer overflow-hidden rounded-2xl border bg-white p-3.5 text-left transition-all sm:p-4 ${
                  activeTab === 'laporan' && filterTahap === 'SemuaTotal' && filterUrgensi === 'Semua'
                    ? 'border-slate-400 ring-2 ring-slate-300/80'
                    : 'border-slate-200/80 hover:border-slate-300'
                }`}
              >
                <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-slate-400 via-slate-300 to-slate-200" />
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-semibold">Total Aduan</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    <ClipboardList className="h-3.5 w-3.5" />
                  </span>
                </div>
                <p className="font-display mt-2 text-2xl font-extrabold text-ink-950 tabular-nums">
                  {kpiSummary.total}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {isSuperAdmin ? 'Cakupan 4 Kelurahan' : `Wilayah Kel. ${user.kelurahan || 'Belum Ditetapkan'}`}
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleKpiCardClick('perlu_tindakan')}
                className={`card-lift relative w-full cursor-pointer overflow-hidden rounded-2xl border bg-white p-3.5 text-left transition-all sm:p-4 ${
                  activeTab === 'laporan' && filterTahap === 'Perlu Tindakan'
                    ? 'border-amber-400 ring-2 ring-amber-300/80'
                    : 'border-slate-200/80 hover:border-amber-300'
                }`}
              >
                <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 via-amber-300 to-amber-200" />
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-semibold">Perlu Tindakan</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                    <Clock className="h-3.5 w-3.5" />
                  </span>
                </div>
                <p className="font-display mt-2 text-2xl font-extrabold text-amber-700 tabular-nums">
                  {kpiSummary.perluVerifikasi}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">Masuk &amp; Tahap Verifikasi</p>
              </button>

              <button
                type="button"
                onClick={() => handleKpiCardClick('darurat')}
                className={`card-lift relative w-full cursor-pointer overflow-hidden rounded-2xl border bg-white p-3.5 text-left transition-all sm:p-4 ${
                  activeTab === 'laporan' && filterUrgensi === 'Darurat'
                    ? 'border-red-400 ring-2 ring-red-300/80'
                    : 'border-slate-200/80 hover:border-red-300'
                }`}
              >
                <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-red-500 via-red-400 to-rose-300" />
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-semibold">Prioritas Darurat</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-50 text-red-600">
                    <AlertTriangle className="h-3.5 w-3.5" />
                  </span>
                </div>
                <p className="font-display mt-2 text-2xl font-extrabold text-red-700 tabular-nums">
                  {kpiSummary.darurat}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">Menunggu penanganan segera</p>
              </button>

              <button
                type="button"
                onClick={() => handleKpiCardClick('selesai')}
                className={`card-lift relative w-full cursor-pointer overflow-hidden rounded-2xl border bg-white p-3.5 text-left transition-all sm:p-4 ${
                  activeTab === 'arsip'
                    ? 'border-emerald-500 ring-2 ring-emerald-300/80'
                    : 'border-slate-200/80 hover:border-emerald-300'
                }`}
              >
                <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-600 via-mint-400 to-lime-glow" />
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-semibold">Tuntas Selesai</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </span>
                </div>
                <p className="font-display mt-2 text-2xl font-extrabold text-emerald-800 tabular-nums">
                  {kpiSummary.selesai}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">Penanganan rampung</p>
              </button>
            </div>
          )}

          {/* Tab 1 & 2: Pusat dan arsip pengaduan */}
          {(activeTab === 'laporan' || activeTab === 'arsip') && (
            <div id="admin-reports-workspace" className="scroll-mt-24 space-y-4">
              {/* Filter & Search Console */}
              <div className="space-y-2.5 rounded-3xl border border-slate-200/80 bg-white p-3.5 sm:p-4">
                <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari nomor tiket, judul laporan, lokasi, atau pelapor..."
                      className="field pl-10 text-xs font-medium"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isSuperAdmin ? (
                      <select
                        value={filterKelurahan}
                        onChange={(e) => setFilterKelurahan(e.target.value)}
                        className="rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-emerald-500 focus:outline-none"
                        aria-label="Filter Kelurahan"
                      >
                        <option value="Semua">Semua Kelurahan</option>
                        {KELURAHAN_LIST.map((k) => (
                          <option key={k} value={k}>
                            Kel. {k}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="rounded-full border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700">
                        Kel. {user.kelurahan}
                      </span>
                    )}

                    <select
                      value={filterUrgensi}
                      onChange={(e) => setFilterUrgensi(e.target.value)}
                      className="rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-emerald-500 focus:outline-none"
                      aria-label="Filter Tingkat Urgensi"
                    >
                      <option value="Semua">Semua Urgensi</option>
                      {URGENSI_LIST.map((u) => (
                        <option key={u} value={u}>
                          Urgensi: {u}
                        </option>
                      ))}
                    </select>

                    {activeTab === 'laporan' && (
                      <>
                        <select
                          value={filterTahap === 'Selesai' ? 'Semua' : filterTahap}
                          onChange={(e) => setFilterTahap(e.target.value)}
                          className="rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-emerald-500 focus:outline-none"
                          aria-label="Filter Tahapan Aktif"
                        >
                          <option value="Semua">Semua Status Aktif</option>
                          <option value="SemuaTotal">Total Semua Aduan (Aktif &amp; Selesai)</option>
                          <option value="Perlu Tindakan">Perlu Tindakan (Masuk &amp; Verifikasi)</option>
                          <option value="MenungguTolak">
                            Menunggu Persetujuan Tolak ({pendingRejectionCount})
                          </option>
                          {ACTIVE_REPORT_STATUSES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>

                        {(pendingRejectionCount > 0 || filterTahap === 'MenungguTolak') && (
                          <button
                            type="button"
                            onClick={() =>
                              setFilterTahap(filterTahap === 'MenungguTolak' ? 'Semua' : 'MenungguTolak')
                            }
                            className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                              filterTahap === 'MenungguTolak'
                                ? 'border-amber-500 bg-amber-500 text-white'
                                : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                            }`}
                          >
                            {filterTahap === 'MenungguTolak'
                              ? `Tolak Disposisi (${pendingRejectionCount}) ×`
                              : `Tolak Disposisi (${pendingRejectionCount})`}
                          </button>
                        )}
                        {(dispositionSummaryStats.diterima > 0 ||
                          dispositionSummaryStats.menungguKonfirmasi > 0 ||
                          dispositionSummaryStats.menungguTolak > 0 ||
                          showDispStatsPanel) && (
                          <button
                            type="button"
                            title="Lihat Rekap Respon Disposisi per Anggota"
                            onClick={() => {
                              const next = !showDispStatsPanel;
                              setShowDispStatsPanel(next);
                              if (next) void loadDispositionStats();
                            }}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50"
                          >
                            <span className="text-emerald-700">Diterima {dispositionSummaryStats.diterima}</span>
                            <span className="text-slate-300">|</span>
                            <span className="text-slate-600">Menunggu {dispositionSummaryStats.menungguKonfirmasi}</span>
                            <span className="text-slate-300">|</span>
                            <span className="text-amber-700">Tolak {dispositionSummaryStats.menungguTolak}</span>
                            <span className="ml-0.5 text-[10px] text-emerald-800 underline">Rekap</span>
                          </button>
                        )}
                        <select
                          value={filterSpam}
                          onChange={(e) => {
                            const val = e.target.value as 'valid' | 'all' | 'spam';
                            setFilterSpam(val);
                            if (val === 'spam') {
                              setFilterTahap('Semua');
                            }
                          }}
                          className={`rounded-full border px-3 py-2 text-xs font-semibold focus:outline-none ${
                            filterSpam === 'spam'
                              ? 'border-red-300 bg-red-50 text-red-800'
                              : 'border-slate-200 bg-slate-50 text-slate-700'
                          }`}
                          aria-label="Filter Spam Laporan Warga"
                        >
                          <option value="valid">Laporan Valid (Sembunyikan Spam)</option>
                          <option value="all">Aktif + Spam ({reportStatusSections.activeTotal + reportStatusSections.spamReports.length})</option>
                          <option value="spam">Filter Terdeteksi Spam ({spamReportsCount})</option>
                        </select>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setBulkDeleteTarget('reports')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 transition-colors hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Hapus Massal
                    </button>
                  </div>
                </div>

                {showDispStatsPanel && (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-extrabold text-emerald-950">
                        Rekap Respon Disposisi per Anggota
                      </p>
                      <div className="flex items-center gap-1.5">
                        {dispStatsOfficers.length > 0 && (
                          <button
                            type="button"
                            onClick={handleExportDispositionStatsCsv}
                            className="cursor-pointer rounded-xl border border-emerald-300 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-50"
                          >
                            Export CSV
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowDispStatsPanel(false)}
                          className="cursor-pointer rounded-xl border border-slate-300 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Tutup
                        </button>
                      </div>
                    </div>
                    {dispStatsLoading ? (
                      <p className="text-[11px] text-slate-600">Memuat rekap disposisi...</p>
                    ) : dispStatsOfficers.length === 0 ? (
                      <p className="text-[11px] text-slate-500">Belum ada data respons disposisi.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[420px] text-left text-[11px]">
                          <thead>
                            <tr className="border-b border-emerald-200/80 text-[10px] font-bold uppercase text-emerald-900">
                              <th className="py-1 pr-2">Nama Anggota</th>
                              <th className="py-1 px-2 text-center">Diterima</th>
                              <th className="py-1 px-2 text-center">Menunggu</th>
                              <th className="py-1 px-2 text-center">Ajukan Tolak</th>
                              <th className="py-1 pl-2 text-center">Tolak Disetujui</th>
                            </tr>
                          </thead>
                          <tbody>
                            {dispStatsOfficers.map((row) => (
                              <tr key={row.userId} className="border-b border-emerald-100/80 last:border-0">
                                <td className="py-1.5 pr-2 font-semibold text-slate-800">{row.userName}</td>
                                <td className="py-1.5 px-2 text-center font-bold text-emerald-700">{row.diterima}</td>
                                <td className="py-1.5 px-2 text-center text-slate-700">{row.menungguKonfirmasi}</td>
                                <td className="py-1.5 px-2 text-center text-amber-800">{row.ajukanTolak}</td>
                                <td className="py-1.5 pl-2 text-center text-rose-700">{row.tolakDisetujui}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* Row 2: Rentang Tanggal, Filter SLA & Export Excel/CSV */}
                <div className="flex flex-col gap-2 border-t border-slate-100 pt-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                    <label className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600">
                      <span className="shrink-0">Dari</span>
                      <input
                        type="date"
                        value={filterDateFrom}
                        onChange={(e) => setFilterDateFrom(e.target.value)}
                        aria-label="Filter Tanggal Mulai"
                        className="w-full min-w-0 bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600">
                      <span className="shrink-0">s/d</span>
                      <input
                        type="date"
                        value={filterDateTo}
                        onChange={(e) => setFilterDateTo(e.target.value)}
                        aria-label="Filter Tanggal Selesai"
                        className="w-full min-w-0 bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
                      />
                    </label>

                    {activeTab === 'laporan' && (
                      <select
                        value={filterSla}
                        onChange={(e) =>
                          setFilterSla(e.target.value as 'Semua' | 'overdue' | 'warning')
                        }
                        aria-label="Filter Target SLA"
                        className={`col-span-2 rounded-xl border px-3 py-1.5 text-xs font-semibold focus:outline-none sm:col-span-1 ${
                          filterSla === 'overdue'
                            ? 'border-red-300 bg-red-50 text-red-800'
                            : filterSla === 'warning'
                              ? 'border-amber-300 bg-amber-50 text-amber-800'
                              : 'border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        <option value="Semua">Semua SLA</option>
                        <option value="overdue">
                          Melewati SLA ({slaSummary.overdueCount})
                        </option>
                        <option value="warning">
                          Perhatian / Kritis ({slaSummary.overdueCount + slaSummary.warningCount})
                        </option>
                      </select>
                    )}

                    {(filterDateFrom || filterDateTo || filterSla !== 'Semua') && (
                      <button
                        type="button"
                        onClick={() => {
                          setFilterDateFrom('');
                          setFilterDateTo('');
                          setFilterSla('Semua');
                        }}
                        className="col-span-2 inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 sm:col-span-1"
                      >
                        <X className="h-3 w-3" />
                        Reset Filter
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleExportReportsCsv}
                    disabled={visibleReports.length === 0}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                    Export Excel / CSV ({visibleReports.length})
                  </button>
                </div>
              </div>

              {activeTab === 'laporan' ? (
                /* Active Status Separation Bar */
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Pemisahan Status Pengaduan Aktif">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={filterTahap === 'Semua' || filterTahap === 'Selesai'}
                      onClick={() => setFilterTahap('Semua')}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                        filterTahap === 'Semua' || filterTahap === 'Selesai'
                          ? 'bg-ink-950 text-white shadow-sm'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      <span>Semua Status Aktif</span>
                      <span className="rounded-full bg-white/20 px-1.5 py-0.5 font-mono text-[10px]">
                        {reportStatusSections.activeTotal}
                      </span>
                    </button>

                    {reportStatusSections.activeGroups.map((group) => {
                      const isSelected = filterTahap === group.status;
                      const hasUrgent = group.daruratCount > 0 || group.tinggiCount > 0;
                      return (
                        <button
                          key={group.status}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          onClick={() => setFilterTahap(group.status)}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                            isSelected
                              ? 'bg-emerald-700 text-white shadow-sm'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {hasUrgent && (
                            <span
                              className={`h-2 w-2 rounded-full ${
                                group.daruratCount > 0 ? 'animate-pulse bg-red-500' : 'bg-amber-500'
                              }`}
                              title="Memiliki pengaduan prioritas Darurat / Tinggi"
                            />
                          )}
                          <span>{group.status}</span>
                          <span
                            className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                              isSelected ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                            }`}
                          >
                            {group.items.length}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 border-t border-slate-100 pt-2 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3">
                    <button
                      type="button"
                      onClick={() => selectTab('arsip')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 transition-colors hover:bg-emerald-100"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      <span>Arsip Selesai</span>
                      <span className="rounded-full bg-white px-1.5 py-0.5 font-mono text-[10px] text-emerald-800">
                        {archivedReports.length}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                /* Archive Banner */
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs text-emerald-950">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-700 text-white">
                      <Archive className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-bold text-emerald-950">
                        Arsip Laporan Pengaduan Selesai ({archivedReports.length})
                      </p>
                      <p className="text-[11px] text-emerald-800">
                        {isSuperAdmin
                          ? 'Menampilkan laporan yang sudah selesai ditangani dari seluruh wilayah Kecamatan Mandalajati.'
                          : `Menampilkan laporan yang sudah selesai ditangani khusus wilayah Kel. ${user.kelurahan}.`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => selectTab('laporan')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-ink-950 px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-ink-800"
                  >
                    <Inbox className="h-3.5 w-3.5 text-mint-300" />
                    Pengaduan Aktif ({reportStatusSections.activeTotal})
                  </button>
                </div>
              )}

              {activeTab === 'laporan' && (slaSummary.overdueCount > 0 || slaSummary.warningCount > 0) && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs ${
                    slaSummary.overdueCount > 0
                      ? 'border-red-200 bg-red-50/90 text-red-950'
                      : 'border-amber-200 bg-amber-50/90 text-amber-950'
                  }`}
                >
                  <span className="flex items-center gap-2 font-bold">
                    <Timer
                      className={`h-4 w-4 shrink-0 ${
                        slaSummary.overdueCount > 0 ? 'text-red-600' : 'text-amber-700'
                      }`}
                    />
                    <span>
                      Monitoring SLA:{' '}
                      {slaSummary.overdueCount > 0 && (
                        <strong>{slaSummary.overdueCount} laporan melewati target waktu</strong>
                      )}
                      {slaSummary.overdueCount > 0 && slaSummary.warningCount > 0 ? ' · ' : ''}
                      {slaSummary.warningCount > 0 && (
                        <span>{slaSummary.warningCount} mendekati batas SLA</span>
                      )}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setFilterSla((prev) =>
                        prev === 'overdue'
                          ? 'Semua'
                          : slaSummary.overdueCount > 0
                            ? 'overdue'
                            : 'warning'
                      )
                    }
                    className={`cursor-pointer rounded-xl px-3 py-1 text-[11px] font-bold text-white transition-colors ${
                      slaSummary.overdueCount > 0
                        ? 'bg-red-600 hover:bg-red-700'
                        : 'bg-amber-600 hover:bg-amber-700'
                    }`}
                  >
                    {filterSla !== 'Semua' ? 'Tampilkan Semua' : 'Filter SLA Kritis'}
                  </button>
                </div>
              )}

              {activeTab === 'laporan' && isSuperAdmin && pendingEscalationCount > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
                  <span className="flex items-center gap-2 font-bold">
                    <HandHelping className="h-4 w-4 text-amber-700" />
                    Ada {pendingEscalationCount} permintaan bantuan dari Admin Kelurahan yang menunggu persetujuan Kecamatan.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const target = reports.find((r) => r.escalationStatus === 'Menunggu');
                      if (target) {
                        const isDone = !target.isSpam && (target.tahap === 'Selesai' || Boolean(target.kasusDitutup));
                        setActiveTab(isDone ? 'arsip' : 'laporan');
                        setSelectedReport(target);
                      }
                    }}
                    className="cursor-pointer rounded-xl bg-amber-600 px-3 py-1 font-bold text-white hover:bg-amber-700"
                  >
                    Tinjau Permintaan
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
                {/* Left Report Queue */}
                <div className="max-h-[760px] space-y-4 overflow-y-auto rounded-3xl border border-slate-200/80 bg-white p-3.5 xl:col-span-5">
                  {(() => {
                    const renderReportQueueCard = (rep: Report) => {
                      const active = selectedReport?.id === rep.id;
                      const isCompleted = !rep.isSpam && (rep.tahap === 'Selesai' || Boolean(rep.kasusDitutup));
                      const isDaruratActive = !rep.isSpam && rep.urgensi === 'Darurat' && !isCompleted;
                      const isTinggiActive = !rep.isSpam && rep.urgensi === 'Tinggi' && !isCompleted;
                      const sla = computeReportSla(rep);

                      return (
                        <button
                          key={rep.id}
                          type="button"
                          onClick={() => {
                            setSelectedReport(rep);
                            setNextTahap(rep.tahap);
                            setStatusMsg('');
                            setErrorMsg('');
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
                                  : isCompleted
                                    ? 'border-emerald-200/70 bg-emerald-50/20 hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-50/50'
                                    : 'border-slate-200/80 bg-slate-50/60 hover:-translate-y-0.5 hover:border-emerald-300/60 hover:bg-white'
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
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono font-bold text-emerald-800">
                              {rep.ticketNumber}
                            </span>
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              {rep.isSpam && (
                                <span className="rounded-full bg-red-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                                  SPAM
                                </span>
                              )}
                              {!rep.isSpam && hasPendingRejection(rep) && (
                                <span className="rounded-full border border-amber-400 bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-extrabold text-amber-950">
                                  TOLAK DISPOSISI
                                </span>
                              )}
                              {!rep.isSpam && !isCompleted && rep.lastFollowUpAt && (
                                <span
                                  title={
                                    rep.lastFollowUpNote
                                      ? `Follow Up #${rep.followUpCount || 1}: ${rep.lastFollowUpNote}`
                                      : `Laporan di-follow up (${rep.followUpCount || 1}x)`
                                  }
                                  className="inline-flex items-center gap-0.5 rounded-full bg-amber-600 px-2 py-0.5 font-mono text-[10px] font-extrabold text-white"
                                >
                                  <ArrowUp className="h-2.5 w-2.5" />
                                  FOLLOW UP{(rep.followUpCount || 1) > 1 ? ` ×${rep.followUpCount}` : ''}
                                </span>
                              )}
                              {!rep.isSpam && sla.state !== 'completed' && (
                                <span
                                  title={sla.label}
                                  className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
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
                              )}
                              {rep.escalationStatus === 'Menunggu' && (
                                <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-ink-950">
                                  Minta Bantuan Kec.
                                </span>
                              )}
                              {rep.escalationStatus === 'Disetujui' && (
                                <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                  Bantuan Disetujui
                                </span>
                              )}
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  rep.urgensi === 'Darurat'
                                    ? isCompleted
                                      ? 'bg-red-100 text-red-700'
                                      : 'bg-red-600 text-white shadow-sm'
                                    : rep.urgensi === 'Tinggi'
                                      ? isCompleted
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
                          </div>
                          <p className="font-display mt-1.5 line-clamp-2 text-sm font-bold text-ink-950">
                            {rep.judul}
                          </p>
                          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                            <span>Kel. {rep.kelurahan}</span>
                            <span
                              className={`font-semibold ${
                                isCompleted ? 'text-emerald-700' : 'text-slate-700'
                              }`}
                            >
                              {rep.kasusDitutup
                                ? 'Kasus Ditutup'
                                : rep.officerStage
                                  ? `${rep.tahap} · ${rep.officerStage}`
                                  : rep.tahap}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                            <span className="truncate font-medium text-emerald-800">
                              {rep.assignedNames && rep.assignedNames.length > 0
                                ? `Ditunjuk: ${rep.assignedNames.join(', ')}`
                                : 'Belum ditunjuk ke anggota'}
                            </span>
                            <span className="shrink-0 text-[10px] font-medium text-slate-500">
                              {formatDateIndo(rep.createdAt, true)}
                            </span>
                          </div>
                          {rep.reviews && rep.reviews.length > 0 && (
                            <div className="mt-1 text-right text-[10px] font-semibold text-amber-700">
                              {rep.reviews.length} ulasan warga
                            </div>
                          )}
                        </button>
                      );
                    };

                    const statusBadgeStyle: Record<TahapLaporan, string> = {
                      'Tulis Laporan': 'border-sky-200 bg-sky-50 text-sky-900',
                      'Proses Verifikasi': 'border-amber-200 bg-amber-50 text-amber-900',
                      'Tindak Lanjut': 'border-indigo-200 bg-indigo-50 text-indigo-900',
                      'Beri Tanggapan': 'border-purple-200 bg-purple-50 text-purple-900',
                      Selesai: 'border-emerald-200 bg-emerald-50 text-emerald-900',
                    };

                    if (activeTab === 'arsip') {
                      if (archivedReports.length === 0) {
                        return (
                          <div className="py-9 text-center text-xs text-slate-500">
                            Belum ada pengaduan yang selesai ditangani di arsip ini.
                          </div>
                        );
                      }
                      return (
                        <div className="space-y-2.5">
                          <div className="sticky top-0 z-10 flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
                            <span className="flex items-center gap-1.5">
                              <Archive className="h-3.5 w-3.5 text-emerald-700" />
                              <span>Arsip Selesai</span>
                            </span>
                            <span className="rounded-full bg-white/90 px-2 py-0.5 font-mono text-[11px] text-emerald-800">
                              {archivedReports.length} laporan
                            </span>
                          </div>
                          {archivedReports.map(renderReportQueueCard)}
                        </div>
                      );
                    }

                    if (filteredReports.length === 0) {
                      return (
                        <div className="py-9 text-center text-xs text-slate-500">
                          Tidak ada pengaduan aktif yang sesuai kriteria pencarian.
                        </div>
                      );
                    }

                    if (filterTahap !== 'Semua' && filterTahap !== 'Selesai') {
                      const headerClass =
                        filterTahap === 'Perlu Tindakan'
                          ? 'border-amber-200 bg-amber-50 text-amber-900'
                          : filterTahap === 'SemuaTotal'
                            ? 'border-slate-200 bg-slate-50 text-slate-800'
                            : statusBadgeStyle[filterTahap as TahapLaporan] ||
                              'border-slate-200 bg-slate-50 text-slate-800';
                      const headerLabel =
                        filterTahap === 'SemuaTotal'
                          ? 'Total Aduan (Aktif & Selesai)'
                          : filterTahap === 'Perlu Tindakan'
                            ? 'Perlu Tindakan (Masuk & Verifikasi)'
                            : `Status: ${filterTahap}`;
                      return (
                        <div className="space-y-2.5">
                          <div
                            className={`flex items-center justify-between rounded-2xl border px-3 py-2 text-xs font-bold ${headerClass}`}
                          >
                            <span>{headerLabel}</span>
                            <span className="rounded-full bg-white/80 px-2 py-0.5 font-mono text-[11px]">
                              {filteredReports.length} laporan
                            </span>
                          </div>
                          {filteredReports.map(renderReportQueueCard)}
                        </div>
                      );
                    }

                    const nonEmptyActiveGroups = reportStatusSections.activeGroups.filter(
                      (g) => g.items.length > 0
                    );

                    return (
                      <>
                        {/* Active Status Sections Only (Unfinished) */}
                        {nonEmptyActiveGroups.length > 0 ? (
                          nonEmptyActiveGroups.map((group) => (
                            <div key={group.status} className="space-y-2">
                              <div
                                className={`sticky top-0 z-10 flex items-center justify-between rounded-2xl border px-3 py-2 text-xs font-bold ${
                                  statusBadgeStyle[group.status]
                                }`}
                              >
                                <div className="flex items-center gap-2">
                                  <span>{group.status}</span>
                                  {group.daruratCount > 0 && (
                                    <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                      {group.daruratCount} Darurat
                                    </span>
                                  )}
                                  {group.tinggiCount > 0 && (
                                    <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                      {group.tinggiCount} Tinggi
                                    </span>
                                  )}
                                </div>
                                <span className="rounded-full bg-white/90 px-2 py-0.5 font-mono text-[11px]">
                                  {group.items.length}
                                </span>
                              </div>
                              <div className="space-y-2">
                                {group.items.map(renderReportQueueCard)}
                              </div>
                            </div>
                          ))
                        ) : (
                          filterSpam !== 'spam' && (
                            <div className="space-y-2 rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/40 px-4 py-8 text-center text-xs text-slate-600">
                              <p className="font-semibold text-ink-950">
                                Semua pengaduan aktif sudah selesai ditangani.
                              </p>
                              {archivedReports.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => selectTab('arsip')}
                                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-1.5 font-bold text-white hover:bg-emerald-800"
                                >
                                  <Archive className="h-3.5 w-3.5" />
                                  Lihat Arsip Pengaduan ({archivedReports.length})
                                </button>
                              )}
                            </div>
                          )
                        )}

                        {/* Separated Spam Section */}
                        {reportStatusSections.spamReports.length > 0 && (
                          <div className="border-t-2 border-dashed border-red-200 pt-3">
                            <div className="mb-2 flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-900">
                              <span>Terdeteksi Spam</span>
                              <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[11px] text-red-700">
                                {reportStatusSections.spamReports.length}
                              </span>
                            </div>
                            <div className="space-y-2">
                              {reportStatusSections.spamReports.map(renderReportQueueCard)}
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>

                {/* Right Dispatch Detail Console */}
                <div className="min-w-0 space-y-6 rounded-3xl border border-slate-200/80 bg-white p-6 xl:col-span-7">
                  {!selectedReport ? (
                    <div className="py-20 text-center text-sm text-slate-500">
                      Pilih salah satu pengaduan di daftar antrean untuk meninjau detail, memperbarui
                      tahapan, atau mencetak Resi &amp; Laporan Lengkap.
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-800">
                              {selectedReport.ticketNumber}
                            </span>
                            {!selectedReport.isSpam &&
                              selectedReport.tahap !== 'Selesai' &&
                              !selectedReport.kasusDitutup &&
                              selectedReport.lastFollowUpAt && (
                                <span
                                  title={
                                    selectedReport.lastFollowUpNote
                                      ? `Follow Up #${selectedReport.followUpCount || 1}: ${selectedReport.lastFollowUpNote}`
                                      : `Laporan di-follow up (${selectedReport.followUpCount || 1}x)`
                                  }
                                  className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2.5 py-0.5 font-sans text-[10px] font-extrabold tracking-wide text-white uppercase"
                                >
                                  <ArrowUp className="h-3 w-3" />
                                  Follow Up{(selectedReport.followUpCount || 1) > 1 ? ` ×${selectedReport.followUpCount}` : ''}
                                </span>
                              )}
                            {!selectedReport.isSpam &&
                              selectedReport.urgensi === 'Darurat' &&
                              selectedReport.tahap !== 'Selesai' &&
                              !selectedReport.kasusDitutup && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 font-sans text-[10px] font-extrabold tracking-wide text-white uppercase">
                                  <Siren className="h-3 w-3 animate-pulse" />
                                  Prioritas Utama Darurat
                                </span>
                              )}
                            <span className="text-slate-400">·</span>
                            <span className="font-sans font-semibold text-slate-700">
                              Kel. {selectedReport.kelurahan}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span
                              className={`font-sans font-bold ${
                                selectedReport.urgensi === 'Darurat'
                                  ? 'text-red-700'
                                  : selectedReport.urgensi === 'Tinggi'
                                    ? 'text-amber-700'
                                    : 'text-slate-700'
                              }`}
                            >
                              Urgensi {selectedReport.urgensi}
                            </span>
                            {!selectedReport.isSpam && (() => {
                              const detailSla = computeReportSla(selectedReport);
                              return (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-sans text-[10.5px] font-bold ${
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
                          </div>
                          <h2 className="font-display text-xl leading-snug font-extrabold break-words [overflow-wrap:anywhere] text-ink-950">
                            {selectedReport.judul}
                          </h2>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-slate-600">
                            <span>
                              Pelapor: <strong>{selectedReport.namaPelapor}</strong>
                              {selectedReport.isAnonim ? ' (Anonim di Publik)' : ''}
                            </span>
                            <span className="font-mono">
                              Kejadian: {selectedReport.tanggalKejadian}
                              {selectedReport.jamKejadian
                                ? ` · ${selectedReport.jamKejadian} WIB`
                                : ''}
                            </span>
                          </div>
                        </div>

                        <div className="flex max-w-full flex-wrap items-center gap-2 sm:shrink-0">
                          {selectedReport.whatsappNumber && (() => {
                            const digits = selectedReport.whatsappNumber.replace(/\D/g, '');
                            const waNum = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
                            const trackUrl = `${window.location.origin}/lacak?ticket=${encodeURIComponent(selectedReport.ticketNumber)}`;
                            const waText = `Halo ${selectedReport.isAnonim ? 'Pelapor' : selectedReport.namaPelapor}, ini pembaruan laporan Anda:\nTiket: ${selectedReport.ticketNumber}\nJudul: ${selectedReport.judul}\nStatus saat ini: ${selectedReport.tahap}\n\nPantau progres lengkap di: ${trackUrl}`;
                            return waNum.length >= 9 ? (
                              <a
                                href={`https://wa.me/${waNum}?text=${encodeURIComponent(waText)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-600 hover:bg-emerald-700 px-3 py-2 text-xs font-semibold text-white transition-colors"
                              >
                                <MessageSquare className="h-3.5 w-3.5" />
                                Kirim Update WA
                              </a>
                            ) : null;
                          })()}
                          <button
                            type="button"
                            disabled={spamLoading}
                            onClick={() => handleToggleSpam(selectedReport)}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                              selectedReport.isSpam
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                                : 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
                            }`}
                          >
                            <Ban className="h-3.5 w-3.5" />
                            {selectedReport.isSpam ? 'Pulihkan (Valid)' : 'Tandai Spam'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPrintReport(selectedReport)}
                            className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-ink-950 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-ink-800"
                          >
                            <Printer className="h-4 w-4 text-mint-300" />
                            Cetak / Unduh Resi
                          </button>
                        </div>
                      </div>

                      {selectedReport.isSpam && (
                        <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
                          <Ban className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                          <div>
                            <p className="font-bold">Laporan Terdeteksi / Ditandai Spam</p>
                            <p className="text-[11px] opacity-90">
                              Alasan: {selectedReport.spamReason || 'Pola spam otomatis'}
                            </p>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                        <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                          <p className="mb-0.5 font-semibold text-slate-500">Jenis Laporan</p>
                          <p className="font-semibold break-words text-slate-900">
                            {selectedReport.jenisLaporan}
                            {selectedReport.jenisLainnya
                              ? ` (${selectedReport.jenisLainnya})`
                              : ''}
                          </p>
                          {selectedReport.officerStage && (
                            <p className="mt-1 inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                              Status Lapangan: {selectedReport.officerStage}
                            </p>
                          )}
                        </div>
                        <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                          <p className="mb-0.5 flex items-center gap-1 font-semibold text-slate-500">
                            <MapPin className="h-3 w-3" /> Lokasi Kejadian
                          </p>
                          <p className="font-semibold break-words text-slate-900">{selectedReport.lokasi}</p>
                          {typeof selectedReport.latitude === 'number' &&
                            typeof selectedReport.longitude === 'number' && (
                              <a
                                href={`https://maps.google.com/?q=${selectedReport.latitude},${selectedReport.longitude}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] font-bold text-emerald-700 hover:underline"
                              >
                                GPS: {selectedReport.latitude.toFixed(5)},{' '}
                                {selectedReport.longitude.toFixed(5)}
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                        </div>
                      </div>

                      <div className="space-y-3">
                        <p className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed break-words whitespace-pre-line text-slate-700">
                          {selectedReport.isiLaporan}
                        </p>
                        {(() => {
                          const photos =
                            Array.isArray(selectedReport.fotoUrls) && selectedReport.fotoUrls.length > 0
                              ? selectedReport.fotoUrls.slice(0, 3)
                              : selectedReport.fotoUrl
                                ? [selectedReport.fotoUrl]
                                : [];
                          if (photos.length === 0) return null;
                          return (
                            <div className="space-y-2">
                              <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-slate-500 uppercase">
                                Foto Bukti Kejadian ({photos.length} Foto)
                              </p>
                              <div
                                className={`grid gap-2.5 ${
                                  photos.length === 1
                                    ? 'grid-cols-1 max-w-sm'
                                    : photos.length === 2
                                      ? 'grid-cols-2 max-w-xl'
                                      : 'grid-cols-2 sm:grid-cols-3'
                                }`}
                              >
                                {photos.map((src, idx) => (
                                  <button
                                    key={`${idx}-${src.slice(0, 24)}`}
                                    type="button"
                                    onClick={() =>
                                      setReportPhotoPreview({
                                        src,
                                        caption: `Foto bukti ${idx + 1}/${photos.length} · ${selectedReport.ticketNumber}`,
                                      })
                                    }
                                    className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 cursor-pointer text-left"
                                  >
                                    <img
                                      src={src}
                                      alt={`Foto Kejadian ${idx + 1}`}
                                      referrerPolicy="no-referrer"
                                      className="h-44 w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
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

                      {statusMsg && (
                        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{statusMsg}</span>
                        </div>
                      )}
                      {errorMsg && (
                        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800 flex items-center gap-2">
                          <ShieldAlert className="w-4 h-4 shrink-0" />
                          <span>{errorMsg}</span>
                        </div>
                      )}

                      {/* Permintaan Bantuan Kelurahan -> Admin Kecamatan */}
                      <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-bold text-amber-950">
                            <HandHelping className="h-4 w-4 text-amber-700" />
                            <span>Koordinasi Bantuan Admin Kecamatan</span>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              selectedReport.escalationStatus === 'Disetujui'
                                ? 'bg-emerald-700 text-white'
                                : selectedReport.escalationStatus === 'Ditolak'
                                  ? 'bg-red-700 text-white'
                                  : selectedReport.escalationStatus === 'Menunggu'
                                    ? 'bg-amber-500 text-ink-950'
                                    : 'bg-white text-slate-600 border border-slate-200'
                            }`}
                          >
                            {selectedReport.escalationStatus === 'Disetujui'
                              ? 'Disetujui Kecamatan'
                              : selectedReport.escalationStatus === 'Ditolak'
                                ? 'Ditolak Kecamatan'
                                : selectedReport.escalationStatus === 'Menunggu'
                                  ? 'Menunggu Persetujuan Kecamatan'
                                  : 'Penanganan Mandiri Kelurahan'}
                          </span>
                        </div>

                        {selectedReport.escalationReason && (
                          <p className="rounded-xl border border-amber-200 bg-white px-3 py-2 text-slate-700">
                            <strong>Alasan Kelurahan:</strong> {selectedReport.escalationReason}
                            {selectedReport.escalationRequestedBy
                              ? ` (oleh ${selectedReport.escalationRequestedBy})`
                              : ''}
                          </p>
                        )}
                        {selectedReport.escalationDecisionNote && (
                          <p className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-emerald-950">
                            <strong>Keputusan {selectedReport.escalationDecisionBy || 'Kecamatan'}:</strong>{' '}
                            {selectedReport.escalationDecisionNote}
                          </p>
                        )}

                        {!isSuperAdmin &&
                          Boolean(user.kelurahan) &&
                          !selectedReport.isSpam &&
                          !selectedReport.kasusDitutup &&
                          selectedReport.tahap !== 'Selesai' &&
                          (!selectedReport.escalationStatus ||
                            selectedReport.escalationStatus === 'Ditolak') && (
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                              <input
                                type="text"
                                maxLength={500}
                                value={escalationReason}
                                onChange={(e) => setEscalationReason(e.target.value)}
                                placeholder="Tuliskan kebutuhan bantuan personel/peralatan dari Kecamatan (min. 5 karakter)..."
                                className="flex-1 rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs focus:border-emerald-700 focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={escalationLoading || escalationReason.trim().length < 5}
                                onClick={handleRequestEscalation}
                                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-60"
                              >
                                <HandHelping className="h-3.5 w-3.5" />
                                Ajukan Bantuan Kecamatan
                              </button>
                            </div>
                          )}

                        {isSuperAdmin && selectedReport.escalationStatus === 'Menunggu' && (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={escalationDecisionNote}
                              onChange={(e) => setEscalationDecisionNote(e.target.value)}
                              placeholder="Catatan persetujuan / alasan penolakan (opsional)..."
                              className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs focus:border-emerald-700 focus:outline-none"
                            />
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={escalationLoading}
                                onClick={() => handleEscalationDecision('Disetujui')}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Setujui Bantuan Kecamatan
                              </button>
                              <button
                                type="button"
                                disabled={escalationLoading}
                                onClick={() => handleEscalationDecision('Ditolak')}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-800 hover:bg-red-100 disabled:opacity-60"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Tolak Permintaan
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Penunjukan Anggota Penanganan (Super Admin & Admin Kelurahan Scoped) */}
                      {(() => {
                        const hasAssigned =
                          Array.isArray(selectedReport.assignedUserIds) &&
                          selectedReport.assignedUserIds.length > 0;
                        const isLockedByHigherAuthority =
                          user.role === 'admin_kelurahan' &&
                          hasAssigned &&
                          Boolean(selectedReport.disposedByRole) &&
                          selectedReport.disposedByRole !== 'admin_kelurahan';
                        return (
                      <div className="space-y-3 rounded-2xl border border-emerald-200/70 bg-emerald-50/50 p-3 sm:p-4 overflow-hidden">
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="text-xs font-bold tracking-wider text-emerald-950 uppercase break-words">
                                {isSuperAdmin
                                  ? 'Disposisi Anggota'
                                  : `Disposisi Kel. ${user.kelurahan || '-'}`}
                              </h3>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                                  assignedIds.length > 0
                                    ? 'bg-emerald-700 text-white'
                                    : 'bg-white text-slate-600 border border-slate-200'
                                }`}
                              >
                                {assignedIds.length > 0
                                  ? `${assignedIds.length} dipilih`
                                  : 'Belum didisposisikan'}
                              </span>
                            </div>
                            {hasAssigned && (
                              <p className="text-[11px] font-medium text-emerald-900 break-words">
                                Petugas: {(selectedReport.assignedNames || []).join(', ')}
                                {selectedReport.assignedBy ? ` · Oleh ${selectedReport.assignedBy}` : ''}
                              </p>
                            )}
                            <p className="text-[11px] leading-snug text-slate-600 break-words">
                              {isLockedByHigherAuthority
                                ? 'Mode baca saja: disposisi ini ditetapkan oleh pihak Kecamatan/CS/Superadmin.'
                                : 'Pilih anggota yang akan ditugaskan menangani laporan ini.'}
                            </p>
                          </div>
                          {!isLockedByHigherAuthority && (
                          <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 sm:w-auto sm:justify-end">
                            {hasAssigned &&
                              !selectedReport.kasusDitutup && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowCancelDisposisi((v) => !v);
                                    setShowDisposisiPicker(false);
                                  }}
                                  disabled={cancelDisposisiSaving || (!isFullReportAdmin && !user.kelurahan)}
                                  className="min-w-0 max-w-full cursor-pointer rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-[11px] font-semibold leading-tight text-rose-800 transition-colors hover:bg-rose-100 disabled:opacity-60"
                                >
                                  {showCancelDisposisi ? 'Batal' : 'Batalkan Disposisi'}
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={() => {
                                setShowDisposisiPicker((v) => !v);
                                setShowCancelDisposisi(false);
                              }}
                              className="min-w-0 max-w-full cursor-pointer rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-[11px] font-semibold leading-tight text-emerald-900 transition-colors hover:bg-emerald-100"
                            >
                              {showDisposisiPicker ? 'Tutup Pilihan' : 'Pilih Disposisi'}
                            </button>
                            {showDisposisiPicker && (
                              <button
                                type="button"
                                onClick={handleSaveAssignment}
                                disabled={assignSaving || (!isFullReportAdmin && !user.kelurahan)}
                                className="min-w-0 max-w-full cursor-pointer rounded-xl bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold leading-tight text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
                              >
                                {assignSaving ? 'Menyimpan...' : 'Simpan Disposisi'}
                              </button>
                            )}
                          </div>
                          )}
                        </div>
                        {(() => null)()}

                        {showCancelDisposisi && (
                          <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50/90 p-3 space-y-2">
                            <p className="text-[11px] font-bold text-rose-900">
                              Konfirmasi Pembatalan Disposisi
                            </p>
                            <input
                              type="text"
                              value={cancelDisposisiReason}
                              onChange={(e) => setCancelDisposisiReason(e.target.value)}
                              maxLength={300}
                              placeholder="Alasan pembatalan (opsional, mis. alih tugas ke petugas lain)"
                              className="w-full rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-rose-400 focus:outline-none"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setShowCancelDisposisi(false);
                                  setCancelDisposisiReason('');
                                }}
                                className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                Tutup
                              </button>
                              <button
                                type="button"
                                onClick={handleCancelAssignment}
                                disabled={cancelDisposisiSaving}
                                className="cursor-pointer rounded-xl bg-rose-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                              >
                                {cancelDisposisiSaving ? 'Membatalkan...' : 'Ya, Batalkan Disposisi'}
                              </button>
                            </div>
                          </div>
                        )}

                        {selectedReport.dispositionResponses &&
                          Object.keys(selectedReport.dispositionResponses).length > 0 && (
                            <div className="mt-2 space-y-2">
                              {Object.values(selectedReport.dispositionResponses).map((resp) => {
                                const isPendingRejection =
                                  resp.status === 'Ditolak' &&
                                  (!resp.approvalStatus || resp.approvalStatus === 'Menunggu');
                                const isRejectionApproved =
                                  resp.status === 'Ditolak' && resp.approvalStatus === 'Disetujui';
                                const isRejectionDenied =
                                  resp.status === 'Ditolak' && resp.approvalStatus === 'Ditolak';
                                const canDecide =
                                  isPendingRejection &&
                                  !selectedReport.kasusDitutup &&
                                  (isFullReportAdmin ||
                                    (user.role === 'admin_kelurahan' &&
                                      Boolean(resp.isKelurahanMember) &&
                                      Boolean(user.kelurahan) &&
                                      resp.memberKelurahan === user.kelurahan));
                                return (
                                  <div
                                    key={`${resp.userId}-${resp.respondedAt}`}
                                    className={`rounded-lg border px-2.5 py-2 text-[11px] space-y-1.5 ${
                                      isPendingRejection
                                        ? 'border-amber-300 bg-amber-50 text-amber-950'
                                        : isRejectionApproved
                                          ? 'border-rose-200 bg-rose-50 text-rose-900'
                                          : isRejectionDenied
                                            ? 'border-sky-200 bg-sky-50 text-sky-900'
                                            : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                                    }`}
                                  >
                                    <div className="flex flex-wrap items-start justify-between gap-1.5">
                                      <div className="min-w-0 flex-1">
                                        <span className="font-bold">{resp.userName}</span>{' '}
                                        <span
                                          className={`inline-block rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                            isPendingRejection
                                              ? 'bg-amber-200 text-amber-950'
                                              : isRejectionApproved
                                                ? 'bg-rose-200/80 text-rose-900'
                                                : isRejectionDenied
                                                  ? 'bg-sky-200/80 text-sky-900'
                                                  : 'bg-emerald-200/80 text-emerald-900'
                                          }`}
                                        >
                                          {isPendingRejection
                                            ? 'Ajukan Tolak (Menunggu Persetujuan)'
                                            : isRejectionApproved
                                              ? 'Tolak Disetujui (Disposisi Dilepas)'
                                              : isRejectionDenied
                                                ? 'Tolak Ditolak (Tetap Ditugaskan)'
                                                : resp.status}
                                        </span>
                                        {resp.reason && (
                                          <p className="mt-0.5 text-[11px] opacity-90">
                                            {resp.status === 'Ditolak' ? 'Alasan Anggota: ' : 'Catatan: '}
                                            {resp.reason}
                                          </p>
                                        )}
                                        {resp.approvedBy && (
                                          <p className="mt-0.5 text-[10px] opacity-80">
                                            Diputuskan oleh {resp.approvedBy}
                                            {resp.approvalNote ? ` · Catatan: ${resp.approvalNote}` : ''}
                                          </p>
                                        )}
                                      </div>
                                      <span className="shrink-0 text-[10px] opacity-70">
                                        {formatDateIndo(resp.respondedAt, true)}
                                      </span>
                                    </div>

                                    {isPendingRejection && !canDecide && !selectedReport.kasusDitutup && (
                                      <p className="text-[10px] font-medium text-amber-900/90">
                                        Menunggu persetujuan Super Admin (anggota Satgas Linmas Kecamatan).
                                      </p>
                                    )}

                                    {canDecide && (
                                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 pt-1 border-t border-amber-200/80">
                                        <input
                                          type="text"
                                          maxLength={300}
                                          value={rejectDecisionNotes[resp.userId] || ''}
                                          onChange={(e) =>
                                            setRejectDecisionNotes((prev) => ({
                                              ...prev,
                                              [resp.userId]: e.target.value,
                                            }))
                                          }
                                          placeholder="Catatan keputusan (opsional)"
                                          className="flex-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] text-slate-800 focus:border-amber-500 focus:outline-none"
                                        />
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <button
                                            type="button"
                                            disabled={rejectDecisionLoadingId === resp.userId}
                                            onClick={() =>
                                              handleRejectDispositionDecision(resp.userId, 'Setujui')
                                            }
                                            className="cursor-pointer rounded-xl bg-rose-600 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-rose-700 disabled:opacity-60 whitespace-nowrap"
                                          >
                                            {rejectDecisionLoadingId === resp.userId
                                              ? '...'
                                              : 'Setujui & Lepas Disposisi'}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={rejectDecisionLoadingId === resp.userId}
                                            onClick={() =>
                                              handleRejectDispositionDecision(resp.userId, 'Tolak')
                                            }
                                            className="cursor-pointer rounded-xl bg-emerald-700 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap"
                                          >
                                            {rejectDecisionLoadingId === resp.userId
                                              ? '...'
                                              : 'Tolak (Tetap Tugas)'}
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                        {showDisposisiPicker && (
                          <div className="grid max-h-[260px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                            {usersList
                              .filter((u) => {
                                if (u.role !== 'anggota' || (u.status || 'Aktif') !== 'Aktif') return false;
                                if (!isFullReportAdmin) {
                                  return Boolean(user.kelurahan) && (u.unitTugas || u.kelurahan) === user.kelurahan;
                                }
                                return true;
                              })
                              .map((anggota) => {
                                const checked = assignedIds.includes(anggota.id);
                                const isRwMember = isLinmasRwMember(anggota);
                                const dutyBadge = !isRwMember
                                  ? resolveDutyBadgeFromStatus(anggota.dutyStatus)
                                  : null;
                                return (
                                  <label
                                    key={anggota.id}
                                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-xs transition-colors ${
                                      checked
                                        ? 'border-emerald-600 bg-white shadow-sm'
                                        : 'border-slate-200 bg-white/80 hover:border-slate-300'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setAssignedIds((prev) =>
                                            prev.includes(anggota.id) ? prev : [...prev, anggota.id]
                                          );
                                        } else {
                                          setAssignedIds((prev) =>
                                            prev.filter((id) => id !== anggota.id)
                                          );
                                        }
                                      }}
                                      className="mt-0.5 w-4 h-4 accent-emerald-800 rounded shrink-0"
                                    />
                                    <div className="min-w-0 flex-1 space-y-1">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <p className="font-bold text-slate-900 truncate">
                                          {anggota.namaLengkap}
                                        </p>
                                        {isRwMember && (
                                          <span className="rounded-full bg-sky-100 border border-sky-200 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-900">
                                            Linmas RW {anggota.rw || '-'}
                                          </span>
                                        )}
                                      </div>
                                      {isRwMember ? (
                                        <p className="text-[11px] font-semibold text-sky-700">
                                          Linmas RW {anggota.rw || '-'} · Kel.{' '}
                                          {anggota.kelurahan || anggota.unitTugas || '-'}
                                        </p>
                                      ) : (
                                        dutyBadge && (
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            <DutyStatusBadge
                                              variant={dutyBadge.variant}
                                              label={dutyBadge.label}
                                              sublabel={dutyBadge.sublabel}
                                              code={dutyBadge.code}
                                              title={dutyBadge.title}
                                              surface="light"
                                              size="sm"
                                            />
                                            {dutyBadge.sublabel && (
                                              <span className="truncate font-mono text-[10px] text-slate-500">
                                                {dutyBadge.sublabel}
                                              </span>
                                            )}
                                          </div>
                                        )
                                      )}
                                    </div>
                                  </label>
                                );
                              })}
                          </div>
                        )}
                      </div>
                        );
                      })()}

                      {/* Dispatch Action Form */}
                      {user.role === 'admin_kelurahan' &&
                      Boolean(selectedReport.disposedByRole) &&
                      selectedReport.disposedByRole !== 'admin_kelurahan' ? (
                        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-950">
                          <p className="font-bold">Tahapan Laporan Terkunci (Mode Baca)</p>
                          <p className="mt-1 text-[11px] leading-relaxed text-amber-900/90">
                            Laporan ini didisposisikan oleh pihak Kecamatan/CS/Superadmin sehingga pembaruan tahapan hanya dapat dilakukan oleh petugas penerima disposisi atau pihak Kecamatan/CS/Superadmin.
                          </p>
                        </div>
                      ) : (
                      <form
                        onSubmit={handleReportUpdate}
                        className="space-y-3.5 rounded-2xl border border-slate-200 bg-slate-50 p-4"
                      >
                        <h3 className="text-xs font-bold tracking-wider text-slate-700 uppercase">
                          Disposisi &amp; Pembaruan Tahapan
                        </h3>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <select
                            value={nextTahap}
                            onChange={(e) => setNextTahap(e.target.value as TahapLaporan)}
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
                          <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-100">
                            <Camera className="h-4 w-4" />
                            {fotoUrl ? 'Foto Terlampir (Ganti)' : 'Lampirkan Foto Tindak Lanjut'}
                            <input
                              type="file"
                              accept="image/*"
                              onChange={async (e) => {
                                const f = e.target.files?.[0];
                                if (f) setFotoUrl(await compressImageFile(f));
                              }}
                              className="hidden"
                            />
                          </label>
                        </div>
                        <textarea
                          required
                          rows={3}
                          value={catatan}
                          onChange={(e) => setCatatan(e.target.value)}
                          placeholder="Tuliskan tanggapan resmi, disposisi regu piket, atau catatan hasil verifikasi..."
                          className="field"
                        />
                        <div className="flex flex-wrap items-center gap-3">
                          <button
                            type="submit"
                            className="cursor-pointer rounded-xl bg-ink-950 px-5 py-2.5 text-xs font-semibold text-white transition-all hover:bg-ink-800"
                          >
                            Simpan Pembaruan Laporan
                          </button>
                        </div>
                      </form>
                      )}

                      {/* Timeline History */}
                      <div className="space-y-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Log Penanganan ({selectedReport.progressHistory.length})
                        </h3>
                        <div className="max-h-[210px] space-y-2 overflow-y-auto pr-1">
                          {selectedReport.progressHistory
                            .slice()
                            .reverse()
                            .map((item) => (
                              <div
                                key={item.id}
                                className="p-3 rounded-xl border border-slate-200 bg-white text-xs space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2 font-semibold">
                                  <span className="text-emerald-900">{item.tahap}</span>
                                  <span className="font-mono text-slate-500 tabular-nums">
                                    {formatDateIndo(item.timestamp, true)}
                                  </span>
                                </div>
                                <p className="text-slate-700">{item.catatan}</p>
                                <p className="text-slate-500">Oleh: {item.updatedBy}</p>
                              </div>
                            ))}
                        </div>
                      </div>

                      {/* Ulasan Pelapor & Balasan Super Admin Hingga Kasus Ditutup */}
                      <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                                Ulasan Pelapor
                              </h3>
                              <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700">
                                {selectedReport.reviews?.length || 0} ulasan
                              </span>
                              {selectedReport.kasusDitutup && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                                  <Lock className="w-2.5 h-2.5" />
                                  Ditutup
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {showReviewsPanel
                                ? 'Komunikasi ulasan antara pelapor dan Super Admin.'
                                : 'Klik Lihat Ulasan untuk membuka daftar ulasan & balasan.'}
                            </p>
                          </div>
                          <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2 sm:shrink-0">
                            <button
                              type="button"
                              onClick={() => setShowReviewsPanel((v) => !v)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer"
                            >
                              {showReviewsPanel ? 'Tutup Ulasan' : 'Lihat Ulasan'}
                            </button>
                            {!selectedReport.kasusDitutup && isSuperAdmin && (
                              <button
                                type="button"
                                disabled={reviewReplyLoading}
                                onClick={handleCloseCaseDirect}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition-colors cursor-pointer"
                              >
                                <Lock className="w-3 h-3" />
                                Tutup Kasus
                              </button>
                            )}
                          </div>
                        </div>

                        {showReviewsPanel && (
                          <div className="space-y-3 pt-1">
                            {(!selectedReport.reviews || selectedReport.reviews.length === 0) ? (
                              <p className="text-xs text-slate-500 bg-white p-3 rounded-xl border border-slate-200">
                                Belum ada ulasan dari pelapor untuk laporan ini.
                              </p>
                            ) : (
                              <div className="max-h-[250px] space-y-2 overflow-y-auto pr-1">
                                {selectedReport.reviews.map((rev) => {
                                  const isAdminRev = rev.authorRole === 'super_admin';
                                  return (
                                    <div
                                      key={rev.id}
                                      className={`p-3 rounded-xl border text-xs space-y-1 ${
                                        isAdminRev
                                          ? 'bg-emerald-50/80 border-emerald-200'
                                          : 'bg-white border-slate-200'
                                      }`}
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="font-bold text-slate-900">
                                          {rev.authorName}{' '}
                                          <span className="font-normal text-slate-500">
                                            ({isAdminRev ? 'Super Admin' : 'Pelapor'})
                                          </span>
                                        </span>
                                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                          {formatDateIndo(rev.createdAt, true)}
                                        </span>
                                      </div>
                                      {typeof rev.rating === 'number' && (
                                        <div className="flex items-center gap-1 text-amber-500">
                                          {Array.from({ length: 5 }, (_, i) => (
                                            <Star
                                              key={i}
                                              className={`w-3 h-3 ${
                                                i < rev.rating! ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                                              }`}
                                            />
                                          ))}
                                          <span className="text-[11px] font-mono font-bold text-slate-700 ml-1">
                                            {rev.rating}/5
                                          </span>
                                        </div>
                                      )}
                                      <p className="text-slate-700 leading-relaxed">{rev.komentar}</p>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {selectedReport.kasusDitutup ? (
                              <div className="p-3 rounded-xl bg-slate-900 text-slate-100 text-xs flex items-center gap-2">
                                <Lock className="w-4 h-4 text-emerald-400 shrink-0" />
                                <span>
                                  Kasus ditutup oleh{' '}
                                  <strong>{selectedReport.kasusDitutupOleh || 'Super Admin'}</strong>
                                  {selectedReport.kasusDitutupAt
                                    ? ` pada ${formatDateIndo(selectedReport.kasusDitutupAt, true)}`
                                    : ''}
                                  .
                                </span>
                              </div>
                            ) : (
                              isSuperAdmin && (
                                <div className="space-y-2 pt-1">
                                  <textarea
                                    rows={2}
                                    value={reviewReplyText}
                                    onChange={(e) => setReviewReplyText(e.target.value)}
                                    placeholder="Tulis balasan Super Admin atas ulasan pelapor..."
                                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:border-emerald-700"
                                  />
                                  <div className="flex flex-wrap items-center gap-2">
                                    <button
                                      type="button"
                                      disabled={reviewReplyLoading || reviewReplyText.trim().length < 3}
                                      onClick={() => handleSendReviewReply(false)}
                                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 rounded-xl transition-colors cursor-pointer"
                                    >
                                      <Send className="w-3.5 h-3.5" />
                                      Balas Ulasan
                                    </button>
                                    <button
                                      type="button"
                                      disabled={reviewReplyLoading || reviewReplyText.trim().length < 3}
                                      onClick={() => handleSendReviewReply(true)}
                                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-950 hover:bg-slate-800 disabled:opacity-50 rounded-xl transition-colors cursor-pointer"
                                    >
                                      <Lock className="w-3.5 h-3.5" />
                                      Balas &amp; Tutup Kasus
                                    </button>
                                  </div>
                                </div>
                              )
                            )}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Tab laporan kegiatan anggota */}
          {activeTab === 'kegiatan' && (
            <div className="space-y-4">
              <div className="bg-slate-900 text-slate-200 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span>
                  {isSuperAdmin
                    ? 'Super Admin dapat memantau, menyunting, menghapus, dan mencetak rekap laporan kegiatan seluruh anggota Satgas Linmas Kecamatan & Satlinmas 4 Kelurahan.'
                    : `Admin Kelurahan ${user.kelurahan} memantau, menyunting, menghapus, dan mencetak rekap laporan kegiatan khusus anggota Satlinmas Kel. ${user.kelurahan}.`}
                </span>
                <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2 sm:shrink-0">
                  <button
                    type="button"
                    onClick={() => setBulkDeleteTarget('activities')}
                    className="inline-flex max-w-full items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-red-100 bg-red-900/70 hover:bg-red-800 border border-red-700/60 rounded-xl transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Hapus Massal</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintRecapType('kegiatan')}
                    className="inline-flex max-w-full items-center gap-2 px-4 py-2 text-xs font-semibold text-left text-white bg-emerald-700 hover:bg-emerald-600 rounded-xl transition-colors cursor-pointer"
                  >
                    <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-words">
                      {isSuperAdmin
                        ? 'Cetak Rekap Kegiatan (Kec. & Kel.)'
                        : `Cetak Rekap Kel. ${user.kelurahan}`}
                    </span>
                  </button>
                </div>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-3xl p-4 flex flex-col md:flex-row md:items-center gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={actSearch}
                    onChange={(e) => setActSearch(e.target.value)}
                    placeholder="Cari judul kegiatan, nama anggota, atau lokasi..."
                    className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isSuperAdmin ? (
                    <select
                      value={actFilterUnit}
                      onChange={(e) => setActFilterUnit(e.target.value)}
                      className="px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-white"
                    >
                      <option value="Semua">Semua Satuan</option>
                      <option value="Satgas Linmas Kecamatan">Satgas Linmas Kecamatan</option>
                      <option value="Satlinmas Kelurahan">Semua Satlinmas Kelurahan</option>
                      {KELURAHAN_LIST.map((k) => (
                        <option key={k} value={k}>
                          Satlinmas Kel. {k}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700">
                      Satlinmas Kel. {user.kelurahan}
                    </span>
                  )}
                  <select
                    value={actFilterJenis}
                    onChange={(e) => setActFilterJenis(e.target.value)}
                    className="px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-white"
                  >
                    <option value="Semua">Semua Jenis Kegiatan</option>
                    {jenisKegiatanOptions.map((j) => (
                      <option key={j} value={j}>
                        {j}
                      </option>
                    ))}
                  </select>
                  <select
                    value={actFilterStatus}
                    onChange={(e) => setActFilterStatus(e.target.value)}
                    className="px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-white"
                  >
                    <option value="Semua">Semua Status</option>
                    <option value="Menunggu Pantauan">Menunggu Pantauan</option>
                    <option value="Terpantau">Terpantau</option>
                  </select>
                </div>
              </div>

              {filteredActivities.length > 0 && (() => {
                const waitingList = filteredActivities.filter(
                  (a) => a.statusPantauan !== 'Terpantau'
                );
                const waitingIds = waitingList.map((a) => a.id);
                const allWaitingSelected =
                  waitingIds.length > 0 && waitingIds.every((id) => selectedActIds.includes(id));
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 shadow-xs">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={allWaitingSelected}
                        disabled={waitingIds.length === 0 || actBulkSaving}
                        onChange={() => {
                          setSelectedActIds(allWaitingSelected ? [] : waitingIds);
                        }}
                        className="h-4 w-4 rounded border-slate-300 accent-emerald-700"
                      />
                      <span>
                        Pilih Semua Belum Terpantau ({waitingIds.length})
                      </span>
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedActIds.length > 0 && (
                        <button
                          type="button"
                          disabled={actBulkSaving}
                          onClick={() => void handleBulkReviewActivities(false)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Tandai Terpantau ({selectedActIds.length})
                        </button>
                      )}
                      {waitingIds.length > 0 && (
                        <button
                          type="button"
                          disabled={actBulkSaving}
                          onClick={() => void handleBulkReviewActivities(true)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Tandai Terpantau Semua
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div className="xl:col-span-5 bg-white border border-slate-200/80 rounded-3xl p-3.5 space-y-2.5 max-h-[720px] overflow-y-auto">
                  {filteredActivities.length === 0 ? (
                    <div className="py-9 text-center text-xs text-slate-500">
                      Belum ada laporan kegiatan anggota yang sesuai filter.
                    </div>
                  ) : (
                    filteredActivities.map((act) => {
                      const active = selectedActivity?.id === act.id;
                      const isSelected = selectedActIds.includes(act.id);
                      const unitText =
                        act.unitTugas === 'Satgas Linmas Kecamatan'
                          ? 'Satgas Linmas Kec.'
                          : `Satlinmas Kel. ${act.unitTugas}`;
                      return (
                        <div
                          key={act.id}
                          onClick={() => {
                            setSelectedActivity(act);
                            setActAdminNote(act.catatanAdmin || '');
                            setActReviewMsg('');
                          }}
                          className={`flex w-full items-start gap-2.5 text-left p-4 rounded-xl border transition-all cursor-pointer ${
                            active
                              ? 'border-emerald-700 bg-emerald-50/70 shadow-xs'
                              : isSelected
                                ? 'border-emerald-400 bg-emerald-50/35'
                                : 'border-slate-200 bg-slate-50/60 hover:bg-white hover:border-slate-300'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={act.statusPantauan === 'Terpantau'}
                            aria-label={`Pilih laporan ${act.judul}`}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() => {
                              setSelectedActIds((prev) =>
                                prev.includes(act.id)
                                  ? prev.filter((id) => id !== act.id)
                                  : [...prev, act.id]
                              );
                            }}
                            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-emerald-700"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-emerald-900">{unitText}</span>
                              <span
                                className={`font-bold ${
                                  act.statusPantauan === 'Terpantau'
                                    ? 'text-emerald-700'
                                    : 'text-amber-700'
                                }`}
                              >
                                {act.statusPantauan}
                              </span>
                            </div>
                            <p className="font-display font-bold text-sm text-slate-900 mt-1 line-clamp-2">
                              {act.judul}
                            </p>
                            <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1.5">
                              <span>{act.namaAnggota}</span>
                              <span className="font-mono tabular-nums">
                                {act.jenisKegiatan === 'Lainnya' && act.jenisLainnya
                                  ? act.jenisLainnya
                                  : act.jenisKegiatan}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="xl:col-span-7 bg-white border border-slate-200/80 rounded-3xl p-6 space-y-5">
                  {!selectedActivity ? (
                    <div className="py-20 text-center text-sm text-slate-500">
                      Pilih salah satu laporan kegiatan di sebelah kiri untuk memantau detail foto, lokasi, dan catatan anggota Linmas.
                    </div>
                  ) : (
                    <>
                      <div className="pb-4 border-b border-slate-200 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2 text-slate-500">
                            <span className="font-bold text-emerald-900">
                              {selectedActivity.unitTugas === 'Satgas Linmas Kecamatan'
                                ? 'Satgas Linmas Kecamatan Mandalajati'
                                : `Satlinmas Kel. ${selectedActivity.unitTugas}`}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatDateIndo(selectedActivity.createdAt, true)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`font-bold ${
                                selectedActivity.statusPantauan === 'Terpantau'
                                  ? 'text-emerald-800'
                                  : 'text-amber-700'
                              }`}
                            >
                              {selectedActivity.statusPantauan}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setPrintAnggotaFilter(selectedActivity.namaAnggota);
                                setPrintRecapType('kegiatan');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              Print Milik Anggota
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditActivityModal(selectedActivity)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteActivity(selectedActivity)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Hapus
                            </button>
                          </div>
                        </div>
                        <h2 className="font-display text-xl font-extrabold text-slate-900">
                          {selectedActivity.judul}
                        </h2>
                        <p className="text-xs text-slate-600">
                          Personel Pelaksana: <strong>{selectedActivity.namaAnggota}</strong>
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                          <p className="text-slate-500 font-semibold mb-0.5">Jenis Kegiatan</p>
                          <p className="font-semibold text-slate-900">
                            {selectedActivity.jenisKegiatan}
                            {selectedActivity.jenisKegiatan === 'Lainnya' &&
                            selectedActivity.jenisLainnya
                              ? ` (${selectedActivity.jenisLainnya})`
                              : ''}
                          </p>
                        </div>
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                          <p className="text-slate-500 font-semibold mb-0.5 flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> Lokasi Kegiatan
                          </p>
                          <p className="font-semibold text-slate-900">{selectedActivity.lokasi}</p>
                        </div>
                      </div>

                      <div>
                        <p className="text-xs font-semibold text-slate-500 mb-1.5">
                          Deskripsi Kegiatan
                        </p>
                        {selectedActivity.deskripsi ? (
                          <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-200">
                            {selectedActivity.deskripsi}
                          </p>
                        ) : (
                          <p className="text-xs text-slate-500 italic bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                            Tidak ada deskripsi tambahan yang disertakan.
                          </p>
                        )}
                      </div>

                      <div>
                        <p className="text-xs font-semibold text-slate-500 mb-1.5">Foto Kegiatan</p>
                        {(() => {
                          const photos =
                            Array.isArray(selectedActivity.fotoUrls) &&
                            selectedActivity.fotoUrls.length > 0
                              ? selectedActivity.fotoUrls
                              : selectedActivity.fotoUrl
                                ? [selectedActivity.fotoUrl]
                                : [];
                          if (photos.length === 0) {
                            return (
                              <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 px-4 py-3 rounded-xl border border-slate-200">
                                <ImageIcon className="w-4 h-4 text-slate-400" />
                                <span>Data arsip awal tanpa lampiran foto.</span>
                              </div>
                            );
                          }
                          if (photos.length === 1) {
                            return (
                              <img
                                src={photos[0]}
                                alt={selectedActivity.judul}
                                referrerPolicy="no-referrer"
                                className="w-full max-h-72 object-cover rounded-xl border border-slate-200"
width={640} height={400} />
                            );
                          }
                          return (
                            <div className="space-y-1.5">
                              <p className="text-[11px] font-semibold text-emerald-800">
                                {photos.length} Foto Dokumentasi Kegiatan
                              </p>
                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                {photos.map((src, idx) => (
                                  <img
                                    key={`${selectedActivity.id}-adm-p-${idx}`}
                                    src={src}
                                    alt={`${selectedActivity.judul} (${idx + 1})`}
                                    referrerPolicy="no-referrer"
                                    className="h-36 w-full object-cover rounded-xl border border-slate-200"
width={640} height={400} />
                                ))}
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                      <form
                        onSubmit={handleReviewActivity}
                        className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                            Pantauan &amp; Catatan Super Admin
                          </h3>
                          {selectedActivity.dipantauOleh && (
                            <span className="text-[11px] text-emerald-800 font-medium">
                              Dipantau oleh {selectedActivity.dipantauOleh}
                            </span>
                          )}
                        </div>
                        <textarea
                          rows={2}
                          value={actAdminNote}
                          onChange={(e) => setActAdminNote(e.target.value)}
                          placeholder="Tambahkan arahan atau catatan pemantauan untuk anggota (opsional)..."
                          className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm bg-white"
                        />
                        {actReviewMsg && (
                          <p className="text-xs font-semibold text-emerald-800">{actReviewMsg}</p>
                        )}
                        <button
                          type="submit"
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-xl transition-colors cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {selectedActivity.statusPantauan === 'Terpantau'
                            ? 'Perbarui Catatan Pantauan'
                            : 'Tandai Terpantau'}
                        </button>
                      </form>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Tab penugasan dan absensi acara */}
          {activeTab === 'acara' && (
            <Suspense fallback={<LazyPanelFallback label="Memuat panel penugasan acara..." />}>
              <AdminEventDutyPanel
                usersList={usersList}
                isSuperAdmin={isSuperAdmin}
                onEventsChanged={fetchUsers}
              />
            </Suspense>
          )}

          {/* Tab monitoring absensi anggota */}
          {activeTab === 'absensi' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200/80 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Pantauan Absensi, Biometrik Wajah &amp; WFH P3K
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isSuperAdmin
                      ? 'Rekap kehadiran, skor verifikasi wajah AI, bukti foto selfie, dan pengaturan threshold untuk Satgas & 4 Kelurahan.'
                      : `Rekap kehadiran, skor verifikasi wajah AI, dan bukti selfie anggota Satlinmas Kelurahan ${user.kelurahan || 'Belum Ditetapkan'}.`}
                  </p>
                </div>
                <div className="flex max-w-full min-w-0 flex-wrap items-center gap-3 sm:shrink-0">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono tabular-nums">
                    <span className="text-emerald-800 font-bold">
                      Bertugas: {attendanceRecords.filter((a) => a.status === 'Bertugas').length}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="text-teal-700 font-bold">
                      Wajah: {attendanceRecords.filter((a) => (a.metode_absen || (a.faceVerified ? 'wajah' : 'manual')) === 'wajah').length}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="text-red-700 font-bold">
                      Telat: {attendanceRecords.filter((a) => a.ketepatan === 'Telat').length}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={
                      attendanceRecords.filter((a) => a.status === 'Selesai' || Boolean(a.waktuKeluar))
                        .length === 0
                    }
                    onClick={async () => {
                      const completedCount = attendanceRecords.filter(
                        (a) => a.status === 'Selesai' || Boolean(a.waktuKeluar)
                      ).length;
                      const activeCount = attendanceRecords.length - completedCount;
                      const scopeText = isSuperAdmin
                        ? 'seluruh unit (Kecamatan & 4 Kelurahan)'
                        : `Kelurahan ${user.kelurahan || 'Belum Ditetapkan'}`;
                      const ok = await confirmAction({
                        title: 'Reset Log Absensi Selesai?',
                        message: `Tindakan ini akan menghapus permanen ${completedCount} log absensi yang sudah selesai piket pada ${scopeText}. ${activeCount} log dengan status Bertugas tetap dipertahankan. Data yang dihapus tidak dapat dipulihkan.`,
                        confirmLabel: 'Ya, Reset Absensi Selesai',
                        cancelLabel: 'Batal',
                        variant: 'danger',
                      });
                      if (!ok) return;
                      setErrorMsg('');
                      setStatusMsg('');
                      try {
                        const res = await apiFetch<{
                          ok: boolean;
                          deletedCount: number;
                          deletedIds?: string[];
                        }>('/api/attendance/reset', { method: 'POST' });
                        if (Array.isArray(res.deletedIds) && res.deletedIds.length > 0) {
                          const delSet = new Set(res.deletedIds);
                          setAttendanceRecords((prev) => prev.filter((a) => !delSet.has(a.id)));
                        } else {
                          setAttendanceRecords((prev) =>
                            prev.filter((a) => a.status !== 'Selesai' && !a.waktuKeluar)
                          );
                        }
                        setStatusMsg(
                          `Berhasil mereset ${res.deletedCount} log absensi yang sudah selesai piket.`
                        );
                      } catch (err) {
                        setErrorMsg((err as Error).message || 'Gagal mereset log absensi selesai.');
                      }
                    }}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset Absensi Selesai
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintRecapType('absensi')}
                    className="inline-flex max-w-full items-center gap-2 px-4 py-2 text-xs font-semibold text-left text-white bg-emerald-800 hover:bg-emerald-900 rounded-xl transition-colors cursor-pointer"
                  >
                    <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-words">
                      {isSuperAdmin
                        ? 'Cetak Rekap Absensi (Kec. & Kel.)'
                        : `Cetak Rekap Kel. ${user.kelurahan || 'Belum Ditetapkan'}`}
                    </span>
                  </button>
                </div>
              </div>

              {/* Navigasi Terpadu Pantauan Semua Absensi & Kegiatan */}
              <div className="grid grid-cols-1 gap-2 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-sm sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setAbsensiView('piket')}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-all ${
                    absensiView === 'piket'
                      ? 'bg-emerald-800 text-white shadow-sm'
                      : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>Absensi Piket</span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                      absensiView === 'piket'
                        ? 'bg-white/20 text-mint-200'
                        : 'bg-emerald-100 text-emerald-900'
                    }`}
                  >
                    {attendanceRecords.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setAbsensiView('acara')}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-all ${
                    absensiView === 'acara'
                      ? 'bg-emerald-800 text-white shadow-sm'
                      : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>Acara / Acara Besar</span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                      absensiView === 'acara'
                        ? 'bg-white/20 text-mint-200'
                        : 'bg-sky-100 text-sky-900'
                    }`}
                  >
                    GPS
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('kegiatan')}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 transition-all hover:bg-slate-100"
                >
                  <span>Kegiatan Anggota</span>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 font-mono text-[10px] text-amber-900">
                    {activities.length}
                  </span>
                </button>
              </div>

              {absensiView === 'acara' ? (
                <Suspense fallback={<LazyPanelFallback label="Memuat absensi acara besar..." />}>
                  <AdminEventDutyPanel
                    usersList={usersList}
                    isSuperAdmin={isSuperAdmin}
                    onEventsChanged={fetchUsers}
                  />
                </Suspense>
              ) : (
                <>
              {/* Panel Kontrol Kebijakan Metode Absensi (Wajib Wajah / Wajib Manual / Keduanya) & Threshold AI */}
              <AdminFaceSettingsPanel
                isSuperAdmin={isSuperAdmin}
                externalSettings={faceSettings}
                onUpdated={(next) => setFaceSettings(next)}
              />

              <div className="bg-white border border-slate-200/80 rounded-3xl p-4 flex flex-col gap-3">
                <div className="flex flex-col md:flex-row md:items-center gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={attSearch}
                      onChange={(e) => setAttSearch(e.target.value)}
                      placeholder="Cari nama anggota, unit tugas, catatan, atau keterangan WFH..."
                      className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {isSuperAdmin ? (
                      <select
                        value={attFilterUnit}
                        onChange={(e) => setAttFilterUnit(e.target.value)}
                        className="px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-white"
                      >
                        <option value="Semua">Semua Satuan (Kecamatan &amp; Kel.)</option>
                        <option value="Satgas Linmas Kecamatan">Satgas Linmas Kecamatan</option>
                        <option value="Kelurahan">Semua Linmas Kelurahan</option>
                        {KELURAHAN_LIST.map((k) => (
                          <option key={k} value={k}>
                            Kel. {k}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700">
                        Satlinmas Kel. {user.kelurahan || 'Belum Ditetapkan'}
                      </span>
                    )}
                    <select
                      value={attFilterShift}
                      onChange={(e) => setAttFilterShift(e.target.value)}
                      className="px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-white"
                    >
                      <option value="Semua">Semua Shift</option>
                      <option value="Pagi">Shift Pagi</option>
                      <option value="Malam">Shift Malam</option>
                      <option value="Non Shift">Non Shift</option>
                    </select>
                    <select
                      value={attFilterKetepatan}
                      onChange={(e) => setAttFilterKetepatan(e.target.value)}
                      className="px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-white"
                    >
                      <option value="Semua">Semua Ketepatan</option>
                      <option value="Tepat Waktu">Tepat Waktu</option>
                      <option value="Telat">Telat</option>
                    </select>
                    <select
                      value={attFilterMethod}
                      onChange={(e) =>
                        setAttFilterMethod(
                          e.target.value as 'Semua' | 'wajah' | 'manual' | 'wfh' | 'mencurigakan'
                        )
                      }
                      className="px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-white"
                    >
                      <option value="Semua">Semua Metode</option>
                      <option value="wajah">Verifikasi Wajah</option>
                      <option value="manual">Absen Manual</option>
                      <option value="wfh">WFH Khusus P3K</option>
                      <option value="mencurigakan">Mencurigakan / Perlu Tinjau</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-3xl overflow-hidden">
                {filteredAttendance.length === 0 ? (
                  <div className="py-9 text-center text-xs text-slate-500">
                    Tidak ada catatan absensi anggota yang sesuai filter.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[820px]">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          <th className="py-3 px-4">Bukti Selfie</th>
                          <th className="py-3 px-4">Pegawai &amp; Waktu</th>
                          <th className="py-3 px-4">Metode &amp; Status</th>
                          <th className="py-3 px-4 text-center">Kemiripan</th>
                          <th className="py-3 px-4 text-center">Liveness</th>
                          <th className="py-3 px-4 text-center">Anti-Spoof</th>
                          <th className="py-3 px-4 text-right">Ketepatan &amp; Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-xs">
                        {filteredAttendance.map((rec) => {
                          const unit = rec.unitTugas || rec.kelurahan || 'Satgas Linmas Kecamatan';
                          const ketepatan = rec.ketepatan || 'Tepat Waktu';
                          const isLate = ketepatan === 'Telat';
                          const method = rec.metode_absen || (rec.faceVerified ? 'wajah' : 'manual');
                          const photoSrc = rec.foto_bukti || rec.fotoUrl;
                          const suspicious = isSuspiciousAttendance(rec);
                          return (
                            <tr
                              key={rec.id}
                              className={suspicious ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50/70'}
                            >
                              <td className="py-3.5 px-4 align-top">
                                {photoSrc ? (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewAttendance(rec)}
                                    title="Klik untuk memperbesar foto selfie bukti"
                                    className="group relative block w-12 h-12 rounded-xl overflow-hidden border border-slate-300 hover:border-emerald-600 transition-all cursor-pointer shrink-0"
                                  >
                                    <img
                                      src={photoSrc}
                                      alt={`Foto absensi ${rec.namaAnggota}`}
                                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
width={640} height={400} />
                                    <span className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/35 flex items-center justify-center transition-colors">
                                      <Maximize2 className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100" />
                                    </span>
                                  </button>
                                ) : (
                                  <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
                                    <Camera className="w-4 h-4" />
                                  </div>
                                )}
                              </td>

                              <td className="py-3.5 px-4 align-top">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-bold text-slate-900">{rec.namaAnggota}</span>
                                    <span aria-hidden="true" className="text-slate-300">·</span>
                                    <span className="font-semibold text-emerald-800">
                                      {unit === 'Satgas Linmas Kecamatan'
                                        ? 'Satgas Linmas Kec.'
                                        : `Kel. ${unit}`}
                                    </span>
                                  </div>
                                  <p className="text-[11px] font-mono text-slate-600 tabular-nums">
                                    {rec.shift} ({rec.jamShift}) · Masuk: {formatDateIndo(rec.waktuMasuk, true)}
                                    {rec.jamMasukWib ? ` (${rec.jamMasukWib} WIB)` : ''}
                                  </p>
                                  {rec.waktuKeluar && (
                                    <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                                      Selesai: {formatDateIndo(rec.waktuKeluar, true)}
                                    </p>
                                  )}
                                  {rec.isWfh && rec.wfhKeterangan && (
                                    <p className="text-[11px] text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg px-2 py-1 mt-1">
                                      <span className="font-bold">WFH P3K:</span> {rec.wfhKeterangan}
                                      {Array.isArray(rec.wfhTanggalList) && rec.wfhTanggalList.length > 0 && (
                                        <span className="mt-0.5 block font-mono text-[10px] font-semibold text-indigo-700">
                                          Tgl: {rec.wfhTanggalList.map((d) => formatDateIndo(d)).join(', ')}
                                        </span>
                                      )}
                                    </p>
                                  )}
                                  {rec.isDinasLuar &&
                                    (rec.dinasLuarTanggalMulai ||
                                      rec.dinasLuarTanggalSelesai ||
                                      rec.dinasLuarJamMulai ||
                                      rec.dinasLuarJamSelesai) && (
                                      <p className="text-[10.5px] font-mono font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-lg px-2 py-1 mt-1">
                                        Dinas Luar:{' '}
                                        {rec.dinasLuarTanggalMulai
                                          ? rec.dinasLuarTanggalSelesai
                                            ? `${formatDateIndo(rec.dinasLuarTanggalMulai)} – ${formatDateIndo(rec.dinasLuarTanggalSelesai)}`
                                            : formatDateIndo(rec.dinasLuarTanggalMulai)
                                          : formatDateIndo(rec.tanggal)}
                                        {rec.dinasLuarJamMulai
                                          ? ` · ${rec.dinasLuarJamMulai}${rec.dinasLuarJamSelesai ? `–${rec.dinasLuarJamSelesai}` : ''} WIB`
                                          : ''}
                                      </p>
                                    )}
                                  {rec.catatan && (
                                    <p className="text-[11px] text-slate-600">{rec.catatan}</p>
                                  )}
                                </div>
                              </td>

                              <td className="py-3.5 px-4 align-top">
                                <div className="flex flex-col items-start gap-1.5">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                                      method === 'wajah'
                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                        : 'bg-slate-100 text-slate-700 border-slate-300'
                                    }`}
                                  >
                                    {method === 'wajah' ? (
                                      <>
                                        <ScanFace className="w-3 h-3" />
                                        Wajah AI
                                      </>
                                    ) : (
                                      <>
                                        <Camera className="w-3 h-3" />
                                        Manual
                                      </>
                                    )}
                                  </span>
                                  {rec.metode_absen_pulang === 'wajah' && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                                      <ScanFace className="w-3 h-3" />
                                      Pulang Wajah
                                      {typeof rec.skor_kemiripan_pulang === 'number'
                                        ? ` · ${Math.round(rec.skor_kemiripan_pulang)}%`
                                        : ''}
                                    </span>
                                  )}
                                  {rec.isWfh && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                                      <Home className="w-3 h-3" />
                                      WFH P3K
                                    </span>
                                  )}
                                  {suspicious && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                      <AlertTriangle className="w-3 h-3" />
                                      Perlu Tinjau
                                    </span>
                                  )}
                                  <span
                                    className={`text-[11px] font-semibold ${
                                      rec.status === 'Bertugas' ? 'text-emerald-800' : 'text-slate-500'
                                    }`}
                                  >
                                    {rec.status}
                                  </span>
                                </div>
                              </td>

                              <td className="py-3.5 px-4 text-center align-top font-mono tabular-nums">
                                {typeof rec.skor_kemiripan === 'number' ? (
                                  <span className="inline-block px-2 py-1 rounded-lg font-bold bg-emerald-50 text-emerald-900 border border-emerald-200">
                                    {rec.skor_kemiripan}%
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>

                              <td className="py-3.5 px-4 text-center align-top font-mono tabular-nums">
                                {typeof rec.skor_liveness === 'number' ? (
                                  <span className="inline-block px-2 py-1 rounded-lg font-bold bg-sky-50 text-sky-900 border border-sky-200">
                                    {rec.skor_liveness}%
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>

                              <td className="py-3.5 px-4 text-center align-top font-mono tabular-nums">
                                {typeof rec.skor_antispoof === 'number' ? (
                                  <span className="inline-block px-2 py-1 rounded-lg font-bold bg-teal-50 text-teal-900 border border-teal-200">
                                    {rec.skor_antispoof}%
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>

                              <td className="py-3.5 px-4 text-right align-top">
                                <div className="flex flex-col items-end gap-1.5">
                                  <span
                                    className={`text-[11px] font-extrabold px-2.5 py-1 rounded-lg border whitespace-nowrap ${
                                      ketepatan === 'Mandiri'
                                        ? 'bg-sky-50 text-sky-800 border-sky-200'
                                        : isLate
                                          ? 'bg-red-50 text-red-800 border-red-200'
                                          : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                    }`}
                                  >
                                    {ketepatan === 'Mandiri'
                                      ? rec.isDinasLuar
                                        ? 'Dinas Luar · Mandiri'
                                        : 'WFH · Mandiri'
                                      : isLate && rec.telatMenit
                                        ? `Telat (${rec.telatMenit} mnt)`
                                        : ketepatan}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPrintAnggotaFilter(rec.namaAnggota);
                                      setPrintRecapType('absensi');
                                    }}
                                    title={`Print absensi ${rec.namaAnggota}`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                                  >
                                    <Printer className="w-3 h-3" />
                                    Print
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
                </>
              )}
            </div>
          )}

          {/* Tab kelola jadwal piket */}
          {activeTab === 'jadwal' && (
            <Suspense fallback={<LazyPanelFallback label="Memuat jadwal piket..." />}>
              <ScheduleManagerPanel user={user} />
            </Suspense>
          )}

          {/* TAB: MENU IZIN ANGGOTA (Sakit / Cuti / Lainnya) */}
          {activeTab === 'izin' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200/80 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Pantauan &amp; Persetujuan Izin Anggota
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pengajuan Izin Sakit, Izin Cuti, dan Izin Lainnya dari Anggota Satgas Linmas
                    Kecamatan &amp; Satlinmas Kelurahan.
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-mono tabular-nums shrink-0">
                  <span className="text-amber-700 font-bold">
                    Menunggu: {leaves.filter((l) => l.status === 'Menunggu Persetujuan').length}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-emerald-800 font-bold">
                    Disetujui: {leaves.filter((l) => l.status === 'Disetujui').length}
                  </span>
                </div>
              </div>

              {leaveMsg && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{leaveMsg}</span>
                </div>
              )}

              <div className="bg-white border border-slate-200/80 rounded-3xl p-4 flex flex-col md:flex-row md:items-center gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={leaveSearch}
                    onChange={(e) => setLeaveSearch(e.target.value)}
                    placeholder="Cari nama anggota, satuan, atau keterangan izin..."
                    className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isSuperAdmin && (
                    <select
                      value={leaveFilterUnit}
                      onChange={(e) => setLeaveFilterUnit(e.target.value)}
                      className="px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-white"
                    >
                      <option value="Semua">Semua Satuan</option>
                      <option value="Satgas Linmas Kecamatan">Satgas Linmas Kecamatan</option>
                      <option value="Kelurahan">Semua Satlinmas Kelurahan</option>
                      {KELURAHAN_LIST.map((k) => (
                        <option key={k} value={k}>
                          Kel. {k}
                        </option>
                      ))}
                    </select>
                  )}
                  <select
                    value={leaveFilterJenis}
                    onChange={(e) => setLeaveFilterJenis(e.target.value)}
                    className="px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-white"
                  >
                    <option value="Semua">Semua Jenis Izin</option>
                    {JENIS_IZIN_LIST.map((j) => (
                      <option key={j} value={j}>
                        {j}
                      </option>
                    ))}
                  </select>
                  <select
                    value={leaveFilterStatus}
                    onChange={(e) => setLeaveFilterStatus(e.target.value)}
                    className="px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-white"
                  >
                    <option value="Semua">Semua Status</option>
                    <option value="Menunggu Persetujuan">Menunggu Persetujuan</option>
                    <option value="Disetujui">Disetujui</option>
                    <option value="Ditolak">Ditolak</option>
                  </select>
                </div>
              </div>

              <div className="space-y-3">
                {filteredLeaves.length === 0 ? (
                  <div className="bg-white border border-slate-200/80 rounded-3xl py-9 text-center text-xs text-slate-500">
                    Tidak ada pengajuan izin anggota yang sesuai filter.
                  </div>
                ) : (
                  filteredLeaves.map((lv) => {
                    const unitLabel =
                      lv.unitTugas === 'Satgas Linmas Kecamatan'
                        ? 'Satgas Linmas Kecamatan'
                        : `Satlinmas Kel. ${lv.unitTugas}`;
                    const statusClass =
                      lv.status === 'Disetujui'
                        ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                        : lv.status === 'Ditolak'
                          ? 'bg-red-50 text-red-800 border-red-200'
                          : 'bg-amber-50 text-amber-900 border-amber-200';
                    return (
                      <div
                        key={lv.id}
                        className="bg-white border border-slate-200/80 rounded-3xl p-5 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-bold text-slate-900">{lv.namaAnggota}</span>
                              <span aria-hidden="true" className="text-slate-400">·</span>
                              <span className="font-semibold text-emerald-800">{unitLabel}</span>
                              <span aria-hidden="true" className="text-slate-400">·</span>
                              <span className="font-mono text-slate-500 tabular-nums">
                                {lv.tanggalMulai} s/d {lv.tanggalSelesai}
                              </span>
                            </div>
                            <h3 className="font-display text-base font-bold text-slate-900">
                              {lv.jenisIzin}
                              {lv.jenisIzin === 'Izin Lainnya' && lv.jenisLainnya
                                ? `: ${lv.jenisLainnya}`
                                : ''}
                            </h3>
                          </div>

                          <span
                            className={`text-xs font-bold px-2.5 py-1 rounded-lg border shrink-0 ${statusClass}`}
                          >
                            {lv.status}
                          </span>
                        </div>

                        <p className="text-xs text-slate-700 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                          {lv.keterangan}
                        </p>

                        {lv.fotoUrl && (
                          <img
                            src={lv.fotoUrl}
                            alt={`Lampiran izin ${lv.namaAnggota}`}
                            referrerPolicy="no-referrer"
                            className="max-h-52 rounded-xl border border-slate-200 object-cover"
width={640} height={400} />
                        )}

                        {lv.catatanAdmin && (
                          <p className="text-xs text-emerald-950 bg-emerald-50 p-3 rounded-xl border border-emerald-200">
                            <strong>Catatan {lv.diprosesOleh || 'Admin'}:</strong> {lv.catatanAdmin}
                          </p>
                        )}

                        {isSuperAdmin &&
                        lv.unitTugas !== 'Satgas Linmas Kecamatan' &&
                        KELURAHAN_LIST.includes(lv.unitTugas as Kelurahan) ? (
                          <div className="pt-1">
                            <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                              <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                              <span>
                                Mode Pantau (Read-Only): Keputusan izin diproses oleh Admin
                                Kelurahan {lv.unitTugas}.
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                            <input
                              type="text"
                              value={leaveNotes[lv.id] ?? lv.catatanAdmin ?? ''}
                              onChange={(e) =>
                                setLeaveNotes((prev) => ({ ...prev, [lv.id]: e.target.value }))
                              }
                              placeholder="Catatan keputusan Admin (opsional)..."
                              className="flex-1 px-3.5 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:border-emerald-700"
                            />
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleLeaveDecision(lv.id, 'Disetujui')}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-xl transition-colors cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Setujui
                              </button>
                              <button
                                type="button"
                                onClick={() => handleLeaveDecision(lv.id, 'Ditolak')}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl transition-colors cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Tolak
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Tab live agent admin chat */}
          {activeTab === 'chat' && isSuperAdmin && (
            <div
              className={
                liveChatFullscreen
                  ? 'fixed inset-0 z-[95] flex h-[100dvh] w-full flex-col bg-[#f4f7f5] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]'
                  : 'w-full min-w-0 space-y-2'
              }
            >
              {/* Bar Kontrol: Pisahkan Scroll Chat vs Scroll Web + Mode Layar Penuh */}
              <div
                className={`flex min-w-0 items-center justify-between gap-1.5 border border-slate-200/85 bg-white/95 px-2 py-1.5 sm:gap-2 sm:px-3 ${
                  liveChatFullscreen
                    ? 'shrink-0 border-x-0 border-t-0 shadow-xs'
                    : 'rounded-2xl shadow-xs'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  {!liveChatFullscreen ? (
                    <div
                      role="group"
                      aria-label="Mode gulir halaman atau chat pengaduan"
                      className="inline-flex shrink-0 items-center rounded-full border border-slate-200/90 bg-slate-100/90 p-0.5"
                    >
                      <button
                        type="button"
                        onClick={() => switchLiveChatScrollMode('chat')}
                        className={`inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl px-2 py-1 text-[10px] font-bold transition-all sm:gap-1.5 sm:px-2.5 sm:text-[11px] ${
                          liveChatScrollMode === 'chat'
                            ? 'bg-emerald-800 text-white shadow-xs'
                            : 'text-slate-600 hover:text-ink-950'
                        }`}
                      >
                        <MessageSquare className="h-3 w-3 shrink-0" />
                        <span>Scroll Chat</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => switchLiveChatScrollMode('web')}
                        className={`inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl px-2 py-1 text-[10px] font-bold transition-all sm:gap-1.5 sm:px-2.5 sm:text-[11px] ${
                          liveChatScrollMode === 'web'
                            ? 'bg-ink-950 text-mint-300 shadow-xs'
                            : 'text-slate-600 hover:text-ink-950'
                        }`}
                      >
                        <ArrowUpDown className="h-3 w-3 shrink-0" />
                        <span>Scroll Web</span>
                      </button>
                    </div>
                  ) : (
                    <div className="inline-flex min-w-0 items-center gap-2 text-xs font-extrabold text-ink-950">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-800 text-mint-300">
                        <MessageSquare className="h-3.5 w-3.5" />
                      </span>
                      <span className="truncate">
                        <span className="sm:hidden">Live Chat</span>
                        <span className="hidden sm:inline">
                          Layanan Pengaduan Langsung: Layar Penuh
                        </span>
                      </span>
                    </div>
                  )}

                  {!liveChatFullscreen && (
                    <span className="hidden text-[11px] font-medium text-slate-500 xl:inline">
                      {liveChatScrollMode === 'chat'
                        ? 'Gulir di dalam kotak khusus untuk chat; gunakan Scroll Web untuk menggulir halaman.'
                        : 'Scroll chat dikunci. Geser di mana saja untuk menggulir halaman website.'}
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                  {!liveChatFullscreen && (
                    <button
                      type="button"
                      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-bold text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900 sm:px-2.5 sm:text-[11px]"
                      title="Gulir halaman web ke paling atas"
                    >
                      <ArrowUp className="h-3 w-3 shrink-0" />
                      <span className="hidden sm:inline">Atas Web</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (!liveChatFullscreen && liveChatScrollMode !== 'chat') {
                        switchLiveChatScrollMode('chat');
                      }
                      setLiveChatFullscreen((v) => !v);
                    }}
                    className={`inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-bold transition-colors sm:gap-1.5 sm:px-3 sm:text-[11px] ${
                      liveChatFullscreen
                        ? 'border-ink-950 bg-ink-950 text-mint-300 hover:bg-emerald-950'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:border-emerald-400 hover:bg-emerald-100'
                    }`}
                    title={
                      liveChatFullscreen
                        ? 'Keluar mode layar penuh (Esc)'
                        : 'Perbesar layanan pengaduan penuh 1 layar'
                    }
                  >
                    {liveChatFullscreen ? (
                      <>
                        <Minimize2 className="h-3 w-3 shrink-0" />
                        <span className="sm:hidden">Tutup</span>
                        <span className="hidden sm:inline">Keluar Penuh</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="h-3 w-3 shrink-0" />
                        <span className="sm:hidden">Penuh</span>
                        <span className="hidden sm:inline">Layar Penuh</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div
                className={`flex w-full min-w-0 overflow-hidden bg-white transition-colors ${
                  liveChatFullscreen
                    ? 'min-h-0 flex-1 rounded-none border-0 shadow-none'
                    : `h-[calc(100dvh-8.25rem)] min-h-[420px] rounded-2xl border sm:h-[calc(100dvh-8.75rem)] sm:rounded-3xl lg:h-[calc(100dvh-7.5rem)] lg:min-h-[540px] ${
                        liveChatScrollMode === 'web'
                          ? 'border-emerald-400/70 ring-2 ring-emerald-500/15'
                          : 'border-slate-200/80'
                      }`
                }`}
              >
              <div
                className={`w-full shrink-0 border-slate-200 flex-col lg:w-[300px] lg:border-r xl:w-[330px] ${
                  mobileChatOpen && activeChatSession ? 'hidden lg:flex' : 'flex'
                }`}
              >
                <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-display text-xs font-extrabold text-slate-900 truncate">
                      Layanan Langsung Warga
                    </h2>
                    <p className="text-[10px] text-slate-500 truncate">
                      Status:{' '}
                      <strong className={presence.adminOnline ? 'text-emerald-800' : 'text-amber-700'}>
                        {presence.statusLabel}
                      </strong>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={togglingPresence}
                      onClick={handleToggleStandby}
                      className={`cursor-pointer rounded-lg px-2 py-1 text-[10px] font-bold transition-colors disabled:opacity-60 ${
                        presence.adminOnline
                          ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                          : 'bg-emerald-700 text-white hover:bg-emerald-800'
                      }`}
                    >
                      {presence.adminOnline ? 'Siaga' : 'Online'}
                    </button>
                    {presence.mode && presence.mode !== 'auto' && (
                      <button
                        type="button"
                        disabled={togglingPresence}
                        onClick={() => handleSetPresenceMode('auto')}
                        className="cursor-pointer rounded-lg border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                      >
                        Auto
                      </button>
                    )}
                  </div>
                </div>

                <div className="px-2.5 py-2 border-b border-slate-200 bg-white flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setChatView('masuk');
                      setMobileChatOpen(false);
                    }}
                    className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                      chatView === 'masuk'
                        ? 'bg-emerald-800 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <Inbox className="w-3.5 h-3.5" />
                    Masuk ({activeChatSessions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChatView('arsip');
                      setMobileChatOpen(false);
                    }}
                    className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                      chatView === 'arsip'
                        ? 'bg-emerald-800 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <Archive className="w-3.5 h-3.5" />
                    Arsip ({archivedChatSessions.length})
                  </button>
                </div>

                <div
                  ref={liveChatListContainerRef}
                  className={`chat-scroll min-h-0 flex-1 divide-y divide-slate-200 ${
                    liveChatFullscreen || liveChatScrollMode === 'chat'
                      ? 'overflow-y-auto overscroll-contain'
                      : 'overflow-y-hidden touch-pan-y'
                  }`}
                >
                  {displayedChatSessions.length === 0 ? (
                    <p className="p-6 text-xs text-slate-500 text-center">
                      {chatView === 'arsip'
                        ? 'Belum ada percakapan yang ditutup di Arsip Chat.'
                        : 'Belum ada pesan Layanan Pengaduan Langsung dari warga.'}
                    </p>
                  ) : (
                    displayedChatSessions.map((sess) => {
                      const isClosed = sess.status === 'ditutup';
                      const isAccepted = sess.status === 'aktif';
                      return (
                        <div
                          key={sess.sessionId}
                          onClick={() => {
                            setActiveChatSession(sess.sessionId);
                            setMobileChatOpen(true);
                          }}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setActiveChatSession(sess.sessionId);
                              setMobileChatOpen(true);
                            }
                          }}
                          className={`w-full text-left p-3 hover:bg-slate-50 transition-colors cursor-pointer ${
                            activeChatSession === sess.sessionId ? 'bg-emerald-50/70' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-xs text-slate-900 truncate">
                              <span>{sess.wargaName}</span>
                              <span
                                className={`ml-1.5 inline-block rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                                  sess.targetType === 'kelurahan' && sess.targetKelurahan
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {sess.targetType === 'kelurahan' && sess.targetKelurahan
                                  ? `Kel. ${sess.targetKelurahan}`
                                  : 'Kecamatan'}
                              </span>
                            </span>
                            {!isClosed && sess.unreadByAdmin > 0 && (
                              <span className="text-[10px] font-bold text-amber-700 font-mono tabular-nums shrink-0">
                                {sess.unreadByAdmin} baru
                              </span>
                            )}
                          </div>
                          {sess.wargaEmail && (
                            <p className="text-[10px] font-mono text-emerald-800 truncate">
                              {sess.wargaEmail}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {sess.lastMessageText}
                          </p>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                                isClosed
                                  ? 'bg-slate-200 text-slate-700'
                                  : isAccepted
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {isClosed ? 'Ditutup' : isAccepted ? 'Aktif' : 'Menunggu'}
                            </span>
                            <div className="flex items-center gap-1">
                              {!isClosed && !isAccepted && (
                                <button
                                  type="button"
                                  disabled={acceptingChatId === sess.sessionId}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleAcceptChat(sess);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  {acceptingChatId === sess.sessionId ? '...' : 'Terima'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteChat(sess);
                                }}
                                title="Hapus chat"
                                aria-label="Hapus chat"
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                Hapus
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div
                className={`min-w-0 flex-1 flex-col ${
                  mobileChatOpen && activeChatSession ? 'flex' : 'hidden lg:flex'
                }`}
              >
                {!activeChatSession || !selectedChatSession ? (
                  <div className="flex-1 flex items-center justify-center text-xs text-slate-500 p-6 text-center">
                    {chatView === 'arsip'
                      ? 'Pilih percakapan yang telah ditutup di sebelah kiri untuk melihat riwayat arsip.'
                      : 'Pilih sesi percakapan warga di sebelah kiri untuk membalas.'}
                  </div>
                ) : (
                  <>
                    <div className="flex w-full min-w-0 shrink-0 flex-col gap-2 border-b border-slate-200 bg-white px-3 py-2 sm:px-3.5 sm:py-2.5 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex min-w-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setMobileChatOpen(false)}
                          aria-label="Kembali ke daftar chat warga"
                          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 lg:hidden"
                        >
                          <ArrowLeft className="h-4 w-4" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="font-display max-w-full truncate text-xs font-bold text-slate-900 sm:text-sm">
                              {selectedChatSession.wargaName}
                            </h3>
                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                                selectedChatSession.status === 'ditutup'
                                  ? 'bg-slate-200 text-slate-700'
                                  : selectedChatSession.status === 'aktif'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {selectedChatSession.status === 'ditutup'
                                ? 'Ditutup'
                                : selectedChatSession.status === 'aktif'
                                  ? `Aktif${selectedChatSession.acceptedBy ? ` · ${selectedChatSession.acceptedBy}` : ''}`
                                  : 'Menunggu'}
                            </span>
                            {getChatHandlerBadgeLabel(selectedChatSession) && (
                              <span
                                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold ring-1 ${
                                  isChatSessionLockedForUser(selectedChatSession, user)
                                    ? 'bg-amber-100 text-amber-900 ring-amber-300'
                                    : 'bg-indigo-100 text-indigo-900 ring-indigo-200'
                                }`}
                              >
                                {isChatSessionLockedForUser(selectedChatSession, user) && (
                                  <Lock className="w-2.5 h-2.5 shrink-0" />
                                )}
                                Ditangani: {getChatHandlerBadgeLabel(selectedChatSession)}
                              </span>
                            )}
                          </div>
                          {selectedChatSession.wargaEmail && (
                            <p className="truncate font-mono text-[10px] text-emerald-800">
                              {selectedChatSession.wargaEmail}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="chat-scroll flex w-full min-w-0 items-center gap-1.5 overflow-x-auto pb-0.5 lg:w-auto lg:shrink-0 lg:flex-wrap lg:overflow-visible lg:pb-0">
                        {!isChatSessionLockedForUser(selectedChatSession, user) &&
                          selectedChatSession.status !== 'ditutup' &&
                          selectedChatSession.status !== 'aktif' && (
                            <button
                              type="button"
                              disabled={acceptingChatId === selectedChatSession.sessionId}
                              onClick={() => handleAcceptChat(selectedChatSession)}
                              className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                              {acceptingChatId === selectedChatSession.sessionId ? '...' : 'Terima'}
                            </button>
                          )}
                        {!isChatSessionLockedForUser(selectedChatSession, user) &&
                          selectedChatSession.status !== 'ditutup' && (
                            <button
                              type="button"
                              onClick={() => setShowTransferChatModal(true)}
                              title="Alihkan percakapan ini ke CS, Admin Kecamatan, atau Admin Kelurahan lain"
                              className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1 text-[10px] font-bold text-indigo-900 hover:bg-indigo-100"
                            >
                              <ArrowRightLeft className="w-3 h-3 shrink-0" />
                              <span>Alihkan Chat</span>
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={openFollowUpModal}
                          title="Kirim Follow Up laporan ini ke Admin Kelurahan terkait & naikkan ke urutan paling atas"
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-amber-700 bg-amber-600 px-2.5 py-1 text-[10px] font-extrabold text-white transition-colors hover:bg-amber-700"
                        >
                          <ArrowUp className="w-3 h-3 shrink-0" />
                          <span>Follow Up</span>
                        </button>
                        <button
                          type="button"
                          onClick={openConvertChatModal}
                          title="Konversi percakapan ini menjadi tiket laporan resmi"
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1 text-[10px] font-bold text-sky-900 hover:bg-sky-100"
                        >
                          <FilePlus2 className="w-3 h-3 shrink-0" />
                          <span>Jadikan Tiket</span>
                        </button>
                        {!isChatSessionLockedForUser(selectedChatSession, user) &&
                          selectedChatSession.status !== 'ditutup' && (
                            <button
                              type="button"
                              onClick={() => setConfirmCloseChat(selectedChatSession)}
                              className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-900 hover:bg-amber-100"
                            >
                              <XCircle className="w-3 h-3 shrink-0" />
                              Akhiri
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteChat(selectedChatSession)}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[10px] font-bold text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="w-3 h-3 shrink-0" />
                          Hapus
                        </button>
                      </div>
                    </div>

                    <div
                      ref={chatMessagesContainerRef}
                      className={`chat-scroll min-h-0 flex-1 p-3.5 space-y-2.5 bg-slate-50 ${
                        liveChatFullscreen || liveChatScrollMode === 'chat'
                          ? 'overflow-y-auto overscroll-contain'
                          : 'overflow-y-hidden touch-pan-y'
                      }`}
                    >
                      {chatMessages.map((m) => (
                        <div
                          key={m.id}
                          className={`flex flex-col ${
                            m.senderRole === 'admin' ? 'items-end' : 'items-start'
                          }`}
                        >
                          <span className="text-[10px] text-slate-500 mb-0.5">
                            {m.senderName} ·{' '}
                            <span className="font-mono tabular-nums">
                              {new Date(m.timestamp).toLocaleTimeString('id-ID', {
                                timeZone: 'Asia/Jakarta',
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: false,
                              })}
                            </span>
                          </span>
                          <div
                            className={`max-w-[85%] sm:max-w-[78%] px-3.5 py-2 rounded-2xl text-xs sm:text-sm break-words space-y-2 ${
                              m.senderRole === 'admin'
                                ? 'bg-emerald-800 text-white'
                                : 'bg-white border border-slate-200 text-slate-900'
                            }`}
                          >
                            {m.imageUrl && (
                              <button
                                type="button"
                                onClick={() => setChatLightboxImage(m.imageUrl || null)}
                                className="block overflow-hidden rounded-xl border border-black/10 cursor-pointer"
                                title="Perbesar foto"
                              >
                                <img
                                  src={m.imageUrl}
                                  alt="Foto lampiran chat"
                                  className="max-h-48 w-full object-cover"
width={640} height={400} />
                              </button>
                            )}
                            {m.text && <p className="whitespace-pre-line">{m.text}</p>}
                          </div>
                          <button
                            type="button"
                            disabled={deletingChatMsgId === m.id}
                            onClick={() => void handleDeleteLiveChatMessage(m.id)}
                            title="Hapus pesan ini"
                            className="mt-0.5 inline-flex cursor-pointer items-center gap-0.5 rounded px-1 py-0.5 text-[10px] text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                          >
                            <Trash2 className="h-2.5 w-2.5" />
                            {deletingChatMsgId === m.id ? 'Menghapus...' : 'Hapus'}
                          </button>
                        </div>
                      ))}
                      {wargaTyping && selectedChatSession.status !== 'ditutup' && (
                        <p className="text-xs font-medium text-emerald-800">
                          Warga sedang mengetik...
                        </p>
                      )}
                    </div>

                    {chatError && (
                      <div className="mx-4 mt-3 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
                        <ShieldAlert className="h-4 w-4 shrink-0" />
                        <span>{chatError}</span>
                      </div>
                    )}

                    {selectedChatSession.status === 'ditutup' ? (
                      <div className="p-4 border-t border-slate-200 bg-slate-100 flex items-center justify-center gap-2 text-xs font-semibold text-slate-700">
                        <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                        <span>
                          Percakapan ini telah ditutup oleh Admin
                          {selectedChatSession.closedBy ? ` (${selectedChatSession.closedBy})` : ''} dan tersimpan di Arsip Chat.
                        </span>
                      </div>
                    ) : isChatSessionLockedForUser(selectedChatSession, user) ? (
                      <ChatLockBanner session={selectedChatSession} />
                    ) : (
                      <>
                        {chatPendingImage && (
                          <div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/75 p-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={chatPendingImage}
                                alt="Pratinjau foto balasan"
                                className="h-11 w-11 rounded-lg object-cover border border-emerald-300 shrink-0"
width={44} height={44} />
                              <span className="truncate text-xs font-semibold text-emerald-900">
                                Foto lampiran siap dikirim
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setChatPendingImage('')}
                              aria-label="Hapus foto lampiran"
                              className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-red-600 cursor-pointer"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        )}

                        <div className="border-t border-slate-200 bg-white px-2.5 pt-2 sm:px-4 sm:pt-2.5">
                          <LiveChatQuickReplies
                            canManage={isSuperAdmin}
                            onSelect={(text) => setChatInput((prev) => (prev ? `${prev} ${text}` : text))}
                          />
                        </div>
                        <form
                          onSubmit={handleSendAdminChat}
                          className="flex items-center gap-2 bg-white px-2.5 pt-1 pb-2.5 sm:gap-2.5 sm:px-4 sm:pb-3.5"
                        >
                          <input
                            ref={chatFileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleSelectAdminChatPhoto}
                            className="hidden"
                          />
                          <button
                            type="button"
                            disabled={chatCompressing || sendingChat}
                            onClick={() => chatFileInputRef.current?.click()}
                            title="Kirim foto lampiran"
                            aria-label="Kirim foto lampiran"
                            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-emerald-800 hover:border-emerald-400 hover:bg-emerald-50 cursor-pointer disabled:opacity-50"
                          >
                            <ImageIcon className="w-4 h-4" />
                          </button>
                          <input
                            type="text"
                            value={chatInput}
                            onChange={(e) => handleAdminTyping(e.target.value)}
                            placeholder={
                              chatPendingImage
                                ? 'Keterangan foto (opsional)...'
                                : 'Ketik balasan...'
                            }
                            className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2 text-base focus:border-emerald-700 focus:outline-none sm:px-4 sm:py-2.5 sm:text-sm"
                          />
                          <button
                            type="submit"
                            disabled={(!chatInput.trim() && !chatPendingImage) || sendingChat || chatCompressing}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-800 px-3 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer sm:px-4"
                          >
                            <Send className="w-4 h-4 shrink-0" />
                            <span>{sendingChat ? 'Kirim...' : 'Balas'}</span>
                          </button>
                        </form>
                      </>
                    )}

                    {chatLightboxImage && (
                      <ModalPortal>
                        <div
                          onClick={() => setChatLightboxImage(null)}
                          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
                          role="dialog"
                          aria-label="Pratinjau foto chat"
                        >
                          <button
                            type="button"
                            onClick={() => setChatLightboxImage(null)}
                            aria-label="Tutup pratinjau foto"
                            className="absolute top-4 right-4 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                          >
                            <X className="h-5 w-5" />
                          </button>
                          <img
                            src={chatLightboxImage}
                            alt="Foto lampiran chat"
                            onClick={(e) => e.stopPropagation()}
                            className="max-h-[85vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
                          />
                        </div>
                      </ModalPortal>
                    )}
                  </>
                )}
              </div>
              </div>
            </div>
          )}

          {/* Tab manajemen akun dan database */}
          {activeTab === 'akun' && canManageUsers && (
            <div className="space-y-5">
              {isSuperAdmin && dbStatus && (
                <div className="bg-white border border-slate-200/80 rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center shrink-0">
                      <Database className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <h3 className="font-display font-bold text-sm text-slate-900">
                          Database Aktif: {dbStatus.label}
                        </h3>
                        <span className="max-w-full break-all px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          {dbStatus.location}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Data tersimpan otomatis:{' '}
                        <strong className="text-slate-700">{dbStatus.tables.users || 0}</strong> akun ·{' '}
                        <strong className="text-slate-700">{dbStatus.tables.reports || 0}</strong> laporan ·{' '}
                        <strong className="text-slate-700">{dbStatus.tables.attendance || 0}</strong> absensi ·{' '}
                        <strong className="text-slate-700">{dbStatus.tables.activityReports || 0}</strong> kegiatan ·{' '}
                        <strong className="text-slate-700">{dbStatus.tables.posts || 0}</strong> postingan
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-stretch sm:items-end gap-1.5 shrink-0">
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <button
                        type="button"
                        onClick={handleExportSql}
                        disabled={exportingSql}
                        className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-xl transition-colors cursor-pointer shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {exportingSql ? 'Menyiapkan .SQL...' : 'Backup .SQL'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadJsonBackup()}
                        disabled={exportingJsonBackup}
                        className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-emerald-950 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 disabled:opacity-60 rounded-xl transition-colors cursor-pointer shrink-0"
                      >
                        <Database className="w-3.5 h-3.5 text-emerald-700" />
                        {exportingJsonBackup ? 'Menyiapkan .JSON...' : 'Backup .JSON (Aman)'}
                      </button>
                    </div>
                    {exportSqlFeedback && (
                      <p
                        className={`text-[11px] font-semibold ${
                          exportSqlFeedback.type === 'ok' ? 'text-emerald-800' : 'text-red-700'
                        }`}
                      >
                        {exportSqlFeedback.text}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Log Audit Aktivitas Admin */}
              <div className="bg-white border border-slate-200/80 rounded-3xl p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 text-slate-800 flex items-center justify-center shrink-0">
                      <History className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-sm text-slate-900">
                        Log Audit Aktivitas Admin ({filteredAuditLogs.length})
                      </h3>
                      <p className="text-xs text-slate-500">
                        Riwayat otomatis perubahan laporan, konversi chat, izin anggota, darurat, dan pencadangan data.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 sm:w-52">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={auditSearch}
                        onChange={(e) => setAuditSearch(e.target.value)}
                        placeholder="Cari log audit..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs font-medium text-slate-800 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void fetchAuditLogs()}
                      disabled={auditLogsLoading}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${auditLogsLoading ? 'animate-spin' : ''}`} />
                      <span className="hidden sm:inline">Segarkan</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { key: 'Semua', label: 'Semua' },
                      { key: 'laporan', label: 'Laporan' },
                      { key: 'chat', label: 'Chat' },
                      { key: 'akun', label: 'Akun' },
                      { key: 'izin', label: 'Izin' },
                      { key: 'darurat', label: 'Darurat' },
                      { key: 'sistem', label: 'Sistem' },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setAuditCategoryFilter(cat.key)}
                      className={`cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        auditCategoryFilter === cat.key
                          ? 'bg-ink-950 text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {filteredAuditLogs.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
                    {auditLogsLoading
                      ? 'Memuat catatan audit...'
                      : 'Belum ada catatan aktivitas admin untuk filter ini.'}
                  </div>
                ) : (
                  <>
                    {/* Mobile Cards */}
                    <div className="space-y-2 md:hidden max-h-80 overflow-y-auto pr-0.5">
                      {filteredAuditLogs.slice(0, 40).map((log) => (
                        <div
                          key={log.id}
                          className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 space-y-1 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-900">
                              {log.category}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500">
                              {formatDateIndo(log.createdAt, true)}
                            </span>
                          </div>
                          <p className="font-bold text-slate-900 break-words">{log.action}</p>
                          <p className="text-[11px] text-slate-600 break-words">{log.details}</p>
                          <p className="text-[10.5px] font-medium text-slate-500">
                            Oleh: <strong className="text-slate-700">{log.actorName}</strong>
                            {log.targetLabel ? ` · ${log.targetLabel}` : ''}
                          </p>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden md:block max-h-80 overflow-auto rounded-2xl border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 bg-slate-50 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                          <tr>
                            <th className="px-3.5 py-2.5">Waktu WIB</th>
                            <th className="px-3.5 py-2.5">Pelaku</th>
                            <th className="px-3.5 py-2.5">Kategori</th>
                            <th className="px-3.5 py-2.5">Aktivitas &amp; Detail</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredAuditLogs.slice(0, 60).map((log) => (
                            <tr key={log.id} className="hover:bg-slate-50/80">
                              <td className="px-3.5 py-2.5 font-mono text-[11px] whitespace-nowrap text-slate-500">
                                {formatDateIndo(log.createdAt, true)}
                              </td>
                              <td className="px-3.5 py-2.5">
                                <p className="font-semibold text-slate-900">{log.actorName}</p>
                                {log.targetLabel && (
                                  <p className="text-[10px] font-mono text-slate-500">{log.targetLabel}</p>
                                )}
                              </td>
                              <td className="px-3.5 py-2.5">
                                <span className="inline-flex rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                                  {log.category}
                                </span>
                              </td>
                              <td className="px-3.5 py-2.5 max-w-md">
                                <p className="font-semibold text-slate-900">{log.action}</p>
                                <p className="text-[11px] text-slate-600 break-words">{log.details}</p>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>

              {isSuperAdmin && (
                <div className="bg-white border border-slate-200/80 rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div>
                    <h3 className="font-display font-bold text-sm text-slate-900">
                      Ekspor Data Akun (Anggota, Warga &amp; Admin Kelurahan)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Unduh rekap data akun sesuai kategori peran dalam format PDF resmi atau CSV Excel.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={userRoleFilter}
                      onChange={(e) =>
                        setUserRoleFilter(
                          e.target.value as 'Semua' | 'anggota' | 'pelapor' | 'admin_kelurahan' | 'cs'
                        )
                      }
                      aria-label="Filter Peran Ekspor Akun"
                      className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
                    >
                      <option value="Semua">Semua Akun ({usersList.length})</option>
                      <option value="anggota">Anggota Linmas ({usersList.filter((u) => u.role === 'anggota').length})</option>
                      <option value="pelapor">Warga / Pelapor ({usersList.filter((u) => u.role === 'pelapor').length})</option>
                      <option value="admin_kelurahan">Admin Kelurahan ({usersList.filter((u) => u.role === 'admin_kelurahan').length})</option>
                      <option value="cs">Customer Service / CS ({usersList.filter((u) => u.role === 'cs').length})</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleExportUsersCsv}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Unduh CSV
                    </button>
                    <button
                      type="button"
                      onClick={handleExportUsersPdf}
                      disabled={exportingUsersPdf}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-ink-950 hover:bg-ink-800 disabled:opacity-60 rounded-xl cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-mint-300" />
                      {exportingUsersPdf ? 'Menyiapkan PDF...' : 'Unduh PDF'}
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              <div className="xl:col-span-12 bg-white border border-slate-200/80 rounded-3xl overflow-hidden">
                <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display font-bold text-sm text-slate-900">
                      {isSuperAdmin
                        ? 'Direktori Akun Pengguna & Personel'
                        : `Direktori Akun Anggota Kel. ${user.kelurahan || 'Belum Ditetapkan'}`}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {isSuperAdmin
                        ? 'Kelola peran Admin Kelurahan, Anggota Kecamatan/Kelurahan, dan Warga.'
                        : `Tambah, edit, atau hapus akun Anggota Satlinmas wilayah Kelurahan ${user.kelurahan || 'Belum Ditetapkan'}.`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={startCreateUser}
                    disabled={!isSuperAdmin && !user.kelurahan}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-950 hover:bg-slate-800 disabled:opacity-50 rounded-xl cursor-pointer shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {isSuperAdmin ? 'Tambah Akun Personel' : 'Tambah Anggota'}
                  </button>
                </div>

                <div className="p-3 border-b border-slate-200 bg-slate-50">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Cari nama, username, unit tugas, atau kelurahan..."
                      className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                </div>

                <div className="divide-y divide-slate-200 max-h-[540px] overflow-y-auto">
                  {filteredUsers.map((u) => {
                    const sessionCount = u.activeSessionCount ?? 0;
                    return (
                      <div
                        key={u.id}
                        className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          userMode === 'edit' && editingUser?.id === u.id ? 'bg-emerald-50/50' : ''
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {u.avatarUrl ? (
                            <img
                              src={u.avatarUrl}
                              alt={u.namaLengkap}
                              className="w-10 h-10 rounded-full object-cover border border-slate-300 shrink-0"
width={40} height={40} />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 shrink-0">
                              <UserCog className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-bold text-slate-900 truncate">
                                {u.namaLengkap}
                              </p>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${
                                  (u.status || 'Aktif') === 'Aktif'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : u.status === 'Ditangguhkan'
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : 'bg-red-50 text-red-800 border-red-200'
                                }`}
                              >
                                {u.status || 'Aktif'}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${
                                  sessionCount > 0
                                    ? 'bg-sky-50 text-sky-800 border-sky-200'
                                    : 'bg-slate-100 text-slate-500 border-slate-200'
                                }`}
                              >
                                {sessionCount} sesi aktif
                              </span>
                              {u.role === 'anggota' && (
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${
                                    (u.faceSampleCount ?? 0) > 0 || u.faceRegistered
                                      ? 'bg-teal-50 text-teal-800 border-teal-200'
                                      : 'bg-slate-100 text-slate-500 border-slate-200'
                                  }`}
                                >
                                  <ScanFace className="w-3 h-3" />
                                  {(u.faceSampleCount ?? 0) > 0
                                    ? `Terdaftar - ${u.faceSampleCount} sampel`
                                    : u.faceRegistered
                                      ? 'Terdaftar - 1 sampel'
                                      : 'Belum Daftar'}
                                </span>
                              )}
                              {u.role === 'anggota' && u.allowFaceReenroll && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-amber-50 text-amber-800 border border-amber-300">
                                  Izin Ubah Wajah Aktif
                                </span>
                              )}
                              {isSuperAdmin && u.role === 'anggota' && u.faceSampleUrl && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewFaceRefUser(u)}
                                  title="Tinjau foto acuan wajah yang didaftarkan pegawai ini"
                                  className="inline-flex cursor-pointer items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 transition-colors"
                                >
                                  <Eye className="w-3 h-3" />
                                  Foto Wajah
                                </button>
                              )}
                              {u.role === 'anggota' && u.isP3k && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                                  <Home className="w-3 h-3" />
                                  P3K · WFH
                                </span>
                              )}
                              {u.role === 'anggota' && !isLinmasRwMember(u) && u.dutyStatus && (() => {
                                const badge = resolveDutyBadgeFromStatus(u.dutyStatus);
                                return (
                                  <DutyStatusBadge
                                    variant={badge.variant}
                                    label={badge.label}
                                    sublabel={badge.sublabel}
                                    code={badge.code}
                                    title={badge.title}
                                    surface="light"
                                    size="sm"
                                  />
                                );
                              })()}
                            </div>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              <span className="font-mono">@{u.username}</span> ·{' '}
                              {u.role === 'anggota' && isLinmasRwMember(u) ? (
                                <span className="font-bold text-sky-800">
                                  Linmas RW {u.rw || '-'} (Kel. {u.kelurahan || u.unitTugas || '-'})
                                </span>
                              ) : (
                                <>
                                  {ROLE_LABELS[u.role]}
                                  {u.role === 'anggota' && u.unitTugas
                                    ? ` (${u.unitTugas})`
                                    : u.kelurahan
                                      ? ` (Kel. ${u.kelurahan})`
                                      : ''}
                                </>
                              )}
                            </p>
                          </div>
                        </div>
                        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-1.5 sm:shrink-0">
                          {(isSuperAdmin || user.role === 'cs') && u.role === 'anggota' && (
                            <>
                              {isSuperAdmin && (
                                <button
                                  type="button"
                                  disabled={togglingDeviceLockUserId === u.id}
                                  onClick={() => void handleToggleDeviceLock(u)}
                                  title={
                                    u.deviceLockEnabled
                                      ? 'Nonaktifkan fitur Lock ID untuk anggota ini'
                                      : 'Aktifkan fitur Lock ID untuk anggota ini'
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer disabled:opacity-60 ${
                                    u.deviceLockEnabled
                                      ? 'text-amber-900 bg-amber-50 hover:bg-amber-100 border-amber-300'
                                      : 'text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border-emerald-300'
                                  }`}
                                >
                                  <Lock className="w-3.5 h-3.5" />
                                  {togglingDeviceLockUserId === u.id
                                    ? 'Proses...'
                                    : u.deviceLockEnabled
                                      ? 'Nonaktifkan Lock ID'
                                      : 'Aktifkan Lock ID'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setDeviceLockUser(u)}
                                title="Kelola daftar ID perangkat (1 akun = 1 HP) untuk anggota ini"
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer ${
                                  u.deviceLockEnabled
                                    ? 'text-emerald-900 bg-emerald-100 hover:bg-emerald-200 border-emerald-300'
                                    : 'text-slate-700 bg-slate-50 hover:bg-slate-100 border-slate-300'
                                }`}
                              >
                                <Lock className="w-3.5 h-3.5" />
                                {u.deviceLockEnabled ? `Kelola HP (${u.registeredDeviceCount ?? 0})` : 'Kelola ID HP'}
                              </button>
                            </>
                          )}
                          {isSuperAdmin &&
                            u.role === 'anggota' &&
                            ((u.faceSampleCount ?? 0) > 0 || u.faceRegistered) && (
                              <>
                                <button
                                  type="button"
                                  disabled={togglingFaceAllowUserId === u.id}
                                  onClick={() => handleToggleAllowFaceChange(u)}
                                  title={
                                    u.allowFaceReenroll
                                      ? 'Kunci kembali pendaftaran wajah pegawai ini'
                                      : 'Izinkan pegawai mengubah wajah tanpa menghapus wajah yang sudah terdaftar'
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-xl border disabled:opacity-60 cursor-pointer ${
                                    u.allowFaceReenroll
                                      ? 'text-amber-900 bg-amber-100 hover:bg-amber-200 border-amber-300'
                                      : 'text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border-indigo-200'
                                  }`}
                                >
                                  <Lock className="w-3.5 h-3.5" />
                                  {togglingFaceAllowUserId === u.id
                                    ? 'Menyimpan...'
                                    : u.allowFaceReenroll
                                      ? 'Kunci Wajah'
                                      : 'Izinkan Ubah Wajah'}
                                </button>
                                <button
                                  type="button"
                                  disabled={resettingFaceUserId === u.id}
                                  onClick={() => handleResetUserFace(u)}
                                  title="Hapus sampel wajah agar pegawai mendaftar dari awal (Khusus Super Admin)"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl disabled:opacity-60 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  {resettingFaceUserId === u.id ? 'Mereset...' : 'Reset Wajah'}
                                </button>
                              </>
                            )}
                          {u.id !== user.id && sessionCount > 0 && (
                            <button
                              type="button"
                              onClick={() => handleForceLogoutUser(u)}
                              title="Cabut semua sesi aktif pengguna ini"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl cursor-pointer"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              Logout Paksa
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => startEditUser(u)}
                            className="px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl cursor-pointer"
                          >
                            Edit
                          </button>
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => void handleGenerateUserResetCode(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl cursor-pointer"
                              title="Buat kode OTP reset sandi manual"
                            >
                              Reset Sandi
                            </button>
                          )}
                          {u.id !== user.id && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUser(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Hapus
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {userModalOpen && (
                <ModalPortal>
                  <div
                    className="fixed inset-0 z-[120] flex items-center justify-center bg-ink-950/75 p-3 backdrop-blur-sm sm:p-4"
                    role="dialog"
                    aria-modal="true"
                    aria-label={userMode === 'create' ? 'Tambah Akun Personel Baru' : 'Edit Profil Akun'}
                    onClick={() => setUserModalOpen(false)}
                  >
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:max-h-[88dvh] sm:max-w-lg sm:rounded-3xl"
                    >
                      <div className="flex shrink-0 items-center justify-between gap-2 bg-ink-950 px-4 py-3 text-white sm:px-5">
                        <h3 className="font-display truncate text-xs font-extrabold sm:text-sm">
                          {userMode === 'create'
                            ? 'Tambah Akun Personel Baru'
                            : `Edit Profil: @${editingUser?.username || ''}`}
                        </h3>
                        <button
                          type="button"
                          onClick={() => setUserModalOpen(false)}
                          aria-label="Tutup modal edit akun"
                          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <form onSubmit={handleSaveUser} className="flex-1 space-y-3.5 overflow-y-auto overscroll-contain p-4 sm:p-5">

                    {userMode === 'edit' && (
                      <div className="flex items-center gap-3">
                        {editAvatar ? (
                          <img
                            src={editAvatar}
                            alt="Avatar"
                            className="w-12 h-12 rounded-full object-cover border border-slate-300"
width={48} height={48} />
                        ) : null}
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl cursor-pointer">
                          <Camera className="w-3.5 h-3.5" />
                          Ubah Foto
                          <input
                            type="file"
                            accept="image/*"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (!f) return;
                              try {
                                const compressed = await compressImageFile(f, 360);
                                setEditAvatar(compressed);
                              } catch (err) {
                                setUserErrorMsg(
                                  err instanceof Error
                                    ? err.message
                                    : 'Gagal memproses file foto profil.'
                                );
                              }
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nama Lengkap
                      </label>
                      <input
                        type="text"
                        required
                        value={editNama}
                        onChange={(e) => setEditNama(e.target.value)}
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Username
                      </label>
                      <input
                        type="text"
                        required
                        value={editUsername}
                        onChange={(e) => setEditUsername(e.target.value)}
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Email
                      </label>
                      <input
                        type="email"
                        required
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm"
                      />
                    </div>
                    {isSuperAdmin ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Penetapan Peran Akun
                            </label>
                            <select
                              value={editRole}
                              onChange={(e) => {
                                const nextRole = e.target.value as UserRole;
                                setEditRole(nextRole);
                                if (nextRole === 'admin_kelurahan' && !editKelurahan) {
                                  setEditKelurahan('Jatihandap');
                                }
                              }}
                              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                            >
                              <option value="pelapor">Warga / Pelapor</option>
                              <option value="anggota">Anggota (Satgas / Satlinmas / Linmas RW)</option>
                              <option value="admin_kelurahan">Admin Kelurahan</option>
                              <option value="cs">Customer Service (CS)</option>
                              <option value="super_admin">Super Admin Kecamatan</option>
                            </select>
                          </div>

                          {editRole === 'anggota' ? (
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Kategori Anggota
                              </label>
                              <select
                                value={editMemberCategory}
                                onChange={(e) => {
                                  const cat = e.target.value as MemberCategory;
                                  setEditMemberCategory(cat);
                                  if (cat === 'satgas') {
                                    setEditUnitTugas('Satgas Linmas Kecamatan');
                                    setEditKelurahan('');
                                    setEditRw('');
                                  } else {
                                    const kel =
                                      editKelurahan ||
                                      (editUnitTugas !== 'Satgas Linmas Kecamatan'
                                        ? (editUnitTugas as Kelurahan)
                                        : 'Jatihandap');
                                    setEditKelurahan(kel);
                                    setEditUnitTugas(kel);
                                  }
                                }}
                                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                              >
                                <option value="satgas">Satgas Linmas Kecamatan</option>
                                <option value="satlinmas">Satlinmas Kelurahan</option>
                                <option value="linmas_rw">Linmas RW (Khusus Tingkat RW)</option>
                              </select>
                            </div>
                          ) : (
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                {editRole === 'admin_kelurahan'
                                  ? 'Wilayah Kelurahan Admin (Wajib)'
                                  : 'Kelurahan'}
                              </label>
                              <select
                                value={editKelurahan}
                                required={editRole === 'admin_kelurahan'}
                                onChange={(e) => setEditKelurahan(e.target.value as Kelurahan | '')}
                                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                              >
                                {editRole !== 'admin_kelurahan' && (
                                  <option value="">-- Umum / Kecamatan --</option>
                                )}
                                {KELURAHAN_LIST.map((k) => (
                                  <option key={k} value={k}>
                                    Kelurahan {k}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </div>

                        {editRole === 'anggota' && editMemberCategory !== 'satgas' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Wilayah Kelurahan *
                              </label>
                              <select
                                value={
                                  editKelurahan ||
                                  (editUnitTugas !== 'Satgas Linmas Kecamatan'
                                    ? editUnitTugas
                                    : 'Jatihandap')
                                }
                                onChange={(e) => {
                                  const kel = e.target.value as Kelurahan;
                                  setEditKelurahan(kel);
                                  setEditUnitTugas(kel);
                                }}
                                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                              >
                                {KELURAHAN_LIST.map((k) => (
                                  <option key={k} value={k}>
                                    Kelurahan {k}
                                  </option>
                                ))}
                              </select>
                            </div>

                            {editMemberCategory === 'linmas_rw' && (
                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                  Wilayah RW (Khusus Linmas RW) *
                                </label>
                                <input
                                  type="text"
                                  required
                                  maxLength={10}
                                  value={editRw}
                                  onChange={(e) => setEditRw(e.target.value)}
                                  placeholder="Contoh: 05"
                                  className="w-full px-3 py-2 border border-sky-300 bg-sky-50/40 rounded-xl text-sm font-mono font-bold"
                                />
                              </div>
                            )}
                          </div>
                        )}

                        {editRole === 'anggota' && (
                          <div className="space-y-3">
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Tahun Pengangkatan (Opsional · 4 Digit)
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
                                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                              />
                            </div>
                            <label className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editIsP3k}
                                onChange={(e) => setEditIsP3k(e.target.checked)}
                                className="mt-0.5 rounded border-indigo-300 text-indigo-700 focus:ring-indigo-600"
                              />
                              <span className="text-xs text-indigo-950">
                                <span className="font-bold block">Status Pegawai P3K (Izinkan Absen WFH)</span>
                                <span className="text-[11px] text-indigo-800/80">
                                  Mengaktifkan opsi Mode WFH Khusus P3K di halaman absensi anggota ini.
                                </span>
                              </span>
                            </label>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
                          <span className="font-semibold">Wilayah Tugas:</span> Kelurahan{' '}
                          {user.kelurahan}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Kategori Anggota Kelurahan
                            </label>
                            <select
                              value={editMemberCategory === 'linmas_rw' ? 'linmas_rw' : 'satlinmas'}
                              onChange={(e) =>
                                setEditMemberCategory(e.target.value as MemberCategory)
                              }
                              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                            >
                              <option value="satlinmas">Satlinmas Kelurahan</option>
                              <option value="linmas_rw">Linmas RW (Khusus Tingkat RW)</option>
                            </select>
                          </div>
                          {editMemberCategory === 'linmas_rw' && (
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Wilayah RW *
                              </label>
                              <input
                                type="text"
                                required
                                maxLength={10}
                                value={editRw}
                                onChange={(e) => setEditRw(e.target.value)}
                                placeholder="Contoh: 03"
                                className="w-full px-3 py-2 border border-sky-300 bg-sky-50/40 rounded-xl text-sm font-mono font-bold"
                              />
                            </div>
                          )}
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Tahun Pengangkatan (Opsional · 4 Digit)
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
                            className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                          />
                        </div>
                        <label className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editIsP3k}
                            onChange={(e) => setEditIsP3k(e.target.checked)}
                            className="mt-0.5 rounded border-indigo-300 text-indigo-700 focus:ring-indigo-600"
                          />
                          <span className="text-xs text-indigo-950">
                            <span className="font-bold block">Status Pegawai P3K (Izinkan Absen WFH)</span>
                            <span className="text-[11px] text-indigo-800/80">
                              Mengaktifkan opsi Mode WFH Khusus P3K di halaman absensi anggota ini.
                            </span>
                          </span>
                        </label>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Status Akun
                      </label>
                      <select
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value as AccountStatus)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                      >
                        <option value="Aktif">Aktif (Dapat Login &amp; Bertugas)</option>
                        <option value="Nonaktif">Nonaktif (Akses Ditutup)</option>
                        <option value="Ditangguhkan">Ditangguhkan (Suspend Sementara)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {userMode === 'create'
                          ? 'Kata Sandi Awal (Min. 8 kar, Huruf Besar, Kecil & Angka)'
                          : 'Reset Password (Opsional)'}
                      </label>
                      <input
                        type="password"
                        required={userMode === 'create'}
                        minLength={8}
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                        placeholder={
                          userMode === 'create' ? 'Min. 8 kar, A-Z, a-z, 0-9' : 'Kosongkan jika tetap'
                        }
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm"
                      />
                    </div>

                    {userSaveMsg && (
                      <p className="text-xs font-semibold text-emerald-800">{userSaveMsg}</p>
                    )}
                    {userErrorMsg && (
                      <p className="text-xs font-semibold text-red-700">{userErrorMsg}</p>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setUserModalOpen(false)}
                        className="cursor-pointer rounded-xl bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                      >
                        Tutup
                      </button>
                      <button
                        type="submit"
                        disabled={savingUser}
                        className="flex-1 cursor-pointer rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-900 disabled:opacity-60 sm:flex-none"
                      >
                        {savingUser
                          ? 'Menyimpan...'
                          : userMode === 'create'
                            ? 'Buat Akun Personel'
                            : 'Simpan Perubahan Akun'}
                      </button>
                    </div>
                      </form>
                    </div>
                  </div>
                </ModalPortal>
              )}
            </div>
            </div>
          )}

          {/* TAB: MANAJEMEN KTA ANGGOTA (KHUSUS SUPER ADMIN) */}
          {activeTab === 'kta' && isSuperAdmin && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200/80 rounded-3xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display font-bold text-base text-slate-900">
                    Kartu Tanda Anggota (KTA) Satgas Linmas &amp; Satlinmas Kelurahan
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Buat, perbarui, hapus, auto-generate, dan unduh KTA resmi seluruh anggota di Kecamatan Mandalajati.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAutoGenerateKta}
                    disabled={ktaGenerating}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-950 bg-mint-300 hover:bg-mint-400 disabled:opacity-60 rounded-xl cursor-pointer"
                  >
                    <BadgeCheck className="w-4 h-4" />
                    {ktaGenerating ? 'Memproses...' : 'Auto-Generate KTA Anggota'}
                  </button>
                  <button
                    type="button"
                    onClick={startCreateKta}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-ink-950 hover:bg-ink-800 rounded-xl cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    Buat KTA Baru
                  </button>
                </div>
              </div>

              {(ktaMsg || ktaError) && (
                <div
                  className={`rounded-2xl border px-4 py-3 text-xs font-semibold ${
                    ktaError
                      ? 'border-red-200 bg-red-50 text-red-800'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  }`}
                >
                  {ktaError || ktaMsg}
                </div>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                {/* Left Directory of KTA */}
                <div className="xl:col-span-12 bg-white border border-slate-200/80 rounded-3xl overflow-hidden">
                  <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={ktaSearch}
                        onChange={(e) => setKtaSearch(e.target.value)}
                        placeholder="Cari nomor KTA, nama anggota, jabatan, atau unit..."
                        className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:border-emerald-700"
                      />
                    </div>
                    <select
                      value={ktaUnitFilter}
                      onChange={(e) => setKtaUnitFilter(e.target.value)}
                      aria-label="Filter Unit KTA"
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                    >
                      <option value="Semua">Semua Satuan</option>
                      {UNIT_ABSENSI_LIST.map((u) => (
                        <option key={u} value={u}>
                          {u === 'Satgas Linmas Kecamatan' ? u : `Kel. ${u}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="divide-y divide-slate-200 max-h-[600px] overflow-y-auto">
                    {filteredKta.length === 0 ? (
                      <p className="p-10 text-center text-xs text-slate-500">
                        Belum ada data KTA yang sesuai filter. Klik &ldquo;Auto-Generate KTA Anggota&rdquo; untuk membuat KTA otomatis.
                      </p>
                    ) : (
                      filteredKta.map((card) => {
                        const isCardLinmasRw = card.memberCategory === 'linmas_rw';
                        const cardKodeWil = getKodeWilayah(card.kelurahan, card.unitTugas);
                        return (
                        <div
                          key={card.id}
                          className={`p-4 flex flex-col gap-3 ${
                            editingKta?.id === card.id ? 'bg-emerald-50/50' : ''
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              {card.fotoUrl ? (
                                <img
                                  src={card.fotoUrl}
                                  alt={card.namaLengkap}
                                  className="w-11 h-12 rounded-xl object-cover border border-slate-300 shrink-0"
width={640} height={400} />
                              ) : (
                                <div className="w-11 h-12 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                                  <BadgeCheck className="w-5 h-5" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                                    {card.nomorKta}
                                  </span>
                                  {isCardLinmasRw && (
                                    <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-sky-100 text-sky-900 border border-sky-200">
                                      Linmas RW{card.rw ? ` ${card.rw}` : ''}
                                    </span>
                                  )}
                                  <span
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                      card.status === 'Aktif'
                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                        : 'bg-red-50 text-red-700 border-red-200'
                                    }`}
                                  >
                                    {card.status}
                                  </span>
                                </div>
                                <p className="font-bold text-sm text-slate-900 truncate mt-1">
                                  {card.namaLengkap}
                                </p>
                                <p className="text-xs text-slate-500 truncate">
                                  {card.jabatan} ·{' '}
                                  {isCardLinmasRw
                                    ? `Linmas RW ${card.rw || '-'} Kel. ${card.kelurahan || card.unitTugas}`
                                    : card.unitTugas === 'Satgas Linmas Kecamatan'
                                      ? 'Satgas Linmas Kec.'
                                      : `Satlinmas Kel. ${card.unitTugas}`}{' '}
                                  · Wil. {cardKodeWil}
                                  {card.tahunPengangkatan ? ` · Thn. ${card.tahunPengangkatan}` : ''}
                                </p>
                              </div>
                            </div>

                            <div className="flex max-w-full min-w-0 flex-wrap items-center gap-1.5 sm:shrink-0">
                              <button
                                type="button"
                                onClick={() => setPreviewKta(card)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-ink-950 hover:bg-ink-800 rounded-xl cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5 text-mint-300" />
                                Kartu / PDF
                              </button>
                              <button
                                type="button"
                                disabled={ktaDownloadingKey !== null}
                                onClick={() => handleDownloadKtaPngDirect(card, 'front')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-950 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-xl cursor-pointer disabled:opacity-50"
                                title="Unduh Gambar PNG Sisi Depan KTA"
                              >
                                <ImageIcon className="w-3.5 h-3.5 text-emerald-700" />
                                {ktaDownloadingKey === `${card.id}-front` ? '...' : 'PNG Depan'}
                              </button>
                              <button
                                type="button"
                                disabled={ktaDownloadingKey !== null}
                                onClick={() => handleDownloadKtaPngDirect(card, 'back')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl cursor-pointer disabled:opacity-50"
                                title="Unduh Gambar PNG Sisi Belakang KTA"
                              >
                                <ImageIcon className="w-3.5 h-3.5 text-slate-600" />
                                {ktaDownloadingKey === `${card.id}-back` ? '...' : 'PNG Blkg'}
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditKta(card)}
                                className="px-2.5 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKta(card)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Hapus
                              </button>
                            </div>
                          </div>
                        </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Create / Edit KTA Modal */}
                {ktaModalOpen && (
                  <ModalPortal>
                    <div
                      className="fixed inset-0 z-[120] flex items-center justify-center bg-ink-950/75 p-3 backdrop-blur-sm sm:p-4"
                      role="dialog"
                      aria-modal="true"
                      aria-label={
                        ktaMode === 'create' ? 'Buat Kartu Tanda Anggota Baru' : 'Edit KTA'
                      }
                      onClick={() => setKtaModalOpen(false)}
                    >
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:max-h-[88dvh] sm:max-w-lg sm:rounded-3xl"
                      >
                        <div className="flex shrink-0 items-center justify-between gap-2 bg-ink-950 px-4 py-3 text-white sm:px-5">
                          <h3 className="font-display truncate text-xs font-extrabold sm:text-sm">
                            {ktaMode === 'create'
                              ? 'Buat Kartu Tanda Anggota Baru'
                              : `Edit KTA: ${editingKta?.nomorKta || ''}`}
                          </h3>
                          <button
                            type="button"
                            onClick={() => setKtaModalOpen(false)}
                            aria-label="Tutup modal edit KTA"
                            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <form onSubmit={handleSaveKta} className="flex-1 space-y-3.5 overflow-y-auto overscroll-contain p-4 sm:p-5">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {ktaMode === 'edit' && editingKta && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDownloadKtaPngDirect(editingKta, 'front')}
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1.5 text-[11px] font-bold text-emerald-950 cursor-pointer"
                          >
                            <ImageIcon className="w-3.5 h-3.5 text-emerald-700" />
                            PNG Depan
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadKtaPngDirect(editingKta, 'back')}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-800 cursor-pointer"
                          >
                            <ImageIcon className="w-3.5 h-3.5 text-slate-600" />
                            PNG Blkg
                          </button>
                          <button
                            type="button"
                            disabled={ktaDownloadingKey !== null}
                            onClick={() => handleDownloadKtaPdfDirect(editingKta)}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-xs cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            {ktaDownloadingKey === `${editingKta.id}-pdf` ? 'Menyiapkan...' : 'PDF'}
                          </button>
                        </div>
                      )}
                    </div>

                    {ktaMode === 'create' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Tautkan Akun Anggota (Opsional)
                        </label>
                        <select
                          value={ktaUserId}
                          onChange={(e) => handleSelectKtaAccount(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white"
                        >
                          <option value="">-- Input Manual / Tanpa Tautan Akun --</option>
                          {usersList
                            .filter((u) => u.role === 'anggota')
                            .map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.namaLengkap} (@{u.username} · {getMemberCategoryLabel(u)}
                                {isLinmasRwMember(u) && u.rw ? ` RW ${u.rw}` : ''} ·{' '}
                                {u.kelurahan || u.unitTugas || 'Kecamatan'})
                              </option>
                            ))}
                        </select>
                      </div>
                    )}

                    <div className="flex items-center gap-3">
                      {ktaFoto ? (
                        <img
                          src={ktaFoto}
                          alt="Pas Foto KTA"
                          className="w-14 h-16 rounded-xl object-cover border border-slate-300"
width={640} height={400} />
                      ) : (
                        <div className="w-14 h-16 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
                          <Camera className="w-5 h-5" />
                        </div>
                      )}
                      <div className="space-y-1">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl cursor-pointer">
                          <Camera className="w-3.5 h-3.5" />
                          Unggah Pas Foto KTA
                          <input
                            type="file"
                            accept="image/*"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (f) setKtaFoto(await compressImageFile(f, 480));
                            }}
                            className="hidden"
                          />
                        </label>
                        <p className="text-[10px] text-slate-500">
                          Default otomatis mengambil dari Foto Profil akun anggota.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Nomor KTA (Kosong = Otomatis)
                        </label>
                        <input
                          type="text"
                          value={ktaNomor}
                          onChange={(e) => setKtaNomor(e.target.value)}
                          placeholder="32.73.30.1001.2026.0001"
                          className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Thn. Pengangkatan
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          value={ktaTahunPengangkatan}
                          onChange={(e) =>
                            setKtaTahunPengangkatan(e.target.value.replace(/\D/g, '').slice(0, 4))
                          }
                          placeholder="2024"
                          className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Nama Lengkap
                        </label>
                        <input
                          type="text"
                          required
                          value={ktaNama}
                          onChange={(e) => setKtaNama(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Status KTA
                        </label>
                        <select
                          value={ktaStatus}
                          onChange={(e) => setKtaStatus(e.target.value as 'Aktif' | 'Nonaktif')}
                          className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white"
                        >
                          <option value="Aktif">Aktif</option>
                          <option value="Nonaktif">Nonaktif</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Kategori Status KTA
                        </label>
                        <select
                          value={ktaMemberCategory}
                          onChange={(e) => {
                            const cat = e.target.value as MemberCategory;
                            setKtaMemberCategory(cat);
                            if (cat === 'satgas') {
                              setKtaUnit('Satgas Linmas Kecamatan');
                              setKtaRw('');
                            } else if (ktaUnit === 'Satgas Linmas Kecamatan') {
                              setKtaUnit('Jatihandap');
                            }
                          }}
                          className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white"
                        >
                          <option value="satgas">Satgas Linmas Kecamatan</option>
                          <option value="satlinmas">Satlinmas Kelurahan</option>
                          <option value="linmas_rw">Linmas RW</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Wilayah / Satuan Tugas
                        </label>
                        <select
                          value={ktaUnit}
                          disabled={ktaMemberCategory === 'satgas'}
                          onChange={(e) => setKtaUnit(e.target.value as UnitAbsensi)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white disabled:bg-slate-100"
                        >
                          {ktaMemberCategory === 'satgas' ? (
                            <option value="Satgas Linmas Kecamatan">Satgas Linmas Kecamatan</option>
                          ) : (
                            KELURAHAN_LIST.map((k) => (
                              <option key={k} value={k}>
                                Kelurahan {k}
                              </option>
                            ))
                          )}
                        </select>
                      </div>
                    </div>

                    <p className="font-mono text-[11px] font-semibold text-emerald-800">
                      Kode Wilayah Kemendagri:{' '}
                      <strong>
                        {getKodeWilayah(
                          ktaUnit !== 'Satgas Linmas Kecamatan' ? (ktaUnit as Kelurahan) : undefined,
                          ktaUnit
                        )}
                      </strong>
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Jabatan
                        </label>
                        <input
                          type="text"
                          required
                          value={ktaJabatan}
                          onChange={(e) => setKtaJabatan(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                        />
                      </div>
                      {ktaMemberCategory === 'linmas_rw' ? (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Wilayah RW (Khusus Linmas RW)
                          </label>
                          <input
                            type="text"
                            maxLength={10}
                            value={ktaRw}
                            onChange={(e) => setKtaRw(e.target.value)}
                            placeholder="Contoh: 05"
                            className="w-full px-3 py-2 border border-sky-300 bg-sky-50/40 rounded-xl text-xs font-mono font-bold"
                          />
                        </div>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          NIK (Opsional)
                        </label>
                        <input
                          type="text"
                          value={ktaNik}
                          onChange={(e) => setKtaNik(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Alamat Domisili
                        </label>
                        <input
                          type="text"
                          value={ktaAlamat}
                          onChange={(e) => setKtaAlamat(e.target.value)}
                          placeholder="Alamat tempat tinggal anggota..."
                          className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                        />
                      </div>
                    </div>

                    {ktaMemberCategory === 'linmas_rw' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Alamat Domisili
                        </label>
                        <input
                          type="text"
                          value={ktaAlamat}
                          onChange={(e) => setKtaAlamat(e.target.value)}
                          placeholder="Alamat tempat tinggal Linmas RW..."
                          className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Tanggal Terbit
                        </label>
                        <input
                          type="date"
                          value={ktaTerbit}
                          onChange={(e) => setKtaTerbit(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Berlaku Hingga
                        </label>
                        <input
                          type="date"
                          value={ktaBerlaku}
                          onChange={(e) => setKtaBerlaku(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setKtaModalOpen(false)}
                        className="cursor-pointer rounded-xl bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                      >
                        Tutup
                      </button>
                      <button
                        type="submit"
                        disabled={ktaSaving}
                        className="flex-1 cursor-pointer rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-900 disabled:opacity-60 sm:flex-none"
                      >
                        {ktaSaving
                          ? 'Menyimpan KTA...'
                          : ktaMode === 'create'
                            ? 'Simpan & Terbitkan KTA'
                            : 'Simpan Perubahan KTA'}
                      </button>
                    </div>
                        </form>
                      </div>
                    </div>
                  </ModalPortal>
                )}
              </div>
            </div>
          )}

          {/* Tab peta kejadian dan heatmap */}
          {activeTab === 'peta' && isSuperAdmin && (
            <Suspense fallback={<LazyPanelFallback label="Memuat peta wilayah..." />}>
              <DistrictReportMap
                reports={reports.filter((r) => !r.isSpam)}
                patrolFindings={patrolFindings}
                onSelectReport={(rep: Report) => {
                  setSelectedReport(rep);
                  selectTab('laporan');
                }}
              />
            </Suspense>
          )}

          {/* Tab riwayat kinerja dan temuan patroli */}
          {activeTab === 'kinerja' && (
            <div className="space-y-5">
              <Suspense fallback={<LazyPanelFallback label="Memuat laporan bulanan pimpinan..." />}>
                <ExecutiveMonthlyReportCard />
              </Suspense>
              <div className="flex flex-col gap-3 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-ink-950">
                    Catatan Riwayat Giat &amp; Bukti Kinerja Individu
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Rekam jejak penanganan pengaduan warga, temuan patroli rutin, laporan giat lapangan, dan rekap kehadiran setiap anggota.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={kinerjaSearch}
                      onChange={(e) => setKinerjaSearch(e.target.value)}
                      placeholder="Cari nama anggota..."
                      className="rounded-xl border border-slate-300 py-1.5 pr-3 pl-8 text-xs focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setBulkDeleteTarget('findings')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 transition-colors hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Hapus Temuan
                  </button>
                  {isSuperAdmin && (
                    <select
                      value={kinerjaUnitFilter}
                      onChange={(e) => setKinerjaUnitFilter(e.target.value)}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
                    >
                      <option value="Semua">Semua Satuan</option>
                      <option value="Satgas Linmas Kecamatan">Satgas Linmas Kecamatan</option>
                      <option value="Kelurahan">Semua Kel.</option>
                      {KELURAHAN_LIST.map((k) => (
                        <option key={k} value={k}>
                          Kel. {k}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
                {/* Left Officer Selector */}
                <div className="max-h-[680px] space-y-2 overflow-y-auto rounded-3xl border border-slate-200/80 bg-white p-3.5 shadow-sm xl:col-span-4">
                  {officerList.length === 0 ? (
                    <p className="py-12 text-center text-xs text-slate-500">
                      Tidak ada personel sesuai filter.
                    </p>
                  ) : (
                    officerList.map((off) => {
                      const active = selectedOfficer?.id === off.id;
                      const unit = off.unitTugas || off.kelurahan || 'Satgas Linmas Kecamatan';
                      const handledCount = reports.filter(
                        (r) =>
                          r.assignedUserIds?.includes(off.id) ||
                          r.progressHistory.some((h) => h.updatedBy.includes(off.namaLengkap))
                      ).length;
                      const actCount = activities.filter(
                        (a) => a.userId === off.id || a.namaAnggota === off.namaLengkap
                      ).length;
                      const patrolCount = patrolFindings.filter(
                        (p) => p.userId === off.id
                      ).length;
                      return (
                        <button
                          key={off.id}
                          type="button"
                          onClick={() => setSelectedOfficerId(off.id)}
                          className={`w-full cursor-pointer rounded-2xl border p-3.5 text-left transition-all ${
                            active
                              ? 'border-emerald-600 bg-emerald-50/80 shadow-xs'
                              : 'border-slate-200 bg-slate-50/70 hover:bg-white'
                          }`}
                        >
                          <p className="font-display text-sm font-bold text-ink-950">
                            {off.namaLengkap}
                          </p>
                          <p className="text-[11px] font-medium text-emerald-800">{unit}</p>
                          <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[10px] text-slate-600">
                            <span className="rounded bg-white px-1.5 py-0.5 border border-slate-200">
                              {handledCount} aduan
                            </span>
                            <span className="rounded bg-white px-1.5 py-0.5 border border-slate-200">
                              {actCount} giat
                            </span>
                            <span className="rounded bg-white px-1.5 py-0.5 border border-slate-200">
                              {patrolCount} patroli
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Right Officer Performance Portfolio */}
                <div className="space-y-5 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm xl:col-span-8">
                  {!selectedOfficer ? (
                    <p className="py-9 text-center text-sm text-slate-500">
                      Pilih personel untuk melihat bukti kinerja dan riwayat giat lengkap.
                    </p>
                  ) : (
                    (() => {
                      const officerReports = reports.filter(
                        (r) =>
                          r.assignedUserIds?.includes(selectedOfficer.id) ||
                          r.progressHistory.some((h) =>
                            h.updatedBy.includes(selectedOfficer.namaLengkap)
                          )
                      );
                      const officerActs = activities.filter(
                        (a) =>
                          a.userId === selectedOfficer.id ||
                          a.namaAnggota === selectedOfficer.namaLengkap
                      );
                      const officerAtts = attendanceRecords.filter(
                        (a) =>
                          a.userId === selectedOfficer.id ||
                          a.namaAnggota === selectedOfficer.namaLengkap
                      );
                      const officerPatrols = patrolFindings.filter(
                        (p) => p.userId === selectedOfficer.id
                      );
                      return (
                        <>
                          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                            <div>
                              <span className="font-mono text-[10px] font-bold tracking-wider text-emerald-700 uppercase">
                                Portofolio Kinerja Personel
                              </span>
                              <h3 className="font-display text-xl font-extrabold text-ink-950">
                                {selectedOfficer.namaLengkap}
                              </h3>
                              <p className="text-xs text-slate-500">
                                @{selectedOfficer.username} ·{' '}
                                {selectedOfficer.unitTugas ||
                                  selectedOfficer.kelurahan ||
                                  'Satgas Linmas Kecamatan'}
                              </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setPrintAnggotaFilter(selectedOfficer.namaLengkap);
                                  setPrintRecapType('absensi');
                                }}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-ink-950 px-3 py-2 text-xs font-semibold text-white hover:bg-ink-800"
                              >
                                <Printer className="h-3.5 w-3.5 text-mint-300" />
                                Print Absensi
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPrintAnggotaFilter(selectedOfficer.namaLengkap);
                                  setPrintRecapType('kegiatan');
                                }}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                              >
                                <Printer className="h-3.5 w-3.5" />
                                Print Kegiatan
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                              <p className="text-[10px] font-bold text-slate-500 uppercase">
                                Aduan Ditangani
                              </p>
                              <p className="font-display mt-1 text-2xl font-extrabold text-ink-950">
                                {officerReports.length}
                              </p>
                            </div>
                            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                              <p className="text-[10px] font-bold text-slate-500 uppercase">
                                Giat Lapangan
                              </p>
                              <p className="font-display mt-1 text-2xl font-extrabold text-emerald-800">
                                {officerActs.length}
                              </p>
                            </div>
                            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                              <p className="text-[10px] font-bold text-slate-500 uppercase">
                                Temuan Patroli
                              </p>
                              <p className="font-display mt-1 text-2xl font-extrabold text-amber-700">
                                {officerPatrols.length}
                              </p>
                            </div>
                            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                              <p className="text-[10px] font-bold text-slate-500 uppercase">
                                Kehadiran Piket
                              </p>
                              <p className="font-display mt-1 text-2xl font-extrabold text-sky-800">
                                {officerAtts.length}
                              </p>
                            </div>
                          </div>

                          {/* Penanganan Pengaduan Warga */}
                          <div className="space-y-2">
                            <h4 className="text-xs font-bold tracking-wider text-slate-600 uppercase">
                              Riwayat Penanganan Kejadian Warga ({officerReports.length})
                            </h4>
                            {officerReports.length === 0 ? (
                              <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
                                Belum ada catatan penanganan pengaduan warga.
                              </p>
                            ) : (
                              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                                {officerReports.map((r) => (
                                  <div
                                    key={r.id}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                                  >
                                    <div>
                                      <p className="font-bold text-ink-950">
                                        <span className="font-mono text-emerald-800">
                                          {r.ticketNumber}
                                        </span>{' '}
                                        · {r.judul}
                                      </p>
                                      <p className="text-[11px] text-slate-500">
                                        Kel. {r.kelurahan} · {r.lokasi}
                                      </p>
                                    </div>
                                    <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-emerald-900 border border-emerald-200">
                                      {r.officerStage || r.tahap}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Temuan Masalah Patroli Rutin */}
                          <div className="space-y-2">
                            <h4 className="text-xs font-bold tracking-wider text-slate-600 uppercase">
                              Temuan Masalah Patroli Rutin ({officerPatrols.length})
                            </h4>
                            {officerPatrols.length === 0 ? (
                              <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
                                Belum ada temuan masalah patroli rutin oleh personel ini.
                              </p>
                            ) : (
                              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                                {officerPatrols.map((p) => (
                                  <div
                                    key={p.id}
                                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="font-bold text-ink-950">{p.judul}</span>
                                      <select
                                        value={p.status}
                                        onChange={(e) =>
                                          handleUpdatePatrolStatus(
                                            p.id,
                                            e.target.value as
                                              | 'Dilaporkan'
                                              | 'Ditindaklanjuti'
                                              | 'Selesai'
                                          )
                                        }
                                        className="rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-bold"
                                      >
                                        <option value="Dilaporkan">Dilaporkan</option>
                                        <option value="Ditindaklanjuti">Ditindaklanjuti</option>
                                        <option value="Selesai">Selesai</option>
                                      </select>
                                    </div>
                                    <p className="text-[11px] text-slate-600">
                                      Kel. {p.kelurahan} · {p.lokasi} ·{' '}
                                      <span className="font-semibold">{p.kategori}</span> ({p.urgensi})
                                    </p>
                                    <p className="text-slate-700">{p.deskripsi}</p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Giat Lapangan */}
                          <div className="space-y-2">
                            <h4 className="text-xs font-bold tracking-wider text-slate-600 uppercase">
                              Dokumentasi Giat Lapangan ({officerActs.length})
                            </h4>
                            {officerActs.length === 0 ? (
                              <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
                                Belum ada laporan giat lapangan tercatat.
                              </p>
                            ) : (
                              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                                {officerActs.map((a) => (
                                  <div
                                    key={a.id}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                                  >
                                    <div>
                                      <p className="font-bold text-ink-950">{a.judul}</p>
                                      <p className="text-[11px] text-slate-500">
                                        {a.jenisKegiatan} · {a.lokasi} ·{' '}
                                        {formatDateIndo(a.createdAt, true)}
                                      </p>
                                    </div>
                                    <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-slate-700 border border-slate-200">
                                      {a.statusPantauan}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </>
                      );
                    })()
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Tab notifikasi darurat massal */}
          {activeTab === 'darurat' && isSuperAdmin && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              <form
                onSubmit={handleSendEmergencyAlert}
                className="space-y-4 rounded-3xl border border-red-200/80 bg-white p-6 shadow-sm lg:col-span-5"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-red-600 text-white">
                    <Siren className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-ink-950">
                      Kirim Siaga Darurat Massal
                    </h2>
                    <p className="text-xs text-slate-500">
                      Notifikasi langsung tampil di seluruh dashboard Anggota.
                    </p>
                  </div>
                </div>

                {alertNotice && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
                    {alertNotice}
                  </div>
                )}
                {alertError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800">
                    {alertError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="field-label">Tingkat Siaga</label>
                    <select
                      value={alertSeverity}
                      onChange={(e) =>
                        setAlertSeverity(e.target.value as 'Siaga 1' | 'Darurat' | 'Peringatan')
                      }
                      className="field"
                    >
                      <option value="Siaga 1">Siaga 1 (Kritis)</option>
                      <option value="Darurat">Darurat</option>
                      <option value="Peringatan">Peringatan / PAM Acara</option>
                    </select>
                  </div>
                  <div>
                    <label className="field-label">Sasaran Penerima</label>
                    <div className="flex h-[42px] items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700">
                      Seluruh Anggota &amp; Kelurahan Se-Kec. Mandalajati
                    </div>
                  </div>
                </div>

                <div>
                  <label className="field-label">Judul Instruksi Darurat</label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    value={alertTitle}
                    onChange={(e) => setAlertTitle(e.target.value)}
                    placeholder="Contoh: Siaga Banjir Bandang Aliran Sungai Cipamokolan"
                    className="field"
                  />
                </div>

                <div>
                  <label className="field-label">Instruksi &amp; Titik Kumpul</label>
                  <textarea
                    rows={4}
                    required
                    minLength={8}
                    value={alertMessage}
                    onChange={(e) => setAlertMessage(e.target.value)}
                    placeholder="Tuliskan arahan lengkap kepada seluruh regu piket dan anggota..."
                    className="field"
                  />
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="submit"
                    disabled={alertSending}
                    className="flex max-w-full flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-center text-xs font-bold text-white shadow-lg shadow-red-600/25 transition-colors hover:bg-red-700 disabled:opacity-60"
                  >
                    <Siren className="h-4 w-4 shrink-0" />
                    <span>
                      {alertSending
                        ? editingAlertId
                          ? 'Menyimpan Perubahan...'
                          : 'Mengirim Broadcast...'
                        : editingAlertId
                          ? 'Simpan Perubahan Broadcast'
                          : 'Kirim Broadcast Darurat'}
                    </span>
                  </button>
                  {editingAlertId && (
                    <button
                      type="button"
                      onClick={handleCancelEditAlert}
                      className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      Batal
                    </button>
                  )}
                </div>
              </form>

              <div className="space-y-3 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-7">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-extrabold text-ink-950">
                    Riwayat Broadcast Darurat ({emergencyAlerts.length})
                  </h3>
                  <Compass className="h-4 w-4 text-slate-400" />
                </div>
                {emergencyAlerts.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-slate-200 py-12 text-center text-xs text-slate-500">
                    Belum ada notifikasi darurat massal yang pernah dikirim.
                  </p>
                ) : (
                  <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                    {emergencyAlerts.map((al) => (
                      <div
                        key={al.id}
                        className={`rounded-2xl border p-4 space-y-1.5 transition-colors ${
                          editingAlertId === al.id
                            ? 'border-amber-400 bg-amber-50/50'
                            : 'border-red-200/80 bg-red-50/40'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="rounded-full bg-red-600 px-2.5 py-0.5 font-mono text-[10px] font-bold text-white">
                              {al.severity}
                            </span>
                            <span className="text-xs font-bold text-slate-700">
                              Seluruh Kec. Mandalajati
                            </span>
                          </div>
                          <span className="font-mono text-[11px] text-slate-500">
                            {formatDateIndo(al.createdAt, true)}
                          </span>
                        </div>
                        <h4 className="font-display text-sm font-extrabold text-ink-950">
                          {al.title}
                        </h4>
                        <p className="text-xs leading-relaxed text-slate-700">{al.message}</p>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5">
                          <p className="text-[11px] text-slate-500">Pengirim: {al.createdBy}</p>
                          {isSuperAdmin && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleStartEditAlert(al)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 transition-colors hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
                              >
                                <Edit3 className="h-3 w-3" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteEmergencyAlert(al)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-bold text-red-700 transition-colors hover:bg-red-600 hover:text-white"
                              >
                                <Trash2 className="h-3 w-3" />
                                Hapus
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: OPERASIONAL, KPI, CSV, PATROLI QR & INVENTARIS */}
          {activeTab === 'operasional' && (
            <div className="rounded-3xl border border-slate-200 bg-white/95 p-4 sm:p-6 shadow-sm">
              <OperationalToolsPanel
                role={user.role === 'admin_kelurahan' ? 'admin_kelurahan' : 'super_admin'}
                userId={user.id}
                userKelurahan={user.kelurahan}
              />
            </div>
          )}

          {/* Tab info khusus anggota */}
          {activeTab === 'info_khusus' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              {(isSuperAdmin || (user.role === 'admin_kelurahan' && Boolean(user.kelurahan))) && (
              <form
                onSubmit={handleSendSpecialAnnouncement}
                className="space-y-4 rounded-3xl border border-emerald-200/80 bg-white p-6 shadow-sm lg:col-span-5"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-800 text-mint-300">
                    <Megaphone className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-ink-950">
                      Buat Informasi Khusus Anggota
                    </h2>
                    <p className="text-xs text-slate-500">
                      {isSuperAdmin
                        ? 'Sampaikan acara kegiatan, daftar ulang / lamaran tahunan, atau jadwal rapat untuk Satgas, Satlinmas, maupun semuanya.'
                        : `Khusus untuk anggota Satlinmas Kelurahan ${user.kelurahan}.`}
                    </p>
                  </div>
                </div>

                {annNotice && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
                    {annNotice}
                  </div>
                )}
                {annError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800">
                    {annError}
                  </div>
                )}

                <div>
                  <label className="field-label">Kategori Informasi</label>
                  <select
                    value={annCategory}
                    onChange={(e) => setAnnCategory(e.target.value)}
                    className="field"
                  >
                    {ANNOUNCEMENT_CATEGORY_LIST.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="field-label">Target Penerima Informasi</label>
                  {isSuperAdmin ? (
                    <div className="space-y-2.5">
                      <select
                        value={annTargetScope}
                        onChange={(e) =>
                          setAnnTargetScope(e.target.value as AnnouncementTargetScope)
                        }
                        className="field"
                      >
                        <option value="semua">Semua Anggota (Satgas &amp; Satlinmas)</option>
                        <option value="satgas">Khusus Satgas Linmas Kecamatan</option>
                        <option value="satlinmas">Khusus Satlinmas (Semua Kelurahan)</option>
                        <option value="kelurahan">Satlinmas Kelurahan Tertentu</option>
                      </select>

                      {annTargetScope === 'kelurahan' && (
                        <>
                          <select
                            value={annTargetKelurahan}
                            onChange={(e) => setAnnTargetKelurahan(e.target.value as Kelurahan)}
                            className="field"
                          >
                            {KELURAHAN_LIST.map((kel) => (
                              <option key={kel} value={kel}>
                                Satlinmas Kelurahan {kel}
                              </option>
                            ))}
                          </select>
                          <p className="text-[11px] leading-snug text-slate-500">
                            Hanya tampil di dashboard anggota Satlinmas Kelurahan{' '}
                            <strong>{annTargetKelurahan}</strong> (tidak terlihat oleh kelurahan
                            lain maupun Satgas Kecamatan).
                          </p>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-950">
                      <span>Anggota Satlinmas Kel. {user.kelurahan}</span>
                      <Lock className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                    </div>
                  )}
                </div>

                <div>
                  <label className="field-label">Judul Informasi *</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="Contoh: Jadwal Daftar Ulang / Rapat Koordinasi Tahunan"
                    className="field"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="field-label">Tanggal Acara / Batas Waktu</label>
                    <input
                      type="date"
                      value={annEventDate}
                      onChange={(e) => setAnnEventDate(e.target.value)}
                      className="field"
                    />
                  </div>
                  <div>
                    <label className="field-label">Waktu / Jam (Opsional)</label>
                    <input
                      type="text"
                      value={annEventTime}
                      onChange={(e) => setAnnEventTime(e.target.value)}
                      placeholder="Contoh: 09.00 WIB - Selesai"
                      className="field"
                    />
                  </div>
                </div>

                <div>
                  <label className="field-label">Lokasi / Tempat (Opsional)</label>
                  <input
                    type="text"
                    value={annLocation}
                    onChange={(e) => setAnnLocation(e.target.value)}
                    placeholder="Contoh: Aula Kantor Kecamatan Mandalajati"
                    className="field"
                  />
                </div>

                <div>
                  <label className="field-label">Isi Pengumuman / Ketentuan Lengkap *</label>
                  <textarea
                    rows={4}
                    required
                    minLength={5}
                    value={annContent}
                    onChange={(e) => setAnnContent(e.target.value)}
                    placeholder="Tuliskan rincian acara, berkas yang harus dibawa saat daftar ulang, agenda rapat, atau instruksi khusus..."
                    className="field"
                  />
                </div>

                <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={annIsImportant}
                    onChange={(e) => setAnnIsImportant(e.target.checked)}
                    className="h-4 w-4 accent-emerald-700 rounded"
                  />
                  <span>Tandai sebagai Informasi Prioritas / Penting</span>
                </label>

                <button
                  type="submit"
                  disabled={annSending}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-xs font-bold text-white shadow-lg shadow-emerald-800/20 hover:bg-emerald-900 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  {annSending ? 'Mengirim Informasi...' : 'Kirim Informasi Khusus'}
                </button>
              </form>
              )}

              <div
                className={`space-y-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm ${
                  isSuperAdmin || (user.role === 'admin_kelurahan' && Boolean(user.kelurahan))
                    ? 'lg:col-span-7'
                    : 'lg:col-span-12'
                }`}
              >
                {!isSuperAdmin && (
                  <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    <p>
                      Pengumuman dan informasi khusus hanya dibuat langsung dari{' '}
                      <strong>Dashboard Super Admin</strong> Kecamatan Mandalajati. Halaman ini
                      menampilkan informasi resmi yang ditujukan untuk kelurahan Anda.
                    </p>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-extrabold text-ink-950">
                      Daftar Informasi Khusus ({specialAnnouncements.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      {isSuperAdmin
                        ? 'Menampilkan seluruh informasi khusus untuk Satgas & Satlinmas.'
                        : `Informasi resmi untuk Satlinmas Kel. ${user.kelurahan} & pengumuman umum kecamatan.`}
                    </p>
                  </div>
                  {isSuperAdmin && (
                    <select
                      value={annFilterTarget}
                      onChange={(e) => setAnnFilterTarget(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700"
                    >
                      <option value="Semua">Semua Target</option>
                      <option value="semua">Semua Anggota</option>
                      <option value="satgas">Satgas Kecamatan</option>
                      <option value="satlinmas">Satlinmas Kelurahan</option>
                      <option value="kelurahan">Kelurahan Tertentu</option>
                    </select>
                  )}
                </div>

                {(() => {
                  const visibleList = specialAnnouncements.filter((item) =>
                    annFilterTarget === 'Semua' ? true : item.targetScope === annFilterTarget
                  );
                  if (visibleList.length === 0) {
                    return (
                      <p className="rounded-2xl border border-dashed border-slate-200 py-14 text-center text-xs text-slate-500">
                        Belum ada informasi khusus yang dibuat.
                      </p>
                    );
                  }
                  return (
                    <div className="space-y-3 max-h-[620px] overflow-y-auto pr-1">
                      {visibleList.map((ann) => {
                        const targetBadge =
                          ann.targetScope === 'semua'
                            ? 'Semua (Satgas & Satlinmas)'
                            : ann.targetScope === 'satgas'
                              ? 'Satgas Linmas Kecamatan'
                              : ann.targetScope === 'satlinmas'
                                ? 'Semua Satlinmas Kelurahan'
                                : `Satlinmas Kel. ${ann.targetKelurahan}`;
                        const canDelete = isSuperAdmin;
                        return (
                          <article
                            key={ann.id}
                            className={`rounded-2xl border p-4 space-y-2 ${
                              ann.isImportant
                                ? 'border-amber-300 bg-amber-50/40'
                                : 'border-slate-200 bg-slate-50/60'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {ann.isImportant && (
                                  <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-extrabold text-ink-950 uppercase">
                                    Penting
                                  </span>
                                )}
                                <span className="rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-900">
                                  {ann.category}
                                </span>
                                <span className="rounded-full bg-ink-950 px-2.5 py-0.5 text-[10px] font-bold text-mint-300">
                                  Target: {targetBadge}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[11px] text-slate-500">
                                  {formatDateIndo(ann.createdAt, true)}
                                </span>
                                {canDelete && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSpecialAnnouncement(ann.id)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                                    title="Hapus informasi ini"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    Hapus
                                  </button>
                                )}
                              </div>
                            </div>

                            <h4 className="font-display text-sm font-extrabold text-ink-950">
                              {ann.title}
                            </h4>

                            {(ann.eventDate || ann.eventTime || ann.location) && (
                              <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-700">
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
                            <p className="text-[11px] text-slate-500">
                              Dikirim oleh: <strong>{ann.createdByName}</strong>
                              {ann.createdByKelurahan
                                ? ` (Admin Satlinmas Kel. ${ann.createdByKelurahan})`
                                : ' (Super Admin Kecamatan)'}
                            </p>
                          </article>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* TAB: DATA KASI TRANTIB / KASI PEMERINTAHAN & TTE ELEKTRONIK */}
          {activeTab === 'tte' && canManageUsers && (
            <Suspense fallback={<LazyPanelFallback label="Memuat pengaturan TTE..." />}>
              <TteSettingsPanel user={user} />
            </Suspense>
          )}

          {/* Tab chat koordinasi */}
          {activeTab === 'koordinasi' && (
            <Suspense fallback={<LazyPanelFallback label="Memuat chat koordinasi..." />}>
              <InternalChatPanel
                onUnreadChange={setInternalChatUnread}
                focusChannel={focusChannel}
                focusPeerName={focusPeerName}
                focusNonce={navNonce}
              />
            </Suspense>
          )}

          {/* Tab pop-up beranda */}
          {activeTab === 'popup_home' && isSuperAdmin && (
            <Suspense fallback={<LazyPanelFallback label="Memuat pengelola pop-up..." />}>
              <HomePopupManagerPanel onCountChange={setHomePopupCount} />
            </Suspense>
          )}

          {/* TAB: PENGATURAN SITUS, HALAMAN KUSTOM & API KEY (KHUSUS SUPER ADMIN) */}
          {activeTab === 'site_config' && isSuperAdmin && (
            <div className="space-y-6">
              <Suspense fallback={<LazyPanelFallback label="Memuat pengaturan situs..." />}>
                <SiteConfigManagerPanel initialSubTab={siteConfigInitialTab} />
              </Suspense>
              <Suspense fallback={<LazyPanelFallback label="Memuat pengelola zona rawan bencana..." />}>
                <AdminHazardZonesPanel isSuperAdmin={isSuperAdmin} />
              </Suspense>
            </div>
          )}

          {/* Tab kesehatan website dan server */}
          {activeTab === 'system_health' && isSuperAdmin && (
            <Suspense fallback={<LazyPanelFallback label="Memeriksa kesehatan server..." />}>
              <SystemHealthPanel />
            </Suspense>
          )}

          {activeTab === 'maintenance' && isSuperAdmin && (
            <div className="space-y-5">
              <div
                className={`border rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  maintenance.enabled
                    ? 'bg-amber-50 border-amber-300'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
                      maintenance.enabled
                        ? 'bg-amber-500 text-slate-950 border-amber-600/30'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    <Wrench className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg font-extrabold text-slate-900">
                        Pengaturan Halaman Maintenance
                      </h2>
                      <span
                        className={`px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold border ${
                          maintenance.enabled
                            ? 'bg-amber-500/20 text-amber-950 border-amber-500/50'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        {maintenance.enabled ? 'SEDANG AKTIF' : 'TIDAK AKTIF (NORMAL)'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                      {maintenance.enabled
                        ? 'Saat Mode Maintenance aktif, warga, anggota, dan admin kelurahan otomatis diarahkan ke halaman pemeliharaan khusus. Super Admin tetap memiliki akses penuh ke dashboard.'
                        : 'Aktifkan Mode Maintenance saat Anda melakukan pembaruan aplikasi, backup database, atau perbaikan sistem di XAMPP/hosting agar pengunjung melihat informasi resmi.'}
                    </p>
                  </div>
                </div>

                <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2.5 sm:shrink-0">
                  <Link
                    to="/maintenance"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Pratinjau Halaman
                  </Link>
                  <button
                    type="button"
                    disabled={maintSaving}
                    onClick={() => handleSaveMaintenance(!maintenance.enabled)}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60 ${
                      maintenance.enabled
                        ? 'bg-emerald-800 hover:bg-emerald-900 text-white'
                        : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                    }`}
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    {maintSaving
                      ? 'Menyimpan...'
                      : maintenance.enabled
                        ? 'Nonaktifkan Maintenance & Buka Portal'
                        : 'Aktifkan Mode Maintenance'}
                  </button>
                </div>
              </div>

              {maintNotice && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{maintNotice}</span>
                </div>
              )}

              {maintError && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
                  {maintError}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSaveMaintenance(maintenance.enabled);
                }}
                className="bg-white border border-slate-200/80 rounded-3xl p-6 space-y-4"
              >
                <div>
                  <h3 className="font-display font-bold text-sm text-slate-900">
                    Kustomisasi Konten Halaman Maintenance
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ubah judul, pesan informasi, dan estimasi waktu selesai pemeliharaan yang tampil
                    di halaman khusus maintenance.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Judul Halaman Maintenance
                  </label>
                  <input
                    type="text"
                    required
                    minLength={5}
                    maxLength={140}
                    value={maintTitle}
                    onChange={(e) => setMaintTitle(e.target.value)}
                    placeholder="Contoh: Sistem Sedang Dalam Pemeliharaan (Maintenance)"
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Pesan Pemeliharaan untuk Masyarakat &amp; Personel
                  </label>
                  <textarea
                    rows={4}
                    required
                    minLength={10}
                    maxLength={800}
                    value={maintMessage}
                    onChange={(e) => setMaintMessage(e.target.value)}
                    placeholder="Jelaskan alasan pemeliharaan dan imbauan untuk menghubungi posko darurat bila mendesak..."
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Estimasi Selesai Pemeliharaan (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={maintEta}
                    onChange={(e) => setMaintEta(e.target.value)}
                    placeholder="Contoh: Senin, 14 Desember 2026 pukul 18:00 WIB"
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
                  />
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
                  <p className="font-bold text-slate-800">Catatan Keamanan Akses:</p>
                  <p>
                    Selama Mode Maintenance aktif, halaman <span className="font-mono">/masuk</span>{' '}
                    dan dashboard <span className="font-mono">/admin</span> tetap dapat diakses oleh
                    Super Admin Kecamatan untuk memantau dan menonaktifkan kembali maintenance.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                  <button
                    type="submit"
                    disabled={maintSaving}
                    className="px-4 py-2.5 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                  >
                    Simpan Teks Saja
                  </button>
                  {!maintenance.enabled && (
                    <button
                      type="button"
                      disabled={maintSaving}
                      onClick={() => handleSaveMaintenance(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-600 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      Simpan &amp; Aktifkan Maintenance
                    </button>
                  )}
                </div>
              </form>
            </div>
          )}
          </div>
        </div>
      </div>

      {printReport && (
        <Suspense fallback={null}>
          <ReceiptModal
            report={printReport}
            mode="full"
            onClose={() => setPrintReport(null)}
          />
        </Suspense>
      )}

      {printRecapType && (
        <Suspense fallback={null}>
          <RecapPrintModal
            type={printRecapType}
            user={user}
            activities={activities}
            attendanceRecords={attendanceRecords}
            initialUnitFilter={
              printRecapType === 'kegiatan' ? actFilterUnit : attFilterUnit
            }
            initialJenisFilter={actFilterJenis}
            initialStatusFilter={actFilterStatus}
            initialShiftFilter={attFilterShift}
            initialKetepatanFilter={attFilterKetepatan}
            initialAnggotaFilter={printAnggotaFilter}
            onClose={() => {
              setPrintRecapType(null);
              setPrintAnggotaFilter('Semua');
            }}
          />
        </Suspense>
      )}

      {/* Modal Edit Laporan Kegiatan Anggota */}
      {editingActivity && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
            role="dialog"
            aria-modal="true"
          >
            <form
              onSubmit={handleSaveEditActivity}
              className="max-h-[calc(100dvh-2rem)] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6"
            >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono font-bold text-emerald-800 uppercase tracking-wider">
                  Edit Laporan Kegiatan
                </p>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {editingActivity.namaAnggota} ·{' '}
                  {editingActivity.unitTugas === 'Satgas Linmas Kecamatan'
                    ? 'Kecamatan'
                    : `Kel. ${editingActivity.unitTugas}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingActivity(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Judul Kegiatan
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={editActJudul}
                onChange={(e) => setEditActJudul(e.target.value)}
                className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jenis Kegiatan
                </label>
                <select
                  value={editActJenis}
                  onChange={(e) => setEditActJenis(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                >
                  {jenisKegiatanOptions.map((j) => (
                    <option key={j} value={j}>
                      {j}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Lokasi Kegiatan
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={editActLokasi}
                  onChange={(e) => setEditActLokasi(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
            </div>

            {editActJenis === 'Lainnya' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Keterangan Jenis Lainnya
                </label>
                <input
                  type="text"
                  required
                  value={editActJenisLainnya}
                  onChange={(e) => setEditActJenisLainnya(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Deskripsi Kegiatan
              </label>
              <textarea
                rows={3}
                value={editActDeskripsi}
                onChange={(e) => setEditActDeskripsi(e.target.value)}
                className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingActivity(null)}
                disabled={editActSaving}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={editActSaving}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-xl cursor-pointer"
              >
                {editActSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
            </form>
          </div>
        </ModalPortal>
      )}

      <AdminBulkDeleteModal
        open={bulkDeleteTarget !== null}
        initialTarget={bulkDeleteTarget || 'reports'}
        reports={reports}
        activities={activities}
        findings={patrolFindings}
        onClose={() => setBulkDeleteTarget(null)}
        onDeleted={(target, deletedIds, message) => {
          const idSet = new Set(deletedIds);
          if (target === 'reports') {
            setReports((prev) => prev.filter((r) => !idSet.has(r.id)));
          } else if (target === 'activities') {
            setActivities((prev) => prev.filter((a) => !idSet.has(a.id)));
          } else {
            setPatrolFindings((prev) => prev.filter((p) => !idSet.has(p.id)));
          }
          setStatusMsg(message);
        }}
      />

      {/* Modal Konfirmasi Hapus Laporan Kegiatan */}
      {confirmDeleteActivity && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-mono font-bold text-red-700 uppercase tracking-wider">
                  Konfirmasi Hapus Kegiatan
                </p>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Hapus Laporan Kegiatan Ini?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDeleteActivity(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Anda akan menghapus laporan kegiatan <strong>{confirmDeleteActivity.judul}</strong> oleh{' '}
              <strong>{confirmDeleteActivity.namaAnggota}</strong>. Tindakan ini bersifat permanen.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteActivity(null)}
                disabled={deletingActivity}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteActivity}
                disabled={deletingActivity}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-xl cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deletingActivity ? 'Menghapus...' : 'Ya, Hapus Kegiatan'}
              </button>
            </div>
            </div>
          </div>
        </ModalPortal>
      )}
      {/* Modal Konfirmasi Hapus Akun Pengguna */}
      {confirmDeleteUser && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono font-bold text-red-700 uppercase tracking-wider">
                  Konfirmasi Hapus Akun
                </p>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Hapus Akun @{confirmDeleteUser.username}?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDeleteUser(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Akun milik <strong>{confirmDeleteUser.namaLengkap}</strong> akan dihapus permanen
              beserta seluruh sesi aktifnya.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteUser(null)}
                disabled={deletingUser}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteUser}
                disabled={deletingUser}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-xl cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deletingUser ? 'Menghapus...' : 'Ya, Hapus Akun'}
              </button>
            </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal Pratinjau & Unduh PDF KTA */}
      {previewKta && (
        <Suspense fallback={null}>
          <KtaCardModal kta={previewKta} onClose={() => setPreviewKta(null)} />
        </Suspense>
      )}

      {/* Modal Konfirmasi Hapus KTA */}
      {confirmDeleteKta && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono font-bold text-red-700 uppercase tracking-wider">
                  Konfirmasi Hapus KTA
                </p>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Hapus KTA {confirmDeleteKta.nomorKta}?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDeleteKta(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Kartu Tanda Anggota milik <strong>{confirmDeleteKta.namaLengkap}</strong> akan
              dihapus permanen dari direktori KTA.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteKta(null)}
                disabled={deletingKta}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteKta}
                disabled={deletingKta}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-xl cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deletingKta ? 'Menghapus...' : 'Ya, Hapus KTA'}
              </button>
            </div>
            </div>
          </div>
        </ModalPortal>
      )}
      {/* Modal Konfirmasi Akhiri Chat */}
      {confirmCloseChat && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-mono font-bold text-amber-700 uppercase tracking-wider">
                    Konfirmasi Akhiri Chat
                  </p>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Akhiri chat dengan {confirmCloseChat.wargaName}?
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmCloseChat(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Percakapan ini akan ditutup sehingga warga dan admin tidak dapat mengirim pesan lagi,
                dan otomatis dipindahkan ke <strong>Arsip Chat</strong>.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmCloseChat(null)}
                  disabled={closingChat}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmCloseChat}
                  disabled={closingChat}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-60 rounded-xl cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  {closingChat ? 'Menutup...' : 'Ya, Akhiri Chat'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal Konfirmasi Hapus Chat */}
      {confirmDeleteChat && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-mono font-bold text-red-700 uppercase tracking-wider">
                    Konfirmasi Hapus Chat
                  </p>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Hapus percakapan {confirmDeleteChat.wargaName}?
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteChat(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {isChatSessionLockedForUser(confirmDeleteChat, user) ? (
                  <>
                    Percakapan bersama <strong>{confirmDeleteChat.wargaName}</strong> sudah dialihkan
                    dan sedang ditangani unit lain. Menghapus hanya akan{' '}
                    <strong>menghilangkan chat dari dashboard Anda</strong>. Petugas tujuan tetap
                    menangani percakapan bersama warga.
                  </>
                ) : (
                  <>
                    Sesi percakapan bersama <strong>{confirmDeleteChat.wargaName}</strong> beserta
                    seluruh riwayat pesannya akan dihapus permanen.
                  </>
                )}
              </p>
              {chatError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {chatError}
                </div>
              )}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteChat(null)}
                  disabled={deletingChat}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteChat}
                  disabled={deletingChat}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-xl cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {deletingChat ? 'Menghapus...' : 'Ya, Hapus Chat'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
      {convertChatOpen && selectedChatSession && (
        <ModalPortal>
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => !convertingChat && setConvertChatOpen(false)}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl"
            >
              <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 border border-sky-200 text-sky-800">
                    <FilePlus2 className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-bold text-slate-900 truncate">
                      Konversi Chat ke Tiket Laporan
                    </h3>
                    <p className="text-[11px] text-slate-500 truncate">
                      Pelapor: {selectedChatSession.wargaName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={convertingChat}
                  onClick={() => setConvertChatOpen(false)}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleConvertChatToReport} className="space-y-3.5 p-5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Judul Laporan *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={5}
                    value={convertChatForm.judul}
                    onChange={(e) =>
                      setConvertChatForm((f) => ({ ...f, judul: e.target.value }))
                    }
                    className="field text-xs"
                    placeholder="Ringkasan kejadian dari percakapan warga..."
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Kelurahan *
                    </label>
                    <select
                      value={convertChatForm.kelurahan}
                      onChange={(e) =>
                        setConvertChatForm((f) => ({
                          ...f,
                          kelurahan: e.target.value as Kelurahan,
                        }))
                      }
                      className="field text-xs"
                    >
                      {KELURAHAN_LIST.map((k) => (
                        <option key={k} value={k}>
                          Kel. {k}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Tingkat Urgensi *
                    </label>
                    <select
                      value={convertChatForm.urgensi}
                      onChange={(e) =>
                        setConvertChatForm((f) => ({
                          ...f,
                          urgensi: e.target.value as Urgensi,
                        }))
                      }
                      className="field text-xs"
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
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Kategori Kejadian *
                  </label>
                  <select
                    value={convertChatForm.jenisLaporan}
                    onChange={(e) =>
                      setConvertChatForm((f) => ({
                        ...f,
                        jenisLaporan: e.target.value,
                      }))
                    }
                    className="field text-xs"
                  >
                    {JENIS_LAPORAN_LIST.map((j) => (
                      <option key={j} value={j}>
                        {j}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Lokasi Kejadian *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={convertChatForm.lokasi}
                    onChange={(e) =>
                      setConvertChatForm((f) => ({ ...f, lokasi: e.target.value }))
                    }
                    className="field text-xs"
                    placeholder="Contoh: Jl. Pasir Impun RW 04 depan masjid..."
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Kronologi / Transkrip Chat *
                  </label>
                  <textarea
                    rows={4}
                    required
                    minLength={5}
                    value={convertChatForm.deskripsi}
                    onChange={(e) =>
                      setConvertChatForm((f) => ({ ...f, deskripsi: e.target.value }))
                    }
                    className="field text-xs"
                  />
                </div>

                {chatMessages.some((m) => Boolean(m.imageUrl)) && (
                  <label className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={convertChatForm.includePhotos}
                      onChange={(e) =>
                        setConvertChatForm((f) => ({ ...f, includePhotos: e.target.checked }))
                      }
                      className="rounded border-emerald-300 text-emerald-700 focus:ring-emerald-600"
                    />
                    <span>
                      Sertakan foto bukti dari chat ({chatMessages.filter((m) => Boolean(m.imageUrl)).length} foto, maks. 3)
                    </span>
                  </label>
                )}

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={convertingChat}
                    onClick={() => setConvertChatOpen(false)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={convertingChat}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-ink-950 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                  >
                    <FilePlus2 className="h-3.5 w-3.5 text-mint-300" />
                    {convertingChat ? 'Membuat Tiket...' : 'Buat Tiket Resmi'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}
      {followUpOpen && selectedChatSession && (
        <ModalPortal>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="follow-up-modal-title"
            className="fixed inset-0 z-[115] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
            onClick={() => !sendingFollowUp && setFollowUpOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3 border-b border-amber-700 bg-amber-600 px-5 py-4 text-white">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase">
                    <ArrowUp className="h-3 w-3" />
                    Percepatan Penanganan
                  </span>
                  <h3 id="follow-up-modal-title" className="mt-1.5 text-base font-extrabold">
                    Follow Up Laporan ke Admin Kelurahan
                  </h3>
                  <p className="text-[11px] text-amber-50">
                    Mengirim resi &amp; notifikasi prioritas dari sesi chat{' '}
                    <span className="font-bold">{selectedChatSession.wargaName}</span>: laporan
                    otomatis naik paling atas di Super Admin &amp; Admin Kelurahan terkait.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => !sendingFollowUp && setFollowUpOpen(false)}
                  className="rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25 cursor-pointer"
                  aria-label="Tutup modal follow up"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitFollowUp} className="space-y-4 p-5">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold tracking-wider text-slate-600 uppercase">
                    Cari &amp; Pilih Laporan / Tiket
                  </label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={followUpSearch}
                      onChange={(e) => setFollowUpSearch(e.target.value)}
                      placeholder="Ketik nomor tiket (SMJ-...), judul, nama pelapor, atau kelurahan..."
                      className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-ink-950 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>
                </div>

                <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50/70 p-2">
                  {followUpCandidates.length === 0 ? (
                    <div className="py-6 px-3 text-center text-xs text-slate-500">
                      Pelapor belum menyebutkan nomor resi/tiket laporan di chat dan tidak ditemukan
                      laporan pada akun/email pelapor ini. Minta nomor tiket atau gunakan{' '}
                      <span className="font-bold">Jadikan Tiket</span> jika belum ada tiket.
                    </div>
                  ) : (
                    followUpCandidates.map((r) => {
                      const active = followUpReportId === r.id;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setFollowUpReportId(r.id)}
                          className={`w-full rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                            active
                              ? 'border-amber-500 bg-amber-50 shadow-sm ring-1 ring-amber-400'
                              : 'border-slate-200 bg-white hover:border-amber-300 hover:bg-amber-50/40'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono font-bold text-emerald-800">
                              {r.ticketNumber}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {r.lastFollowUpAt && (
                                <span className="rounded-full bg-amber-500 px-1.5 py-0.5 font-mono text-[9px] font-bold text-white">
                                  FU ×{r.followUpCount || 1}
                                </span>
                              )}
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                                Kel. {r.kelurahan}
                              </span>
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                                {r.tahap}
                              </span>
                            </div>
                          </div>
                          <p className="mt-1 line-clamp-1 text-xs font-bold text-ink-950">
                            {r.judul}
                          </p>
                          <p className="mt-0.5 text-[10.5px] text-slate-500">
                            Pelapor: {r.namaPelapor} · Urgensi: {r.urgensi}
                          </p>
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold tracking-wider text-slate-600 uppercase">
                    Catatan / Instruksi Percepatan
                  </label>
                  <textarea
                    rows={3}
                    value={followUpNote}
                    onChange={(e) => setFollowUpNote(e.target.value)}
                    placeholder="Tuliskan instruksi percepatan untuk Admin Kelurahan..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-ink-950 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                {chatError && (
                  <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                    {chatError}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    disabled={sendingFollowUp}
                    onClick={() => setFollowUpOpen(false)}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={sendingFollowUp || !followUpReportId}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-extrabold text-white transition-colors hover:bg-amber-700 disabled:opacity-60"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                    {sendingFollowUp ? 'Mengirim Follow Up...' : 'Kirim Follow Up'}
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
      {previewAttendance && (
        <ModalPortal>
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setPreviewAttendance(null)}
            className="fixed inset-0 z-[125] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-2xl w-full overflow-hidden rounded-3xl border border-white/15 bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 bg-slate-950 text-white">
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{previewAttendance.namaAnggota}</p>
                  <p className="text-[11px] text-slate-300 font-mono tabular-nums">
                    {formatDateIndo(previewAttendance.waktuMasuk, true)} · {previewAttendance.shift} (
                    {previewAttendance.jamShift})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewAttendance(null)}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="bg-slate-950/95 p-4 max-h-[58vh] overflow-y-auto">
                {previewAttendance.foto_bukti_pulang ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5 text-center">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                        Selfie Datang
                      </p>
                      <img
                        src={previewAttendance.foto_bukti || previewAttendance.fotoUrl}
                        alt={`Selfie datang ${previewAttendance.namaAnggota}`}
                        className="mx-auto max-h-[42vh] w-auto rounded-2xl object-contain border border-white/10"
width={640} height={400} />
                    </div>
                    <div className="space-y-1.5 text-center">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-teal-300">
                        Selfie Pulang (Akhiri Piket)
                      </p>
                      <img
                        src={previewAttendance.foto_bukti_pulang}
                        alt={`Selfie pulang ${previewAttendance.namaAnggota}`}
                        className="mx-auto max-h-[42vh] w-auto rounded-2xl object-contain border border-teal-400/30"
width={640} height={400} />
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-center">
                    <img
                      src={previewAttendance.foto_bukti || previewAttendance.fotoUrl}
                      alt={`Selfie absensi ${previewAttendance.namaAnggota}`}
                      className="max-h-[52vh] w-auto rounded-2xl object-contain border border-white/10"
width={640} height={400} />
                  </div>
                )}
              </div>
              <div className="p-4 space-y-3 bg-white max-h-[36vh] overflow-y-auto">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold border ${
                      (previewAttendance.metode_absen ||
                        (previewAttendance.faceVerified ? 'wajah' : 'manual')) === 'wajah'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-slate-100 text-slate-700 border-slate-300'
                    }`}
                  >
                    Datang:{' '}
                    {(previewAttendance.metode_absen ||
                      (previewAttendance.faceVerified ? 'wajah' : 'manual')) === 'wajah'
                      ? 'Verifikasi Wajah AI'
                      : 'Absensi Manual'}
                  </span>
                  {previewAttendance.metode_absen_pulang && (
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold border ${
                        previewAttendance.metode_absen_pulang === 'wajah'
                          ? 'bg-teal-50 text-teal-800 border-teal-200'
                          : 'bg-slate-100 text-slate-700 border-slate-300'
                      }`}
                    >
                      Pulang:{' '}
                      {previewAttendance.metode_absen_pulang === 'wajah'
                        ? 'Verifikasi Wajah AI'
                        : 'Manual'}
                    </span>
                  )}
                  {previewAttendance.isWfh && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                      <Home className="w-3.5 h-3.5" />
                      Mode WFH Khusus P3K
                    </span>
                  )}
                  <span className="text-slate-500 font-medium">
                    {previewAttendance.unitTugas || previewAttendance.kelurahan || 'Satgas Linmas Kecamatan'}
                  </span>
                </div>
                {(typeof previewAttendance.skor_kemiripan === 'number' ||
                  typeof previewAttendance.skor_liveness === 'number' ||
                  typeof previewAttendance.skor_antispoof === 'number') && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Skor Biometrik Absen Datang
                    </p>
                    <div className="grid grid-cols-3 gap-2.5 text-center font-mono tabular-nums">
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
                        <p className="text-[10px] font-bold uppercase text-emerald-700">Kemiripan</p>
                        <p className="text-base font-extrabold text-emerald-950">
                          {typeof previewAttendance.skor_kemiripan === 'number'
                            ? `${previewAttendance.skor_kemiripan}%`
                            : '—'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-2.5">
                        <p className="text-[10px] font-bold uppercase text-sky-700">Liveness</p>
                        <p className="text-base font-extrabold text-sky-950">
                          {typeof previewAttendance.skor_liveness === 'number'
                            ? `${previewAttendance.skor_liveness}%`
                            : '—'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-2.5">
                        <p className="text-[10px] font-bold uppercase text-teal-700">Anti-Spoof</p>
                        <p className="text-base font-extrabold text-teal-950">
                          {typeof previewAttendance.skor_antispoof === 'number'
                            ? `${previewAttendance.skor_antispoof}%`
                            : '—'}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
                {(typeof previewAttendance.skor_kemiripan_pulang === 'number' ||
                  typeof previewAttendance.skor_liveness_pulang === 'number' ||
                  typeof previewAttendance.skor_antispoof_pulang === 'number') && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-teal-700">
                      Skor Biometrik Absen Pulang (Akhiri Piket)
                    </p>
                    <div className="grid grid-cols-3 gap-2.5 text-center font-mono tabular-nums">
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
                        <p className="text-[10px] font-bold uppercase text-emerald-700">Kemiripan</p>
                        <p className="text-base font-extrabold text-emerald-950">
                          {typeof previewAttendance.skor_kemiripan_pulang === 'number'
                            ? `${previewAttendance.skor_kemiripan_pulang}%`
                            : '—'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-2.5">
                        <p className="text-[10px] font-bold uppercase text-sky-700">Liveness</p>
                        <p className="text-base font-extrabold text-sky-950">
                          {typeof previewAttendance.skor_liveness_pulang === 'number'
                            ? `${previewAttendance.skor_liveness_pulang}%`
                            : '—'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-2.5">
                        <p className="text-[10px] font-bold uppercase text-teal-700">Anti-Spoof</p>
                        <p className="text-base font-extrabold text-teal-950">
                          {typeof previewAttendance.skor_antispoof_pulang === 'number'
                            ? `${previewAttendance.skor_antispoof_pulang}%`
                            : '—'}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
                {previewAttendance.wfhKeterangan && (
                  <p className="text-xs text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-xl px-3 py-2">
                    <span className="font-bold">Keterangan WFH:</span> {previewAttendance.wfhKeterangan}
                  </p>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
      {previewFaceRefUser && previewFaceRefUser.faceSampleUrl && (
        <ModalPortal>
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setPreviewFaceRefUser(null)}
            className="fixed inset-0 z-[126] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md overflow-hidden rounded-3xl border border-white/15 bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-950 px-5 py-3.5 text-white">
                <div className="min-w-0">
                  <p className="text-[10px] font-mono font-bold tracking-wider text-emerald-300 uppercase">
                    Foto Acuan Wajah Terdaftar
                  </p>
                  <p className="truncate text-sm font-bold">{previewFaceRefUser.namaLengkap}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewFaceRefUser(null)}
                  className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
                  aria-label="Tutup foto acuan wajah"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex items-center justify-center bg-slate-950/95 p-4">
                <img
                  src={previewFaceRefUser.faceSampleUrl}
                  alt={`Foto acuan wajah ${previewFaceRefUser.namaLengkap}`}
                  className="max-h-[52vh] w-auto rounded-2xl border border-white/15 object-contain"
width={640} height={400} />
              </div>
              <div className="space-y-2.5 bg-white p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 font-mono text-[11px] font-bold text-teal-900">
                    <ScanFace className="h-3.5 w-3.5" />
                    {previewFaceRefUser.faceSampleCount || 1} sampel tersimpan
                  </span>
                  {previewFaceRefUser.faceRegisteredAt && (
                    <span className="font-mono text-[11px] text-slate-500">
                      Daftar: {formatDateIndo(previewFaceRefUser.faceRegisteredAt, true)}
                    </span>
                  )}
                </div>
                <p className="text-[11px] leading-relaxed text-slate-600">
                  Pastikan wajah acuan di atas sesuai dengan identitas pemilik akun{' '}
                  <strong>@{previewFaceRefUser.username}</strong>. Jika tidak sesuai, gunakan tombol{' '}
                  <strong>Reset Wajah</strong> atau <strong>Izinkan Ubah Wajah</strong>.
                </p>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      <ChatTransferModal
        open={showTransferChatModal}
        session={selectedChatSession}
        currentUser={user}
        busy={transferringChat}
        onClose={() => setShowTransferChatModal(false)}
        onSubmit={handleTransferChat}
      />
      <DeviceLockModal
        user={deviceLockUser}
        onClose={() => setDeviceLockUser(null)}
        onUpdated={() => {
          void fetchUsers();
        }}
      />
      </div>
    </div>
  );
}
