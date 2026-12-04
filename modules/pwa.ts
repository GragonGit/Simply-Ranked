import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Resvg } from '@resvg/resvg-js'
import type { ModuleOptions as PwaOptions } from '@vite-pwa/nuxt'
import { defineNuxtModule, installModule } from 'nuxt/kit'
import { readThemeColors, trophy, type Theme } from './utils/brand'

// The installable app (docs/DESIGN.md §8.4): icons rendered from the Lucide trophy at build time,
// the web app manifest and a service worker that precaches the app.

export interface BrandColors {
  /** The page background per theme. The icons and the splash screen use the dark one. */
  background: Record<Theme, string>
  /** The trophy's color on the icons. */
  trophy: string
}

export async function readBrandColors(): Promise<BrandColors> {
  const colors = await readThemeColors(['bg', 'accent-text'])
  return { background: { light: colors.light.bg, dark: colors.dark.bg }, trophy: colors.dark['accent-text'] }
}

interface AppIcon {
  file: string
  size: number
  /** Share of the icon the trophy fills. */
  trophy: number
  /** Rounded corners for launchers that show the icon as is. Maskable and Apple icons are cropped by the system. */
  rounded: boolean
}

export const APP_ICONS = {
  small: { file: 'pwa-192.png', size: 192, trophy: 0.6, rounded: true },
  large: { file: 'pwa-512.png', size: 512, trophy: 0.6, rounded: true },
  // The trophy stays inside the 80 % circle that every mask shape keeps.
  maskable: { file: 'pwa-maskable-512.png', size: 512, trophy: 0.5, rounded: false },
  apple: { file: 'apple-touch-icon.png', size: 180, trophy: 0.6, rounded: false },
} as const satisfies Record<string, AppIcon>

export function appIconSvg(icon: AppIcon, colors: BrandColors) {
  const { body, width } = trophy()
  const scale = (icon.size * icon.trophy) / width
  const offset = (icon.size * (1 - icon.trophy)) / 2
  const radius = icon.rounded ? icon.size * 0.22 : 0
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${icon.size}" height="${icon.size}">`
    + `<rect width="${icon.size}" height="${icon.size}" rx="${radius}" fill="${colors.background.dark}"/>`
    + `<g transform="translate(${offset} ${offset}) scale(${scale})">${body.replaceAll('currentColor', colors.trophy)}</g>`
    + `</svg>`
}

export function renderAppIcon(icon: AppIcon, colors: BrandColors) {
  return new Resvg(appIconSvg(icon, colors), { font: { loadSystemFonts: false } }).render()
}

export function pwaOptions(baseURL: string, colors: BrandColors): Partial<PwaOptions> {
  return {
    registerType: 'prompt',
    // Development has no service worker, so a reload always shows the newest code.
    devOptions: { enabled: false },
    manifest: {
      id: baseURL,
      start_url: baseURL,
      scope: baseURL,
      name: 'Simply Ranked',
      short_name: 'Simply Ranked',
      description: 'Rank anything through simple 1-on-1 duels.',
      display: 'standalone',
      theme_color: colors.background.dark,
      background_color: colors.background.dark,
      icons: [
        { src: APP_ICONS.small.file, sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: APP_ICONS.large.file, sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: APP_ICONS.maskable.file, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    generateSW: {
      globPatterns: ['**/*.{js,css,html,woff2,png}'],
      cleanupOutdatedCaches: true,
    },
  }
}

export default defineNuxtModule({
  meta: { name: 'simply-ranked:pwa' },
  async setup(_options, nuxt) {
    const colors = await readBrandColors()

    // Nitro copies the folder into the built site. It lives in the ignored cache, so the
    // repository stays free of image files.
    const iconDir = join(nuxt.options.rootDir, 'node_modules/.cache/simply-ranked/pwa')
    await mkdir(iconDir, { recursive: true })
    await Promise.all(Object.values(APP_ICONS).map(icon => writeFile(join(iconDir, icon.file), renderAppIcon(icon, colors).asPng())))
    nuxt.options.nitro.publicAssets = [...(nuxt.options.nitro.publicAssets ?? []), { dir: iconDir }]

    const baseURL = nuxt.options.app.baseURL.replace(/\/?$/, '/')
    const head = nuxt.options.app.head
    // In the static HTML rather than through <NuxtPwaManifest>, so browsers find it without running the app.
    head.link = [
      ...(head.link ?? []),
      { rel: 'manifest', href: `${baseURL}manifest.webmanifest` },
      { rel: 'apple-touch-icon', href: `${baseURL}${APP_ICONS.apple.file}` },
    ]
    head.meta = [...(head.meta ?? []), { name: 'theme-color', content: colors.background.dark }]
    // For the theme-color, so the window matches the theme picked in Settings.
    nuxt.options.runtimeConfig.public.themeColors = colors.background

    // Tests get the module's stand-in plugin: the real one imports a virtual module only the build provides.
    const test = nuxt.options.test
    await installModule('@vite-pwa/nuxt', { ...pwaOptions(baseURL, colors), disable: test, client: { registerPlugin: !test, installPrompt: false } })
  },
})
