<template>
  <section
    class="ui-notice"
    :class="`ui-notice--${tone}`"
    :aria-labelledby="titleId"
  >
    <UiIcon
      :name="icon"
      size="md"
      class="ui-notice__icon"
    />
    <div class="ui-notice__text">
      <p
        :id="titleId"
        class="ui-notice__title"
      >
        {{ title }}
      </p>
      <slot />
    </div>
    <div
      v-if="$slots.actions"
      class="ui-notice__actions"
    >
      <slot name="actions" />
    </div>
  </section>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  title: string
  /** Full Iconify name. */
  icon: string
  tone?: 'accent' | 'warning'
}>(), {
  tone: 'accent',
})

const titleId = useId()
</script>

<style lang="sass" scoped>
.ui-notice
  display: grid
  grid-template-columns: auto 1fr
  gap: space(3)
  align-items: start
  padding: space(4) space(5)
  color: color(text)
  border: border-width(thin) solid color(border)
  border-radius: radius(lg)

  &--accent
    background: color(accent-subtle)

    .ui-notice__icon
      color: color(accent-text)

  &--warning
    background: color(warning-subtle)

    .ui-notice__icon
      color: color(warning)

  &__icon
    // Level with the first line of the title.
    margin-top: space(1)

  &__text
    display: grid
    gap: space(1)
    min-width: 0
    overflow-wrap: anywhere

  &__title
    font-weight: font-weight(semibold)

  &__actions
    display: flex
    flex-wrap: wrap
    grid-column: 1 / -1
    gap: space(2)
    justify-content: flex-end
</style>
