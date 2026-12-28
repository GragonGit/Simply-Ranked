<template>
  <component
    :is="isLink ? NuxtLink : 'button'"
    class="ui-button"
    :class="[
      `ui-button--${variant}`,
      `ui-button--${size}`,
      { 'ui-button--icon-only': !$slots.default, [`ui-button--icon-only-below-${iconOnlyBelow}`]: iconOnlyBelow && icon },
    ]"
    v-bind="isLink ? { to } : { type, disabled, ...blocked }"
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
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-ghost'
  size?: 'sm' | 'md' | 'lg'
  type?: 'button' | 'submit' | 'reset'
  disabled?: boolean
  /** Shows a spinner instead of the icon and blocks clicks, but keeps the focus, unlike `disabled`. */
  loading?: boolean
  /** Full Iconify name, shown before the label. */
  icon?: string
  /** Full Iconify name, shown after the label. */
  trailingIcon?: string
  /** Renders a link that looks like a button. */
  to?: RouteLocationRaw
  /**
   * Shows just the icon below this breakpoint, e.g. in a header on phones, at a size that's easy to
   * tap. Screen readers still get the label.
   */
  iconOnlyBelow?: 'sm' | 'md'
}>(), {
  variant: 'secondary',
  size: 'md',
  type: 'button',
})

// A disabled link can't be expressed in HTML, so a disabled button with `to` stays a <button>.
const isLink = computed(() => props.to !== undefined && !props.disabled)
const blocked = computed(() => (props.loading ? { 'aria-disabled': true, 'onClick': block } : {}))

function block(event: MouseEvent) {
  event.preventDefault()
  // Vue calls this before the listeners passed to the component.
  event.stopImmediatePropagation()
}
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

  &:active:not(:disabled, [aria-disabled='true'])
    scale: token(scale, press)

  &:disabled
    cursor: not-allowed
    opacity: token(opacity, disabled)

  &[aria-busy='true']
    cursor: progress
    opacity: 1

  @include reduced-motion
    transition: none

    &:active:not(:disabled, [aria-disabled='true'])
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
    flex: none
    padding-inline: 0

    @each $size in (sm, md, lg)
      &.ui-button--#{$size}
        width: token(control-height, $size)

  // Collapsed to its icon on small screens, the icon is all there is: at least the medium touch
  // size, with a large icon.
  @each $breakpoint in (sm, md)
    &--icon-only-below-#{$breakpoint}
      @include bp-down($breakpoint)
        gap: 0
        width: token(control-height, md)
        min-height: token(control-height, md)
        padding-inline: 0

        &.ui-button--lg
          width: token(control-height, lg)

        .ui-icon
          font-size: token(icon-size, lg)

        .ui-button__label
          @include visually-hidden

  // Variants

  &--primary
    color: color(on-accent)
    background: color(accent)

    @include hover(":not(:disabled, [aria-disabled='true'])")
      background: color(accent-hover)

  &--secondary
    background: color(surface-raised)
    border-color: color(border-strong)

    @include hover(":not(:disabled, [aria-disabled='true'], [aria-pressed='true'])")
      background: color(surface-hover)

  &--ghost
    @include hover(":not(:disabled, [aria-disabled='true'])")
      background: color(surface-hover)

  &--danger
    color: color(on-accent)
    background: color(danger)

    @include hover(":not(:disabled, [aria-disabled='true'])")
      background: color(danger-hover)

  &--danger-ghost
    color: color(danger-text)

    @include hover(":not(:disabled, [aria-disabled='true'])")
      background: color(danger-subtle)

  // Switched on, for buttons that toggle something.
  &[aria-pressed='true']
    color: color(accent-text)
    background: color(accent-subtle)
    border-color: color(accent-text)

    @include forced-colors
      color: HighlightText
      background: Highlight
      forced-color-adjust: none
</style>
