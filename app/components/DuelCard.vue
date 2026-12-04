<template>
  <button
    type="button"
    class="duel-card"
    :aria-keyshortcuts="shortcut"
  >
    <span class="duel-card__image">
      <ItemAvatar
        :name="item.name"
        :image="item.image"
        size="fill"
      />
    </span>
    <span class="duel-card__name">{{ item.name }}</span>
    <span
      v-if="item.description"
      class="duel-card__description"
    >{{ item.description }}</span>
  </button>
</template>

<script setup lang="ts">
import type { Item } from '~/persistence/schema'

defineProps<{
  item: Item
  /** The key that picks this card, for assistive technology. */
  shortcut: string
}>()
</script>

<style lang="sass" scoped>
.duel-card
  @include surface(raised)

  display: flex
  flex-direction: column
  gap: space(2)
  align-items: center
  min-width: 0
  padding: space(3)
  font: inherit
  color: color(text)
  text-align: center
  cursor: pointer
  transition: border-color duration(fast) ease(standard), translate duration(fast) ease(standard), scale duration(fast) ease(standard)

  @include hover
    border-color: color(accent-text)
    translate: 0 calc(-1 * #{space(1)})

  &:active
    scale: token(scale, press)

  @include reduced-motion
    transition: none

    &:active
      scale: none

  @include bp-up(md)
    padding: space(4)

  &__image
    display: block
    width: 100%

  &__name
    font-size: font-size(md)
    font-weight: font-weight(bold)
    overflow-wrap: anywhere

    @include bp-up(md)
      font-size: font-size(lg)

  &__description
    font-size: font-size(sm)
    color: color(text-muted)
    overflow-wrap: anywhere
</style>
