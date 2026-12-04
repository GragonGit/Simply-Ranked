<template>
  <UiDialog
    v-model:open="open"
    :title="$t('export.rankingTitle')"
    :description="analysis.status === 'ranked' ? undefined : $t('export.provisionalNote')"
    :close-label="$t('common.close')"
  >
    <div class="ranking-export">
      <UiSegmentedControl
        v-model="format"
        :label="$t('export.format')"
        :options="formatOptions"
      />
      <UiField :label="$t('export.preview')">
        <UiTextarea
          :model-value="content"
          readonly
          :rows="8"
          :max-rows="8"
          class="ranking-export__preview"
        />
      </UiField>
    </div>

    <template #footer>
      <UiButton
        icon="lucide:copy"
        @click="copy"
      >
        {{ $t('export.copy') }}
      </UiButton>
      <UiButton
        variant="primary"
        icon="lucide:download"
        @click="download"
      >
        {{ $t('export.download') }}
      </UiButton>
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
import type { Analysis } from '#engine'
import { exportFileName, slugify } from '~/persistence/exchange'
import type { RankingList } from '~/persistence/schema'

const props = defineProps<{
  list: RankingList
  analysis: Analysis
}>()

const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const toast = useToast()

const format = ref<RankingFormat>('text')
const formatOptions = computed(() => [
  { value: 'text' as const, label: t('export.formats.text') },
  { value: 'markdown' as const, label: t('export.formats.markdown') },
  { value: 'csv' as const, label: t('export.formats.csv') },
])

const ranking = computed((): RankingExport => {
  const items = new Map(props.list.items.map(item => [item.id, item]))
  const row = (id: string, rank: number | null): RankingRow => {
    const item = items.get(id)!
    return { rank, name: item.name, ...(item.description ? { description: item.description } : {}) }
  }
  return {
    title: props.list.title,
    provisional: props.analysis.status !== 'ranked',
    rows: [
      ...props.analysis.chain.map((id, index) => row(id, index + 1)),
      ...props.analysis.unplaced.map(({ id }) => row(id, null)),
    ],
  }
})

const content = computed(() => formatRanking(format.value, ranking.value, {
  provisional: t('ranking.provisional'),
  notPlaced: t('ranking.notPlaced'),
}))

async function copy() {
  try {
    await navigator.clipboard.writeText(content.value)
    toast.show({ title: t('export.copied'), tone: 'success' })
  }
  catch {
    toast.show({ title: t('export.copyFailed'), tone: 'danger' })
  }
}

function download() {
  const slug = slugify(props.list.title, 'ranking') + (ranking.value.provisional ? `-${slugify(t('ranking.provisional'), 'provisional')}` : '')
  const { extension, type } = RANKING_FILE_TYPES[format.value]
  downloadFile(exportFileName(slug, extension, new Date()), content.value, type)
}
</script>

<style lang="sass" scoped>
.ranking-export
  display: grid
  gap: space(4)

  &__preview :deep(textarea)
    font-family: font(family-mono)
    font-size: font-size(sm)
    white-space: pre
</style>
