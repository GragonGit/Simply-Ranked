import { describe, expect, it } from 'vitest'
import { relativeTime } from '../../app/utils/relativeTime'

const now = Date.UTC(2026, 11, 4, 12)
const minute = 60 * 1000
const day = 24 * 60 * minute

describe('relativeTime', () => {
  it('uses the largest unit that fits', () => {
    expect(relativeTime(now - 20 * 1000, now, 'en')).toBe('now')
    expect(relativeTime(now - 5 * minute, now, 'en')).toBe('5 minutes ago')
    expect(relativeTime(now - day, now, 'en')).toBe('yesterday')
    expect(relativeTime(now - 2.5 * day, now, 'en')).toBe('2 days ago')
    expect(relativeTime(now - 400 * day, now, 'en')).toBe('last year')
  })

  it('speaks the given language', () => {
    expect(relativeTime(now - 2 * day, now, 'de')).toBe('vorgestern')
    expect(relativeTime(now - 3 * day, now, 'de')).toBe('vor 3 Tagen')
  })
})
