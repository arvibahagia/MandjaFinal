self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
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
