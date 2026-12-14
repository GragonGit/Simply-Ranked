<template>
  <UiDialog
    :open="queue.length > 0"
    :title="shown?.title ?? ''"
    :description="shown?.description"
    :close-on-outside-click="false"
    stacked
    role="alertdialog"
    @update:open="(isOpen) => !isOpen && answer(false)"
    @close-auto-focus="onCloseAutoFocus"
  >
    <template #footer>
      <UiButton @click="answer(false)">
        {{ shown?.cancelLabel }}
      </UiButton>
      <UiButton
        :variant="shown?.tone === 'danger' ? 'danger' : 'primary'"
        @click="answer(true)"
      >
        {{ shown?.confirmLabel }}
      </UiButton>
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
// Shows the questions asked through useConfirm(). Mount it once, e.g. in the layout.
// Cancel comes first, so it gets the initial focus: Enter on an unexpected dialog never deletes anything.
const { queue, answer } = useConfirmQueue()

// Keeps the last question on screen while the dialog fades out.
const shown = shallowRef<ConfirmRequest>()

watch(() => queue.value[0], (next) => {
  if (next) shown.value = next
}, { immediate: true })

function onCloseAutoFocus(event: Event) {
  const target = shown.value?.returnFocus?.()
  if (!target) return
  event.preventDefault()
  target.focus()
}
</script>
