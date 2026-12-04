import fc from 'fast-check'
import {
  analyze,
  buildKnowledge,
  comparable,
  nextDuel,
  type Answer,
  type AnswerSource,
  type CycleEdge,
  type EngineInput,
  type LogEntry,
  type RankingState,
  type Skip,
} from '../../engine'

export const item = (index: number) => `item${index}`
const range = (size: number) => Array.from({ length: size }, (_, index) => index)

/** An input from readable pairs: `[winner, loser]` for answers, `[a, b]` for skips. */
export function input(order: string[], answers: [string, string][] = [], skips: [string, string][] = []): EngineInput {
  return {
    order,
    answers: answers.map(([winner, loser], index) => ({ id: `answer${index}`, winner, loser, source: 'duel' })),
    skips: skips.map(([a, b], index) => ({ id: `skip${index}`, a, b })),
  }
}

type Edge = [winner: number, loser: number]

/** Random pairs of different items, repeats allowed. */
const pairs = (size: number): fc.Arbitrary<Edge[]> => size < 2
  ? fc.constant([])
  : fc.array(
      fc.tuple(fc.nat(size - 1), fc.nat(size - 2)).map(([a, b]): Edge => [a, b >= a ? b + 1 : b]),
      { maxLength: size * 3 },
    )

const permutation = (size: number) => fc.shuffledSubarray(range(size), { minLength: size, maxLength: size })

export interface Generated {
  size: number
  edges: Edge[]
  input: EngineInput
}

const toInput = (order: number[], edges: Edge[]): EngineInput =>
  input(order.map(item), edges.map(([winner, loser]): [string, string] => [item(winner), item(loser)]))

/** Answers that all agree with a hidden order, so they never form a cycle. Items are shuffled in `order`. */
export const acyclic: fc.Arbitrary<Generated> = fc.integer({ min: 1, max: 24 })
  .chain(size => fc.tuple(fc.constant(size), permutation(size), permutation(size), pairs(size)))
  .map(([size, rank, order, raw]) => {
    const edges = raw.map(([a, b]): Edge => (rank[a]! < rank[b]! ? [a, b] : [b, a]))
    return { size, edges, input: toInput(order, edges) }
  })

/** Like `acyclic`, plus random skips (some on pairs that are known anyway). */
export const acyclicWithSkips: fc.Arbitrary<Generated & { skips: Edge[] }> = acyclic
  .chain(generated => pairs(generated.size).map(skips => ({
    ...generated,
    skips,
    input: {
      ...generated.input,
      skips: skips.map(([a, b], index) => ({ id: `skip${index}`, a: item(a), b: item(b) })),
    },
  })))

/** A hidden order, best first, and answers for each neighboring pair in it, so all of it is known. */
export const fullyKnown = fc.integer({ min: 1, max: 30 })
  .chain(size => fc.tuple(permutation(size), permutation(size)))
  .map(([hidden, order]) => ({
    hidden: hidden.map(item),
    input: toInput(order, hidden.slice(1).map((loser, index): Edge => [hidden[index]!, loser])),
  }))

/** Answers in any direction, so they may contradict each other and form cycles. */
export const anyAnswers: fc.Arbitrary<Generated> = fc.integer({ min: 1, max: 16 })
  .chain(size => fc.tuple(fc.constant(size), pairs(size)))
  .map(([size, edges]) => ({ size, edges, input: toInput(range(size), edges) }))

/**
 * Reference by Floyd–Warshall: `distance[a][b]` is the fewest answers leading from a to b, Infinity if
 * none. `distance[a][a]` is the length of the shortest cycle through a.
 */
export function naiveDistances(size: number, edges: Edge[]): number[][] {
  const distance = range(size).map(() => range(size).map(() => Infinity))
  for (const [winner, loser] of edges) distance[winner]![loser] = 1
  for (const via of range(size)) {
    for (const from of range(size)) {
      for (const to of range(size)) {
        const through = distance[from]![via]! + distance[via]![to]!
        if (through < distance[from]![to]!) distance[from]![to] = through
      }
    }
  }
  return distance
}

