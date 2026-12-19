import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { compileStringAsync } from 'sass-embedded'

// What the build modules draw the app's marks from: the Lucide trophy and the design tokens. Not a module
// itself: Nuxt only registers the files directly in modules/.

interface IconSet {
  width?: number
  height?: number
  icons: Record<string, { body: string }>
}

const lucide: IconSet = createRequire(import.meta.url)('@iconify-json/lucide/icons.json')
const tokensDir = fileURLToPath(new URL('../../layers/ui/app/assets/sass/', import.meta.url))

/** The Lucide trophy: its SVG body, drawn in `currentColor`, and the size of its square viewBox. */
export function trophy() {
  const icon = lucide.icons.trophy
  if (!icon) throw new Error('The Lucide set has no "trophy" icon')
  return { body: icon.body, size: lucide.width ?? 24 }
}

export type ThemeColors<Name extends string> = Record<'light' | 'dark', Record<Name, string>>

/** Colors of both themes, read from the tokens so a redesign changes the app's marks too. */
export async function readThemeColors<Name extends string>(names: readonly Name[]): Promise<ThemeColors<Name>> {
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

  const read = (theme: 'light' | 'dark') => Object.fromEntries(names.map((name) => {
    const value = css.match(new RegExp(`--${theme}-${name}:\\s*([^;]+);`))?.[1]?.trim()
    if (!value) throw new Error(`No "${name}" color for the ${theme} theme in _tokens.sass`)
    return [name, value]
  })) as Record<Name, string>
  return { light: read('light'), dark: read('dark') }
}
