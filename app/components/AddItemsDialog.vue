<template>
  <UiDialog
    v-model:open="open"
    :title="$t('listPage.addItems')"
    :close-label="$t('common.close')"
    size="lg"
    :close-on-outside-click="false"
  >
    <form
      :id="formId"
      ref="form"
      class="add-items"
      novalidate
      @submit.prevent="add"
    >
      <ItemTextField
        ref="itemField"
        v-model="text"
        :existing-names="existingNames"
      />
    </form>
    <template #footer>
      <UiButton
        variant="ghost"
        @click="open = false"
      >
        {{ $t('common.cancel') }}
      </UiButton>
      <UiButton
        type="submit"
        variant="primary"
        icon="lucide:plus"
        :form="formId"
      >
        {{ $t('listPage.add') }}
      </UiButton>
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
import type { RankingList } from '~/persistence/schema'

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  list: RankingList
}>()

const lists = useListsStore()
const formId = useId()
const form = useTemplateRef<HTMLFormElement>('form')
const itemField = useTemplateRef('itemField')

const text = ref('')
const existingNames = computed(() => props.list.items.map(item => item.name))

watch(open, (isOpen) => {
  if (isOpen) text.value = ''
})

async function add() {
  const items = itemField.value?.items ?? []
  if (!itemField.value?.valid || items.length === 0) {
    await nextTick()
    form.value?.querySelector<HTMLElement>('textarea')?.focus()
    return
  }
  lists.addItems(props.list.id, items)
  open.value = false
}
</script>

<style lang="sass" scoped>
.add-items
  display: grid
  gap: space(4)
</style>
