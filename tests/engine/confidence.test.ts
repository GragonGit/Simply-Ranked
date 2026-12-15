import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  addItems,
  ANSWER_WEIGHT as D,
  buildKnowledge,
  confidence,
  engineInput,
  LOCAL_DISTANCE,
  nextRefineDuel,
  rankingStrength,
  refineDuelsLeft,
  type Answer,
  type AnswerSource,
  type EngineInput,
  type Pair,
} from '../../engine'
import { input, item, rankedLog, seededRandom, simulate } from './helpers'

const withSources = (order: string[], answers: [string, string, AnswerSource?][]): EngineInput => ({
  order,
  answers: answers.map(([winner, loser, source = 'duel'], index) => ({ id: `answer${index}`, winner, loser, source })),
  skips: [],
})
const of = (list: EngineInput, a: string, b: string) => confidence(buildKnowledge(list), a, b)

/** Neighbors compared once each: a > b > c > … */
const neighbors = (order: string[]) => input(order, order.slice(1).map((loser, index): [string, string] => [order[index]!, loser]))
/** Like `neighbors`, plus every pair up to 3 places apart answered once. */
const allLocal = (order: string[]) => input(order, order.flatMap((better, place) =>
  order.slice(place + 1, place + 1 + LOCAL_DISTANCE).map((worse): [string, string] => [better, worse])))

describe('confidence', () => {
  it('grows with agreeing answers on a pair', () => {
    expect(of(input(['a', 'b'], [['a', 'b']]), 'a', 'b')).toBeCloseTo(D)
    expect(of(input(['a', 'b'], [['a', 'b'], ['a', 'b']]), 'a', 'b')).toBeCloseTo(1 - (1 - D) ** 2)
    expect(of(input(['a', 'b'], [['a', 'b'], ['a', 'b'], ['a', 'b']]), 'a', 'b')).toBeCloseTo(1 - (1 - D) ** 3)
  })

  it('counts inherited answers as certain', () => {
    expect(of(withSources(['a', 'b'], [['a', 'b', 'inherited']]), 'a', 'b')).toBe(1)
    expect(of(withSources(['a', 'b'], [['a', 'b', 'import'], ['a', 'b', 'inherited']]), 'a', 'b')).toBe(1)
  })

  it('decays along a chain of answers, whichever way the pair is asked', () => {
    const chain = neighbors(['a', 'b', 'c', 'd'])

    expect(of(chain, 'a', 'c')).toBeCloseTo(D ** 2)
    expect(of(chain, 'd', 'a')).toBeCloseTo(D ** 3)
  })

  it('is 0 for a pair whose order is unknown', () => {
    expect(of(input(['a', 'b', 'c'], [['a', 'b'], ['a', 'c']]), 'b', 'c')).toBe(0)
  })

  it('adds up paths that share no answer', () => {
    expect(of(input(['a', 'b', 'c'], [['a', 'b'], ['b', 'c'], ['a', 'c']]), 'a', 'c')).toBeCloseTo(1 - (1 - D) * (1 - D ** 2))
  })

  it('takes the best set of paths, not just the strongest path first', () => {
    // a > b > c > d with every neighbor answered twice, and a > c and b > d once. The long path through
    // b and c is the strongest, but the two shorter ones beside it are worth more together.
    const twice = (winner: string, loser: string): [string, string][] => [[winner, loser], [winner, loser]]
    const list = input(['a', 'b', 'c', 'd'], [...twice('a', 'b'), ...twice('b', 'c'), ...twice('c', 'd'), ['a', 'c'], ['b', 'd']])
    const strong = 1 - (1 - D) ** 2
    const longPath = strong ** 3
    const shortPath = strong * D

    expect(longPath).toBeGreaterThan(shortPath)
    expect(of(list, 'a', 'd')).toBeCloseTo(1 - (1 - shortPath) ** 2)
  })

  it('never drops when an answer that fits is added to a ranked list', () => {
    const sources: AnswerSource[] = ['duel', 'refine', 'import', 'inherited']
    const withExtra = rankedLog
      .filter(({ hidden }) => hidden.length >= 2)
      .chain(ranked => fc.tuple(
        fc.constant(ranked),
        fc.nat(ranked.hidden.length - 2).chain(better => fc.tuple(fc.constant(better), fc.integer({ min: better + 1, max: ranked.hidden.length - 1 }))),
        fc.constantFrom(...sources),
      ))

    fc.assert(fc.property(withExtra, ([{ hidden, list }, [better, worse], source]) => {
      const before = engineInput(list)
      const extra: Answer = { id: 'extra', winner: hidden[better]!, loser: hidden[worse]!, source }
      const after = { ...before, answers: [...before.answers, extra] }
      const [old, now] = [rankingStrength(before)!, rankingStrength(after)!]

      now.pairs.forEach((pair, index) => expect(pair.confidence).toBeGreaterThanOrEqual(old.pairs[index]!.confidence - 1e-12))
      expect(now.strength).toBeGreaterThanOrEqual(old.strength - 1e-12)
    }), { numRuns: 500 })
  })
})

