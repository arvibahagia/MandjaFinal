let swRegistration: ServiceWorkerRegistration | null = null;

export const IN_APP_NOTIF_STORAGE_KEY = 'simandja_in_app_notif_enabled';

export interface WebPushSubscribeResult {
  ok: boolean;
  subscribedCount?: number;
  reason?: string;
}

export function isRunningInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(nav.standalone) ||
    window.matchMedia?.('(display-mode: standalone)').matches === true
  );
}

export function getInAppNotifPreference(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(IN_APP_NOTIF_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setInAppNotifPreference(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (enabled) {
      window.localStorage.setItem(IN_APP_NOTIF_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(IN_APP_NOTIF_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export async function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', {
      scope: '/',
      updateViaCache: 'none',
    });
    swRegistration = reg;
    // Trigger background check for updated sw.js without blocking caller
    void reg.update().catch(() => null);
    return reg;
  } catch {
    return swRegistration;
  }
}

export async function getActiveServiceWorkerRegistration(
  timeoutMs = 7000
): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  const reg = await registerNotificationServiceWorker();
  if (reg?.active) return reg;

  const waitForWorkerActive = (worker: ServiceWorker | null | undefined): Promise<void> =>
    new Promise((resolve) => {
      if (!worker || worker.state === 'activated') {
        resolve();
        return;
      }
      const onChange = () => {
        if (worker.state === 'activated' || worker.state === 'redundant') {
          worker.removeEventListener('statechange', onChange);
          resolve();
        }
      };
      worker.addEventListener('statechange', onChange);
    });

  try {
    const readyReg = await Promise.race([
      (async () => {
        if (reg && (reg.installing || reg.waiting)) {
          await waitForWorkerActive(reg.installing || reg.waiting);
        }
        return await navigator.serviceWorker.ready;
      })(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
    if (readyReg?.active) {
      swRegistration = readyReg;
      return readyReg;
    }
    return reg?.active ? reg : null;
  } catch {
    return reg?.active ? reg : null;
  }
}

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestDeviceNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') {
    void registerNotificationServiceWorker();
    return 'granted';
  }

  // Must invoke Notification.requestPermission() synchronously BEFORE any `await` so user gesture stays active
  try {
    const perm = await new Promise<NotificationPermission>((resolve) => {
      let settled = false;
      const done = (result: NotificationPermission) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };
      try {
        const maybePromise = Notification.requestPermission(done);
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise.then(done).catch(() => done(Notification.permission));
        }
      } catch {
        try {
          Notification.requestPermission()
            .then(done)
            .catch(() => done(Notification.permission));
        } catch {
          done(Notification.permission);
        }
      }
    });
    if (perm === 'granted') {
      void registerNotificationServiceWorker();
    }
    return perm;
  } catch {
    return Notification.permission;
  }
}

