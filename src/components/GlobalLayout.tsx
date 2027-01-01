import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Accessibility,
  AlertTriangle,
  ArrowUp,
  Bell,
  Calendar,
  CalendarClock,
  CheckCheck,
  Clock,
  Globe,
  Info,
  Instagram,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Megaphone,
  Menu,
  Moon,
  Phone,
  Radio,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
  User as UserIcon,
  UserPlus,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useAccessibility } from '../context/AccessibilityContext';
import { PwaInstallBanner } from './PwaInstallBanner';
import { formatDateIndo, getDashboardRouteForRole } from '../lib/api';
import {
  getNotificationActionLabel,
  getNotificationBadgeHeading,
  resolveNotificationTarget,
} from '../lib/notificationNavigation';
import {
  buildWaUrl,
  notifySiteConfigUpdated,
  sanitizePublicHref,
  getPageText,
  isSectionVisible,
  usePublicSiteConfig,
} from '../lib/siteConfig';
import { isLinmasRwMember, ReportNotification, type SiteConfig } from '../types';
import { HorizontalLogo, LinmasEmblem } from './LinmasLogo';
import { EASE_OUT } from './ui/motion';
const FloatingLiveChat = React.lazy(() =>
  import('./FloatingLiveChat').then((m) => ({ default: m.FloatingLiveChat }))
);
import { ModalPortal } from './ModalPortal';
import { useConfirm } from './ConfirmProvider';
import { DevicePermissionsCard } from './DevicePermissionsCard';
import { ThemeBanner } from './ThemeBanner';
import { ThemeAmbientEffects, ThemeHeaderDecorations } from './ThemeAmbientEffects';

const ID_DATE_FULL_FMT = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  weekday: 'long',
  day: '2-digit',
  month: 'long',
  year: 'numeric',
});

const ID_DATE_SHORT_FMT = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const WIB_TIME_PARTS_FMT = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jakarta',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function getWibClockSnapshot(now: Date) {
  const parts = WIB_TIME_PARTS_FMT.formatToParts(now);
  const getPart = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  const hours = getPart('hour');
  const minutes = getPart('minute');
  const seconds = getPart('second');
  const hourNum = Number(hours);
  const shiftLabel =
    hourNum >= 7 && hourNum < 19 ? 'Piket Pagi (07:00–19:00)' : 'Piket Malam (19:00–07:00)';
  return {
    datePart: ID_DATE_FULL_FMT.format(now),
    dateShort: ID_DATE_SHORT_FMT.format(now),
    hours,
    minutes,
    seconds,
    shiftLabel,
  };
}

