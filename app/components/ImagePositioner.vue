<template>
  <div
    ref="root"
    class="image-positioner"
    @keydown="onUndoKey"
  >
    <p
      :id="hintId"
      class="image-positioner__hint"
    >
      {{ $t('imagePicker.position.hint') }}
    </p>
    <ImageSpotPicker
      ref="picker"
      :name="name"
      :image="image"
      :described-by="hintId"
      @start="earlier.push($event)"
      @move="emit('move', $event)"
      @load="onLoad"
      @broken="emit('broken')"
    />
    <div class="image-positioner__actions">
      <UiButton
        ref="undoButton"
        size="sm"
        variant="ghost"
        icon="lucide:undo-2"
        icon-only-below="sm"
        :disabled="earlier.length === 0"
        @click="undo"
      >
        {{ $t('imagePicker.position.undo') }}
      </UiButton>
      <UiButton
        size="sm"
        variant="ghost"
        icon="lucide:crosshair"
        icon-only-below="sm"
        @click="picker?.center()"
      >
        {{ $t('imagePicker.position.center') }}
      </UiButton>
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ImagePosition } from '~/persistence/schema'
import type { ImageSpot } from '~/utils/imagePosition'
import type { PickedImage } from '~/utils/pickedImage'

// Sets an image's position in the edit dialog (docs/DESIGN.md §6).
const props = defineProps<{
  name: string
  image: PickedImage
  /** Scrolls here once the image has loaded, for one that was just picked. */
  reveal?: boolean
}>()

defineSlots<{
  /** More buttons next to Center. */
  default?: () => unknown
}>()

const emit = defineEmits<{
  move: [position: ImagePosition]
  /** The image can't be loaded. */
  broken: []
}>()

const hintId = useId()
const root = useTemplateRef<HTMLElement>('root')
const picker = useTemplateRef('picker')
const undoButton = useTemplateRef<{ $el: HTMLElement }>('undoButton')
/** Where the spot was before each move, for Undo. */
const earlier = ref<ImageSpot[]>([])

async function onLoad() {
  if (!props.reveal) return
  await nextTick()
  root.value?.scrollIntoView({ block: 'nearest' })
}

function undo() {
  const before = earlier.value.pop()
  if (!before) return
  picker.value?.restore(before)
  // With nothing left to undo, the button turns off and would lose the focus.
  if (earlier.value.length === 0 && document.activeElement === undoButton.value?.$el) picker.value?.focus({ preventScroll: true })
}

function onUndoKey(event: KeyboardEvent) {
  if (event.key.toLowerCase() !== 'z' || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return
  event.preventDefault()
  undo()
}
</script>

<style lang="sass" scoped>
.image-positioner
  display: grid
  gap: space(3)
  justify-items: start

  &__hint
    font-size: font-size(sm)
    color: color(text-muted)

  // Wrapped, the icons still line up with the image.
  &__actions
    display: flex
    flex-wrap: wrap
    align-items: center
    margin-inline-start: calc(#{space(3)} * -1)

    @include bp-down(sm)
      margin-inline-start: calc(#{space(2)} * -1)
</style>
