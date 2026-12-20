// The sw.js of development, which has no service worker. A worker from a production build served on the same
// address, e.g. by `npm run preview`, would otherwise keep serving that build instead of the development one.
// The browser finds this one at its next update check, and it removes itself and the old caches.

declare const self: ServiceWorkerGlobalScope

declare const BUILD: {
  /** The start of every cache name of the app. */
  prefix: string
}

self.addEventListener('install', () => {
  void self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(remove())
})

async function remove() {
  const names = await caches.keys()
  await Promise.all(names.filter(name => name.startsWith(BUILD.prefix)).map(name => caches.delete(name)))
  await self.registration.unregister()
  // The open pages still show the old build.
  const windows = await self.clients.matchAll({ type: 'window' })
  await Promise.all(windows.map(client => client.navigate(client.url)))
}
