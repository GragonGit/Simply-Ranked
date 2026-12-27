<template>
  <div
    class="ui-progress"
    :role="role"
    :aria-label="label"
    aria-valuemin="0"
    :aria-valuemax="max"
    :aria-valuenow="current"
    :aria-valuetext="valueText"
  >
    <div
      class="ui-progress__fill"
      :style="{ width: `${percent}%` }"
    />
  </div>
</template>

<script setup lang="ts">
const props = withDefaults(defineProps<{
  value: number
  max?: number
  /** Accessible name, e.g. "Ranking progress". */
  label: string
  /** Read out instead of the bare number, e.g. "12 of about 25 duels". */
  valueText?: string
  /** `meter` for a measurement rather than progress, such as the ranking strength. */
  role?: 'progressbar' | 'meter'
}>(), {
  max: 100,
  role: 'progressbar',
})

const current = computed(() => Math.min(Math.max(props.value, 0), Math.max(props.max, 0)))
const percent = computed(() => (props.max > 0 ? (current.value / props.max) * 100 : 0))
</script>

<style lang="sass" scoped>
.ui-progress
  height: space(2)
  overflow: hidden
  background: color(surface-sunken)
  border-radius: radius(full)

  @include forced-colors
    border: border-width(thin) solid CanvasText

  &__fill
    height: 100%
    background: color(accent)
    border-radius: inherit
    transition: width duration(slow) ease(standard)

    @include reduced-motion
      transition: none

    @include forced-colors
      background: Highlight
</style>
