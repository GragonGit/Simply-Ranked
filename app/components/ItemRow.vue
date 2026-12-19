<template>
  <li
    class="item-row"
    :class="{
      'item-row--ranked': rank !== undefined,
      [`item-row--top-${rank}`]: rank !== undefined && rank <= 3,
      'item-row--end': $slots.end,
    }"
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
        v-if="$slots.note"
        class="item-row__note"
      ><slot name="note" /></span>
    </div>
    <div
      v-show="open"
      :id="detailsId"
      class="item-row__details"
    >
      <p
        v-if="$slots.details"
        class="item-row__duels"
      >
        <slot name="details" />
      </p>
      <UiButton
        size="sm"
        icon="lucide:pencil"
        :aria-label="$t('listPage.editItem', { name: item.name })"
        @click="$emit('edit')"
      >
        {{ $t('common.edit') }}
      </UiButton>
    </div>
    <div
      v-if="$slots.end"
      class="item-row__end"
    >
      <slot name="end" />
    </div>
  </li>
</template>

<script setup lang="ts">
import type { Item } from '~/persistence/schema'

// One item in the list page's ranking view. The name opens and closes the `details` slot and the edit
// button, in a line of their own below, so nothing above them moves. Editing is rare, so the button
// waits there. The `end` slot sits at the end of the row.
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
  grid-template-areas: 'avatar main' '. details'
  grid-template-columns: auto minmax(0, 1fr)
  column-gap: space(3)
  align-items: start
  padding-block: space(2)

  & + &
    border-top: border-width(thin) solid color(border)

  &--end
    grid-template-areas: 'avatar main end' '. details details'
    grid-template-columns: auto minmax(0, 1fr) auto

  &--ranked
    grid-template-areas: 'rank avatar main' '. . details'
    grid-template-columns: auto auto minmax(0, 1fr)

  &--ranked.item-row--end
    grid-template-areas: 'rank avatar main end' '. . details details'
    grid-template-columns: auto auto minmax(0, 1fr) auto

  // The place lines up with the middle of the avatar.
  &__rank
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
  &__duels
    font-size: font-size(sm)
    color: color(text-muted)
    overflow-wrap: anywhere

  &__details
    display: grid
    grid-area: details
    gap: space(2)
    justify-items: start
    margin-block-start: space(1)

  // As tall as the avatar, so what's in it sits next to the avatar's middle.
  &__end
    display: flex
    grid-area: end
    align-items: center
    min-height: space(10)
</style>
