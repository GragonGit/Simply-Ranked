<template>
  <ListNotFound v-if="!list" />

  <div
    v-else
    class="list-page"
  >
    <header class="list-page__header">
      <div class="list-page__heading">
        <h1 class="list-page__title">
          {{ list.title }}
        </h1>
        <UiIconButton
          icon="lucide:pencil"
          :label="$t('listPage.edit')"
          size="sm"
          @click="editing = true"
        />
      </div>
      <p
        v-if="list.description"
        class="list-page__description"
      >
        {{ list.description }}
      </p>
      <div class="list-page__meta">
        <span>{{ $t('lists.items', list.items.length) }}</span>
        <ListStatusBadge :status="analysis!.status" />
      </div>
      <div
        v-if="analysis!.status === 'in-progress'"
        class="list-page__progress"
      >
        <UiProgress
          :value="Math.round(analysis!.progress * 100)"
          :label="$t('lists.progress')"
          :value-text="duelsLeft"
        />
        <span aria-hidden="true">{{ duelsLeft }}</span>
      </div>
      <div
        v-else-if="ranking"
        class="list-page__progress"
      >
        <UiProgress
          role="meter"
          :value="strength.percent"
          :label="$t('listPage.strength')"
          :value-text="strength.text"
        />
        <span aria-hidden="true">{{ $t('listPage.strengthValue', { percent: strength.text }) }}</span>
      </div>
    </header>

    <div class="list-page__toolbar">
      <div class="list-page__actions">
        <UiButton
          v-if="primary"
          :to="primary.to"
          variant="primary"
          :icon="primary.icon"
          @click="primary.start?.()"
        >
          {{ primary.label }}
        </UiButton>
        <UiButton
          ref="addButton"
          :variant="primary ? 'secondary' : 'primary'"
          icon="lucide:plus"
          @click="adding = true"
        >
          {{ $t('listPage.addItems') }}
        </UiButton>
        <UiButton
          v-if="list.log.length > 0"
          :to="`${path}/history`"
          icon="lucide:history"
        >
          {{ $t('pages.history') }}
        </UiButton>
        <div class="list-page__menus">
          <UiMenu :items="exportActions">
            <template #trigger>
              <UiIconButton
                icon="lucide:share"
                :label="$t('listPage.export')"
              />
            </template>
          </UiMenu>
          <div
            ref="more"
            class="list-page__more"
          >
            <UiMenu :items="moreActions">
              <template #trigger>
                <UiIconButton
                  icon="lucide:ellipsis"
                  :label="$t('listPage.more')"
                />
              </template>
            </UiMenu>
          </div>
        </div>
      </div>
      <p
        v-if="tooFew"
        class="list-page__hint"
      >
        {{ $t('listPage.addAtLeast') }}
      </p>
    </div>

    <section
      ref="items"
      class="list-page__items"
      :aria-labelledby="itemsHeadingId"
    >
      <div class="list-page__items-heading">
        <h2 :id="itemsHeadingId">
          {{ analysis!.status === 'new' ? $t('listPage.items') : $t('rankingView.title') }}
        </h2>
        <UiBadge v-if="analysis!.status === 'in-progress'">
          {{ $t('rankingView.provisional') }}
        </UiBadge>
      </div>
      <div
        v-if="comparison"
        class="list-page__comparison"
      >
        <span>{{ $t('rankingView.comparison', { date: comparison.date }) }}</span>
        <UiButton
          variant="ghost"
          size="sm"
          icon="lucide:x"
          @click="clearComparison"
        >
          {{ $t('rankingView.clearComparison') }}
        </UiButton>
      </div>
      <p
        v-if="list.items.length === 0"
        class="list-page__hint"
      >
        {{ $t('listPage.noItems') }}
      </p>
      <RankingView
        v-else
        :list="list"
        :analysis="analysis!"
        @edit="editItem"
      />
    </section>

    <EditListDialog
      v-model:open="editing"
      :list="list"
    />
    <AddItemsDialog
      v-model:open="adding"
      :list="list"
    />
    <EditItemDialog
      v-model:open="itemDialogOpen"
      :list="list"
      :item-id="editingItemId"
      @deleted="focusAfterDelete"
    />
    <CelebrationOverlay
      v-if="celebrating"
      @done="celebrating = false"
    />
  </div>
</template>

<script setup lang="ts">
import type { ItemId } from '#engine'

const { t, locale } = useI18n()
const route = useRoute()
const lists = useListsStore()
const { duplicateItems, remove } = useListActions()
const { exportItems } = useExport()
const { rankingItems } = useRankingExport()
const confirm = useConfirm()

const id = computed(() => String(route.params.id))
const list = computed(() => lists.list(id.value))
const analysis = computed(() => (list.value ? lists.analysis(id.value) : undefined))
const path = computed(() => `/lists/${id.value}`)
const duelsLeft = computed(() => t('lists.duelsLeft', analysis.value?.remainingEstimate ?? 0))
const ranking = computed(() => (list.value ? lists.strength(id.value) : null))
const strength = computed(() => {
  const share = ranking.value?.strength ?? 0
  return { percent: wholePercent(share), text: formatPercent(share, locale.value) }
})
/** Every nearby pair was compared, so Refine has nothing left to do. */
const refined = computed(() => ranking.value?.strength === 1)
const tooFew = computed(() => (list.value?.items.length ?? 0) < LIMITS.minItems)
const itemsHeadingId = useId()
const celebrating = ref(useCelebration().take(id.value))

const editing = ref(false)
const adding = ref(false)
const itemDialogOpen = ref(false)
const editingItemId = ref<ItemId | null>(null)

