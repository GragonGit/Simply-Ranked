import { describe, expect, it } from 'vitest'
import { durationInMs } from '../../app/utils/durationInMs'

describe('durationInMs', () => {
  it('reads milliseconds and seconds', () => {
    expect(durationInMs('2400ms')).toBe(2400)
    expect(durationInMs('2.4s')).toBe(2400)
    expect(durationInMs(' 120ms ')).toBe(120)
  })
})
