<template>
  <fieldset class="ui-segmented">
    <legend
      class="ui-segmented__legend"
      :class="{ 'ui-segmented__legend--hidden': hideLabel }"
    >
      {{ label }}
    </legend>
    <div
      ref="track"
      class="ui-segmented__options"
    >
      <span
        v-if="pill"
        class="ui-segmented__pill"
        :class="{ 'ui-segmented__pill--animated': animated, 'ui-segmented__pill--edge': pill.edge }"
        :style="pill.style"
        aria-hidden="true"
      />
      <label
        v-for="option in options"
        :key="option.value"
        class="ui-segmented__option"
      >
        <input
          v-model="model"
          class="ui-segmented__input"
          type="radio"
          :name="name"
          :value="option.value"
        >
        <UiIcon
          v-if="option.icon"
          :name="option.icon"
        />
        {{ option.label }}
      </label>
    </div>
  </fieldset>
</template>

<script setup lang="ts" generic="T extends string">
import { useResizeObserver } from '@vueuse/core'

// Native radio buttons: Tab enters the group, arrow keys change the choice.
const model = defineModel<T>({ required: true })

const props = defineProps<{
  /** Names the group for screen readers. */
  label: string
  options: { value: T, label: string, icon?: string }[]
  /** Keeps the label for screen readers but hides it on screen. */
  hideLabel?: boolean
}>()

const name = useId()

// One pill slides under the checked option. It's measured from the DOM, so labels of any width work.
const track = useTemplateRef<HTMLElement>('track')
const pill = ref<{ style: { width: string, height: string, translate: string }, edge: boolean }>()
const animated = ref(false)

function placePill() {
  const option = track.value?.querySelector('input:checked')?.closest('label')
  if (!option) {
    pill.value = undefined
    return
  }

  const index = props.options.findIndex(({ value }) => value === model.value)
  pill.value = {
    style: { width: `${option.offsetWidth}px`, height: `${option.offsetHeight}px`, translate: `${option.offsetLeft}px ${option.offsetTop}px` },
    // The first and last option sit against the track's wall, where a full bounce would overshoot it.
    edge: index === 0 || index === props.options.length - 1,
  }
}

watch(model, placePill, { flush: 'post' })
watch(() => props.options, placePill, { flush: 'post', deep: true })
useResizeObserver(track, placePill)

onMounted(() => {
  placePill()
  // Animate changes only, not the first placement.
  requestAnimationFrame(() => {
    animated.value = true
  })
})
</script>

<style lang="sass" scoped>
.ui-segmented
  min-inline-size: 0
  padding: 0
  margin: 0
  border: 0

  &__legend
    padding: 0
    margin-bottom: space(2)
    font-weight: font-weight(semibold)

    &--hidden
      @include visually-hidden

  &__options
    position: relative
    display: inline-flex
    flex-wrap: wrap
    gap: space(1)
    padding: space(1)
    background: color(surface-sunken)
    border: border-width(thin) solid color(border-strong)
    border-radius: radius(full)

  &__pill
    position: absolute
    top: 0
    left: 0
    background: color(accent)
    border-radius: radius(full)

    &--animated
      transition: translate duration(slow) ease(bounce), width duration(slow) ease(bounce), height duration(slow) ease(bounce)

      &.ui-segmented__pill--edge
        transition-timing-function: ease(bounce-soft)

    @include reduced-motion
      transition: none

  &__option
    position: relative
    display: inline-flex
    gap: space(2)
    align-items: center
    min-height: token(control-height, sm)
    padding: 0 space(4)
    font-size: font-size(sm)
    font-weight: font-weight(semibold)
    color: color(text-muted)
    cursor: pointer
    border-radius: radius(full)
    transition: background-color duration(fast) ease(standard), color duration(fast) ease(standard)

    &:hover:not(:has(:checked))
      color: color(text)
      background: color(surface-hover)

    // The text turns white as the pill arrives (only the color waits), so it never sits white on the light track.
    &:has(:checked)
      color: color(on-accent)
      transition-delay: 0s, duration(fast)

    &:has(:focus-visible)
      @include focus-ring

    @include reduced-motion
      transition: none

  &__input
    @include visually-hidden
</style>
