<template>
  <UiDialog
    v-model:open="open"
    :title="$t('listPage.editTitle')"
    :close-label="$t('common.close')"
  >
    <form
      :id="formId"
      ref="form"
      class="edit-list"
      novalidate
      @submit.prevent="save"
    >
      <ListDetailsFields
        ref="details"
        v-model:title="title"
        v-model:description="description"
        :attempted="attempted"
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
        :form="formId"
      >
        {{ $t('common.save') }}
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
const details = useTemplateRef('details')

const title = ref('')
const description = ref('')
const attempted = ref(false)

// Every time it opens, the dialog starts from the list as it is now.
watch(open, (isOpen) => {
  if (!isOpen) return
  title.value = props.list.title
  description.value = props.list.description ?? ''
  attempted.value = false
}, { immediate: true })

async function save() {
  attempted.value = true
  if (!details.value?.valid) {
    await nextTick()
    form.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    return
  }
  lists.updateList(props.list.id, { title: title.value.trim(), description: description.value.trim() || undefined })
  open.value = false
}
</script>

<style lang="sass" scoped>
.edit-list
  display: grid
  gap: space(4)
</style>
