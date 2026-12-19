<template>
  <UiDialog
    :open="question !== null"
    :title="$t('restore.question.title')"
    :description="description"
    :close-on-outside-click="false"
    role="alertdialog"
    @update:open="(open) => !open && emit('cancel')"
    @close-auto-focus="onCloseAutoFocus"
  >
    <template #footer>
      <UiButton @click="emit('cancel')">
        {{ $t('common.cancel') }}
      </UiButton>
      <UiButton @click="emit('merge')">
        {{ $t('restore.question.merge') }}
      </UiButton>
      <UiButton
        variant="danger"
        @click="emit('replace')"
      >
        {{ $t('restore.question.replace') }}
      </UiButton>
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
// Asks how to restore a backup while there are lists here (docs/DESIGN.md §7.1). Cancel comes first, so it gets
// the initial focus, as in UiConfirmDialog.
import type { RestoreQuestion } from '~/composables/useImport'

const props = defineProps<{
  question: RestoreQuestion | null
  /** Where focus goes once the dialog has closed. What had it before may have been disabled meanwhile. */
  returnFocus?: () => HTMLElement | null | undefined
}>()

const emit = defineEmits<{
  merge: []
  replace: []
  cancel: []
}>()

const { t, locale } = useI18n()

// Keeps the last question on screen while the dialog fades out.
const shown = shallowRef<RestoreQuestion | null>(props.question)
watch(() => props.question, (next) => {
  if (next) shown.value = next
})

function onCloseAutoFocus(event: Event) {
  const target = props.returnFocus?.()
  if (!target) return
  event.preventDefault()
  target.focus()
}

const description = computed(() => {
  if (!shown.value) return ''
  const date = new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(shown.value.exportedAt)
  return [
    t('restore.question.backup', { date, count: shown.value.lists }, shown.value.lists),
    t('restore.question.here', shown.value.here),
    t('restore.question.choice'),
  ].join(' ')
})
</script>
