// Self-purging cleanup worker: removes all legacy shell caches and unregisters itself
// so Cloudflare Pages HTML and hashed CSS/JS assets never drift out of sync.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
      .then((clients) => {
        clients.forEach((client) => {
          if (client && 'navigate' in client) {
            client.navigate(client.url).catch(() => undefined);
          }
        });
      })
      .catch(() => undefined)
  );
});
