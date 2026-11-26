import { describe, expect, it } from 'vitest'
import { matchesAccept } from '../../layers/ui/app/utils/matchesAccept'

const file = (name: string, type = '') => ({ name, type })

describe('matchesAccept', () => {
  it('accepts everything without an accept list', () => {
    expect(matchesAccept(file('anything.bin'), undefined)).toBe(true)
    expect(matchesAccept(file('anything.bin'), ' ')).toBe(true)
  })

  it('matches file extensions, ignoring case', () => {
    expect(matchesAccept(file('pasta.TXT'), '.txt,.csv')).toBe(true)
    expect(matchesAccept(file('pasta.csv'), '.txt, .csv')).toBe(true)
    expect(matchesAccept(file('pasta.txt.png'), '.txt')).toBe(false)
  })

  it('matches wildcard and exact MIME types', () => {
    expect(matchesAccept(file('cat.png', 'image/png'), 'image/*')).toBe(true)
    expect(matchesAccept(file('cat.png', 'image/png'), 'image/jpeg')).toBe(false)
    expect(matchesAccept(file('list', 'text/plain'), 'text/plain')).toBe(true)
  })

  it('does not treat a missing MIME type as a match', () => {
    expect(matchesAccept(file('mystery', ''), 'image/*')).toBe(false)
  })
})
