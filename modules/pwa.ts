import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, relative, sep } from 'node:path'
import { Resvg } from '@resvg/resvg-js'
import { defineNuxtModule } from 'nuxt/kit'
import { readThemeColors, trophy } from './shared/brand'

// The installable app (docs/DESIGN.md §8.4): the web app manifest, its icons and the service worker. The icons are
// drawn from the Lucide trophy at build time, so the repository holds no image file.

export interface AppIcon {
  /** Where it's served, below the base path. */
  file: string
  size: number
  /** `rounded` for desktops, which show the icon as it is. Phones crop a square to their own shape. */
  shape: 'rounded' | 'square'
  purpose?: 'any' | 'maskable'
}

export const MANIFEST_FILE = 'manifest.webmanifest'

export const MANIFEST_ICONS: readonly AppIcon[] = [
  { file: 'icons/icon-192.png', size: 192, shape: 'rounded', purpose: 'any' },
  { file: 'icons/icon-512.png', size: 512, shape: 'rounded', purpose: 'any' },
  { file: 'icons/icon-maskable-512.png', size: 512, shape: 'square', purpose: 'maskable' },
]

/** iPhone and iPad take their home screen icon from here, not from the manifest. */
export const APPLE_TOUCH_ICON: AppIcon = { file: 'icons/apple-touch-icon.png', size: 180, shape: 'square' }

export interface IconColors {
  background: string
  foreground: string
}

/** The trophy on a square of the accent color, as an SVG of `size` pixels. */
export function iconSvg({ background, foreground }: IconColors, { size, shape }: AppIcon): string {
  const { body, size: box } = trophy()
  // Small enough for the safe zone of maskable icons, a centered circle of 80% (w3.org/TR/appmanifest/#icon-masks).
  const scale = 0.6
  const offset = (box * (1 - scale)) / 2
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${box} ${box}">`
    + `<rect width="${box}" height="${box}"${shape === 'rounded' ? ` rx="${box * 0.22}"` : ''} fill="${background}"/>`
    + `<g color="${foreground}" transform="translate(${offset} ${offset}) scale(${scale})">${body}</g></svg>`
}

export function renderPng(svg: string): Uint8Array {
  return new Resvg(svg).render().asPng()
}

export interface ManifestOptions {
  /** The base path the app is served under, e.g. `/Simply-Ranked/`. */
  base: string
  name: string
  description: string
  /** The default theme's background: the splash screen, and the bars until the app has started. */
  background: string
}

/** A file below the base path. */
const under = (base: string, file: string) => base.replace(/\/?$/, '/') + file

export function webManifest({ base, name, description, background }: ManifestOptions) {
  return {
    id: base,
    name,
    short_name: name,
    description,
    lang: 'en',
    start_url: base,
    scope: base,
    display: 'standalone',
    background_color: background,
    theme_color: background,
    icons: MANIFEST_ICONS.map(({ file, size, purpose }) => ({ src: under(base, file), sizes: `${size}x${size}`, type: 'image/png', purpose })),
  }
}

export const SERVICE_WORKER_FILE = 'sw.js'

/** The start of every cache name of the app. Other sites on the same address keep their caches next to these. */
export const CACHE_PREFIX = 'simply-ranked-'

/** What the service worker reads (modules/service-worker/worker.ts). */
export interface PrecachedBuild {
  cache: string
  prefix: string
  files: Record<string, string>
  shell: string
}

const SHELL = 'index.html'

/**
 * What the service worker keeps of a build, from its files by their path below the base path. Every page is the
 * same app shell, so of the HTML files only index.html is kept.
 */
export function describeBuild(files: ReadonlyMap<string, Uint8Array>, { version, assetsDir }: { version: string, assetsDir: string }): PrecachedBuild {
  const hidden = (file: string) => file.split('/').some(part => part.startsWith('.'))
  const kept = [...files.keys()]
    .filter(file => file === SHELL || !(file.endsWith('.html') || file === SERVICE_WORKER_FILE || hidden(file)))
    .sort()

  // Nuxt writes a new build id and time into the HTML of every build. Leaving the HTML out means a deploy that
  // changes nothing offers no update. A real change shows in the other files, or at least in the version.
  const hash = createHash('sha256').update(version)
  for (const file of kept) {
    if (!file.endsWith('.html')) hash.update(`\0${file}\0`).update(files.get(file)!)
  }
  const key = hash.digest('hex').slice(0, 16)

  return {
    cache: CACHE_PREFIX + key,
    prefix: CACHE_PREFIX,
    // Assets are named after their content. Everything else is downloaded from an address new to this build,
    // so no cache along the way can hand over an older copy.
    files: Object.fromEntries(kept.map(file => [file, file.startsWith(assetsDir) ? file : `${file}?v=${key}`])),
    shell: SHELL,
  }
}

