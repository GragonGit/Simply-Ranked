<template>
  <fieldset class="image-picker">
    <legend class="image-picker__legend">
      {{ $t('images.label') }}
    </legend>

    <div class="image-picker__preview">
      <ItemAvatar
        :name="name"
        :image="image"
        size="lg"
      />
      <UiButton
        v-if="image"
        variant="ghost"
        size="sm"
        icon="lucide:image-off"
        @click="image = null"
      >
        {{ $t('images.remove') }}
      </UiButton>
    </div>

    <UiFileDrop
      :label="$t('images.drop')"
      :hint="$t('images.dropHint')"
      accept="image/*"
      icon="lucide:image-plus"
      :disabled="busy"
      @select="([file]) => file && upload(file)"
      @reject="problem = $t('images.notAnImage')"
    />

    <UiField
      :label="$t('images.url')"
      :error="urlError"
    >
      <div class="image-picker__url">
        <UiInput
          v-model="url"
          type="url"
          placeholder="https://"
          @keydown.enter.prevent="useUrl"
        />
        <UiButton @click="useUrl">
          {{ $t('images.useUrl') }}
        </UiButton>
      </div>
    </UiField>

    <p
      v-if="busy || problem"
      class="image-picker__status"
      :class="{ 'image-picker__status--problem': problem }"
      role="status"
    >
      <UiSpinner
        v-if="busy"
        size="sm"
      />
      {{ busy ? $t('images.processing') : problem }}
    </p>
  </fieldset>
</template>

<script setup lang="ts">
import { saveUploadedImage } from '~/persistence/images'
import type { ItemImage } from '~/persistence/schema'

/** The image being picked; null for none. Uploads are stored right away (an unused one is cleaned up later). */
const image = defineModel<ItemImage | null>({ default: null })

defineProps<{
  /** The item's name, for the preview without an image. */
  name: string
}>()

const { t } = useI18n()
const url = ref('')
const urlError = ref<string>()
const busy = ref(false)
const problem = ref<string>()

async function upload(file: Blob) {
  busy.value = true
  problem.value = undefined
  try {
    image.value = { kind: 'stored', key: await saveUploadedImage(file) }
  }
  catch (error) {
    const reason = error instanceof ImageProcessingError ? error.problem : 'save-failed'
    problem.value = reason === 'too-large'
      ? t('images.tooLarge', { size: LIMITS.imageInputBytes / 1024 / 1024 })
      : reason === 'unreadable' ? t('images.notAnImage') : t('images.saveFailed')
  }
  finally {
    busy.value = false
  }
}

/** Only http(s) links: the image stays where it is and is loaded from there (docs/DESIGN.md §6). */
function useUrl() {
  const value = url.value.trim()
  let parsed: URL | null = null
  try {
    parsed = new URL(value)
  }
  catch {
    parsed = null
  }
  if (!parsed || !['http:', 'https:'].includes(parsed.protocol)) {
    urlError.value = t('images.badUrl')
    return
  }
  urlError.value = undefined
  image.value = { kind: 'url', url: parsed.href }
  url.value = ''
}

// A pasted image anywhere in the dialog. Pasted text keeps going to the field that has focus.
useEventListener(document, 'paste', (event: ClipboardEvent) => {
  const file = [...(event.clipboardData?.files ?? [])].find(candidate => candidate.type.startsWith('image/'))
  if (!file || busy.value) return
  event.preventDefault()
  void upload(file)
})
</script>

<style lang="sass" scoped>
.image-picker
  display: grid
  gap: space(3)
  min-inline-size: 0
  padding: 0
  margin: 0
  border: 0

  &__legend
    padding: 0
    margin-bottom: space(2)
    font-weight: font-weight(semibold)

  &__preview
    display: flex
    flex-wrap: wrap
    gap: space(3)
    align-items: center

  &__url
    display: flex
    gap: space(2)

  &__status
    display: flex
    gap: space(2)
    align-items: center
    font-size: font-size(sm)
    color: color(text-muted)

    &--problem
      color: color(danger-text)
</style>
