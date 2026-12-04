import { describe, expect, it } from 'vitest'
import { AVATAR_COLORS, avatarColor, initials } from '../../app/utils/monogram'

describe('initials', () => {
  it('takes the first letter, or the first letters of the first and last word', () => {
    expect(initials('Penne')).toBe('P')
    expect(initials('pizza toppings')).toBe('PT')
    expect(initials('  The   very best list  ')).toBe('TL')
  })

  it('keeps an emoji whole and copes with an empty name', () => {
    expect(initials('🍕 night')).toBe('🍕N')
    expect(initials('   ')).toBe('')
  })
})

describe('avatarColor', () => {
  it('picks one of the colors, the same for the same name whatever its case', () => {
    const color = avatarColor('Penne')

    expect(color).toBeGreaterThanOrEqual(1)
    expect(color).toBeLessThanOrEqual(AVATAR_COLORS)
    expect(avatarColor(' penne ')).toBe(color)
  })

  it('spreads names over all colors', () => {
    const used = new Set(['Spring', 'Summer', 'Autumn', 'Winter', 'Penne', 'Fusilli', 'Ravioli', 'Linguine', 'Farfalle', 'Gnocchi', 'Tortellini', 'Lasagne'].map(avatarColor))

    expect(used.size).toBeGreaterThanOrEqual(4)
  })
})
