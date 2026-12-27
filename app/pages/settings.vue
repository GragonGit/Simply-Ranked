<template>
  <div class="settings">
    <h1>{{ $t('pages.settings') }}</h1>

    <UiCard
      as="section"
      class="settings__card"
    >
      <UiSegmentedControl
        v-model="language"
        :label="$t('settings.language')"
        :options="languageOptions"
      />
      <UiSegmentedControl
        v-model="settings.colorMode"
        :label="$t('settings.theme')"
        :options="themeOptions"
      />
    </UiCard>

    <UiCard
      as="section"
      class="settings__card"
      :aria-labelledby="backupHeadingId"
    >
      <div class="settings__intro">
        <h2 :id="backupHeadingId">
          {{ $t('settings.backup.title') }}
        </h2>
        <p>{{ $t('settings.backup.text') }}</p>
      </div>
      <p
        v-if="lists.lists.length === 0"
        class="settings__note"
      >
        {{ $t('settings.backup.empty') }}
      </p>
      <template v-else>
        <div class="settings__actions">
          <UiButton
            variant="primary"
            icon="lucide:download"
            :loading="saving === 'all'"
            :disabled="saving === 'links'"
            @click="backup('all')"
          >
            {{ $t('settings.backup.download') }}
          </UiButton>
          <UiButton
            v-if="uploads"
            icon="lucide:image-off"
            :loading="saving === 'links'"
            :disabled="saving === 'all'"
            @click="backup('links')"
          >
            {{ $t('settings.backup.downloadWithoutUploads') }}
          </UiButton>
        </div>
        <p
          v-if="uploads"
          class="settings__note"
        >
          {{ $t('settings.backup.withoutUploads') }}
        </p>
        <p class="settings__note">
          {{ lastBackup }}
        </p>
      </template>
    </UiCard>

    <UiCard
      as="section"
      class="settings__card"
      :aria-labelledby="restoreHeadingId"
    >
      <div class="settings__intro">
        <h2 :id="restoreHeadingId">
          {{ $t('settings.restore.title') }}
        </h2>
        <p>{{ $t('settings.restore.text') }}</p>
      </div>
      <div class="settings__actions">
        <UiButton
          ref="restoreButton"
          icon="lucide:archive-arrow-up"
          :loading="busy"
          @click="fileInput?.click()"
        >
          {{ $t('settings.restore.button') }}
        </UiButton>
      </div>
      <input
        ref="fileInput"
        type="file"
        accept=".json,application/json"
        hidden
        @change="onFile"
      >
    </UiCard>

    <UiCard
      as="section"
      class="settings__card"
      :aria-labelledby="storageHeadingId"
    >
      <div class="settings__intro">
        <h2 :id="storageHeadingId">
          {{ $t('settings.storage.title') }}
        </h2>
        <p>{{ $t('settings.storage.text') }}</p>
      </div>
      <dl class="settings__usage">
        <div>
          <dt>{{ $t('settings.storage.lists') }}</dt>
          <dd>{{ usage && formatBytes(usage.lists, locale) }}</dd>
        </div>
        <div>
          <dt>{{ $t('settings.storage.images') }}</dt>
          <dd>{{ usage && (usage.images === null ? $t('settings.storage.unknown') : formatBytes(usage.images, locale)) }}</dd>
        </div>
      </dl>
      <div class="settings__actions">
        <UiButton
          ref="deleteButton"
          variant="danger"
          icon="lucide:trash-2"
          @click="askingDeleteAll = true"
        >
          {{ $t('settings.storage.deleteAll') }}
        </UiButton>
      </div>
    </UiCard>

    <ImportDialogs :importer="importer" />
    <DeleteAllDialog
      v-model:open="askingDeleteAll"
      :return-focus="deleteFocus"
      @confirm="deleteAll"
    />
  </div>
</template>

<script setup lang="ts">
const { t, locale, locales, setLocale } = useI18n()
const settings = useSettingsStore()
const lists = useListsStore()
const { downloadBackup } = useExport()
const fileInput = useTemplateRef('fileInput')
const restoreButton = useTemplateRef<{ $el: HTMLElement }>('restoreButton')
const importer = useImport({ returnFocus: () => restoreButton.value?.$el })
const { restoreFile, busy } = importer
const usage = useStorageUsage()
const deleteButton = useTemplateRef<{ $el: HTMLElement }>('deleteButton')
const deleteFocus = () => deleteButton.value?.$el
const { asking: askingDeleteAll, proceed: deleteAll } = useDeleteAll({ returnFocus: deleteFocus })
const backupHeadingId = useId()
const restoreHeadingId = useId()
const storageHeadingId = useId()

useHead({ title: () => t('pages.settings') })

const language = computed({
  get: () => locale.value,
  set: code => setLocale(code),
})

// Each language in its own words, so people can find theirs whatever the app shows.
const languageOptions = computed(() => locales.value.map(({ code, name }) => ({ value: code, label: name ?? code })))

const uploads = computed(() => hasUploads(lists.lists))
const now = useNow({ interval: 60_000 })
const lastBackup = computed(() => {
  const { lastBackupAt } = lists.meta
  return lastBackupAt === undefined
    ? t('settings.backup.never')
    : t('settings.backup.last', { when: relativeTime(lastBackupAt, now.value.getTime(), locale.value) })
})
/** Reading many uploads takes a moment. */
const saving = ref<'all' | 'links' | null>(null)

async function backup(kind: 'all' | 'links') {
  saving.value = kind
  try {
    await downloadBackup(kind === 'all')
  }
  finally {
    saving.value = null
  }
}

function onFile() {
  const file = fileInput.value?.files?.[0]
  // Cleared, so picking the same file again counts as a change.
  if (fileInput.value) fileInput.value.value = ''
  if (file) void restoreFile(file)
}

const themeOptions = computed(() => [
  { value: 'dark' as const, label: t('settings.themes.dark'), icon: 'lucide:moon' },
  { value: 'light' as const, label: t('settings.themes.light'), icon: 'lucide:sun' },
  { value: 'auto' as const, label: t('settings.themes.auto'), icon: 'lucide:monitor' },
])
</script>

<style lang="sass" scoped>
.settings
  display: grid
  gap: space(6)
  max-width: token(width, content)
  margin-inline: auto

  // Its content can't stretch the page wider than the screen.
  &__card
    display: grid
    gap: space(6)
    min-width: 0

  &__intro
    display: grid
    gap: space(2)

    h2
      font-size: font-size(lg)

    p
      color: color(text-muted)

  &__actions
    display: flex
    flex-wrap: wrap
    gap: space(2)

    // Long labels, like the German ones, wrap on phones. One line stays at the usual height.
    .ui-button
      padding-block: space(2)
      white-space: normal

  &__usage
    display: grid
    gap: space(2)
    margin: 0

    div
      display: flex
      gap: space(4)
      justify-content: space-between

    dt
      color: color(text-muted)

    dd
      margin: 0
      font-variant-numeric: tabular-nums

  &__note
    margin-block-start: calc(-1 * space(3))
    font-size: font-size(sm)
    color: color(text-muted)
</style>
