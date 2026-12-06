import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { initials, MONOGRAM_COLORS, monogramColor } from '../../app/utils/monogram'

describe('initials', () => {
  it('takes the first character of the first two words', () => {
    expect(initials('Pizza toppings')).toBe('PT')
    expect(initials('  extra   cheese pizza ')).toBe('EC')
    expect(initials('seasons')).toBe('S')
    expect(initials('')).toBe('')
  })

  it('keeps emoji and accented letters whole', () => {
    expect(initials('🍕 party')).toBe('🍕P')
    expect(initials('👨‍👩‍👧 family')).toBe('👨‍👩‍👧F')
    expect(initials('éclair')).toBe('É')
  })
})

describe('monogramColor', () => {
  it('always gives the same color for the same name, whatever its case', () => {
    expect(monogramColor('Seasons')).toBe(monogramColor('Seasons'))
    expect(monogramColor(' seasons ')).toBe(monogramColor('SEASONS'))
  })

  it('uses every color', () => {
    const colors = new Set(Array.from({ length: 200 }, (_, index) => monogramColor(`List ${index}`)))

    expect([...colors].toSorted((a, b) => a - b)).toEqual(Array.from({ length: MONOGRAM_COLORS }, (_, index) => index + 1))
  })

  it('has as many colors as the tokens and the tile define', () => {
    const tokens = readFileSync(new URL('../../layers/ui/app/assets/sass/_tokens.sass', import.meta.url), 'utf8')
    const tile = readFileSync(new URL('../../app/components/MonogramTile.vue', import.meta.url), 'utf8')
    const defined = new Set([...tokens.matchAll(/^\s*monogram-(\d+):/gm)].map(match => Number(match[1])))

    expect(defined.size).toBe(MONOGRAM_COLORS)
    expect(Math.max(...defined)).toBe(MONOGRAM_COLORS)
    expect(tile).toContain(`@for $index from 1 through ${MONOGRAM_COLORS}`)
  })
})
