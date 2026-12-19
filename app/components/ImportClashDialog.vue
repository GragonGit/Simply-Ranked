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
      <UiButton
        ref="cancelButton"
        @click="emit('cancel')"
      >
        {{ cancelLabel }}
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
  /** Cancel stops the whole import, so it says so. */
  cancelLabel: string
  /** Where focus goes once the dialog has closed. What had it before may have been disabled meanwhile. */
  returnFocus?: () => HTMLElement | null | undefined
}>()

const emit = defineEmits<{
  replace: []
  copy: []
  cancel: []
}>()

const { t, locale } = useI18n()

const cancelButton = useTemplateRef<{ $el: HTMLElement }>('cancelButton')

// Keeps the last clash on screen while the dialog fades out.
const shown = shallowRef<ImportClash | null>(props.clash)
watch(() => props.clash, (next) => {
  if (!next) return
  // The next list's question while the last one is still on screen: the dialog doesn't open anew, so it
  // wouldn't move the focus, and Enter would answer again without the question being read out.
  const stillShown = cancelButton.value !== null
  shown.value = next
  if (stillShown) void nextTick(() => cancelButton.value?.$el.focus())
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
