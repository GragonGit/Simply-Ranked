<template>
  <span class="item-avatar">
    <img
      v-if="src && !broken"
      class="item-avatar__image"
      :class="{ 'item-avatar__image--whole': whole }"
      :style="{ objectPosition }"
      :src="src"
      alt=""
      loading="lazy"
      referrerpolicy="no-referrer"
      @error="broken = true"
    >
    <MonogramTile
      v-else
      :name="name"
    />
  </span>
</template>

<script setup lang="ts">
import type { PickedImage } from '~/utils/pickedImage'

// The image fills the frame and is cropped around its position. Without one, or when it can't be loaded,
// the initials of `name` (docs/DESIGN.md §6). Always decorative: the name is shown next to it.
const props = defineProps<{
  name: string
  image?: PickedImage
  /** Shows all of the image instead of filling the frame. */
  whole?: boolean
}>()

const emit = defineEmits<{
  /** The image can't be loaded, so the initials show instead. */
  broken: [broken: boolean]
}>()

const src = useImageSource(() => props.image)
const broken = ref(false)
const objectPosition = computed(() => (props.image && !props.whole ? `${props.image.position.x}% ${props.image.position.y}%` : undefined))

watch(src, () => {
  broken.value = false
})
watch(broken, value => emit('broken', value))
</script>

<style lang="sass" scoped>
.item-avatar
  display: block
  width: 100%
  height: 100%
  overflow: hidden
  background: color(surface-sunken)
  border-radius: inherit

  &__image
    display: block
    width: 100%
    height: 100%
    object-fit: cover

    &--whole
      object-fit: contain
</style>
