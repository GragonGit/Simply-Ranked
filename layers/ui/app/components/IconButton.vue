<template>
  <UiTooltip
    v-if="tooltip"
    :content="label"
  >
    <UiButton v-bind="button" />
  </UiTooltip>
  <UiButton
    v-else
    v-bind="button"
  />
</template>

<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

// Attributes and listeners (e.g. from a UiMenu trigger) go to the button itself, not the tooltip.
defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  /** Full Iconify name. */
  icon: string
  /** Accessible name, also shown as a tooltip. Required because the button has no visible text. */
  label: string
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-ghost'
  size?: 'sm' | 'md' | 'lg'
  type?: 'button' | 'submit' | 'reset'
  disabled?: boolean
  loading?: boolean
  to?: RouteLocationRaw
  /** Set to `false` where a tooltip would get in the way. */
  tooltip?: boolean
}>(), {
  variant: 'ghost',
  size: 'md',
  type: 'button',
  tooltip: true,
})

const attrs = useAttrs()

const button = computed(() => ({
  ...attrs,
  'variant': props.variant,
  'size': props.size,
  'type': props.type,
  'disabled': props.disabled,
  'loading': props.loading,
  'icon': props.icon,
  'to': props.to,
  'aria-label': props.label,
}))
</script>