/** One of the workers in modules/service-worker/, as a plain script, with the `build` it reads in front. */
export async function serviceWorkerScript(name: 'worker' | 'remover', build: Partial<PrecachedBuild>): Promise<string> {
  const { default: ts } = await import('typescript')
  const source = await readFile(new URL(`./service-worker/${name}.ts`, import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, removeComments: true } })
  return `"use strict";\nconst BUILD = ${JSON.stringify(build)};\n${outputText.replace(/^"use strict";\s*/, '')}`
}

async function readBuild(dir: string) {
  const files = new Map<string, Uint8Array>()
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const path = join(entry.parentPath, entry.name)
    files.set(relative(dir, path).split(sep).join('/'), await readFile(path))
  }
  return files
}

export default defineNuxtModule({
  meta: { name: 'simply-ranked:pwa' },
  async setup(_options, nuxt) {
    const { light, dark } = await readThemeColors(['bg', 'accent', 'on-accent'])
    const base = nuxt.options.app.baseURL
    const head = nuxt.options.app.head
    const name = head.title
    const description = head.meta?.find(meta => meta.name === 'description')?.content
    if (typeof name !== 'string' || typeof description !== 'string') throw new Error('PWA: nuxt.config needs a head title and description')
    const version: unknown = nuxt.options.runtimeConfig.public.version
    if (typeof version !== 'string') throw new Error('PWA: nuxt.config needs runtimeConfig.public.version')

    // Outside the build directory, which `nuxt build` empties after the modules have run.
    const dir = join(nuxt.options.rootDir, 'node_modules/.cache/simply-ranked-pwa')
    await rm(dir, { recursive: true, force: true })
    const write = async (file: string, content: string | Uint8Array) => {
      await mkdir(dirname(join(dir, file)), { recursive: true })
      await writeFile(join(dir, file), content)
    }
    await write(MANIFEST_FILE, JSON.stringify(webManifest({ base, name, description, background: dark.bg })))
    const colors = { background: dark.accent, foreground: dark['on-accent'] }
    for (const icon of [...MANIFEST_ICONS, APPLE_TOUCH_ICON]) await write(icon.file, renderPng(iconSvg(colors, icon)))

    if (nuxt.options.dev) {
      await write(SERVICE_WORKER_FILE, await serviceWorkerScript('remover', { prefix: CACHE_PREFIX }))
    }
    else {
      nuxt.hook('nitro:init', (nitro) => {
        // Once the pages are prerendered, so every file of the build is there.
        nitro.hooks.hook('compiled', async () => {
          const { publicDir } = nitro.options.output
          const assetsDir = nuxt.options.app.buildAssetsDir.replace(/^\//, '')
          const build = describeBuild(await readBuild(publicDir), { version, assetsDir })
          await writeFile(join(publicDir, SERVICE_WORKER_FILE), await serviceWorkerScript('worker', build))
        })
      })
    }

    nuxt.hook('nitro:config', (config) => {
      config.publicAssets = [...config.publicAssets ?? [], { dir }]
    })

    head.link = [
      ...(head.link ?? []),
      { rel: 'manifest', href: under(base, MANIFEST_FILE) },
      { rel: 'apple-touch-icon', href: under(base, APPLE_TOUCH_ICON.file) },
    ]
    head.meta = [
      ...(head.meta ?? []),
      // The app swaps it for the theme shown (app/plugins/settings.client.ts).
      { name: 'theme-color', content: dark.bg },
      // Otherwise iOS names the icon after the page that was open, e.g. "Pizza · Simply Ranked".
      { name: 'apple-mobile-web-app-title', content: name },
    ]
    nuxt.options.runtimeConfig.public.themeColors = { light: light.bg, dark: dark.bg }
  },
})
