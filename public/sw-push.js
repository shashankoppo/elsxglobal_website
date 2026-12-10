/* VaultHost portal push worker — minimal notification display. */
self.addEventListener('push', (event) => {
  let data = { title: 'ELSxGlobal', body: 'You have a new notification', href: '/portal/notifications' };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch (_) {
    /* ignore */
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'ELSxGlobal', {
      body: data.body || '',
      data: { href: data.href || '/portal/notifications' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const href = (event.notification.data && event.notification.data.href) || '/portal/notifications';
  event.waitUntil(clients.openWindow(href));
});
