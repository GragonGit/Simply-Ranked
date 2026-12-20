import { describe, expect, it, vi } from 'vitest'
import { CACHE_PREFIX, describeBuild, serviceWorkerScript } from '../../modules/pwa'

const SCOPE = 'https://example.github.io/Simply-Ranked/'
const text = (content: string) => new TextEncoder().encode(content)

/** A build as `nuxt generate` writes it, by path below the base path. */
function builtFiles(overrides: Record<string, string> = {}) {
  return new Map(Object.entries({
    'index.html': '<!doctype html><title>Simply Ranked</title><!-- build 1 -->',
    '200.html': '<!doctype html><title>Simply Ranked</title><!-- build 1 -->',
    '404.html': '<!doctype html><title>Simply Ranked</title><!-- build 1 -->',
    'about/index.html': '<!doctype html><title>Simply Ranked</title><!-- build 1, about -->',
    '.nojekyll': '',
    '_nuxt/entry.B0YvlPDq.js': 'console.log("app")',
    '_nuxt/fonts/jakarta.woff2': 'font',
    'icons/icon-192.png': 'png',
    'manifest.webmanifest': '{"name":"Simply Ranked"}',
    'robots.txt': 'User-agent: *',
    'sw.js': 'an older worker',
    ...overrides,
  }).map(([file, content]) => [file, text(content)]))
}

const describeFiles = (files: Map<string, Uint8Array>, version = '1.2.3') => describeBuild(files, { version, assetsDir: '_nuxt/' })

class FakeCache {
  readonly entries = new Map<string, Response>()
  async put(request: string | URL, response: Response) {
    this.entries.set(String(request), response)
  }

  async match(request: string | URL) {
    return this.entries.get(String(request))?.clone()
  }
}

class FakeCacheStorage {
  readonly stores = new Map<string, FakeCache>()
  async open(name: string) {
    const cache = this.stores.get(name) ?? new FakeCache()
    this.stores.set(name, cache)
    return cache
  }

  async keys() {
    return [...this.stores.keys()]
  }

  async delete(name: string) {
    return this.stores.delete(name)
  }
}

interface FakeRequest {
  url: string
  method: string
  mode: string
}

/** Serves the built files like GitHub Pages does: the query is ignored, anything else is a 404. */
function serverFor(files: ReadonlyMap<string, Uint8Array<ArrayBuffer>>) {
  return (url: string) => {
    const { pathname } = new URL(url)
    const file = files.get(pathname.slice(new URL(SCOPE).pathname.length))
    return file ? new Response(file) : new Response('Not found', { status: 404 })
  }
}

/** Runs a compiled worker against stand-ins for the browser. `network` answers every download. */
function startWorker(script: string, network: (url: string) => Response) {
  const listeners = new Map<string, (event: object) => void>()
  const windows = [{ url: `${SCOPE}lists/abc123`, navigate: vi.fn(async () => null) }]
  const scope = {
    registration: { scope: SCOPE, unregister: vi.fn(async () => true) },
    clients: { claim: vi.fn(async () => {}), matchAll: vi.fn(async () => windows) },
    skipWaiting: vi.fn(async () => {}),
    addEventListener: (type: string, listener: (event: object) => void) => listeners.set(type, listener),
  }
  const caches = new FakeCacheStorage()
  const worker = {
    network,
    fetch: vi.fn(async (input: string | URL | FakeRequest) => worker.network(typeof input === 'object' && 'url' in input ? input.url : String(input))),
  }
  // The compiled worker is a plain script. Its browser globals become parameters here.
  new Function('self', 'caches', 'fetch', script)(scope, caches, worker.fetch)

  return {
    self: scope,
    caches,
    windows,
    worker,
    /** Fires an install or activate event and waits for the work it extends to. */
    async lifecycle(type: 'install' | 'activate') {
      let work: unknown
      listeners.get(type)?.({ waitUntil: (promise: Promise<unknown>) => (work = promise) })
      await work
    },
    /** Fires a fetch event. Undefined when the worker leaves the request to the network. */
    async request(url: string, init: Partial<FakeRequest> = {}) {
      let answer: Promise<Response> | undefined
      listeners.get('fetch')?.({
        request: { url, method: 'GET', mode: 'cors', ...init },
        respondWith: (response: Promise<Response>) => (answer = response),
      })
      return answer && await answer
    },
    message(data: unknown) {
      listeners.get('message')?.({ data })
    },
  }
}

