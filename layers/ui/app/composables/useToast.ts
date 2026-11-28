import { createToastManager } from 'reka-ui'

export type ToastTone = 'neutral' | 'success' | 'warning' | 'danger'

export interface ToastOptions {
  title: string
  description?: string
  tone?: ToastTone
  /** In milliseconds. `Infinity` keeps the toast until it's dismissed. */
  duration?: number
  /** One button, e.g. "Undo". `altText` tells screen reader users another way to do the same. */
  action?: { label: string, altText: string, onSelect: () => void }
}

const DURATION = 5000
// Toasts with a button stay longer, so there's time to reach it.
const DURATION_WITH_ACTION = 10000

/** The queue behind useToast(). UiToaster shows its toasts. */
export const toastManager = createToastManager()

/**
 * Shows short notifications. They pause while hovered or focused, F8 jumps to them,
 * and screen readers announce them. Needs one <UiToaster /> in the app.
 */
export function useToast() {
  function show({ title, description, tone = 'neutral', duration, action }: ToastOptions) {
    return toastManager.add({
      title,
      description,
      status: tone,
      // Problems are announced right away; everything else waits for a pause.
      type: tone === 'warning' || tone === 'danger' ? 'foreground' : 'background',
      duration: duration ?? (action ? DURATION_WITH_ACTION : DURATION),
      actionProps: action && { label: action.label, altText: action.altText, onClick: action.onSelect },
    })
  }

  /** Closes one toast, or all of them without an id. */
  function dismiss(id?: string) {
    toastManager.close(id)
  }

  return { show, dismiss }
}
