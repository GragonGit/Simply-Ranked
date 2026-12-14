import { describe, expect, it } from 'vitest'
import { relativeTime } from '../../app/utils/relativeTime'

const now = Date.UTC(2026, 11, 14, 12)
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

describe('relativeTime', () => {
  it.each([
    [0, 'now', 'jetzt'],
    [59_000, 'now', 'jetzt'],
    [5 * MINUTE, '5 minutes ago', 'vor 5 Minuten'],
    [3 * HOUR + 59 * MINUTE, '3 hours ago', 'vor 3 Stunden'],
    [DAY + 5 * HOUR, 'yesterday', 'gestern'],
    [2 * DAY, '2 days ago', 'vorgestern'],
    [10 * DAY, 'last week', 'letzte Woche'],
    [95 * DAY, '3 months ago', 'vor 3 Monaten'],
    [800 * DAY, '2 years ago', 'vor 2 Jahren'],
  ])('says %i ms ago as "%s" and "%s"', (elapsed, english, german) => {
    expect(relativeTime(now - elapsed, now, 'en')).toBe(english)
    expect(relativeTime(now - elapsed, now, 'de')).toBe(german)
  })

  it('says "now" for a time a little ahead, as another tab\'s clock may be', () => {
    expect(relativeTime(now + 2000, now, 'en')).toBe('now')
  })
})
