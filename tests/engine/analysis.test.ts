import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { analyze, buildKnowledge, CycleError, estimateDuels, isBetter, type Analysis } from '../../engine'
import { acyclicWithSkips, fullyKnown, input } from './helpers'

const ranges = (analysis: Analysis) => analysis.unplaced.map(({ id, range, parked }) => [id, ...range, parked])

describe('analyze', () => {
  it('starts a fresh list with its first item placed and nothing known about the rest', () => {
    const analysis = analyze(input(['a', 'b', 'c', 'd']))

    expect(analysis.status).toBe('new')
    expect(analysis.chain).toEqual(['a'])
    expect(ranges(analysis)).toEqual([['b', 0, 1, false], ['c', 0, 1, false], ['d', 0, 1, false]])
    expect(analysis.remainingEstimate).toBe(estimateDuels(4))
    expect(analysis.progress).toBe(0)
  })

  it('orders the chain by what is known, not by insertion order', () => {
    const analysis = analyze(input(['b', 'c', 'a'], [['a', 'b'], ['b', 'c']]))

    expect(analysis.status).toBe('ranked')
    expect(analysis.chain).toEqual(['a', 'b', 'c'])
    expect(analysis.unplaced).toEqual([])
    expect(analysis.remainingEstimate).toBe(0)
    expect(analysis.progress).toBe(1)
  })

  it('uses implied answers: a > c and c > b place b without asking a against b', () => {
    const analysis = analyze(input(['a', 'b', 'c'], [['a', 'c'], ['c', 'b']]))

    expect(analysis.chain).toEqual(['a', 'c', 'b'])
    expect(analysis.status).toBe('ranked')
  })

  it('narrows the range of an item that is partly known', () => {
    // x is worse than a, but nothing is known against b and c.
    const analysis = analyze(input(['a', 'b', 'c', 'x'], [['a', 'b'], ['b', 'c'], ['a', 'x']]))

    expect(analysis.status).toBe('in-progress')
    expect(analysis.chain).toEqual(['a', 'b', 'c'])
    expect(ranges(analysis)).toEqual([['x', 1, 3, false]])
    expect(analysis.remainingEstimate).toBe(2)
    expect(analysis.progress).toBe(3 / 5)
  })

  it('estimates fresh items against the chain as it will be at their turn', () => {
    const analysis = analyze(input(['a', 'b', 'c', 'd'], [['a', 'b']]))

    expect(analysis.chain).toEqual(['a', 'b'])
    expect(ranges(analysis)).toEqual([['c', 0, 2, false], ['d', 0, 2, false]])
    // c goes into a chain of 2 (3 slots), d into a chain of 3 (4 slots): 2 + 2 duels.
    expect(analysis.remainingEstimate).toBe(4)
  })

  it('parks an item when every candidate in its range is skipped', () => {
    const answers: [string, string][] = [['a', 'b'], ['b', 'c'], ['a', 'x']]
    const order = ['a', 'b', 'c', 'x']

    expect(ranges(analyze(input(order, answers, [['x', 'b'], ['c', 'x']])))).toEqual([['x', 1, 3, true]])
    expect(ranges(analyze(input(order, answers, [['x', 'b']])))).toEqual([['x', 1, 3, false]])
    // A skip against an item outside the range doesn't count.
    expect(ranges(analyze(input(order, answers, [['x', 'a'], ['x', 'b']])))).toEqual([['x', 1, 3, false]])
  })

  it('stays new while there are only skips', () => {
    expect(analyze(input(['a', 'b'], [], [['a', 'b']])).status).toBe('new')
  })

  it('calls lists with fewer than two items new, with nothing left to do', () => {
    for (const order of [[], ['a']]) {
      const analysis = analyze(input(order))
      expect(analysis).toMatchObject({ status: 'new', unplaced: [], remainingEstimate: 0, progress: 0 })
    }
  })

  it('accepts knowledge that is already built', () => {
    const list = input(['a', 'b'], [['b', 'a']])

    expect(analyze(list, buildKnowledge(list)).chain).toEqual(['b', 'a'])
  })

  it('rejects answers that contain a cycle', () => {
    expect(() => analyze(input(['a', 'b'], [['a', 'b'], ['b', 'a']]))).toThrow(CycleError)
  })

  it('ranks a fully known list in exactly its hidden order', () => {
    fc.assert(fc.property(fullyKnown, ({ hidden, input }) => {
      const analysis = analyze(input)

      expect(analysis.chain).toEqual(hidden)
      expect(analysis.status).toBe(hidden.length < 2 ? 'new' : 'ranked')
    }))
  })

  it('describes the state exactly as the closure implies', () => {
    fc.assert(fc.property(acyclicWithSkips, ({ input }) => {
      const knowledge = buildKnowledge(input)
      const better = (a: string, b: string) => isBetter(knowledge, a, b)
      const analysis = analyze(input, knowledge)
      const { chain, unplaced } = analysis

      // Every item once: the chain, then the rest in insertion order. The first item always starts the chain.
      expect([...chain, ...unplaced.map(({ id }) => id)].sort()).toEqual([...input.order].sort())
      expect(unplaced.map(({ id }) => id)).toEqual(input.order.filter(id => !chain.includes(id)))
      if (input.order.length > 0) expect(chain).toContain(input.order[0])

      // The chain is totally ordered, best first.
      chain.forEach((a, i) => chain.slice(i + 1).forEach(b => expect(better(a, b)).toBe(true)))

      for (const { id, range: [lo, hi], parked } of unplaced) {
        // Better items before the range, worse items after it, unknown ones inside, and at least one of those.
        chain.slice(0, lo).forEach(member => expect(better(member, id)).toBe(true))
        chain.slice(hi).forEach(member => expect(better(id, member)).toBe(true))
        chain.slice(lo, hi).forEach(member => expect(better(member, id) || better(id, member)).toBe(false))
        expect(hi).toBeGreaterThan(lo)

        // First come, first placed: an item stays out because of an unknown pair with an earlier chain item.
        const inserted = (item: string) => input.order.indexOf(item)
        expect(chain.slice(lo, hi).some(member => inserted(member) < inserted(id))).toBe(true)

        const isSkipped = (member: string) => input.skips.some(({ a, b }) => (a === id && b === member) || (a === member && b === id))
        expect(parked).toBe(chain.slice(lo, hi).every(isSkipped))
      }

      expect(analysis.status).toBe(input.answers.length === 0 ? 'new' : unplaced.length === 0 ? 'ranked' : 'in-progress')
      expect(analysis.remainingEstimate === 0).toBe(unplaced.length === 0)
      expect(analysis.remainingEstimate).toBeGreaterThanOrEqual(unplaced.length)
      expect(analysis.progress).toBeGreaterThanOrEqual(0)
      expect(analysis.progress).toBeLessThanOrEqual(1)
    }))
  })

  it('estimates a fresh list like estimateDuels', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 200 }), (size) => {
      const order = Array.from({ length: size }, (_, index) => `item${index}`)

      expect(analyze(input(order)).remainingEstimate).toBe(estimateDuels(size))
    }))
  })
})
