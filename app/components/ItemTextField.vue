<template>
  <UiField
    :label="label ?? $t('itemInput.items')"
    :hint="$t('itemInput.hint')"
    :error="error"
  >
    <UiTextarea
      ref="field"
      v-model="text"
      :rows="8"
      :max-rows="20"
      spellcheck="false"
    />
  </UiField>

  <p
    v-if="items.length > 0"
    ref="summaryLine"
    tabindex="-1"
    class="item-text__summary"
    :class="{ 'item-text__summary--large': large }"
  >
    <UiIcon
      v-if="large"
      name="lucide:triangle-alert"
    />
    {{ summary }}
  </p>

  <div
    v-if="check.duplicates.length > 0"
    class="item-text__duplicates"
  >
    <ul class="item-text__names">
      <li
        v-for="name in check.duplicates"
        :key="name"
      >
        <UiBadge tone="danger">
          {{ name }}
        </UiBadge>
      </li>
    </ul>
    <UiButton
      size="sm"
      icon="lucide:list-x"
      @click="removeDuplicates"
    >
      {{ $t('itemInput.removeDuplicates') }}
    </UiButton>
  </div>

  <UiFileDrop
    :label="$t('itemInput.file')"
    :hint="$t('itemInput.fileHint')"
    accept=".txt,.csv"
    icon="lucide:file-text"
    @select="loadFile"
    @reject="toast.show({ title: $t('itemInput.fileWrongType'), tone: 'danger' })"
  />
</template>

<script setup lang="ts">
import { estimateDuels } from '#engine'
import type { NewItem } from '~/stores/lists'
import type { ItemProblem } from '~/utils/itemText'

// The "one item per line" input of the create page and of "Add items" (docs/DESIGN.md §3.3, §3.4).
const text = defineModel<string>({ required: true })

const props = withDefaults(defineProps<{
  label?: string
  /** Names already in the list: they count as duplicates, and the estimate covers only the new items. */
  existingNames?: readonly string[]
}>(), {
  existingNames: () => [],
})

const { t } = useI18n()
const toast = useToast()

const summaryLine = useTemplateRef<HTMLElement>('summaryLine')
const field = useTemplateRef<{ $el: HTMLElement }>('field')

const items = computed(() => parseItemText(text.value))
const check = computed(() => checkItems(items.value, props.existingNames))
const adding = computed(() => props.existingNames.length > 0)
const total = computed(() => props.existingNames.length + items.value.length)
const duels = computed(() => estimateDuels(items.value.length, props.existingNames.length))
const large = computed(() => total.value > LIMITS.itemsWarning)

const summary = computed(() => {
  const count = t('lists.items', items.value.length)
  if (total.value < LIMITS.minItems) return `${count} · ${t('itemInput.needMore')}`
  if (large.value) return `${count} · ${t(adding.value ? 'itemInput.largeMore' : 'itemInput.large', { count: duels.value })}`
  return `${count} · ${t(adding.value ? 'itemInput.moreDuels' : 'itemInput.duels', duels.value)}`
})

const error = computed(() => {
  const { problems: [problem], duplicates, tooMany } = check.value
  if (tooMany) return t('itemInput.errors.tooMany', { max: LIMITS.maxItems })
  if (problem) return problemMessage(problem)
  return duplicates.length > 0 ? t('itemInput.errors.duplicates', duplicates.length) : undefined
})

function problemMessage({ kind, line }: ItemProblem) {
  switch (kind) {
    case 'no-name': return t('itemInput.errors.noName', { line })
    case 'name-too-long': return t('itemInput.errors.nameTooLong', { line, max: LIMITS.itemName })
    case 'description-too-long': return t('itemInput.errors.descriptionTooLong', { line, max: LIMITS.itemDescription })
    case 'bad-image': return t('itemInput.errors.badImage', { line })
  }
}

/** The button goes with the duplicates, so the new count takes the focus. */
async function removeDuplicates() {
  text.value = removeDuplicateLines(text.value, props.existingNames)
  await nextTick()
  ;(summaryLine.value ?? field.value?.$el.querySelector('textarea'))?.focus()
}

async function loadFile([file]: File[]) {
  if (!file) return
  if (file.size > MAX_ITEM_FILE_BYTES) {
    toast.show({ title: t('itemInput.fileTooLarge'), tone: 'danger' })
    return
  }
  let content: string
  try {
    content = decodeText(await file.arrayBuffer())
  }
  catch {
    toast.show({ title: t('itemInput.fileUnreadable'), tone: 'danger' })
    return
  }
  const added = /\.csv$/i.test(file.name) ? itemTextFromCsv(content) : content.trim()
  const current = text.value.trimEnd()
  text.value = current ? `${current}\n${added}` : added
}

defineExpose({
  /** The items as entered, without line numbers. Image links count only while `valid`. */
  items: computed((): NewItem[] => items.value.map(({ name, description, image }) => {
    const url = image && imageUrl(image)
    return { name, ...(description ? { description } : {}), ...(url ? { image: { kind: 'url', url } } : {}) }
  })),
  valid: computed(() => !error.value),
})
</script>

<style lang="sass" scoped>
.item-text
  &__summary
    display: flex
    gap: space(2)
    align-items: center
    font-size: font-size(sm)
    color: color(text-muted)

    &--large
      color: color(warning)

  &__duplicates
    display: grid
    gap: space(3)
    justify-items: start

  &__names
    display: flex
    flex-wrap: wrap
    gap: space(2)
    padding: 0
    list-style: none
</style>
