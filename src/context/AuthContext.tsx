import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  apiFetch,
  getAuthPersistPreference,
  getAuthToken,
  getDashboardRouteForRole,
  setAuthToken,
} from '../lib/api';
import { notifySiteConfigUpdated } from '../lib/siteConfig';
import {
  getInAppNotifPreference,
  getNotificationPermissionState,
  isRunningInIframe,
  registerNotificationServiceWorker,
  requestDeviceNotificationPermission,
  setInAppNotifPreference,
  showDeviceNotification,
  subscribeToWebPushDetailed,
  unsubscribeFromWebPush,
} from '../lib/notifications';
import {
  getNotificationBadgeHeading,
  resolveNotificationTarget,
} from '../lib/notificationNavigation';
import {
  initNotificationAudioUnlock,
  isNotificationSoundMuted,
  playEmergencyChime,
  playNotificationChime,
  setNotificationSoundMuted,
  unlockAudioNow,
} from '../lib/sound';
import { getScheduledChatStatus } from '../lib/serviceSchedule';
import {
  ChatMessage,
  EmergencyAlert,
  MaintenanceConfig,
  PublicPost,
  PublicUser,
  Report,
  ReportNotification,
  SpecialAnnouncement,
  TteSettings,
} from '../types';

export interface AdminPresence {
  adminOnline: boolean;
  statusLabel: string;
  connectedAdmins: number;
  manualStandby: boolean;
  mode?: 'auto' | 'online' | 'standby';
  reason?: string;
  scheduleWindow?: string;
}

export interface AuthToast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string;
}

interface AuthContextValue {
  user: PublicUser | null;
  token: string | null;
  loading: boolean;
  presence: AdminPresence;
  refreshPresence: () => Promise<void>;
  updatePresence: (next: AdminPresence) => void;
  incomingAlert: Report | null;
  dismissIncomingAlert: () => void;
  pelaporAlert: ReportNotification | null;
  dismissPelaporAlert: () => void;
  notifications: ReportNotification[];
  unreadNotifCount: number;
  notifPermission: NotificationPermission | 'unsupported';
  inAppNotifActive: boolean;
  pushSubscribed: boolean;
  pushLastError: string;
  soundMuted: boolean;
  toggleNotificationSound: () => void;
  enableDeviceNotifications: () => Promise<NotificationPermission | 'unsupported'>;
  syncWebPushSubscription: () => Promise<boolean>;
  sendTestWebPush: () => Promise<{
    ok: boolean;
    sent: number;
    failed: number;
    reason?: string;
    fallbackShown?: boolean;
  }>;
  enableInAppNotifications: (opts?: { playSound?: boolean; showToast?: boolean }) => Promise<void>;
  refreshNotifPermissionState: () => NotificationPermission | 'unsupported';
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markNotificationsReadBy: (predicate: (n: ReportNotification) => boolean) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  sessionNotice: string;
  clearSessionNotice: () => void;
  authToast: AuthToast | null;
  showAuthToast: (toast: Omit<AuthToast, 'id'>) => void;
  dismissAuthToast: () => void;
  setSession: (token: string, user: PublicUser, persist?: boolean) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  wsRef: React.MutableRefObject<WebSocket | null>;
  subscribeWsEvent: (handler: (event: { type: string; payload: unknown }) => void) => () => void;
  maintenance: MaintenanceConfig;
  maintenanceLoaded: boolean;
  serverDown: boolean;
  refreshMaintenance: () => Promise<void>;
  tteSettings: TteSettings;
  refreshTteSettings: () => Promise<void>;
  emergencyAlerts: EmergencyAlert[];
  activeEmergencyBanner: EmergencyAlert | null;
  dismissEmergencyBanner: () => void;
  refreshEmergencyAlerts: () => Promise<void>;
  specialAnnouncements: SpecialAnnouncement[];
  officialPosts: PublicPost[];
  refreshAnnouncements: () => Promise<void>;
  loginPopupOpen: boolean;
  openLoginPopup: () => void;
  dismissLoginPopup: () => void;
}

const DEFAULT_MAINTENANCE: MaintenanceConfig = {
  enabled: false,
  title: 'Sistem Sedang Dalam Pemeliharaan (Maintenance)',
  message:
    'Portal LAPOR SiMandja Satgas Linmas Kecamatan Mandalajati sedang menjalani pemeliharaan terjadwal untuk peningkatan layanan dan keamanan. Silakan kembali beberapa saat lagi atau hubungi posko Mako di WhatsApp 0811131025 untuk keadaan darurat.',
  estimatedEnd: '',
};

const MAINTENANCE_CACHE_KEY = 'simandja_maintenance_cache_v1';

