<template>
  <UiCard
    as="article"
    class="list-card"
    padding="sm"
    interactive
  >
    <div class="list-card__thumbnail">
      <ItemAvatar
        :name="list.title"
        :image="thumbnail"
      />
    </div>

    <div class="list-card__body">
      <h2 class="list-card__title">
        <NuxtLink
          :to="path"
          class="list-card__link"
        >
          {{ list.title }}
        </NuxtLink>
      </h2>
      <div class="list-card__meta">
        <span>{{ $t('lists.items', list.items.length) }}</span>
        <ListStatusBadge :status="analysis.status" />
      </div>
      <div
        v-if="analysis.status === 'in-progress'"
        class="list-card__progress"
      >
        <UiProgress
          :value="Math.round(analysis.progress * 100)"
          :label="$t('lists.progress')"
          :value-text="duelsLeft"
        />
        <span
          class="list-card__left"
          aria-hidden="true"
        >{{ duelsLeft }}</span>
      </div>
    </div>

    <div
      ref="menu"
      class="list-card__actions"
    >
      <UiMenu :items="actions">
        <template #trigger>
          <UiIconButton
            icon="lucide:ellipsis-vertical"
            :label="$t('lists.actions', { title: list.title })"
            size="sm"
          />
        </template>
      </UiMenu>
    </div>
  </UiCard>
</template>

<script setup lang="ts">
import type { RankingList } from '~/persistence/schema'

const props = defineProps<{
  list: RankingList
}>()

const { t } = useI18n()
const lists = useListsStore()
const { duplicateItems, remove } = useListActions()
const { exportItems } = useExport()

const menu = useTemplateRef<HTMLElement>('menu')
const analysis = computed(() => lists.analysis(props.list.id))

/** The image of the best placed item that has one, else of the first one entered, else the list's initials. */
const thumbnail = computed(() => {
  const byId = new Map(props.list.items.map(item => [item.id, item]))
  // Before any duel the chain already holds one item, picked at random, so it says nothing yet.
  const { chain } = analysis.value
  const placed = chain.length > 1 ? chain.map(id => byId.get(id)) : []
  return [...placed, ...props.list.items].find(item => item?.image)?.image
})
const path = computed(() => `/lists/${props.list.id}`)
const duelsLeft = computed(() => t('lists.duelsLeft', analysis.value.remainingEstimate))

const actions = computed((): UiMenuItem[] => {
  const { status } = analysis.value
  const canRank = status !== 'ranked' && props.list.items.length >= LIMITS.minItems
  return [
    { label: t('lists.open'), icon: 'lucide:folder-open', onSelect: () => navigateTo(path.value) },
    ...(canRank
      ? [{ label: t(status === 'new' ? 'lists.start' : 'lists.continue'), icon: 'lucide:swords', onSelect: () => navigateTo(`${path.value}/duel`) }]
      : []),
    { separator: true },
    ...duplicateItems(props.list, status),
    ...exportItems(props.list),
    { separator: true },
    { label: t('lists.delete'), icon: 'lucide:trash-2', tone: 'danger', onSelect: () => remove(props.list, { returnFocus: () => menu.value?.querySelector('button') ?? pageHeading() }) },
  ]
})
</script>

<style lang="sass" scoped>
.list-card
  position: relative
  display: grid
  grid-template-columns: auto 1fr auto
  gap: space(4)
  align-items: start
  height: 100%

  &__thumbnail
    width: space(12)
    height: space(12)
    overflow: hidden
    font-size: font-size(lg)
    border-radius: radius(md)

  &__body
    display: grid
    gap: space(2)
    min-width: 0

  &__title
    font-size: font-size(lg)
    font-weight: font-weight(bold)
    line-height: line-height(tight)
    overflow-wrap: anywhere

  &__link
    color: color(text)
    text-decoration: none

    // The whole card opens the list. `__actions` sits above this layer.
    &::after
      position: absolute
      inset: 0
      content: ''
      border-radius: radius(lg)

    &:focus-visible
      outline: none

      &::after
        @include focus-ring

  &__meta
    display: flex
    flex-wrap: wrap
    gap: space(2)
    align-items: center
    font-size: font-size(sm)
    color: color(text-muted)

  &__progress
    display: grid
    gap: space(1)

  &__left
    font-size: font-size(xs)
    color: color(text-subtle)

  // A wrapper of our own: the menu and tooltip triggers drop the scoped style attribute, so styles on the button itself never apply.
  &__actions
    position: relative
    display: flex
</style>
