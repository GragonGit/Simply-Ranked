<template>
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
</template>

<script setup lang="ts">
const title = defineModel<string>('title', { required: true })
const description = defineModel<string>('description', { required: true })

const props = defineProps<{
  /** An empty title only counts as a mistake once saving was tried. */
  attempted?: boolean
}>()

const { t } = useI18n()

const titleError = computed(() => {
  const value = title.value.trim()
  if (!value) return props.attempted ? t('createList.errors.titleRequired') : undefined
  return value.length > LIMITS.listTitle ? t('createList.errors.tooLong', { max: LIMITS.listTitle }) : undefined
})

const descriptionError = computed(() =>
  description.value.trim().length > LIMITS.listDescription ? t('createList.errors.tooLong', { max: LIMITS.listDescription }) : undefined)

defineExpose({
  valid: computed(() => Boolean(title.value.trim()) && !titleError.value && !descriptionError.value),
})
</script>
