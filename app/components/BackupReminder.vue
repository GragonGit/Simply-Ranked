<template>
  <section
    v-if="due"
    class="backup-reminder"
    :aria-labelledby="titleId"
  >
    <UiIcon
      name="lucide:archive-arrow-down"
      size="md"
      class="backup-reminder__icon"
    />
    <div class="backup-reminder__text">
      <p
        :id="titleId"
        class="backup-reminder__title"
      >
        {{ $t('backupReminder.title') }}
      </p>
      <p>
        {{ daysSinceBackup === null ? $t('backupReminder.never') : $t('backupReminder.since', daysSinceBackup) }}
        {{ $t('backupReminder.why') }}
      </p>
    </div>
    <div class="backup-reminder__actions">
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
    </div>
  </section>
</template>

<script setup lang="ts">
// The backup reminder (docs/DESIGN.md §5.6). Both buttons hide it, so the page gets `closed` to move the focus on.
const emit = defineEmits<{ closed: [] }>()

const { due, daysSinceBackup, later } = useBackupReminder()
const { downloadBackup } = useExport()
const titleId = useId()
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

<style lang="sass" scoped>
.backup-reminder
  display: grid
  grid-template-columns: auto 1fr
  gap: space(3)
  align-items: start
  padding: space(4) space(5)
  color: color(text)
  background: color(accent-subtle)
  border: border-width(thin) solid color(border)
  border-radius: radius(lg)

  &__icon
    // Level with the first line of the title.
    margin-top: space(1)
    color: color(accent-text)

  &__text
    display: grid
    gap: space(1)

  &__title
    font-weight: font-weight(semibold)

  &__actions
    display: flex
    flex-wrap: wrap
    grid-column: 1 / -1
    gap: space(2)
    justify-content: flex-end
</style>
