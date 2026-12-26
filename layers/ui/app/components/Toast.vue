<template>
  <ToastRoot
    :toast="toast"
    class="ui-toast"
  >
    <UiIcon
      :name="icons[tone]"
      size="md"
      class="ui-toast__icon"
    />
    <div class="ui-toast__text">
      <ToastTitle class="ui-toast__title" />
      <ToastDescription
        v-if="toast.description"
        class="ui-toast__description"
      />
    </div>
    <ToastAction
      v-if="toast.actionProps"
      as-child
    >
      <UiButton
        size="sm"
        class="ui-toast__action"
      >
        {{ toast.actionProps.label }}
      </UiButton>
    </ToastAction>
    <ToastClose as-child>
      <UiIconButton
        icon="lucide:x"
        :label="closeLabel"
        size="sm"
        :tooltip="false"
      />
    </ToastClose>
  </ToastRoot>
</template>

<script setup lang="ts">
import type { ToastObject } from 'reka-ui'
import { ToastAction, ToastClose, ToastDescription, ToastRoot, ToastTitle } from 'reka-ui'

// One toast from useToast(). Rendered by UiToaster; Esc closes it while it has focus.
const props = defineProps<{
  toast: ToastObject
  closeLabel: string
}>()

const icons: Record<ToastTone, string> = {
  neutral: 'lucide:info',
  success: 'lucide:circle-check',
  warning: 'lucide:triangle-alert',
  danger: 'lucide:circle-alert',
}

const tone = computed(() => (props.toast.status ?? 'neutral') as ToastTone)
</script>

<!-- Not scoped: Reka teleports each toast into the viewport, and Vue's scope attribute doesn't
     follow it there. The ui- prefix keeps these class names unique. -->
<style lang="sass">
// Moving within the stack uses `transform`; sliding in, out and swiping use `translate`,
// so the two combine instead of overriding each other.
$stack-move: transform duration(normal) ease(standard)

.ui-toast
  @include surface(raised)

  // Reka measures every toast and tells each one its place in the stack: the summed height of
  // the newer toasts below it, and how many there are. Placing the toasts from those values
  // instead of the normal flow lets the others glide when a toast comes or goes.
  position: absolute
  right: 0
  bottom: 0
  left: 0
  display: flex
  gap: space(3)
  align-items: flex-start
  padding: space(3) space(3) space(3) space(4)
  pointer-events: auto
  box-shadow: shadow(lg)
  transform: translateY(calc(-1 * (var(--reka-toast-offset-y) + var(--reka-toast-index) * #{space(2)})))
  transition: $stack-move

  &[data-state='open']
    animation: ui-toast-in duration(normal) ease(bounce-soft)

  &[data-state='closed']
    animation: ui-toast-out duration(fast) ease(standard)

  // Beside the button, the text would get too narrow on phones.
  @include bp-down(sm)
    flex-wrap: wrap

    .ui-toast__text
      flex-basis: 60%

    .ui-toast__action
      order: 1
      margin-inline-start: auto

  // Swiping right dismisses; Reka sets the distance in custom properties.
  &[data-swipe='move']
    translate: var(--reka-toast-swipe-move-x) 0

  &[data-swipe='cancel']
    translate: 0 0
    transition: $stack-move, translate duration(fast) ease(standard)

  &[data-swipe='end']
    animation: ui-toast-swipe-out duration(fast) ease(standard)

  @include reduced-motion
    transition: none

    &[data-state='open'],
    &[data-state='closed'],
    &[data-swipe='end']
      animation: none

    &[data-swipe='cancel']
      transition: none

  &__icon
    margin-top: space(1)
    color: color(accent-text)

  &[data-status='success'] &__icon
    color: color(success)

  &[data-status='warning'] &__icon
    color: color(warning)

  &[data-status='danger'] &__icon
    color: color(danger-text)

  &__text
    display: grid
    flex: 1
    gap: space(1)
    padding-block: space(1)

  &__title
    font-weight: font-weight(semibold)

  &__description
    font-size: font-size(sm)
    color: color(text-muted)

@keyframes ui-toast-in
  from
    opacity: 0
    translate: calc(100% + #{space(4)}) 0

@keyframes ui-toast-out
  to
    opacity: 0

@keyframes ui-toast-swipe-out
  from
    translate: var(--reka-toast-swipe-end-x) 0

  to
    opacity: 0
    translate: calc(100% + #{space(4)}) 0
</style>
