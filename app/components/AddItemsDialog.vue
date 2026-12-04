<template>
  <UiDialog
    v-model:open="open"
    :title="$t('list.addItems')"
    :close-label="$t('common.close')"
    size="lg"
  >
    <form
      :id="formId"
      novalidate
      @submit.prevent="add"
    >
      <BulkItemsInput
        :bulk="bulk"
        :required-error="submitted ? $t('create.itemsRequired') : undefined"
      />
    </form>

    <template #footer>
      <UiButton @click="open = false">
        {{ $t('common.cancel') }}
      </UiButton>
      <UiButton
        type="submit"
        :form="formId"
        variant="primary"
        icon="lucide:list-plus"
      >
        {{ $t('list.add') }}
      </UiButton>
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
import type { RankingList } from '~/persistence/schema'

const props = defineProps<{ list: RankingList }>()
const open = defineModel<boolean>('open', { default: false })

const lists = useListsStore()
const formId = useId()
const submitted = ref(false)
// The estimate counts only the new items, placed into the items already there.
const bulk = useBulkItems({
  existingNames: () => props.list.items.map(item => item.name),
  chainSize: () => props.list.items.length,
})

watch(open, (isOpen) => {
  if (!isOpen) return
  bulk.text.value = ''
  submitted.value = false
})

function add() {
  submitted.value = true
  if (!bulk.valid.value) return
  lists.addItems(props.list.id, bulk.items.value.map(({ name, description }) => ({ name, description })))
  open.value = false
}
</script>
