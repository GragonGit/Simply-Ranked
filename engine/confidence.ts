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

/** Confidences this close count as equal, so rounding noise never decides a tie. */
const EPSILON = 1e-9

/**
 * Paths are combined by trying every set of them, so only the strongest go in: as many as a pair
 * LOCAL_DISTANCE places apart in a ranked list can have. For those pairs the result is exact.
 */
const MAX_PATHS = 2 ** (LOCAL_DISTANCE - 1)

export interface LocalPair {
  readonly better: ItemId
  readonly worse: ItemId
  /** Places apart in the ranking, 1 to LOCAL_DISTANCE. */
  readonly distance: number
  /** Answered directly in a duel, Refine or an import. Nobody compared a pair whose answer is inherited. */
  readonly compared: boolean
  /** How well its order is supported, which decides what Refine asks first. */
  readonly confidence: number
}

export interface RankingStrength {
  /** The share of local pairs compared directly, from 0 to 1. */
  readonly strength: number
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

/**
 * How much of a ranked list was checked (docs/DESIGN.md §4.7): the share of local pairs compared
 * directly. Neighbors always are, so the pairs 2 and 3 apart make the difference: comparing them
 * cross-checks the answers between them. Null while the list isn't ranked.
 */
export function rankingStrength(
  input: EngineInput,
  knowledge: Knowledge = buildKnowledge(input),
  analysis: Analysis = analyze(input, knowledge),
): RankingStrength | null {
  if (analysis.status !== 'ranked') return null

  const { graph } = knowledge
  const { chain } = analysis
  const indices = chain.map(id => graph.indexOf.get(id)!)
  const pairs: LocalPair[] = []
  for (let better = 0; better < chain.length; better++) {
    for (let worse = better + 1; worse <= Math.min(better + LOCAL_DISTANCE, chain.length - 1); worse++) {
      const [from, to] = [indices[better]!, indices[worse]!]
      const answers = graph.edges.get(edgeKey(graph, from, to)) ?? []
      pairs.push({
        better: chain[better]!,
        worse: chain[worse]!,
        distance: worse - better,
        compared: answers.some(answer => answer.source !== 'inherited'),
        confidence: relationConfidence(knowledge, from, to),
      })
    }
  }

  return { strength: pairs.filter(pair => pair.compared).length / pairs.length, pairs }
}

/**
 * The next Refine duel (docs/DESIGN.md §4.8): of the local pairs not compared yet and not asked this
 * session, the one whose order is supported least. On a tie, the pair further apart, as its answer
 * checks more, then the higher-ranked one. Null once there is none, or while the list isn't ranked.
 */
export function nextRefineDuel(
  input: EngineInput,
  asked: readonly Pair[],
  ranking: RankingStrength | null = rankingStrength(input),
): Duel | null {
  if (!ranking) return null

  let next: LocalPair | undefined
  for (const pair of candidates(ranking, asked)) {
    const weaker = next === undefined
      || pair.confidence < next.confidence - EPSILON
      || (pair.confidence <= next.confidence + EPSILON && pair.distance > next.distance)
    if (weaker) next = pair
  }
  return next ? { a: next.better, b: next.worse, kind: 'refine' } : null
}

/** How many duels Refine has left in this session, the next one included. 0 while the list isn't ranked. */
export function refineDuelsLeft(
  input: EngineInput,
  asked: readonly Pair[],
  ranking: RankingStrength | null = rankingStrength(input),
): number {
  return ranking ? candidates(ranking, asked).length : 0
}

/** The local pairs Refine may still ask: not compared yet, and not asked in this session. */
function candidates(ranking: RankingStrength, asked: readonly Pair[]): LocalPair[] {
  const done = new Set(asked.map(([a, b]) => pairKey(a, b)))
  return ranking.pairs.filter(pair => !pair.compared && !done.has(pairKey(pair.better, pair.worse)))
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
