<template>
  <DialogRoot v-model:open="open">
    <DialogTrigger
      v-if="$slots.trigger"
      as-child
    >
      <slot name="trigger" />
    </DialogTrigger>
    <DialogPortal>
      <DialogOverlay class="ui-dialog-overlay" />
      <!-- Without a description, nothing may point at one (Reka warns, and screen readers would find nothing). -->
      <DialogContent
        v-bind="{ ...(description ? {} : { 'aria-describedby': undefined }), ...$attrs }"
        class="ui-dialog"
        :class="`ui-dialog--${size}`"
        @pointer-down-outside="onPointerDownOutside"
        @open-auto-focus="rememberOpener"
        @close-auto-focus="onCloseAutoFocus"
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
}>(), {
  size: 'md',
  closeOnOutsideClick: true,
})

// Focus goes back to what opened the dialog. A menu item is gone once its menu closes, so its menu's
// button stands in for it. If the dialog removed the opener, e.g. by deleting the item whose button
// opened it, the page heading is the place to go on from instead of the start of the page.
let opener: HTMLElement | null = null

function rememberOpener() {
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const menu = active?.closest('[role="menu"]')
  opener = (menu?.id && document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(menu.id)}"]`)) || active
}

function onCloseAutoFocus(event: Event) {
  const heading = document.querySelector<HTMLElement>('main h1')
  const target = opener?.isConnected ? opener : heading
  if (!target) return
  event.preventDefault()
  if (target === heading) heading.tabIndex = -1
  target.focus()
}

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
  translate: -50% -50%
  box-shadow: shadow(lg)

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

  // Scrolls when long. The inline padding is pulled into the panel's padding so focus rings aren't clipped.
  &__body
    min-height: 0
    padding: space(1) space(6)
    margin-inline: calc(#{space(6)} * -1)
    overflow-y: auto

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
