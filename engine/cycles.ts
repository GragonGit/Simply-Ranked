import { suggestDrop } from './confidence'
import { EngineInputError } from './errors'
import { indexOfItem, pathEdges, shortestPath } from './graph'
import type { Knowledge } from './knowledge'
import type { CycleEdge, ItemId } from './types'

export type AnswerCheck = { readonly ok: true } | { readonly ok: false, readonly cycle: readonly CycleEdge[], readonly suggestedDrop: CycleEdge }

/**
 * Whether "`winner` beats `loser`" can be added without creating a cycle (docs/DESIGN.md §4.6). It can't
 * if `loser` is already known to be better than `winner`. `cycle` is then the shortest one the answer
 * would close: the new answer first (without `answers`), then the stored ones from `loser` back to `winner`.
 * `suggestedDrop` is the step the conflict dialog pre-selects.
 */
export function checkAnswer(knowledge: Knowledge, winner: ItemId, loser: ItemId): AnswerCheck {
  const { graph, reach } = knowledge
  const w = indexOfItem(graph, winner)
  const l = indexOfItem(graph, loser)
  if (w === l) throw new EngineInputError(`An answer can't compare "${winner}" with itself`)

  if (!reach.has(l, w)) return { ok: true }
  const cycle = [{ winner, loser, answers: [] }, ...pathEdges(graph, shortestPath(graph, l, w)!)]
  return { ok: false, cycle, suggestedDrop: suggestDrop(graph, cycle) }
}