describe('rankingStrength', () => {
  it('is null while a list is not ranked', () => {
    expect(rankingStrength(input(['a', 'b']))).toBeNull()
    expect(rankingStrength(input(['a', 'b', 'c'], [['a', 'b']]))).toBeNull()
  })

  it('is the share of pairs up to 3 places apart that were compared directly', () => {
    const ranking = rankingStrength(neighbors(['a', 'b', 'c', 'd', 'e']))!

    expect(ranking.pairs.map(({ better, worse, distance, compared }) => `${better}${worse}${distance}${compared ? '!' : ''}`)).toEqual(
      ['ab1!', 'ac2', 'ad3', 'bc1!', 'bd2', 'be3', 'cd1!', 'ce2', 'de1!'],
    )
    expect(ranking.strength).toBeCloseTo(4 / 9)
    expect(ranking.pairs[1]!.confidence).toBeCloseTo(D ** 2)
  })

  it('is complete once every close pair was compared, for two items right after their duel', () => {
    expect(rankingStrength(input(['a', 'b'], [['a', 'b']]))!.strength).toBe(1)
    expect(rankingStrength(allLocal(['a', 'b', 'c', 'd', 'e', 'f']))!.strength).toBe(1)
  })

  it('doesn\'t count inherited answers, which nobody compared', () => {
    const list = withSources(['a', 'b', 'c'], [['a', 'b'], ['b', 'c', 'inherited'], ['a', 'c', 'import']])

    expect(rankingStrength(list)!.pairs.map(pair => pair.compared)).toEqual([true, true, false])
  })

  it('accepts knowledge and an analysis that are already computed', () => {
    const list = neighbors(['a', 'b', 'c'])

    expect(rankingStrength(list, buildKnowledge(list))).toEqual(rankingStrength(list))
  })
})

