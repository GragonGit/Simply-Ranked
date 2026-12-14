<template>
  <ListNotFound v-if="!list" />

  <div
    v-else-if="duel && sides"
    class="duel"
  >
    <header class="duel__header">
      <UiButton
        :to="listPath"
        variant="ghost"
        size="sm"
        icon="lucide:arrow-left"
        aria-keyshortcuts="Escape"
      >
        {{ $t('duel.leave') }}
      </UiButton>
      <h1 class="duel__title">
        {{ list.title }}
      </h1>
      <div class="duel__progress">
        <UiProgress
          :value="Math.round(analysis!.progress * 100)"
          :label="$t('lists.progress')"
          :value-text="progressText"
        />
        <span aria-hidden="true">{{ $t('duel.number', { n: number }) }} · {{ $t('lists.duelsLeft', left) }}</span>
      </div>
    </header>

    <p
      :id="questionId"
      class="duel__question"
    >
      {{ list.description || $t('duel.question') }}
    </p>
    <p
      v-if="duel.kind === 'reask'"
      class="duel__hint"
    >
      <UiIcon name="lucide:info" />
      {{ $t('duel.reask') }}
    </p>

    <div
      class="duel__cards"
      role="group"
      :aria-labelledby="questionId"
    >
      <DuelCard
        :item="sides[0]"
        side="left"
        :turn="turn"
        @click="pick(0, $event)"
      />
      <span
        class="duel__or"
        aria-hidden="true"
      >{{ $t('duel.or') }}</span>
      <DuelCard
        :item="sides[1]"
        side="right"
        :turn="turn"
        @click="pick(1, $event)"
      />
    </div>

    <!-- Clicks don't move focus to these, so Space keeps skipping (see DuelCard). -->
    <div class="duel__controls">
      <UiButton
        icon="lucide:skip-forward"
        aria-keyshortcuts="Space"
        @mousedown.prevent
        @click="skip"
      >
        {{ $t('duel.skip') }}
      </UiButton>
      <UiButton
        icon="lucide:undo-2"
        :disabled="!canUndo"
        :aria-keyshortcuts="apple ? 'Meta+Z' : 'Control+Z'"
        @mousedown.prevent
        @click="undo"
      >
        {{ $t('duel.undo') }}
      </UiButton>
    </div>

    <ul
      class="duel__legend"
      :aria-label="$t('duel.keys.label')"
    >
      <li>
        <span class="duel__keys"><UiKbd>←</UiKbd><UiKbd>→</UiKbd></span>
        {{ $t('duel.keys.pick') }}
      </li>
      <li>
        <UiKbd>{{ $t('duel.keys.space') }}</UiKbd>
        {{ $t('duel.skip') }}
      </li>
      <li>
        <span class="duel__keys"><UiKbd>{{ apple ? '⌘' : $t('duel.keys.ctrl') }}</UiKbd><UiKbd>Z</UiKbd></span>
        {{ $t('duel.undo') }}
      </li>
      <li>
        <UiKbd>Esc</UiKbd>
        {{ $t('duel.leave') }}
      </li>
    </ul>

    <p
      class="duel__announcer"
      aria-live="polite"
    >
      {{ announcement }}
    </p>
  </div>
</template>

<script setup lang="ts">
import type { Item } from '~/persistence/schema'

definePageMeta({
  // Nothing to ask: the list is ranked or has fewer than two items. Until Refine exists, `?mode=refine` ends here too.
  middleware: (to) => {
    const lists = useListsStore()
    const id = String(to.params.id)
    if (lists.list(id) && !lists.nextDuel(id)) return navigateTo(`/lists/${id}`, { replace: true })
  },
})

const { t } = useI18n()
const route = useRoute()
const lists = useListsStore()
const toast = useToast()
const celebration = useCelebration()

const id = computed(() => String(route.params.id))
const list = computed(() => lists.list(id.value))
const analysis = computed(() => (list.value ? lists.analysis(id.value) : undefined))
const duel = computed(() => (list.value ? lists.nextDuel(id.value) : null))
const listPath = computed(() => `/lists/${id.value}`)
const questionId = useId()
const apple = /Mac|iPhone|iPad/.test(navigator.userAgent)

useHead({ title: () => (list.value ? t('duel.pageTitle', { title: list.value.title }) : t('listPage.notFound.title')) })

/** Answers, skips and undos on this visit. */
const turn = ref(0)

