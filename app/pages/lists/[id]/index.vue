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
        <p
          v-if="list.description"
          class="list-page__description"
        >
          {{ list.description }}
        </p>
        <p class="list-page__status">
          <UiBadge :tone="statusTones[analysis.status]">
            {{ $t(`status.${analysis.status}`) }}
          </UiBadge>
          <span v-if="analysis.status === 'in-progress'">{{ $t('list.duelsLeft', analysis.remainingEstimate) }}</span>
          <span v-if="assessment">{{ $t('ranking.strength', { percent: Math.round(assessment.strength * 100) }) }}</span>
        </p>
        <UiProgress
          v-if="analysis.status === 'in-progress'"
          :value="percent"
          :label="$t('home.progress')"
          :value-text="$t('home.progressValue', { percent })"
        />
      </div>

      <div class="list-page__actions">
        <UiButton
          v-if="tooFew"
          variant="primary"
          icon="lucide:list-plus"
          @click="addOpen = true"
        >
          {{ $t('list.addItems') }}
        </UiButton>
        <template v-else>
          <UiButton
            v-if="analysis.status !== 'ranked'"
            :to="`/lists/${list.id}/duel`"
            variant="primary"
            icon="lucide:swords"
          >
            {{ analysis.status === 'new' ? $t('list.start') : $t('list.continue') }}
          </UiButton>
          <UiButton
            v-else-if="canRefine"
            variant="primary"
            icon="lucide:sparkles"
            @click="refine"
          >
            {{ list.refine ? $t('list.continueRefine') : $t('list.refine') }}
          </UiButton>
          <UiButton
            icon="lucide:list-plus"
            icon-only-below="sm"
            @click="addOpen = true"
          >
            {{ $t('list.addItems') }}
          </UiButton>
        </template>
        <UiMenu :items="menuItems">
          <template #trigger>
            <UiIconButton
              icon="lucide:ellipsis-vertical"
              :label="$t('common.moreActions')"
              variant="secondary"
            />
          </template>
        </UiMenu>
      </div>
    </header>

    <p
      v-if="tooFew"
      class="list-page__hint"
    >
      {{ $t('list.tooFew') }}
    </p>

    <section
      v-if="analysis.status === 'new'"
      class="list-page__section"
      :aria-labelledby="itemsHeadingId"
    >
      <h2 :id="itemsHeadingId">
        {{ $t('list.items') }} ({{ list.items.length }})
      </h2>
      <ItemList
        :items="list.items"
        @edit="editItem"
        @delete="deleteItem"
      />
    </section>

    <section
      v-else
      class="list-page__section"
      :class="{ 'list-page__section--celebrate': celebrating }"
      :aria-labelledby="itemsHeadingId"
    >
      <div class="list-page__ranking-header">
        <h2
          :id="itemsHeadingId"
          class="list-page__ranking-title"
        >
          {{ analysis.status === 'ranked' ? $t('ranking.title') : $t('ranking.soFar') }}
          <UiBadge
            v-if="analysis.status === 'in-progress'"
            tone="warning"
          >
            {{ $t('ranking.provisional') }}
          </UiBadge>
        </h2>
        <UiButton
          size="sm"
          variant="ghost"
          icon="lucide:share-2"
          @click="exportOpen = true"
        >
          {{ $t('export.rankingButton') }}
        </UiButton>
      </div>
      <p
        v-if="list.previousRanking && analysis.status === 'ranked'"
        class="list-page__comparison"
      >
        {{ $t('ranking.comparedTo', { date: new Date(list.previousRanking.rankedAt).toLocaleDateString(locale) }) }}
      </p>
      <RankingList
        :list="list"
        :analysis="analysis"
        :assessment="assessment"
        @edit="editItem"
        @delete="deleteItem"
      />
    </section>

    <ConfettiBurst
      v-if="confetti"
      @done="confetti = false"
    />

    <ListDetailsDialog
      v-model:open="detailsOpen"
      :list="list"
    />
    <AddItemsDialog
      v-model:open="addOpen"
      :list="list"
    />
    <ItemDialog
      v-model:open="itemOpen"
      :list="list"
      :item="editing"
    />
    <RankingExportDialog
      v-if="analysis.status !== 'new'"
      v-model:open="exportOpen"
      :list="list"
      :analysis="analysis"
    />
  </div>
</template>

<script setup lang="ts">
import type { Item } from '~/persistence/schema'

const { t, locale } = useI18n()
const route = useRoute()
const lists = useListsStore()
const confirm = useConfirm()

const list = computed(() => lists.lists[String(route.params.id)])
const analysis = computed(() => lists.analysisOf(list.value!.id))
const percent = computed(() => Math.round(analysis.value.progress * 100))
const tooFew = computed(() => (list.value?.items.length ?? 0) < LIMITS.itemsToRank)
const assessment = computed(() => (list.value ? lists.assessmentOf(list.value.id) : null))
// A running session can always go on; a new one only if there's something left to ask.
const canRefine = computed(() => !!list.value?.refine || (!!list.value && !!lists.nextRefineDuelOf(list.value.id)))

useHead({ title: () => list.value?.title ?? t('list.notFound.title') })

