<template>
  <UiDialog
    :open="request !== null"
    :title="$t('conflict.title')"
    :description="summary"
    :close-on-outside-click="false"
    role="alertdialog"
    @update:open="(isOpen) => !isOpen && choose({ kind: 'cancel' })"
  >
    <fieldset
      v-if="!reasking"
      class="conflict"
    >
      <legend class="conflict__legend">
        {{ $t('conflict.which') }}
      </legend>
      <label
        v-for="(step, index) in shown?.cycle"
        :key="index"
        class="conflict__option"
      >
        <input
          v-model="selected"
          type="radio"
          name="conflict-step"
          :value="index"
        >
        <span class="conflict__step">{{ stepText(step) }}</span>
        <UiBadge
          v-if="step.answers.length === 0"
          tone="accent"
        >{{ $t('conflict.new') }}</UiBadge>
        <span
          v-else-if="step.answers.length > 1"
          class="conflict__note"
        >{{ $t('conflict.answers', step.answers.length) }}</span>
        <span
          v-if="step === shown?.suggestedDrop"
          class="conflict__note"
        >{{ $t('conflict.suggested') }}</span>
      </label>
    </fieldset>

    <div
      v-else-if="reaskPair"
      class="conflict"
    >
      <p class="conflict__progress">
        {{ $t('conflict.reaskProgress', { current: fresh.length + 1, total: reaskPairs.length }) }}
      </p>
      <p class="conflict__question">
        {{ $t('duel.question') }}
      </p>
      <div class="conflict__pair">
        <UiButton
          v-for="option in reaskPair"
          :key="option"
          @click="pickAgain(option)"
        >
          {{ nameOf(option) }}
        </UiButton>
      </div>
    </div>

    <template #footer>
      <UiButton @click="choose({ kind: 'cancel' })">
        {{ $t('common.cancel') }}
      </UiButton>
      <template v-if="!reasking">
        <UiButton
          v-if="shown?.allowAskAgain"
          @click="reasking = true"
        >
          {{ $t('conflict.askAgain') }}
        </UiButton>
        <UiButton
          variant="danger"
          @click="drop"
        >
          {{ $t('conflict.drop') }}
        </UiButton>
      </template>
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
import type { CycleEdge, ItemId } from '#engine'
import type { ConflictRequest } from '~/composables/useConflictDialog'

// Shows the conflicts raised through useConflictDialog(). Mount it once, e.g. in the layout.
const { t, locale } = useI18n()
const lists = useListsStore()
const { request, choose } = useConflictRequest()

// Keeps the conflict on screen while the dialog fades out.
const shown = shallowRef<ConflictRequest>()
const selected = ref(0)
const reasking = ref(false)
const reaskPairs = shallowRef<[ItemId, ItemId][]>([])
const fresh = ref<{ winner: ItemId, loser: ItemId }[]>([])

watch(request, (next) => {
  if (!next) return
  shown.value = next
  selected.value = next.cycle.indexOf(next.suggestedDrop)
  reasking.value = false
  fresh.value = []
  // Sides are shuffled like on the duel screen, so the old answer doesn't hint at the new one.
  reaskPairs.value = next.cycle.map(step => (Math.random() < 0.5 ? [step.winner, step.loser] : [step.loser, step.winner]))
}, { immediate: true })

const nameOf = (id: ItemId) => shown.value?.itemNames?.get(id)
  ?? lists.lists[shown.value?.listId ?? '']?.items.find(item => item.id === id)?.name
  ?? ''
const stepText = (step: CycleEdge) => t('conflict.beats', { winner: nameOf(step.winner), loser: nameOf(step.loser) })

const summary = computed(() => {
  const cycle = shown.value?.cycle ?? []
  const [latest, ...earlier] = cycle
  if (!latest) return ''
  const listed = (steps: readonly CycleEdge[]) => new Intl.ListFormat(locale.value, { type: 'conjunction' }).format(steps.map(stepText))
  // Imported answers are all stored, so none of them is the new one.
  return latest.answers.length === 0
    ? t('conflict.text', { earlier: listed(earlier), latest: stepText(latest) })
    : t('conflict.textStored', { steps: listed(cycle) })
})

const reaskPair = computed(() => reaskPairs.value[fresh.value.length])

function drop() {
  const step = shown.value?.cycle[selected.value]
  if (step) choose({ kind: 'drop', step })
}

function pickAgain(winner: ItemId) {
  const [a, b] = reaskPair.value!
  fresh.value = [...fresh.value, { winner, loser: winner === a ? b : a }]
  if (fresh.value.length === reaskPairs.value.length) choose({ kind: 'ask-again', answers: fresh.value })
}
</script>

<style lang="sass" scoped>
.conflict
  display: grid
  gap: space(2)
  min-width: 0
  padding: 0
  margin: 0
  border: 0

  &__legend
    padding: 0
    margin-bottom: space(2)
    font-weight: font-weight(semibold)

  &__option
    display: flex
    flex-wrap: wrap
    gap: space(2)
    align-items: center
    padding: space(2) space(3)
    cursor: pointer
    border: border-width(thin) solid color(border)
    border-radius: radius(md)

    &:has(input:checked)
      background: color(accent-subtle)
      border-color: color(accent-text)

    input
      accent-color: color(accent)

  &__step
    flex: 1
    overflow-wrap: anywhere

  &__note
    font-size: font-size(sm)
    color: color(text-muted)

  &__progress
    font-size: font-size(sm)
    color: color(text-muted)

  &__question
    font-weight: font-weight(semibold)

  &__pair
    display: grid
    grid-template-columns: 1fr 1fr
    gap: space(2)

    > *
      min-width: 0
      height: auto
      min-height: token(control-height, lg)
      overflow-wrap: break-word
      white-space: normal
</style>
