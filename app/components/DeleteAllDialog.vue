<template>
  <UiDialog
    v-model:open="open"
    :title="$t('deleteAll.title')"
    :description="$t('deleteAll.text', count)"
    :close-on-outside-click="false"
    role="alertdialog"
    @close-auto-focus="onCloseAutoFocus"
  >
    <template #footer>
      <UiButton @click="open = false">
        {{ $t('common.cancel') }}
      </UiButton>
      <UiButton
        v-if="lists.lists.length > 0"
        icon="lucide:download"
        :loading="saving"
        @click="backup"
      >
        {{ $t('settings.backup.download') }}
      </UiButton>
      <UiButton
        variant="danger"
        :disabled="saving"
        @click="emit('confirm')"
      >
        {{ $t('settings.storage.deleteAll') }}
      </UiButton>
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
const open = defineModel<boolean>('open', { required: true })

const props = defineProps<{
  returnFocus: () => HTMLElement | null | undefined
}>()

const emit = defineEmits<{ confirm: [] }>()

const lists = useListsStore()
const { downloadBackup } = useExport()
const saving = ref(false)
const count = computed(() => lists.lists.length + lists.skipped.length)

async function backup() {
  saving.value = true
  try {
    await downloadBackup(true)
  }
  finally {
    saving.value = false
  }
}

function onCloseAutoFocus(event: Event) {
  const target = props.returnFocus()
  if (!target) return
  event.preventDefault()
  target.focus()
}
</script>
