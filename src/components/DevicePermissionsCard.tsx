import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Camera,
  CheckCircle2,
  ExternalLink,
  MapPin,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Volume2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isIosDevice, isRunningInIframe, isStandalonePwa } from '../lib/notifications';
import { initNotificationAudioUnlock } from '../lib/sound';

type PermState = 'granted' | 'in_app' | 'denied' | 'prompt' | 'unsupported' | 'checking';

interface DevicePermissionsCardProps {
  compact?: boolean;
  includeCamera?: boolean;
  variant?: 'card' | 'navbar';
  onOpenPopover?: () => void;
}

const GEO_GRANTED_KEY = 'simandja_geo_granted';
const CAM_GRANTED_KEY = 'simandja_cam_granted';
export const PERMISSIONS_CHANGED_EVENT = 'simandja:permissions-changed';

export function emitPermissionsChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(PERMISSIONS_CHANGED_EVENT));
  }
}

export function markSessionGeoGranted() {
  try {
    window.sessionStorage.setItem(GEO_GRANTED_KEY, '1');
  } catch {
    // ignore
  }
  emitPermissionsChanged();
}

export function markSessionCamGranted() {
  try {
    window.sessionStorage.setItem(CAM_GRANTED_KEY, '1');
  } catch {
    // ignore
  }
  emitPermissionsChanged();
}

function getGeoPositionWithFallback(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      resolve,
      (err) => {
        if (err.code !== err.PERMISSION_DENIED) {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: false,
            timeout: 10000,
            maximumAge: 120000,
          });
        } else {
          reject(err);
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  });
}

async function openCameraStreamWithFallback(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'user' } } });
  } catch (err) {
    const name = (err as Error)?.name || '';
    if (name === 'OverconstrainedError' || name === 'NotFoundError' || name === 'AbortError') {
      return await navigator.mediaDevices.getUserMedia({ video: true });
    }
    throw err;
  }
}

