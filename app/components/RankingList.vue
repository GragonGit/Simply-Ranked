<template>
  <div class="ranking">
    <ol class="ranking__list">
      <li
        v-for="(id, index) in analysis.chain"
        :key="id"
        class="ranking__row"
        :class="index < 3 && `ranking__row--podium-${index + 1}`"
      >
        <RankingRow
          :item="itemOf(id)"
          :duels="duelsOf(id)"
          :expanded="expanded.has(id)"
          :confidence="assessment?.items.get(id)?.level"
          :movement="moved?.get(id)"
          @toggle="toggle(id)"
          @edit="emit('edit', itemOf(id))"
          @delete="emit('delete', itemOf(id))"
        >
          <template #marker>
            <span class="ranking__rank">{{ index + 1 }}</span>
          </template>
        </RankingRow>
      </li>
    </ol>

    <section
      v-if="analysis.unplaced.length"
      class="ranking__unplaced"
      :aria-labelledby="unplacedHeadingId"
    >
      <h3 :id="unplacedHeadingId">
        {{ $t('ranking.notPlaced') }} ({{ analysis.unplaced.length }})
      </h3>
      <ul class="ranking__list">
        <li
          v-for="unplaced in analysis.unplaced"
          :key="unplaced.id"
          class="ranking__row"
        >
          <RankingRow
            :item="itemOf(unplaced.id)"
            :duels="duelsOf(unplaced.id)"
            :expanded="expanded.has(unplaced.id)"
            :note="rangeText(unplaced)"
            @toggle="toggle(unplaced.id)"
            @edit="emit('edit', itemOf(unplaced.id))"
            @delete="emit('delete', itemOf(unplaced.id))"
          >
            <template #marker>
              <span class="ranking__rank ranking__rank--open">?</span>
            </template>
          </RankingRow>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import type { Analysis, ItemId, RankingAssessment, UnplacedItem } from '#engine'
import type { Item, RankingList } from '~/persistence/schema'

const props = defineProps<{
  list: RankingList
  analysis: Analysis
  /** Confidence per item, on ranked lists. */
  assessment?: RankingAssessment | null
}>()

const emit = defineEmits<{
  edit: [item: Item]
  delete: [item: Item]
}>()

const { t } = useI18n()
const unplacedHeadingId = useId()

const items = computed(() => new Map(props.list.items.map(item => [item.id, item])))
const itemOf = (id: ItemId) => items.value.get(id)!

/** Names of the items each item beat or lost to in a direct answer. */
const duels = computed(() => {
  const result = new Map<ItemId, { beat: Set<string>, lostTo: Set<string> }>()
  const entry = (id: ItemId) => result.get(id) ?? result.set(id, { beat: new Set(), lostTo: new Set() }).get(id)!
  for (const answer of props.list.log) {
    if (answer.kind !== 'answer') continue
    entry(answer.winner).beat.add(itemOf(answer.loser).name)
    entry(answer.loser).lostTo.add(itemOf(answer.winner).name)
  }
  return result
})
const duelsOf = (id: ItemId) => {
  const known = duels.value.get(id)
  return { beat: [...known?.beat ?? []], lostTo: [...known?.lostTo ?? []] }
}

/** Slot `s` lies right before `chain[s]`, so the item is below #lo and above #(hi + 1). */
function rangeText({ range: [lo, hi], parked }: UnplacedItem) {
  const size = props.analysis.chain.length
  const range = lo > 0 && hi < size
    ? t('ranking.range.between', { above: lo, below: hi + 1 })
    : lo > 0
      ? t('ranking.range.below', { rank: lo })
      : hi < size
        ? t('ranking.range.above', { rank: hi + 1 })
        : t('ranking.range.anywhere')
  return parked ? `${range} · ${t('ranking.parked')}` : range
}

// Movement only makes sense once the list is ranked again (docs/DESIGN.md §3.9).
const moved = computed(() => (props.list.previousRanking && props.analysis.status === 'ranked'
  ? movements(props.list.previousRanking.order, props.analysis.chain)
  : null))

const expanded = ref(new Set<ItemId>())
function toggle(id: ItemId) {
  const next = new Set(expanded.value)
  if (!next.delete(id)) next.add(id)
  expanded.value = next
}
</script>

<style lang="sass" scoped>
.ranking
  display: grid
  gap: space(6)

  &__list
    display: grid
    padding: 0
    list-style: none

  &__row + &__row
    border-top: border-width(thin) solid color(border)

  &__unplaced
    display: grid
    gap: space(2)

    h3
      font-size: font-size(lg)

  &__rank
    display: grid
    flex-shrink: 0
    place-items: center
    min-width: token(control-height, sm)
    height: token(control-height, sm)
    padding-inline: space(1)
    font-weight: font-weight(bold)
    font-variant-numeric: tabular-nums
    color: color(text-muted)
    border-radius: radius(full)

    &--open
      color: color(text-subtle)

  @each $place in 1, 2, 3
    &__row--podium-#{$place} &__rank
      color: color(text)
      background: color(podium-#{$place})
</style>
