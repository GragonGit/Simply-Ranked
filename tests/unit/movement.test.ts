import { describe, expect, it } from 'vitest'
import { movements } from '../../app/utils/movement'

describe('movements', () => {
  it('compares places with the previous ranking', () => {
    const moved = movements(['a', 'b', 'c', 'gone'], ['c', 'b', 'new', 'a'])

    expect(Object.fromEntries(moved)).toEqual({
      c: { kind: 'up', by: 2 },
      b: { kind: 'same' },
      new: { kind: 'new' },
      a: { kind: 'down', by: 3 },
    })
  })
})
