// Retire the old Vite development worker when switching to a production build.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', event => event.waitUntil((async () => {
  const windows = await self.clients.matchAll({type: 'window'})
  await caches.delete('colae-catalog-cache')
  await self.registration.unregister()
  for (const client of windows) {
    const url = new URL(client.url)
    if (url.origin === self.location.origin) await client.navigate(url.href)
  }
})()))
