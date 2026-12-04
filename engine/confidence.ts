import type { Analysis } from './analysis'
import { edgeKey, indexOfItem, type AnswerGraph } from './graph'
import type { Knowledge } from './knowledge'
import { pairKey } from './pairs'
import type { Duel } from './scheduler'
import type { Answer, CycleEdge, ItemId } from './types'

// Confidence is a quality layer on top of the order and never changes it (docs/DESIGN.md §4.7). It drives
// the ranking strength, the per-item indicator, Refine and the suggested drop in a conflict.
// The parameters below may be tuned; changes are recorded in docs/ALGORITHM.md.

/** How sure one duel, Refine or import answer is. */
export const ANSWER_WEIGHT = 0.9
/** An inherited answer (from deleting an item on a ranked list) carries an order that was already settled. */
export const INHERITED_WEIGHT = 1
/** Local pairs are at most this many places apart, and support counts along paths of at most this many answers. */
export const LOCAL_DISTANCE = 3
/** The per-item indicator: high from 0.95, medium from 0.85, low below. */
export const CONFIDENCE_LEVELS = { high: 0.95, medium: 0.85 } as const
/** Refine stops once the ranking strength reaches this. */
export const REFINE_TARGET = 0.95

export type ConfidenceLevel = 'high' | 'medium' | 'low'

/** Two pair confidences closer than this count as equal, so float noise can't decide a tie. */
const TIE = 1e-9

/** How sure an edge is: 1 − (1 − D)^k for k agreeing answers, or certain if one of them is inherited. */
export function edgeWeight(answers: readonly Answer[]): number {
  return answers.some(answer => answer.source === 'inherited') ? INHERITED_WEIGHT : 1 - (1 - ANSWER_WEIGHT) ** answers.length
}

interface Path {
  readonly edges: readonly number[]
  readonly confidence: number
}

/** Up to this many paths, every combination is tried. Each local pair on a ranked list has at most 4. */
const EXACT_PATHS = 8

/**
 * How sure it is that `from` beats `to` (indices). Each path of at most LOCAL_DISTANCE answers supports it
 * with the product of its edge weights. The best set of paths that share no edge is combined as a
 * noisy-OR: 1 − Π(1 − path). 0 if no path is that short.
 */
export function relationConfidence(graph: AnswerGraph, from: number, to: number): number {
  const paths: Path[] = []

  const walk = (nodes: number[]) => {
    const last = nodes.at(-1)!
    if (graph.edges.has(edgeKey(graph, last, to))) paths.push(pathAlong(graph, [...nodes, to]))
    if (nodes.length === LOCAL_DISTANCE) return
    for (const child of graph.children[last]!) {
      if (child !== to && !nodes.includes(child)) walk([...nodes, child])
    }
  }
  walk([from])

  return paths.length <= EXACT_PATHS ? bestCombination(paths) : greedyCombination(paths)
}

/**
 * The same for a pair on a ranked list, given by chain positions, and much faster: every path runs
 * through items ranked between the two, in order. With at most 2 of them that is 4 routes to check,
 * where the general search would explore every answer of a busy item.
 */
function rankedConfidence(graph: AnswerGraph, chain: readonly number[], from: number, to: number): number {
  const inner = to - from - 1
  const paths: Path[] = []

  // Each subset of the items in between, kept in ranking order, is one possible route.
  for (let subset = 0; subset < 1 << inner; subset++) {
    const edges: number[] = []
    let confidence = 1
    let previous = chain[from]!
    for (let step = 0; step <= inner; step++) {
      if (step < inner && !(subset & (1 << step))) continue
      const next = chain[step < inner ? from + 1 + step : to]!
      const key = edgeKey(graph, previous, next)
      const answers = graph.edges.get(key)
      if (!answers) {
        confidence = 0
        break
      }
      edges.push(key)
      confidence *= edgeWeight(answers)
      previous = next
    }
    if (confidence > 0) paths.push({ edges, confidence })
  }
  return bestCombination(paths)
}

/** The path along a route of item indices whose every step is an edge. */
function pathAlong(graph: AnswerGraph, route: readonly number[]): Path {
  const edges = route.slice(1).map((loser, step) => edgeKey(graph, route[step]!, loser))
  return { edges, confidence: edges.reduce((product, edge) => product * edgeWeight(graph.edges.get(edge)!), 1) }
}

/** Noisy-OR of the paths in `chosen`, or null if two of them share an edge. */
function combine(chosen: readonly Path[]): number | null {
  const used = new Set<number>()
  let doubt = 1
  for (const path of chosen) {
    for (const edge of path.edges) {
      if (used.has(edge)) return null
      used.add(edge)
    }
    doubt *= 1 - path.confidence
  }
  return 1 - doubt
}

/**
 * The strongest combination of edge-disjoint paths, trying every subset. Being the maximum, it can only
 * grow when an answer is added: every earlier combination is still there, at least as strong.
 */
function bestCombination(paths: readonly Path[]): number {
  if (paths.length === 1) return paths[0]!.confidence
  let best = 0
  const used: number[] = []
  for (let subset = 1; subset < 1 << paths.length; subset++) {
    used.length = 0
    let doubt = 1
    let disjoint = true
    for (let index = 0; index < paths.length && disjoint; index++) {
      if (!(subset & (1 << index))) continue
      const path = paths[index]!
      disjoint = path.edges.every(edge => !used.includes(edge))
      used.push(...path.edges)
      doubt *= 1 - path.confidence
    }
    if (disjoint && 1 - doubt > best) best = 1 - doubt
  }
  return best
}

