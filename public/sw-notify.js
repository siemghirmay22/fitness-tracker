// Loaded into the generated service worker (vite.config.js → workbox.importScripts).
// Tapping a FitTrack reminder focuses an open app window, or opens one.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || '/'
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const w of wins) {
      if ('focus' in w) return w.focus()
    }
    if (self.clients.openWindow) return self.clients.openWindow(url)
  })())
})
