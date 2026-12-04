import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  analyze,
  assessRanking,
  buildKnowledge,
  checkAnswer,
  confidence,
  newRankingState,
  nextRefineDuel,
  REFINE_TARGET,
  type Answer,
  type AnswerSource,
  type CycleError,
  type EngineInput,
} from '../../engine'
import { edgeWeight } from '../../engine/confidence'
import { item, seeded, simulate } from './helpers'

/** An input from `[winner, loser]` or `[winner, loser, source]`, in that order. */
function list(order: string[], answers: ([string, string] | [string, string, AnswerSource])[]): EngineInput {
  return {
    order,
    answers: answers.map(([winner, loser, source], index) => ({ id: `answer${index}`, winner, loser, source: source ?? 'duel' })),
    skips: [],
  }
}

const sureOf = (input: EngineInput, a: string, b: string) => confidence(buildKnowledge(input), a, b)
const assess = (input: EngineInput) => {
  const knowledge = buildKnowledge(input)
  return assessRanking(knowledge, analyze(input, knowledge))
}
const neighbors = (order: string[]) => order.slice(1).map((loser, index): [string, string] => [order[index]!, loser])
const ids = (size: number) => Array.from({ length: size }, (_, index) => item(index))

/** Ranks a list with the simulated user, then refines it truthfully until Refine stops. */
function rankAndRefine(size: number, seed: number) {
  const hidden = newRankingState(ids(size), seeded(seed)).order
  const order = newRankingState(ids(size), seeded(seed + 1000)).order
  const rank = new Map(hidden.map((id, index) => [id, index]))
  let answers: Answer[] = [...simulate(hidden, order).answers]
  const asked: [string, string][] = []
  const state = () => {
    const input: EngineInput = { order, answers, skips: [] }
    const knowledge = buildKnowledge(input)
    return { knowledge, analysis: analyze(input, knowledge) }
  }

  const fresh = state()
  const freshStrength = assessRanking(fresh.knowledge, fresh.analysis)!.strength
  let current = fresh
  for (let duel = nextRefineDuel(current.knowledge, current.analysis, asked); duel; duel = nextRefineDuel(current.knowledge, current.analysis, asked)) {
    expect(asked.some(([a, b]) => (a === duel!.a && b === duel!.b) || (a === duel!.b && b === duel!.a))).toBe(false)
    asked.push([duel.a, duel.b])
    const [winner, loser] = rank.get(duel.a)! < rank.get(duel.b)! ? [duel.a, duel.b] : [duel.b, duel.a]
    answers = [...answers, { id: `refine${asked.length}`, winner, loser, source: 'refine' }]
    current = state()
  }

  return { freshStrength, finalStrength: assessRanking(current.knowledge, current.analysis)!.strength, refineDuels: asked.length }
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

describe('edge weight', () => {
  it('grows with agreeing answers and is certain when inherited', () => {
    expect(edgeWeight([{ id: '1', winner: 'a', loser: 'b', source: 'duel' }])).toBeCloseTo(0.9)
    expect(edgeWeight([
      { id: '1', winner: 'a', loser: 'b', source: 'duel' },
      { id: '2', winner: 'a', loser: 'b', source: 'refine' },
    ])).toBeCloseTo(0.99)
    expect(edgeWeight([
      { id: '1', winner: 'a', loser: 'b', source: 'duel' },
      { id: '2', winner: 'a', loser: 'b', source: 'inherited' },
    ])).toBe(1)
  })
})

describe('confidence', () => {
  const chain = list(['a', 'b', 'c', 'd', 'e'], neighbors(['a', 'b', 'c', 'd', 'e']))

  it('decays along a path: 0.9, 0.81, 0.729', () => {
    expect(sureOf(chain, 'a', 'b')).toBeCloseTo(0.9)
    expect(sureOf(chain, 'a', 'c')).toBeCloseTo(0.81)
    expect(sureOf(chain, 'a', 'd')).toBeCloseTo(0.729)
  })

  it('counts nothing beyond three answers or against the order', () => {
    expect(sureOf(chain, 'a', 'e')).toBe(0)
    expect(sureOf(chain, 'b', 'a')).toBe(0)
  })

  it('combines independent paths as a noisy-OR', () => {
    expect(sureOf(list(['a', 'b', 'c'], [['a', 'b'], ['b', 'c'], ['a', 'c']]), 'a', 'c')).toBeCloseTo(1 - 0.1 * 0.19)
  })

  it('counts an answer only once when two paths share it', () => {
    // a > b > c and a > b > x > c both need a > b, so only the stronger one counts.
    const shared = list(['a', 'b', 'c', 'x'], [['a', 'b'], ['b', 'c'], ['b', 'x'], ['x', 'c']])

    expect(sureOf(shared, 'a', 'c')).toBeCloseTo(0.81)
  })

  it('takes the best combination of paths, not just the strongest path first', () => {
    // i > j > k > l is the strongest single path (0.99³), but it blocks i > j > l and i > k > l,
    // which together are stronger (1 − 0.109²).
    const twice = (a: string, b: string): [string, string][] => [[a, b], [a, b]]
    const input = list(['i', 'j', 'k', 'l'], [...twice('i', 'j'), ...twice('j', 'k'), ...twice('k', 'l'), ['j', 'l'], ['i', 'k']])

    expect(sureOf(input, 'i', 'l')).toBeCloseTo(1 - 0.109 ** 2, 6)
  })

  it('still copes with a dense graph, path by path', () => {
    const middles = ['x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8', 'x9']
    const answers: [string, string][] = [...middles.flatMap((x): [string, string][] => [['a', x], [x, 'b']]), ['x1', 'x2']]
    const dense = list(['a', 'b', ...middles], answers)

    // Nine separate paths of 0.81; the longer a > x1 > x2 > b reuses answers and adds nothing.
    expect(sureOf(dense, 'a', 'b')).toBeCloseTo(1 - 0.19 ** 9, 9)
  })

  it('counts an inherited answer as certain', () => {
    expect(sureOf(list(['a', 'b'], [['a', 'b', 'inherited']]), 'a', 'b')).toBe(1)
  })
})

describe('assessRanking', () => {
  it('only rates ranked lists', () => {
    expect(assess(list(['a', 'b', 'c'], [['a', 'b']]))).toBeNull()
  })

  it('averages the local pairs and rates each item', () => {
    const assessment = assess(list(['a', 'b', 'c', 'd'], neighbors(['a', 'b', 'c', 'd'])))!

    expect(assessment.pairs.map(({ better, worse, distance }) => `${better}${worse}${distance}`))
      .toEqual(['ab1', 'ac2', 'ad3', 'bc1', 'bd2', 'cd1'])
    expect(assessment.strength).toBeCloseTo((3 * 0.9 + 2 * 0.81 + 0.729) / 6)
    expect(assessment.items.get('a')).toEqual({ confidence: expect.closeTo((0.9 + 0.81 + 0.729) / 3), level: 'low' })
    expect(assessment.items.get('b')).toEqual({ confidence: expect.closeTo((0.9 + 0.9 + 0.81) / 3), level: 'medium' })
  })

  it('calls an item high once its local pairs are sure', () => {
    const twice = neighbors(['a', 'b']).flatMap(pair => [pair, pair])

    expect(assess(list(['a', 'b'], twice))!.items.get('a')?.level).toBe('high')
  })

  it('puts a list with only neighbor answers at about 81 %, as DESIGN §4.7 works out', () => {
    const order = ids(200)

    expect(assess(list(order, neighbors(order)))!.strength).toBeCloseTo((199 * 0.9 + 198 * 0.81 + 197 * 0.729) / 594, 9)
    expect(assess(list(order, neighbors(order)))!.strength).toBeCloseTo(0.813, 2)
  })

  it('reaches about 96 % when every pair up to 3 places apart is answered directly', () => {
    const order = ids(200)
    const all: [string, string][] = order.flatMap((better, index) =>
      [1, 2, 3].filter(distance => index + distance < order.length).map((distance): [string, string] => [better, order[index + distance]!]))

    expect(assess(list(order, all))!.strength).toBeCloseTo(0.959, 2)
  })

  it('rates each local pair exactly as the general path search does', () => {
    fc.assert(fc.property(fc.integer({ min: 2, max: 25 }), fc.integer({ min: 1, max: 1000 }), fc.array(fc.boolean(), { maxLength: 40 }), (size, seed, skips) => {
      const hidden = newRankingState(ids(size), seeded(seed)).order
      const answers = simulate(hidden, ids(size), skips).answers
      const input: EngineInput = { order: ids(size), answers, skips: [] }
      const knowledge = buildKnowledge(input)

      for (const pair of assessRanking(knowledge, analyze(input, knowledge))!.pairs) {
        expect(pair.confidence).toBeCloseTo(confidence(knowledge, pair.better, pair.worse), 12)
      }
    }), { numRuns: 300 })
  })

  it('never gets less sure when a fitting answer is added', () => {
    const rankedWithExtra = fc.integer({ min: 2, max: 20 }).chain(size => fc.tuple(
      fc.constant(size),
      fc.integer({ min: 1, max: 1000 }),
      fc.nat(size - 1),
      fc.nat(size - 1),
      fc.constantFrom<AnswerSource>('duel', 'refine', 'inherited'),
    ))

    fc.assert(fc.property(rankedWithExtra, ([size, seed, x, y, source]) => {
      if (x === y) return
      const hidden = newRankingState(ids(size), seeded(seed)).order
      const answers = simulate(hidden, ids(size)).answers
      const [winner, loser] = [hidden[Math.min(x, y)]!, hidden[Math.max(x, y)]!]

      const before = assess({ order: ids(size), answers, skips: [] })!
      const after = assess({ order: ids(size), answers: [...answers, { id: 'extra', winner, loser, source }], skips: [] })!

      before.pairs.forEach((pair, index) => expect(after.pairs[index]!.confidence).toBeGreaterThanOrEqual(pair.confidence - 1e-12))
    }), { numRuns: 300 })
  })
})

describe('Refine', () => {
  const minimal = (size: number) => {
    const order = ids(size)
    const input = list(order, neighbors(order))
    const knowledge = buildKnowledge(input)
    return { knowledge, analysis: analyze(input, knowledge) }
  }

  it('has nothing to ask on a list that is not ranked, or already sure enough', () => {
    const unranked = list(['a', 'b', 'c'], [['a', 'b']])
    const sure = list(['a', 'b'], [['a', 'b'], ['a', 'b']])

    expect(nextRefineDuel(buildKnowledge(unranked), analyze(unranked), [])).toBeNull()
    expect(nextRefineDuel(buildKnowledge(sure), analyze(sure), [])).toBeNull()
  })

  it('asks the least sure pair first, the one further apart on a tie, then the better-ranked one', () => {
    const { knowledge, analysis } = minimal(6)
    const [a, b, c, d, e, f] = ids(6)

    expect(nextRefineDuel(knowledge, analysis, [])).toEqual({ a, b: d, kind: 'refine' })
    expect(nextRefineDuel(knowledge, analysis, [[d!, a!]])).toEqual({ a: b, b: e, kind: 'refine' })
    expect(nextRefineDuel(knowledge, analysis, [[a!, d!], [b!, e!], [c!, f!]])).toEqual({ a, b: c, kind: 'refine' })
  })

  it('stops when every pair was asked in the session', () => {
    const { knowledge, analysis } = minimal(3)
    const [a, b, c] = ids(3)

    expect(nextRefineDuel(knowledge, analysis, [[a!, b!], [a!, c!], [b!, c!]])).toBeNull()
  })

  // Measured on fixed lists, so the numbers can't flake. DESIGN §4.7 explains why these beat the
  // neighbor-only estimates: binary search leaves extra direct answers between nearby items.
  it('finds a fresh ranking at about 91 % strength', () => {
    const strengths = Array.from({ length: 20 }, (_, seed) => rankAndRefine(40, seed + 1).freshStrength)

    expect(Math.min(...strengths)).toBeGreaterThan(0.85)
    expect(mean(strengths)).toBeGreaterThan(0.89)
    expect(mean(strengths)).toBeLessThan(0.94)
  })

  it('reaches the target with about half a Refine duel per item, never asking a pair twice', () => {
    const runs = Array.from({ length: 20 }, (_, seed) => rankAndRefine(40, seed + 1))

    runs.forEach(run => expect(run.finalStrength).toBeGreaterThanOrEqual(REFINE_TARGET - 1e-9))
    expect(mean(runs.map(run => run.refineDuels / 40))).toBeGreaterThan(0.3)
    expect(mean(runs.map(run => run.refineDuels / 40))).toBeLessThan(0.8)
  })
})

describe('the suggested drop in a conflict', () => {
  it('picks the oldest answer when all are equally sure', () => {
    const check = checkAnswer(buildKnowledge(list(['a', 'b', 'c'], [['a', 'b'], ['b', 'c']])), 'c', 'a')

    expect(check.ok).toBe(false)
    if (!check.ok) expect(check.suggestedDrop.answers.map(answer => answer.id)).toEqual(['answer0'])
  })

  it('spares a relation that is backed twice', () => {
    const check = checkAnswer(buildKnowledge(list(['a', 'b', 'c'], [['a', 'b'], ['b', 'c'], ['a', 'b']])), 'c', 'a')

    if (!check.ok) expect(check.suggestedDrop.answers.map(answer => answer.id)).toEqual(['answer1'])
  })

  it('suggests the new answer when everything it contradicts is surer', () => {
    const check = checkAnswer(buildKnowledge(list(['a', 'b', 'c'], [['a', 'b'], ['a', 'b'], ['b', 'c'], ['b', 'c']])), 'c', 'a')

    if (!check.ok) expect(check.suggestedDrop).toEqual({ winner: 'c', loser: 'a', answers: [] })
  })

  it('comes with cycles found in stored answers too', () => {
    try {
      buildKnowledge(list(['a', 'b', 'c'], [['a', 'b'], ['b', 'c'], ['c', 'a'], ['a', 'b']]))
      expect.unreachable()
    }
    catch (error) {
      expect((error as CycleError).suggestedDrop.answers.map(answer => answer.id)).toEqual(['answer1'])
    }
  })
})
