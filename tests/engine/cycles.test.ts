import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { buildKnowledge, checkAnswer, EngineInputError } from '../../engine'
import { acyclic, input, isValidCycle, item, naiveDistances } from './helpers'

const pairsOf = (check: ReturnType<typeof checkAnswer>) =>
  check.ok ? [] : check.cycle.map(edge => [edge.winner, edge.loser, edge.answers.map(answer => answer.id)])

describe('checkAnswer', () => {
  const knowledge = buildKnowledge(input(['a', 'b', 'c', 'd'], [['a', 'b'], ['b', 'c'], ['c', 'd'], ['b', 'd']]))

  it('accepts answers that fit what is known', () => {
    expect(checkAnswer(knowledge, 'a', 'd')).toEqual({ ok: true })
    expect(checkAnswer(knowledge, 'a', 'b')).toEqual({ ok: true })
  })

  it('accepts answers about pairs nothing is known about', () => {
    const fresh = buildKnowledge(input(['a', 'b']))

    expect(checkAnswer(fresh, 'b', 'a')).toEqual({ ok: true })
  })

  it('reports the answer it contradicts directly', () => {
    expect(pairsOf(checkAnswer(knowledge, 'b', 'a'))).toEqual([
      ['b', 'a', []],
      ['a', 'b', ['answer0']],
    ])
  })

  it('reports the shortest of several cycles it would close', () => {
    expect(pairsOf(checkAnswer(knowledge, 'd', 'b'))).toEqual([
      ['d', 'b', []],
      ['b', 'd', ['answer3']],
    ])
    expect(pairsOf(checkAnswer(knowledge, 'd', 'a'))).toEqual([
      ['d', 'a', []],
      ['a', 'b', ['answer0']],
      ['b', 'd', ['answer3']],
    ])
  })

  it('rejects comparing an item with itself or with an unknown item', () => {
    expect(() => checkAnswer(knowledge, 'a', 'a')).toThrow(EngineInputError)
    expect(() => checkAnswer(knowledge, 'a', 'x')).toThrow(EngineInputError)
  })

  it('finds every cycle a new answer would close, and its shortest form', () => {
    fc.assert(fc.property(acyclic, fc.nat(), fc.nat(), ({ size, edges, input }, w, l) => {
      const winner = w % size
      const loser = (winner + 1 + (l % Math.max(size - 1, 1))) % size
      if (winner === loser) return

      const check = checkAnswer(buildKnowledge(input), item(winner), item(loser))
      const distance = naiveDistances(size, edges)[loser]![winner]!

      expect(check.ok).toBe(distance === Infinity)
      if (!check.ok) {
        expect(check.cycle[0]).toEqual({ winner: item(winner), loser: item(loser), answers: [] })
        expect(check.cycle).toHaveLength(distance + 1)
        expect(isValidCycle(check.cycle, edges)).toBe(true)
      }
    }))
  })
})
