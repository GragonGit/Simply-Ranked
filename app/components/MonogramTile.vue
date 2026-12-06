<template>
  <span
    class="monogram-tile"
    :class="`monogram-tile--${color}`"
    aria-hidden="true"
  >{{ letters }}</span>
</template>

<script setup lang="ts">
// Initials on a color picked from the name, for things without an image (docs/DESIGN.md §6).
// Decorative: the name itself is always shown next to it. It fills its box, whose font size sets the letters.
const props = defineProps<{
  name: string
}>()

const letters = computed(() => initials(props.name))
const color = computed(() => monogramColor(props.name))
</script>

<style lang="sass" scoped>
.monogram-tile
  display: grid
  place-items: center
  width: 100%
  height: 100%
  font-weight: font-weight(bold)
  line-height: line-height(tight)
  color: color(on-accent)
  user-select: none
  border-radius: inherit

  @for $index from 1 through 8
    &--#{$index}
      background: color(monogram-#{$index})
</style>
