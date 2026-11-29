<template>
  <div class="ui-empty-state">
    <span
      v-if="icon"
      class="ui-empty-state__icon"
    >
      <UiIcon
        :name="icon"
        size="xl"
      />
    </span>
    <component
      :is="headingTag"
      class="ui-empty-state__title"
    >
      {{ title }}
    </component>
    <div
      v-if="$slots.default"
      class="ui-empty-state__description"
    >
      <slot />
    </div>
    <div
      v-if="$slots.actions"
      class="ui-empty-state__actions"
    >
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  title: string
  /** Full Iconify name, shown large above the title. */
  icon?: string
  /** Fits the title into the page's heading outline. `h1` when the empty state is all the page shows. */
  headingTag?: 'h1' | 'h2' | 'h3' | 'p'
}>(), {
  headingTag: 'h2',
})
</script>

<style lang="sass" scoped>
.ui-empty-state
  display: grid
  justify-items: center
  gap: space(3)
  padding: space(10) space(6)
  text-align: center

  &__icon
    display: grid
    place-items: center
    padding: space(4)
    margin-bottom: space(2)
    color: color(accent-text)
    background: color(accent-subtle)
    border-radius: radius(full)

  &__title
    font-size: font-size(xl)
    font-weight: font-weight(bold)

  &__description
    max-width: token(width, prose)
    color: color(text-muted)

  &__actions
    display: flex
    flex-wrap: wrap
    gap: space(3)
    justify-content: center
    margin-top: space(3)
</style>
