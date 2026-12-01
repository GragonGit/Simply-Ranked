<template>
  <label
    class="ui-file-drop"
    :class="{ 'ui-file-drop--dragging': dragging, 'ui-file-drop--disabled': disabled }"
    @dragenter.prevent="onDragEnter"
    @dragover.prevent="onDragOver"
    @dragleave="onDragLeave"
    @drop.prevent="onDrop"
  >
    <input
      ref="input"
      class="ui-file-drop__input"
      type="file"
      :accept="accept"
      :multiple="multiple"
      :disabled="disabled"
      @change="onChange"
    >
    <UiIcon
      :name="icon"
      size="lg"
      class="ui-file-drop__icon"
    />
    <span class="ui-file-drop__label">{{ label }}</span>
    <span
      v-if="hint"
      class="ui-file-drop__hint"
    >{{ hint }}</span>
  </label>
</template>

<script setup lang="ts">
// A <label> around a native file input: click, Tab, Enter and Space work without extra code.
const props = withDefaults(defineProps<{
  /** Main text, e.g. "Drop a .txt or .csv file, or click to choose one". */
  label: string
  hint?: string
  /** Same format as <input accept>, e.g. ".txt,.csv" or "image/*". Also applied to dropped files. */
  accept?: string
  multiple?: boolean
  disabled?: boolean
  icon?: string
}>(), {
  icon: 'lucide:upload',
})

const emit = defineEmits<{
  /** Files that match `accept`. Only the first one unless `multiple` is set. */
  select: [files: File[]]
  /** Files that don't match `accept`, so the page can explain why nothing happened. */
  reject: [files: File[]]
}>()

const input = useTemplateRef<HTMLInputElement>('input')
const dragging = ref(false)

// dragenter/dragleave also fire for child elements, so count them instead of toggling.
let dragDepth = 0

function onDragEnter() {
  if (props.disabled) return
  dragDepth++
  dragging.value = true
}

function onDragOver(event: DragEvent) {
  if (event.dataTransfer) event.dataTransfer.dropEffect = props.disabled ? 'none' : 'copy'
}

function onDragLeave() {
  dragDepth = Math.max(dragDepth - 1, 0)
  if (dragDepth === 0) dragging.value = false
}

function onDrop(event: DragEvent) {
  dragDepth = 0
  dragging.value = false
  if (props.disabled) return
  handle(Array.from(event.dataTransfer?.files ?? []))
}

function onChange() {
  const element = input.value
  if (!element) return
  handle(Array.from(element.files ?? []))
  // Lets the same file be picked again.
  element.value = ''
}

function handle(files: File[]) {
  const accepted = files.filter(file => matchesAccept(file, props.accept))
  const rejected = files.filter(file => !matchesAccept(file, props.accept))
  if (accepted.length > 0) emit('select', props.multiple ? accepted : accepted.slice(0, 1))
  if (rejected.length > 0) emit('reject', rejected)
}
</script>

<style lang="sass" scoped>
// While hovered (on devices that can hover) or while a file is dragged over it.
@mixin highlighted
  color: color(text)
  background: color(accent-subtle)
  border-color: color(accent-text)

.ui-file-drop
  display: grid
  justify-items: center
  gap: space(2)
  padding: space(6)
  color: color(text-muted)
  text-align: center
  cursor: pointer
  background: color(surface-sunken)
  border: border-width(thick) dashed color(border-strong)
  border-radius: radius(lg)
  transition: background-color duration(fast) ease(standard), border-color duration(fast) ease(standard)

  @include hover(':not(.ui-file-drop--disabled)')
    @include highlighted

  &--dragging
    @include highlighted

  &:has(:focus-visible)
    @include focus-ring

  &--disabled
    cursor: not-allowed
    opacity: token(opacity, disabled)

  @include reduced-motion
    transition: none

  &__input
    @include visually-hidden

  &__icon
    color: color(accent-text)

  &__label
    font-weight: font-weight(semibold)

  &__hint
    font-size: font-size(sm)
</style>
