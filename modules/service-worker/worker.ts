// The service worker (docs/DESIGN.md §8.4). It keeps the built app in a cache and serves it from there, so the
// app starts offline. modules/pwa.ts compiles it into sw.js, behind the BUILD it describes.

declare const self: ServiceWorkerGlobalScope

declare const BUILD: {
  /** This build's cache. Other caches with the same prefix belong to older builds. */
  cache: string
  prefix: string
  /** Every file it keeps, by its path below the base path, with the URL to download it from. */
  files: Record<string, string>
  /** What every navigation gets. The app reads the route from the address itself. */
  shell: string
}

const scope = new URL(self.registration.scope)

self.addEventListener('install', (event) => {
  event.waitUntil(precache())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(removeOlderBuilds())
})

self.addEventListener('fetch', (event) => {
  const file = fileFor(event.request)
  if (file !== undefined) event.respondWith(serve(file, event.request))
})

// The app sends this when "Reload" is picked on its update toast.
self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') void self.skipWaiting()
})

async function precache() {
  const cache = await caches.open(BUILD.cache)
  await Promise.all(Object.entries(BUILD.files).map(async ([file, source]) => {
    const response = await fetch(new URL(source, scope))
    // A failed install leaves the version that's running in charge, and the browser tries again later.
    if (!response.ok) throw new Error(`Could not download ${file}: ${response.status}`)
    await cache.put(new URL(file, scope), response)
  }))
}

async function removeOlderBuilds() {
  const names = await caches.keys()
  await Promise.all(names
    .filter(name => name.startsWith(BUILD.prefix) && name !== BUILD.cache)
    .map(name => caches.delete(name)))
  // Takes over the open pages, so after the first install they load the rest of the app from the cache too.
  await self.clients.claim()
}

/** The kept file to answer with, or undefined to leave the request to the network. */
function fileFor(request: Request): string | undefined {
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return
  const file = url.pathname.slice(scope.pathname.length)
  if (Object.hasOwn(BUILD.files, file)) return file
  // Pages like lists/abc123 have no file of their own.
  if (request.mode === 'navigate') return BUILD.shell
}

async function serve(file: string, request: Request) {
  const cache = await caches.open(BUILD.cache)
  return await cache.match(new URL(file, scope)) ?? fetch(request)
}
