import { weakestEdge } from './confidence'
import { CycleError, EngineInputError } from './errors'
import { indexOfItem, pathEdges, shortestPath } from './graph'
import { buildKnowledge, type Knowledge } from './knowledge'
import { engineInput } from './log'
import type { CycleEdge, ItemId, ListLog } from './types'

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

/**
 * The first answer in the log that closes a cycle with the answers before it, as an imported list may have
 * one (docs/DESIGN.md §4.6). Null if there is none. Shaped like checkAnswer's conflict, with that answer
 * first, but every edge holds all the log's answers on its pair in its direction, the first one's too:
 * they are all stored, so any of them can go, and agreeing answers go together.
 */
export function firstCycle(list: ListLog): Conflict | null {
  const { order, answers, skips } = engineInput(list)
  const closesCycle = (count: number) => {
    try {
      buildKnowledge({ order, answers: answers.slice(0, count), skips })
      return false
    }
    catch (error) {
      if (error instanceof CycleError) return true
      throw error
    }
  }
  if (!closesCycle(answers.length)) return null

  // A cycle stays once it's there, so the shortest start of the log with one ends on the answer that closed it.
  let [acyclic, cyclic] = [0, answers.length]
  while (cyclic - acyclic > 1) {
    const middle = Math.floor((acyclic + cyclic) / 2)
    if (closesCycle(middle)) cyclic = middle
    else acyclic = middle
  }
  const closing = answers[cyclic - 1]!
  // It closes one, as the search found.
  const conflict = checkAnswer(buildKnowledge({ order, answers: answers.slice(0, cyclic - 1), skips }), closing.winner, closing.loser) as Conflict
  const agreeing = (edge: CycleEdge) => answers.filter(answer => answer.winner === edge.winner && answer.loser === edge.loser)
  return { ...conflict, cycle: conflict.cycle.map(edge => ({ ...edge, answers: agreeing(edge) })) }
}
