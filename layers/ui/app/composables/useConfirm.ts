export interface ConfirmOptions {
  title: string
  description?: string
  confirmLabel: string
  cancelLabel: string
  /** `danger` for actions that delete or can't be undone. */
  tone?: 'primary' | 'danger'
  /** Where focus goes once the dialog has closed. For when what had focus before may be gone, like the row a delete button was in. */
  returnFocus?: () => HTMLElement | null | undefined
}

export interface ConfirmRequest extends ConfirmOptions {
  resolve: (confirmed: boolean) => void
}

// Questions wait here until UiConfirmDialog shows and answers them, oldest first.
const queue = shallowRef<ConfirmRequest[]>([])

/**
 * Asks a yes/no question in a dialog and resolves `true` when it's confirmed,
 * `false` when it's cancelled or closed. Needs one <UiConfirmDialog /> in the app.
 */
export function useConfirm() {
  return (options: ConfirmOptions) => new Promise<boolean>((resolve) => {
    queue.value = [...queue.value, { ...options, resolve }]
  })
}

/** For UiConfirmDialog: the waiting questions, and how to answer the first one. */
export function useConfirmQueue() {
  function answer(confirmed: boolean) {
    const [first, ...rest] = queue.value
    first?.resolve(confirmed)
    queue.value = rest
  }

  return { queue: computed(() => queue.value), answer }
}
