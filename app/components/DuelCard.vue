<template>
  <!-- A click doesn't move focus here, so Space still skips after a click instead of pressing this card. -->
  <button
    type="button"
    class="duel-card"
    :class="`duel-card--${side}`"
    :aria-keyshortcuts="side === 'left' ? 'ArrowLeft' : 'ArrowRight'"
    @mousedown.prevent
  >
    <span
      :key="`${item.id}:${turn}`"
      class="duel-card__content"
    >
      <span class="duel-card__image">
        <ItemAvatar
          :name="item.name"
          :image="item.image"
          :whole="wholeImage"
        />
      </span>
      <span class="duel-card__text">
        <span class="duel-card__name">{{ item.name }}</span>
        <span
          v-if="item.description || reserveDescription"
          class="duel-card__description"
        >{{ item.description }}</span>
      </span>
    </span>
    <UiKbd
      class="duel-card__key"
      aria-hidden="true"
    >
      {{ side === 'left' ? '←' : '→' }}
    </UiKbd>
  </button>
</template>

<script setup lang="ts">
import type { Item } from '~/persistence/schema'

// One side of a duel (docs/DESIGN.md §3.5). Both cards always have the same size, image or not.
defineProps<{
  item: Item
  /** Left on wide screens, on top on phones. Sets the arrow key that picks it. */
  side: 'left' | 'right'
  /** Changes with every answer, skip and undo, so the content pops in again even for the same item. */
  turn: number
  /** Keeps a line free for a missing description, so the card is as tall as in the duels before and after. */
  reserveDescription?: boolean
  wholeImage?: boolean
}>()
</script>

<style lang="sass" scoped>
.duel-card
  position: relative
  display: flex
  min-width: 0
  padding: space(3)
  color: color(text)
  text-align: start
  cursor: pointer
  background: color(surface-raised)
  border: border-width(thick) solid color(border)
  border-radius: radius(lg)
  box-shadow: shadow(sm)
  transition: border-color duration(fast) ease(standard), box-shadow duration(fast) ease(standard), scale duration(fast) ease(standard)

  @include hover
    border-color: color(accent)
    box-shadow: shadow(md)

  &:active
    scale: token(scale, press)

  &:focus-visible
    @include focus-ring

  @include reduced-motion
    transition: none

    &:active
      scale: none

  &__content
    display: flex
    flex: 1
    gap: space(3)
    align-items: center
    min-width: 0
    animation: duel-card-in duration(normal) ease(standard)

    @include bp-up(sm)
      flex-direction: column
      align-items: stretch

    @include reduced-motion
      animation: none

  &__image
    flex: none
    width: clamp(#{space(20)}, 15svh, #{space(32)})
    height: auto
    aspect-ratio: 1
    overflow: hidden
    font-size: font-size(display)
    border-radius: radius(md)

    @include bp-up(sm)
      width: 100%
      aspect-ratio: 4 / 3

  &__text
    display: grid
    gap: space(1)
    min-width: 0

    @include bp-up(sm)
      justify-items: center
      text-align: center

  &__name
    font-size: font-size(lg)
    font-weight: font-weight(semibold)
    overflow-wrap: anywhere

  &__description
    font-size: font-size(sm)
    color: color(text-muted)
    overflow-wrap: anywhere

    @include bp-up(sm)
      min-height: 1lh

    // On phones the image is taller than the text anyway.
    @include bp-down(sm)
      &:empty
        display: none

  // Only where there's likely a keyboard. On wide screens, inside the image's outer corner.
  &__key
    position: absolute
    inset-block-start: space(2)
    inset-inline-end: space(2)

    @include bp-up(sm)
      inset-block-start: space(5)
      inset-inline-end: space(5)

    @media (hover: none)
      display: none

  &--left &__key
    @include bp-up(sm)
      inset-inline: space(5) auto

@keyframes duel-card-in
  from
    opacity: 0
    scale: token(scale, pop)
</style>
