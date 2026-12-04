<template>
  <ListNotFound v-if="!list" />

  <div
    v-else
    class="duel"
  >
    <header class="duel__header">
      <p class="duel__list">
        {{ list.title }}
        <UiBadge
          v-if="refining"
          tone="accent"
        >
          {{ $t('duel.refineMode') }}
        </UiBadge>
      </p>
      <h1 class="duel__question">
        {{ $t('duel.question') }}
      </h1>
    </header>

    <template v-if="duel && sides">
      <div
        v-if="refining"
        class="duel__meta"
      >
        <span>{{ $t('ranking.strength', { percent: strengthPercent }) }} · {{ $t('duel.refineGoal', { percent: Math.round(REFINE_TARGET * 100) }) }}</span>
        <UiProgress
          :value="Math.min(100, Math.round(strength / REFINE_TARGET * 100))"
          :label="$t('duel.refineProgress')"
          :value-text="$t('ranking.strength', { percent: strengthPercent })"
        />
      </div>
      <div
        v-else
        class="duel__meta"
      >
        <span>{{ $t('duel.counter', { current: answered + 1 }) }} · {{ $t('duel.left', analysis.remainingEstimate) }}</span>
        <UiProgress
          :value="Math.round(analysis.progress * 100)"
          :label="$t('home.progress')"
          :value-text="$t('home.progressValue', { percent: Math.round(analysis.progress * 100) })"
        />
      </div>

      <p
        v-if="refining"
        class="duel__hint"
      >
        <UiIcon name="lucide:sparkles" />
        {{ $t('duel.refineHint') }}
      </p>

      <p
        v-if="duel.kind === 'reask'"
        class="duel__hint"
      >
        <UiIcon name="lucide:info" />
        {{ $t('duel.reask') }}
      </p>

      <div class="duel__cards">
        <DuelCard
          :item="itemOf(sides[0])"
          shortcut="ArrowLeft"
          @click="pick(sides[0])"
        />
        <DuelCard
          :item="itemOf(sides[1])"
          shortcut="ArrowRight"
          @click="pick(sides[1])"
        />
      </div>

      <div class="duel__actions">
        <UiButton
          icon="lucide:undo-2"
          :disabled="!undoable"
          aria-keyshortcuts="Control+Z"
          @click="undo"
        >
          {{ $t('duel.undo') }}
        </UiButton>
        <UiButton
          icon="lucide:skip-forward"
          aria-keyshortcuts="Space"
          @click="skip"
        >
          {{ $t('duel.skip') }}
        </UiButton>
        <UiButton
          :to="`/lists/${list.id}`"
          variant="ghost"
          aria-keyshortcuts="Escape"
        >
          {{ $t('duel.leave') }}
        </UiButton>
      </div>

      <p class="duel__keys">
        <span><UiKbd>←</UiKbd> <UiKbd>→</UiKbd> {{ $t('duel.keys.pick') }}</span>
        <span><UiKbd>{{ $t('duel.keys.space') }}</UiKbd> {{ $t('duel.keys.skip') }}</span>
        <span><UiKbd>{{ modifier }}</UiKbd> <UiKbd>Z</UiKbd> {{ $t('duel.keys.undo') }}</span>
        <span><UiKbd>Esc</UiKbd> {{ $t('duel.keys.leave') }}</span>
      </p>
    </template>

    <UiEmptyState
      v-else
      :icon="tooFew ? 'lucide:list-plus' : 'lucide:trophy'"
      :title="tooFew ? $t('list.tooFew') : $t('duel.done')"
      heading-tag="p"
    >
      <template #actions>
        <UiButton
          :to="`/lists/${list.id}`"
          variant="primary"
        >
          {{ $t('duel.back') }}
        </UiButton>
      </template>
    </UiEmptyState>

    <p
      class="duel__announcer"
      aria-live="polite"
    >
      {{ announcement }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { canUndo, REFINE_TARGET, type ItemId } from '#engine'

const { t } = useI18n()
const route = useRoute()
const lists = useListsStore()
const toast = useToast()
const conflicts = useConflictResolution()

const id = computed(() => String(route.params.id))
const list = computed(() => lists.lists[id.value])
const analysis = computed(() => lists.analysisOf(id.value))

// ?mode=refine asks Refine duels while the list is ranked. If a conflict costs an item its place,
// normal duels take over until it's ranked again (docs/DESIGN.md §4.8).
const refineMode = computed(() => route.query.mode === 'refine')
if (refineMode.value && list.value && !list.value.refine && analysis.value.status === 'ranked') lists.startRefine(id.value)
const refining = computed(() => refineMode.value && !!list.value?.refine && analysis.value.status === 'ranked')
const strength = computed(() => (refining.value ? lists.assessmentOf(id.value)?.strength ?? 0 : 0))
const strengthPercent = computed(() => Math.round(strength.value * 100))

const duel = computed(() => {
  if (!list.value) return null
  return refining.value ? lists.nextRefineDuelOf(id.value) : lists.nextDuelOf(id.value)
})
const answered = computed(() => list.value?.log.filter(entry => entry.kind === 'answer' && entry.source === 'duel').length ?? 0)
const tooFew = computed(() => (list.value?.items.length ?? 0) < LIMITS.itemsToRank)
const undoable = computed(() => (list.value ? canUndo(list.value) : false))

useHead({ title: () => (list.value ? `${t('pages.duel')}: ${list.value.title}` : t('list.notFound.title')) })

const itemOf = (itemId: ItemId) => list.value!.items.find(item => item.id === itemId)!

// Left and right are drawn anew for every duel, so neither side gets an edge (docs/DESIGN.md §3.5).
const sides = shallowRef<[ItemId, ItemId]>()
watch(() => duel.value && `${duel.value.a}\n${duel.value.b}`, () => {
  const current = duel.value
  sides.value = current ? (Math.random() < 0.5 ? [current.a, current.b] : [current.b, current.a]) : undefined
}, { immediate: true })

const announcement = ref('')
const modifier = import.meta.client && /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl'

async function finishIfDone() {
  if (!list.value || analysis.value.status !== 'ranked') return
  if (!refineMode.value) {
    await navigateTo({ path: `/lists/${id.value}`, query: { celebrate: '1' } })
    return
  }
  if (lists.nextRefineDuelOf(id.value)) return
  const percent = Math.round((lists.assessmentOf(id.value)?.strength ?? 0) * 100)
  lists.endRefine(id.value)
  toast.show({ title: t('duel.refineDone', { percent }), tone: 'success' })
  await navigateTo(`/lists/${id.value}`)
}

if (refineMode.value) onMounted(finishIfDone)

let busy = false
async function pick(winner: ItemId) {
  const current = duel.value
  if (!current || busy) return
  busy = true
  try {
    const loser = winner === current.a ? current.b : current.a
    const name = itemOf(winner).name
    const stored = await conflicts.answer(id.value, winner, loser, current.kind === 'refine' ? 'refine' : 'duel')
    if (stored) announcement.value = t('duel.announcePick', { winner: name })
    await finishIfDone()
  }
  finally {
    busy = false
  }
}

async function skip() {
  const current = duel.value
  if (!current) return
  lists.skip(id.value, current.a, current.b, current.kind === 'refine' ? 'refine' : 'duel')
  announcement.value = t('duel.announceSkip')
  await finishIfDone()
}

function undo() {
  if (lists.undo(id.value)) announcement.value = t('duel.announceUndo')
}

// Shortcuts: only when no dialog is open and no text field has focus.
function shortcutsActive(event: KeyboardEvent) {
  if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"]')) return false
  return !document.querySelector('[role="dialog"], [role="alertdialog"]')
}

useEventListener(window, 'keydown', (event: KeyboardEvent) => {
  if (event.defaultPrevented || !shortcutsActive(event) || !duel.value || !sides.value) return
  const undoKey = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z'
  const action = event.key === 'ArrowLeft'
    ? () => pick(sides.value![0])
    : event.key === 'ArrowRight'
      ? () => pick(sides.value![1])
      : event.key === ' '
        ? skip
        : undoKey
          ? undo
          : event.key === 'Escape'
            ? () => navigateTo(`/lists/${id.value}`)
            : null
  if (!action) return
  event.preventDefault()
  void action()
})

// Space on a focused card would also click it; it means "skip" here.
useEventListener(window, 'keyup', (event: KeyboardEvent) => {
  if (event.key === ' ' && shortcutsActive(event)) event.preventDefault()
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
    gap: space(1)
    text-align: center

  &__list
    display: flex
    flex-wrap: wrap
    gap: space(2)
    align-items: center
    justify-content: center
    color: color(text-muted)

  &__question
    font-size: font-size(xxl)

  &__meta
    display: grid
    gap: space(2)
    font-size: font-size(sm)
    color: color(text-muted)
    text-align: center

  &__hint
    display: flex
    gap: space(2)
    align-items: center
    justify-content: center
    font-size: font-size(sm)
    color: color(accent-text)

  // Side by side on phones too, so both items are visible at once and match ← and →.
  &__cards
    display: grid
    grid-template-columns: 1fr 1fr
    gap: space(3)

    @include bp-up(md)
      gap: space(5)

  &__actions
    display: flex
    flex-wrap: wrap
    gap: space(2)
    justify-content: center

  &__keys
    display: none
    flex-wrap: wrap
    gap: space(2) space(5)
    justify-content: center
    font-size: font-size(sm)
    color: color(text-subtle)

    // Keyboard shortcuts only help where there is a keyboard.
    @media (hover: hover)
      display: flex

  &__announcer
    @include visually-hidden
</style>
