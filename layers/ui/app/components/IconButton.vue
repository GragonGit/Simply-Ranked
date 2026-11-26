<template>
  <UiButton
    class="ui-icon-button"
    :variant="variant"
    :size="size"
    :type="type"
    :disabled="disabled"
    :loading="loading"
    :icon="icon"
    :to="to"
    :aria-label="label"
  />
</template>

<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

withDefaults(defineProps<{
  /** Full Iconify name. */
  icon: string
  /** Accessible name; required because the button has no visible text. */
  label: string
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  type?: 'button' | 'submit' | 'reset'
  disabled?: boolean
  loading?: boolean
  to?: RouteLocationRaw
}>(), {
  variant: 'ghost',
  size: 'md',
  type: 'button',
})
</script>

<style lang="scss" scoped>
// Two classes, so these win over UiButton's size padding regardless of stylesheet order.
.ui-icon-button.ui-button {
  padding-inline: 0;
}

@each $size in (sm, md, lg) {
  .ui-icon-button.ui-button--#{$size} {
    width: token(control-height, $size);
  }
}
</style>
