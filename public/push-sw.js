/* Imported by the existing Workbox service worker. Keep this file dependency-free. */
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : '' };
  }

  const title = String(payload.title || 'Findora update').slice(0, 80);
  const options = {
    body: String(payload.body || 'You have a new update.').slice(0, 180),
    icon: '/pwa-192x192.png',
    badge: '/favicon-32x32.png',
    tag: String(payload.tag || 'findora-update').slice(0, 120),
    renotify: false,
    data: { url: payload.url || '/' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawTarget = event.notification.data && event.notification.data.url;
  let target;
  try {
    target = new URL(typeof rawTarget === 'string' ? rawTarget : '/', self.location.origin);
  } catch {
    target = new URL('/', self.location.origin);
  }
  if (target.origin !== self.location.origin) target = new URL('/', self.location.origin);

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.focus();
        if ('navigate' in client) await client.navigate(target.href);
        return;
      }
    }
    await self.clients.openWindow(target.href);
  })());
});