const statusTones = { 'new': 'neutral', 'in-progress': 'accent', 'ranked': 'success' } as const
const itemsHeadingId = useId()

// The duel screen sends ?celebrate=1 after the last duel. It's removed right away, so a reload stays calm.
const celebrating = ref(false)
const confetti = ref(false)
const toast = useToast()
onMounted(async () => {
  if (route.query.celebrate === undefined) return
  await navigateTo({ query: {} }, { replace: true })
  if (!list.value || analysis.value.status !== 'ranked') return
  celebrating.value = true
  confetti.value = true
  toast.show({ title: t('ranking.ready'), tone: 'success' })
})

const detailsOpen = ref(false)
const addOpen = ref(false)
const itemOpen = ref(false)
const exportOpen = ref(false)
const { exportList } = useExport()
const editing = shallowRef<Item | null>(null)

function editItem(item: Item) {
  editing.value = item
  itemOpen.value = true
}

async function deleteItem(item: Item) {
  const consequence = { 'new': 'list.deleteItemNew', 'in-progress': 'list.deleteItemPartly', 'ranked': 'list.deleteItemRanked' }[analysis.value.status]
  const confirmed = await confirm({
    title: t('list.deleteItemTitle', { name: item.name }),
    description: t(consequence),
    confirmLabel: t('common.delete'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
  })
  if (!confirmed) return
  lists.deleteItem(list.value!.id, item.id)
  toast.show({ title: t('common.deletedNamed', { name: item.name }), tone: 'success' })
}

async function duplicate(withProgress: boolean) {
  const title = t('home.copyTitle', { title: list.value!.title }).slice(0, LIMITS.titleLength)
  const copy = await lists.duplicateList(list.value!.id, { title, withProgress })
  await navigateTo(`/lists/${copy}`)
}

async function refine() {
  if (!list.value!.refine) lists.startRefine(list.value!.id)
  await navigateTo({ path: `/lists/${list.value!.id}/duel`, query: { mode: 'refine' } })
}

async function startOver() {
  const confirmed = await confirm({
    title: t('list.startOverTitle'),
    description: analysis.value.status === 'ranked' ? t('list.startOverRanked') : t('list.startOverText'),
    confirmLabel: t('list.startOver'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
  })
  if (confirmed) lists.startOver(list.value!.id)
}

async function deleteList() {
  const confirmed = await confirm({
    title: t('home.deleteTitle', { title: list.value!.title }),
    description: t('home.deleteText'),
    confirmLabel: t('common.delete'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
  })
  if (!confirmed) return
  const { title } = list.value!
  lists.deleteList(list.value!.id)
  toast.show({ title: t('common.deletedNamed', { name: title }), tone: 'success' })
  await navigateTo('/')
}

const menuItems = computed((): UiMenuItem[] => [
  { label: t('list.edit'), icon: 'lucide:pencil', onSelect: () => (detailsOpen.value = true) },
  { label: t('pages.history'), icon: 'lucide:history', onSelect: () => navigateTo(`/lists/${list.value!.id}/history`) },
  { label: t('home.menu.duplicate'), icon: 'lucide:copy', onSelect: () => duplicate(true) },
  { label: t('home.menu.duplicateFresh'), icon: 'lucide:copy-plus', onSelect: () => duplicate(false) },
  { label: t('export.listFile'), icon: 'lucide:file-down', onSelect: () => exportList(list.value!.id) },
  ...(list.value?.previousRanking ? [{ label: t('list.clearComparison'), icon: 'lucide:eraser', onSelect: () => lists.clearPreviousRanking(list.value!.id) }] : []),
  { separator: true },
  ...(list.value?.log.length ? [{ label: t('list.startOver'), icon: 'lucide:rotate-ccw', tone: 'danger' as const, onSelect: startOver }] : []),
  { label: t('list.delete'), icon: 'lucide:trash-2', tone: 'danger', onSelect: deleteList },
])
</script>

<style lang="sass" scoped>
.list-page
  display: grid
  gap: space(6)
  max-width: token(width, content)
  margin-inline: auto

  &__header
    display: grid
    gap: space(4)

  &__heading
    display: grid
    gap: space(2)

  &__title
    overflow-wrap: anywhere

  &__description
    color: color(text-muted)
    overflow-wrap: anywhere
    white-space: pre-line

  &__status
    display: flex
    flex-wrap: wrap
    gap: space(2)
    align-items: center
    font-size: font-size(sm)
    color: color(text-muted)

  &__actions
    display: flex
    flex-wrap: wrap
    gap: space(2)

  &__hint
    color: color(text-muted)

  &__section
    display: grid
    gap: space(3)

    h2
      font-size: font-size(xl)

    // Plays with reduced motion too: it's the calm stand-in for the confetti.
    &--celebrate
      animation: list-page-fade-in duration(calm) ease(standard)

  &__comparison
    font-size: font-size(sm)
    color: color(text-muted)

  &__ranking-header
    display: flex
    flex-wrap: wrap
    gap: space(2)
    align-items: center
    justify-content: space-between

  &__ranking-title
    display: flex
    flex-wrap: wrap
    gap: space(2)
    align-items: center

@keyframes list-page-fade-in
  from
    opacity: 0
</style>
