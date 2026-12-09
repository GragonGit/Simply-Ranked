<template>
  <form
    ref="form"
    class="new-list"
    novalidate
    @submit.prevent="save"
  >
    <h1>{{ $t('pages.newList') }}</h1>

    <UiCard
      as="section"
      class="new-list__card"
    >
      <UiField
        :label="$t('createList.title')"
        :error="titleError"
        required
      >
        <UiInput
          v-model="title"
          :maxlength="LIMITS.listTitle"
          autocomplete="off"
        />
      </UiField>
      <UiField
        :label="$t('createList.description')"
        :error="descriptionError"
      >
        <UiTextarea
          v-model="description"
          :maxlength="LIMITS.listDescription"
          :rows="2"
          :max-rows="6"
        />
      </UiField>
    </UiCard>

    <UiCard
      as="section"
      class="new-list__card"
    >
      <UiField
        :label="$t('createList.items')"
        :hint="$t('createList.itemsHint')"
        :error="itemsError"
      >
        <UiTextarea
          v-model="itemText"
          :rows="8"
          :max-rows="20"
          spellcheck="false"
        />
      </UiField>

      <p
        v-if="items.length > 0"
        class="new-list__summary"
        :class="{ 'new-list__summary--large': large }"
      >
        <UiIcon
          v-if="large"
          name="lucide:triangle-alert"
        />
        {{ summary }}
      </p>

      <div
        v-if="check.duplicates.length > 0"
        class="new-list__duplicates"
      >
        <ul class="new-list__names">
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
          {{ $t('createList.removeDuplicates') }}
        </UiButton>
      </div>

      <UiFileDrop
        :label="$t('createList.file')"
        :hint="$t('createList.fileHint')"
        accept=".txt,.csv"
        icon="lucide:file-text"
        @select="loadFile"
        @reject="toast.show({ title: $t('createList.fileWrongType'), tone: 'danger' })"
      />
    </UiCard>

    <div class="new-list__actions">
      <UiButton
        to="/"
        variant="ghost"
      >
        {{ $t('common.cancel') }}
      </UiButton>
      <UiButton
        type="submit"
        variant="primary"
        icon="lucide:check"
        :loading="saving"
      >
        {{ $t('createList.create') }}
      </UiButton>
    </div>
  </form>
</template>

<script setup lang="ts">
import { estimateDuels } from '#engine'
import type { ItemProblem } from '~/utils/itemText'

const { t } = useI18n()
const lists = useListsStore()
const toast = useToast()

useHead({ title: () => t('pages.newList') })

const title = ref('')
const description = ref('')
const itemText = ref('')
// The title only complains about being empty once saving was tried.
const attempted = ref(false)
const saving = ref(false)
const form = useTemplateRef<HTMLFormElement>('form')

const items = computed(() => parseItemText(itemText.value))
const check = computed(() => checkItems(items.value))
const duels = computed(() => estimateDuels(items.value.length))

const large = computed(() => items.value.length > LIMITS.itemsWarning)

const summary = computed(() => {
  const count = t('lists.items', items.value.length)
  if (items.value.length < LIMITS.minItems) return `${count} · ${t('createList.needMore')}`
  if (large.value) return `${count} · ${t('createList.large', { count: duels.value })}`
  return `${count} · ${t('createList.duels', duels.value)}`
})

const titleError = computed(() => {
  const value = title.value.trim()
  if (!value) return attempted.value ? t('createList.errors.titleRequired') : undefined
  return value.length > LIMITS.listTitle ? t('createList.errors.tooLong', { max: LIMITS.listTitle }) : undefined
})

const descriptionError = computed(() =>
  description.value.trim().length > LIMITS.listDescription ? t('createList.errors.tooLong', { max: LIMITS.listDescription }) : undefined)

const itemsError = computed(() => {
  const { problems: [problem], duplicates, tooMany } = check.value
  if (tooMany) return t('createList.errors.tooMany', { max: LIMITS.maxItems })
  if (problem) return problemMessage(problem)
  return duplicates.length > 0 ? t('createList.errors.duplicates', duplicates.length) : undefined
})

function problemMessage({ kind, line }: ItemProblem) {
  switch (kind) {
    case 'no-name': return t('createList.errors.noName', { line })
    case 'name-too-long': return t('createList.errors.nameTooLong', { line, max: LIMITS.itemName })
    case 'description-too-long': return t('createList.errors.descriptionTooLong', { line, max: LIMITS.itemDescription })
  }
}

function removeDuplicates() {
  itemText.value = removeDuplicateLines(itemText.value)
}

async function loadFile([file]: File[]) {
  if (!file) return
  if (file.size > MAX_ITEM_FILE_BYTES) {
    toast.show({ title: t('createList.fileTooLarge'), tone: 'danger' })
    return
  }
  let text: string
  try {
    text = decodeText(await file.arrayBuffer())
  }
  catch {
    toast.show({ title: t('createList.fileUnreadable'), tone: 'danger' })
    return
  }
  const added = /\.csv$/i.test(file.name) ? itemTextFromCsv(text) : text.trim()
  const current = itemText.value.trimEnd()
  itemText.value = current ? `${current}\n${added}` : added
}

async function save() {
  // The list is saved at once, but opening it takes a moment, long enough for a double click to save it twice.
  if (saving.value) return
  attempted.value = true
  if (titleError.value || descriptionError.value || itemsError.value) {
    await nextTick()
    form.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    return
  }
  saving.value = true
  const list = lists.createList({
    title: title.value.trim(),
    ...(description.value.trim() ? { description: description.value.trim() } : {}),
    items: items.value.map(({ name, description }) => ({ name, ...(description ? { description } : {}) })),
  })
  await navigateTo(`/lists/${list.id}`)
}
</script>

<style lang="sass" scoped>
.new-list
  display: grid
  gap: space(6)
  max-width: token(width, content)
  margin-inline: auto

  &__card
    display: grid
    gap: space(4)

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

  &__actions
    display: flex
    flex-wrap: wrap
    gap: space(2)
    justify-content: flex-end
</style>
