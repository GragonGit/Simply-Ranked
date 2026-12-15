import type { AnswerCheck, Conflict, ItemId } from '#engine'
import { createId } from '~/persistence/ids'
import type { FreshEntry } from '~/stores/lists'

/** A pair from "Ask me again" and the item picked, or null if it was skipped. */
export interface AskedPair {
  readonly a: ItemId
  readonly b: ItemId
  readonly winner: ItemId | null
}

/** How a change gets settled. */
export interface Settlement {
  /** IDs of the stored answers to remove. */
  readonly dropping: readonly string[]
  /** From "Ask me again": the answers and skips that take the place of the change itself. Null without it. */
  readonly fresh: readonly FreshEntry[] | null
}

type Reply = { drop: number } | { asked: readonly AskedPair[] } | null

/**
 * Settles a change that may close a cycle (docs/DESIGN.md §3.7), together with a <ConflictDialog> bound to
 * `conflict`, `canAsk`, `drop`, `ask` and `cancel`. Nothing is saved here: the caller makes the change once
 * it is settled, so cancelling a later round leaves no half-done change behind.
 */
export function useConflicts() {
  const conflict = shallowRef<Conflict | null>(null)
  const canAsk = ref(false)
  let reply: (choice: Reply) => void = () => {}

  /**
   * Checks the change, and while it would close a cycle, asks the user how to settle it. `check` gets the
   * settlement so far. Returns null if the user cancelled.
   */
  async function resolve(check: (settlement: Settlement) => AnswerCheck): Promise<Settlement | null> {
    let dropping: string[] = []
    // Declared wide, so the loop doesn't take it as always null.
    let fresh = null as FreshEntry[] | null
    const settlement = () => ({ dropping, fresh })
    try {
      for (let result = check(settlement()); !result.ok; result = check(settlement())) {
        conflict.value = result
        // Offered once, or someone who keeps contradicting themselves could go round in circles.
        canAsk.value = fresh === null
        const choice = await new Promise<Reply>((resolve) => {
          reply = resolve
        })
        if (choice === null) return null
        if ('asked' in choice) {
          dropping = [...dropping, ...result.cycle.flatMap(edge => edge.answers.map(answer => answer.id))]
          fresh = choice.asked.map(freshEntry)
          continue
        }
        // Agreeing answers on the same pair go together, or the pair would still close the cycle.
        const gone = result.cycle[choice.drop]!.answers.map(answer => answer.id)
        const isFresh = (id: string) => fresh?.some(entry => entry.id === id) ?? false
        dropping = [...dropping, ...gone.filter(id => !isFresh(id))]
        fresh = fresh?.filter(entry => !gone.includes(entry.id)) ?? null
      }
      return settlement()
    }
    finally {
      conflict.value = null
    }
  }

  return {
    conflict: shallowReadonly(conflict),
    /** Whether the dialog offers "Ask me again". */
    canAsk: readonly(canAsk),
    resolve,
    /** Drops the answers of `cycle[index]`. */
    drop: (index: number) => reply({ drop: index }),
    /** Replaces the change and the cycle's answers with these. */
    ask: (asked: readonly AskedPair[]) => reply({ asked }),
    cancel: () => reply(null),
  }
}

function freshEntry({ a, b, winner }: AskedPair): FreshEntry {
  const id = createId()
  return winner === null
    ? { kind: 'skip', id, a, b }
    : { kind: 'answer', id, winner, loser: winner === a ? b : a, source: 'duel' }
}
