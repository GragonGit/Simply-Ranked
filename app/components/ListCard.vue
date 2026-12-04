<template>
  <UiCard
    as="article"
    class="list-card"
    interactive
  >
    <ItemAvatar
      :name="list.title"
      :image="thumbnail"
    />

    <div class="list-card__body">
      <h2 class="list-card__title">
        <NuxtLink
          :to="`/lists/${list.id}`"
          class="list-card__link"
        >
          {{ list.title }}
        </NuxtLink>
      </h2>
      <p class="list-card__meta">
        <span>{{ $t('home.items', list.items.length) }}</span>
        <UiBadge :tone="statusTones[analysis.status]">
          {{ $t(`status.${analysis.status}`) }}
        </UiBadge>
      </p>
      <UiProgress
        v-if="analysis.status === 'in-progress'"
        :value="percent"
        :label="$t('home.progress')"
        :value-text="$t('home.progressValue', { percent })"
      />
    </div>

    <UiMenu :items="menuItems">
      <template #trigger>
        <UiIconButton
          icon="lucide:ellipsis-vertical"
          :label="$t('home.moreActionsFor', { title: list.title })"
          size="sm"
          class="list-card__menu"
        />
      </template>
    </UiMenu>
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
const toast = useToast()
const { exportList } = useExport()

const analysis = computed(() => lists.analysisOf(props.list.id))
const percent = computed(() => Math.round(analysis.value.progress * 100))

// The top-ranked item's image, or the first item's that has one (docs/DESIGN.md §3.2).
const thumbnail = computed(() => {
  const top = props.list.items.find(item => item.id === analysis.value.chain[0])
  return top?.image ?? props.list.items.find(item => item.image)?.image ?? null
})

const statusTones = { 'new': 'neutral', 'in-progress': 'accent', 'ranked': 'success' } as const

async function duplicate(withProgress: boolean) {
  const title = t('home.copyTitle', { title: props.list.title }).slice(0, LIMITS.titleLength)
  await lists.duplicateList(props.list.id, { title, withProgress })
  toast.show({ title: t('home.duplicated', { title }), tone: 'success' })
}

async function remove() {
  const confirmed = await confirm({
    title: t('home.deleteTitle', { title: props.list.title }),
    description: t('home.deleteText'),
    confirmLabel: t('common.delete'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
  })
  if (!confirmed) return
  lists.deleteList(props.list.id)
  toast.show({ title: t('common.deletedNamed', { name: props.list.title }), tone: 'success' })
}

const menuItems = computed((): UiMenuItem[] => {
  const canRank = analysis.value.status !== 'ranked' && props.list.items.length >= LIMITS.itemsToRank
  return [
    { label: t('home.menu.open'), icon: 'lucide:arrow-right', onSelect: () => navigateTo(`/lists/${props.list.id}`) },
    ...(canRank ? [{ label: t('home.menu.continue'), icon: 'lucide:swords', onSelect: () => navigateTo(`/lists/${props.list.id}/duel`) }] : []),
    { label: t('home.menu.duplicate'), icon: 'lucide:copy', onSelect: () => duplicate(true) },
    { label: t('home.menu.duplicateFresh'), icon: 'lucide:copy-plus', onSelect: () => duplicate(false) },
    { label: t('export.listFile'), icon: 'lucide:file-down', onSelect: () => exportList(props.list.id) },
    { separator: true },
    { label: t('home.menu.delete'), icon: 'lucide:trash-2', tone: 'danger', onSelect: remove },
  ]
})
</script>

<style lang="sass" scoped>
.list-card
  position: relative
  display: flex
  gap: space(4)
  align-items: flex-start

  &__body
    display: grid
    flex: 1
    gap: space(2)
    min-width: 0

  &__title
    font-size: font-size(lg)
    overflow-wrap: anywhere

  // The link covers the whole card, so the card is one big target. The menu sits above it.
  &__link
    color: color(text)
    text-decoration: none

    &::after
      position: absolute
      inset: 0
      content: ''
      border-radius: inherit

  &__meta
    display: flex
    flex-wrap: wrap
    gap: space(2)
    align-items: center
    font-size: font-size(sm)
    color: color(text-muted)

  &__menu
    position: relative
    z-index: 1
</style>
