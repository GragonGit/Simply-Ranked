import type { CycleEdge, ItemId } from '#engine'
import type { ListId } from '~/persistence/schema'

export type FlipOutcome = 'flipped' | 'deleted' | 'answered-again' | 'cancelled'

const answerIds = (steps: readonly CycleEdge[]) => steps.flatMap(step => step.answers.map(answer => answer.id))
/** The step of a cycle that stands for the answer being added. */
const isNew = (step: CycleEdge) => step.answers.length === 0

/**
 * Changes to answers that may contradict earlier ones. Every conflict goes through the ConflictDialog
 * until none is left, so a cycle is never saved (docs/DESIGN.md §3.7, §4.6).
 */
export function useConflictResolution() {
  const lists = useListsStore()
  const askUser = useConflictDialog()

  /** Drops the cycle's stored answers, then adds the fresh ones from "Ask me again", one by one. */
  async function replaceCycle(listId: ListId, cycle: readonly CycleEdge[], fresh: readonly { winner: ItemId, loser: ItemId }[], source: 'duel' | 'refine') {
    lists.dropAnswers(listId, answerIds(cycle))
    for (const { winner, loser } of fresh) await answer(listId, winner, loser, source, false)
  }

  /** Adds "`winner` beats `loser`". Resolves false if the user dropped or cancelled it. */
  async function answer(listId: ListId, winner: ItemId, loser: ItemId, source: 'duel' | 'refine', allowAskAgain = true): Promise<boolean> {
    for (;;) {
      const check = lists.answer(listId, winner, loser, source)
      if (check.ok) return true

      const choice = await askUser({ listId, cycle: check.cycle, suggestedDrop: check.suggestedDrop, allowAskAgain })
      if (choice.kind === 'cancel' || (choice.kind === 'drop' && isNew(choice.step))) return false
      if (choice.kind === 'drop') {
        lists.dropAnswers(listId, answerIds([choice.step]))
        continue
      }
      await replaceCycle(listId, check.cycle, choice.answers, source)
      return true
    }
  }

  /**
   * Swaps an answer's winner and loser. Dropping the flipped answer itself deletes it, cancelling keeps
   * the original.
   */
  async function flip(listId: ListId, answerId: string): Promise<FlipOutcome> {
    for (;;) {
      const result = lists.flipAnswer(listId, answerId)
      if (result.ok) return 'flipped'

      const choice = await askUser({ listId, cycle: result.cycle, suggestedDrop: result.suggestedDrop, allowAskAgain: true })
      if (choice.kind === 'cancel') return 'cancelled'
      if (choice.kind === 'drop' && isNew(choice.step)) {
        lists.deleteAnswer(listId, answerId)
        return 'deleted'
      }
      if (choice.kind === 'drop') {
        lists.dropAnswers(listId, answerIds([choice.step]))
        continue
      }
      lists.deleteAnswer(listId, answerId)
      await replaceCycle(listId, result.cycle, choice.answers, 'duel')
      return 'answered-again'
    }
  }

  return { answer, flip }
}
