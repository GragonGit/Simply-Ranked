<template>
  <UiNotice
    v-if="damaged.length > 0"
    tone="warning"
    icon="lucide:triangle-alert"
    :title="$t('unreadable.damaged.title', damaged.length)"
  >
    <p v-if="names(damaged)">
      {{ $t('unreadable.names', { names: names(damaged) }) }}
    </p>
    <p>{{ $t('unreadable.damaged.text', damaged.length) }}</p>
    <template #actions>
      <UiButton
        size="sm"
        :disabled="busy"
        @click="remove"
      >
        {{ $t('lists.delete') }}
      </UiButton>
      <UiButton
        size="sm"
        variant="primary"
        icon="lucide:archive-arrow-up"
        :loading="busy"
        @click="emit('recover')"
      >
        {{ $t('unreadable.damaged.recover') }}
      </UiButton>
    </template>
  </UiNotice>

  <UiNotice
    v-if="newer.length > 0"
    tone="warning"
    icon="lucide:triangle-alert"
    :title="$t('unreadable.newer.title', newer.length)"
  >
    <p v-if="names(newer)">
      {{ $t('unreadable.names', { names: names(newer) }) }}
    </p>
    <p>{{ $t('unreadable.newer.text', newer.length) }}</p>
    <template #actions>
      <UiButton
        size="sm"
        variant="primary"
        :loading="reloading"
        @click="reload"
      >
        {{ $t('update.reload') }}
      </UiButton>
    </template>
  </UiNotice>
</template>

<script setup lang="ts">
import type { SkippedList } from '~/persistence/lists'

defineProps<{
  /** While a backup is read. */
  busy: boolean
}>()

const emit = defineEmits<{
  recover: []
  /** The damaged lists were deleted, and the button that had the focus with them. */
  deleted: []
}>()

const { t, locale } = useI18n()
const lists = useListsStore()
const confirm = useConfirm()
const { reloading, reload } = useReloadApp()

const damaged = computed(() => lists.skipped.filter(({ reason }) => reason === 'damaged'))
const newer = computed(() => lists.skipped.filter(({ reason }) => reason === 'newer'))

/** Empty unless every list still has a readable title. */
function names(skipped: readonly SkippedList[]) {
  if (skipped.some(({ title }) => !title?.trim())) return ''
  return new Intl.ListFormat(locale.value).format(skipped.map(({ title }) => t('answer.quote', { answer: title })))
}

async function remove() {
  const confirmed = await confirm({
    title: t('unreadable.deleteConfirm.title', damaged.value.length),
    description: t('unreadable.deleteConfirm.text'),
    confirmLabel: t('lists.delete'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
  })
  if (!confirmed) return
  lists.deleteDamaged()
  emit('deleted')
}
</script>