/**
 * Plays a user who knows the hidden order (best first) and ranks a list to the end. `skips` says, duel by
 * duel, whether to skip it; once it runs out, every duel gets answered. Fails right away if the scheduler
 * asks a known pair, re-asks while an item still has an unskipped candidate, or never finishes.
 */
export function simulate(hidden: readonly string[], order: readonly string[], skips: readonly boolean[] = []) {
  const rank = new Map(hidden.map((id, index) => [id, index]))
  // Every answer settles an unknown pair for good, so this many duels is the most there can be.
  const limit = (hidden.length * (hidden.length - 1)) / 2 + skips.length
  let answers: Answer[] = []
  let skipLog: Skip[] = []
  let duels = 0
  let reasks = 0

  for (;;) {
    const input: EngineInput = { order, answers, skips: skipLog }
    const knowledge = buildKnowledge(input)
    const analysis = analyze(input, knowledge)
    const duel = nextDuel(input, analysis)
    if (!duel) return { analysis, answers, duels, answered: answers.length, reasks }

    if (comparable(knowledge, duel.a, duel.b)) throw new Error(`Asked a known pair: ${duel.a} vs ${duel.b}`)
    if (duel.kind === 'reask') {
      if (!analysis.unplaced.every(({ parked }) => parked)) throw new Error('Re-asked while an item could still be placed')
      reasks++
    }
    else if (duel.a !== analysis.unplaced.find(({ parked }) => !parked)?.id) {
      throw new Error(`Skipped ahead to ${duel.a}`)
    }
    if (++duels > limit) throw new Error('The scheduler did not finish')

    const samePair = (skip: Skip) => (skip.a === duel.a && skip.b === duel.b) || (skip.a === duel.b && skip.b === duel.a)
    if (skips[duels - 1]) {
      // As the store will do: skipping a pair again moves it to the back.
      skipLog = [...skipLog.filter(skip => !samePair(skip)), { id: `skip${duels}`, a: duel.a, b: duel.b }]
    }
    else {
      const [winner, loser] = rank.get(duel.a)! < rank.get(duel.b)! ? [duel.a, duel.b] : [duel.b, duel.a]
      answers = [...answers, { id: `answer${duels}`, winner, loser, source: 'duel' }]
      skipLog = skipLog.filter(skip => !samePair(skip))
    }
  }
}

/** A ranking state from readable entries: `['a', 'b']` is "a beat b", `{ skip: ['a', 'b'] }` a skip. */
export function stateOf(
  order: readonly string[],
  entries: ([string, string] | [string, string, AnswerSource] | { skip: [string, string] })[] = [],
  extra: Partial<RankingState> = {},
): RankingState {
  const log = entries.map((entry, index): LogEntry => Array.isArray(entry)
    ? { kind: 'answer', id: `answer${index}`, winner: entry[0], loser: entry[1], source: entry[2] ?? 'duel', at: index }
    : { kind: 'skip', id: `skip${index}`, a: entry.skip[0], b: entry.skip[1], at: index })
  return { order, log, refine: null, previousRanking: null, ...extra }
}

/** A seeded random number generator (mulberry32), so shuffles are the same on every run. */
export function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6D2B79F5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Whether `cycle` is a closed loop of edges that exist (or, without answers, the one being checked). */
export function isValidCycle(cycle: readonly CycleEdge[], edges: Edge[]): boolean {
  const exists = (edge: CycleEdge) => edges.some(([winner, loser]) => item(winner) === edge.winner && item(loser) === edge.loser)
  return cycle.length >= 2
    && cycle.every((edge, step) => edge.loser === cycle[(step + 1) % cycle.length]!.winner)
    && cycle.every(edge => edge.answers.length === 0 || (exists(edge) && edge.answers.every(answer =>
      answer.winner === edge.winner && answer.loser === edge.loser)))
}
