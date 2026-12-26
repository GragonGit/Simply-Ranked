import { fileURLToPath } from 'node:url'
import { compileStringAsync } from 'sass-embedded'
import { beforeAll, describe, expect, it } from 'vitest'

// WCAG 2.2 AA contrast for the color tokens in both themes (docs/DESIGN.md §9.2).
// Sass itself reads _tokens.sass, so any color notation in the tokens works.

const TEXT = 4.5
const NON_TEXT = 3
// Not a WCAG rule: about what browsers' own text selection has against white.
const DISTINCT = 1.5

const SURFACES = ['bg', 'surface', 'surface-raised', 'surface-sunken', 'surface-hover']
const TEXT_COLORS = ['text', 'text-muted', 'text-subtle', 'accent-text', 'danger-text', 'success', 'warning']

/** [foreground, background, minimum ratio] */
const PAIRS: [string, string, number][] = [
  ...SURFACES.flatMap(surface => [
    ...TEXT_COLORS.map((text): [string, string, number] => [text, surface, TEXT]),
    ['focus', surface, NON_TEXT] as [string, string, number],
    // Borders that make a control recognizable, e.g. inputs and secondary buttons.
    ['border-strong', surface, NON_TEXT] as [string, string, number],
    ['selection', surface, DISTINCT] as [string, string, number],
  ]),
  // Filled buttons
  ['on-accent', 'accent', TEXT],
  ['on-accent', 'accent-hover', TEXT],
  ['on-accent', 'danger', TEXT],
  ['on-accent', 'danger-hover', TEXT],
  // Badges and highlights on their tinted backgrounds
  ['accent-text', 'accent-subtle', TEXT],
  ['text', 'accent-subtle', TEXT],
  ['success', 'success-subtle', TEXT],
  ['warning', 'warning-subtle', TEXT],
  ['text', 'warning-subtle', TEXT],
  ['danger-text', 'danger-subtle', TEXT],
  // Selected text
  ['text', 'selection', TEXT],
  // Progress fill on its track
  ['accent', 'surface-sunken', NON_TEXT],
  // Tooltips use the inverted colors
  ['bg', 'text', TEXT],
  // Monogram initials
  ...Array.from({ length: 8 }, (_, index): [string, string, number] => ['on-accent', `monogram-${index + 1}`, TEXT]),
  // Rank numbers of the top three
  ...Array.from({ length: 3 }, (_, index): [string, string, number] => ['on-medal', `medal-${index + 1}`, TEXT]),
]

type Rgba = [number, number, number, number]
type Theme = 'dark' | 'light'

const tokensDir = fileURLToPath(new URL('../../layers/ui/app/assets/sass/', import.meta.url))

async function readColors(): Promise<Record<Theme, Record<string, Rgba>>> {
  const source = [
    '@use \'sass:color\'',
    '@use \'tokens\'',
    '@each $theme, $colors in (dark: tokens.$colors-dark, light: tokens.$colors-light)',
    '  @each $name, $value in $colors',
    '    .#{$theme}--#{$name}',
    '      --rgba: #{color.channel($value, "red", $space: rgb)} #{color.channel($value, "green", $space: rgb)} #{color.channel($value, "blue", $space: rgb)} #{color.alpha($value)}',
  ].join('\n')

  const { css } = await compileStringAsync(source, { syntax: 'indented', loadPaths: [tokensDir] })

  const colors: Record<Theme, Record<string, Rgba>> = { dark: {}, light: {} }
  for (const [, theme, name, value] of css.matchAll(/\.(dark|light)--([\w-]+)\s*\{\s*--rgba:\s*([^;]+);/g)) {
    colors[theme as Theme][name!] = value!.trim().split(/\s+/).map(Number) as Rgba
  }
  return colors
}

function luminance([r, g, b]: Rgba) {
  const linear = (channel: number) => {
    const c = channel / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

function contrast(a: Rgba, b: Rgba) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}

let colors: Record<Theme, Record<string, Rgba>>

beforeAll(async () => {
  colors = await readColors()
})

describe.each(['dark', 'light'] as const)('%s theme', (theme) => {
  it('defines every color the contrast rules use, fully opaque', () => {
    const names = new Set(PAIRS.flatMap(([fg, bg]) => [fg, bg]))
    const problems = [...names].filter(name => colors[theme][name]?.[3] !== 1)

    expect(problems, 'missing or transparent colors').toEqual([])
  })

  it('meets WCAG AA contrast for every pair', () => {
    const failures = PAIRS.flatMap(([fg, bg, min]) => {
      const ratio = contrast(colors[theme][fg]!, colors[theme][bg]!)
      return ratio < min ? [`${fg} on ${bg}: ${ratio.toFixed(2)}:1, needs ${min}:1`] : []
    })

    expect(failures).toEqual([])
  })
})
