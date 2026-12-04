import { describe, expect, it } from 'vitest'
import { formatBytes } from '../../app/utils/formatBytes'

describe('formatBytes', () => {
  it('picks the largest unit that fits, with at most one decimal', () => {
    expect(formatBytes(0, 'en')).toBe('0 kB')
    expect(formatBytes(640, 'en')).toBe('0.6 kB')
    expect(formatBytes(12_345, 'en')).toBe('12.3 kB')
    expect(formatBytes(5e6, 'en')).toBe('5 MB')
    expect(formatBytes(2.14e9, 'en')).toBe('2.1 GB')
  })

  it('writes numbers the local way', () => {
    expect(formatBytes(1_250_000, 'de')).toBe('1,3 MB')
  })
})
