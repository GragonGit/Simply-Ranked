<template>
  <UiDialog
    v-model:open="open"
    :title="$t('list.editTitle')"
    :close-label="$t('common.close')"
  >
    <form
      :id="formId"
      class="list-details"
      novalidate
      @submit.prevent="save"
    >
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
import type { RankingList } from '~/persistence/schema'

const props = defineProps<{ list: RankingList }>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
const lists = useListsStore()
const formId = useId()
const title = ref('')
const description = ref('')
const submitted = ref(false)

watch(open, (isOpen) => {
  if (!isOpen) return
  title.value = props.list.title
  description.value = props.list.description ?? ''
  submitted.value = false
})

const titleError = computed(() => (submitted.value && !title.value.trim() ? t('create.titleRequired') : undefined))

function save() {
  submitted.value = true
  if (!title.value.trim()) return
  lists.updateList(props.list.id, { title: title.value, description: description.value })
  open.value = false
}
</script>

<style lang="sass" scoped>
.list-details
  display: grid
  gap: space(4)
</style>
