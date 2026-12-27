<template>
  <UiDialog
    :open="conflict !== null"
    :title="asking ? list.description || $t('duel.question') : imported ? $t('conflict.importTitle', { title: list.title }) : $t('conflict.title')"
    :description="asking ? progress : sentence"
    :close-on-outside-click="false"
    role="alertdialog"
    @update:open="(open) => !open && emit('cancel')"
    @open-auto-focus="focusChoice"
    @close-auto-focus="onCloseAutoFocus"
  >
    <div
      v-if="asking"
      :key="step"
      ref="pairGroup"
      class="conflict-dialog__pair"
      role="group"
      :aria-label="progress"
    >
      <template
        v-for="(item, side) in pair"
        :key="item.id"
      >
        <span
          v-if="side === 1"
          class="conflict-dialog__or"
          aria-hidden="true"
        >{{ $t('duel.or') }}</span>
        <button
          type="button"
          class="conflict-dialog__pick"
          @click="pick(item.id, $event)"
        >
          <span class="conflict-dialog__avatar">
            <ItemAvatar
              :name="item.name"
              :image="item.image"
            />
          </span>
          <span class="conflict-dialog__name">{{ item.name }}</span>
        </button>
      </template>
    </div>

    <fieldset
      v-else
      ref="choices"
      class="conflict-dialog__choices"
    >
      <legend class="conflict-dialog__legend">
        {{ $t('conflict.choose') }}
      </legend>
      <label
        v-for="option in options"
        :key="option.index"
        class="conflict-dialog__choice"
      >
        <input
          v-model="chosen"
          type="radio"
          :name="name"
          :value="option.index"
        >
        <span class="conflict-dialog__answer">
          <AnswerText
            :winner="option.winner"
            :loser="option.loser"
          />
          <span class="conflict-dialog__meta">
            <template v-if="option.stored">
              <span>#{{ option.stored.number }}</span>
              <span aria-hidden="true">·</span>
              <span>{{ ago(option.stored.at) }}</span>
              <AnswerSourceBadge :source="option.stored.source" />
            </template>
            <span v-else-if="option.count > 1">{{ $t('conflict.answers', { count: option.count }) }}</span>
            <span v-else>{{ $t('conflict.fresh') }}</span>
          </span>
        </span>
        <UiBadge
          v-if="option.index === shown?.weakest"
          tone="accent"
        >
          {{ $t('conflict.suggested') }}
        </UiBadge>
      </label>
    </fieldset>

    <template #footer>
      <UiButton @click="emit('cancel')">
        {{ cancelLabel ?? $t('common.cancel') }}
      </UiButton>
      <UiButton
        v-if="asking"
        @click="pick(null, $event)"
      >
        {{ $t('duel.skip') }}
      </UiButton>
      <template v-else>
        <UiButton
          v-if="canAsk"
          @click="askAgain"
        >
          {{ $t('conflict.askAgain') }}
        </UiButton>
        <UiButton
          variant="danger"
          @click="emit('drop', chosen)"
        >
          {{ $t('conflict.drop') }}
        </UiButton>
      </template>
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
import type { Conflict, CycleEdge, ItemId } from '#engine'
import type { AskedPair } from '~/composables/useConflicts'
import type { Item, LogEntry, RankingList } from '~/persistence/schema'

/**
 * Shows an answer that would close a cycle (docs/DESIGN.md §3.7) and asks which stored answer of the cycle
 * should go, the weakest one pre-selected, or asks the cycle's pairs again. Driven by useConflicts().
 */
const props = defineProps<{
  list: RankingList
  /** Open while set. */
  conflict: Conflict | null
  /** Offers "Ask me again". */
  canAsk?: boolean
  /** The list comes from a file, so every answer of the cycle is stored. */
  imported?: boolean
  /** For when Cancel stops more than this answer, like an import. */
  cancelLabel?: string
  /** Where focus goes once the dialog has closed, instead of back to where it was. */
  returnFocus?: () => HTMLElement | null | undefined
}>()

const emit = defineEmits<{
  /** The index into `cycle` of the edge whose answers should go. */
  drop: [index: number]
  /** The cycle's pairs asked again, in the order they were asked. */
  ask: [asked: AskedPair[]]
  cancel: []
}>()

const { t, locale } = useI18n()
const name = useId()

// Keeps the last conflict on screen while the dialog fades out.
const shown = shallowRef<Conflict | null>(props.conflict)
const chosen = ref(props.conflict?.weakest ?? 1)
const choices = useTemplateRef<HTMLElement>('choices')

/** While asking again: the cycle's pairs, each with its sides as shown, and the replies so far. */
const asking = shallowRef<(readonly [ItemId, ItemId])[] | null>(null)
const given = shallowRef<AskedPair[]>([])
const pairGroup = useTemplateRef<HTMLElement>('pairGroup')

watch(() => props.conflict, (next, previous) => {
  if (!next) return
  shown.value = next
  chosen.value = next.weakest
  asking.value = null
  // A further round while open: the old choices are gone, so focus goes to the new suggestion.
  if (previous) void nextTick(() => focusChoice())
})

function focusChoice(event?: Event) {
  event?.preventDefault()
  // Opens at the top, so a short screen shows what happened before the choices.
  choices.value?.querySelector<HTMLInputElement>('input:checked')?.focus({ preventScroll: event !== undefined })
}

