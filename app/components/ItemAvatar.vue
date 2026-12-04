<template>
  <span
    class="item-avatar"
    :class="[`item-avatar--${size}`, showImage ? 'item-avatar--image' : `item-avatar--color-${avatarColor(name)}`]"
    aria-hidden="true"
  >
    <template v-if="showImage">
      <!-- The same image, enlarged and blurred, fills the square behind the uncropped one. -->
      <img
        class="item-avatar__backdrop"
        :src="url!"
        alt=""
        loading="lazy"
        referrerpolicy="no-referrer"
      >
      <img
        class="item-avatar__image"
        :src="url!"
        alt=""
        loading="lazy"
        referrerpolicy="no-referrer"
        @error="failed = url"
      >
    </template>
    <span
      v-else
      class="item-avatar__initials"
    >{{ initials(name) }}</span>
  </span>
</template>

<script setup lang="ts">
import type { ItemImage } from '~/persistence/schema'

// Decorative: the name is always shown next to it. A missing or broken image falls back to the
// initials on a color picked from the name (docs/DESIGN.md §6).
const props = withDefaults(defineProps<{
  name: string
  image?: ItemImage | null
  /** `fill` takes the full width of its container, as a square. */
  size?: 'sm' | 'md' | 'lg' | 'fill'
}>(), {
  size: 'md',
})

const url = useImageUrl(() => props.image)
/** The address that failed to load, so a new image gets its own chance. */
const failed = ref<string | null>(null)
const showImage = computed(() => url.value !== null && url.value !== failed.value)
</script>

<style lang="sass" scoped>
.item-avatar
  position: relative
  display: grid
  flex-shrink: 0
  place-items: center
  overflow: hidden
  font-weight: font-weight(bold)
  color: color(text)
  border-radius: radius(md)

  @each $n in (1, 2, 3, 4, 5, 6)
    &--color-#{$n}
      background: color(avatar-#{$n})

  &--image
    background: color(surface-sunken)

  &--sm
    width: token(control-height, md)
    height: token(control-height, md)
    font-size: font-size(sm)

  &--md
    width: space(16)
    height: space(16)
    font-size: font-size(xl)

  &--lg
    width: space(20)
    height: space(20)
    font-size: font-size(xxl)

  &--fill
    width: 100%
    aspect-ratio: 1
    font-size: font-size(display)
    border-radius: radius(lg)

  &__backdrop,
  &__image
    position: absolute
    inset: 0
    width: 100%
    height: 100%

  &__backdrop
    object-fit: cover
    filter: blur(token(blur, backdrop))
    opacity: token(opacity, backdrop)
    scale: token(scale, backdrop)

  &__image
    object-fit: contain
</style>
