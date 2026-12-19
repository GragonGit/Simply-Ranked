import { mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Resvg } from '@resvg/resvg-js'
import { defineNuxtModule } from 'nuxt/kit'
import { readThemeColors, trophy } from './shared/brand'

// The installable app (docs/DESIGN.md §8.4): the web app manifest and its icons. The icons are drawn from the
// Lucide trophy at build time, so the repository holds no image file.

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

export default defineNuxtModule({
  meta: { name: 'simply-ranked:pwa' },
  async setup(_options, nuxt) {
    const { light, dark } = await readThemeColors(['bg', 'accent', 'on-accent'])
    const base = nuxt.options.app.baseURL
    const head = nuxt.options.app.head
    const name = head.title
    const description = head.meta?.find(meta => meta.name === 'description')?.content
    if (typeof name !== 'string' || typeof description !== 'string') throw new Error('PWA: nuxt.config needs a head title and description')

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
