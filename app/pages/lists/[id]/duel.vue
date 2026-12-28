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
          :value="meter.value"
          :label="meter.label"
          :value-text="meter.spoken"
        />
        <span aria-hidden="true">{{ meter.text }}</span>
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
        :reserve-description="hasDescriptions"
        :whole-image="fullImages"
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
        :reserve-description="hasDescriptions"
        :whole-image="fullImages"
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
        ref="undoButton"
        icon="lucide:undo-2"
        icon-only-below="sm"
        :disabled="!canUndo"
        :aria-keyshortcuts="apple ? 'Meta+Z' : 'Control+Z'"
        @mousedown.prevent
        @click="undo"
      >
        {{ $t('duel.undo') }}
      </UiButton>
      <UiButton
        v-if="hasImages"
        icon="lucide:fullscreen"
        icon-only-below="sm"
        :aria-pressed="fullImages"
        aria-keyshortcuts="ArrowUp"
        @mousedown.prevent
        @click="toggleFullImages"
      >
        {{ $t('duel.fullImages') }}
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
      <li v-if="hasImages">
        <UiKbd>↑</UiKbd>
        {{ $t('duel.fullImages') }}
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

    <ConflictDialog
      :list="list"
      :conflict="conflicts.conflict.value"
      :can-ask="conflicts.canAsk.value"
      @drop="conflicts.drop"
      @ask="conflicts.ask"
      @cancel="conflicts.cancel"
    />
  </div>
</template>

<script setup lang="ts">
import type { ItemId } from '#engine'
import { createId } from '~/persistence/ids'
import type { Item } from '~/persistence/schema'
import type { FreshEntry } from '~/stores/lists'

definePageMeta({
  // Nothing to ask: the list is ranked, Refine is done, or there are fewer than two items.
  middleware: (to) => {
    const lists = useListsStore()
    const id = String(to.params.id)
    if (!lists.list(id)) return
    const refine = to.query.mode === 'refine' && lists.analysis(id).status === 'ranked'
    if (!(refine ? lists.nextRefineDuel(id) : lists.nextDuel(id))) return navigateTo(`/lists/${id}`, { replace: true })
  },
})

const { t, locale } = useI18n()
const route = useRoute()
const lists = useListsStore()
const toast = useToast()
const celebration = useCelebration()
const conflicts = useConflicts()

const id = computed(() => String(route.params.id))
const list = computed(() => lists.list(id.value))
const analysis = computed(() => (list.value ? lists.analysis(id.value) : undefined))
const refining = computed(() => route.query.mode === 'refine')
const hasDescriptions = computed(() => list.value?.items.some(item => item.description) ?? false)
const hasImages = computed(() => list.value?.items.some(item => item.image) ?? false)
const fullImages = ref(false)
const duel = computed(() => {
  if (!list.value) return null
  // A dropped answer may unplace items. Normal duels place them again, then Refine goes on (docs/DESIGN.md §4.8).
  return refining.value && analysis.value!.status === 'ranked' ? lists.nextRefineDuel(id.value) : lists.nextDuel(id.value)
})
const listPath = computed(() => `/lists/${id.value}`)
const questionId = useId()
const apple = /Mac|iPhone|iPad/.test(navigator.userAgent)

useHead({
  title: () => (list.value
    ? t(refining.value ? 'duel.refinePageTitle' : 'duel.pageTitle', { title: list.value.title })
    : t('listPage.notFound.title')),
})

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

