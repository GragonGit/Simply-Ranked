import { describe, expect, it } from 'vitest'
import { formatBytes } from '../../app/utils/bytes'

describe('formatBytes', () => {
  it.each([
    [0, '0 kB', '0 kB'],
    [420, '0.4 kB', '0,4 kB'],
    [84_300, '84 kB', '84 kB'],
    [2_340_000, '2.3 MB', '2,3 MB'],
    [12_800_000, '13 MB', '13 MB'],
  ])('shows %i bytes as "%s" and "%s"', (bytes, english, german) => {
    const plainSpaces = (text: string) => text.replace(/\s/g, ' ')
    expect(plainSpaces(formatBytes(bytes, 'en'))).toBe(english)
    expect(plainSpaces(formatBytes(bytes, 'de'))).toBe(german)
  })
})
