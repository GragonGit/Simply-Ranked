<template>
  <fieldset
    ref="root"
    class="image-picker"
    tabindex="-1"
  >
    <legend class="image-picker__legend">
      {{ $t('imagePicker.label') }}
    </legend>

    <div class="image-picker__sources">
      <UiInput
        v-model="address"
        type="url"
        inputmode="url"
        autocomplete="off"
        class="image-picker__address"
        :placeholder="$t('imagePicker.address')"
        :aria-label="$t('imagePicker.address')"
        :aria-describedby="errorId"
        :invalid="addressError"
        @input="onAddressInput"
        @blur="onAddressBlur"
        @keydown.enter.prevent="takeAddress"
      />
      <span class="image-picker__or">{{ $t('imagePicker.or') }}</span>
      <UiButton
        icon="lucide:upload"
        :loading="processing"
        @click="fileInput?.click()"
      >
        {{ $t('imagePicker.choose') }}
      </UiButton>
      <input
        ref="fileInput"
        type="file"
        :accept="IMAGE_TYPES"
        hidden
        @change="onFileChosen"
      >
    </div>
    <p
      :id="errorId"
      class="image-picker__error"
      aria-live="polite"
    >
      <template v-if="error">
        <UiIcon name="lucide:circle-alert" />
        {{ error }}
      </template>
    </p>
    <p
      class="image-picker__note"
      :class="{ 'image-picker__note--spoken': processing }"
      aria-live="polite"
    >
      {{ note }}
    </p>

    <ImagePositioner
      v-if="model && !broken"
      :key="source"
      :name="name"
      :image="model"
      :reveal="changed"
      @move="model = { ...model, position: $event }"
      @broken="broken = true"
    >
      <UiButton
        size="sm"
        variant="ghost"
        icon="lucide:image-off"
        @click="removeImage"
      >
        {{ $t('imagePicker.remove') }}
      </UiButton>
    </ImagePositioner>
    <UiButton
      v-else-if="model"
      class="image-picker__remove"
      size="sm"
      variant="ghost"
      icon="lucide:image-off"
      @click="removeImage"
    >
      {{ $t('imagePicker.remove') }}
    </UiButton>
  </fieldset>
</template>

<script setup lang="ts">
import { imageSource, type PickedImage } from '~/utils/pickedImage'

const model = defineModel<PickedImage | undefined>({ required: true })

defineProps<{
  /** The item's name, for the previews. */
  name: string
}>()

const { t } = useI18n()

const root = useTemplateRef<HTMLElement>('root')
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
const errorId = useId()
const processing = ref(false)
const broken = ref(false)
/** The image isn't the one the dialog opened with. */
const changed = ref(false)
const error = ref<string>()
const addressError = ref(false)
const source = computed(() => imageSource(model.value))
const note = computed(() => {
  if (processing.value) return t('imagePicker.processing')
  return model.value && broken.value ? t('imagePicker.broken') : ''
})
const currentAddress = computed(() => model.value?.kind === 'url' ? model.value.url : '')
const address = ref(currentAddress.value)
const { pressed } = useMousePressed()

function showError(message?: string, { inAddress = false } = {}) {
  error.value = message
  addressError.value = inAddress
}

function removeImage() {
  model.value = undefined
  // The button is gone, so the focus needs a new place.
  root.value?.focus()
}

function onFileChosen() {
  const files = [...fileInput.value!.files ?? []]
  // Cleared, so picking the same file again counts as a change.
  fileInput.value!.value = ''
  take(files)
}

/** Takes the first image of chosen or dropped files. */
function take(files: File[]) {
  const file = files.find(candidate => matchesAccept(candidate, IMAGE_TYPES))
  if (file) void pick(file)
  else if (files.length > 0) showError(t('imagePicker.errors.wrongType'))
}

async function pick(file: File) {
  showError()
  processing.value = true
  try {
    const image = await processImage(file)
    model.value = { kind: 'new', image, preview: URL.createObjectURL(image.blob), position: CENTERED }
  }
  catch (problem) {
    showError(problem instanceof ImageError && problem.reason === 'too-large'
      ? t('imagePicker.errors.tooLarge')
      : t('imagePicker.errors.unreadable'))
  }
  finally {
    processing.value = false
  }
}

/** Makes the address in the field the image. Emptying the field removes a linked image. False if it isn't an address. */
function takeAddress(): boolean {
  const text = address.value.trim()
  if (text === currentAddress.value) return true
  if (!text) {
    model.value = undefined
    return true
  }
  const url = imageUrl(text)
  if (!url) {
    showError(t('imagePicker.errors.url'), { inAddress: true })
    return false
  }
  if (url === currentAddress.value) address.value = url
  else model.value = linkedImage(url)
  return true
}

async function onAddressInput(event: Event) {
  if (addressError.value) showError()
  if ((event as InputEvent).inputType !== 'insertFromPaste') return
  await nextTick()
  takeAddress()
}

/** A new image moves the buttons below, so a click on one of them has to finish first. */
async function onAddressBlur() {
  await until(pressed).toBe(false)
  takeAddress()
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
watch(source, () => {
  address.value = currentAddress.value
  broken.value = false
  changed.value = true
  showError()
})
onBeforeUnmount(() => {
  if (model.value?.kind === 'new') URL.revokeObjectURL(model.value.preview)
})

defineExpose({
  paste,
  take,
  takeAddress,
  /** While a picked image is being prepared, there's nothing to save yet. */
  processing,
})
</script>

<style lang="sass" scoped>
.image-picker
  display: flex
  flex-direction: column
  gap: space(3)
  min-width: 0
  padding: 0
  margin: 0
  border: 0

  &__legend
    padding: 0
    margin-bottom: space(2)
    font-weight: font-weight(semibold)

  &__sources
    display: grid
    gap: space(2)

    @include bp-up(sm)
      display: flex
      gap: space(3)
      align-items: center

  &__address
    @include bp-up(sm)
      flex: 1
      width: auto
      min-width: 0

  &__or
    font-size: font-size(sm)
    color: color(text-muted)
    text-align: center

  &__note
    font-size: font-size(sm)
    color: color(text-muted)

    // The button's spinner shows it to everyone else.
    &--spoken
      @include visually-hidden

  &__error
    display: flex
    gap: space(1)
    align-items: center
    font-size: font-size(sm)
    font-weight: font-weight(medium)
    color: color(danger-text)

  // Not hidden, or screen readers miss the first message.
  &__error:empty, &__note:empty
    margin-top: calc(#{space(3)} * -1)

  // Its icon lines up with the fields.
  &__remove
    align-self: flex-start
    margin-inline-start: calc(#{space(3)} * -1)
</style>
