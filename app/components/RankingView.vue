<template>
  <ul
    v-if="analysis.status === 'new'"
    class="ranking-view__list"
  >
    <ItemRow
      v-for="item in list.items"
      :key="item.id"
      :item="item"
      @edit="$emit('edit', item.id)"
    />
  </ul>

  <div
    v-else
    class="ranking-view"
  >
    <ol class="ranking-view__list">
      <ItemRow
        v-for="(item, index) in placed"
        :key="item.id"
        :item="item"
        :rank="index + 1"
        @edit="$emit('edit', item.id)"
      >
        <template #details>
          {{ duelsText(item.id) }}
        </template>
        <template
          v-if="movement"
          #end
        >
          <span class="ranking-view__move">
            <UiBadge
              :tone="movement.get(item.id)!.tone"
              :icon="movement.get(item.id)!.icon"
              aria-hidden="true"
            >{{ movement.get(item.id)!.text }}</UiBadge>
            <span class="ranking-view__spoken">{{ movement.get(item.id)!.spoken }}</span>
          </span>
        </template>
      </ItemRow>
    </ol>

    <section
      v-if="unplaced.length > 0"
      class="ranking-view__unplaced"
      :aria-labelledby="unplacedHeadingId"
    >
      <h3 :id="unplacedHeadingId">
        {{ $t('rankingView.unplaced') }}
      </h3>
      <ul class="ranking-view__list">
        <ItemRow
          v-for="{ item, range } in unplaced"
          :key="item.id"
          :item="item"
          @edit="$emit('edit', item.id)"
        >
          <template #note>
            {{ rangeText(range) }}
          </template>
          <template #details>
            {{ duelsText(item.id) }}
          </template>
        </ItemRow>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import type { Analysis, ItemId } from '#engine'
import type { RankingList } from '~/persistence/schema'

// The list page's items (docs/DESIGN.md §3.6): as entered while new, else the ranking so far, best first,
// with the items that aren't placed yet and where they may still go.
const props = defineProps<{
  list: RankingList
  analysis: Analysis
}>()

defineEmits<{
  edit: [itemId: ItemId]
}>()

const { t, locale } = useI18n()
const unplacedHeadingId = useId()

const byId = computed(() => new Map(props.list.items.map(item => [item.id, item])))
const placed = computed(() => props.analysis.chain.map(id => byId.value.get(id)!))

/** Known ranges first, from the top, then the items that could still go anywhere. In entry order on a tie. */
const unplaced = computed(() => {
  const size = props.analysis.chain.length
  const entry = new Map(props.list.items.map((item, index) => [item.id, index]))
  const anywhere = ([lo, hi]: readonly [number, number]) => Number(lo === 0 && hi === size)
  return props.analysis.unplaced
    .map(({ id, range }) => ({ item: byId.value.get(id)!, range }))
    .toSorted((a, b) => anywhere(a.range) - anywhere(b.range)
      || a.range[0] - b.range[0]
      || a.range[1] - b.range[1]
      || entry.get(a.item.id)! - entry.get(b.item.id)!)
})

/** Slot `s` is right before the item at place `s + 1` (engine/analysis.ts). */
function rangeText([lo, hi]: readonly [number, number]): string {
  const size = props.analysis.chain.length
  if (lo === 0 && hi === size) return t('rankingView.range.anywhere')
  if (lo === 0) return t('rankingView.range.above', { place: hi + 1 })
  if (hi === size) return t('rankingView.range.below', { place: lo })
  return t('rankingView.range.between', { above: lo, below: hi + 1 })
}

/**
 * How far each item moved since the ranking before Start over (docs/DESIGN.md §3.6), by place number, so
 * items below a deleted one moved up. Shown once the list is ranked again.
 */
const movement = computed(() => {
  const previous = props.list.previousRanking
  if (props.analysis.status !== 'ranked' || !previous) return null
  const places = new Map(previous.order.map((id, index) => [id, index]))
  return new Map(props.analysis.chain.map((id, index) => [id, move(places.get(id), index)]))
})

function move(before: number | undefined, now: number): { tone: 'success' | 'danger' | 'neutral' | 'accent', icon?: string, text: string, spoken: string } {
  if (before === undefined) return { tone: 'accent', text: t('rankingView.movement.new'), spoken: t('rankingView.movement.new') }
  const places = before - now
  if (places > 0) return { tone: 'success', icon: 'lucide:arrow-up', text: String(places), spoken: t('rankingView.movement.up', places) }
  if (places < 0) return { tone: 'danger', icon: 'lucide:arrow-down', text: String(-places), spoken: t('rankingView.movement.down', -places) }
  return { tone: 'neutral', icon: 'lucide:equal', text: '0', spoken: t('rankingView.movement.same') }
}

/** Who each item beat and lost to in a duel. Inherited answers come from deleted items, not duels. */
const duels = computed(() => {
  const result = new Map<ItemId, { beat: Set<ItemId>, lostTo: Set<ItemId> }>()
  const of = (id: ItemId) => result.get(id) ?? result.set(id, { beat: new Set(), lostTo: new Set() }).get(id)!
  for (const entry of props.list.log) {
    if (entry.kind !== 'answer' || entry.source === 'inherited') continue
    of(entry.winner).beat.add(entry.loser)
    of(entry.loser).lostTo.add(entry.winner)
  }
  return result
})

function duelsText(id: ItemId): string {
  const { beat, lostTo } = duels.value.get(id) ?? { beat: new Set<ItemId>(), lostTo: new Set<ItemId>() }
  const parts = [
    ...(beat.size > 0 ? [t('rankingView.beat', { names: names(beat) })] : []),
    ...(lostTo.size > 0 ? [t('rankingView.lostTo', { names: names(lostTo) })] : []),
  ]
  return parts.length > 0 ? parts.join(' · ') : t('rankingView.noDuels')
}

/** In ranking order, the unplaced ones last. */
function names(ids: Set<ItemId>): string {
  const places = new Map(props.analysis.chain.map((id, index) => [id, index]))
  const place = (id: ItemId) => places.get(id) ?? places.size
  const sorted = [...ids].toSorted((a, b) => place(a) - place(b))
  return new Intl.ListFormat(locale.value, { type: 'conjunction' })
    .format(sorted.map(id => byId.value.get(id)?.name ?? '').filter(Boolean))
}
</script>

<style lang="sass" scoped>
.ranking-view
  display: grid
  gap: space(5)

  &__list
    display: grid
    padding: 0
    margin: 0
    list-style: none

  // As wide in every row as most badges, so the names and chevrons line up.
  &__move
    display: flex
    justify-content: flex-end
    min-width: space(12)

  &__spoken
    @include visually-hidden

  &__unplaced
    display: grid
    gap: space(2)

    h3
      font-size: font-size(md)
      color: color(text-muted)
</style>
