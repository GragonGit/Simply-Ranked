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
      :aria-labelledby="dataHeadingId"
    >
      <h2 :id="dataHeadingId">
        {{ $t('settings.data') }}
      </h2>
      <div class="settings__group">
        <p class="settings__hint">
          {{ $t('settings.backupHint') }}
        </p>
        <p class="settings__hint">
          {{ lastBackup ? $t('settings.lastBackup', { date: lastBackup }) : $t('settings.noBackup') }}
        </p>
        <div class="settings__actions">
          <UiButton
            icon="lucide:download"
            :loading="exporting"
            :disabled="!lists.allLists.length"
            @click="backup"
          >
            {{ $t('export.backup') }}
          </UiButton>
          <FileButton
            accept=".json,application/json"
            icon="lucide:upload"
            @select="restoreBackup"
          >
            {{ $t('import.restore') }}
          </FileButton>
        </div>
      </div>
      <div class="settings__group">
        <h3>{{ $t('settings.storage.title') }}</h3>
        <template v-if="usage">
          <p class="settings__hint">
            {{ $t('settings.storage.lists', { size: formatBytes(usage.lists, locale), limit: formatBytes(LOCAL_STORAGE_LIMIT, locale) }) }}
          </p>
          <p
            v-if="usage.total !== undefined"
            class="settings__hint"
          >
            {{ $t('settings.storage.total', { size: formatBytes(usage.total, locale) }) }}
          </p>
        </template>
        <div class="settings__actions">
          <UiButton
            variant="danger"
            icon="lucide:trash-2"
            :loading="deleting"
            @click="deleteAll"
          >
            {{ $t('settings.deleteAll.button') }}
          </UiButton>
        </div>
      </div>
    </UiCard>
  </div>
</template>

<script setup lang="ts">
import { deleteAllImages } from '~/persistence/images'
import { appStorageSize } from '~/persistence/storage'

const { t, locale, locales, setLocale } = useI18n()
const settings = useSettingsStore()
const lists = useListsStore()
const { exportBackup } = useExport()
const { restoreBackup } = useImport()
const confirm = useConfirm()
const toast = useToast()
const dataHeadingId = useId()

useHead({ title: () => t('pages.settings') })

const language = computed({
  get: () => locale.value,
  set: code => setLocale(code),
})

// Each language in its own words, so people can find theirs whatever the app shows.
const languageOptions = computed(() => locales.value.map(({ code, name }) => ({ value: code, label: name ?? code })))

const lastBackup = computed(() => {
  const at = lists.meta.lastBackupAt
  return at === undefined ? null : new Date(at).toLocaleString(locale.value, { dateStyle: 'medium', timeStyle: 'short' })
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

// What browsers allow per site, give or take. Other gragongit.github.io sites use it too.
const LOCAL_STORAGE_LIMIT = 5e6

const usage = shallowRef<{ lists: number, total?: number } | null>(null)
async function measureUsage() {
  const lists = appStorageSize(localStorage)
  const estimate = await navigator.storage?.estimate?.().catch(() => undefined)
  usage.value = { lists, total: estimate?.usage }
}
onMounted(measureUsage)

const deleting = ref(false)
async function deleteAll() {
  const sure = await confirm({
    title: t('settings.deleteAll.title'),
    description: t('settings.deleteAll.text'),
    confirmLabel: t('settings.deleteAll.continue'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
  }) && await confirm({
    title: t('settings.deleteAll.sureTitle'),
    description: t('settings.deleteAll.sureText'),
    confirmLabel: t('settings.deleteAll.confirm'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
  })
  if (!sure) return

  deleting.value = true
  try {
    lists.deleteAllData()
    await deleteAllImages().catch(() => {
      // Without IndexedDB there are no images to delete.
    })
    toast.show({ title: t('settings.deleteAll.done'), tone: 'success' })
  }
  finally {
    deleting.value = false
    await measureUsage()
  }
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

  &__card
    display: grid
    gap: space(6)

    h2
      font-size: font-size(xl)

  &__group
    display: grid
    gap: space(2)

    h3
      font-size: font-size(md)

  &__hint
    color: color(text-muted)

  &__actions
    display: flex
    flex-wrap: wrap
    gap: space(2)
    margin-top: space(2)
</style>
