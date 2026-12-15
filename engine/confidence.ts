import { analyze, type Analysis } from './analysis'
import { edgeKey, indexOfItem } from './graph'
import { buildKnowledge, type Knowledge } from './knowledge'
import { pairKey, type Pair } from './pairs'
import type { Duel } from './scheduler'
import type { Answer, CycleEdge, EngineInput, ItemId } from './types'

// Confidence is a quality layer on top of the order and never changes it (docs/DESIGN.md §4.7).
// Changes to these parameters go into docs/ALGORITHM.md with the reason.

/** How much one answer from a duel, Refine or an import supports its relation (D). */
export const ANSWER_WEIGHT = 0.8
/** Inherited answers stand for an order the deleted item had already settled. */
export const INHERITED_WEIGHT = 1
/** Pairs up to this many places apart make up the ranking strength, and Refine asks them. */
export const LOCAL_DISTANCE = 3
/** The item indicator: high from `high`, medium from `medium`, low below. */
export const LEVELS = { high: 0.95, medium: 0.85 } as const
/** Refine stops once the ranking strength reaches this. */
export const REFINE_TARGET = 0.95

/** Confidences this close count as equal, so rounding noise never decides a tie or a threshold. */
const EPSILON = 1e-9

/**
 * Paths are combined by trying every set of them, so only the strongest go in: as many as a pair
 * LOCAL_DISTANCE places apart in a ranked list can have. For those pairs the result is exact.
 */
const MAX_PATHS = 2 ** (LOCAL_DISTANCE - 1)

export type ConfidenceLevel = 'high' | 'medium' | 'low'

export interface LocalPair {
  readonly better: ItemId
  readonly worse: ItemId
  /** Places apart in the ranking, 1 to LOCAL_DISTANCE. */
  readonly distance: number
  readonly confidence: number
}

export interface RankingConfidence {
  /** The mean confidence of the local pairs. */
  readonly strength: number
  /** Per item, the mean confidence of its local pairs: what the indicator shows. */
  readonly items: ReadonlyMap<ItemId, number>
  /** Every pair up to LOCAL_DISTANCE places apart, by the better item's place, then by distance. */
  readonly pairs: readonly LocalPair[]
}

/**
 * How well the order of `a` and `b` is supported, either way round, from 0 to 1. Only routes of up to
 * LOCAL_DISTANCE answers count, so a pair further apart can get 0 although its order is known.
 */
export function confidence(knowledge: Knowledge, a: ItemId, b: ItemId): number {
  const first = indexOfItem(knowledge.graph, a)
  const second = indexOfItem(knowledge.graph, b)
  if (knowledge.reach.has(first, second)) return relationConfidence(knowledge, first, second)
  if (knowledge.reach.has(second, first)) return relationConfidence(knowledge, second, first)
  return 0
}

/** Confidence across a ranked list (docs/DESIGN.md §4.7), or null while it isn't ranked. */
export function rankingConfidence(
  input: EngineInput,
  knowledge: Knowledge = buildKnowledge(input),
  analysis: Analysis = analyze(input, knowledge),
): RankingConfidence | null {
  if (analysis.status !== 'ranked') return null

  const { chain } = analysis
  const indices = chain.map(id => knowledge.graph.indexOf.get(id)!)
  const pairs: LocalPair[] = []
  const totals = chain.map(() => ({ sum: 0, count: 0 }))
  for (let better = 0; better < chain.length; better++) {
    for (let worse = better + 1; worse <= Math.min(better + LOCAL_DISTANCE, chain.length - 1); worse++) {
      const value = relationConfidence(knowledge, indices[better]!, indices[worse]!)
      pairs.push({ better: chain[better]!, worse: chain[worse]!, distance: worse - better, confidence: value })
      for (const total of [totals[better]!, totals[worse]!]) {
        total.sum += value
        total.count++
      }
    }
  }

  return {
    strength: pairs.reduce((sum, pair) => sum + pair.confidence, 0) / pairs.length,
    items: new Map(chain.map((id, place) => [id, totals[place]!.sum / totals[place]!.count])),
    pairs,
  }
}

/**
 * A confidence as the app shows it (docs/DESIGN.md §4.7): measured against REFINE_TARGET, since confidence
 * never quite reaches 1. Exactly 1 once the target is reached, as Refine counts it.
 */
export const towardTarget = (value: number): number => (value >= REFINE_TARGET - EPSILON ? 1 : value / REFINE_TARGET)

