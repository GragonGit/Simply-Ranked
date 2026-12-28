<template>
  <UiDialog
    v-model:open="open"
    :title="$t('itemDialog.title')"
    :close-label="$t('common.close')"
    @close-auto-focus="onCloseAutoFocus"
  >
    <form
      :id="formId"
      ref="form"
      class="edit-item"
      novalidate
      @submit.prevent="save"
      @paste="picker?.paste($event)"
    >
      <UiField
        :label="$t('itemDialog.name')"
        :error="nameError"
        required
      >
        <UiInput
          v-model="name"
          :maxlength="LIMITS.itemName"
          autocomplete="off"
        />
      </UiField>
      <UiField
        :label="$t('itemDialog.description')"
        :error="descriptionError"
      >
        <UiInput
          v-model="description"
          :maxlength="LIMITS.itemDescription"
          autocomplete="off"
        />
      </UiField>
      <ImagePicker
        ref="picker"
        v-model="image"
        :name="name.trim() || item?.name || ''"
      />
    </form>
    <template #footer>
      <!-- A wrapper of our own, see the note in ListCard.vue. -->
      <span class="edit-item__delete">
        <UiIconButton
          variant="danger"
          icon="lucide:trash-2"
          :label="$t('itemDialog.delete')"
          @click="remove"
        />
      </span>
      <UiButton
        class="edit-item__cancel"
        variant="ghost"
        @click="open = false"
      >
        {{ $t('common.cancel') }}
      </UiButton>
      <UiButton
        type="submit"
        variant="primary"
        :form="formId"
        :loading="saving || picker?.processing"
      >
        {{ $t('common.save') }}
      </UiButton>
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
import type { ItemId } from '#engine'
import { saveImage } from '~/persistence/images'
import type { ItemImage, RankingList } from '~/persistence/schema'
import type { PickedImage } from '~/utils/pickedImage'

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  list: RankingList
  itemId: ItemId | null
}>()

const emit = defineEmits<{
  /** The item was deleted and the dialog closed. Its button is gone, so the page moves focus. */
  deleted: []
}>()

const { t } = useI18n()
const lists = useListsStore()
const confirm = useConfirm()
const toast = useToast()
const formId = useId()
const form = useTemplateRef<HTMLFormElement>('form')
const picker = useTemplateRef('picker')

const item = computed(() => props.list.items.find(entry => entry.id === props.itemId))
const name = ref('')
const description = ref('')
const image = shallowRef<PickedImage>()
const attempted = ref(false)
const saving = ref(false)

// Every time it opens, the dialog starts from the item as it is now.
watch(open, (isOpen) => {
  if (!isOpen || !item.value) return
  name.value = item.value.name
  description.value = item.value.description ?? ''
  image.value = item.value.image
  attempted.value = false
}, { immediate: true })

// Another tab may delete the item meanwhile.
watch(item, (current) => {
  if (!current) open.value = false
})

const nameError = computed(() => {
  const value = name.value.trim()
  if (!value) return attempted.value ? t('itemDialog.errors.nameRequired') : undefined
  if (value.length > LIMITS.itemName) return t('createList.errors.tooLong', { max: LIMITS.itemName })
  const taken = props.list.items.find(other => other.id !== props.itemId && nameKey(other.name) === nameKey(value))
  return taken ? t('itemDialog.errors.nameTaken', { name: taken.name }) : undefined
})

const descriptionError = computed(() =>
  description.value.trim().length > LIMITS.itemDescription ? t('createList.errors.tooLong', { max: LIMITS.itemDescription }) : undefined)

async function save() {
  attempted.value = true
  if (!item.value || saving.value || picker.value?.processing) return
  if (!name.value.trim() || nameError.value || descriptionError.value) {
    await nextTick()
    form.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    return
  }
  const itemId = item.value.id
  saving.value = true
  try {
    const stored = await store(image.value)
    lists.updateItem(props.list.id, itemId, { name: name.value.trim(), description: description.value.trim() || undefined, image: stored })
    open.value = false
  }
  catch (error) {
    toast.show({ title: t('imagePicker.errors.saveFailed'), description: isStorageFull(error) ? t('saving.full') : undefined, tone: 'danger' })
  }
  finally {
    saving.value = false
  }
}

/** A picked image is only stored now, so a cancelled dialog leaves nothing behind. */
async function store(picked: PickedImage | undefined): Promise<ItemImage | undefined> {
  if (picked?.kind !== 'new') return picked
  return { kind: 'stored', key: await saveImage(picked.image), position: picked.position }
}

/** What deleting does to the ranking depends on the status (docs/DESIGN.md §4.9). */
const CONSEQUENCES = {
  'new': 'itemDialog.deleteConfirm.new',
  'in-progress': 'itemDialog.deleteConfirm.inProgress',
  'ranked': 'itemDialog.deleteConfirm.ranked',
} as const

/** The item was deleted, and the dialog is closing. */
let deleted = false

async function remove() {
  const current = item.value
  if (!current) return
  const confirmed = await confirm({
    title: t('itemDialog.deleteConfirm.title', { name: current.name }),
    description: t(CONSEQUENCES[lists.analysis(props.list.id).status]),
    confirmLabel: t('lists.delete'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
  })
  if (!confirmed) return
  deleted = true
  open.value = false
  lists.deleteItem(props.list.id, current.id)
}

function onCloseAutoFocus(event: Event) {
  if (!deleted) return
  event.preventDefault()
  emit('deleted')
  deleted = false
}
</script>

<style lang="sass" scoped>
.edit-item
  display: grid
  gap: space(4)

// Away from Save, so it isn't hit by mistake.
.edit-item__delete
  margin-inline-end: auto

// So the buttons fit on one line in every language. The X at the top does the same.
.edit-item__cancel
  @include bp-down(sm)
    display: none
</style>
