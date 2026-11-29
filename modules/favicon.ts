import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { defineNuxtModule } from 'nuxt/kit'
import { compileStringAsync } from 'sass-embedded'

// The favicon (docs/DESIGN.md §9.4): the Lucide trophy, built into an SVG data URI at build time,
// so the repository holds no image file.

interface IconSet {
  width?: number
  height?: number
  icons: Record<string, { body: string }>
}

const lucide: IconSet = createRequire(import.meta.url)('@iconify-json/lucide/icons.json')
const tokensDir = fileURLToPath(new URL('../layers/ui/app/assets/sass/', import.meta.url))

export interface FaviconColors {
  light: string
  dark: string
}

/** Each theme's accent text color, read from the tokens so a redesign changes the favicon too. */
export async function readFaviconColors(): Promise<FaviconColors> {
  const source = [
    '@use "sass:map"',
    '@use "tokens"',
    ':root',
    '  --light: #{map.get(tokens.$colors-light, accent-text)}',
    '  --dark: #{map.get(tokens.$colors-dark, accent-text)}',
  ].join('\n')
  const { css } = await compileStringAsync(source, { syntax: 'indented', loadPaths: [tokensDir] })

  const read = (name: string) => {
    const value = css.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1]?.trim()
    if (!value) throw new Error(`Favicon: no accent-text color for the ${name} theme in _tokens.sass`)
    return value
  }
  return { light: read('light'), dark: read('dark') }
}

/** The trophy as an SVG data URI. Browsers draw it in the light color, or the dark one on a dark system. */
export function faviconDataUri({ light, dark }: FaviconColors) {
  const icon = lucide.icons.trophy
  if (!icon) throw new Error('Favicon: the Lucide set has no "trophy" icon')

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lucide.width ?? 24} ${lucide.height ?? 24}">`
    + `<style>g{stroke:${light}}@media(prefers-color-scheme:dark){g{stroke:${dark}}}</style>`
    + `${icon.body}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

export default defineNuxtModule({
  meta: { name: 'simply-ranked:favicon' },
  async setup(_options, nuxt) {
    const href = faviconDataUri(await readFaviconColors())
    nuxt.options.app.head.link = [
      ...(nuxt.options.app.head.link ?? []),
      { rel: 'icon', type: 'image/svg+xml', href },
    ]
  },
})
