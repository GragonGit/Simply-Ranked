export interface ConfirmOptions {
  title: string
  description?: string
  confirmLabel: string
  cancelLabel: string
  /** `danger` for actions that delete or can't be undone. */
  tone?: 'primary' | 'danger'
}

export interface ChoiceOptions extends ConfirmOptions {
  /** A second way to go on, shown between cancel and confirm, e.g. "Import as copy" next to "Replace". */
  alternativeLabel: string
}

export type ConfirmChoice = 'confirm' | 'alternative' | 'cancel'

export interface ConfirmRequest extends ConfirmOptions {
  alternativeLabel?: string
  resolve: (choice: ConfirmChoice) => void
}

// Questions wait here until UiConfirmDialog shows and answers them, oldest first.
const queue = shallowRef<ConfirmRequest[]>([])

/**
 * Asks a yes/no question in a dialog and resolves `true` when it's confirmed,
 * `false` when it's cancelled or closed. Needs one <UiConfirmDialog /> in the app.
 */
export function useConfirm() {
  return (options: ConfirmOptions) => new Promise<boolean>((resolve) => {
    queue.value = [...queue.value, { ...options, resolve: choice => resolve(choice === 'confirm') }]
  })
}

/** Like useConfirm(), with a second way to go on. Closing the dialog counts as `cancel`. */
export function useChoice() {
  return (options: ChoiceOptions) => new Promise<ConfirmChoice>((resolve) => {
    queue.value = [...queue.value, { ...options, resolve }]
  })
}

/** For UiConfirmDialog: the waiting questions, and how to answer the first one. */
export function useConfirmQueue() {
  function answer(choice: ConfirmChoice) {
    const [first, ...rest] = queue.value
    first?.resolve(choice)
    queue.value = rest
  }

  return { queue: computed(() => queue.value), answer }
}