const TopUtilityClockStrip = React.memo(function TopUtilityClockStrip() {
  const [snap, setSnap] = useState(() => getWibClockSnapshot(new Date()));
  const { settings, toggleColorMode, togglePanel, activeA11yCount } = useAccessibility();

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      setSnap(getWibClockSnapshot(new Date()));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="no-print theme-utility-strip relative z-50 overflow-hidden text-slate-300">
      <div className="container-shell flex h-9 items-center justify-between gap-3 lg:h-10">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/5">
            <Calendar className="h-3 w-3 text-mint-400" />
          </span>
          <span className="truncate font-mono text-[11px] font-medium tracking-tight text-slate-200 tabular-nums sm:hidden">
            {snap.dateShort}
          </span>
          <span className="hidden truncate font-mono text-[11px] font-medium tracking-tight text-slate-200 tabular-nums sm:inline lg:text-xs">
            {snap.datePart}
          </span>
        </div>

        <div className="hidden items-center gap-2.5 text-[11px] text-slate-300 md:flex lg:text-xs">
          <ShieldCheck className="h-3.5 w-3.5 text-mint-400" />
          <span className="tracking-wide">
            Pemerintah Kota Bandung
            <span className="mx-2 text-slate-600">/</span>
            Satgas Linmas Mandalajati
          </span>
          <span className="ml-1 inline-flex items-center gap-1.5 rounded-full border border-mint-500/25 bg-mint-500/10 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-mint-300">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-mint-400" />
            Siaga 24/7
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <span className="hidden text-[11px] font-medium whitespace-nowrap text-slate-300 lg:inline lg:text-xs">
            {snap.shiftLabel}
          </span>
          <span aria-hidden="true" className="hidden text-xs text-slate-600 lg:inline">
            ·
          </span>
          <div className="flex items-center gap-0.5 font-mono tabular-nums sm:gap-1">
            <Clock className="mr-0.5 hidden h-3.5 w-3.5 shrink-0 text-mint-400 sm:block" />
            <span className="rounded-md border border-white/10 bg-white/[0.06] px-1 py-0.5 text-[10px] leading-none font-bold text-white sm:px-1.5 sm:text-[11px] lg:text-xs">
              {snap.hours}
            </span>
            <span className="text-xs leading-none font-bold text-mint-400">:</span>
            <span className="rounded-md border border-white/10 bg-white/[0.06] px-1 py-0.5 text-[10px] leading-none font-bold text-white sm:px-1.5 sm:text-[11px] lg:text-xs">
              {snap.minutes}
            </span>
            <span className="text-xs leading-none font-bold text-mint-400">:</span>
            <span className="rounded-md border border-mint-400/20 bg-mint-400/10 px-1 py-0.5 text-[10px] leading-none font-bold text-mint-300 sm:px-1.5 sm:text-[11px] lg:text-xs">
              {snap.seconds}
            </span>
            <span className="ml-1 text-[10px] font-bold tracking-wider text-mint-400 lg:text-[11px]">
              WIB
            </span>
          </div>
          <span aria-hidden="true" className="hidden h-3 w-px bg-white/15 sm:block" />
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleColorMode}
              aria-label={settings.colorMode === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              title={settings.colorMode === 'dark' ? 'Mode terang' : 'Mode gelap'}
              className="relative inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-white/10 bg-white/[0.06] text-slate-200 transition-colors hover:border-mint-400/40 hover:text-mint-300 before:absolute before:-inset-2 sm:before:hidden"
            >
              {settings.colorMode === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-mint-300" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={togglePanel}
              aria-label="Pengaturan aksesibilitas"
              title="Aksesibilitas & tampilan"
              className="relative inline-flex h-6 cursor-pointer items-center gap-1 rounded-md border border-white/10 bg-white/[0.06] px-1.5 text-[10px] font-semibold text-slate-200 transition-colors hover:border-mint-400/40 hover:text-mint-300 before:absolute before:-inset-2 sm:before:hidden"
            >
              <Accessibility className="h-3.5 w-3.5 text-mint-300" aria-hidden="true" />
              {activeA11yCount > 0 && (
                <span className="font-mono text-[9px] font-bold text-mint-300 tabular-nums">
                  {activeA11yCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});

export function GlobalLayout({ children }: { children: React.ReactNode }) {
  const {
    user,
    logout,
    incomingAlert,
    dismissIncomingAlert,
    pelaporAlert,
    dismissPelaporAlert,
    notifications,
    unreadNotifCount,
    notifPermission,
    inAppNotifActive,
    pushSubscribed,
    soundMuted,
    toggleNotificationSound,
    enableDeviceNotifications,
    enableInAppNotifications,
    sendTestWebPush,
    markNotificationRead,
    markNotificationsReadBy,
    markAllNotificationsRead,
    sessionNotice,
    clearSessionNotice,
    authToast,
    dismissAuthToast,
    maintenance,
    serverDown,
    activeEmergencyBanner,
    dismissEmergencyBanner,
    specialAnnouncements,
    loginPopupOpen,
    openLoginPopup,
    dismissLoginPopup,
    subscribeWsEvent,
  } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [bellTab, setBellTab] = useState<'notifikasi' | 'pengumuman'>('notifikasi');
  const [pushTestBusy, setPushTestBusy] = useState(false);
  const [pushTestMsg, setPushTestMsg] = useState('');
  const [selectedFeedId, setSelectedFeedId] = useState<string | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const mobileToggleRef = useRef<HTMLButtonElement | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = progressBarRef.current;
      if (!el) return;
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      el.style.transform = `scaleX(${ratio})`;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    update();
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [location.pathname]);

  type UnifiedTickerItem = {
    id: string;
    kind: 'INFO KHUSUS' | 'PENGUMUMAN RESMI';
    category: string;
    title: string;
    content: string;
    dateText?: string;
    timeText?: string;
    location?: string;
    author: string;
    createdAt: string;
    isImportant: boolean;
    slug?: string;
  };

  const infoFeeds: UnifiedTickerItem[] = React.useMemo(() => {
    return specialAnnouncements.map((a) => ({
      id: a.id,
      kind: 'INFO KHUSUS' as const,
      category: a.category,
      title: a.title,
      content: a.content,
      dateText: a.eventDate,
      timeText: a.eventTime,
      location: a.location,
      author: a.createdByName,
      createdAt: a.createdAt,
      isImportant: Boolean(a.isImportant),
    }));
  }, [specialAnnouncements]);

  const activePopupFeed =
    (selectedFeedId ? infoFeeds.find((f) => f.id === selectedFeedId) : null) ||
    infoFeeds[0] ||
    null;

  const closeAllHeaderOverlays = () => {
    setNotifOpen(false);
    setMobileOpen(false);
  };

  useEffect(() => {
    setNotifOpen(false);
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (location.hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 12);
      setShowBackToTop(window.scrollY > 620);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!notifOpen) return;
    const handlePointerDownOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDownOutside, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDownOutside, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [notifOpen]);

  const confirmAction = useConfirm();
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
    closeAllHeaderOverlays();
    navigate('/');
  };

  const handleOpenNotification = async (notif: ReportNotification) => {
    await markNotificationRead(notif.id);
    closeAllHeaderOverlays();
    const target = resolveNotificationTarget(notif, user?.role);
    navigate(target.url, { state: target.state });
  };

  const isStaffUser =
    user?.role === 'super_admin' ||
    user?.role === 'cs' ||
    user?.role === 'admin_kelurahan' ||
    user?.role === 'anggota';

  const isDedicatedMaintenanceScreen =
    location.pathname === '/maintenance' ||
    serverDown ||
    (maintenance.enabled && user?.role !== 'super_admin');

  const isInfoNotifDashboard =
    !isDedicatedMaintenanceScreen &&
    Boolean(user) &&
    user?.role === 'anggota' &&
    (location.pathname.startsWith('/anggota') || location.pathname.startsWith('/absensi'));

  useEffect(() => {
    if (bellTab !== 'notifikasi') {
      setBellTab('notifikasi');
    }
  }, [bellTab]);

  useEffect(() => {
    if (loginPopupOpen && activePopupFeed) {
      void markNotificationsReadBy((n) => n.reportId === activePopupFeed.id);
    }
  }, [loginPopupOpen, activePopupFeed, notifications, markNotificationsReadBy]);

  const { siteConfig, customPages } = usePublicSiteConfig();
  useEffect(() => {
    return subscribeWsEvent((evt) => {
      if (evt.type === 'site_config:updated') {
        const payload = evt.payload as { siteConfig?: SiteConfig } | undefined;
        notifySiteConfigUpdated(payload?.siteConfig);
      }
    });
  }, [subscribeWsEvent]);
  const customNavPages = customPages.filter((p) => p.isPublished && p.showInNav);
  const customFooterPages = customPages.filter((p) => p.isPublished && p.showInFooter);

  const navItems = (() => {
    const dynamicExtras = customNavPages.slice(0, 3).map((p) => ({
      to: `/halaman/${p.slug}`,
      label: p.title,
    }));
    if (user?.role === 'super_admin') {
      return [
        { to: '/peta-rawan-bencana', label: 'Peta Bencana' },
        { to: '/informasi-publik', label: 'Informasi Publik' },
        { to: '/admin/postingan', label: 'Kelola Postingan' },
        { to: '/statistik', label: 'Statistik' },
        { to: '/absensi', label: 'Absensi Piket' },
      ];
    }
    if (user?.role === 'admin_kelurahan') {
      return [
        { to: '/peta-rawan-bencana', label: 'Peta Bencana' },
        { to: '/informasi-publik', label: 'Informasi Publik' },
        { to: '/statistik', label: 'Statistik' },
        { to: '/absensi', label: 'Absensi Piket' },
      ];
    }
    if (user?.role === 'anggota') {
      return [
        { to: '/absensi', label: 'Absensi Piket' },
        { to: '/peta-rawan-bencana', label: 'Peta Bencana' },
        { to: '/informasi-publik', label: 'Informasi Publik' },
        { to: '/statistik', label: 'Statistik' },
      ];
    }
    return [
      { to: '/buat-laporan', label: 'Buat Laporan' },
      { to: '/peta-rawan-bencana', label: 'Peta Bencana' },
      { to: '/informasi-publik', label: 'Informasi Publik' },
      { to: '/cek-status', label: 'Cek Status' },
      { to: '/statistik', label: 'Statistik' },
      { to: '/tentang', label: 'Tentang' },
      { to: '/pusat-bantuan', label: 'Pusat Bantuan' },
      ...dynamicExtras,
    ];
  })();

  const isPathActive = (to: string) =>
    location.pathname === to || location.pathname.startsWith(`${to}/`);

  const workspaceLink = user
    ? {
        to: getDashboardRouteForRole(user.role),
        label:
          user.role === 'super_admin'
            ? 'Dashboard Super Admin'
            : user.role === 'cs'
              ? 'CS LAPOR SiMandja'
              : user.role === 'admin_kelurahan'
                ? 'Dashboard Kelurahan'
                : user.role === 'anggota'
                  ? isLinmasRwMember(user)
                    ? 'Dashboard Linmas RW'
                    : 'Dashboard Anggota'
                  : 'Dashboard',
      }
    : null;

  return (
    <div className="theme-page-bg flex min-h-screen flex-col text-slate-900">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-xl focus:bg-ink-950 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Lewati ke konten utama
      </a>

      {/* Top utility strip (isolated clock component so ticking does not re-render GlobalLayout) */}
      <TopUtilityClockStrip />

      {/* Holiday greeting banner (dismissible, theme-aware, no theme switcher UI) */}
      {!isDedicatedMaintenanceScreen && <ThemeBanner />}
      {!isDedicatedMaintenanceScreen && <ThemeAmbientEffects />}

      {/* Main sticky navigation */}
      {!isDedicatedMaintenanceScreen && (
        <header
          className={`no-print theme-site-header sticky top-0 z-40 border-b ${
            isScrolled
              ? 'is-scrolled'
              : 'backdrop-blur-md'
          }`}
        >
          <div aria-hidden="true" className="theme-ribbon-line w-full" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            <div className="theme-motif-overlay absolute inset-0" />
          </div>
          <div className="container-shell relative flex h-[76px] items-center justify-between gap-2.5 lg:h-[80px] xl:gap-4">
            <Link
              to="/"
              onClick={closeAllHeaderOverlays}
              className="min-w-0 shrink rounded-xl transition-transform duration-300 hover:scale-[1.015]"
              aria-label="LAPOR SiMandja - Beranda"
            >
              <HorizontalLogo light />
            </Link>

            {/* Desktop navigation */}
            <nav
              className="hidden items-center gap-0.5 rounded-full border border-white/10 bg-white/[0.04] p-1 shadow-inner lg:flex xl:gap-1 xl:p-1.5"
              aria-label="Navigasi Utama"
            >
              {navItems.map((item) => {
                const active = isPathActive(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={closeAllHeaderOverlays}
                    className={`relative shrink-0 rounded-xl px-2 py-1.5 text-[11.5px] font-semibold whitespace-nowrap transition-colors xl:px-3 xl:py-2 xl:text-[13px] ${
                      active
                        ? 'text-ink-950'
                        : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    {active && (
                      <span
                        className="absolute inset-0 rounded-full bg-mint-400 shadow-[0_10px_24px_-12px_rgba(52,211,153,0.9)] transition-opacity duration-200"
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </Link>
                );
              })}

              {!user && (
                <>
                  <span aria-hidden="true" className="mx-1 h-5 w-px bg-white/10 xl:mx-2" />
                  <Link
                    to="/masuk"
                    onClick={closeAllHeaderOverlays}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-semibold whitespace-nowrap text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white xl:px-3.5 xl:py-2 xl:text-[13px]"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    Masuk
                  </Link>
                  <Link
                    to="/daftar"
                    onClick={closeAllHeaderOverlays}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-mint-400 px-3 py-2 text-[12px] font-bold whitespace-nowrap text-ink-950 transition-all hover:bg-mint-300 xl:px-4 xl:py-2.5 xl:text-[13px]"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Daftar
                  </Link>
                </>
              )}
            </nav>

            {/* Logged-in controls */}
            <div className="flex shrink-0 items-center gap-2">
              {user && (
                <DevicePermissionsCard
                  variant="navbar"
                  onOpenPopover={() => {
                    setMobileOpen(false);
                    setNotifOpen(false);
                  }}
                />
              )}
              {user && (
                <div className="relative" ref={notifRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      setNotifOpen((p) => !p);
                    }}
                    aria-label="Buka Notifikasi"
                    aria-expanded={notifOpen}
                    className={`relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border transition-all ${
                      notifOpen
                        ? 'border-mint-400/40 bg-mint-400 text-ink-950'
                        : 'border-white/10 bg-white/[0.04] text-slate-200 hover:border-white/20 hover:bg-white/[0.08]'
                    }`}
                  >
                    <Bell className="h-4 w-4" />
                    {unreadNotifCount > 0 && (
                      <span className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 font-mono text-[10px] font-bold text-white tabular-nums ring-2 ring-ink-950">
                        {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                      </span>
                    )}
                  </button>

                  {notifOpen && (
                      <div
                        className="absolute top-full -right-12 z-[80] mt-2 flex max-h-[min(340px,calc(100dvh-132px))] w-[min(296px,calc(100vw-1.25rem))] origin-top-right flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_22px_50px_-20px_rgba(4,11,9,0.42)] sm:right-0 sm:max-h-[420px] sm:w-[360px] sm:rounded-2xl lg:max-h-[480px] lg:w-[400px]"
                      >
                        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-ink-950 px-3 py-2 text-white">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <Bell className="h-3 w-3 shrink-0 text-mint-400" />
                            <span className="font-display truncate text-[11px] font-bold">
                              Notifikasi
                            </span>
                            {unreadNotifCount > 0 && (
                              <span className="shrink-0 rounded-full border border-mint-500/30 bg-mint-500/15 px-1.5 py-px font-mono text-[10px] font-bold text-mint-300 tabular-nums">
                                {unreadNotifCount} baru
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setNotifOpen(false)}
                            className="shrink-0 cursor-pointer rounded-md p-0.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                            aria-label="Tutup notifikasi"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {/* Daftar Notifikasi */}
                        <div className="shrink-0 space-y-1 border-b border-slate-200 bg-slate-50 px-2.5 py-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                            <div className="flex items-center gap-1.5">
                              {notifPermission === 'default' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPushTestMsg('');
                                    void enableDeviceNotifications();
                                  }}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-amber-800 hover:bg-amber-200"
                                >
                                  <Bell className="h-2.5 w-2.5" />
                                  Aktifkan Push
                                </button>
                              ) : notifPermission === 'granted' ? (
                                <button
                                  type="button"
                                  disabled={pushTestBusy}
                                  onClick={async () => {
                                    setPushTestBusy(true);
                                    setPushTestMsg('');
                                    try {
                                      const res = await sendTestWebPush();
                                      if (res.ok && res.sent > 0) {
                                        setPushTestMsg(
                                          `Push & suara aktif (${res.sent} perangkat terkirim).`
                                        );
                                      } else if (res.fallbackShown) {
                                        setPushTestMsg(
                                          res.reason
                                            ? `Suara & notif lokal aktif. ${res.reason}`
                                            : 'Suara & notifikasi lokal aktif.'
                                        );
                                      } else {
                                        setPushTestMsg(
                                          res.reason ||
                                            'Suara aktif; buka di tab HTTPS langsung untuk push latar belakang.'
                                        );
                                      }
                                    } finally {
                                      setPushTestBusy(false);
                                    }
                                  }}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-emerald-300 bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-emerald-900 hover:bg-emerald-200 disabled:opacity-60"
                                >
                                  <Bell className="h-2.5 w-2.5" />
                                  {pushTestBusy
                                    ? 'Menguji...'
                                    : pushSubscribed
                                      ? 'Uji Push & Suara'
                                      : 'Aktifkan & Uji Push'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPushTestMsg('Suara notifikasi aplikasi diuji.');
                                    void enableInAppNotifications({
                                      playSound: true,
                                      showToast: true,
                                    });
                                  }}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-ink-950 px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white hover:bg-emerald-800"
                                >
                                  <Volume2 className="h-2.5 w-2.5 text-mint-300" />
                                  {inAppNotifActive ? 'Uji Suara' : 'Mode Aplikasi'}
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={toggleNotificationSound}
                                title={soundMuted ? 'Aktifkan suara notifikasi' : 'Bisukan suara notifikasi'}
                                aria-label={soundMuted ? 'Aktifkan suara notifikasi' : 'Bisukan suara notifikasi'}
                                className={`inline-flex cursor-pointer items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                                  soundMuted
                                    ? 'border-slate-300 bg-white text-slate-500 hover:bg-slate-100'
                                    : 'border-emerald-200 bg-white text-emerald-800 hover:bg-emerald-50'
                                }`}
                              >
                                {soundMuted ? (
                                  <VolumeX className="h-3 w-3" />
                                ) : (
                                  <Volume2 className="h-3 w-3" />
                                )}
                              </button>
                            </div>

                            {unreadNotifCount > 0 && (
                              <button
                                type="button"
                                onClick={markAllNotificationsRead}
                                className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-[10px] font-semibold whitespace-nowrap text-emerald-800 hover:text-emerald-950"
                              >
                                <CheckCheck className="h-3 w-3" />
                                Tandai dibaca
                              </button>
                            )}
                          </div>

                          {pushTestMsg && (
                            <p className="text-[10px] leading-snug font-medium text-slate-600">
                              {pushTestMsg}
                            </p>
                          )}
                        </div>

                        <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-x-hidden overflow-y-auto">
                          {(() => {
                            const visibleNotifications = notifications.filter((n) => !n.read);
                            if (visibleNotifications.length === 0) {
                              return (
                                <div className="px-3 py-5 text-center text-[11px] text-slate-500">
                                  Belum ada notifikasi baru.
                                </div>
                              );
                            }
                            return visibleNotifications.map((notif) => (
                              <button
                                key={notif.id}
                                type="button"
                                onClick={() => handleOpenNotification(notif)}
                                className="w-full min-w-0 cursor-pointer space-y-0.5 bg-emerald-50/45 px-3 py-2 text-left transition-colors hover:bg-emerald-50/75"
                              >
                                <div className="flex min-w-0 items-center justify-between gap-2 text-[10px]">
                                  <span className="inline-flex min-w-0 items-center gap-1 truncate font-mono font-bold text-emerald-800">
                                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
                                    <span className="truncate">
                                      {getNotificationBadgeHeading(notif)}
                                    </span>
                                  </span>
                                  <span className="shrink-0 whitespace-nowrap font-mono text-slate-400 tabular-nums">
                                    {formatDateIndo(notif.createdAt, true)}
                                  </span>
                                </div>
                                <p className="line-clamp-1 break-words text-[11px] font-semibold leading-snug text-slate-900">
                                  {notif.judul}
                                </p>
                                <p className="line-clamp-2 break-words text-[10px] leading-snug text-slate-600">
                                  {notif.message}
                                </p>
                              </button>
                            ));
                          })()}
                        </div>
                      </div>
                  )}
                </div>
              )}

              {user && (
                <div className="hidden shrink-0 items-center gap-1.5 lg:flex xl:gap-2">
                  {user.role === 'pelapor' && (
                    <Link
                      to="/pengaturan"
                      onClick={closeAllHeaderOverlays}
                      title="Pengaturan Profil"
                      aria-label="Pengaturan Profil"
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] p-2 text-xs font-semibold whitespace-nowrap text-slate-300 transition-colors hover:border-white/20 hover:bg-white/[0.08] hover:text-white xl:px-3"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      <span className="hidden xl:inline">Pengaturan</span>
                    </Link>
                  )}
                  {workspaceLink && (
                    <Link
                      to={workspaceLink.to}
                      onClick={closeAllHeaderOverlays}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-mint-400 px-3 py-2 text-[11.5px] font-bold whitespace-nowrap text-ink-950 transition-all hover:bg-mint-300 xl:px-3.5 xl:text-xs"
                    >
                      {user.role === 'pelapor' ? (
                        <UserIcon className="h-3.5 w-3.5" />
                      ) : (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      )}
                      {workspaceLink.label}
                    </Link>
                  )}
                  <button
                    onClick={handleLogout}
                    type="button"
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-red-400/20 bg-red-500/10 px-2.5 py-2 text-[11.5px] font-semibold whitespace-nowrap text-red-200 transition-colors hover:border-red-400/30 hover:bg-red-500/20 xl:px-3 xl:text-xs"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Keluar
                  </button>
                </div>
              )}

              <button
                ref={mobileToggleRef}
                type="button"
                onClick={() => {
                  setNotifOpen(false);
                  setMobileOpen((prev) => !prev);
                }}
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-slate-200 transition-colors hover:bg-white/[0.08] lg:hidden"
                aria-label={mobileOpen ? 'Tutup menu' : 'Buka menu'}
                aria-expanded={mobileOpen}
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {/* Scroll progress */}
          <div
            ref={progressBarRef}
            aria-hidden="true"
            style={{
              transform: 'scaleX(0)',
              background: 'var(--theme-ribbon, linear-gradient(90deg, #0f4635 0%, #2ed99a 50%, #d3f56b 100%))',
            }}
            className="absolute inset-x-0 bottom-0 h-[2px] origin-left"
          />

          {/* Mobile drawer */}
          {mobileOpen && (
            <div
              className="overflow-hidden border-t border-white/10 bg-ink-950 xl:hidden"
            >
              <div className="container-shell space-y-4 py-5">
                <nav aria-label="Navigasi Mobile" className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {navItems.map((item) => {
                    const active = isPathActive(item.to);
                    return (
                      <div key={item.to}>
                        <NavLink
                          to={item.to}
                          onClick={closeAllHeaderOverlays}
                          className={`flex items-center justify-between rounded-xl border px-3.5 py-3 text-sm font-semibold transition-colors ${
                            active
                              ? 'border-mint-400/40 bg-mint-400/15 text-white'
                              : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/20 hover:bg-white/[0.06] hover:text-white'
                          }`}
                        >
                          {item.label}
                          {active && <span className="h-1.5 w-1.5 rounded-full bg-mint-400" />}
                        </NavLink>
                      </div>
                    );
                  })}
                    {!isStaffUser && (
                      <NavLink
                        to="/layanan-pengaduan-langsung"
                        onClick={closeAllHeaderOverlays}
                        className={({ isActive }) =>
                          `flex items-center justify-between rounded-xl border px-3.5 py-3 text-sm font-semibold transition-colors ${
                            isActive
                              ? 'border-mint-400/40 bg-mint-400/15 text-white'
                              : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/20 hover:bg-white/[0.06] hover:text-white'
                          }`
                        }
                      >
                        Layanan Pengaduan Langsung
                        <Radio className="h-4 w-4 text-mint-400" />
                      </NavLink>
                    )}
                  </nav>

                  <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
                    {user ? (
                      <>
                        {workspaceLink && (
                          <Link
                            to={workspaceLink.to}
                            onClick={closeAllHeaderOverlays}
                            className="rounded-xl bg-mint-400 px-4 py-2.5 text-xs font-bold text-ink-950"
                          >
                            {workspaceLink.label} · {user.username}
                          </Link>
                        )}
                        {user.role === 'pelapor' && (
                          <Link
                            to="/pengaturan"
                            onClick={closeAllHeaderOverlays}
                            className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-slate-200"
                          >
                            Pengaturan Profil
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="cursor-pointer rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-200"
                        >
                          Keluar
                        </button>
                      </>
                    ) : (
                      <>
                        <Link
                          to="/masuk"
                          onClick={closeAllHeaderOverlays}
                          className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-slate-200"
                        >
                          Masuk
                        </Link>
                        <Link
                          to="/daftar"
                          onClick={closeAllHeaderOverlays}
                          className="rounded-xl bg-mint-400 px-4 py-2.5 text-sm font-bold text-ink-950"
                        >
                          Daftar Akun
                        </Link>
                      </>
                    )}
                  </div>
                </div>
            </div>
          )}
          <ThemeHeaderDecorations />
        </header>
      )}

      {/* Ticker pengumuman untuk dashboard anggota dan admin kelurahan */}
      {isInfoNotifDashboard && infoFeeds.length > 0 && (
        <div className="no-print theme-strip-dark relative z-30 w-full max-w-full overflow-hidden border-b border-mint-400/20 text-white shadow-sm">
          <div className="container-shell flex h-9 min-w-0 items-center gap-2 overflow-hidden sm:gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedFeedId(infoFeeds[0]?.id || null);
                openLoginPopup();
              }}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-mint-400/30 bg-mint-400/15 px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-mint-300 transition-colors hover:bg-mint-400/25 sm:px-2.5"
            >
              <span className="relative flex h-1.5 w-1.5">
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-mint-400" />
              </span>
              <Megaphone className="h-3 w-3 shrink-0" />
              <span className="sm:hidden">INFO</span>
              <span className="hidden sm:inline">INFO &amp; PENGUMUMAN</span>
            </button>

            <div className="marquee min-w-0 flex-1 overflow-hidden">
              <div className="marquee-track-info items-center gap-8">
                {[...infoFeeds, ...infoFeeds].map((item, idx) => (
                  <button
                    key={`top-mq-${item.id}-${idx}`}
                    type="button"
                    onClick={() => {
                      setSelectedFeedId(item.id);
                      openLoginPopup();
                    }}
                    className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-medium whitespace-nowrap text-slate-200 transition-colors hover:text-mint-300 sm:text-xs"
                  >
                    <span
                      className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-extrabold uppercase ${
                        item.kind === 'INFO KHUSUS'
                          ? 'border border-amber-300/40 bg-amber-400/20 text-amber-200'
                          : 'border border-mint-400/30 bg-mint-400/15 text-mint-300'
                      }`}
                    >
                      {item.kind}
                    </span>
                    <span className="font-bold text-white">{item.title}</span>
                    {item.dateText && (
                      <span className="font-mono text-[10px] text-mint-300/90">
                        · {item.dateText}
                        {item.timeText ? ` (${item.timeText})` : ''}
                      </span>
                    )}
                    <span className="hidden text-slate-400 md:inline">
                      : {item.content.slice(0, 75)}
                      {item.content.length > 75 ? '…' : ''}
                    </span>
                    <span aria-hidden="true" className="ml-2 text-mint-500/40">
                      ·
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedFeedId(infoFeeds[0]?.id || null);
                openLoginPopup();
              }}
              className="hidden shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-bold text-slate-200 transition-colors hover:border-mint-400/40 hover:text-mint-300 sm:inline-flex"
            >
              Pop-up Info
            </button>
          </div>
        </div>
      )}

      {/* Post-Login & Click-to-View Information Pop-up Modal (Hanya Dashboard Anggota & Admin Kelurahan) */}
      {isInfoNotifDashboard && loginPopupOpen && infoFeeds.length > 0 && (
        <ModalPortal>
          <div
            className="no-print fixed inset-0 z-[115] flex items-center justify-center bg-ink-950/70 p-3 backdrop-blur-sm sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="simandja-info-popup-title"
          >
            <div
              className="flex max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-emerald-200/80 bg-white shadow-[0_28px_70px_-24px_rgba(4,11,9,0.75)] sm:max-h-[84dvh] sm:max-w-[450px] md:max-w-[490px]"
            >
              <div className="flex items-center justify-between gap-2.5 border-b border-white/10 bg-ink-950 px-4 py-3 text-white">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-mint-400/30 bg-mint-400/15 text-mint-300">
                    <Megaphone className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p
                      id="simandja-info-popup-title"
                      className="font-display truncate text-xs font-extrabold tracking-tight text-white sm:text-sm"
                    >
                      Informasi Khusus &amp; Pengumuman Resmi
                    </p>
                    <p className="truncate text-[10px] text-mint-300/90 sm:text-[11px]">
                      Satgas Linmas Kecamatan Mandalajati
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFeedId(null);
                    dismissLoginPopup();
                  }}
                  aria-label="Tutup informasi"
                  className="shrink-0 cursor-pointer rounded-lg p-1 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-3.5 sm:p-4">
                {activePopupFeed && (
                  <div
                    className={`space-y-2 rounded-xl border p-3.5 ${
                      activePopupFeed.isImportant
                        ? 'border-amber-300 bg-amber-50/70'
                        : 'border-emerald-200 bg-emerald-50/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-extrabold ${
                          activePopupFeed.kind === 'INFO KHUSUS'
                            ? 'bg-amber-200/80 text-amber-950'
                            : 'bg-emerald-800 text-white'
                        }`}
                      >
                        {activePopupFeed.kind} · {activePopupFeed.category}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {formatDateIndo(activePopupFeed.createdAt)}
                      </span>
                    </div>

                    <h3 className="font-display text-sm font-extrabold leading-snug text-slate-950 sm:text-base">
                      {activePopupFeed.title}
                    </h3>

                    <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700 sm:text-[13px]">
                      {activePopupFeed.content}
                    </p>

                    {(activePopupFeed.dateText || activePopupFeed.location) && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-black/10 pt-2 text-[11px] font-semibold text-slate-700">
                        {activePopupFeed.dateText && (
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="h-3.5 w-3.5 text-emerald-700" />
                            {activePopupFeed.dateText}
                            {activePopupFeed.timeText ? ` · ${activePopupFeed.timeText}` : ''}
                          </span>
                        )}
                        {activePopupFeed.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-emerald-700" />
                            {activePopupFeed.location}
                          </span>
                        )}
                      </div>
                    )}

                    <p className="text-[10px] font-medium text-slate-500">
                      Disampaikan oleh: {activePopupFeed.author}
                    </p>
                  </div>
                )}

                {infoFeeds.length > 1 && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                      Informasi Lainnya ({infoFeeds.length - 1})
                    </p>
                    <div className="space-y-1.5">
                      {infoFeeds
                        .filter((f) => f.id !== activePopupFeed?.id)
                        .slice(0, 4)
                        .map((item) => (
                          <button
                            key={`popup-other-${item.id}`}
                            type="button"
                            onClick={() => setSelectedFeedId(item.id)}
                            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition-colors hover:border-emerald-300 hover:bg-emerald-50/50"
                          >
                            <div className="min-w-0">
                              <span className="block font-mono text-[10px] font-bold text-emerald-800">
                                {item.kind} · {item.category}
                              </span>
                              <span className="block truncate text-xs font-bold text-slate-900">
                                {item.title}
                              </span>
                            </div>
                            <span className="shrink-0 font-mono text-[10px] text-slate-400">
                              Lihat
                            </span>
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5">
                {activePopupFeed?.slug ? (
                  <Link
                    to={`/informasi-publik/${activePopupFeed.slug}`}
                    onClick={() => {
                      setSelectedFeedId(null);
                      dismissLoginPopup();
                    }}
                    className="text-xs font-bold text-emerald-800 hover:underline"
                  >
                    Baca Detail Pengumuman
                  </Link>
                ) : user?.role === 'anggota' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFeedId(null);
                      dismissLoginPopup();
                      navigate('/anggota?tab=info_khusus', {
                        state: { focusTab: 'info_khusus', navNonce: Date.now() },
                      });
                    }}
                    className="cursor-pointer text-xs font-bold text-emerald-800 hover:underline"
                  >
                    Buka Menu Info Khusus
                  </button>
                ) : user?.role === 'super_admin' || user?.role === 'admin_kelurahan' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFeedId(null);
                      dismissLoginPopup();
                      const targetTab = user.role === 'super_admin' ? 'info_khusus' : 'laporan';
                      navigate(`/admin?tab=${targetTab}`, {
                        state: { focusTab: targetTab, navNonce: Date.now() },
                      });
                    }}
                    className="cursor-pointer text-xs font-bold text-emerald-800 hover:underline"
                  >
                    {user.role === 'super_admin' ? 'Kelola Info Khusus' : 'Buka Dashboard Admin'}
                  </button>
                ) : (
                  <Link
                    to="/informasi-publik"
                    onClick={() => {
                      setSelectedFeedId(null);
                      dismissLoginPopup();
                    }}
                    className="text-xs font-bold text-emerald-800 hover:underline"
                  >
                    Semua Pengumuman
                  </Link>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSelectedFeedId(null);
                    dismissLoginPopup();
                  }}
                  className="cursor-pointer rounded-xl bg-ink-950 px-4 py-1.5 text-xs font-bold text-white transition-colors hover:bg-emerald-900"
                >
                  Mengerti &amp; Tutup
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Maintenance indicator */}
      {maintenance.enabled && user?.role === 'super_admin' && !isDedicatedMaintenanceScreen && (
        <div className="no-print border-b border-amber-500/50 bg-amber-300 px-4 py-2.5 text-ink-950">
          <div className="container-shell flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <span className="flex items-center gap-2">
              <Wrench className="h-4 w-4 shrink-0" />
              Mode Maintenance aktif: pengunjung umum melihat halaman pemeliharaan.
            </span>
            <div className="flex items-center gap-2">
              <Link
                to="/maintenance"
                className="rounded-lg bg-ink-950/10 px-3 py-1 font-bold hover:bg-ink-950/20"
              >
                Lihat Halaman
              </Link>
              <button
                type="button"
                onClick={() => {
                  navigate('/admin?tab=maintenance', {
                    state: { focusTab: 'maintenance', navNonce: Date.now() },
                  });
                }}
                className="cursor-pointer rounded-lg bg-ink-950 px-3 py-1 font-bold text-white transition-colors hover:bg-ink-800"
              >
                Kelola
              </button>
            </div>
          </div>
        </div>
      )}

      {authToast && (
        <div
          key={authToast.id}
          role="status"
          aria-live="polite"
          className="no-print pointer-events-none fixed bottom-3.5 left-3 z-[150] w-[min(280px,calc(100vw-5.25rem))] sm:bottom-4 sm:left-4 sm:w-[308px]"
        >
            <div
              className={`pointer-events-auto relative overflow-hidden rounded-xl border px-3 py-2 text-white shadow-[0_16px_40px_-14px_rgba(4,11,9,0.65)] sm:px-3.5 sm:py-2.5 ${
                authToast.type === 'success'
                  ? 'border-mint-400/35 bg-[#061913]/95'
                  : authToast.type === 'warning'
                    ? 'border-amber-400/45 bg-[#231906]/95'
                    : authToast.type === 'info'
                      ? 'border-sky-400/45 bg-[#071828]/95'
                      : 'border-red-400/40 bg-[#240a0e]/95'
              }`}
            >
              <div className="flex items-start gap-2">
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                    authToast.type === 'success'
                      ? 'bg-mint-400 text-ink-950'
                      : authToast.type === 'warning'
                        ? 'bg-amber-400 text-ink-950'
                        : authToast.type === 'info'
                          ? 'bg-sky-400 text-ink-950'
                          : 'bg-red-500 text-white'
                  }`}
                >
                  {authToast.type === 'success' ? (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  ) : authToast.type === 'warning' ? (
                    <AlertTriangle className="h-3.5 w-3.5" />
                  ) : authToast.type === 'info' ? (
                    <Info className="h-3.5 w-3.5" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-display break-words text-[11px] leading-tight font-extrabold tracking-tight text-white sm:text-xs">
                    {authToast.title}
                  </p>
                  <p
                    className={`mt-0.5 break-words text-[10.5px] leading-snug font-medium sm:text-[11px] ${
                      authToast.type === 'success'
                        ? 'text-mint-200/90'
                        : authToast.type === 'warning'
                          ? 'text-amber-100/90'
                          : authToast.type === 'info'
                            ? 'text-sky-100/90'
                            : 'text-red-100/90'
                    }`}
                  >
                    {authToast.message}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={dismissAuthToast}
                  aria-label="Tutup notifikasi"
                  className="shrink-0 cursor-pointer rounded-md p-0.5 text-white/65 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
              <div
                className={`absolute right-0 bottom-0 left-0 h-[2px] origin-left ${
                  authToast.type === 'success'
                    ? 'bg-mint-400'
                    : authToast.type === 'warning'
                      ? 'bg-amber-400'
                      : authToast.type === 'info'
                        ? 'bg-sky-400'
                        : 'bg-red-400'
                }`}
              />
            </div>
        </div>
      )}

      {sessionNotice && (
        <div className="no-print border-b border-red-200 bg-red-50 px-4 py-3">
          <div className="container-shell flex items-center justify-between gap-3 text-xs font-semibold text-red-900">
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              {sessionNotice}
            </span>
            <button
              type="button"
              onClick={clearSessionNotice}
              className="cursor-pointer rounded-md px-2.5 py-1 text-red-700 hover:bg-red-100"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {activeEmergencyBanner && (
        <div className="no-print relative z-20 border-b border-red-500/70 bg-red-700 px-3.5 py-3 text-white shadow-md sm:px-4 sm:py-3.5">
          <div className="container-shell flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="flex items-start gap-2.5 sm:items-center sm:gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15 text-amber-200 ring-1 ring-white/30 sm:h-10 sm:w-10">
                <ShieldAlert className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="rounded-full bg-amber-300 px-2 py-0.5 font-mono text-[10px] font-extrabold tracking-wider text-red-950 uppercase">
                    {activeEmergencyBanner.severity}
                  </span>
                  <span className="text-[11px] font-semibold text-white/95">
                    Seluruh Kec. Mandalajati
                  </span>
                  <span className="hidden font-mono text-[10px] text-white/80 sm:inline">
                    · {activeEmergencyBanner.createdBy}
                  </span>
                </div>
                <p className="mt-1 text-sm font-extrabold leading-snug text-white">
                  {activeEmergencyBanner.title}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-white/90 sm:line-clamp-none sm:leading-relaxed">
                  {activeEmergencyBanner.message}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 pl-[42px] sm:pl-0">
              <button
                type="button"
                onClick={() => {
                  dismissEmergencyBanner();
                  const base = getDashboardRouteForRole(user?.role);
                  const navNonce = Date.now();
                  if (user?.role === 'super_admin') {
                    navigate('/admin?tab=darurat', { state: { focusTab: 'darurat', navNonce } });
                  } else if (user?.role === 'anggota') {
                    navigate('/anggota?tab=pengaduan', { state: { focusTab: 'pengaduan', navNonce } });
                  } else {
                    navigate(base, { state: { focusTab: 'laporan', navNonce } });
                  }
                }}
                className="cursor-pointer whitespace-nowrap rounded-xl bg-white px-3.5 py-1.5 text-xs font-bold text-red-800 shadow-sm transition-colors hover:bg-red-50"
              >
                Buka Dashboard
              </button>
              <button
                type="button"
                onClick={dismissEmergencyBanner}
                className="cursor-pointer whitespace-nowrap rounded-xl border border-white/40 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {incomingAlert && (
        <div className="no-print border-b border-amber-300 bg-amber-50 px-3 py-2 sm:px-4 sm:py-3">
          <div className="container-shell flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-white shadow-md shadow-amber-500/20 sm:h-10 sm:w-10 sm:rounded-xl sm:shadow-lg">
                <Bell className="h-3.5 w-3.5 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold leading-snug text-slate-900 sm:text-sm">
                  Laporan Baru ·{' '}
                  <span className="font-mono text-emerald-800">{incomingAlert.ticketNumber}</span> ·{' '}
                  {incomingAlert.urgensi}
                </p>
                <p className="line-clamp-1 text-[11px] text-slate-700 sm:text-xs">
                  Kel. {incomingAlert.kelurahan}: {incomingAlert.judul}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => {
                  const reportId = incomingAlert.id;
                  dismissIncomingAlert();
                  const base = getDashboardRouteForRole(user?.role);
                  navigate(`${base}?reportId=${encodeURIComponent(reportId)}`, {
                    state: { focusReportId: reportId, navNonce: Date.now() },
                  });
                }}
                className="cursor-pointer rounded-xl bg-ink-950 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-ink-800 sm:px-3.5 sm:py-1.5 sm:text-xs"
              >
                Tindak Lanjuti
              </button>
              <button
                type="button"
                onClick={dismissIncomingAlert}
                className="cursor-pointer px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 sm:px-2.5 sm:py-1.5 sm:text-xs"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {pelaporAlert && (
        <div className="no-print border-b border-emerald-300 bg-emerald-50 px-3 py-2 sm:px-4 sm:py-3">
          <div className="container-shell flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-ink-950 text-white shadow-md shadow-emerald-950/15 sm:h-10 sm:w-10 sm:rounded-xl sm:shadow-lg">
                <Bell className="h-3.5 w-3.5 text-mint-300 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold leading-snug text-slate-900 sm:text-sm">
                  <span className="font-mono text-emerald-800">
                    {getNotificationBadgeHeading(pelaporAlert)}
                  </span>
                </p>
                <p className="line-clamp-1 text-[11px] text-slate-700 sm:text-xs">
                  {pelaporAlert.message}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => {
                  const current = pelaporAlert;
                  dismissPelaporAlert();
                  void handleOpenNotification(current);
                }}
                className="cursor-pointer rounded-xl bg-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-900 sm:px-3.5 sm:py-1.5 sm:text-xs"
              >
                {getNotificationActionLabel(pelaporAlert, user?.role)}
              </button>
              <button
                type="button"
                onClick={dismissPelaporAlert}
                className="cursor-pointer px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 sm:px-2.5 sm:py-1.5 sm:text-xs"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      <main id="konten-utama" className="min-w-0 w-full flex-1">
        <div key={location.pathname} className="min-w-0">
          {children}
        </div>
      </main>

      {/* Footer (disembunyikan di maintenance, dashboard admin/CS/anggota & layanan pengaduan langsung) */}
      {!isDedicatedMaintenanceScreen &&
        !location.pathname.startsWith('/admin') &&
        !location.pathname.startsWith('/cs') &&
        !location.pathname.startsWith('/anggota') &&
        location.pathname !== '/layanan-pengaduan-langsung' &&
        location.pathname !== '/live-agent' && (
        <footer className="theme-hero-surface no-print relative overflow-hidden text-slate-100">
          {/* Gold trim accent line along top edge of footer */}
          <div
            aria-hidden="true"
            className="h-[3px] w-full"
            style={{
              background:
                'linear-gradient(90deg, rgba(180,130,28,0.35) 0%, #c9972c 18%, #f5d77a 42%, #fff1b8 50%, #f5d77a 58%, #c9972c 82%, rgba(180,130,28,0.35) 100%)',
            }}
          />

          {/* Footer CTA */}
          {isSectionVisible(siteConfig, 'footer.cta') && (
          <div className="relative border-b border-white/15">
            <div className="container-shell flex flex-col gap-6 py-12 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-2xl space-y-3">
                <p className="eyebrow text-mint-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {getPageText(siteConfig, 'footer.eyebrow', 'Kanal pengaduan resmi')}
                </p>
                <h2 className="font-display text-2xl leading-tight font-extrabold text-white text-balance sm:text-3xl">
                  {getPageText(siteConfig, 'footer.title', 'Ada kejadian di lingkungan Anda?')}{' '}
                  <span className="text-mint-300">
                    {getPageText(siteConfig, 'footer.accent', 'Jangan diamkan.')}
                  </span>
                </h2>
                <p className="max-w-xl text-sm leading-relaxed text-slate-100">
                  {getPageText(
                    siteConfig,
                    'footer.desc',
                    'Satu laporan warga bisa mencegah gangguan yang lebih besar. Tim piket Satgas Linmas siap menerima dan menindaklanjuti aduan Anda.'
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {user && user.role !== 'pelapor' ? (
                  <Link
                    to={getDashboardRouteForRole(user.role)}
                    className="inline-flex items-center gap-2 rounded-xl bg-mint-400 px-5 py-3 text-sm font-bold text-ink-950 shadow-lg shadow-mint-500/20 transition-transform"
                  >
                    Buka Dashboard
                    <ArrowUp className="h-4 w-4 rotate-45" />
                  </Link>
                ) : (
                  <Link
                    to="/buat-laporan"
                    className="inline-flex items-center gap-2 rounded-xl bg-mint-400 px-5 py-3 text-sm font-bold text-ink-950 shadow-lg shadow-mint-500/20 transition-transform"
                  >
                    Buat Laporan Sekarang
                    <ArrowUp className="h-4 w-4 rotate-45" />
                  </Link>
                )}
                {isSectionVisible(siteConfig, 'footer.ctaWhatsapp') && (
                  <a
                    href={buildWaUrl(siteConfig.whatsappNumber)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition-colors hover:border-mint-300 hover:bg-white/15"
                  >
                    <Phone className="h-4 w-4 text-mint-300" />
                    {siteConfig.whatsappLabel || 'WhatsApp Piket'}
                  </a>
                )}
              </div>
            </div>
          </div>
          )}

          <div className="relative container-shell pt-12 pb-6">
            <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-12">
              <div className="space-y-5 sm:col-span-2 lg:col-span-5">
                <div className="flex items-center gap-4">
                  <div className="relative">
                    <div className="absolute inset-0 rounded-full bg-mint-400/20 blur-xl" />
                    <LinmasEmblem className="relative h-16 w-16 shrink-0" />
                  </div>
                  <div>
                    <p className="font-display text-sm leading-snug font-bold tracking-wide text-white">
                      SATGAS LINMAS
                      <br />
                      KECAMATAN MANDALAJATI
                    </p>
                    <p className="mt-1 font-mono text-[10px] tracking-[0.16em] text-mint-300 uppercase">
                      Kota Bandung · Jawa Barat
                    </p>
                  </div>
                </div>
                {isSectionVisible(siteConfig, 'footer.brandDesc') && (
                  <p className="max-w-sm text-sm leading-relaxed text-slate-100">
                    Sistem Informasi Pengaduan Masyarakat untuk ketenteraman, ketertiban umum, deteksi
                    dini bencana, dan keamanan lingkungan.
                  </p>
                )}
                <div className="flex items-start gap-2.5 text-sm text-slate-100">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-mint-300" />
                  <span>{siteConfig.officialAddress}</span>
                </div>
                {isSectionVisible(siteConfig, 'footer.kelurahanChips') && (
                <div className="flex flex-wrap gap-2">
                  {['Jatihandap', 'Pasir Impun', 'Sindangjaya', 'Karangpamulang'].map((kel) => (
                    <span
                      key={kel}
                      className="rounded-full border border-white/25 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white"
                    >
                      {kel}
                    </span>
                  ))}
                </div>
                )}
              </div>

              <div className="sm:col-span-1 lg:col-span-4">
                <h3 className="mb-4 text-xs font-bold tracking-wider text-white uppercase">
                  {isStaffUser ? 'Navigasi Petugas' : 'Layanan & Informasi'}
                </h3>
                <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
                  {isStaffUser && workspaceLink ? (
                    <>
                      <li>
                        <Link
                          to={workspaceLink.to}
                          className="group inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
                        >
                          <span className="h-px w-0 bg-mint-400 transition-all group-hover:w-3" />
                          {workspaceLink.label}
                        </Link>
                      </li>
                      <li>
                        <Link
                          to="/absensi"
                          className="group inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
                        >
                          <span className="h-px w-0 bg-mint-400 transition-all group-hover:w-3" />
                          Absensi Piket
                        </Link>
                      </li>
                      <li>
                        <Link
                          to="/informasi-publik"
                          className="group inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
                        >
                          <span className="h-px w-0 bg-mint-400 transition-all group-hover:w-3" />
                          Informasi Publik
                        </Link>
                      </li>
                      <li>
                        <Link
                          to="/statistik"
                          className="group inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
                        >
                          <span className="h-px w-0 bg-mint-400 transition-all group-hover:w-3" />
                          Statistik
                        </Link>
                      </li>
                      {user?.role === 'super_admin' && (
                        <li>
                          <Link
                            to="/admin/postingan"
                            className="group inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
                          >
                            <span className="h-px w-0 bg-mint-400 transition-all group-hover:w-3" />
                            Kelola Postingan
                          </Link>
                        </li>
                      )}
                    </>
                  ) : (
                    <>
                      <li>
                        <Link
                          to="/buat-laporan"
                          className="group inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
                        >
                          <span className="h-px w-0 bg-mint-400 transition-all group-hover:w-3" />
                          Buat Laporan Kejadian
                        </Link>
                      </li>
                      <li>
                        <Link
                          to="/cek-status"
                          className="group inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
                        >
                          <span className="h-px w-0 bg-mint-400 transition-all group-hover:w-3" />
                          Cek Status
                        </Link>
                      </li>
                      <li>
                        <Link
                          to="/informasi-publik"
                          className="group inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
                        >
                          <span className="h-px w-0 bg-mint-400 transition-all group-hover:w-3" />
                          Informasi Publik
                        </Link>
                      </li>
                      <li>
                        <Link
                          to="/statistik"
                          className="group inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
                        >
                          <span className="h-px w-0 bg-mint-400 transition-all group-hover:w-3" />
                          Statistik
                        </Link>
                      </li>
                      <li>
                        <Link
                          to="/tentang"
                          className="group inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
                        >
                          <span className="h-px w-0 bg-mint-400 transition-all group-hover:w-3" />
                          Tentang
                        </Link>
                      </li>
                      <li>
                        <Link
                          to="/pusat-bantuan"
                          className="group inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
                        >
                          <span className="h-px w-0 bg-mint-400 transition-all group-hover:w-3" />
                          Pusat Bantuan
                        </Link>
                      </li>
                      <li>
                        <Link
                          to="/darurat"
                          className="group inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
                        >
                          <span className="h-px w-0 bg-mint-400 transition-all group-hover:w-3" />
                          Nomor Darurat
                        </Link>
                      </li>
                      <li>
                        <Link
                          to="/panduan"
                          className="group inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
                        >
                          <span className="h-px w-0 bg-mint-400 transition-all group-hover:w-3" />
                          Panduan Warga
                        </Link>
                      </li>
                      <li>
                        <Link
                          to="/verifikasi"
                          className="group inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
                        >
                          <span className="h-px w-0 bg-mint-400 transition-all group-hover:w-3" />
                          Verifikasi QR
                        </Link>
                      </li>
                      <li>
                        <Link
                          to="/privasi"
                          className="group inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
                        >
                          <span className="h-px w-0 bg-mint-400 transition-all group-hover:w-3" />
                          Kebijakan Privasi
                        </Link>
                      </li>
                      <li>
                        <Link
                          to="/syarat-ketentuan"
                          className="group inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
                        >
                          <span className="h-px w-0 bg-mint-400 transition-all group-hover:w-3" />
                          Syarat &amp; Ketentuan
                        </Link>
                      </li>
                    </>
                  )}
                  {customFooterPages.map((pg) => (
                    <li key={pg.id}>
                      <Link
                        to={`/halaman/${pg.slug}`}
                        className="group inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
                      >
                        <span className="h-px w-0 bg-mint-400 transition-all group-hover:w-3" />
                        <span className="truncate">{pg.title}</span>
                      </Link>
                    </li>
                  ))}
                </ul>

                {isSectionVisible(siteConfig, 'footer.operationalStatus') && (
                <div className="mt-7 rounded-2xl border border-white/20 bg-white/[0.07] p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <Radio className="h-3.5 w-3.5 text-mint-300" />
                    Status Operasional
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[11px] text-slate-100">
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-mint-400" />
                      {siteConfig.operationalHours?.[0]?.label || 'Siaga Piket 24 Jam'}
                    </span>
                    <span className="font-mono text-[10px] font-bold text-mint-300">AKTIF</span>
                  </div>
                  {siteConfig.operationalHours?.[0]?.hours && (
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-200">
                      {siteConfig.operationalHours[0].hours}
                    </p>
                  )}
                </div>
                )}
              </div>

              <div className="space-y-4 sm:col-span-1 lg:col-span-3">
                <h3 className="text-xs font-bold tracking-wider text-white uppercase">
                  Kanal Resmi
                </h3>
                {isSectionVisible(siteConfig, 'footer.officialCards') && (
                  <>
                    <a
                      href={buildWaUrl(siteConfig.whatsappNumber)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 rounded-xl border border-white/20 bg-white/[0.07] px-3 py-2.5 transition-colors hover:border-mint-300 hover:bg-white/15"
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 text-mint-300">
                        <Phone className="h-4 w-4" />
                      </span>
                      <span>
                        <span className="block text-[11px] text-slate-200">
                          {siteConfig.whatsappLabel || 'WhatsApp Piket'}
                        </span>
                        <span className="block font-mono text-xs font-semibold text-white">
                          {siteConfig.whatsappDisplay}
                        </span>
                      </span>
                    </a>
                    <a
                      href={`mailto:${siteConfig.officialEmail.replace(/^mailto:/i, '').trim()}`}
                      className="flex items-center gap-3 rounded-xl border border-white/20 bg-white/[0.07] px-3 py-2.5 transition-colors hover:border-mint-300 hover:bg-white/15"
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 text-mint-300">
                        <Mail className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[11px] text-slate-200">Email Resmi</span>
                        <span className="block truncate text-xs font-semibold text-white">
                          {siteConfig.officialEmail}
                        </span>
                      </span>
                    </a>
                  </>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {siteConfig.socialLinks
                    .filter((s) => s.active && s.url)
                    .map((soc) => {
                      const plat = soc.platform.toLowerCase();
                      const isWaSlot = plat === 'facebook' || plat === 'whatsapp';
                      const isEmailSlot =
                        plat === 'twitter' || plat === 'x' || plat === 'email' || plat === 'mail';
                      const isIgSlot = plat === 'instagram';
                      const isKnownIcon = isIgSlot || isWaSlot || isEmailSlot;

                      const href = isWaSlot
                        ? 'https://wa.me/62811131025'
                        : isEmailSlot
                          ? 'mailto:laporsimandja@gmail.com'
                          : sanitizePublicHref(soc.url);
                      const label = isWaSlot
                        ? 'WhatsApp Piket'
                        : isEmailSlot
                          ? 'Email Resmi'
                          : soc.label;
                      const openNewTab = !href.startsWith('mailto:') && !href.startsWith('tel:');

                      return (
                        <a
                          key={soc.id}
                          href={href}
                          {...(openNewTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                          title={label}
                          aria-label={`${label} Satgas Linmas Kecamatan Mandalajati`}
                          className={`inline-flex h-11 sm:h-9 items-center justify-center gap-1.5 rounded-full border border-white/25 bg-white/10 text-white transition-all hover:border-mint-300 hover:bg-white/20 ${
                            isKnownIcon ? 'w-11 sm:w-9' : 'px-3 text-[11px] font-semibold'
                          }`}
                        >
                          {isIgSlot ? (
                            <Instagram className="h-4 w-4 shrink-0" aria-hidden="true" />
                          ) : isWaSlot ? (
                            <svg
                              viewBox="0 0 24 24"
                              className="h-4 w-4 shrink-0 fill-current"
                              aria-hidden="true"
                            >
                              <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35ZM12.05 21.79h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.9-9.88 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.89 9.88Zm8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.89a11.82 11.82 0 0 0-3.48-8.42Z" />
                            </svg>
                          ) : isEmailSlot ? (
                            <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                          ) : (
                            <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
                          )}
                          {!isKnownIcon && <span>{label}</span>}
                        </a>
                      );
                    })}
                </div>
              </div>
            </div>

            <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/15 pt-5 pb-0 text-center text-[11px] text-slate-100 sm:flex-row sm:pr-44 sm:text-left lg:pr-52">
              <div className="space-y-1">
                <p>
                  &copy; {new Date().getFullYear()} Satgas Linmas Kecamatan Mandalajati. Seluruh hak
                  dilindungi.
                </p>
                <p className="text-[11px] text-slate-100">
                  Dikelola oleh{' '}
                  <span className="font-semibold text-mint-300">Bahagia Digital Group</span>
                </p>
              </div>
              <div className="flex items-center gap-4">
                <span>Kota Bandung · Jawa Barat</span>
                <span className="hidden h-3 w-px bg-white/25 sm:block" />
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-mint-400" />
                  Sistem aktif
                </span>
              </div>
            </div>
          </div>
        </footer>
      )}

      {!isDedicatedMaintenanceScreen &&
        !isStaffUser &&
        location.pathname !== '/cs' &&
        location.pathname !== '/layanan-pengaduan-langsung' &&
        location.pathname !== '/live-agent' && (
          <React.Suspense fallback={null}>
            <FloatingLiveChat />
          </React.Suspense>
        )}

      {showBackToTop && !isDedicatedMaintenanceScreen && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Kembali ke atas"
          className={`no-print fixed right-4 sm:right-6 z-40 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-ink-950 text-white shadow-xl ring-1 ring-white/10 transition-colors hover:bg-ink-800 ${
            !isStaffUser &&
            location.pathname !== '/layanan-pengaduan-langsung' &&
            location.pathname !== '/live-agent'
              ? 'bottom-24 sm:bottom-28'
              : 'bottom-4 sm:bottom-5'
          }`}
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      )}

      {!isDedicatedMaintenanceScreen && <PwaInstallBanner />}
    </div>
  );
}
