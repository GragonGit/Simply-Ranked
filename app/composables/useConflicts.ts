import type { AnswerCheck, Conflict } from '#engine'

/**
 * Settles a change that may close a cycle (docs/DESIGN.md §3.7), together with a <ConflictDialog> bound to
 * `conflict`, `drop` and `cancel`. Nothing is saved here: the caller makes the change once it knows which
 * answers go, so cancelling a later round leaves no half-done change behind.
 */
export function useConflicts() {
  const conflict = shallowRef<Conflict | null>(null)
  let reply: (choice: number | null) => void = () => {}

  /**
   * Checks the change, and while it would close a cycle, asks which answer of that cycle to drop. Returns
   * the IDs of the answers to drop (none if it fits as it is), or null if the user cancelled.
   */
  async function resolve(check: (dropping: readonly string[]) => AnswerCheck): Promise<string[] | null> {
    const dropping: string[] = []
    try {
      for (let result = check(dropping); !result.ok; result = check(dropping)) {
        conflict.value = result
        const choice = await new Promise<number | null>((resolve) => {
          reply = resolve
        })
        if (choice === null) return null
        // Agreeing answers on the same pair go together, or the pair would still close the cycle.
        dropping.push(...result.cycle[choice]!.answers.map(answer => answer.id))
      }
      return dropping
    }
    finally {
      conflict.value = null
    }
  }

  return {
    conflict: shallowReadonly(conflict),
    resolve,
    /** Drops the stored answers of `cycle[index]`. */
    drop: (index: number) => reply(index),
    cancel: () => reply(null),
  }
}
