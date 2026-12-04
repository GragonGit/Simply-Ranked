<template>
  <UiDialog
    :open="queue.length > 0"
    :title="shown?.title ?? ''"
    :description="shown?.description"
    :close-on-outside-click="false"
    role="alertdialog"
    @update:open="(isOpen) => !isOpen && answer('cancel')"
  >
    <template #footer>
      <UiButton @click="answer('cancel')">
        {{ shown?.cancelLabel }}
      </UiButton>
      <UiButton
        v-if="shown?.alternativeLabel"
        @click="answer('alternative')"
      >
        {{ shown.alternativeLabel }}
      </UiButton>
      <UiButton
        :variant="shown?.tone === 'danger' ? 'danger' : 'primary'"
        @click="answer('confirm')"
      >
        {{ shown?.confirmLabel }}
      </UiButton>
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
// Shows the questions asked through useConfirm() and useChoice(). Mount it once, e.g. in the layout.
// Cancel comes first, so it gets the initial focus: Enter on an unexpected dialog never deletes anything.
const { queue, answer } = useConfirmQueue()

// Keeps the last question on screen while the dialog fades out.
const shown = shallowRef<ConfirmRequest>()

watch(() => queue.value[0], (next) => {
  if (next) shown.value = next
}, { immediate: true })
</script>
