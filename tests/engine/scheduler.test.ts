import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { analyze, estimateDuels, nextDuel } from '../../engine'
import { input, item, simulate } from './helpers'

// a > b > c > d > e is known; x is new.
const ranked: [string, string][] = [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e']]
const withX = ['a', 'b', 'c', 'd', 'e', 'x']

const permutations = (items: string[]): string[][] => items.length <= 1
  ? [items]
  : items.flatMap((first, index) => permutations(items.filter((_, other) => other !== index)).map(rest => [first, ...rest]))

describe('nextDuel', () => {
  it('starts a fresh list with its second item against the first', () => {
    expect(nextDuel(input(['a', 'b', 'c']))).toEqual({ a: 'b', b: 'a', kind: 'insert' })
  })

  it('compares a new item with the middle of its range', () => {
    expect(nextDuel(input(withX, ranked))).toEqual({ a: 'x', b: 'c', kind: 'insert' })
  })

  it('takes the better-ranked of two middle candidates', () => {
    expect(nextDuel(input(['a', 'b', 'c', 'd', 'x'], ranked.slice(0, 3)))).toMatchObject({ a: 'x', b: 'b' })
  })

  it('searches only what is still open', () => {
    // x is worse than b, so c, d and e are left, and d is their middle.
    expect(nextDuel(input(withX, [...ranked, ['b', 'x']]))).toMatchObject({ a: 'x', b: 'd' })
  })

  it('moves to the next-closest candidate when the middle one is skipped', () => {
    expect(nextDuel(input(withX, ranked, [['x', 'c']]))).toMatchObject({ a: 'x', b: 'b' })
    expect(nextDuel(input(withX, ranked, [['x', 'c'], ['b', 'x']]))).toMatchObject({ a: 'x', b: 'd' })
  })

  it('passes a parked item by and continues with the next one', () => {
    const order = ['a', 'b', 'x', 'y']
    const answers: [string, string][] = [['a', 'b']]
    const skips: [string, string][] = [['x', 'a'], ['x', 'b']]

    expect(analyze(input(order, answers, skips)).unplaced[0]).toMatchObject({ id: 'x', parked: true })
    expect(nextDuel(input(order, answers, skips))).toEqual({ a: 'y', b: 'a', kind: 'insert' })
  })

  it('asks the pair skipped longest ago once every open item is parked', () => {
    const order = ['a', 'b', 'x']
    const answers: [string, string][] = [['a', 'b']]

    expect(nextDuel(input(order, answers, [['x', 'b'], ['a', 'x']]))).toEqual({ a: 'x', b: 'b', kind: 'reask' })
    // Skipped again, the pair goes to the back, whether the old skip was replaced or kept.
    expect(nextDuel(input(order, answers, [['a', 'x'], ['b', 'x']]))).toEqual({ a: 'x', b: 'a', kind: 'reask' })
    expect(nextDuel(input(order, answers, [['x', 'b'], ['a', 'x'], ['b', 'x']]))).toEqual({ a: 'x', b: 'a', kind: 'reask' })
  })

  it('has nothing to ask on a ranked list or one with fewer than two items', () => {
    expect(nextDuel(input(withX.slice(0, 5), ranked))).toBeNull()
    expect(nextDuel(input(['a']))).toBeNull()
    expect(nextDuel(input([]))).toBeNull()
  })

  it('accepts an analysis that is already computed', () => {
    const list = input(['a', 'b'])

    expect(nextDuel(list, analyze(list))).toEqual({ a: 'b', b: 'a', kind: 'insert' })
  })
})

describe('ranking a list with a simulated user', () => {
  it('reproduces every order of up to 6 items, within the worst-case number of duels', () => {
    for (let size = 1; size <= 6; size++) {
      const order = Array.from({ length: size }, (_, index) => item(index))
      for (const hidden of permutations(order)) {
        const { analysis, answered } = simulate(hidden, order)

        expect(analysis.chain).toEqual(hidden)
        expect(answered).toBeLessThanOrEqual(estimateDuels(size))
      }
    }
  })

  const hiddenAndOrder = fc.integer({ min: 1, max: 40 }).chain(size => fc.tuple(
    fc.shuffledSubarray(Array.from({ length: size }, (_, index) => item(index)), { minLength: size, maxLength: size }),
    fc.shuffledSubarray(Array.from({ length: size }, (_, index) => item(index)), { minLength: size, maxLength: size }),
  ))

  it('ranks exactly within the worst-case number of duels', () => {
    fc.assert(fc.property(hiddenAndOrder, ([hidden, order]) => {
      const { analysis, answered, reasks } = simulate(hidden, order)

      expect(analysis.chain).toEqual(hidden)
      expect(analysis.status).toBe(hidden.length < 2 ? 'new' : 'ranked')
      expect(answered).toBeLessThanOrEqual(estimateDuels(hidden.length))
      expect(reasks).toBe(0)
    }), { numRuns: 1000 })
  })

  it('still ranks exactly and finishes when the user skips', () => {
    fc.assert(fc.property(hiddenAndOrder, fc.array(fc.boolean(), { maxLength: 120 }), ([hidden, order], skips) => {
      const { analysis, answers } = simulate(hidden, order, skips)

      expect(analysis.chain).toEqual(hidden)
      // Neighbors in a ranking always have a direct answer: an implied one would need an item in between.
      analysis.chain.slice(1).forEach((worse, index) => {
        expect(answers.some(answer => answer.winner === analysis.chain[index] && answer.loser === worse)).toBe(true)
      })
    }), { numRuns: 1000 })
  })

  it('gets through a user who skips almost everything', () => {
    const order = Array.from({ length: 12 }, (_, index) => item(index))
    const hidden = [...order].reverse()
    const { analysis, reasks } = simulate(hidden, order, Array.from({ length: 200 }, () => true))

    expect(analysis.chain).toEqual(hidden)
    expect(reasks).toBeGreaterThan(0)
  })
})
