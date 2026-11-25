import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

// Placeholder until the engine exists (plan step 14). Proves that Vitest and fast-check run in this project.
describe('engine test setup', () => {
  it('runs property-based tests', () => {
    fc.assert(fc.property(fc.array(fc.integer()), (values) => {
      const sorted = [...values].sort((a, b) => a - b)

      expect(sorted).toHaveLength(values.length)
      sorted.forEach((value, index) => {
        if (index > 0) expect(sorted[index - 1]).toBeLessThanOrEqual(value)
      })
    }))
  })
})