function onCloseAutoFocus(event: Event) {
  const target = props.returnFocus?.()
  if (!target) return
  event.preventDefault()
  target.focus()
}

function focusPick() {
  pairGroup.value?.querySelector('button')?.focus()
}

function askAgain() {
  const seen = new Set<string>()
  asking.value = (shown.value?.cycle ?? []).flatMap(({ winner, loser }) => {
    const key = [winner, loser].sort().join(' ')
    if (seen.has(key)) return []
    seen.add(key)
    // Random sides, as in duels, so the earlier answer isn't always in the same place.
    return [Math.random() < 0.5 ? [winner, loser] as const : [loser, winner] as const]
  })
  given.value = []
  void nextTick(focusPick)
}

// Stays on the last pair once all are answered, while the dialog moves on.
const step = computed(() => Math.min(given.value.length, (asking.value?.length ?? 1) - 1))
const pair = computed(() => asking.value?.[step.value]?.map(itemOf) ?? [])
const progress = computed(() => t('conflict.progress', { n: step.value + 1, total: asking.value?.length ?? 0 }))

/** `winner` is null for a skip. */
function pick(winner: ItemId | null, event?: MouseEvent) {
  // The second click of a double click would answer the next pair.
  const current = asking.value?.[given.value.length]
  if (!current || (event?.detail ?? 0) > 1) return
  given.value = [...given.value, { a: current[0], b: current[1], winner }]
  if (given.value.length === asking.value!.length) emit('ask', given.value)
  else void nextTick(focusPick)
}

type StoredAnswer = Extract<LogEntry, { kind: 'answer' }>

const answers = computed(() => props.list.log.filter((entry): entry is StoredAnswer => entry.kind === 'answer'))
const ago = (at: number) => relativeTime(at, Date.now(), locale.value)
const itemOf = (id: ItemId): Item => props.list.items.find(item => item.id === id) ?? { id, name: id, createdAt: 0 }
const nameOf = (id: ItemId) => itemOf(id).name
const quoted = (edge: CycleEdge) => t('answer.quote', { answer: t('answer.beat', { winner: nameOf(edge.winner), loser: nameOf(edge.loser) }) })

/**
 * "You said “A beat B” and “B beat C”, but now “C beat A”." The new answer comes first in the cycle. In a file
 * it's the one that closed it, given after the others.
 */
const sentence = computed(() => {
  const [now, ...said] = shown.value?.cycle ?? []
  if (!now) return ''
  return t(props.imported ? 'conflict.importText' : 'conflict.text', {
    said: new Intl.ListFormat(locale.value, { type: 'conjunction' }).format(said.map(quoted)),
    now: quoted(now),
  })
})

/**
 * The answers to choose from, as the cycle runs. Agreeing answers on one pair are one choice. A new answer
 * has none yet, so it's no choice. An answer that isn't stored was just given by asking again.
 */
const options = computed(() => (shown.value?.cycle ?? []).flatMap((edge, index) => {
  if (edge.answers.length === 0) return []
  const stored = edge.answers.length === 1 ? answers.value.findIndex(answer => answer.id === edge.answers[0]!.id) : -1
  return [{
    index,
    winner: nameOf(edge.winner),
    loser: nameOf(edge.loser),
    count: edge.answers.length,
    stored: stored >= 0 ? { number: stored + 1, ...answers.value[stored]! } : null,
  }]
}))
</script>

<style lang="sass" scoped>
.conflict-dialog
  &__choices
    display: grid
    gap: space(2)
    padding: 0
    margin: 0
    border: 0

  &__legend
    padding: 0
    margin-block-end: space(2)
    font-weight: font-weight(semibold)

  &__choice
    display: flex
    gap: space(3)
    align-items: center
    padding: space(3)
    cursor: pointer
    border: border-width(thin) solid color(border-strong)
    border-radius: radius(md)
    transition: background-color duration(fast) ease(standard), border-color duration(fast) ease(standard)

    @include hover
      background: color(surface-hover)

    &:has(input:checked)
      background: color(accent-subtle)
      border-color: color(accent)

    @include reduced-motion
      transition: none

    input
      flex: none
      margin: 0
      accent-color: color(accent)

  &__answer
    display: grid
    flex: 1
    gap: space(1)
    min-width: 0

  &__meta
    display: flex
    flex-wrap: wrap
    gap: space(2)
    align-items: center
    font-size: font-size(sm)
    color: color(text-subtle)

  &__pair
    display: grid
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr)
    gap: space(2)

  &__or
    place-self: center
    font-size: font-size(sm)
    font-weight: font-weight(semibold)
    color: color(text-muted)

  &__pick
    display: flex
    flex-direction: column
    gap: space(2)
    align-items: center
    min-width: 0
    padding: space(3)
    color: color(text)
    cursor: pointer
    background: color(surface-raised)
    border: border-width(thick) solid color(border)
    border-radius: radius(lg)
    transition: border-color duration(fast) ease(standard), scale duration(fast) ease(standard)

    @include hover
      border-color: color(accent)

    &:active
      scale: token(scale, press)

    &:focus-visible
      @include focus-ring

    @include reduced-motion
      transition: none

      &:active
        scale: none

  &__avatar
    width: space(16)
    height: space(16)
    overflow: hidden
    font-size: font-size(xl)
    border-radius: radius(md)

  &__name
    max-width: 100%
    font-weight: font-weight(semibold)
    overflow-wrap: anywhere
</style>
