<template>
  <Icon
    :name="name"
    class="ui-icon"
    :class="size && `ui-icon--${size}`"
    :role="label ? 'img' : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : 'true'"
  />
</template>

<script setup lang="ts">
defineProps<{
  /** Full Iconify name such as `lucide:trophy`, so the build can find and bundle it. */
  name: string
  /** Without a size, the icon matches the surrounding text. */
  size?: 'sm' | 'md' | 'lg' | 'xl'
  /** Accessible name. Leave it out for decorative icons next to text. */
  label?: string
}>()
</script>

<style lang="sass" scoped>
.ui-icon
  flex-shrink: 0
  // Icons keep their own color in high contrast mode otherwise, which may not show on its background.
  forced-color-adjust: auto

  @each $size in (sm, md, lg, xl)
    &--#{$size}
      font-size: token(icon-size, $size)
</style>
