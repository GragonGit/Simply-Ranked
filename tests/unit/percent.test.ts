import { describe, expect, it } from 'vitest'
import { formatPercent, wholePercent } from '../../app/utils/percent'

describe('wholePercent', () => {
  it.each([
    [0, 0],
    [0.8237, 82],
    [0.29, 29],
    [0.9999, 99],
    [1, 100],
  ])('makes %f %i', (share, percent) => {
    expect(wholePercent(share)).toBe(percent)
  })
})

describe('formatPercent', () => {
  it('formats for the language', () => {
    expect(formatPercent(0.8237, 'en')).toBe('82%')
    expect(formatPercent(0.8237, 'de')).toBe('82\u00A0%')
    expect(formatPercent(0.29, 'en')).toBe('29%')
  })
})