export async function showDeviceNotification(params: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  urgent?: boolean;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const targetUrl = params.url || '/';
  const options: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
    body: params.body,
    icon: '/favicon-192x192.png',
    badge: '/favicon-48x48.png',
    tag: params.tag || `simandja-${Date.now()}`,
    silent: false,
    renotify: true,
    requireInteraction: Boolean(params.urgent),
    vibrate: params.urgent ? [260, 100, 260, 100, 260] : [200, 90, 200],
    data: { url: targetUrl },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await getActiveServiceWorkerRegistration(2500);
      if (reg && reg.active && typeof reg.showNotification === 'function') {
        await reg.showNotification(params.title, options);
        return true;
      }
    }
  } catch {
    // Fallback to standard Window Notification API below
  }

  try {
    const n = new Notification(params.title, options);
    n.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore
      }
      if (targetUrl) {
        window.location.assign(targetUrl);
      }
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function uint8ArraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export async function subscribeToWebPushDetailed(
  authHeaders: Record<string, string> = {}
): Promise<WebPushSubscribeResult> {
  if (typeof window === 'undefined') {
    return { ok: false, reason: 'Lingkungan browser tidak tersedia.' };
  }
  if (!window.isSecureContext) {
    return { ok: false, reason: 'Web Push memerlukan koneksi HTTPS yang aman.' };
  }
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return { ok: false, reason: 'Browser ini belum mendukung Web Push (pada iPhone tambahkan ke Layar Utama).' };
  }
  if (Notification.permission !== 'granted') {
    return { ok: false, reason: 'Izin notifikasi browser belum diizinkan.' };
  }

  try {
    const reg = await getActiveServiceWorkerRegistration(8000);
    if (!reg || !reg.active || !reg.pushManager) {
      return {
        ok: false,
        reason: isRunningInIframe()
          ? 'Service Worker dibatasi di mode pratinjau iframe; buka di tab HTTPS langsung.'
          : 'Service Worker belum aktif. Muat ulang halaman lalu coba kembali.',
      };
    }

    const keyRes = await fetch('/api/push/vapid-public-key', {
      credentials: 'include',
      cache: 'no-store',
    });
    if (!keyRes.ok) {
      return { ok: false, reason: 'Kunci VAPID server tidak tersedia.' };
    }
    const keyData = (await keyRes.json()) as { publicKey?: string };
    if (!keyData.publicKey) {
      return { ok: false, reason: 'Kunci publik VAPID server kosong.' };
    }

    const expectedServerKey = urlBase64ToUint8Array(keyData.publicKey);
    let sub = await reg.pushManager.getSubscription();

    // If browser has an existing subscription from a different/older VAPID key, rotate it cleanly
    if (sub && sub.options?.applicationServerKey) {
      const existingKey = new Uint8Array(sub.options.applicationServerKey);
      if (!uint8ArraysEqual(existingKey, expectedServerKey)) {
        await sub.unsubscribe().catch(() => null);
        sub = null;
      }
    }

    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: expectedServerKey,
      });
    }

    const subJson = sub.toJSON();
    if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
      return { ok: false, reason: 'Token perangkat PushManager tidak lengkap.' };
    }

    const saveRes = await fetch('/api/push/subscribe', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'x-requested-with': 'XMLHttpRequest',
        ...authHeaders,
      },
      body: JSON.stringify({ subscription: subJson }),
    });

    if (!saveRes.ok) {
      const errData = (await saveRes.json().catch(() => ({}))) as { error?: string };
      return {
        ok: false,
        reason: errData.error || `Gagal menyimpan langganan push (HTTP ${saveRes.status}).`,
      };
    }

    const saved = (await saveRes.json().catch(() => ({}))) as { subscribedCount?: number };
    return { ok: true, subscribedCount: saved.subscribedCount ?? 1 };
  } catch (err) {
    const message = (err as Error)?.message || '';
    if (/AbortError|push service error/i.test(message)) {
      return {
        ok: false,
        reason: 'Layanan push browser gagal terhubung (pastikan Google/FCM tidak diblokir browser/VPN).',
      };
    }
    return {
      ok: false,
      reason: message ? `Gagal mengaktifkan push: ${message}` : 'Gagal mendaftarkan perangkat ke layanan Web Push.',
    };
  }
}

export async function subscribeToWebPush(
  authHeaders: Record<string, string> = {}
): Promise<boolean> {
  const res = await subscribeToWebPushDetailed(authHeaders);
  return res.ok;
}

export async function unsubscribeFromWebPush(
  authHeaders: Record<string, string> = {}
): Promise<void> {
  if (!isWebPushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = await reg?.pushManager?.getSubscription();
    const endpoint = sub?.endpoint || '';
    if (sub) {
      await sub.unsubscribe().catch(() => null);
    }
    if (endpoint) {
      await fetch('/api/push/subscribe', {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-requested-with': 'XMLHttpRequest',
          ...authHeaders,
        },
        body: JSON.stringify({ endpoint }),
      }).catch(() => null);
    }
  } catch {
    // ignore
  }
}
