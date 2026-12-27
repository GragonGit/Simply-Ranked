<template>
  <DialogRoot v-model:open="open">
    <DialogTrigger
      v-if="$slots.trigger"
      as-child
    >
      <slot name="trigger" />
    </DialogTrigger>
    <DialogPortal>
      <DialogOverlay
        class="ui-dialog-overlay"
        :class="{ 'ui-dialog-overlay--stacked': stacked }"
      />
      <DialogContent
        v-bind="{ ...withoutDescription, ...$attrs }"
        class="ui-dialog"
        :class="[`ui-dialog--${size}`, { 'ui-dialog--stacked': stacked }]"
        @pointer-down-outside="onPointerDownOutside"
      >
        <header class="ui-dialog__header">
          <div class="ui-dialog__heading">
            <DialogTitle class="ui-dialog__title">
              {{ title }}
            </DialogTitle>
            <DialogDescription
              v-if="description"
              class="ui-dialog__description"
            >
              {{ description }}
            </DialogDescription>
          </div>
          <DialogClose
            v-if="closeLabel"
            as-child
          >
            <UiIconButton
              icon="lucide:x"
              :label="closeLabel"
              size="sm"
              :tooltip="false"
            />
          </DialogClose>
        </header>
        <div
          v-if="$slots.default"
          class="ui-dialog__body"
        >
          <slot />
        </div>
        <footer
          v-if="$slots.footer"
          class="ui-dialog__footer"
        >
          <slot name="footer" />
        </footer>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<script setup lang="ts">
import { DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle, DialogTrigger } from 'reka-ui'

// Attributes such as `role` go to the dialog panel; the root renders no element of its own.
defineOptions({ inheritAttrs: false })

const open = defineModel<boolean>('open', { default: false })

const props = withDefaults(defineProps<{
  /** Read out when the dialog opens. */
  title: string
  description?: string
  /** Shows a close button with this accessible name. */
  closeLabel?: string
  size?: 'md' | 'lg'
  /** Esc always closes; this decides whether a click on the backdrop does too. */
  closeOnOutsideClick?: boolean
  /**
   * Shows above every other dialog. Needed when it can open from inside one: dialogs share a z-index, and
   * one that was mounted earlier, e.g. in the layout, would otherwise end up below.
   */
  stacked?: boolean
}>(), {
  size: 'md',
  closeOnOutsideClick: true,
})

// Reka points to a description even when there is none.
const withoutDescription = computed(() => (props.description ? {} : { 'aria-describedby': undefined }))

// On close, Reka returns focus to the trigger, or to whatever had focus when a dialog opened from code.

function onPointerDownOutside(event: Event) {
  if (!props.closeOnOutsideClick) event.preventDefault()
}
</script>

<style lang="sass" scoped>
.ui-dialog-overlay
  position: fixed
  inset: 0
  z-index: z(overlay)
  background: color(overlay)

  &--stacked
    z-index: z(overlay-stacked)

  &[data-state='open']
    animation: ui-dialog-fade-in duration(normal) ease(standard)

    @include reduced-motion
      animation: none

  &[data-state='closed']
    animation: ui-dialog-fade-out duration(fast) ease(standard)

    @include reduced-motion
      animation: none

.ui-dialog
  @include surface(raised)

  position: fixed
  top: 50%
  left: 50%
  z-index: z(overlay)
  display: flex
  flex-direction: column
  gap: space(4)
  // Centered, so it keeps the larger side inset on both sides to stay clear of a notch.
  width: calc(100% - 2 * max(#{space(4)}, env(safe-area-inset-left), env(safe-area-inset-right)))
  max-height: calc(100dvh - 2 * max(#{space(4)}, env(safe-area-inset-top), env(safe-area-inset-bottom)))
  padding: space(6)
  overflow-y: auto
  translate: -50% -50%
  box-shadow: shadow(lg)

  &--stacked
    z-index: z(overlay-stacked)

  &:focus-visible
    outline: none

  &--md
    max-width: token(width, prose)

  &--lg
    max-width: token(width, content)

  &[data-state='open']
    animation: ui-dialog-pop-in duration(normal) ease(bounce-soft)

    @include reduced-motion
      animation: none

  &[data-state='closed']
    animation: ui-dialog-pop-out duration(fast) ease(standard)

    @include reduced-motion
      animation: none

  &__header
    display: flex
    gap: space(4)
    align-items: flex-start

  &__heading
    display: grid
    flex: 1
    gap: space(1)

  &__title
    font-size: font-size(xl)

  &__description
    color: color(text-muted)

  // Scrolls when long, on a short screen together with the header and footer.
  // The inline padding is pulled into the panel's padding so focus rings aren't clipped.
  &__body
    min-height: 0
    padding: space(1) space(6)
    margin-inline: calc(#{space(6)} * -1)
    overflow-y: auto

    @include short-screen
      flex-shrink: 0
      overflow-y: visible

  &__footer
    display: flex
    flex-wrap: wrap
    gap: space(3)
    justify-content: flex-end

@keyframes ui-dialog-fade-in
  from
    opacity: 0

@keyframes ui-dialog-fade-out
  to
    opacity: 0

@keyframes ui-dialog-pop-in
  from
    opacity: 0
    scale: token(scale, pop)

@keyframes ui-dialog-pop-out
  to
    opacity: 0
    scale: token(scale, pop)
</style>
