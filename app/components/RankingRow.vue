<template>
  <div class="ranking-row">
    <button
      type="button"
      class="ranking-row__toggle"
      :aria-expanded="expanded"
      :aria-controls="detailsId"
      @click="emit('toggle')"
    >
      <span class="ranking-row__marker"><slot name="marker" /></span>
      <ItemAvatar
        class="ranking-row__avatar"
        :name="item.name"
        :image="item.image"
        size="sm"
      />
      <span class="ranking-row__text">
        <span class="ranking-row__name">{{ item.name }}</span>
        <span
          v-if="item.description"
          class="ranking-row__description"
        >{{ item.description }}</span>
        <span
          v-if="note"
          class="ranking-row__note"
        >{{ note }}</span>
      </span>
      <span
        v-if="movement || confidence"
        class="ranking-row__meta"
      >
        <UiBadge
          v-if="movement"
          :tone="movementTones[movement.kind]"
          class="ranking-row__movement"
        >
          <span aria-hidden="true">{{ movementSymbol }}</span>
          <span class="ranking-row__hidden">{{ movementLabel }}</span>
        </UiBadge>
        <span
          v-if="confidence"
          class="ranking-row__confidence"
          :title="$t(`ranking.confidence.${confidence}`)"
        >
          <span
            v-for="dot in 3"
            :key="dot"
            class="ranking-row__dot"
            :class="{ 'ranking-row__dot--on': dot <= dots[confidence] }"
          />
          <span class="ranking-row__hidden">{{ $t(`ranking.confidence.${confidence}`) }}</span>
        </span>
      </span>
      <UiIcon
        class="ranking-row__chevron"
        name="lucide:chevron-down"
      />
    </button>

    <div
      v-if="expanded"
      :id="detailsId"
      class="ranking-row__details"
    >
      <p v-if="duels.beat.length">
        <strong>{{ $t('ranking.beat') }}</strong> {{ duels.beat.join(', ') }}
      </p>
      <p v-if="duels.lostTo.length">
        <strong>{{ $t('ranking.lostTo') }}</strong> {{ duels.lostTo.join(', ') }}
      </p>
      <p v-if="!duels.beat.length && !duels.lostTo.length">
        {{ $t('ranking.noDuels') }}
      </p>
      <div class="ranking-row__actions">
        <UiButton
          size="sm"
          icon="lucide:pencil"
          :aria-label="$t('list.editItemNamed', { name: item.name })"
          @click="emit('edit')"
        >
          {{ $t('common.edit') }}
        </UiButton>
        <UiButton
          size="sm"
          variant="ghost"
          icon="lucide:trash-2"
          :aria-label="$t('list.deleteItemNamed', { name: item.name })"
          @click="emit('delete')"
        >
          {{ $t('common.delete') }}
        </UiButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ConfidenceLevel } from '#engine'
import type { Item } from '~/persistence/schema'

const props = defineProps<{
  item: Item
  /** Names of the items it beat and lost to in direct duels. */
  duels: { beat: readonly string[], lostTo: readonly string[] }
  expanded: boolean
  /** A short line below the name, e.g. the range of an unplaced item. */
  note?: string
  confidence?: ConfidenceLevel
  /** Since the previous ranking, after Start over. */
  movement?: Movement
}>()

const { t } = useI18n()

const dots: Record<ConfidenceLevel, number> = { low: 1, medium: 2, high: 3 }
const movementTones = { up: 'success', down: 'danger', same: 'neutral', new: 'accent' } as const

const movementSymbol = computed(() => {
  const movement = props.movement
  if (!movement) return ''
  return movement.kind === 'up' ? `↑${movement.by}` : movement.kind === 'down' ? `↓${movement.by}` : movement.kind === 'same' ? '=' : t('ranking.movement.newShort')
})
const movementLabel = computed(() => {
  const movement = props.movement
  if (!movement) return ''
  return movement.kind === 'up' || movement.kind === 'down'
    ? t(`ranking.movement.${movement.kind}`, movement.by)
    : t(`ranking.movement.${movement.kind}`)
})

const emit = defineEmits<{
  toggle: []
  edit: []
  delete: []
}>()

const detailsId = useId()
</script>

<style lang="sass" scoped>
.ranking-row
  // Phones put the movement and the confidence below the name, so long names keep their room.
  &__toggle
    display: grid
    grid-template-columns: auto auto minmax(0, 1fr) auto
    grid-template-areas: 'marker avatar text chevron' 'marker avatar meta chevron'
    column-gap: space(3)
    align-items: center
    width: 100%
    padding: space(2)
    font: inherit
    color: inherit
    text-align: start
    cursor: pointer
    background: none
    border: 0
    border-radius: radius(md)
    transition: background-color duration(fast) ease(standard)

    @include hover
      background: color(surface-hover)

    @include reduced-motion
      transition: none

    @include bp-up(sm)
      grid-template-columns: auto auto minmax(0, 1fr) auto auto
      grid-template-areas: 'marker avatar text meta chevron'

  &__marker
    grid-area: marker

  &__avatar
    grid-area: avatar

  &__text
    display: grid
    grid-area: text

  &__name
    font-weight: font-weight(semibold)
    overflow-wrap: anywhere

  &__description,
  &__note
    font-size: font-size(sm)
    color: color(text-muted)
    overflow-wrap: anywhere

  &__note
    color: color(text-subtle)

  &__meta
    display: flex
    grid-area: meta
    gap: space(3)
    align-items: center
    margin-top: space(1)

    @include bp-up(sm)
      margin-top: 0

  &__movement
    font-variant-numeric: tabular-nums

  &__confidence
    display: flex
    gap: space(1)

  &__dot
    width: space(2)
    height: space(2)
    border: border-width(thin) solid color(border-strong)
    border-radius: radius(full)

    &--on
      background: color(accent-text)
      border-color: color(accent-text)

  &__hidden
    @include visually-hidden

  &__chevron
    grid-area: chevron
    color: color(text-subtle)
    transition: rotate duration(normal) ease(standard)

    [aria-expanded="true"] > &
      rotate: 180deg

    @include reduced-motion
      transition: none

  &__details
    display: grid
    gap: space(2)
    padding: 0 space(2) space(3) calc(#{token(control-height, sm)} + #{space(5)})
    font-size: font-size(sm)
    color: color(text-muted)
    overflow-wrap: anywhere

    strong
      color: color(text)

  &__actions
    display: flex
    flex-wrap: wrap
    gap: space(2)
</style>