/** The progress bar and its text: in Refine the ranking strength, otherwise the duels so far and to go. */
const meter = computed(() => {
  if (duel.value?.kind === 'refine') {
    const share = lists.strength(id.value)?.strength ?? 0
    const percent = formatPercent(share, locale.value)
    const left = lists.refineDuelsLeft(id.value)
    return {
      value: wholePercent(share),
      label: t('listPage.strength'),
      text: `${t('listPage.strengthValue', { percent })} · ${t('duel.refineLeft', left)}`,
      spoken: t('duel.announce.refine', { percent, left }),
    }
  }
  const n = (list.value?.log.filter(entry => entry.kind === 'answer').length ?? 0) + 1
  const left = analysis.value?.remainingEstimate ?? 0
  return {
    value: Math.round((analysis.value?.progress ?? 0) * 100),
    label: t('lists.progress'),
    text: `${t('duel.number', { n })} · ${t('lists.duelsLeft', left)}`,
    spoken: t('duel.announce.progress', { n, left }),
  }
})
const undoButton = useTemplateRef<{ $el: HTMLElement }>('undoButton')
const canUndo = computed(() => (list.value ? lists.canUndo(id.value) : false))

async function pick(index: 0 | 1, event?: MouseEvent) {
  // The second click of a double click would answer the next duel.
  if (!sides.value || !duel.value || (event?.detail ?? 0) > 1) return
  const [winner, loser] = index === 0 ? sides.value : [sides.value[1], sides.value[0]]
  const picked = t('duel.announce.picked', { winner: winner.name, loser: loser.name })
  if (duel.value.kind !== 'refine') {
    // Normal duels only ask unknown pairs, so the answer always fits (docs/DESIGN.md §4.6).
    lists.answer(id.value, winner.id, loser.id)
    answered(picked)
    return
  }
  const settled = await refine(winner.id, loser.id)
  // Pairs asked again in the conflict dialog may have turned out the other way.
  if (settled) answered(settled.fresh ? '' : picked)
}

/**
 * Refine asks pairs whose order is known, so an answer may contradict the others. The conflict dialog then
 * settles it (docs/DESIGN.md §3.7). Null if the user cancelled, which leaves the duel as it was.
 */
async function refine(winner: ItemId, loser: ItemId) {
  const answer: FreshEntry = { kind: 'answer', id: createId(), winner, loser, source: 'refine' }
  const settled = await conflicts.resolve(({ dropping, fresh }) => lists.checkReplacement(id.value, dropping, fresh ?? [answer]))
  // Checked again on saving, so a change from another tab can't sneak a cycle in.
  if (!settled || !list.value || !lists.replaceAnswers(id.value, settled.dropping, settled.fresh ?? [answer]).ok) return null
  lists.markAsked(id.value, winner, loser)
  return settled
}

function skip() {
  if (!duel.value) return
  const { a, b, kind } = duel.value
  lists.skip(id.value, a, b)
  // In Refine, it waits for the next session (docs/DESIGN.md §4.8).
  if (kind === 'refine') lists.markAsked(id.value, a, b)
  answered(t('duel.announce.skipped'))
}

function undo() {
  if (!list.value || !lists.undo(id.value)) return
  answered(t('duel.announce.undone'))
  // With nothing left to undo, the button turns off and would lose the focus.
  if (!canUndo.value && document.activeElement === undoButton.value?.$el) pageHeading()?.focus()
}

function toggleFullImages() {
  fullImages.value = !fullImages.value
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
      ...(hasImages.value ? [{ key: 'ArrowUp', run: toggleFullImages }] : []),
    ]
  : []))

const announcement = ref('')

function answered(result: string) {
  turn.value++
  if (!duel.value) return
  const message = [result, meter.value.spoken, ...(duel.value.kind === 'reask' ? [t('duel.reask')] : [])].filter(Boolean).join(' ')
  // Emptied first, so the same words are read out again.
  announcement.value = ''
  void nextTick(() => {
    announcement.value = message
  })
}

// The last answer, or another tab, finished the list or the Refine session.
watch(duel, (next) => {
  if (!list.value || next) return
  if (turn.value > 0 && refining.value) {
    toast.show(lists.strength(id.value)?.strength === 1
      ? { title: t('duel.refined', { title: list.value.title }), tone: 'success' }
      : { title: t('duel.refinePaused'), description: t('duel.refineSkipped') })
  }
  else if (turn.value > 0 && analysis.value?.status === 'ranked') {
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
