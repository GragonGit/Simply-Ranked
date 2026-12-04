import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { compileStringAsync } from 'sass-embedded'

// Build-time helpers for the favicon and the app icons: the Lucide trophy and colors from the tokens,
// so a redesign of the tokens changes them too. Not a module itself: Nuxt only registers files
// directly in modules/.

interface IconSet {
  width?: number
  height?: number
  icons: Record<string, { body: string }>
}

const lucide: IconSet = createRequire(import.meta.url)('@iconify-json/lucide/icons.json')
const tokensDir = fileURLToPath(new URL('../../layers/ui/app/assets/sass/', import.meta.url))

/** The trophy's SVG body (strokes in `currentColor`) and its view box size. */
export function trophy() {
  const icon = lucide.icons.trophy
  if (!icon) throw new Error('The Lucide set has no "trophy" icon')
  return { body: icon.body, width: lucide.width ?? 24, height: lucide.height ?? 24 }
}

export type Theme = 'light' | 'dark'

/** Color tokens of both themes, as Sass writes them. */
export async function readThemeColors<Name extends string>(names: readonly Name[]): Promise<Record<Theme, Record<Name, string>>> {
  const source = [
    '@use "sass:map"',
    '@use "tokens"',
    ':root',
    ...names.flatMap(name => [
      `  --light-${name}: #{map.get(tokens.$colors-light, ${name})}`,
      `  --dark-${name}: #{map.get(tokens.$colors-dark, ${name})}`,
    ]),
  ].join('\n')
  const { css } = await compileStringAsync(source, { syntax: 'indented', loadPaths: [tokensDir] })

  const read = (theme: Theme, name: Name) => {
    const value = css.match(new RegExp(`--${theme}-${name}:\\s*([^;]+);`))?.[1]?.trim()
    if (!value) throw new Error(`No "${name}" color for the ${theme} theme in _tokens.sass`)
    return value
  }
  const pick = (theme: Theme) => Object.fromEntries(names.map(name => [name, read(theme, name)])) as Record<Name, string>
  return { light: pick('light'), dark: pick('dark') }
}
