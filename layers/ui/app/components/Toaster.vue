<template>
  <ToastProvider
    :toast-manager="toastManager"
    :label="toastLabel"
    swipe-direction="right"
  >
    <ToastList />
    <ToastViewport
      class="ui-toaster"
      :label="label"
    />
  </ToastProvider>
</template>

<script setup lang="ts">
import { ToastProvider, ToastViewport, useToastManager } from 'reka-ui'
import { defineComponent, h } from 'vue'
import { UiToast } from '#components'

// Shows the toasts from useToast(). Mount it once, e.g. in the layout.
const props = defineProps<{
  /** Names the toast area for screen readers; `{hotkey}` becomes the key that jumps there (F8). */
  label: string
  /** Read out before each toast, e.g. "Notification". */
  toastLabel: string
  /** Accessible name of each toast's close button. */
  closeLabel: string
}>()

// useToastManager() only works inside ToastProvider, so the list is a small child component.
const ToastList = defineComponent(() => {
  const { toasts } = useToastManager()
  return () => toasts.value.map(toast => h(UiToast, { key: toast.id, toast, closeLabel: props.closeLabel }))
})
</script>

<!-- Not scoped, like UiToast: the viewport is the element the toasts are teleported into. -->
<style lang="sass">
// The anchor in the bottom-right corner. UiToast stacks the toasts upwards from it.
.ui-toaster
  position: fixed
  right: max(#{space(4)}, env(safe-area-inset-right))
  bottom: max(#{space(4)}, env(safe-area-inset-bottom))
  z-index: z(toast)
  width: min(#{token(width, toast)}, calc(100vw - 2 * max(#{space(4)}, env(safe-area-inset-left), env(safe-area-inset-right))))
  padding: 0
  margin: 0
  list-style: none
  outline: none
  pointer-events: none
</style>
