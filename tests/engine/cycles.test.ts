import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { buildKnowledge, checkAnswer, EngineInputError, firstCycle, type EngineInput, type ListLog } from '../../engine'
import { acyclic, anyAnswers, input, isValidCycle, item, naiveDistances } from './helpers'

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
        expect(check.weakest).toBeGreaterThanOrEqual(1)
        expect(check.weakest).toBeLessThan(check.cycle.length)
      }
    }))
  })
})

describe('the answer a conflict suggests dropping', () => {
  const weakest = (list: EngineInput, winner: string, loser: string) => {
    const check = checkAnswer(buildKnowledge(list), winner, loser)
    return check.ok ? null : check.cycle[check.weakest]!.answers.map(answer => answer.id)
  }

  it('is the one whose relation has the least support', () => {
    // a > b rests on one answer, b > d also on the path through c.
    const list = input(['a', 'b', 'c', 'd'], [['a', 'b'], ['b', 'c'], ['c', 'd'], ['b', 'd']])

    expect(weakest(list, 'd', 'a')).toEqual(['answer0'])
  })

  it('is never an answer that was given twice or inherited while a weaker one is there', () => {
    const twice = input(['a', 'b', 'c'], [['a', 'b'], ['b', 'c'], ['a', 'b']])
    const inherited: EngineInput = {
      order: ['a', 'b', 'c'],
      answers: [
        { id: 'inherited', winner: 'a', loser: 'b', source: 'inherited' },
        { id: 'duel', winner: 'b', loser: 'c', source: 'duel' },
      ],
      skips: [],
    }

    expect(weakest(twice, 'c', 'a')).toEqual(['answer1'])
    expect(weakest(inherited, 'c', 'a')).toEqual(['duel'])
  })

  it('is the oldest answer on a tie', () => {
    expect(weakest(input(['a', 'b', 'c'], [['a', 'b'], ['b', 'c']]), 'c', 'a')).toEqual(['answer0'])
    expect(weakest(input(['a', 'b', 'c'], [['b', 'c'], ['a', 'b']]), 'c', 'a')).toEqual(['answer0'])
  })
})

describe('firstCycle', () => {
  /** A stored list from readable pairs, all answers, in this order. */
  const list = (order: readonly string[], answers: [string, string][], skips: [string, string][] = []): ListLog => {
    const { answers: given, skips: skipped } = input([...order], answers, skips)
    return { order, log: [...given.map(answer => ({ kind: 'answer' as const, ...answer })), ...skipped.map(skip => ({ kind: 'skip' as const, ...skip }))] }
  }
  const pairs = (conflict: ReturnType<typeof firstCycle>) =>
    conflict?.cycle.map(edge => [edge.winner, edge.loser, edge.answers.map(answer => answer.id)]) ?? null

  it('finds nothing in answers without a cycle', () => {
    expect(firstCycle(list(['a', 'b', 'c'], [['a', 'b'], ['b', 'c'], ['a', 'c']], [['a', 'c']]))).toBeNull()
    expect(firstCycle(list(['a', 'b'], []))).toBeNull()
  })

  it('starts with the answer that closed the cycle, and lets every answer go', () => {
    const conflict = firstCycle(list(['a', 'b', 'c', 'd'], [['a', 'b'], ['b', 'c'], ['c', 'd'], ['c', 'a']]))

    expect(pairs(conflict)).toEqual([
      ['c', 'a', ['answer3']],
      ['a', 'b', ['answer0']],
      ['b', 'c', ['answer1']],
    ])
    expect(conflict!.weakest).toBe(1)
  })

  it('reports the cycle that was closed first', () => {
    const conflict = firstCycle(list(['a', 'b', 'c', 'd'], [['a', 'b'], ['c', 'd'], ['d', 'c'], ['b', 'a']]))

    expect(pairs(conflict)).toEqual([
      ['d', 'c', ['answer2']],
      ['c', 'd', ['answer1']],
    ])
  })

  it('puts agreeing answers together, also those that came later', () => {
    const conflict = firstCycle(list(['a', 'b', 'c'], [['a', 'b'], ['b', 'c'], ['c', 'a'], ['a', 'b'], ['c', 'a']]))

    expect(pairs(conflict)).toEqual([
      ['c', 'a', ['answer2', 'answer4']],
      ['a', 'b', ['answer0', 'answer3']],
      ['b', 'c', ['answer1']],
    ])
  })

  it('rejects answers the engine can\'t take', () => {
    expect(() => firstCycle(list(['a', 'b'], [['a', 'a']]))).toThrow(EngineInputError)
  })

  it('leaves no cycle once the answers of one edge in each go', () => {
    fc.assert(fc.property(anyAnswers, fc.nat(), ({ input: given, edges }, seed) => {
      let current = list(given.order, given.answers.map(answer => [answer.winner, answer.loser]))
      for (let conflict = firstCycle(current), round = 0; conflict; conflict = firstCycle(current), round++) {
        expect(isValidCycle(conflict.cycle, edges.map(([w, l]) => [w, l]))).toBe(true)
        expect(conflict.cycle.every(edge => edge.answers.length > 0)).toBe(true)
        expect(conflict.weakest).toBeGreaterThanOrEqual(1)
        const going = new Set(conflict.cycle[(seed + round) % conflict.cycle.length]!.answers.map(answer => answer.id))
        current = { ...current, log: current.log.filter(entry => !going.has(entry.id)) }
      }
      expect(() => buildKnowledge({ order: current.order, answers: current.log.filter(entry => entry.kind === 'answer'), skips: [] })).not.toThrow()
    }))
  })
})
