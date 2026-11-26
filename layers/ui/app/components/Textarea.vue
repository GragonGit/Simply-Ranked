<template>
  <div
    class="ui-textarea"
    :class="attrs.class"
    :style="attrs.style as StyleValue"
  >
    <textarea
      :id="id ?? field?.id"
      ref="textarea"
      v-model="model"
      v-bind="controlAttrs"
      class="ui-textarea__control"
      :rows="rows"
      :style="{ '--ui-textarea-max-rows': maxRows }"
      :aria-describedby="field?.describedBy"
      :aria-invalid="invalid || field?.invalid || undefined"
      :required="field?.required || undefined"
    />
  </div>
</template>

<script setup lang="ts">
import type { StyleValue } from 'vue'
import { useResizeObserver } from '@vueuse/core'

// The rounded box is a wrapper with a little padding, so the native scrollbar sits inside the corners.
// class and style go to that wrapper; every other attribute (placeholder, maxlength, …) to the <textarea>.
defineOptions({ inheritAttrs: false })

const model = defineModel<string>({ default: '' })

withDefaults(defineProps<{
  /** Only needed outside a UiField, which provides the id itself. */
  id?: string
  invalid?: boolean
  /** Height while empty or short. */
  rows?: number
  /** Grows with its content up to this many rows, then scrolls. */
  maxRows?: number
}>(), {
  rows: 3,
  maxRows: 12,
})

const attrs = useAttrs()
const controlAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([key]) => key !== 'class' && key !== 'style')))

const field = useFieldContext()
const textarea = useTemplateRef<HTMLTextAreaElement>('textarea')

// Grow to fit the content. `rows` stays the minimum because "auto" falls back to it.
function fitContent() {
  const element = textarea.value
  if (!element) return
  element.style.height = 'auto'
  element.style.height = `${element.scrollHeight + element.offsetHeight - element.clientHeight}px`
}

watch(model, fitContent, { flush: 'post' })
onMounted(fitContent)

// Line wrapping changes with the width, so refit when that changes (not when the height does).
let lastWidth = 0
useResizeObserver(textarea, ([entry]) => {
  const width = entry?.contentRect.width ?? 0
  if (width === lastWidth) return
  lastWidth = width
  fitContent()
})
</script>

<style lang="sass" scoped>
.ui-textarea
  @include control-box('.ui-textarea__control')

  padding: space(2)

  &__control
    @include control-placeholder

    display: block
    width: 100%
    max-height: calc(var(--ui-textarea-max-rows) * 1lh)
    padding: 0 space(1)
    font: inherit
    color: inherit
    resize: none
    background: transparent
    border: 0

    // The wrapper shows the focus ring.
    &:focus-visible
      outline: none
</style>
