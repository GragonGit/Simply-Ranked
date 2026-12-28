<template>
  <div
    class="image-spot"
    :class="{ 'image-spot--in-grid': inGrid }"
    role="group"
    :aria-label="name"
  >
    <!-- A click focuses a slider, so the arrow keys can fine-tune the spot. -->
    <div
      ref="frame"
      class="image-spot__frame"
      :style="{ '--ratio': ratio }"
      @mousedown.prevent
      @pointerdown="onPointerdown"
      @pointermove="onPointermove"
      @pointerup="onPointerup"
    >
      <img
        v-if="src"
        class="image-spot__image"
        :src="src"
        alt=""
        draggable="false"
        :loading="inGrid ? 'lazy' : undefined"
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
            class="image-spot__slider"
            type="range"
            :value="Math.round(spot[axis])"
            :aria-label="$t(`imagePicker.position.${axis}`)"
            :aria-describedby="describedBy"
            @input="moveByKey({ ...spot, [axis]: ($event.target as HTMLInputElement).valueAsNumber })"
            @keydown="onKeydown"
          >
        </template>
        <span
          class="image-spot__marker"
          :style="{ left: `${spot.x}%`, top: `${spot.y}%` }"
        />
      </template>
    </div>
    <div
      class="image-spot__previews"
      aria-hidden="true"
    >
      <figure
        v-for="view in VIEWS"
        :key="view"
        class="image-spot__preview"
      >
        <span
          class="image-spot__crop"
          :class="`image-spot__crop--${view}`"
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
</template>

<script setup lang="ts">
import type { ImagePosition } from '~/persistence/schema'
import type { ImageSpot } from '~/utils/imagePosition'
import type { PickedImage } from '~/utils/pickedImage'

// Shows the whole image to pick the spot that frames are cropped around (docs/DESIGN.md §6).
const props = defineProps<{
  name: string
  image: PickedImage
  /** Id of the hint that explains what to do. */
  describedBy?: string
  /** One of many on a page: smaller, and a finger only taps, so a swipe scrolls the page. */
  inGrid?: boolean
}>()

const emit = defineEmits<{
  /** A tap, a drag or a run of key presses starts, with where the spot was before. */
  start: [before: ImageSpot]
  move: [position: ImagePosition]
  load: []
  /** The image can't be loaded. */
  broken: []
}>()

const AXES = ['x', 'y'] as const
const VIEWS = ['list', 'duel'] as const
const STEP = 2
/** Key presses closer together than this are undone together. */
const KEY_PAUSE_MS = 1000
const ARROWS: Record<string, ImageSpot> = {
  ArrowLeft: { x: -STEP, y: 0 },
  ArrowRight: { x: STEP, y: 0 },
  ArrowUp: { x: 0, y: -STEP },
  ArrowDown: { x: 0, y: STEP },
}

const frame = useTemplateRef<HTMLElement>('frame')
const src = useImageSource(() => props.image)
/** Width by height, known once the image has loaded. */
const ratio = ref<number>()
/** Stays where it was put, even where the image's edge keeps it from being centered. */
const spot = ref<ImageSpot>({ x: 50, y: 50 })
let moving = false
let lastKeyAt = -Infinity

watch(src, (current) => {
  if (current === null) emit('broken')
})

// Another tab may move it too.
watch(() => props.image.position, (position) => {
  if (!ratio.value) return
  const own = positionOf(spot.value, ratio.value)
  if (own.x !== position.x || own.y !== position.y) spot.value = spotOf(position, ratio.value)
})

function onLoad(event: Event) {
  const { naturalWidth, naturalHeight } = event.target as HTMLImageElement
  // Firefox reports no size for an SVG without one.
  ratio.value = naturalWidth / naturalHeight || 1
  spot.value = spotOf(props.image.position, ratio.value)
  emit('load')
}

/** From here on, moves are undone separately from the ones before. */
function endMove() {
  moving = false
  lastKeyAt = -Infinity
}

function move({ x, y }: ImageSpot) {
  const inside = (value: number) => Math.min(100, Math.max(0, value))
  const next = { x: inside(x), y: inside(y) }
  if (!ratio.value || (next.x === spot.value.x && next.y === spot.value.y)) return
  if (!moving) emit('start', spot.value)
  moving = true
  spot.value = next
  emit('move', positionOf(next, ratio.value))
}

function moveByKey(next: ImageSpot) {
  if (performance.now() - lastKeyAt > KEY_PAUSE_MS) endMove()
  lastKeyAt = performance.now()
  move(next)
}

function center() {
  endMove()
  move({ x: 50, y: 50 })
  endMove()
}

/** Puts the spot back to where it was before a move. */
function restore(before: ImageSpot) {
  endMove()
  if (!ratio.value) return
  spot.value = before
  emit('move', positionOf(before, ratio.value))
}

function focus(options?: FocusOptions) {
  frame.value?.querySelector('input')?.focus(options)
}

function moveTo({ clientX, clientY }: PointerEvent) {
  const { left, top, width, height } = frame.value!.getBoundingClientRect()
  move({ x: (clientX - left) / width * 100, y: (clientY - top) / height * 100 })
}

const mayScroll = (event: PointerEvent) => props.inGrid && event.pointerType === 'touch'

function onPointerdown(event: PointerEvent) {
  if (event.button !== 0 || !event.isPrimary || mayScroll(event)) return
  frame.value!.setPointerCapture(event.pointerId)
  focus({ preventScroll: true })
  endMove()
  moveTo(event)
}

function onPointermove(event: PointerEvent) {
  if (!mayScroll(event) && frame.value!.hasPointerCapture(event.pointerId)) moveTo(event)
}

/** Only a tap gets here: when a swipe scrolls the page, the browser cancels the pointer instead. */
function onPointerup(event: PointerEvent) {
  if (!mayScroll(event) || !event.isPrimary) return
  endMove()
  moveTo(event)
}

/** Both sliders take all four arrows, so nobody has to switch between them. */
function onKeydown(event: KeyboardEvent) {
  const arrow = ARROWS[event.key]
  if (!arrow || event.altKey || event.ctrlKey || event.metaKey) return
  event.preventDefault()
  moveByKey({ x: spot.value.x + arrow.x, y: spot.value.y + arrow.y })
}

defineExpose({ center, restore, focus })
</script>

<style lang="sass" scoped>
.image-spot
  // Small enough on phones that a tall image and the previews fit next to each other.
  --image-height: calc(1.5 * #{space(32)})
  --preview-height: #{space(16)}

  display: flex
  flex-wrap: wrap
  gap: space(4)
  width: 100%

  &:not(&--in-grid)
    @include bp-up(sm)
      --image-height: calc(2 * #{space(32)})
      --preview-height: #{space(20)}

  &__frame
    position: relative
    flex: none
    width: min(100%, calc(var(--image-height) * var(--ratio, 1)))
    aspect-ratio: var(--ratio, 1)
    touch-action: none
    cursor: crosshair
    user-select: none

  &--in-grid &__frame
    touch-action: manipulation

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

  // Not draggable, or dropping a preview would upload it again.
  &__previews
    display: flex
    pointer-events: none
    flex: 1 1 0
    flex-wrap: wrap
    align-content: flex-start
    min-width: calc(var(--preview-height) * 4 / 3)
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
