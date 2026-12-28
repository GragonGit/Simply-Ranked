export interface Shortcut {
  /** `KeyboardEvent.key`, e.g. `ArrowLeft`, `' '` or `z`. Letters match in either case. */
  key: string
  /** Held together with Ctrl or ⌘. Either one works on every system. */
  command?: boolean
  run: () => void
}

/**
 * Page-wide keyboard shortcuts (docs/DESIGN.md §3.5). They rest while a dialog or menu is open and while
 * typing in a field. A held-down key runs its shortcut once. Space on a focused button presses that button.
 */
export function useShortcuts(shortcuts: MaybeRefOrGetter<Shortcut[]>) {
  useEventListener(window, 'keydown', (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey) return
    if (isTyping(event.target) || overlayOpen()) return
    const command = event.ctrlKey || event.metaKey
    const key = event.key.toLowerCase()
    const shortcut = toValue(shortcuts).find(candidate => candidate.key.toLowerCase() === key && Boolean(candidate.command) === command)
    if (!shortcut || (key === ' ' && pressable(event.target))) return
    event.preventDefault()
    if (!event.repeat) shortcut.run()
  })
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || target.matches('input:not([type="range"]), textarea, select'))
}

function overlayOpen(): boolean {
  return document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]') !== null
}

function pressable(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('button, a[href], [role="button"], summary') !== null
}