/** For dense graphs only: the strongest path first, then each next one that reuses no edge. */
function greedyCombination(paths: readonly Path[]): number {
  const chosen: Path[] = []
  for (const path of [...paths].sort((p, q) => q.confidence - p.confidence)) {
    if (combine([...chosen, path]) !== null) chosen.push(path)
  }
  return combine(chosen)!
}

/** How sure it is that `a` beats `b`. Exact for pairs up to LOCAL_DISTANCE places apart on a ranked list. */
export function confidence(knowledge: Knowledge, a: ItemId, b: ItemId): number {
  return relationConfidence(knowledge.graph, indexOfItem(knowledge.graph, a), indexOfItem(knowledge.graph, b))
}

export interface LocalPair {
  readonly better: ItemId
  readonly worse: ItemId
  /** Places apart in the ranking, 1 to LOCAL_DISTANCE. */
  readonly distance: number
  readonly confidence: number
}

export interface ItemConfidence {
  /** Mean confidence of the item's local pairs. */
  readonly confidence: number
  readonly level: ConfidenceLevel
}

export interface RankingAssessment {
  /** Mean confidence of all local pairs, from 0 to 1. */
  readonly strength: number
  /** Every local pair, best-ranked first, then by distance. */
  readonly pairs: readonly LocalPair[]
  readonly items: ReadonlyMap<ItemId, ItemConfidence>
}

/**
 * How sure the ranking is (docs/DESIGN.md §4.7), or null if the list isn't ranked. Only local pairs
 * count: on a ranked list every path between two items runs through the items ranked between them,
 * so for pairs up to LOCAL_DISTANCE places apart the paths found are all there are.
 */
export function assessRanking(knowledge: Knowledge, analysis: Analysis): RankingAssessment | null {
  if (analysis.status !== 'ranked') return null
  const { graph } = knowledge
  const { chain } = analysis
  const indices = chain.map(id => indexOfItem(graph, id))

  const pairs: LocalPair[] = []
  const sums = chain.map(() => 0)
  const counts = chain.map(() => 0)
  for (let position = 0; position < chain.length; position++) {
    for (let distance = 1; distance <= LOCAL_DISTANCE && position + distance < chain.length; distance++) {
      const value = rankedConfidence(graph, indices, position, position + distance)
      pairs.push({ better: chain[position]!, worse: chain[position + distance]!, distance, confidence: value })
      for (const end of [position, position + distance]) {
        sums[end] = sums[end]! + value
        counts[end] = counts[end]! + 1
      }
    }
  }

  const items = new Map(chain.map((id, position) => {
    const mean = sums[position]! / counts[position]!
    return [id, { confidence: mean, level: levelOf(mean) }] as const
  }))

  return { strength: pairs.reduce((sum, pair) => sum + pair.confidence, 0) / pairs.length, pairs, items }
}

const levelOf = (value: number): ConfidenceLevel =>
  value >= CONFIDENCE_LEVELS.high - TIE ? 'high' : value >= CONFIDENCE_LEVELS.medium - TIE ? 'medium' : 'low'

/**
 * The next Refine duel on a ranked list (docs/DESIGN.md §4.8): the local pair with the lowest confidence
 * that wasn't asked in this session yet. Ties go to the pair further apart (more informative), then to
 * the better-ranked one. Null once the strength reaches REFINE_TARGET or every local pair was asked.
 */
export function nextRefineDuel(knowledge: Knowledge, analysis: Analysis, asked: readonly (readonly [ItemId, ItemId])[]): Duel | null {
  const assessment = assessRanking(knowledge, analysis)
  if (!assessment || assessment.strength >= REFINE_TARGET - TIE) return null

  const done = new Set(asked.map(([a, b]) => pairKey(a, b)))
  let pick: LocalPair | null = null
  for (const pair of assessment.pairs) {
    if (done.has(pairKey(pair.better, pair.worse))) continue
    const weaker = !pick
      || pair.confidence < pick.confidence - TIE
      || (pair.confidence < pick.confidence + TIE && pair.distance > pick.distance)
    if (weaker) pick = pair
  }
  return pick && { a: pick.better, b: pick.worse, kind: 'refine' }
}

/**
 * The step of a cycle to drop by default (docs/DESIGN.md §4.6): the weakest relation, and the oldest on a
 * tie. The answer being checked counts as one fresh answer and as the newest. Dropping a step means
 * dropping all of its answers, since agreeing answers on the same pair keep the cycle alive.
 */
export function suggestDrop(graph: AnswerGraph, cycle: readonly CycleEdge[]): CycleEdge {
  const rated = cycle.map(edge => ({
    edge,
    confidence: edge.answers.length === 0
      ? ANSWER_WEIGHT
      : relationConfidence(graph, indexOfItem(graph, edge.winner), indexOfItem(graph, edge.loser)),
    age: edge.answers.length === 0 ? Infinity : Math.min(...edge.answers.map(answer => graph.answerAge.get(answer)!)),
  }))

  return rated.reduce((weakest, candidate) => {
    if (candidate.confidence < weakest.confidence - TIE) return candidate
    if (candidate.confidence < weakest.confidence + TIE && candidate.age < weakest.age) return candidate
    return weakest
  }).edge
}