function readInitialMaintenanceState(): { value: MaintenanceConfig; loaded: boolean } {
  if (typeof window !== 'undefined') {
    const w = window as Window & { __SIMANDJA_MAINTENANCE__?: Partial<MaintenanceConfig> };
    if (w.__SIMANDJA_MAINTENANCE__ && typeof w.__SIMANDJA_MAINTENANCE__.enabled === 'boolean') {
      return {
        value: {
          ...DEFAULT_MAINTENANCE,
          ...w.__SIMANDJA_MAINTENANCE__,
          enabled: Boolean(w.__SIMANDJA_MAINTENANCE__.enabled),
        },
        loaded: true,
      };
    }
    try {
      const raw = window.localStorage.getItem(MAINTENANCE_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<MaintenanceConfig>;
        if (parsed && typeof parsed.enabled === 'boolean') {
          return {
            value: {
              ...DEFAULT_MAINTENANCE,
              ...parsed,
              enabled: Boolean(parsed.enabled),
            },
            loaded: parsed.enabled === true,
          };
        }
      }
    } catch {
      // ignore storage failure
    }
  }
  return { value: DEFAULT_MAINTENANCE, loaded: false };
}

function persistMaintenanceCache(next: MaintenanceConfig) {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(MAINTENANCE_CACHE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage failure
  }
}