describe('nextRefineDuel', () => {
  const five = neighbors(['a', 'b', 'c', 'd', 'e'])

  it('asks the least supported pair not compared yet, the higher-ranked one on a tie', () => {
    expect(nextRefineDuel(five, [])).toEqual({ a: 'a', b: 'd', kind: 'refine' })
  })

  it('never asks a pair twice in one session, in whichever order it was stored', () => {
    expect(nextRefineDuel(five, [['d', 'a']])).toEqual({ a: 'b', b: 'e', kind: 'refine' })
    expect(nextRefineDuel(five, [['a', 'd'], ['b', 'e']])).toEqual({ a: 'a', b: 'c', kind: 'refine' })
  })

  it('takes the pair further apart when two are equally weak', () => {
    // c > d is certain, so a > c (2 apart) and b > e (3 apart) both rest on two answers. a > d was
    // answered directly.
    const list = withSources(['a', 'b', 'c', 'd', 'e'], [['a', 'b'], ['b', 'c'], ['c', 'd', 'inherited'], ['d', 'e'], ['a', 'd']])

    expect(of(list, 'a', 'c')).toBe(of(list, 'b', 'e'))
    expect(nextRefineDuel(list, [])).toEqual({ a: 'b', b: 'e', kind: 'refine' })
  })

  it('asks a pair whose answer is inherited, but none that was compared', () => {
    expect(nextRefineDuel(withSources(['a', 'b'], [['a', 'b', 'inherited']]), [])).toEqual({ a: 'a', b: 'b', kind: 'refine' })
    expect(nextRefineDuel(input(['a', 'b'], [['a', 'b']]), [])).toBeNull()
  })

  it('stops once every pair was compared or asked, and on lists that are not ranked', () => {
    const three = input(['a', 'b', 'c'], [['a', 'b'], ['b', 'c']])

    expect(nextRefineDuel(three, [])).toEqual({ a: 'a', b: 'c', kind: 'refine' })
    expect(nextRefineDuel(three, [['c', 'a']])).toBeNull()
    expect(nextRefineDuel(input(['a', 'b', 'c'], [['a', 'b'], ['b', 'c'], ['a', 'c']]), [])).toBeNull()
    expect(nextRefineDuel(input(['a', 'b', 'c'], [['a', 'b']]), [])).toBeNull()
  })

  it('accepts a ranking strength that is already computed', () => {
    expect(nextRefineDuel(five, [], rankingStrength(five))).toEqual(nextRefineDuel(five, []))
  })
})

describe('refineDuelsLeft', () => {
  const five = neighbors(['a', 'b', 'c', 'd', 'e'])

  it('counts the pairs not compared yet, minus those asked in this session', () => {
    expect(refineDuelsLeft(five, [])).toBe(5)
    expect(refineDuelsLeft(five, [['d', 'a'], ['b', 'e']])).toBe(3)
    expect(refineDuelsLeft(five, [], rankingStrength(five))).toBe(5)
  })

  it('has nothing left once every pair was compared, or while the list is not ranked', () => {
    expect(refineDuelsLeft(allLocal(['a', 'b', 'c', 'd', 'e']), [])).toBe(0)
    expect(refineDuelsLeft(input(['a', 'b', 'c'], [['a', 'b']]), [])).toBe(0)
  })
})

describe('the numbers from DESIGN §4.7', () => {
  const ids = Array.from({ length: 50 }, (_, index) => item(index))
  const runs = Array.from({ length: 20 }, (_, run) => {
    const hidden = addItems([], ids, seededRandom(2 * run + 1))
    const order = addItems([], ids, seededRandom(2 * run + 2))
    return { hidden, order, answers: simulate(hidden, order).answers }
  })
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

  it('starts a fresh ranking at about 72 %, thanks to the extra answers of binary insertion', () => {
    const strengths = runs.map(({ order, answers }) => rankingStrength({ order, answers, skips: [] })!.strength)

    expect(mean(strengths)).toBeGreaterThan(0.69)
    expect(mean(strengths)).toBeLessThan(0.75)
  })

  it('completes with about 0.8 Refine duels per item, asking only close pairs, each once', () => {
    const perItem = runs.map(({ hidden, order, answers }) => {
      const rank = new Map(hidden.map((id, place) => [id, place]))
      const asked: Pair[] = []
      let list: EngineInput = { order, answers, skips: [] }
      for (let duel = nextRefineDuel(list, asked); duel; duel = nextRefineDuel(list, asked)) {
        const [winner, loser] = rank.get(duel.a)! < rank.get(duel.b)! ? [duel.a, duel.b] : [duel.b, duel.a]
        expect(rank.get(loser)! - rank.get(winner)!).toBeLessThanOrEqual(LOCAL_DISTANCE)
        asked.push([duel.a, duel.b])
        list = { ...list, answers: [...list.answers, { id: `refine${asked.length}`, winner, loser, source: 'refine' }] }
      }

      expect(new Set(asked.map(pair => pair.toSorted().join())).size).toBe(asked.length)
      expect(rankingStrength(list)!.strength).toBe(1)
      return asked.length / ids.length
    })

    expect(mean(perItem)).toBeGreaterThan(0.7)
    expect(mean(perItem)).toBeLessThan(0.9)
  })
})
