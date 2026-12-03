import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { estimateDuels } from '../../engine'
import { ceilLog2 } from '../../engine/estimate'

describe('ceilLog2', () => {
  it('rounds up, exactly at powers of two', () => {
    expect([1, 2, 3, 4, 5, 8, 9, 512, 513].map(ceilLog2)).toEqual([0, 1, 2, 2, 3, 3, 4, 9, 10])
  })

  it('matches Math.log2', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 1_000_000 }), (x) => {
      expect(ceilLog2(x)).toBe(Math.ceil(Math.log2(x)))
    }))
  })
})

describe('estimateDuels', () => {
  // The table in docs/DESIGN.md §4.5.
  it.each([[4, 5], [10, 25], [15, 45], [25, 94], [50, 237], [100, 573], [500, 3989]])(
    '%i fresh items take at most %i duels',
    (items, duels) => expect(estimateDuels(items)).toBe(duels),
  )

  it('places one item or none for free', () => {
    expect(estimateDuels(0)).toBe(0)
    expect(estimateDuels(1)).toBe(0)
  })

  it('adds items to an existing chain at ⌈log₂(m + 1)⌉ each', () => {
    expect(estimateDuels(1, 10)).toBe(4)
    expect(estimateDuels(3, 10)).toBe(4 + 4 + 4)
    expect(estimateDuels(2, 15)).toBe(4 + 5)
  })

  it('stays close to the information-theoretic minimum, log₂(n!)', () => {
    fc.assert(fc.property(fc.integer({ min: 2, max: 500 }), (items) => {
      let minimum = 0
      for (let k = 2; k <= items; k++) minimum += Math.log2(k)

      expect(estimateDuels(items)).toBeGreaterThanOrEqual(Math.ceil(minimum))
      expect(estimateDuels(items)).toBeLessThanOrEqual(minimum + items)
    }))
  })
})
