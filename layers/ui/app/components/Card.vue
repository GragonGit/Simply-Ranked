<template>
  <component
    :is="as"
    class="ui-card"
    :class="[`ui-card--${level}`, `ui-card--padding-${padding}`, { 'ui-card--interactive': interactive }]"
  >
    <slot />
  </component>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  /** The element to render, e.g. `section`, `article` or `li`. */
  as?: string
  /** `raised` lifts the card with a shadow, `sunken` sets it into the page. */
  level?: 'base' | 'raised' | 'sunken'
  padding?: 'none' | 'sm' | 'md' | 'lg'
  /** Hover feedback for cards that are clickable as a whole. */
  interactive?: boolean
}>(), {
  as: 'div',
  level: 'base',
  padding: 'md',
})
</script>

<style lang="sass" scoped>
.ui-card
  &--base
    @include surface(base)

  &--raised
    @include surface(raised)

  &--sunken
    @include surface(sunken)

  &--padding-sm
    padding: space(3)

  &--padding-md
    padding: space(5)

  &--padding-lg
    padding: space(6)

  &--interactive
    transition: border-color duration(fast) ease(standard), box-shadow duration(fast) ease(standard)

    @include hover
      border-color: color(border-strong)
      box-shadow: shadow(md)

    @include reduced-motion
      transition: none
</style>
