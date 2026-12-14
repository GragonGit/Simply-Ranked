/**
 * Carries a ranking just finished on the duel page over to the list page, which celebrates it once
 * (docs/DESIGN.md §3.5). In memory only, so reloading the list page doesn't celebrate again.
 */
export function useCelebration() {
  const pending = useState<string | null>('celebration', () => null)
  return {
    celebrate(listId: string) {
      pending.value = listId
    },
    /** True for the first call after the list was finished, then false. */
    take(listId: string) {
      if (pending.value !== listId) return false
      pending.value = null
      return true
    },
  }
}
