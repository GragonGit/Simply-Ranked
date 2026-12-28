<template>
  <div
    ref="root"
    class="image-positioner"
  >
    <p
      :id="hintId"
      class="image-positioner__hint"
    >
      {{ $t('imagePicker.position.hint') }}
    </p>
    <div class="image-positioner__stage">
      <!-- A click focuses a slider, so the arrow keys can fine-tune the spot. -->
      <div
        ref="frame"
        class="image-positioner__frame"
        :style="{ '--ratio': ratio }"
        @mousedown.prevent
        @pointerdown="onPointerdown"
        @pointermove="onPointermove"
      >
        <img
          v-if="src"
          class="image-positioner__image"
          :src="src"
          alt=""
          draggable="false"
          referrerpolicy="no-referrer"
          @load="onLoad"
          @error="emit('broken')"
        >
        <template v-if="ratio">
          <template
            v-for="axis in AXES"
            :key="axis"
          >
            <input
              v-if="shownShare(ratio)[axis] < 1"
              class="image-positioner__slider"
              type="range"
              :value="Math.round(spot[axis])"
              :aria-label="$t(`imagePicker.position.${axis}`)"
              :aria-describedby="hintId"
              @input="move({ ...spot, [axis]: ($event.target as HTMLInputElement).valueAsNumber })"
              @keydown="onKeydown"
            >
          </template>
          <span
            class="image-positioner__marker"
            :style="{ left: `${spot.x}%`, top: `${spot.y}%` }"
          />
        </template>
      </div>
      <div
        class="image-positioner__previews"
        aria-hidden="true"
      >
        <figure
          v-for="view in VIEWS"
          :key="view"
          class="image-positioner__preview"
        >
          <span
            class="image-positioner__crop"
            :class="`image-positioner__crop--${view}`"
          >
            <ItemAvatar
              :name="name"
              :image="image"
            />
          </span>
          <figcaption>{{ $t(`imagePicker.position.${view}`) }}</figcaption>
        </figure>
      </div>
    </div>
    <div class="image-positioner__actions">
      <UiButton
        size="sm"
        variant="ghost"
        icon="lucide:crosshair"
        @click="move({ x: 50, y: 50 })"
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

// Shows the whole image to pick the spot that frames are cropped around (docs/DESIGN.md §6).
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

const AXES = ['x', 'y'] as const
const VIEWS = ['list', 'duel'] as const
const STEP = 2
const ARROWS: Record<string, ImageSpot> = {
  ArrowLeft: { x: -STEP, y: 0 },
  ArrowRight: { x: STEP, y: 0 },
  ArrowUp: { x: 0, y: -STEP },
  ArrowDown: { x: 0, y: STEP },
}

const hintId = useId()
const root = useTemplateRef<HTMLElement>('root')
const frame = useTemplateRef<HTMLElement>('frame')
const src = useImageSource(() => props.image)
/** Width by height, known once the image has loaded. */
const ratio = ref<number>()
/** Stays where it was put, even where the image's edge keeps it from being centered. */
const spot = ref<ImageSpot>({ x: 50, y: 50 })

watch(src, (current) => {
  if (current === null) emit('broken')
})

async function onLoad(event: Event) {
  const { naturalWidth, naturalHeight } = event.target as HTMLImageElement
  // Firefox reports no size for an SVG without one.
  ratio.value = naturalWidth / naturalHeight || 1
  spot.value = spotOf(props.image.position, ratio.value)
  if (!props.reveal) return
  await nextTick()
  root.value?.scrollIntoView({ block: 'nearest' })
}

function move({ x, y }: ImageSpot) {
  if (!ratio.value) return
  const inside = (value: number) => Math.min(100, Math.max(0, value))
  spot.value = { x: inside(x), y: inside(y) }
  emit('move', positionOf(spot.value, ratio.value))
}

function moveTo({ clientX, clientY }: PointerEvent) {
  const { left, top, width, height } = frame.value!.getBoundingClientRect()
  move({ x: (clientX - left) / width * 100, y: (clientY - top) / height * 100 })
}

function onPointerdown(event: PointerEvent) {
  if (event.button !== 0 || !event.isPrimary) return
  frame.value!.setPointerCapture(event.pointerId)
  frame.value!.querySelector('input')?.focus({ preventScroll: true })
  moveTo(event)
}

function onPointermove(event: PointerEvent) {
  if (frame.value!.hasPointerCapture(event.pointerId)) moveTo(event)
}

/** Both sliders take all four arrows, so nobody has to switch between them. */
function onKeydown(event: KeyboardEvent) {
  const arrow = ARROWS[event.key]
  if (!arrow || event.altKey || event.ctrlKey || event.metaKey) return
  event.preventDefault()
  move({ x: spot.value.x + arrow.x, y: spot.value.y + arrow.y })
}
</script>

<style lang="sass" scoped>
.image-positioner
  // Smaller on phones, so a tall image and the previews fit next to each other.
  --image-height: calc(1.5 * #{space(32)})
  --preview-height: #{space(16)}

  display: grid
  gap: space(3)
  justify-items: start

  @include bp-up(sm)
    --image-height: calc(2 * #{space(32)})
    --preview-height: #{space(20)}

  &__hint
    font-size: font-size(sm)
    color: color(text-muted)

  &__stage
    display: flex
    flex-wrap: wrap
    gap: space(4)
    width: 100%

  &__frame
    position: relative
    flex: none
    width: min(100%, calc(var(--image-height) * var(--ratio, 1)))
    aspect-ratio: var(--ratio, 1)
    touch-action: none
    cursor: crosshair
    user-select: none

  &__image
    display: block
    width: 100%
    height: 100%
    background: color(surface-sunken)
    border-radius: radius(md)

  &__slider
    @include visually-hidden

  // An accent ring between two light ones, to stand out from any photo.
  &__marker
    position: absolute
    width: space(6)
    height: space(6)
    pointer-events: none
    border: border-width(thick) solid color(accent)
    border-radius: radius(full)
    box-shadow: 0 0 0 border-width(thick) color(on-accent), inset 0 0 0 border-width(thick) color(on-accent)
    translate: -50% -50%

  &__slider:focus-visible ~ &__marker
    @include focus-ring

  // Wrapped, the icons still line up with the image.
  &__actions
    display: flex
    flex-wrap: wrap
    margin-inline-start: calc(#{space(3)} * -1)

  // Not draggable, or dropping a preview would upload it again.
  &__previews
    display: flex
    pointer-events: none
    flex: 1 1 0
    flex-wrap: wrap
    align-content: flex-start
    min-width: min-content
    gap: space(3)

  &__preview
    display: grid
    gap: space(1)
    margin: 0
    font-size: font-size(sm)
    color: color(text-muted)

  &__crop
    height: var(--preview-height)
    overflow: hidden
    border-radius: radius(md)

    &--list
      aspect-ratio: 1

    &--duel
      aspect-ratio: 4 / 3
</style>