async function installedWorker(files = builtFiles()) {
  const build = describeFiles(files)
  const sw = startWorker(await serviceWorkerScript('worker', build), serverFor(files))
  await sw.lifecycle('install')
  await sw.lifecycle('activate')
  // Offline from here on.
  sw.worker.network = () => {
    throw new TypeError('Failed to fetch')
  }
  return { build, sw }
}

describe('describeBuild', () => {
  it('keeps the app shell and everything it loads, but no other page and no hidden file', () => {
    expect(Object.keys(describeFiles(builtFiles()).files)).toEqual([
      '_nuxt/entry.B0YvlPDq.js',
      '_nuxt/fonts/jakarta.woff2',
      'icons/icon-192.png',
      'index.html',
      'manifest.webmanifest',
      'robots.txt',
    ])
  })

  it('downloads assets by their name, and everything else from an address new to the build', () => {
    const build = describeFiles(builtFiles())
    const key = build.cache.slice(CACHE_PREFIX.length)

    expect(build.files['_nuxt/entry.B0YvlPDq.js']).toBe('_nuxt/entry.B0YvlPDq.js')
    expect(build.files['index.html']).toBe(`index.html?v=${key}`)
    expect(build.files['manifest.webmanifest']).toBe(`manifest.webmanifest?v=${key}`)
    expect(build.shell).toBe('index.html')
  })

  it('names the cache after the build: a new one for changed files or a new version', () => {
    const build = describeFiles(builtFiles())
    expect(build.cache).toMatch(new RegExp(`^${CACHE_PREFIX}[0-9a-f]{16}$`))

    expect(describeFiles(builtFiles({ '_nuxt/entry.B0YvlPDq.js': 'console.log("changed")' })).cache).not.toBe(build.cache)
    expect(describeFiles(builtFiles({ 'robots.txt': 'Disallow: /' })).cache).not.toBe(build.cache)
    expect(describeFiles(builtFiles(), '1.2.4').cache).not.toBe(build.cache)
  })

  it('stays the same when a build changes nothing but its HTML, which holds a new build id every time', () => {
    const rebuilt = builtFiles({
      'index.html': '<!doctype html><title>Simply Ranked</title><!-- build 2 -->',
      '200.html': '<!doctype html><title>Simply Ranked</title><!-- build 2 -->',
    })
    expect(describeFiles(rebuilt)).toEqual(describeFiles(builtFiles()))
  })
})

describe('the compiled worker', () => {
  it('is a plain script with the build in front', async () => {
    const build = describeFiles(builtFiles())
    const script = await serviceWorkerScript('worker', build)

    expect(script.startsWith(`"use strict";\nconst BUILD = ${JSON.stringify(build)};\n`)).toBe(true)
    expect(script).not.toMatch(/^\s*(?:import|export|declare)\b/m)
  })
})

describe('installing', () => {
  it('downloads every kept file into the cache of its build', async () => {
    const files = builtFiles()
    const build = describeFiles(files)
    const sw = startWorker(await serviceWorkerScript('worker', build), serverFor(files))
    await sw.lifecycle('install')

    expect(await sw.caches.keys()).toEqual([build.cache])
    expect([...sw.caches.stores.get(build.cache)!.entries.keys()].sort()).toEqual(Object.keys(build.files).map(file => SCOPE + file).sort())
    expect(sw.worker.fetch.mock.calls.map(([url]) => String(url)).sort()).toEqual(Object.values(build.files).map(source => SCOPE + source).sort())
  })

  it('fails when a file is missing, so the version already running stays in charge', async () => {
    const files = builtFiles()
    const sw = startWorker(await serviceWorkerScript('worker', describeFiles(files)), serverFor(files))
    files.delete('icons/icon-192.png')

    await expect(sw.lifecycle('install')).rejects.toThrow('icons/icon-192.png: 404')
  })
})

