import fc from 'fast-check'
import type { CycleEdge, EngineInput } from '../../engine'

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

/** Whether `cycle` is a closed loop of edges that exist (or, without answers, the one being checked). */
export function isValidCycle(cycle: readonly CycleEdge[], edges: Edge[]): boolean {
  const exists = (edge: CycleEdge) => edges.some(([winner, loser]) => item(winner) === edge.winner && item(loser) === edge.loser)
  return cycle.length >= 2
    && cycle.every((edge, step) => edge.loser === cycle[(step + 1) % cycle.length]!.winner)
    && cycle.every(edge => edge.answers.length === 0 || (exists(edge) && edge.answers.every(answer =>
      answer.winner === edge.winner && answer.loser === edge.loser)))
}
