import { weakestEdge } from './confidence'
import { EngineInputError } from './errors'
import { indexOfItem, pathEdges, shortestPath } from './graph'
import type { Knowledge } from './knowledge'
import type { CycleEdge, ItemId } from './types'

/** An answer that would close a cycle, and the stored answer the conflict dialog suggests dropping. */
export interface Conflict {
  readonly ok: false
  /** The new answer first (without `answers`), then the stored ones from its loser back to its winner. */
  readonly cycle: readonly CycleEdge[]
  /** Index into `cycle`: the stored edge with the weakest relation, the one answered first on a tie. */
  readonly weakest: number
}

export type AnswerCheck = { readonly ok: true } | Conflict

/**
 * Whether "`winner` beats `loser`" can be added without creating a cycle (docs/DESIGN.md §4.6). It can't
 * if `loser` is already known to be better than `winner`. The conflict then holds the shortest cycle the
 * answer would close.
 */
export function checkAnswer(knowledge: Knowledge, winner: ItemId, loser: ItemId): AnswerCheck {
  const { graph, reach } = knowledge
  const w = indexOfItem(graph, winner)
  const l = indexOfItem(graph, loser)
  if (w === l) throw new EngineInputError(`An answer can't compare "${winner}" with itself`)

  if (!reach.has(l, w)) return { ok: true }
  const cycle = [{ winner, loser, answers: [] }, ...pathEdges(graph, shortestPath(graph, l, w)!)]
  return { ok: false, cycle, weakest: weakestEdge(knowledge, cycle) }
}
