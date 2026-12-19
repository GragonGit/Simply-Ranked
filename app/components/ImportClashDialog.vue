<template>
  <UiDialog
    :open="clash !== null"
    :title="$t('import.clash.title', { title: shown?.imported.title ?? '' })"
    :description="description"
    :close-on-outside-click="false"
    role="alertdialog"
    @update:open="(open) => !open && emit('cancel')"
    @close-auto-focus="onCloseAutoFocus"
  >
    <template #footer>
      <UiButton @click="emit('cancel')">
        {{ $t('import.clash.cancel') }}
      </UiButton>
      <UiButton @click="emit('copy')">
        {{ $t('import.clash.copy') }}
      </UiButton>
      <UiButton
        variant="danger"
        @click="emit('replace')"
      >
        {{ $t('import.clash.replace') }}
      </UiButton>
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
// Asks what to do with a list from a file that's already here (docs/DESIGN.md §7.1). Cancel comes first, so
// it gets the initial focus, as in UiConfirmDialog.
import type { ImportClash } from '~/composables/useImport'

const props = defineProps<{
  clash: ImportClash | null
  /** Where focus goes once the dialog has closed. What had it before may have been disabled meanwhile. */
  returnFocus?: () => HTMLElement | null | undefined
}>()

const emit = defineEmits<{
  replace: []
  copy: []
  cancel: []
}>()

const { t, locale } = useI18n()

// Keeps the last clash on screen while the dialog fades out.
const shown = shallowRef<ImportClash | null>(props.clash)
watch(() => props.clash, (next) => {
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
  const date = new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' })
  return t('import.clash.text', { here: date.format(shown.value.here.updatedAt), file: date.format(shown.value.imported.updatedAt) })
})
</script>
