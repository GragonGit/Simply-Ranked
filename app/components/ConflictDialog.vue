<template>
  <UiDialog
    :open="conflict !== null"
    :title="$t('conflict.title')"
    :description="sentence"
    :close-on-outside-click="false"
    role="alertdialog"
    @update:open="(open) => !open && emit('cancel')"
    @open-auto-focus="focusChoice"
  >
    <fieldset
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
            <template v-if="option.single">
              <span>#{{ option.single.number }}</span>
              <span aria-hidden="true">·</span>
              <span>{{ ago(option.single.at) }}</span>
              <AnswerSourceBadge :source="option.single.source" />
            </template>
            <span v-else>{{ $t('conflict.answers', { count: option.count }) }}</span>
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
        {{ $t('common.cancel') }}
      </UiButton>
      <UiButton
        variant="danger"
        @click="emit('drop', chosen)"
      >
        {{ $t('conflict.drop') }}
      </UiButton>
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
import type { Conflict, CycleEdge, ItemId } from '#engine'
import type { LogEntry, RankingList } from '~/persistence/schema'

/**
 * Shows an answer that would close a cycle (docs/DESIGN.md §3.7) and asks which stored answer of the cycle
 * should go, the weakest one pre-selected. Driven by useConflicts().
 */
const props = defineProps<{
  list: RankingList
  /** Open while set. */
  conflict: Conflict | null
}>()

const emit = defineEmits<{
  /** The index into `cycle` of the edge whose answers should go. */
  drop: [index: number]
  cancel: []
}>()

const { t, locale } = useI18n()
const name = useId()

// Keeps the last conflict on screen while the dialog fades out.
const shown = shallowRef<Conflict | null>(props.conflict)
const chosen = ref(props.conflict?.weakest ?? 1)
const choices = useTemplateRef<HTMLElement>('choices')

watch(() => props.conflict, (next, previous) => {
  if (!next) return
  shown.value = next
  chosen.value = next.weakest
  // A further round while open: the old choices are gone, so focus goes to the new suggestion.
  if (previous) void nextTick(() => focusChoice())
})

function focusChoice(event?: Event) {
  event?.preventDefault()
  choices.value?.querySelector<HTMLInputElement>('input:checked')?.focus()
}

type StoredAnswer = Extract<LogEntry, { kind: 'answer' }>

const answers = computed(() => props.list.log.filter((entry): entry is StoredAnswer => entry.kind === 'answer'))
const ago = (at: number) => relativeTime(at, Date.now(), locale.value)
const nameOf = (id: ItemId) => props.list.items.find(item => item.id === id)?.name ?? id
const quoted = (edge: CycleEdge) => t('answer.quote', { answer: t('answer.beat', { winner: nameOf(edge.winner), loser: nameOf(edge.loser) }) })

/** "You said “A beat B” and “B beat C”, but now “C beat A”." The new answer comes first in the cycle. */
const sentence = computed(() => {
  const [now, ...said] = shown.value?.cycle ?? []
  if (!now) return ''
  return t('conflict.text', {
    said: new Intl.ListFormat(locale.value, { type: 'conjunction' }).format(said.map(quoted)),
    now: quoted(now),
  })
})

/** The stored answers, as the cycle runs. Agreeing answers on one pair are one choice. */
const options = computed(() => (shown.value?.cycle ?? []).slice(1).map((edge, at) => {
  const stored = edge.answers.length === 1 ? answers.value.findIndex(answer => answer.id === edge.answers[0]!.id) : -1
  return {
    index: at + 1,
    winner: nameOf(edge.winner),
    loser: nameOf(edge.loser),
    count: edge.answers.length,
    single: stored >= 0 ? { number: stored + 1, ...answers.value[stored]! } : null,
  }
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
</style>
