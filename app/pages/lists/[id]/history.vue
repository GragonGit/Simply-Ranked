<template>
  <ListNotFound v-if="!list" />

  <div
    v-else
    class="history"
  >
    <header class="history__header">
      <UiButton
        ref="back"
        :to="listPath"
        variant="ghost"
        size="sm"
        icon="lucide:arrow-left"
      >
        {{ $t('history.back') }}
      </UiButton>
      <h1>{{ $t('pages.history') }}</h1>
      <div class="history__summary">
        <p class="history__list-title">
          {{ list.title }}
        </p>
        <p class="history__status">
          <span>{{ $t('history.count', rows.length) }}</span>
          <ListStatusBadge :status="lists.analysis(list.id).status" />
        </p>
      </div>
    </header>

    <UiEmptyState
      v-if="rows.length === 0"
      :title="$t('history.empty.title')"
      icon="lucide:history"
    >
      {{ $t('history.empty.text') }}
    </UiEmptyState>

    <ol
      v-else
      ref="answers"
      class="history__answers"
      reversed
    >
      <li
        v-for="row in rows"
        :key="row.answer.id"
        class="history__answer"
        :data-answer="row.answer.id"
      >
        <div class="history__body">
          <AnswerText
            class="history__text"
            tag="p"
            :winner="row.winner"
            :loser="row.loser"
          />
          <p class="history__meta">
            <span>#{{ row.number }}</span>
            <span aria-hidden="true">·</span>
            <time
              :datetime="new Date(row.answer.at).toISOString()"
              :title="dateFormat.format(row.answer.at)"
            >{{ ago(row.answer.at) }}</time>
            <AnswerSourceBadge :source="row.answer.source" />
          </p>
        </div>
        <!-- A wrapper of our own, see the note in ListCard.vue. -->
        <div class="history__actions">
          <UiIconButton
            icon="lucide:arrow-left-right"
            :label="$t('history.flip', { answer: row.text })"
            data-action="flip"
            @click="flip(row)"
          />
          <UiIconButton
            icon="lucide:trash-2"
            data-action="delete"
            :label="$t('history.delete', { answer: row.text })"
            @click="remove(row)"
          />
        </div>
      </li>
    </ol>

    <ConflictDialog
      :list="list"
      :conflict="conflicts.conflict.value"
      @drop="conflicts.drop"
      @cancel="conflicts.cancel"
    />
  </div>
</template>

<script setup lang="ts">
import type { LogEntry } from '~/persistence/schema'

type StoredAnswer = Extract<LogEntry, { kind: 'answer' }>

interface Row {
  answer: StoredAnswer
  /** Counted from the oldest answer, so the newest has the highest number. */
  number: number
  winner: string
  loser: string
  /** "Pizza beat Sushi", for labels and questions. */
  text: string
}

const CONSEQUENCES = {
  last: 'history.deleteConfirm.last',
  changed: 'history.deleteConfirm.changed',
  kept: 'history.deleteConfirm.kept',
} as const

const { t, locale } = useI18n()
const route = useRoute()
const lists = useListsStore()
const confirm = useConfirm()
const conflicts = useConflicts()
const now = useNow({ interval: 60_000 })

const id = computed(() => String(route.params.id))
const list = computed(() => lists.list(id.value))
const listPath = computed(() => `/lists/${id.value}`)
const dateFormat = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }))
const ago = (at: number) => relativeTime(at, now.value.getTime(), locale.value)

useHead({ title: () => (list.value ? t('history.pageTitle', { title: list.value.title }) : t('listPage.notFound.title')) })

/** Newest first. Skips aren't answers, so they aren't listed. */
const rows = computed((): Row[] => {
  const current = list.value
  if (!current) return []
  const names = new Map(current.items.map(item => [item.id, item.name]))
  return current.log
    .filter((entry): entry is StoredAnswer => entry.kind === 'answer')
    .map((answer, index) => {
      const winner = names.get(answer.winner) ?? answer.winner
      const loser = names.get(answer.loser) ?? answer.loser
      return { answer, number: index + 1, winner, loser, text: t('answer.beat', { winner, loser }) }
    })
    .reverse()
})

const answers = useTemplateRef<HTMLElement>('answers')
const back = useTemplateRef<{ $el: HTMLElement }>('back')
const deleteButtons = () => [...answers.value?.querySelectorAll<HTMLElement>('[data-action="delete"]') ?? []]

async function remove(row: Row) {
  const index = rows.value.indexOf(row)
  const confirmed = await confirm({
    title: t('history.deleteConfirm.title', { answer: row.text }),
    description: t(CONSEQUENCES[lists.answerDeletion(id.value, row.answer.id)]),
    confirmLabel: t('lists.delete'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
    // To the answer that moved up into its place, or the last one.
    returnFocus: () => {
      const buttons = deleteButtons()
      return buttons[Math.min(index, buttons.length - 1)] ?? back.value?.$el
    },
  })
  // Another tab may have deleted it in the meantime.
  if (confirmed && list.value?.log.some(entry => entry.id === row.answer.id)) lists.deleteAnswer(id.value, row.answer.id)
}

/** When the flip would contradict other answers, the conflict dialog asks instead (docs/DESIGN.md §3.7). */
async function flip(row: Row) {
  const dropping = await conflicts.resolve(drop => lists.checkFlip(id.value, row.answer.id, drop))
  if (dropping === null) return
  if (dropping.length === 0) {
    const confirmed = await confirm({
      title: t('history.flipConfirm.title', { answer: row.text }),
      description: t('history.flipConfirm.text', { answer: t('answer.quote', { answer: t('answer.beat', { winner: row.loser, loser: row.winner }) }) }),
      confirmLabel: t('history.flipConfirm.confirm'),
      cancelLabel: t('common.cancel'),
    })
    if (!confirmed) return
  }
  // Checked again on saving, so a change from another tab can't sneak a cycle in.
  if (list.value?.log.some(entry => entry.id === row.answer.id)) lists.flipAnswer(id.value, row.answer.id, dropping)
}
</script>

<style lang="sass" scoped>
.history
  display: grid
  gap: space(6)
  max-width: token(width, content)
  margin-inline: auto

  &__header
    display: grid
    gap: space(3)
    justify-items: start

  &__summary
    display: grid
    gap: space(1)
    font-size: font-size(sm)
    color: color(text-muted)

  &__list-title
    overflow-wrap: anywhere

  &__status
    display: flex
    gap: space(2)
    align-items: center

  &__answers
    padding: 0
    margin: 0
    list-style: none

  &__answer
    display: grid
    grid-template-columns: minmax(0, 1fr) auto
    gap: space(3)
    align-items: center
    padding-block: space(3)

    & + &
      border-top: border-width(thin) solid color(border)

  &__body
    display: grid
    gap: space(1)

  &__meta
    display: flex
    flex-wrap: wrap
    gap: space(2)
    align-items: center
    font-size: font-size(sm)
    color: color(text-subtle)
    font-variant-numeric: tabular-nums

  &__actions
    display: flex
    gap: space(1)
</style>
