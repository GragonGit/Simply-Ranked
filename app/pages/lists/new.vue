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
      <ListDetailsFields
        ref="details"
        v-model:title="title"
        v-model:description="description"
        :attempted="attempted"
      />
    </UiCard>

    <UiCard
      as="section"
      class="new-list__card"
    >
      <ItemTextField
        ref="itemField"
        v-model="itemText"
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
const { t } = useI18n()
const lists = useListsStore()

useHead({ title: () => t('pages.newList') })

const title = ref('')
const description = ref('')
const itemText = ref('')
const attempted = ref(false)
const saving = ref(false)
const form = useTemplateRef<HTMLFormElement>('form')
const details = useTemplateRef('details')
const itemField = useTemplateRef('itemField')

async function save() {
  // The list is saved at once, but opening it takes a moment, long enough for a double click to save it twice.
  if (saving.value) return
  attempted.value = true
  if (!details.value?.valid || !itemField.value?.valid) {
    await nextTick()
    form.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    return
  }
  saving.value = true
  const list = lists.createList({
    title: title.value.trim(),
    ...(description.value.trim() ? { description: description.value.trim() } : {}),
    items: itemField.value.items,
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

  &__actions
    display: flex
    flex-wrap: wrap
    gap: space(2)
    justify-content: flex-end
</style>
