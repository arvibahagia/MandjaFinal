const FACE_AI_CACHE = 'simandja-face-ai-models-v1';
const APP_SHELL_CACHE = 'simandja-app-shell-v1';
const STATIC_ASSET_CACHE = 'simandja-static-assets-v1';
const APP_SHELL_ASSETS = ['/manifest.webmanifest', '/favicon-192x192.png', '/apple-touch-icon.png'];

function isFaceAiModelRequest(url) {
  return (
    url.hostname === 'cdn.jsdelivr.net' &&
    (url.pathname.includes('/@vladmandic/human/models/') ||
      url.pathname.includes('/@tensorflow/tfjs-backend-wasm/dist/'))
  );
}

function isImmutableHashedAsset(url) {
  return (
    url.origin === self.location.origin &&
    url.pathname.startsWith('/assets/') &&
    /\.[a-zA-Z0-9_-]{6,}\.(js|mjs|css|woff2?)$/i.test(url.pathname)
  );
}

function isStaticImageAsset(url) {
  return (
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/assets/') ||
      url.pathname.startsWith('/favicon') ||
      url.pathname === '/apple-touch-icon.png') &&
    /\.(png|jpg|jpeg|webp|svg|ico)$/i.test(url.pathname)
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP_SHELL_CACHE)
      .then((cache) => cache.addAll(APP_SHELL_ASSETS).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (k) =>
                (k.startsWith('simandja-face-ai-models-') && k !== FACE_AI_CACHE) ||
                (k.startsWith('simandja-app-shell-') && k !== APP_SHELL_CACHE) ||
                (k.startsWith('simandja-static-assets-') && k !== STATIC_ASSET_CACHE)
            )
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  let url;
  try {
    url = new URL(event.request.url);
  } catch {
    return;
  }

  if (isFaceAiModelRequest(url)) {
    event.respondWith(
      caches.open(FACE_AI_CACHE).then((cache) =>
        cache.match(event.request).then((cached) => {
          if (cached) return cached;
          return fetch(event.request).then((networkRes) => {
            if (networkRes && networkRes.ok) {
              cache.put(event.request, networkRes.clone()).catch(() => undefined);
            }
            return networkRes;
          });
        })
      )
    );
    return;
  }

  // Immutable hashed JS/CSS bundles: cache-first (instan & hemat bandwidth hosting)
  if (isImmutableHashedAsset(url)) {
    event.respondWith(
      caches.open(STATIC_ASSET_CACHE).then((cache) =>
        cache.match(event.request).then((cached) => {
          if (cached) return cached;
          return fetch(event.request).then((networkRes) => {
            if (networkRes && networkRes.ok) {
              cache.put(event.request, networkRes.clone()).catch(() => undefined);
            }
            return networkRes;
          });
        })
      )
    );
    return;
  }

  // Gambar & ikon statis lokal: stale-while-revalidate (tampil instan, perbarui di latar belakang)
  if (isStaticImageAsset(url)) {
    event.respondWith(
      caches.open(STATIC_ASSET_CACHE).then((cache) =>
        cache.match(event.request).then((cached) => {
          const networkFetch = fetch(event.request)
            .then((networkRes) => {
              if (networkRes && networkRes.ok) {
                cache.put(event.request, networkRes.clone()).catch(() => undefined);
              }
              return networkRes;
            })
            .catch(() => cached);
          return cached || networkFetch;
        })
      )
    );
    return;
  }

  // Untuk navigasi halaman HTML lokal, pakai network-first lalu fallback ke cache bila offline
  if (
    event.request.mode === 'navigate' &&
    url.origin === self.location.origin &&
    !url.pathname.startsWith('/api/')
  ) {
    event.respondWith(
      fetch(event.request)
        .then((networkRes) => {
          if (networkRes && networkRes.ok) {
            caches
              .open(APP_SHELL_CACHE)
              .then((cache) => cache.put('/', networkRes.clone()))
              .catch(() => undefined);
          }
          return networkRes;
        })
        .catch(() =>
          caches.open(APP_SHELL_CACHE).then((cache) => cache.match('/')).then((cached) => {
            if (cached) return cached;
            return new Response(
              '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LAPOR SiMandja (Offline)</title></head><body style="font-family:system-ui,sans-serif;background:#040b09;color:#fff;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px;text-align:center"><div><h1 style="font-size:20px;margin-bottom:8px">Koneksi Sedang Terputus</h1><p style="font-size:14px;color:#cbd5e1;margin-bottom:16px">Periksa jaringan internet Anda lalu coba muat ulang halaman LAPOR SiMandja.</p><button onclick="location.reload()" style="background:#5eeab4;color:#040b09;border:none;padding:10px 18px;border-radius:10px;font-weight:700;cursor:pointer">Muat Ulang</button></div></body></html>',
              { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
            );
          })
        )
    );
  }
});

self.addEventListener('push', (event) => {
  let data = {
    title: 'LAPOR SiMandja',
    body: 'Ada pembaruan laporan atau pemberitahuan baru.',
    url: '/',
    tag: `simandja-push-${Date.now()}`,
    urgent: false,
    sound: 'default',
    timestamp: Date.now(),
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        data = {
          title: String(parsed.title || data.title),
          body: String(parsed.body || data.body),
          url: String(parsed.url || data.url),
          tag: String(parsed.tag || data.tag),
          urgent: Boolean(parsed.urgent),
          sound: parsed.sound === 'emergency' || parsed.urgent ? 'emergency' : 'default',
          timestamp: typeof parsed.timestamp === 'number' ? parsed.timestamp : Date.now(),
        };
      }
    } catch {
      try {
        const text = event.data.text();
        if (text) data.body = text;
      } catch {
        // ignore malformed push data
      }
    }
  }

  const showNotifPromise = self.registration.showNotification(data.title, {
    body: data.body,
    icon: '/favicon-192x192.png',
    badge: '/favicon-48x48.png',
    tag: data.tag,
    silent: false,
    renotify: true,
    requireInteraction: data.urgent,
    timestamp: data.timestamp,
    vibrate: data.urgent ? [280, 100, 280, 100, 280] : [200, 90, 200],
    data: {
      url: data.url,
      urgent: data.urgent,
      sound: data.sound,
    },
  });

  // Notify any open browser tab so the app immediately plays the crisp chime sound
  const notifyClientsPromise = self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((clientList) => {
      for (const client of clientList) {
        try {
          client.postMessage({
            type: 'SIMANDJA_PUSH_RECEIVED',
            payload: data,
          });
        } catch {
          // ignore postMessage errors on closing tabs
        }
      }
    })
    .catch(() => undefined);

  event.waitUntil(Promise.all([showNotifPromise, notifyClientsPromise]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  const resolvedUrl = new URL(targetUrl, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus().then((focusedClient) => {
            const activeClient = focusedClient || client;
            if ('navigate' in activeClient && typeof activeClient.navigate === 'function') {
              return activeClient.navigate(resolvedUrl).catch(() => activeClient);
            }
            return activeClient;
          });
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(resolvedUrl);
      }
      return undefined;
    })
  );
});
