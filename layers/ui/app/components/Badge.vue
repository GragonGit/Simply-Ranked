<template>
  <span
    class="ui-badge"
    :class="`ui-badge--${tone}`"
  >
    <UiIcon
      v-if="icon"
      :name="icon"
    />
    <slot />
  </span>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger'
  /** Full Iconify name, shown before the text. */
  icon?: string
}>(), {
  tone: 'neutral',
})
</script>

<style lang="sass" scoped>
.ui-badge
  display: inline-flex
  gap: space(1)
  align-items: center
  padding: space(1) space(2)
  font-size: font-size(xs)
  font-weight: font-weight(semibold)
  line-height: line-height(tight)
  white-space: nowrap
  border: border-width(thin) solid transparent
  border-radius: radius(full)

  &--neutral
    color: color(text-muted)
    background: color(surface-sunken)
    border-color: color(border)

  &--accent
    color: color(accent-text)
    background: color(accent-subtle)

  &--success
    color: color(success)
    background: color(success-subtle)

  &--warning
    color: color(warning)
    background: color(warning-subtle)

  &--danger
    color: color(danger-text)
    background: color(danger-subtle)
</style>