const items = useTemplateRef<HTMLElement>('items')
const addButton = useTemplateRef<{ $el: HTMLElement }>('addButton')
const more = useTemplateRef<HTMLElement>('more')
/** Takes the focus after a question from its menu, since the menu item is gone by then. */
const moreButton = () => more.value?.querySelector('button')
const toggles = () => [...items.value?.querySelectorAll<HTMLElement>('.item-row__toggle') ?? []]
/** Where the edited item's row is shown, for the focus if it gets deleted. */
let editingRow = 0

function editItem(itemId: ItemId) {
  editingRow = toggles().findIndex(toggle => toggle.closest<HTMLElement>('[data-item]')?.dataset.item === itemId)
  editingItemId.value = itemId
  itemDialogOpen.value = true
}

/** To the row that moved up into the deleted one's place, or the last one. */
function focusAfterDelete() {
  const rows = toggles()
  ;(rows[Math.min(editingRow, rows.length - 1)] ?? addButton.value?.$el)?.focus()
}

useHead({ title: () => list.value?.title ?? t('listPage.notFound.title') })

/**
 * Ranking needs two items. Until then, adding items is the main action (docs/DESIGN.md §3.4). So it is
 * once Refine has nothing left to do. Refine starts a new session from here (§4.8).
 */
const primary = computed((): { label: string, icon: string, to: string, start?: () => void } | null => {
  if (!list.value || tooFew.value || refined.value) return null
  return {
    'new': { label: t('lists.start'), icon: 'lucide:swords', to: `${path.value}/duel` },
    'in-progress': { label: t('lists.continue'), icon: 'lucide:swords', to: `${path.value}/duel` },
    'ranked': { label: t('listPage.refine'), icon: 'lucide:sparkles', to: `${path.value}/duel?mode=refine`, start: () => lists.startRefine(id.value) },
  }[analysis.value!.status]
})

/** The ranking once there is one, then the whole list as a file (docs/DESIGN.md §7). */
const exportActions = computed((): UiMenuItem[] => {
  const current = list.value
  if (!current) return []
  const listItems = exportItems(current, { full: t('listPage.exportList'), withoutUploads: t('listPage.exportListWithoutUploads') })
  if (analysis.value!.status === 'new') return listItems
  return [...rankingItems(current, analysis.value!), { separator: true }, ...listItems]
})

const moreActions = computed((): UiMenuItem[] => {
  const current = list.value
  if (!current) return []
  return [
    { label: t('listPage.edit'), icon: 'lucide:pencil', onSelect: () => (editing.value = true) },
    ...(current.items.some(item => item.image) ? [{ label: t('pages.images'), icon: 'lucide:crosshair', onSelect: () => navigateTo(`${path.value}/images`) }] : []),
    ...(current.log.length > 0 ? [{ label: t('listPage.startOver'), icon: 'lucide:list-restart', onSelect: startOver }] : []),
    { separator: true },
    ...duplicateItems(current, analysis.value!.status, copy => navigateTo(`/lists/${copy.id}`)),
    { separator: true },
    { label: t('lists.delete'), icon: 'lucide:trash-2', tone: 'danger', onSelect: () => remove(current, { before: () => navigateTo('/'), returnFocus: moreButton }) },
  ]
})

/** Clears the answers. A ranked list keeps its ranking to show how items move (docs/DESIGN.md §3.9). */
async function startOver() {
  const { id, title } = list.value!
  const ranked = analysis.value!.status === 'ranked'
  const confirmed = await confirm({
    title: t('listPage.startOverConfirm.title', { title }),
    description: t(ranked ? 'listPage.startOverConfirm.ranked' : 'listPage.startOverConfirm.text'),
    confirmLabel: t('listPage.startOver'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
    returnFocus: moreButton,
  })
  if (confirmed) lists.startOver(id)
}

/** The ranking from before Start over that the movement compares with, once the list is ranked again. */
const comparison = computed(() => {
  const previous = analysis.value?.status === 'ranked' ? list.value?.previousRanking : null
  return previous ? { date: new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }).format(previous.rankedAt) } : null
})

async function clearComparison() {
  const confirmed = await confirm({
    title: t('rankingView.clearConfirm.title'),
    description: t('rankingView.clearConfirm.text', { date: comparison.value!.date }),
    confirmLabel: t('rankingView.clearComparison'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
    // The button is gone by then.
    returnFocus: () => items.value?.querySelector<HTMLElement>('.item-row__toggle'),
  })
  if (confirmed) lists.clearComparison(id.value)
}
</script>

<style lang="sass" scoped>
.list-page
  display: grid
  gap: space(6)
  max-width: token(width, content)
  margin-inline: auto

  &__header
    display: grid
    gap: space(3)

  &__heading
    display: flex
    gap: space(2)
    align-items: center

  &__title
    min-width: 0
    overflow-wrap: anywhere

  &__description
    color: color(text-muted)
    white-space: pre-line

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
    font-size: font-size(sm)
    color: color(text-subtle)

  &__actions
    display: flex
    flex-wrap: wrap
    gap: space(2)
    align-items: center

  // A wrapper of our own, see the note in ListCard.vue.
  &__menus
    display: flex
    gap: space(2)
    margin-inline-start: auto

  &__more
    display: flex

  &__toolbar
    display: grid
    gap: space(2)

  &__hint
    font-size: font-size(sm)
    color: color(text-muted)

  &__items
    display: grid
    gap: space(3)

  &__items-heading
    display: flex
    gap: space(2)
    align-items: center

  &__comparison
    display: flex
    flex-wrap: wrap
    gap: space(1) space(3)
    align-items: center
    font-size: font-size(sm)
    color: color(text-muted)
</style>