describe('activating', () => {
  it('removes the caches of older builds, keeps those of other sites, and takes over the open pages', async () => {
    const files = builtFiles()
    const build = describeFiles(files)
    const sw = startWorker(await serviceWorkerScript('worker', build), serverFor(files))
    await sw.caches.open(`${CACHE_PREFIX}0123456789abcdef`)
    await sw.caches.open('simply-kanban-1')

    await sw.lifecycle('install')
    await sw.lifecycle('activate')

    expect((await sw.caches.keys()).sort()).toEqual([build.cache, 'simply-kanban-1'].sort())
    expect(sw.self.clients.claim).toHaveBeenCalled()
  })
})

describe('serving, offline', () => {
  it('answers the app\'s files from the cache', async () => {
    const { sw } = await installedWorker()

    expect(await (await sw.request(`${SCOPE}_nuxt/entry.B0YvlPDq.js`))?.text()).toBe('console.log("app")')
    expect(await (await sw.request(`${SCOPE}manifest.webmanifest`))?.text()).toBe('{"name":"Simply Ranked"}')
  })

  it('opens every page from the app shell, deep links included', async () => {
    const { sw } = await installedWorker()
    const shell = '<!doctype html><title>Simply Ranked</title><!-- build 1 -->'

    for (const page of ['', 'lists/abc123', 'lists/abc123/duel', 'about', 'settings?tab=1', 'index.html']) {
      expect(await (await sw.request(SCOPE + page, { mode: 'navigate' }))?.text()).toBe(shell)
    }
  })

  it('opens a kept file as itself', async () => {
    const { sw } = await installedWorker()
    expect(await (await sw.request(`${SCOPE}robots.txt`, { mode: 'navigate' }))?.text()).toBe('User-agent: *')
  })

  it('leaves everything else to the network', async () => {
    const { sw } = await installedWorker()

    expect(await sw.request(`${SCOPE}index.html`, { method: 'POST' })).toBeUndefined()
    expect(await sw.request('https://elsewhere.example/Simply-Ranked/index.html')).toBeUndefined()
    expect(await sw.request('https://example.github.io/Simply-Kanban/', { mode: 'navigate' })).toBeUndefined()
    expect(await sw.request(`${SCOPE}sw.js`)).toBeUndefined()
    expect(await sw.request(`${SCOPE}_nuxt/unknown.js`)).toBeUndefined()
  })

  it('downloads a file the cache has lost, once back online', async () => {
    const { build, sw } = await installedWorker()
    await sw.caches.delete(build.cache)
    sw.worker.network = serverFor(builtFiles())

    expect(await (await sw.request(`${SCOPE}_nuxt/entry.B0YvlPDq.js`))?.text()).toBe('console.log("app")')
  })
})

describe('updating', () => {
  it('takes over only when the app asks for it', async () => {
    const { sw } = await installedWorker()

    sw.message('something else')
    expect(sw.self.skipWaiting).not.toHaveBeenCalled()
    sw.message('skip-waiting')
    expect(sw.self.skipWaiting).toHaveBeenCalledOnce()
  })
})

describe('the development worker', () => {
  it('removes itself and the app\'s caches, then reloads the open pages', async () => {
    const sw = startWorker(await serviceWorkerScript('remover', { prefix: CACHE_PREFIX }), serverFor(builtFiles()))
    await sw.caches.open(`${CACHE_PREFIX}0123456789abcdef`)
    await sw.caches.open('simply-kanban-1')

    await sw.lifecycle('install')
    expect(sw.self.skipWaiting).toHaveBeenCalled()
    await sw.lifecycle('activate')

    expect(await sw.caches.keys()).toEqual(['simply-kanban-1'])
    expect(sw.self.registration.unregister).toHaveBeenCalled()
    expect(sw.windows[0]!.navigate).toHaveBeenCalledWith(`${SCOPE}lists/abc123`)
  })
})
