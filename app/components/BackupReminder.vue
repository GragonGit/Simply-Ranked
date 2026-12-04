<template>
  <section
    v-if="due"
    class="backup-reminder"
    :aria-labelledby="titleId"
  >
    <UiIcon
      name="lucide:hard-drive-download"
      size="lg"
      class="backup-reminder__icon"
    />
    <div class="backup-reminder__text">
      <h2
        :id="titleId"
        class="backup-reminder__title"
      >
        {{ $t('reminder.title') }}
      </h2>
      <p>{{ text }}</p>
    </div>
    <div class="backup-reminder__actions">
      <UiButton
        variant="primary"
        size="sm"
        icon="lucide:download"
        :loading="exporting"
        @click="backup"
      >
        {{ $t('reminder.backup') }}
      </UiButton>
      <UiButton
        variant="ghost"
        size="sm"
        @click="snooze"
      >
        {{ $t('reminder.later') }}
      </UiButton>
    </div>
  </section>
</template>

<script setup lang="ts">
const { t, locale } = useI18n()
const lists = useListsStore()
const { due, snooze } = useBackupReminder()
const { exportBackup } = useExport()
const titleId = useId()

const text = computed(() => {
  const at = lists.meta.lastBackupAt
  return at === undefined
    ? t('reminder.never')
    : t('reminder.since', { ago: relativeTime(at, Date.now(), locale.value) })
})

const exporting = ref(false)
async function backup() {
  exporting.value = true
  try {
    await exportBackup()
  }
  finally {
    exporting.value = false
  }
}
</script>

<style lang="sass" scoped>
.backup-reminder
  display: grid
  grid-template-columns: auto 1fr
  gap: space(3) space(4)
  align-items: start
  padding: space(4)
  border: border-width(thin) solid color(border)
  border-radius: radius(lg)
  background: color(accent-subtle)

  &__icon
    color: color(accent-text)

  &__text
    display: grid
    gap: space(1)

  &__title
    font-size: font-size(md)

  &__actions
    grid-column: 2
    display: flex
    flex-wrap: wrap
    gap: space(2)

  @include bp-up(md)
    grid-template-columns: auto 1fr auto
    align-items: center

    &__actions
      grid-column: 3
</style>
