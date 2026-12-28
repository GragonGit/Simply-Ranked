/**
 * Lets files be dropped on an element: put `listeners` on it with `v-on`. Other drags are left alone,
 * so text can still be dragged into a field.
 */
export function useFileDrop(onFiles: (files: File[]) => void, disabled: () => boolean | undefined = () => false) {
  const dragging = ref(false)

  // dragenter/dragleave also fire for child elements, so count them instead of toggling.
  let depth = 0

  const forFiles = (handle: (event: DragEvent) => void) => (event: DragEvent) => {
    if (!event.dataTransfer?.types.includes('Files')) return
    event.preventDefault()
    handle(event)
  }

  const listeners = {
    dragenter: forFiles(() => {
      if (disabled()) return
      depth++
      dragging.value = true
    }),
    dragover: forFiles((event) => {
      event.dataTransfer!.dropEffect = disabled() ? 'none' : 'copy'
    }),
    dragleave: forFiles(() => {
      depth = Math.max(depth - 1, 0)
      if (depth === 0) dragging.value = false
    }),
    drop: forFiles((event) => {
      depth = 0
      dragging.value = false
      if (!disabled()) onFiles([...event.dataTransfer!.files])
    }),
  }

  return { dragging, listeners }
}
