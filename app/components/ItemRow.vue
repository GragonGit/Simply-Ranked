<template>
  <li
    class="item-row"
    :class="{ 'item-row--ranked': rank !== undefined, [`item-row--top-${rank}`]: rank !== undefined && rank <= 3 }"
    :data-item="item.id"
  >
    <span
      v-if="rank !== undefined"
      class="item-row__rank"
    >{{ rank }}</span>
    <span class="item-row__avatar">
      <ItemAvatar
        :name="item.name"
        :image="item.image"
      />
    </span>
    <div class="item-row__body">
      <button
        v-if="$slots.details"
        type="button"
        class="item-row__toggle"
        :aria-expanded="open"
        :aria-controls="detailsId"
        @click="open = !open"
      >
        <span class="item-row__text">
          <span class="item-row__name">{{ item.name }}</span>
          <span
            v-if="item.description"
            class="item-row__description"
          >{{ item.description }}</span>
        </span>
        <UiIcon
          name="lucide:chevron-down"
          class="item-row__chevron"
        />
      </button>
      <span
        v-else
        class="item-row__text"
      >
        <span class="item-row__name">{{ item.name }}</span>
        <span
          v-if="item.description"
          class="item-row__description"
        >{{ item.description }}</span>
      </span>
      <span
        v-if="$slots.note"
        class="item-row__note"
      ><slot name="note" /></span>
    </div>
    <div
      v-if="$slots.details"
      v-show="open"
      :id="detailsId"
      class="item-row__details"
    >
      <slot name="details" />
    </div>
    <div class="item-row__end">
      <slot name="end" />
      <!-- A wrapper of our own, see the note in ListCard.vue. -->
      <div class="item-row__actions">
        <UiIconButton
          icon="lucide:pencil"
          :label="$t('listPage.editItem', { name: item.name })"
          size="sm"
          @click="$emit('edit')"
        />
      </div>
    </div>
  </li>
</template>

<script setup lang="ts">
import type { Item } from '~/persistence/schema'

// One item in the list page's ranking view. With a `details` slot, the name opens and closes it, in a
// line of its own below, so nothing above it moves. The `end` slot goes before the edit button.
defineProps<{
  item: Item
  /** Its place in the ranking. The top three get medal colors. */
  rank?: number
}>()

defineEmits<{
  edit: []
}>()

const open = ref(false)
const detailsId = useId()
</script>

<style lang="sass" scoped>
.item-row
  display: grid
  grid-template-areas: 'avatar main end' '. details .'
  grid-template-columns: auto minmax(0, 1fr) auto
  column-gap: space(3)
  align-items: start
  padding-block: space(2)

  & + &
    border-top: border-width(thin) solid color(border)

  &--ranked
    grid-template-areas: 'rank avatar main end' '. . details .'
    grid-template-columns: auto auto minmax(0, 1fr) auto

  // The place and the edit button line up with the middle of the avatar.
  &__rank,
  &__end
    margin-block-start: space(1)

  &__rank
    display: grid
    grid-area: rank
    place-items: center
    width: space(8)
    height: space(8)
    font-size: font-size(sm)
    font-weight: font-weight(bold)
    color: color(text-muted)
    border-radius: radius(full)

  @for $place from 1 through 3
    &--top-#{$place} &__rank
      color: color(on-medal)
      background: color(medal-#{$place})

  &__avatar
    grid-area: avatar
    width: space(10)
    height: space(10)
    overflow: hidden
    font-size: font-size(sm)
    border-radius: radius(sm)

  // At least as tall as the avatar, so a short name sits next to its middle.
  &__body
    display: grid
    grid-area: main
    gap: space(1)
    align-content: center
    min-height: space(10)

  &__toggle
    display: flex
    gap: space(2)
    align-items: center
    justify-content: space-between
    padding: 0
    color: inherit
    text-align: start
    cursor: pointer
    background: none
    border: 0
    border-radius: radius(sm)

    &:focus-visible
      @include focus-ring

    @include hover
      .item-row__name
        color: color(accent-text)

  &__text
    display: grid
    min-width: 0

  &__name
    font-weight: font-weight(semibold)
    overflow-wrap: anywhere

  &--top-1 &__name
    font-size: font-size(lg)

  &__description
    font-size: font-size(sm)
    color: color(text-muted)
    overflow-wrap: anywhere

  &__chevron
    flex: none
    color: color(text-muted)
    transition: rotate duration(fast) ease(standard)

    @include reduced-motion
      transition: none

  &__toggle[aria-expanded='true'] &__chevron
    rotate: 0.5turn

  &__note,
  &__details
    font-size: font-size(sm)
    color: color(text-muted)
    overflow-wrap: anywhere

  &__details
    grid-area: details
    margin-block-start: space(1)

  &__end
    display: flex
    grid-area: end
    gap: space(2)
    align-items: center

  &__actions
    display: flex
</style>
