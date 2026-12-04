import type { CycleEdge, ItemId } from '#engine'
import type { ListId } from '~/persistence/schema'

export type ConflictChoice
  = | { readonly kind: 'drop', readonly step: CycleEdge }
    | { readonly kind: 'ask-again', readonly answers: readonly { winner: ItemId, loser: ItemId }[] }
    | { readonly kind: 'cancel' }

export interface ConflictRequest {
  readonly listId: ListId
  /** The answer being added first (without stored answers), then the stored steps that contradict it. */
  readonly cycle: readonly CycleEdge[]
  readonly suggestedDrop: CycleEdge
  /** Asking again is offered once per conflict (docs/DESIGN.md §3.7). */
  readonly allowAskAgain: boolean
  /** Names for a list that isn't saved yet, e.g. one being imported. */
  readonly itemNames?: ReadonlyMap<ItemId, string>
}

const pending = shallowRef<(ConflictRequest & { resolve: (choice: ConflictChoice) => void }) | null>(null)

/** Shows a conflict in the ConflictDialog and resolves with the user's choice. Needs one <ConflictDialog /> in the app. */
export function useConflictDialog() {
  return (request: ConflictRequest) => new Promise<ConflictChoice>((resolve) => {
    pending.value?.resolve({ kind: 'cancel' })
    pending.value = { ...request, resolve }
  })
}

/** For ConflictDialog: the conflict on screen, and how to answer it. */
export function useConflictRequest() {
  function choose(choice: ConflictChoice) {
    const request = pending.value
    pending.value = null
    request?.resolve(choice)
  }
  return { request: computed(() => pending.value), choose }
}
