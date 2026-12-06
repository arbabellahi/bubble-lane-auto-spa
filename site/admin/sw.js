/* Owner notifications only. There is deliberately no fetch or caching handler. */
'use strict';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let message = {};
  try {
    const parsed = event.data ? event.data.json() : {};
    if (parsed && typeof parsed === 'object') message = parsed;
  } catch {
    // A generic alert remains useful if an old sender uses a different format.
  }

  const isTest = message.kind === 'test';
  const tag = isTest
    ? 'owner-test'
    : typeof message.tag === 'string' && /^booking-(?:[a-f0-9]{24}|new)$/.test(message.tag)
      ? message.tag
      : 'booking-new';

  event.waitUntil(
    self.registration.showNotification('Bubble Lane Auto Spa', {
      body: isTest
        ? 'Notifications are enabled. New booking alerts will appear here.'
        : 'A new booking request is waiting. Open your owner dashboard to view it.',
      icon: '/assets/bubble-lane-logo.jpeg',
      tag,
      renotify: false,
      data: { url: '/admin/#bookings' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      // Never navigate to a destination from the push payload or notification data.
      const target = new URL('/admin/#bookings', self.location.origin).href;
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const windowClient of windows) {
        const current = new URL(windowClient.url);
        if (
          current.origin !== self.location.origin ||
          (current.pathname !== '/admin' && !current.pathname.startsWith('/admin/'))
        ) {
          continue;
        }
        try {
          if (windowClient.url !== target) await windowClient.navigate(target);
          await windowClient.focus();
          return;
        } catch {
          // A closing tab can disappear between matchAll, navigate, and focus.
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
