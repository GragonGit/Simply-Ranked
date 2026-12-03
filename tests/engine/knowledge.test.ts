import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { buildKnowledge, comparable, CycleError, EngineInputError, isBetter } from '../../engine'
import { acyclic, anyAnswers, input, isValidCycle, item, naiveDistances } from './helpers'

describe('buildKnowledge', () => {
  const knowledge = buildKnowledge(input(['a', 'b', 'c', 'd'], [['a', 'b'], ['b', 'c']]))

  it('knows direct and implied answers', () => {
    expect(isBetter(knowledge, 'a', 'b')).toBe(true)
    expect(isBetter(knowledge, 'a', 'c')).toBe(true)
    expect(isBetter(knowledge, 'c', 'a')).toBe(false)
    expect(isBetter(knowledge, 'a', 'a')).toBe(false)
  })

  it('calls a pair comparable when either order is known', () => {
    expect(comparable(knowledge, 'a', 'c')).toBe(true)
    expect(comparable(knowledge, 'c', 'a')).toBe(true)
    expect(comparable(knowledge, 'a', 'd')).toBe(false)
  })

  it('knows nothing without answers', () => {
    const empty = buildKnowledge(input(['a', 'b']))

    expect(comparable(empty, 'a', 'b')).toBe(false)
  })

  it('handles a list without items', () => {
    expect(() => buildKnowledge(input([]))).not.toThrow()
  })

  it('rejects questions about unknown items', () => {
    expect(() => isBetter(knowledge, 'a', 'x')).toThrow(EngineInputError)
  })

  it('rejects answers that form a cycle and names the shortest one', () => {
    const cyclic = input(['a', 'b', 'c', 'd'], [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'a'], ['c', 'a']])

    const error = (() => {
      try {
        buildKnowledge(cyclic)
      }
      catch (caught) {
        return caught
      }
    })()

    expect(error).toBeInstanceOf(CycleError)
    expect((error as CycleError).cycle.map(edge => [edge.winner, edge.loser])).toEqual([['a', 'b'], ['b', 'c'], ['c', 'a']])
    expect((error as CycleError).message).toBe('The answers contain a cycle: a > b > c > a')
  })

  it('matches a reference closure', () => {
    fc.assert(fc.property(acyclic, ({ size, edges, input }) => {
      const knowledge = buildKnowledge(input)
      const distance = naiveDistances(size, edges)

      for (let a = 0; a < size; a++) {
        for (let b = 0; b < size; b++) {
          expect(isBetter(knowledge, item(a), item(b))).toBe(distance[a]![b]! < Infinity)
        }
      }
    }))
  })

  it('rejects exactly the answers that contain a cycle, and names a real one', () => {
    fc.assert(fc.property(anyAnswers, ({ size, edges, input }) => {
      const distance = naiveDistances(size, edges)
      const hasCycle = distance.some((row, a) => row[a]! < Infinity)

      try {
        buildKnowledge(input)
        expect(hasCycle).toBe(false)
      }
      catch (error) {
        expect(error).toBeInstanceOf(CycleError)
        expect(hasCycle).toBe(true)
        expect(isValidCycle((error as CycleError).cycle, edges)).toBe(true)
      }
    }))
  })
})
