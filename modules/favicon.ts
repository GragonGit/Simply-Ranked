import { defineNuxtModule } from 'nuxt/kit'
import { readThemeColors, trophy } from './utils/brand'

// The favicon (docs/DESIGN.md §9.4): the Lucide trophy, built into an SVG data URI at build time,
// so the repository holds no image file.

export interface FaviconColors {
  light: string
  dark: string
}

/** Each theme's accent text color, read from the tokens so a redesign changes the favicon too. */
export async function readFaviconColors(): Promise<FaviconColors> {
  const colors = await readThemeColors(['accent-text'])
  return { light: colors.light['accent-text'], dark: colors.dark['accent-text'] }
}

/** The trophy as an SVG data URI. Browsers draw it in the light color, or the dark one on a dark system. */
export function faviconDataUri({ light, dark }: FaviconColors) {
  const { body, width, height } = trophy()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">`
    + `<style>g{stroke:${light}}@media(prefers-color-scheme:dark){g{stroke:${dark}}}</style>`
    + `${body}</svg>`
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