const DEFAULT_TTE_SETTINGS: TteSettings = {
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

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [token, setToken] = useState<string | null>(() => getAuthToken());
  const [loading, setLoading] = useState<boolean>(true);
  const [presence, setPresence] = useState<AdminPresence>(() => {
    const scheduled = getScheduledChatStatus();
    return {
      adminOnline: scheduled.adminOnline,
      statusLabel: scheduled.statusLabel,
      connectedAdmins: scheduled.adminOnline ? 1 : 0,
      manualStandby: !scheduled.adminOnline,
      mode: 'auto',
      reason: scheduled.reason,
      scheduleWindow: scheduled.scheduleWindow,
    };
  });
  const [incomingAlert, setIncomingAlert] = useState<Report | null>(null);
  const [pelaporAlert, setPelaporAlert] = useState<ReportNotification | null>(null);
  const [notifications, setNotifications] = useState<ReportNotification[]>([]);
  const notificationsRef = useRef<ReportNotification[]>([]);
  notificationsRef.current = notifications;
  const [unreadNotifCount, setUnreadNotifCount] = useState<number>(0);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermissionState()
  );
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushLastError, setPushLastError] = useState('');
  const [soundMuted, setSoundMuted] = useState<boolean>(() => isNotificationSoundMuted());
  const [inAppPrefEnabled, setInAppPrefEnabled] = useState<boolean>(() =>
    getInAppNotifPreference() || isRunningInIframe()
  );
  const inAppNotifActive = notifPermission === 'granted' || isRunningInIframe() || inAppPrefEnabled;
  const [sessionNotice, setSessionNotice] = useState<string>('');
  const [authToast, setAuthToast] = useState<AuthToast | null>(null);
  const authToastTimerRef = useRef<number | undefined>(undefined);
  const initialMaint = useRef<{ value: MaintenanceConfig; loaded: boolean } | null>(null);
  if (initialMaint.current === null) {
    initialMaint.current = readInitialMaintenanceState();
  }
  const [maintenance, setMaintenance] = useState<MaintenanceConfig>(initialMaint.current.value);
  const [maintenanceLoaded, setMaintenanceLoaded] = useState<boolean>(initialMaint.current.loaded);
  const [serverDown, setServerDown] = useState(false);
  const [tteSettings, setTteSettings] = useState<TteSettings>(DEFAULT_TTE_SETTINGS);
  const [emergencyAlerts, setEmergencyAlerts] = useState<EmergencyAlert[]>([]);
  const [activeEmergencyBanner, setActiveEmergencyBanner] = useState<EmergencyAlert | null>(null);
  const [specialAnnouncements, setSpecialAnnouncements] = useState<SpecialAnnouncement[]>([]);
  const [officialPosts, setOfficialPosts] = useState<PublicPost[]>([]);
  const [loginPopupOpen, setLoginPopupOpen] = useState<boolean>(false);
  const pendingLoginPopupRef = useRef<boolean>(false);

  const dismissAuthToast = useCallback(() => {
    if (authToastTimerRef.current) {
      window.clearTimeout(authToastTimerRef.current);
      authToastTimerRef.current = undefined;
    }
    setAuthToast(null);
  }, []);

  const showAuthToast = useCallback((toast: Omit<AuthToast, 'id'>) => {
    if (authToastTimerRef.current) {
      window.clearTimeout(authToastTimerRef.current);
    }
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setAuthToast({ id, ...toast });
    authToastTimerRef.current = window.setTimeout(() => {
      setAuthToast((curr) => (curr?.id === id ? null : curr));
    }, 4500);
  }, []);

  const wsRef = useRef<WebSocket | null>(null);
  const listenersRef = useRef<Set<(event: { type: string; payload: unknown }) => void>>(new Set());
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const notifsPrimedRef = useRef<boolean>(false);
  const userRef = useRef<PublicUser | null>(user);
  userRef.current = user;

  // Show success alert after Google OAuth register/login redirect and clean query string
  useEffect(() => {
    if (!user) return;
    try {
      const url = new URL(window.location.href);
      const welcome = url.searchParams.get('welcome');
      const loginFlag = url.searchParams.get('login');
      if (welcome !== 'google' && loginFlag !== 'google') return;

      if (welcome === 'google') {
        showAuthToast({
          type: 'success',
          title: 'Berhasil Daftar',
          message: `Selamat datang, ${user.namaLengkap || 'Warga'}! Akun Google Anda berhasil terdaftar dan langsung masuk.`,
        });
        url.searchParams.delete('welcome');
      } else if (loginFlag === 'google') {
        showAuthToast({
          type: 'success',
          title: 'Berhasil Masuk',
          message: `Selamat datang kembali, ${user.namaLengkap || 'Pengguna'}! Anda berhasil masuk dengan akun Google.`,
        });
        url.searchParams.delete('login');
      }

      const nextSearch = url.searchParams.toString();
      const nextPath = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
      window.history.replaceState({}, document.title, nextPath);
    } catch {
      // ignore URL parsing error
    }
  }, [user, showAuthToast]);

  const refreshMaintenance = useCallback(async () => {
    try {
      const res = await apiFetch<{ maintenance: MaintenanceConfig }>('/api/maintenance', {
        cache: 'no-store',
      });
      setServerDown(false);
      if (res.maintenance) {
        setMaintenance(res.maintenance);
        persistMaintenanceCache(res.maintenance);
      }
    } catch {
      // ignore transient maintenance check error
    } finally {
      setMaintenanceLoaded(true);
    }
  }, []);

  useEffect(() => {
    const onDown = () => setServerDown(true);
    const onUp = () => setServerDown(false);
    window.addEventListener('simandja:server-down', onDown);
    window.addEventListener('simandja:server-up', onUp);
    return () => {
      window.removeEventListener('simandja:server-down', onDown);
      window.removeEventListener('simandja:server-up', onUp);
    };
  }, []);

  useEffect(() => {
    if (!serverDown) return;
    const timer = window.setInterval(() => {
      void refreshMaintenance();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [serverDown, refreshMaintenance]);

  const refreshTteSettings = useCallback(async () => {
    try {
      const res = await apiFetch<{ tteSettings: TteSettings }>('/api/tte-settings', {
        cache: 'no-store',
      });
      if (res.tteSettings) {
        setTteSettings(res.tteSettings);
      }
    } catch {
      // ignore transient tte settings fetch error
    }
  }, []);

  const refreshPresence = useCallback(async () => {
    try {
      const res = await apiFetch<AdminPresence>(`/api/chat/status?_t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
      });
      if (typeof res.adminOnline === 'boolean') {
        setPresence(res);
      }
    } catch {
      // ignore transient presence fetch error
    }
  }, []);

  const updatePresence = useCallback((next: AdminPresence) => {
    setPresence(next);
    try {
      localStorage.setItem('simandja_presence_sync', JSON.stringify({ ...next, ts: Date.now() }));
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('simandja_presence');
        bc.postMessage(next);
        bc.close();
      }
    } catch {
      // ignore cross-tab broadcast restrictions
    }
  }, []);

  const refreshNotifPermissionState = useCallback(() => {
    const next = getNotificationPermissionState();
    setNotifPermission(next);
    return next;
  }, []);

  useEffect(() => {
    initNotificationAudioUnlock();
    registerNotificationServiceWorker();
    setNotifPermission(getNotificationPermissionState());
    refreshMaintenance();
    refreshTteSettings();
    refreshPresence();

    let permStatus: PermissionStatus | null = null;
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'notifications' as PermissionName })
        .then((status) => {
          permStatus = status;
          setNotifPermission(getNotificationPermissionState());
          status.onchange = () => {
            setNotifPermission(getNotificationPermissionState());
          };
        })
        .catch(() => null);
    }

    let lastFocusRefresh = 0;
    const onFocus = () => {
      setNotifPermission(getNotificationPermissionState());
      const now = Date.now();
      if (now - lastFocusRefresh > 30_000) {
        lastFocusRefresh = now;
        refreshPresence();
      }
    };
    const onVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        setNotifPermission(getNotificationPermissionState());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'simandja_presence_sync' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as AdminPresence;
          if (typeof parsed.adminOnline === 'boolean') {
            setPresence(parsed);
          }
        } catch {
          // ignore
        }
      }
    };

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel('simandja_presence');
      bc.onmessage = (ev) => {
        const data = ev.data as AdminPresence;
        if (data && typeof data.adminOnline === 'boolean') {
          setPresence(data);
        }
      };
    }

    const onSwMessage = (ev: MessageEvent) => {
      const msg = ev.data as {
        type?: string;
        payload?: { urgent?: boolean; sound?: string };
      } | null;
      if (msg?.type === 'SIMANDJA_PUSH_RECEIVED') {
        if (msg.payload?.urgent || msg.payload?.sound === 'emergency') {
          playEmergencyChime();
        } else {
          playNotificationChime();
        }
      }
    };
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('storage', onStorage);
    // Gentle fallback poll (WebSocket already pushes presence:update in real time)
    const timer = window.setInterval(() => {
      if (!document.hidden && wsRef.current?.readyState !== WebSocket.OPEN) {
        refreshPresence();
      }
    }, 60_000);
    return () => {
      if (permStatus) permStatus.onchange = null;
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('storage', onStorage);
      if (bc) bc.close();
      window.clearInterval(timer);
    };
  }, [refreshMaintenance, refreshTteSettings, refreshPresence]);

  const enableInAppNotifications = useCallback(
    async (opts?: { playSound?: boolean; showToast?: boolean }) => {
      const shouldPlay = opts?.playSound ?? true;
      const shouldToast = opts?.showToast ?? true;
      await unlockAudioNow();
      setInAppNotifPreference(true);
      setInAppPrefEnabled(true);
      if (shouldPlay) {
        playNotificationChime(true);
      }
      if (shouldToast) {
        showAuthToast({
          type: 'success',
          title: 'Notifikasi Aplikasi Aktif',
          message:
            'Bunyi peringatan dan pop-up laporan real-time di dalam aplikasi sudah aktif.',
        });
      }
    },
    [showAuthToast]
  );

  const toggleNotificationSound = useCallback(() => {
    setSoundMuted((prev) => {
      const nextMuted = !prev;
      setNotificationSoundMuted(nextMuted);
      if (!nextMuted) {
        void unlockAudioNow().then(() => playNotificationChime(true));
      }
      return nextMuted;
    });
  }, []);

  const syncWebPushSubscription = useCallback(async () => {
    const t = getAuthToken();
    const headers: Record<string, string> = t ? { Authorization: `Bearer ${t}` } : {};
    const res = await subscribeToWebPushDetailed(headers);
    setPushSubscribed(res.ok);
    setPushLastError(res.ok ? '' : res.reason || '');
    return res.ok;
  }, []);

  const sendTestWebPush = useCallback(async () => {
    await unlockAudioNow();
    playNotificationChime(true);

    const t = getAuthToken();
    const headers: Record<string, string> = t ? { Authorization: `Bearer ${t}` } : {};
    const subRes = await subscribeToWebPushDetailed(headers);
    setPushSubscribed(subRes.ok);
    setPushLastError(subRes.ok ? '' : subRes.reason || '');

    if (subRes.ok) {
      try {
        const res = await apiFetch<{
          ok: boolean;
          sent: number;
          failed: number;
          lastError?: string;
        }>('/api/push/test', {
          method: 'POST',
        });
        if (res.ok && res.sent > 0) {
          return { ok: true, sent: res.sent, failed: res.failed };
        }
        const fallbackShown = await showDeviceNotification({
          title: 'Uji Notifikasi LAPOR SiMandja',
          body: 'Suara dan notifikasi perangkat aktif.',
          url: userRef.current ? getDashboardRouteForRole(userRef.current.role) : '/',
          tag: `simandja-local-test-${Date.now()}`,
        });
        return {
          ok: false,
          sent: res.sent || 0,
          failed: res.failed || 1,
          reason: res.lastError || 'Server push belum menerima respons dari browser.',
          fallbackShown,
        };
      } catch (err) {
        const fallbackShown = await showDeviceNotification({
          title: 'Uji Notifikasi LAPOR SiMandja',
          body: 'Suara dan notifikasi perangkat aktif.',
          url: userRef.current ? getDashboardRouteForRole(userRef.current.role) : '/',
          tag: `simandja-local-test-${Date.now()}`,
        });
        return {
          ok: false,
          sent: 0,
          failed: 1,
          reason: (err as Error)?.message || 'Gagal menghubungi server uji push.',
          fallbackShown,
        };
      }
    }

    const fallbackShown =
      getNotificationPermissionState() === 'granted'
        ? await showDeviceNotification({
            title: 'Uji Notifikasi LAPOR SiMandja',
            body: 'Suara & notifikasi lokal aktif. Untuk push latar belakang, buka di tab HTTPS langsung.',
            url: userRef.current ? getDashboardRouteForRole(userRef.current.role) : '/',
            tag: `simandja-local-test-${Date.now()}`,
          })
        : false;
    return {
      ok: false,
      sent: 0,
      failed: 1,
      reason: subRes.reason || 'Langganan Web Push belum aktif.',
      fallbackShown,
    };
  }, []);

  const enableDeviceNotifications = useCallback(async () => {
    void unlockAudioNow();
    const permPromise = requestDeviceNotificationPermission();
    const perm = await permPromise;
    setNotifPermission(perm);
    if (perm === 'granted') {
      playNotificationChime(true);
      const t = getAuthToken();
      const headers: Record<string, string> = t ? { Authorization: `Bearer ${t}` } : {};
      const pushRes = await subscribeToWebPushDetailed(headers);
      setPushSubscribed(pushRes.ok);
      setPushLastError(pushRes.ok ? '' : pushRes.reason || '');
      await showDeviceNotification({
        title: 'Notifikasi LAPOR SiMandja Aktif',
        body: pushRes.ok
          ? 'Notifikasi push latar belakang & suara peringatan aktif di perangkat ini.'
          : 'Notifikasi browser, suara bel, dan pop-up real-time telah aktif.',
        url: userRef.current ? getDashboardRouteForRole(userRef.current.role) : '/',
        tag: 'simandja-notif-enabled',
      });
      showAuthToast({
        type: 'success',
        title: pushRes.ok ? 'Push Latar Belakang Aktif' : 'Notifikasi Sistem Diizinkan',
        message: pushRes.ok
          ? 'Notifikasi Web Push & suara aktif: pemberitahuan tetap masuk meski tab ditutup.'
          : pushRes.reason || 'Pemberitahuan browser, suara bel, dan pop-up real-time telah aktif.',
      });
    } else if (perm === 'denied' || perm === 'unsupported') {
      await enableInAppNotifications({ playSound: true, showToast: true });
    }
    return perm;
  }, [enableInAppNotifications, showAuthToast]);

  const subscribeWsEvent = useCallback(
    (handler: (event: { type: string; payload: unknown }) => void) => {
      listenersRef.current.add(handler);
      return () => {
        listenersRef.current.delete(handler);
      };
    },
    []
  );

  const refreshNotifications = useCallback(async () => {
    const currentToken = getAuthToken();
    if (!currentToken && !userRef.current) {
      setNotifications([]);
      setUnreadNotifCount(0);
      seenNotifIdsRef.current.clear();
      notifsPrimedRef.current = false;
      return;
    }
    try {
      const res = await apiFetch<{ notifications: ReportNotification[]; unreadCount: number }>(
        '/api/notifications',
        { cache: 'no-store' }
      );
      const rawUnread = (res.notifications || []).filter((n) => !n.read);
      const seenKeys = new Set<string>();
      const list = rawUnread.filter((n) => {
        const eventKey = `${n.id}`;
        const sigKey = `${n.type || ''}|${n.ticketNumber || ''}|${(n.judul || '').trim()}|${(n.message || '').trim()}`;
        if (seenKeys.has(eventKey) || seenKeys.has(sigKey)) return false;
        seenKeys.add(eventKey);
        seenKeys.add(sigKey);
        return true;
      });
      if (!notifsPrimedRef.current) {
        for (const n of list) seenNotifIdsRef.current.add(n.id);
        notifsPrimedRef.current = true;
      } else {
        const newlyArrived = list.filter((n) => !n.read && !seenNotifIdsRef.current.has(n.id));
        for (const n of list) seenNotifIdsRef.current.add(n.id);
        if (newlyArrived.length > 0) {
          const latest = newlyArrived[0];
          const currUser = userRef.current;
          if (latest.type === 'emergency') {
            playEmergencyChime();
          } else {
            playNotificationChime();
          }
          setPelaporAlert(latest);
          if (currUser) {
            const target = resolveNotificationTarget(latest, currUser.role);
            showDeviceNotification({
              title: getNotificationBadgeHeading(latest),
              body: `${latest.judul}: ${latest.message}`,
              url: target.url,
              tag: `notif-${latest.id}`,
            });
          }
        }
      }
      setNotifications(list);
      setUnreadNotifCount(list.length);
    } catch {
      // ignore transient notification load failure
    }
  }, []);

  const markNotificationRead = useCallback(async (id: string) => {
    const next = notificationsRef.current.filter((n) => n.id !== id);
    notificationsRef.current = next;
    setNotifications(next);
    setUnreadNotifCount(next.length);
    setPelaporAlert((prev) => (prev?.id === id ? null : prev));
    try {
      await apiFetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
        method: 'PATCH',
      });
    } catch {
      // ignore
    }
  }, []);

  const markNotificationsReadBy = useCallback(
    async (predicate: (n: ReportNotification) => boolean) => {
      const matchedIds = notificationsRef.current.filter(predicate).map((n) => n.id);
      if (matchedIds.length === 0) return;
      const idSet = new Set(matchedIds);
      const next = notificationsRef.current.filter((n) => !idSet.has(n.id));
      notificationsRef.current = next;
      setNotifications(next);
      setUnreadNotifCount(next.length);
      setPelaporAlert((prev) => (prev && idSet.has(prev.id) ? null : prev));
      try {
        await apiFetch('/api/notifications/read-batch', {
          method: 'POST',
          body: JSON.stringify({ ids: matchedIds }),
        });
      } catch {
        // ignore
      }
    },
    []
  );

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications([]);
    notificationsRef.current = [];
    setUnreadNotifCount(0);
    setPelaporAlert(null);
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
    } catch {
      // ignore
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const currentToken = getAuthToken();
    try {
      const res = await apiFetch<{ user: PublicUser | null }>('/api/auth/me', { cache: 'no-store' });
      if (!res.user) {
        setAuthToken(null);
        setUser(null);
        setToken(null);
        setNotifications([]);
        setUnreadNotifCount(0);
      } else {
        setUser(res.user);
        if (currentToken) {
          setToken(currentToken);
        }
        setSessionNotice('');
      }
    } catch (err) {
      const eObj = err as Error & { status?: number; data?: { maintenance?: boolean } };
      const status = eObj.status;
      if (status === 401 || status === 403 || status === 503 || eObj.data?.maintenance) {
        setAuthToken(null);
        setUser(null);
        setToken(null);
        setNotifications([]);
        setUnreadNotifCount(0);
        if (status === 503 || eObj.data?.maintenance) {
          void refreshMaintenance();
        }
      }
    } finally {
      setLoading(false);
    }
  }, [refreshMaintenance]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const refreshEmergencyAlerts = useCallback(async () => {
    if (!getAuthToken() && !userRef.current) {
      setEmergencyAlerts([]);
      return;
    }
    try {
      const res = await apiFetch<{ alerts: EmergencyAlert[] }>('/api/emergency-alerts');
      setEmergencyAlerts(res.alerts || []);
    } catch {
      // ignore if user role is pelapor or transient failure
    }
  }, []);

  const refreshAnnouncements = useCallback(async () => {
    try {
      const postsRes = await apiFetch<{ posts: PublicPost[] }>('/api/posts', { cache: 'no-store' });
      const posts = Array.isArray(postsRes.posts) ? postsRes.posts : [];
      setOfficialPosts(posts);
    } catch {
      // ignore transient posts fetch error
    }

    const currUser = userRef.current;
    if (
      currUser &&
      (currUser.role === 'anggota' ||
        currUser.role === 'admin_kelurahan' ||
        currUser.role === 'super_admin')
    ) {
      try {
        const annRes = await apiFetch<{ announcements: SpecialAnnouncement[] }>(
          '/api/special-announcements',
          { cache: 'no-store' }
        );
        setSpecialAnnouncements(Array.isArray(annRes.announcements) ? annRes.announcements : []);
      } catch {
        // ignore transient error
      }
    } else {
      setSpecialAnnouncements([]);
    }
  }, []);

  const dismissLoginPopup = useCallback(() => {
    setLoginPopupOpen(false);
    pendingLoginPopupRef.current = false;
    const curr = userRef.current;
    if (curr) {
      try {
        sessionStorage.setItem(`simandja_info_popup_seen_${curr.id}`, '1');
      } catch {
        // ignore storage restrictions
      }
    }
  }, []);

  const openLoginPopup = useCallback(() => {
    setLoginPopupOpen(true);
  }, []);

  useEffect(() => {
    refreshAnnouncements();
  }, [refreshAnnouncements]);

  useEffect(() => {
    if (user) {
      refreshNotifications();
      refreshAnnouncements();
      if (notifPermission === 'granted') {
        void syncWebPushSubscription();
      }
      if (user.role === 'anggota' || user.role === 'admin_kelurahan' || user.role === 'super_admin') {
        refreshEmergencyAlerts();
      } else {
        setEmergencyAlerts([]);
      }
      const pollTimer = window.setInterval(() => {
        if (!document.hidden && wsRef.current?.readyState !== WebSocket.OPEN) {
          refreshNotifications();
        }
      }, 60_000);
      return () => window.clearInterval(pollTimer);
    } else {
      seenNotifIdsRef.current.clear();
      notifsPrimedRef.current = false;
      setSpecialAnnouncements([]);
      setLoginPopupOpen(false);
      setPushSubscribed(false);
      pendingLoginPopupRef.current = false;
    }
  }, [user, notifPermission, refreshNotifications, refreshEmergencyAlerts, refreshAnnouncements, syncWebPushSubscription]);

  useEffect(() => {
    if (!user) return;
    if (user.role !== 'anggota') {
      setLoginPopupOpen(false);
      pendingLoginPopupRef.current = false;
      return;
    }

    const hasStaffInfo = specialAnnouncements.length > 0;
    if (!hasStaffInfo) return;

    let alreadySeen = false;
    try {
      alreadySeen = sessionStorage.getItem(`simandja_info_popup_seen_${user.id}`) === '1';
    } catch {
      alreadySeen = false;
    }

    if (pendingLoginPopupRef.current || !alreadySeen) {
      pendingLoginPopupRef.current = false;
      setLoginPopupOpen(true);
      try {
        sessionStorage.setItem(`simandja_info_popup_seen_${user.id}`, '1');
      } catch {
        // ignore
      }
    }
  }, [user, specialAnnouncements]);

  const setSession = useCallback((newToken: string, newUser: PublicUser, persist?: boolean) => {
    const shouldPersist = persist ?? getAuthPersistPreference();
    setAuthToken(newToken, shouldPersist);
    try {
      sessionStorage.removeItem(`simandja_info_popup_seen_${newUser.id}`);
    } catch {
      // ignore
    }
    pendingLoginPopupRef.current = true;
    setToken(newToken);
    setUser(newUser);
    setSessionNotice('');
  }, []);

  const logout = useCallback(async () => {
    try {
      const currToken = getAuthToken();
      if (currToken || userRef.current) {
        await unsubscribeFromWebPush(
          currToken ? { Authorization: `Bearer ${currToken}` } : {}
        );
      }
    } catch {
      // ignore
    }
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setToken(null);
    setUser(null);
    setNotifications([]);
    setUnreadNotifCount(0);
    setEmergencyAlerts([]);
    setActiveEmergencyBanner(null);
    setSpecialAnnouncements([]);
    setLoginPopupOpen(false);
    setPushSubscribed(false);
    pendingLoginPopupRef.current = false;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'auth:identify', token: null }));
    }
  }, []);

  // Global WebSocket connection with exponential backoff to prevent reconnect storms
  useEffect(() => {
    let closed = false;
    let reconnectTimer: number | undefined;
    let reconnectAttempts = 0;
    let hasConnectedBefore = false;

    function scheduleReconnect() {
      if (closed) return;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      // Exponential backoff: 5s -> 10s -> 20s -> 40s -> 60s cap
      const delayMs = Math.min(60_000, 5000 * Math.pow(2, Math.min(reconnectAttempts, 4)));
      reconnectAttempts += 1;
      reconnectTimer = window.setTimeout(() => {
        if (closed) return;
        if (typeof document !== 'undefined' && document.hidden) {
          scheduleReconnect();
          return;
        }
        connect();
      }, delayMs);
    }

    function connect() {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        reconnectAttempts = 0;
        const t = getAuthToken();
        if (t) {
          ws.send(JSON.stringify({ type: 'auth:identify', token: t }));
        }
        // Only refetch user & presence on actual reconnect after a drop (initial mount already fetches them)
        if (hasConnectedBefore) {
          refreshUser();
          refreshPresence();
          refreshTteSettings();
        }
        hasConnectedBefore = true;
        for (const listener of listenersRef.current) {
          listener({ type: 'ws:open', payload: null });
        }
      };

      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data) as { type: string; payload: unknown };
          if (parsed.type === 'presence:update') {
            const next = parsed.payload as AdminPresence;
            setPresence((prev) =>
              prev.adminOnline === next.adminOnline &&
              prev.statusLabel === next.statusLabel &&
              prev.connectedAdmins === next.connectedAdmins &&
              prev.manualStandby === next.manualStandby &&
              prev.mode === next.mode &&
              prev.reason === next.reason &&
              prev.scheduleWindow === next.scheduleWindow
                ? prev
                : next
            );
          }
          if (parsed.type === 'maintenance:updated' && parsed.payload) {
            const nextMaint = parsed.payload as MaintenanceConfig;
            setMaintenance(nextMaint);
            setMaintenanceLoaded(true);
            persistMaintenanceCache(nextMaint);
            if (nextMaint.enabled && userRef.current && userRef.current.role !== 'super_admin') {
              setAuthToken(null);
              setToken(null);
              setUser(null);
              setNotifications([]);
              setUnreadNotifCount(0);
              setEmergencyAlerts([]);
              setActiveEmergencyBanner(null);
              setSpecialAnnouncements([]);
              setLoginPopupOpen(false);
            }
          }
          if (parsed.type === 'tte:updated' && parsed.payload) {
            setTteSettings(parsed.payload as TteSettings);
          }
          if (parsed.type === 'session:revoked') {
            const p = parsed.payload as { reason?: string };
            setAuthToken(null);
            setToken(null);
            setUser(null);
            setNotifications([]);
            setUnreadNotifCount(0);
            setEmergencyAlerts([]);
            setActiveEmergencyBanner(null);
            setSessionNotice(p?.reason || 'Sesi Anda telah diakhiri oleh Super Admin.');
          }
          if (parsed.type === 'emergency:alert') {
            const alert = parsed.payload as EmergencyAlert;
            setEmergencyAlerts((prev) => (prev.some((a) => a.id === alert.id) ? prev : [alert, ...prev]));
            const curr = userRef.current;
            if (
              curr &&
              (curr.role === 'anggota' ||
                curr.role === 'admin_kelurahan' ||
                curr.role === 'cs' ||
                curr.role === 'super_admin')
            ) {
              setActiveEmergencyBanner(alert);
              playEmergencyChime();
              showDeviceNotification({
                title: `[${alert.severity.toUpperCase()}] ${alert.title}`,
                body: alert.message,
                url:
                  curr.role === 'super_admin'
                    ? '/admin?tab=darurat'
                    : curr.role === 'anggota'
                      ? '/anggota?tab=pengaduan'
                      : `${getDashboardRouteForRole(curr.role)}?tab=laporan`,
                tag: `emergency-${alert.id}`,
                urgent: true,
              });
            }
          }
          if (parsed.type === 'emergency:alert_updated') {
            const updated = parsed.payload as EmergencyAlert;
            setEmergencyAlerts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
            setActiveEmergencyBanner((curr) => (curr?.id === updated.id ? updated : curr));
          }
          if (parsed.type === 'emergency:alert_deleted') {
            const payload = parsed.payload as { id?: string } | undefined;
            if (payload?.id) {
              setEmergencyAlerts((prev) => prev.filter((a) => a.id !== payload.id));
              setActiveEmergencyBanner((curr) => (curr?.id === payload.id ? null : curr));
              setNotifications((prev) =>
                prev.filter((n) => !(n.type === 'emergency' && n.reportId === payload.id))
              );
            }
          }
          if (parsed.type === 'site_config:updated') {
            const payload = parsed.payload as { siteConfig?: Parameters<typeof notifySiteConfigUpdated>[0] } | undefined;
            notifySiteConfigUpdated(payload?.siteConfig);
          }
          if (parsed.type === 'report:created') {
            const report = parsed.payload as Report;
            const curr = userRef.current;
            if (
              curr &&
              (curr.role === 'super_admin' ||
                curr.role === 'cs' ||
                curr.role === 'anggota' ||
                (curr.role === 'admin_kelurahan' && curr.kelurahan === report.kelurahan))
            ) {
              setIncomingAlert(report);
              if (report.urgensi === 'Darurat') {
                playEmergencyChime();
              } else {
                playNotificationChime();
              }
              if (curr.role === 'super_admin' || curr.role === 'cs' || curr.role === 'admin_kelurahan') {
                showDeviceNotification({
                  title: `Laporan Baru · ${report.ticketNumber}`,
                  body: `Kel. ${report.kelurahan} (${report.urgensi}): ${report.judul}`,
                  url: `${getDashboardRouteForRole(curr.role)}?reportId=${encodeURIComponent(report.id)}`,
                  tag: `report-new-${report.id}`,
                  urgent: report.urgensi === 'Darurat',
                });
              }
            }
          }
          if (parsed.type === 'notification:created') {
            const notif = parsed.payload as ReportNotification;
            const isNewNotif = !seenNotifIdsRef.current.has(notif.id);
            seenNotifIdsRef.current.add(notif.id);
            setNotifications((prev) => {
              const dup = prev.some(
                (n) =>
                  n.id === notif.id ||
                  (n.type === notif.type &&
                    n.ticketNumber === notif.ticketNumber &&
                    (n.judul || '').trim() === (notif.judul || '').trim() &&
                    (n.message || '').trim() === (notif.message || '').trim())
              );
              if (dup) return prev;
              const next = [notif, ...prev];
              if (!notif.read) {
                setUnreadNotifCount(next.filter((x) => !x.read).length);
              }
              return next;
            });
            const curr = userRef.current;
            if (isNewNotif && curr && notif.userId === curr.id) {
              setPelaporAlert(notif);
              if (notif.type === 'emergency') {
                playEmergencyChime();
              } else {
                playNotificationChime();
              }
              const target = resolveNotificationTarget(notif, curr.role);
              showDeviceNotification({
                title: getNotificationBadgeHeading(notif),
                body: `${notif.judul}: ${notif.message}`,
                url: target.url,
                tag: `notif-${notif.id}`,
                urgent: notif.type === 'emergency',
              });
            }
          }
          if (parsed.type === 'chat:message') {
            const msg = parsed.payload as ChatMessage;
            const curr = userRef.current;
            if (curr?.role === 'super_admin' && msg.senderRole === 'warga') {
              playNotificationChime();
              showDeviceNotification({
                title: `Pesan Langsung · ${msg.senderName}`,
                body: msg.text,
                url: '/admin?tab=chat',
                tag: `chat-${msg.sessionId}`,
              });
            }
          }
          if (
            parsed.type === 'special_announcement:created' ||
            parsed.type === 'special_announcement:deleted'
          ) {
            void refreshAnnouncements();
            const curr = userRef.current;
            if (
              parsed.type === 'special_announcement:created' &&
              curr &&
              curr.role === 'anggota'
            ) {
              setLoginPopupOpen(true);
            }
          }
          for (const listener of listenersRef.current) {
            listener(parsed);
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        if (!closed) {
          scheduleReconnect();
        }
      };
    }

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [refreshUser, refreshAnnouncements, refreshTteSettings]);

  // Re-identify on explicit in-memory token update (preserving cookie-based auth when token is null on initial load)
  useEffect(() => {
    if (token && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'auth:identify', token }));
    }
  }, [token]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        presence,
        refreshPresence,
        updatePresence,
        incomingAlert,
        dismissIncomingAlert: () => setIncomingAlert(null),
        pelaporAlert,
        dismissPelaporAlert: () => setPelaporAlert(null),
        notifications,
        unreadNotifCount,
        notifPermission,
        inAppNotifActive,
        pushSubscribed,
        pushLastError,
        soundMuted,
        toggleNotificationSound,
        enableDeviceNotifications,
        syncWebPushSubscription,
        sendTestWebPush,
        enableInAppNotifications,
        refreshNotifPermissionState,
        refreshNotifications,
        markNotificationRead,
        markNotificationsReadBy,
        markAllNotificationsRead,
        sessionNotice,
        clearSessionNotice: () => setSessionNotice(''),
        authToast,
        showAuthToast,
        dismissAuthToast,
        setSession,
        refreshUser,
        logout,
        wsRef,
        subscribeWsEvent,
        maintenance,
        maintenanceLoaded,
        serverDown,
        refreshMaintenance,
        tteSettings,
        refreshTteSettings,
        emergencyAlerts,
        activeEmergencyBanner,
        dismissEmergencyBanner: () => setActiveEmergencyBanner(null),
        refreshEmergencyAlerts,
        specialAnnouncements,
        officialPosts,
        refreshAnnouncements,
        loginPopupOpen,
        openLoginPopup,
        dismissLoginPopup,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