export const confidenceLevel = (value: number): ConfidenceLevel =>
  value >= LEVELS.high - EPSILON ? 'high' : value >= LEVELS.medium - EPSILON ? 'medium' : 'low'

/**
 * The next Refine duel (docs/DESIGN.md §4.8): the weakest local pair not asked this session. On a tie,
 * the pair further apart, as its answer tells more, then the higher-ranked one. Null once the strength
 * reaches REFINE_TARGET, when every local pair was asked, or while the list isn't ranked.
 */
export function nextRefineDuel(
  input: EngineInput,
  asked: readonly Pair[],
  ranking: RankingConfidence | null = rankingConfidence(input),
): Duel | null {
  if (!ranking || ranking.strength >= REFINE_TARGET - EPSILON) return null

  const done = new Set(asked.map(([a, b]) => pairKey(a, b)))
  let next: LocalPair | undefined
  for (const pair of ranking.pairs) {
    if (done.has(pairKey(pair.better, pair.worse))) continue
    const weaker = next === undefined
      || pair.confidence < next.confidence - EPSILON
      || (pair.confidence <= next.confidence + EPSILON && pair.distance > next.distance)
    if (weaker) next = pair
  }
  return next ? { a: next.better, b: next.worse, kind: 'refine' } : null
}

/**
 * The stored answer to suggest dropping from a cycle (docs/DESIGN.md §4.6): the edge whose relation is
 * weakest, the one answered first on a tie. An index into `cycle`, whose first edge is the new answer.
 */
export function weakestEdge(knowledge: Knowledge, cycle: readonly CycleEdge[]): number {
  const firstAnswered = (edge: CycleEdge) => knowledge.graph.answers.indexOf(edge.answers[0]!)
  let weakest = 1
  let lowest = Infinity
  for (let index = 1; index < cycle.length; index++) {
    const value = confidence(knowledge, cycle[index]!.winner, cycle[index]!.loser)
    const weaker = value < lowest - EPSILON
      || (value <= lowest + EPSILON && firstAnswered(cycle[index]!) < firstAnswered(cycle[weakest]!))
    if (weaker) {
      weakest = index
      lowest = value
    }
  }
  return weakest
}

interface Path {
  readonly confidence: number
  /** The `edgeKey`s it runs along. */
  readonly edges: readonly number[]
}

/** `from` is known to be better than `to`: noisy-OR over the best set of supporting paths that share no edge. */
function relationConfidence(knowledge: Knowledge, from: number, to: number): number {
  const paths = supportingPaths(knowledge, from, to)
    .toSorted((p, q) => q.confidence - p.confidence)
    .slice(0, MAX_PATHS)
  const clashes = paths.map(path => paths.reduce(
    (mask, other, index) => (other !== path && other.edges.some(edge => path.edges.includes(edge)) ? mask | (1 << index) : mask),
    0,
  ))

  // Taking the strongest path first could block two weaker ones that are worth more together, and then
  // an extra answer could lower the result. Trying every set keeps confidence from ever dropping.
  let best = 0
  for (let set = 1; set < 1 << paths.length; set++) {
    let miss = 1
    let disjoint = true
    paths.forEach((path, index) => {
      if (!(set & (1 << index))) return
      if (clashes[index]! & set) disjoint = false
      miss *= 1 - path.confidence
    })
    if (disjoint) best = Math.max(best, 1 - miss)
  }
  return best
}

/**
 * Every chain of up to LOCAL_DISTANCE answers from `from` down to `to`, with its confidence: the
 * product of its edge weights. In a ranked list these are all paths between items that close.
 */
function supportingPaths({ graph, reach }: Knowledge, from: number, to: number): Path[] {
  const paths: Path[] = []
  const walk = (node: number, confidence: number, edges: readonly number[]) => {
    const canGoOn = edges.length + 1 < LOCAL_DISTANCE
    for (const next of graph.children[node]!) {
      if (next !== to && !(canGoOn && reach.has(next, to))) continue
      const key = edgeKey(graph, node, next)
      const step = confidence * edgeWeight(graph.edges.get(key)!)
      if (next === to) paths.push({ confidence: step, edges: [...edges, key] })
      else walk(next, step, [...edges, key])
    }
  }
  walk(from, 1, [])
  return paths
}

/** `1 − (1 − D)^k` for k agreeing answers. An inherited one makes it 1. */
const edgeWeight = (answers: readonly Answer[]) =>
  1 - answers.reduce((miss, answer) => miss * (1 - (answer.source === 'inherited' ? INHERITED_WEIGHT : ANSWER_WEIGHT)), 1)
