<template>
  <component
    :is="isLink ? NuxtLink : 'button'"
    class="ui-button"
    :class="[`ui-button--${variant}`, `ui-button--${size}`, { 'ui-button--icon-only': !$slots.default }]"
    v-bind="isLink ? { to } : { type, disabled: disabled || loading }"
    :aria-busy="loading || undefined"
  >
    <UiSpinner
      v-if="loading"
      :size="size"
    />
    <UiIcon
      v-else-if="icon"
      :name="icon"
      :size="size"
    />
    <span
      v-if="$slots.default"
      class="ui-button__label"
    ><slot /></span>
    <UiIcon
      v-if="trailingIcon"
      :name="trailingIcon"
      :size="size"
    />
  </component>
</template>

<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import { NuxtLink } from '#components'

const props = withDefaults(defineProps<{
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  type?: 'button' | 'submit' | 'reset'
  disabled?: boolean
  /** Shows a spinner instead of the icon and blocks clicks. */
  loading?: boolean
  /** Full Iconify name, shown before the label. */
  icon?: string
  /** Full Iconify name, shown after the label. */
  trailingIcon?: string
  /** Renders a link that looks like a button. */
  to?: RouteLocationRaw
}>(), {
  variant: 'secondary',
  size: 'md',
  type: 'button',
})

// A disabled link can't be expressed in HTML, so a disabled button with `to` stays a <button>.
const isLink = computed(() => props.to !== undefined && !props.disabled)
</script>

<style lang="sass" scoped>
.ui-button
  display: inline-flex
  gap: space(2)
  align-items: center
  justify-content: center
  font-weight: font-weight(semibold)
  line-height: line-height(tight)
  color: color(text)
  text-decoration: none
  white-space: nowrap
  cursor: pointer
  background: transparent
  border: border-width(thin) solid transparent
  border-radius: radius(md)
  transition: background-color duration(fast) ease(standard), border-color duration(fast) ease(standard), scale duration(fast) ease(standard)

  &:active:not(:disabled)
    scale: token(scale, press)

  &:disabled
    cursor: not-allowed
    opacity: token(opacity, disabled)

  &[aria-busy='true']
    cursor: progress
    opacity: 1

  @include reduced-motion
    transition: none

    &:active:not(:disabled)
      scale: none

  // Sizes

  &--sm
    min-height: token(control-height, sm)
    padding-inline: space(3)
    font-size: font-size(sm)

  &--md
    min-height: token(control-height, md)
    padding-inline: space(4)
    font-size: font-size(md)

  &--lg
    min-height: token(control-height, lg)
    padding-inline: space(6)
    font-size: font-size(lg)

  &--icon-only
    padding-inline: 0

    @each $size in (sm, md, lg)
      &.ui-button--#{$size}
        width: token(control-height, $size)

  // Variants

  &--primary
    color: color(on-accent)
    background: color(accent)

    &:hover:not(:disabled)
      background: color(accent-hover)

  &--secondary
    background: color(surface-raised)
    border-color: color(border-strong)

    &:hover:not(:disabled)
      background: color(surface-hover)

  &--ghost:hover:not(:disabled)
    background: color(surface-hover)

  &--danger
    color: color(on-accent)
    background: color(danger)

    &:hover:not(:disabled)
      background: color(danger-hover)
</style>
