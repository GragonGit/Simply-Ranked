<template>
  <UiDialog
    v-model:open="open"
    :title="$t('list.editItem')"
    :close-label="$t('common.close')"
  >
    <form
      :id="formId"
      class="item-dialog"
      novalidate
      @submit.prevent="save"
    >
      <UiField
        :label="$t('list.itemName')"
        :error="nameError"
        required
      >
        <UiInput
          v-model="name"
          :maxlength="LIMITS.itemNameLength"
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
          :max-rows="5"
          :maxlength="LIMITS.itemDescriptionLength"
        />
      </UiField>
      <ImagePicker
        v-model="image"
        :name="name || item?.name || ''"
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
      >
        {{ $t('common.save') }}
      </UiButton>
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
import type { Item, ItemImage, RankingList } from '~/persistence/schema'

const props = defineProps<{
  list: RankingList
  item: Item | null
}>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
const lists = useListsStore()
const formId = useId()
const name = ref('')
const description = ref('')
const image = shallowRef<ItemImage | null>(null)
const submitted = ref(false)

watch(open, (isOpen) => {
  if (!isOpen || !props.item) return
  name.value = props.item.name
  description.value = props.item.description ?? ''
  image.value = props.item.image ?? null
  submitted.value = false
})

const nameTaken = computed(() => props.list.items.some(item =>
  item.id !== props.item?.id && item.name.toLocaleLowerCase() === name.value.trim().toLocaleLowerCase()))

const nameError = computed(() => {
  if (nameTaken.value) return t('list.nameTaken')
  return submitted.value && !name.value.trim() ? t('list.nameRequired') : undefined
})

function save() {
  submitted.value = true
  if (!props.item || !name.value.trim() || nameTaken.value) return
  lists.updateItem(props.list.id, props.item.id, { name: name.value, description: description.value || null, image: image.value })
  open.value = false
}
</script>

<style lang="sass" scoped>
.item-dialog
  display: grid
  gap: space(4)
</style>
