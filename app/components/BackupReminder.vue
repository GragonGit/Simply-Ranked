<template>
  <UiNotice
    v-if="due"
    class="backup-reminder"
    icon="lucide:archive-arrow-down"
    :title="$t('backupReminder.title')"
  >
    <p>
      {{ daysSinceBackup === null ? $t('backupReminder.never') : $t('backupReminder.since', daysSinceBackup) }}
      {{ $t('backupReminder.why') }}
    </p>
    <template #actions>
      <UiButton
        size="sm"
        :disabled="saving"
        @click="close(later)"
      >
        {{ $t('backupReminder.later') }}
      </UiButton>
      <UiButton
        size="sm"
        variant="primary"
        icon="lucide:download"
        :loading="saving"
        @click="backup"
      >
        {{ $t('settings.backup.download') }}
      </UiButton>
    </template>
  </UiNotice>
</template>

<script setup lang="ts">
// The backup reminder (docs/DESIGN.md §5.6). Both buttons hide it, so the page gets `closed` to move the focus on.
const emit = defineEmits<{ closed: [] }>()

const { due, daysSinceBackup, later } = useBackupReminder()
const { downloadBackup } = useExport()
/** Reading many uploads takes a moment. */
const saving = ref(false)

async function backup() {
  saving.value = true
  try {
    await close(() => downloadBackup(true))
  }
  finally {
    saving.value = false
  }
}

async function close(action: () => void | Promise<void>) {
  await action()
  emit('closed')
}
</script>
