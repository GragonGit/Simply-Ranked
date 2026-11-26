<template>
  <span
    class="ui-spinner"
    :role="label ? 'status' : undefined"
    :aria-hidden="label ? undefined : 'true'"
  >
    <UiIcon
      name="lucide:loader-circle"
      :size="size"
      class="ui-spinner__icon"
    />
    <span
      v-if="label"
      class="ui-spinner__label"
    >{{ label }}</span>
  </span>
</template>

<script setup lang="ts">
defineProps<{
  size?: 'sm' | 'md' | 'lg' | 'xl'
  /** Announced to screen readers. Leave it out when the surrounding element already says it's busy. */
  label?: string
}>()
</script>

<style lang="scss" scoped>
.ui-spinner {
  display: inline-flex;

  &__icon {
    animation: ui-spinner-turn duration(spin) linear infinite;
  }

  &__label {
    @include visually-hidden;
  }
}

@keyframes ui-spinner-turn {
  to {
    rotate: 1turn;
  }
}
</style>
