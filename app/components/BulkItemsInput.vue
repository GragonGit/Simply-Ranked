<template>
  <div class="bulk-items">
    <UiField
      :label="$t('bulk.label')"
      :hint="$t('bulk.hint')"
      :error="error"
      required
    >
      <UiTextarea
        v-model="text"
        :rows="8"
        :max-rows="16"
        :placeholder="$t('bulk.placeholder')"
      />
    </UiField>

    <div
      v-if="problems.duplicates.length > 0"
      class="bulk-items__fix"
    >
      <UiButton
        size="sm"
        icon="lucide:list-x"
        @click="removeDuplicates"
      >
        {{ $t('bulk.removeDuplicates') }}
      </UiButton>
    </div>

    <p class="bulk-items__summary">
      {{ $t('bulk.count', items.length) }} · {{ $t('bulk.estimate', estimate) }}
    </p>
    <p
      v-if="items.length > LIMITS.largeList && !problems.tooMany"
      class="bulk-items__warning"
    >
      <UiIcon name="lucide:triangle-alert" />
      {{ $t('bulk.large', estimate) }}
    </p>

    <UiFileDrop
      :label="$t('bulk.drop')"
      :hint="fileError ?? $t('bulk.dropHint')"
      accept=".txt,.csv"
      icon="lucide:file-text"
      @select="onSelect"
      @reject="fileError = $t('bulk.wrongFile')"
    />
  </div>
</template>

<script setup lang="ts">
import type { BulkItems } from '~/composables/useBulkItems'

const props = defineProps<{
  bulk: BulkItems
  /** Shown when nothing was entered but something has to be, e.g. after a failed save. */
  requiredError?: string
}>()

const { t } = useI18n()
// The composable's refs, unwrapped in the template like the component's own.
const { text, items, problems, estimate, removeDuplicates } = props.bulk

const fileError = ref<string>()

function onSelect([file]: File[]) {
  fileError.value = undefined
  if (file) void props.bulk.addFile(file)
}

const error = computed(() => {
  const messages = [
    problems.value.tooMany && t('bulk.tooMany', { max: LIMITS.maxItems }),
    problems.value.tooLong.length > 0 && t('bulk.tooLong', {
      lines: problems.value.tooLong.join(', '),
      name: LIMITS.itemNameLength,
      description: LIMITS.itemDescriptionLength,
    }),
    problems.value.duplicates.length > 0 && t('bulk.duplicates', { names: problems.value.duplicates.join(', ') }),
    items.value.length === 0 && props.requiredError,
  ].filter(Boolean)
  return messages.length > 0 ? messages.join(' ') : undefined
})
</script>

<style lang="sass" scoped>
.bulk-items
  display: grid
  gap: space(3)

  &__summary
    font-size: font-size(sm)
    color: color(text-muted)

  &__warning
    display: flex
    gap: space(2)
    align-items: center
    font-size: font-size(sm)
    color: color(warning)
</style>
