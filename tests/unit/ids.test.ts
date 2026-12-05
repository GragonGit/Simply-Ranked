import { describe, expect, it } from 'vitest'
import { createId } from '../../app/persistence/ids'

describe('createId', () => {
  it('makes 10 base36 characters', () => {
    expect(createId()).toMatch(/^[0-9a-z]{10}$/)
  })

  it('never repeats in practice', () => {
    const ids = new Set(Array.from({ length: 10_000 }, () => createId()))

    expect(ids.size).toBe(10_000)
  })

  it('uses every character about equally often', () => {
    const counts = new Map<string, number>()
    for (let run = 0; run < 5000; run++) {
      for (const character of createId()) counts.set(character, (counts.get(character) ?? 0) + 1)
    }
    const expected = (5000 * 10) / 36

    expect(counts.size).toBe(36)
    for (const count of counts.values()) {
      expect(count).toBeGreaterThan(expected * 0.85)
      expect(count).toBeLessThan(expected * 1.15)
    }
  })

  it('tries again until the ID is free', () => {
    const tried: string[] = []
    const id = createId((candidate) => {
      tried.push(candidate)
      return tried.length < 3
    })

    expect(tried).toHaveLength(3)
    expect(id).toBe(tried[2])
  })
})
