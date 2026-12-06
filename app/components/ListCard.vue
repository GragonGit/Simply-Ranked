<template>
  <UiCard
    as="article"
    class="list-card"
    padding="sm"
    interactive
  >
    <div class="list-card__thumbnail">
      <MonogramTile :name="list.title" />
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

    <div class="list-card__actions">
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
const confirm = useConfirm()

const analysis = computed(() => lists.analysis(props.list.id))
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
    ...(status === 'new'
      ? [{ label: t('lists.duplicate'), icon: 'lucide:copy', onSelect: () => duplicate(false) }]
      : [
          { label: t('lists.duplicateWithProgress'), icon: 'lucide:copy', onSelect: () => duplicate(true) },
          { label: t('lists.duplicateFresh'), icon: 'lucide:copy-plus', onSelect: () => duplicate(false) },
        ]),
    { separator: true },
    { label: t('lists.delete'), icon: 'lucide:trash-2', tone: 'danger', onSelect: remove },
  ]
})

/** "Seasons (copy)", shortening the original title if the copy would be too long. */
function copyTitle(title: string) {
  const room = LIMITS.listTitle - t('lists.copyTitle', { title: '' }).length
  return t('lists.copyTitle', { title: title.slice(0, room).trimEnd() })
}

function duplicate(withProgress: boolean) {
  void lists.duplicateList(props.list.id, { title: copyTitle(props.list.title), withProgress })
}

async function remove() {
  const confirmed = await confirm({
    title: t('lists.deleteConfirm.title', { title: props.list.title }),
    description: t('lists.deleteConfirm.text'),
    confirmLabel: t('lists.delete'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
  })
  if (confirmed) lists.deleteList(props.list.id)
}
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
