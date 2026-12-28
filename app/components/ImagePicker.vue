<template>
  <fieldset
    ref="root"
    class="image-picker"
    tabindex="-1"
  >
    <legend class="image-picker__legend">
      {{ $t('imagePicker.label') }}
    </legend>

    <div class="image-picker__current">
      <div class="image-picker__preview">
        <ItemAvatar
          :name="name"
          :image="model"
          @broken="broken = $event"
        />
        <span
          v-if="processing"
          class="image-picker__busy"
        >
          <UiSpinner />
        </span>
      </div>
      <div class="image-picker__status">
        <p
          class="image-picker__note"
          aria-live="polite"
        >
          {{ note }}
        </p>
        <UiButton
          v-if="adjustable"
          size="sm"
          icon="lucide:crosshair"
          :aria-expanded="adjusting"
          @click="adjusting = !adjusting"
        >
          {{ $t('imagePicker.position.adjust') }}
        </UiButton>
        <UiButton
          v-if="model && !processing"
          size="sm"
          icon="lucide:image-off"
          @click="removeImage"
        >
          {{ $t('imagePicker.remove') }}
        </UiButton>
      </div>
    </div>

    <ImagePositioner
      v-if="model && adjustable && adjusting"
      :name="name"
      :image="model"
      @move="model = { ...model, position: $event }"
    />

    <UiFileDrop
      :label="$t('imagePicker.drop')"
      :hint="$t('imagePicker.dropHint')"
      :accept="IMAGE_TYPES"
      icon="lucide:image-plus"
      :disabled="processing"
      @select="onSelect"
      @reject="error = $t('imagePicker.errors.wrongType')"
    />
    <p
      class="image-picker__error"
      aria-live="polite"
    >
      <template v-if="error">
        <UiIcon name="lucide:circle-alert" />
        {{ error }}
      </template>
    </p>

    <UiField
      :label="$t('imagePicker.url')"
      :error="urlError"
    >
      <div class="image-picker__url">
        <UiInput
          v-model="url"
          type="url"
          inputmode="url"
          autocomplete="off"
          @keydown.enter.prevent="useUrl"
        />
        <UiButton
          :variant="urlPending ? 'primary' : 'secondary'"
          :disabled="!urlPending"
          @click="useUrl() && focusPicker()"
        >
          {{ $t('imagePicker.useUrl') }}
        </UiButton>
      </div>
    </UiField>
  </fieldset>
</template>

<script setup lang="ts">
import { imageSource, type PickedImage } from '~/utils/pickedImage'

const model = defineModel<PickedImage | undefined>({ required: true })

defineProps<{
  /** The item's name, for the initials while there's no image. */
  name: string
}>()

const { t } = useI18n()

const root = useTemplateRef<HTMLElement>('root')
const processing = ref(false)
const broken = ref(false)
const error = ref<string>()
const adjusting = ref(false)
const adjustable = computed(() => model.value !== undefined && !broken.value && !processing.value)
const note = computed(() => {
  if (processing.value) return t('imagePicker.processing')
  return model.value && broken.value ? t('imagePicker.broken') : ''
})
const currentUrl = computed(() => model.value?.kind === 'url' ? model.value.url : undefined)
const url = ref(currentUrl.value ?? '')
const urlError = ref<string>()
/** There's an address in the field that isn't the image yet. */
const urlPending = computed(() => {
  const text = url.value.trim()
  return text !== '' && (imageUrl(text) ?? text) !== currentUrl.value
})

/** For when the control that had the focus turns off or goes away. */
function focusPicker() {
  root.value?.focus()
}

function onSelect([file]: File[]) {
  if (!file) return
  focusPicker()
  void pick(file)
}

function removeImage() {
  model.value = undefined
  focusPicker()
}

async function pick(file: File) {
  error.value = undefined
  processing.value = true
  try {
    const image = await processImage(file)
    model.value = { kind: 'new', image, preview: URL.createObjectURL(image.blob), position: CENTERED }
  }
  catch (problem) {
    error.value = problem instanceof ImageError && problem.reason === 'too-large'
      ? t('imagePicker.errors.tooLarge')
      : t('imagePicker.errors.unreadable')
  }
  finally {
    processing.value = false
  }
}

/** Tells whether the address became the image. */
function useUrl(): boolean {
  if (!urlPending.value) return false
  const address = imageUrl(url.value)
  urlError.value = address ? undefined : t('imagePicker.errors.url')
  if (!address) return false
  model.value = linkedImage(address)
  error.value = undefined
  return true
}

/** Takes an image from the clipboard, unless there's text to paste, e.g. into the name. */
function paste(event: ClipboardEvent) {
  const data = event.clipboardData
  if (!data || processing.value || data.types.includes('text/plain')) return
  const file = [...data.files].find(candidate => candidate.type.startsWith('image/'))
  if (!file) return
  event.preventDefault()
  void pick(file)
}

// A picked image's preview lives until it's replaced or the picker closes.
watch(() => model.value?.kind === 'new' ? model.value.preview : undefined, (_, previous) => {
  if (previous) URL.revokeObjectURL(previous)
})
// The field holds the address of the current image, so a file or removing the image empties it.
watch(() => imageSource(model.value), () => {
  url.value = currentUrl.value ?? ''
  adjusting.value = false
})
onBeforeUnmount(() => {
  if (model.value?.kind === 'new') URL.revokeObjectURL(model.value.preview)
})

defineExpose({
  paste,
  /** While a picked image is being prepared, there's nothing to save yet. */
  processing,
})
</script>

<style lang="sass" scoped>
.image-picker
  display: grid
  gap: space(3)
  min-width: 0
  padding: 0
  margin: 0
  border: 0

  &__legend
    padding: 0
    margin-bottom: space(2)
    font-weight: font-weight(semibold)

  &__current
    display: flex
    flex-wrap: wrap
    gap: space(4)
    align-items: center

  &__preview
    position: relative
    flex: none
    width: space(20)
    height: space(20)
    overflow: hidden
    font-size: font-size(xl)
    border-radius: radius(md)

  &__busy
    position: absolute
    inset: 0
    display: grid
    place-items: center
    background: color(overlay)

  &__status
    display: grid
    gap: space(2)
    justify-items: start

  &__note
    font-size: font-size(sm)
    color: color(text-muted)

    &:empty
      margin-bottom: calc(#{space(2)} * -1)

  &__error
    display: flex
    gap: space(1)
    align-items: center
    font-size: font-size(sm)
    color: color(danger-text)

    // Not hidden, or screen readers miss its first message.
    &:empty
      margin-top: calc(#{space(3)} * -1)

  &__url
    display: flex
    gap: space(2)
</style>
