<template>
  <ListNotFound v-if="!list" />

  <div
    v-else
    class="history"
  >
    <header class="history__header">
      <UiButton
        :to="`/lists/${list.id}`"
        variant="ghost"
        size="sm"
        icon="lucide:arrow-left"
      >
        {{ list.title }}
      </UiButton>
      <h1>{{ $t('pages.history') }}</h1>
      <p class="history__intro">
        {{ $t('history.intro') }}
      </p>
    </header>

    <ol
      v-if="answers.length"
      class="history__list"
    >
      <li
        v-for="answer in answers"
        :key="answer.id"
        class="history__entry"
      >
        <span class="history__number">#{{ answer.number }}</span>
        <div class="history__text">
          <span class="history__duel">{{ $t('history.beat', { winner: nameOf(answer.winner), loser: nameOf(answer.loser) }) }}</span>
          <span class="history__meta">
            <UiBadge :tone="sourceTones[answer.source]">{{ $t(`history.source.${answer.source}`) }}</UiBadge>
            <time
              :datetime="new Date(answer.at).toISOString()"
              :title="new Date(answer.at).toLocaleString(locale)"
            >{{ relativeTime(answer.at, now, locale) }}</time>
          </span>
        </div>
        <div class="history__actions">
          <UiIconButton
            icon="lucide:arrow-left-right"
            :label="$t('history.flipNamed', { number: answer.number })"
            size="sm"
            @click="flip(answer)"
          />
          <UiIconButton
            icon="lucide:trash-2"
            :label="$t('history.deleteNamed', { number: answer.number })"
            size="sm"
            @click="remove(answer)"
          />
        </div>
      </li>
    </ol>

    <UiEmptyState
      v-else
      icon="lucide:history"
      :title="$t('history.empty')"
      heading-tag="p"
    />
  </div>
</template>

<script setup lang="ts">
import type { AnswerEntry, AnswerSource, ItemId } from '#engine'

const { t, locale } = useI18n()
const route = useRoute()
const lists = useListsStore()
const confirm = useConfirm()
const toast = useToast()
const conflicts = useConflictResolution()

const id = computed(() => String(route.params.id))
const list = computed(() => lists.lists[id.value])

useHead({ title: () => (list.value ? `${t('pages.history')}: ${list.value.title}` : t('list.notFound.title')) })

const sourceTones: Record<AnswerSource, 'neutral' | 'accent'> = { duel: 'neutral', refine: 'accent', inherited: 'neutral', import: 'neutral' }

type NumberedAnswer = AnswerEntry & { number: number }

/** Newest first, numbered in the order they were given. Skips aren't listed. */
const answers = computed(() => (list.value?.log ?? [])
  .filter((entry): entry is AnswerEntry => entry.kind === 'answer')
  .map((answer, index): NumberedAnswer => ({ ...answer, number: index + 1 }))
  .reverse())

const nameOf = (itemId: ItemId) => list.value?.items.find(item => item.id === itemId)?.name ?? ''

const clock = useNow({ interval: 60 * 1000 })
const now = computed(() => clock.value.getTime())

async function flip(answer: NumberedAnswer) {
  const confirmed = await confirm({
    title: t('history.flipTitle', { number: answer.number }),
    description: t('history.flipText', { winner: nameOf(answer.loser), loser: nameOf(answer.winner) }),
    confirmLabel: t('history.flip'),
    cancelLabel: t('common.cancel'),
  })
  if (!confirmed) return
  const outcome = await conflicts.flip(id.value, answer.id)
  if (outcome === 'flipped') toast.show({ title: t('history.flipped'), tone: 'success' })
}

async function remove(answer: NumberedAnswer) {
  const confirmed = await confirm({
    title: t('history.deleteTitle', { number: answer.number }),
    description: t('history.deleteText'),
    confirmLabel: t('common.delete'),
    cancelLabel: t('common.cancel'),
    tone: 'danger',
  })
  if (!confirmed) return
  lists.deleteAnswer(id.value, answer.id)
  toast.show({ title: t('history.deleted'), tone: 'success' })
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
    gap: space(2)
    justify-items: start

  &__intro
    color: color(text-muted)

  &__list
    display: grid
    padding: 0
    list-style: none

  &__entry
    display: flex
    gap: space(3)
    align-items: center
    padding-block: space(3)

    & + &
      border-top: border-width(thin) solid color(border)

  &__number
    flex-shrink: 0
    min-width: space(10)
    font-variant-numeric: tabular-nums
    color: color(text-subtle)

  &__text
    display: grid
    flex: 1
    gap: space(1)
    min-width: 0

  &__duel
    font-weight: font-weight(semibold)
    overflow-wrap: anywhere

  &__meta
    display: flex
    flex-wrap: wrap
    gap: space(2)
    align-items: center
    font-size: font-size(sm)
    color: color(text-muted)

  &__actions
    display: flex
    flex-shrink: 0
</style>
