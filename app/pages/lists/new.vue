<template>
  <form
    class="create"
    novalidate
    @submit.prevent="save"
  >
    <h1>{{ $t('pages.newList') }}</h1>

    <UiField
      :label="$t('create.title')"
      :error="titleError"
      required
    >
      <UiInput
        v-model="title"
        :maxlength="LIMITS.titleLength"
        autocomplete="off"
      />
    </UiField>

    <UiField
      :label="$t('create.description')"
      :hint="$t('create.optional')"
    >
      <UiTextarea
        v-model="description"
        :rows="2"
        :max-rows="6"
        :maxlength="LIMITS.listDescriptionLength"
      />
    </UiField>

    <BulkItemsInput
      :bulk="bulk"
      :required-error="submitted ? $t('create.itemsRequired') : undefined"
    />

    <footer class="create__actions">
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
      >
        {{ $t('create.save') }}
      </UiButton>
    </footer>
  </form>
</template>

<script setup lang="ts">
const { t } = useI18n()
useHead({ title: () => t('pages.newList') })

const lists = useListsStore()
const title = ref('')
const description = ref('')
const bulk = useBulkItems()
const submitted = ref(false)

const titleError = computed(() => (submitted.value && !title.value.trim() ? t('create.titleRequired') : undefined))

async function save() {
  submitted.value = true
  if (!title.value.trim() || !bulk.valid.value) {
    await nextTick()
    document.querySelector<HTMLElement>('.create [aria-invalid="true"]')?.focus()
    return
  }

  const firstList = lists.meta.listIds.length === 0
  const id = lists.createList(
    { title: title.value, description: description.value },
    bulk.items.value.map(({ name, description }) => ({ name, description })),
  )
  // Asked in context, when there is something worth keeping (docs/DESIGN.md §5.6).
  if (firstList) void navigator.storage?.persist?.()
  await navigateTo(`/lists/${id}`)
}
</script>

<style lang="sass" scoped>
.create
  display: grid
  gap: space(5)
  max-width: token(width, content)
  margin-inline: auto

  &__actions
    display: flex
    flex-wrap: wrap
    gap: space(3)
    justify-content: flex-end
</style>