export function DevicePermissionsCard({
  compact = false,
  includeCamera,
  variant = 'card',
  onOpenPopover,
}: DevicePermissionsCardProps) {
  const {
    user,
    notifPermission,
    inAppNotifActive,
    pushSubscribed,
    enableDeviceNotifications,
    enableInAppNotifications,
    refreshNotifPermissionState,
    sendTestWebPush,
  } = useAuth();

  const showCamera = includeCamera ?? Boolean(user);

  const [geoState, setGeoState] = useState<PermState>('checking');
  const [camState, setCamState] = useState<PermState>('checking');
  const [busyKey, setBusyKey] = useState<'notif' | 'geo' | 'cam' | 'all' | 'push' | null>(null);
  const [statusFeedback, setStatusFeedback] = useState('');
  const [showNotifGuide, setShowNotifGuide] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const inIframe = isRunningInIframe();
  const isIosBrowser = isIosDevice() && !isStandalonePwa();

  const queryPermissions = useCallback(async (): Promise<{
    geo: PermState;
    cam: PermState;
  }> => {
    refreshNotifPermissionState();

    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      return { geo: 'unsupported', cam: 'unsupported' };
    }

    let nextGeo: PermState = 'prompt';
    if (!('geolocation' in navigator)) {
      nextGeo = 'unsupported';
    } else if (navigator.permissions?.query) {
      try {
        const res = await navigator.permissions.query({ name: 'geolocation' });
        nextGeo = res.state as PermState;
        res.onchange = () => setGeoState(res.state as PermState);
      } catch {
        nextGeo = window.sessionStorage.getItem(GEO_GRANTED_KEY) === '1' ? 'granted' : 'prompt';
      }
    } else if (window.sessionStorage.getItem(GEO_GRANTED_KEY) === '1') {
      nextGeo = 'granted';
    }
    setGeoState(nextGeo);

    let nextCam: PermState = 'unsupported';
    if (showCamera) {
      nextCam = 'prompt';
      if (!navigator.mediaDevices?.getUserMedia) {
        nextCam = 'unsupported';
      } else {
        let resolvedByPermApi = false;
        if (navigator.permissions?.query) {
          try {
            const res = await navigator.permissions.query({ name: 'camera' as PermissionName });
            nextCam = res.state as PermState;
            res.onchange = () => setCamState(res.state as PermState);
            resolvedByPermApi = true;
          } catch {
            resolvedByPermApi = false;
          }
        }
        if (!resolvedByPermApi) {
          try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const hasLabeledCamera = devices.some((d) => d.kind === 'videoinput' && Boolean(d.label));
            if (hasLabeledCamera || window.sessionStorage.getItem(CAM_GRANTED_KEY) === '1') {
              nextCam = 'granted';
            }
          } catch {
            if (window.sessionStorage.getItem(CAM_GRANTED_KEY) === '1') {
              nextCam = 'granted';
            }
          }
        }
      }
      setCamState(nextCam);
    }

    return { geo: nextGeo, cam: nextCam };
  }, [refreshNotifPermissionState, showCamera]);

  const mappedNotifState: PermState =
    notifPermission === 'granted'
      ? 'granted'
      : notifPermission === 'default'
        ? 'prompt'
        : inAppNotifActive
          ? 'in_app'
          : notifPermission === 'denied'
            ? 'denied'
            : 'unsupported';

  useEffect(() => {
    void queryPermissions();

    const handleExternalChange = () => {
      void queryPermissions();
    };
    const handleVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        void queryPermissions();
      }
    };

    window.addEventListener(PERMISSIONS_CHANGED_EVENT, handleExternalChange);
    window.addEventListener('focus', handleExternalChange);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener(PERMISSIONS_CHANGED_EVENT, handleExternalChange);
      window.removeEventListener('focus', handleExternalChange);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [queryPermissions]);

  useEffect(() => {
    if (!popoverOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopoverOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [popoverOpen]);

  const requestNotif = async (): Promise<'granted' | 'in_app' | 'prompt'> => {
    // Call enableDeviceNotifications FIRST (before any await) so native HTTPS Notification prompt stays in user gesture
    if (notifPermission === 'default') {
      const next = await enableDeviceNotifications();
      initNotificationAudioUnlock();
      if (next === 'granted') {
        setShowNotifGuide(false);
        setStatusFeedback('Izin notifikasi berhasil diaktifkan.');
        return 'granted';
      }
      if (next === 'denied' || next === 'unsupported') {
        setShowNotifGuide(true);
        setStatusFeedback(
          inIframe
            ? 'Pop-up notifikasi diblokir mode pratinjau; buka di tab baru HTTPS atau gunakan Mode Aplikasi.'
            : 'Browser memblokir notifikasi OS; Mode Aplikasi diaktifkan.'
        );
        return 'in_app';
      }
      setStatusFeedback('Pilih Izinkan pada pop-up browser untuk mengaktifkan notifikasi.');
      return 'prompt';
    }

    initNotificationAudioUnlock();
    if (notifPermission === 'granted') {
      setShowNotifGuide(false);
      setStatusFeedback('Izin notifikasi sudah aktif.');
      return 'granted';
    }

    await enableInAppNotifications({ playSound: true, showToast: true });
    setShowNotifGuide(true);
    setStatusFeedback('Mode Aplikasi aktif. Buka ikon gembok browser jika ingin izinkan OS.');
    return 'in_app';
  };

  const requestGeo = async (): Promise<PermState> => {
    if (!('geolocation' in navigator)) {
      setGeoState('unsupported');
      return 'unsupported';
    }
    try {
      await getGeoPositionWithFallback();
      setGeoState('granted');
      markSessionGeoGranted();
      setStatusFeedback('Izin lokasi GPS berhasil diaktifkan.');
      return 'granted';
    } catch (err) {
      const geoErr = err as GeolocationPositionError;
      if (geoErr?.code === 1) {
        setGeoState('denied');
        setStatusFeedback(
          'Izin lokasi diblokir browser. Aktifkan lewat ikon gembok di bilah alamat.'
        );
        return 'denied';
      }
      setStatusFeedback('Sinyal GPS belum terbaca, pastikan GPS aktif lalu ulangi.');
      return 'prompt';
    }
  };

  const requestCamera = async (): Promise<PermState> => {
    if (!showCamera) return 'unsupported';
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamState('unsupported');
      return 'unsupported';
    }
    try {
      const stream = await openCameraStreamWithFallback();
      stream.getTracks().forEach((t) => t.stop());
      setCamState('granted');
      markSessionCamGranted();
      setStatusFeedback('Izin akses kamera berhasil diaktifkan.');
      return 'granted';
    } catch (err) {
      const name = (err as Error)?.name || '';
      if (
        name === 'NotAllowedError' ||
        name === 'PermissionDeniedError' ||
        name === 'SecurityError'
      ) {
        setCamState('denied');
        setStatusFeedback(
          'Izin kamera ditolak browser. Aktifkan akses kamera lewat ikon gembok di bilah alamat.'
        );
        return 'denied';
      }
      setStatusFeedback('Kamera tidak terdeteksi atau sedang dipakai aplikasi lain.');
      return 'prompt';
    }
  };

  const handleEnableNotif = async () => {
    setBusyKey('notif');
    setStatusFeedback('');
    try {
      await requestNotif();
    } finally {
      setBusyKey(null);
    }
  };

  const handleTestInAppSound = async () => {
    setBusyKey('notif');
    try {
      await enableInAppNotifications({ playSound: true, showToast: true });
      setStatusFeedback('Bunyi & pop-up dalam aplikasi aktif.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleTestBackgroundPush = async () => {
    setBusyKey('push');
    setStatusFeedback('');
    try {
      const res = await sendTestWebPush();
      if (res.ok && res.sent > 0) {
        setStatusFeedback(`Notifikasi push & suara aktif (${res.sent} perangkat terkirim).`);
      } else if (res.fallbackShown) {
        setStatusFeedback(
          res.reason
            ? `Notifikasi lokal & suara berbunyi. Info push latar belakang: ${res.reason}`
            : 'Notifikasi lokal & suara berbunyi.'
        );
      } else {
        setStatusFeedback(
          res.reason || 'Notifikasi push belum terkirim; pastikan izin notifikasi OS aktif di tab HTTPS.'
        );
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleEnableGeo = async () => {
    setBusyKey('geo');
    setStatusFeedback('');
    try {
      await requestGeo();
    } finally {
      setBusyKey(null);
    }
  };

  const handleEnableCamera = async () => {
    setBusyKey('cam');
    setStatusFeedback('');
    try {
      await requestCamera();
    } finally {
      setBusyKey(null);
    }
  };

  const handleEnableAll = async () => {
    setBusyKey('all');
    setStatusFeedback('');
    try {
      // Launch all pending native permission requests synchronously within the same click gesture
      const needNotif = mappedNotifState !== 'granted' && mappedNotifState !== 'in_app';
      const needGeo = geoState !== 'granted' && geoState !== 'unsupported';
      const needCam = showCamera && camState !== 'granted' && camState !== 'unsupported';

      const notifPromise: Promise<'granted' | 'in_app' | 'prompt'> = needNotif
        ? requestNotif()
        : Promise.resolve(mappedNotifState === 'granted' ? 'granted' : 'in_app');
      const geoPromise: Promise<PermState> = needGeo ? requestGeo() : Promise.resolve(geoState);
      const camPromise: Promise<PermState> = needCam ? requestCamera() : Promise.resolve(camState);

      const [nRes, gRes, cRes] = await Promise.all([notifPromise, geoPromise, camPromise]);

      const activeLabels: string[] = [];
      if (nRes === 'granted') {
        activeLabels.push('Notifikasi');
      } else if (nRes === 'in_app') {
        activeLabels.push('Notifikasi App');
      }
      if (gRes === 'granted') activeLabels.push('Lokasi');
      if (showCamera && cRes === 'granted') activeLabels.push('Kamera');

      const expectedCount = showCamera ? 3 : 2;
      if (activeLabels.length === expectedCount) {
        setStatusFeedback(
          showCamera
            ? 'Semua izin (Notifikasi, Lokasi, Kamera) aktif.'
            : 'Izin Notifikasi dan Lokasi aktif.'
        );
      } else if (activeLabels.length > 0) {
        setStatusFeedback(`Aktif: ${activeLabels.join(', ')}. Klik tombol tiap izin jika pop-up belum muncul.`);
      } else {
        setStatusFeedback('Klik tombol "Izinkan" pada masing-masing baris (Notifikasi, Lokasi, Kamera) untuk memunculkan pop-up browser.');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const isChecking = geoState === 'checking' || (showCamera && camState === 'checking');

  const allGranted =
    !isChecking &&
    (mappedNotifState === 'granted' || mappedNotifState === 'in_app') &&
    (geoState === 'granted' || geoState === 'unsupported') &&
    (!showCamera || camState === 'granted' || camState === 'unsupported');

  const items: {
    key: 'notif' | 'geo' | 'cam';
    title: string;
    state: PermState;
    icon: typeof Bell;
    onRequest: () => void;
  }[] = [
    {
      key: 'notif',
      title: 'Notifikasi',
      state: mappedNotifState,
      icon: mappedNotifState === 'in_app' ? Volume2 : Bell,
      onRequest: handleEnableNotif,
    },
    {
      key: 'geo',
      title: 'Lokasi',
      state: geoState,
      icon: MapPin,
      onRequest: handleEnableGeo,
    },
    ...(showCamera
      ? [
          {
            key: 'cam' as const,
            title: 'Kamera',
            state: camState,
            icon: Camera,
            onRequest: handleEnableCamera,
          },
        ]
      : []),
  ];

  const pendingCount = items.filter(
    (item) =>
      item.state !== 'granted' &&
      item.state !== 'in_app' &&
      item.state !== 'unsupported' &&
      item.state !== 'checking'
  ).length;

  useEffect(() => {
    if (allGranted && popoverOpen) {
      setPopoverOpen(false);
    }
  }, [allGranted, popoverOpen]);

  if (variant === 'navbar') {
    if (!user || isChecking || allGranted || pendingCount === 0) {
      return null;
    }

    return (
      <div className="relative" ref={popoverRef}>
        <button
          type="button"
          onClick={() => {
            onOpenPopover?.();
            setPopoverOpen((prev) => !prev);
          }}
          title={`Izin Perangkat (${pendingCount} belum diizinkan)`}
          aria-label={`Izin Perangkat (${pendingCount} belum diizinkan)`}
          aria-expanded={popoverOpen}
          className={`relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border transition-all ${
            popoverOpen
              ? 'border-amber-400/60 bg-amber-400 text-ink-950'
              : 'border-amber-400/35 bg-amber-400/10 text-amber-300 hover:border-amber-400/55 hover:bg-amber-400/20'
          }`}
        >
          <ShieldAlert className="h-4 w-4" />
          <span className="absolute -top-1 -right-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-amber-500 px-1 font-mono text-[10px] font-extrabold text-ink-950 tabular-nums ring-2 ring-ink-950">
            {pendingCount}
          </span>
        </button>

        {popoverOpen && (
          <div className="absolute top-full -right-12 z-[80] mt-2 w-[min(284px,calc(100vw-1.25rem))] origin-top-right overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_22px_50px_-20px_rgba(4,11,9,0.42)] sm:right-0 sm:w-[296px] sm:rounded-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-ink-950 px-3 py-2 text-white">
              <div className="flex min-w-0 items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-mint-400" />
                <span className="font-display truncate text-[11px] font-bold">
                  Izin Perangkat
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void queryPermissions()}
                  title="Cek ulang izin"
                  aria-label="Cek ulang izin"
                  className="cursor-pointer rounded-md p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <RefreshCw className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setPopoverOpen(false)}
                  aria-label="Tutup panel izin"
                  className="cursor-pointer rounded-md p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-1.5 p-2.5">
              {items.map((item) => {
                const Icon = item.icon;
                const isOk = item.state === 'granted' || item.state === 'in_app';
                const isDenied = item.state === 'denied';
                const isBusy = busyKey === item.key || busyKey === 'all';
                const canClick =
                  !isOk && item.state !== 'checking' && item.state !== 'unsupported';

                return (
                  <div
                    key={item.key}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                      isOk
                        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                        : isDenied
                          ? 'border-red-200 bg-red-50/70 text-red-900'
                          : 'border-amber-200 bg-amber-50/70 text-amber-950'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="font-semibold truncate">{item.title}</span>
                    </div>

                    {isOk ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>
                            {item.state === 'in_app'
                              ? 'App'
                              : item.key === 'notif' && pushSubscribed
                                ? 'Push'
                                : 'Aktif'}
                          </span>
                        </span>
                        {item.key === 'notif' && user && notifPermission === 'granted' && (
                          <button
                            type="button"
                            disabled={busyKey === 'push'}
                            onClick={() => void handleTestBackgroundPush()}
                            className="cursor-pointer rounded bg-emerald-700 px-1.5 py-0.5 text-[9.5px] font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                          >
                            {busyKey === 'push' ? '...' : 'Uji'}
                          </button>
                        )}
                      </div>
                    ) : isDenied ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={item.onRequest}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-red-700 disabled:opacity-60"
                      >
                        <ShieldAlert className="h-2.5 w-2.5" />
                        <span>{item.key === 'notif' ? 'Mode App' : 'Coba'}</span>
                      </button>
                    ) : canClick ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={item.onRequest}
                        className="shrink-0 cursor-pointer rounded bg-ink-950 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                      >
                        {isBusy ? '...' : 'Izinkan'}
                      </button>
                    ) : (
                      <span className="text-[10px] text-slate-500">N/A</span>
                    )}
                  </div>
                );
              })}

              <div className="flex items-center justify-between gap-1.5 pt-1">
                <button
                  type="button"
                  disabled={busyKey === 'all'}
                  onClick={handleEnableAll}
                  className="flex-1 cursor-pointer rounded-lg bg-ink-950 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  {busyKey === 'all' ? 'Meminta...' : 'Izinkan Semua'}
                </button>
                {inIframe && typeof window !== 'undefined' && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[10.5px] font-semibold text-emerald-900 hover:bg-emerald-100"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Tab Baru
                  </a>
                )}
              </div>

              {statusFeedback && (
                <p className="pt-0.5 text-[10.5px] leading-snug font-medium text-slate-600">
                  {statusFeedback}
                </p>
              )}

              {showNotifGuide && !inIframe && (
                <div className="mt-1 space-y-1 border-t border-slate-200 pt-1.5 text-[10.5px] text-slate-600">
                  {isIosBrowser ? (
                    <p>
                      Pada iPhone/iPad, tambahkan ke Layar Utama (
                      <strong>Bagikan → Tambah ke Layar Utama</strong>) agar notifikasi OS aktif.
                    </p>
                  ) : (
                    <p>
                      Ketuk ikon <strong>gembok</strong> di kiri alamat web →{' '}
                      <strong>Notifikasi → Izinkan</strong>, lalu klik muat ulang.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (allGranted) {
    return null;
  }

  return (
    <section
      aria-label="Status Izin Perangkat"
      className={`rounded-2xl border border-slate-200/80 bg-white shadow-xs ${
        compact ? 'px-3 py-2 sm:px-3.5 sm:py-2.5' : 'px-3.5 py-2.5 sm:px-4 sm:py-3'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 mr-0.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
            <span>Izin:</span>
          </span>

          {items.map((item) => {
            const Icon = item.icon;
            const isOk = item.state === 'granted' || item.state === 'in_app';
            const isDenied = item.state === 'denied';
            const isBusy = busyKey === item.key || busyKey === 'all';
            const canClick = !isOk && item.state !== 'checking' && item.state !== 'unsupported';

            return (
              <div
                key={item.key}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] transition-colors ${
                  isOk
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                    : isDenied
                      ? 'border-red-200 bg-red-50/70 text-red-900'
                      : 'border-amber-200 bg-amber-50/70 text-amber-950'
                }`}
              >
                <Icon className="h-3 w-3 shrink-0" />
                <span className="font-semibold">{item.title}</span>

                {isOk ? (
                  <div className="inline-flex items-center gap-1">
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" />
                      <span>
                        {item.state === 'in_app'
                          ? 'App'
                          : item.key === 'notif' && pushSubscribed
                            ? 'Push Aktif'
                            : 'Aktif'}
                      </span>
                    </span>
                    {item.key === 'notif' && user && notifPermission === 'granted' && (
                      <button
                        type="button"
                        disabled={busyKey === 'push'}
                        onClick={() => void handleTestBackgroundPush()}
                        className="cursor-pointer rounded bg-emerald-700 px-1.5 py-0.5 text-[9.5px] font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                      >
                        {busyKey === 'push' ? '...' : 'Uji Push'}
                      </button>
                    )}
                  </div>
                ) : isDenied ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={item.onRequest}
                    className="inline-flex cursor-pointer items-center gap-0.5 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-red-700 disabled:opacity-60"
                  >
                    <ShieldAlert className="h-2.5 w-2.5" />
                    <span>{item.key === 'notif' ? 'Mode App' : 'Coba'}</span>
                  </button>
                ) : canClick ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={item.onRequest}
                    className="cursor-pointer rounded bg-ink-950 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    {isBusy ? '...' : 'Izinkan'}
                  </button>
                ) : (
                  <span className="text-[10px] text-slate-500">
                    {item.state === 'checking' ? '...' : 'N/A'}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {!allGranted && (
            <button
              type="button"
              disabled={busyKey === 'all'}
              onClick={handleEnableAll}
              className="cursor-pointer rounded-lg bg-ink-950 px-2.5 py-1 text-[10.5px] font-bold whitespace-nowrap text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {busyKey === 'all' ? 'Meminta...' : 'Izinkan Semua'}
            </button>
          )}
          {mappedNotifState === 'in_app' && !inIframe && notifPermission !== 'granted' && (
            <button
              type="button"
              onClick={() => setShowNotifGuide((v) => !v)}
              className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10.5px] font-semibold whitespace-nowrap text-slate-600 hover:bg-slate-100"
            >
              {showNotifGuide ? 'Tutup' : 'Panduan'}
            </button>
          )}
          {inIframe && !allGranted && typeof window !== 'undefined' && (
            <a
              href={window.location.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10.5px] font-semibold whitespace-nowrap text-emerald-900 hover:bg-emerald-100"
            >
              <ExternalLink className="h-2.5 w-2.5" />
              Tab Baru
            </a>
          )}
          <button
            type="button"
            onClick={() => void queryPermissions()}
            title="Cek ulang izin"
            aria-label="Cek ulang izin"
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10.5px] font-semibold text-slate-600 hover:bg-slate-100"
          >
            <RefreshCw className="h-3 w-3" />
            <span className="hidden sm:inline">Cek</span>
          </button>
        </div>
      </div>

      {statusFeedback && (
        <p className="mt-1.5 text-[11px] font-medium text-slate-600">{statusFeedback}</p>
      )}

      {showNotifGuide && !inIframe && (
        <div className="mt-2 space-y-1.5 border-t border-slate-200 pt-2 text-[11px] text-slate-600">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-ink-950">
              Cara Buka Blokir Notifikasi ({isIosBrowser ? 'Safari iOS' : 'Chrome / Edge'})
            </span>
            <button
              type="button"
              onClick={handleTestInAppSound}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-900 hover:bg-emerald-100"
            >
              <Volume2 className="h-3 w-3" />
              Uji Bunyi
            </button>
          </div>
          {isIosBrowser ? (
            <p>
              Pada iPhone/iPad, notifikasi OS aktif jika situs ditambahkan ke Layar Utama (
              <strong>Bagikan → Tambah ke Layar Utama</strong>). Selama di tab Safari, Mode Aplikasi
              tetap berbunyi dan menampilkan pop-up.
            </p>
          ) : (
            <p>
              Ketuk ikon <strong>gembok / pengaturan situs</strong> di kiri alamat web →{' '}
              <strong>Notifikasi → Izinkan</strong>, lalu klik <strong>Cek</strong>.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