// A pair keeps its sides for the whole visit, so an undone duel comes back as it was.
const flipped = new Map<string, boolean>()
const sides = computed((): [Item, Item] | null => {
  const current = duel.value
  const items = list.value?.items
  const a = items?.find(item => item.id === current?.a)
  const b = items?.find(item => item.id === current?.b)
  if (!current || !a || !b) return null
  const pair = [a.id, b.id].sort().join(' ')
  if (!flipped.has(pair)) flipped.set(pair, Math.random() < 0.5)
  return flipped.get(pair) ? [b, a] : [a, b]
})

const number = computed(() => (list.value?.log.filter(entry => entry.kind === 'answer').length ?? 0) + 1)
const left = computed(() => analysis.value?.remainingEstimate ?? 0)
const progressText = computed(() => t('duel.announce.progress', { n: number.value, left: left.value }))
const canUndo = computed(() => (list.value ? lists.canUndo(id.value) : false))

function pick(index: 0 | 1, event?: MouseEvent) {
  // The second click of a double click would answer the next duel.
  if (!sides.value || (event?.detail ?? 0) > 1) return
  const [winner, loser] = index === 0 ? sides.value : [sides.value[1], sides.value[0]]
  // Normal duels only ask unknown pairs, so the answer always fits (docs/DESIGN.md §4.6).
  lists.answer(id.value, winner.id, loser.id)
  answered(t('duel.announce.picked', { winner: winner.name, loser: loser.name }))
}

function skip() {
  if (!duel.value) return
  lists.skip(id.value, duel.value.a, duel.value.b)
  answered(t('duel.announce.skipped'))
}

function undo() {
  if (list.value && lists.undo(id.value)) answered(t('duel.announce.undone'))
}

function leave() {
  void navigateTo(listPath.value)
}

useShortcuts(() => (sides.value
  ? [
      { key: 'ArrowLeft', run: () => pick(0) },
      { key: 'ArrowRight', run: () => pick(1) },
      { key: ' ', run: skip },
      { key: 'z', command: true, run: undo },
      { key: 'Escape', run: leave },
    ]
  : []))

const announcement = ref('')

function answered(result: string) {
  turn.value++
  if (!duel.value) return
  const message = [result, progressText.value, ...(duel.value.kind === 'reask' ? [t('duel.reask')] : [])].join(' ')
  // Emptied first, so the same words are read out again.
  announcement.value = ''
  void nextTick(() => {
    announcement.value = message
  })
}

// The last answer, or another tab, finished the list.
watch(duel, (next) => {
  if (!list.value || next) return
  if (turn.value > 0 && analysis.value?.status === 'ranked') {
    toast.show({ title: t('duel.ranked', { title: list.value.title }), tone: 'success' })
    celebration.celebrate(id.value)
  }
  void navigateTo(listPath.value, { replace: true })
})
</script>

<style lang="sass" scoped>
.duel
  display: grid
  gap: space(5)
  max-width: token(width, content)
  margin-inline: auto

  &__header
    display: grid
    gap: space(3)
    justify-items: start

  &__title
    overflow-wrap: anywhere

  &__progress
    display: grid
    gap: space(1)
    width: 100%
    font-size: font-size(sm)
    color: color(text-subtle)

  &__question
    font-size: font-size(lg)
    font-weight: font-weight(semibold)
    text-align: center
    white-space: pre-line
    overflow-wrap: anywhere

  &__hint
    display: flex
    gap: space(2)
    align-items: center
    justify-content: center
    font-size: font-size(sm)
    color: color(accent-text)
    text-align: center

  // Equal rows when stacked, equal columns side by side: both cards always have the same size.
  &__cards
    display: grid
    grid-template-rows: 1fr auto 1fr
    gap: space(2)

    @include bp-up(sm)
      grid-template-rows: none
      grid-template-columns: 1fr auto 1fr
      gap: space(3)

  &__or
    place-self: center
    font-size: font-size(sm)
    font-weight: font-weight(semibold)
    color: color(text-muted)

  &__controls
    display: flex
    flex-wrap: wrap
    gap: space(2)
    justify-content: center

  &__legend
    display: flex
    flex-wrap: wrap
    gap: space(2) space(5)
    justify-content: center
    padding: 0
    margin: 0
    font-size: font-size(sm)
    color: color(text-muted)
    list-style: none

    li
      display: flex
      gap: space(2)
      align-items: center

    // Touch screens without a keyboard.
    @media (hover: none)
      display: none

  &__keys
    display: flex
    gap: space(1)

  &__announcer
    @include visually-hidden
</style>
