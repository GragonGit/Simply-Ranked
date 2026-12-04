<template>
  <!-- Not modal: a modal menu hides the page from screen readers with aria-hidden while its trigger
       stays focusable, which axe reports. Menus of actions don't need it (WAI-ARIA menu button). -->
  <DropdownMenuRoot :modal="false">
    <DropdownMenuTrigger as-child>
      <slot name="trigger" />
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent
        class="ui-menu"
        :align="align"
        :side-offset="4"
        :collision-padding="8"
      >
        <template
          v-for="(item, index) in items"
          :key="index"
        >
          <DropdownMenuSeparator
            v-if="'separator' in item"
            class="ui-menu__separator"
          />
          <DropdownMenuItem
            v-else
            class="ui-menu__item"
            :class="{ 'ui-menu__item--danger': item.tone === 'danger' }"
            :disabled="item.disabled"
            @select="item.onSelect"
          >
            <UiIcon
              v-if="item.icon"
              :name="item.icon"
              size="sm"
            />
            {{ item.label }}
          </DropdownMenuItem>
        </template>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<script setup lang="ts">
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuSeparator, DropdownMenuTrigger } from 'reka-ui'

// A dropdown of actions. Arrow keys move, Enter or Space picks, Esc closes, typing jumps to a label,
// and focus returns to the trigger. Offsets are in px because Reka positions in JavaScript.
withDefaults(defineProps<{
  items: UiMenuItem[]
  /** Which edge of the trigger the menu lines up with. */
  align?: 'start' | 'end'
}>(), {
  align: 'end',
})
</script>

<!-- Not scoped: Reka wraps the panel in a positioning element, and Vue's scope attribute lands on that
     wrapper instead of the panel. The ui- prefix keeps these class names unique. -->
<style lang="sass">
.ui-menu
  @include surface(raised)

  z-index: z(overlay)
  min-width: token(width, menu)
  padding: space(1)
  border-radius: radius(md)
  transform-origin: var(--reka-dropdown-menu-content-transform-origin)

  &[data-state='open']
    animation: ui-menu-in duration(fast) ease(standard)

    @include reduced-motion
      animation: none

  &__item
    display: flex
    gap: space(2)
    align-items: center
    min-height: token(control-height, sm)
    padding: 0 space(3)
    font-size: font-size(sm)
    font-weight: font-weight(medium)
    color: color(text)
    cursor: pointer
    user-select: none
    border-radius: radius(sm)
    outline: none

    &[data-highlighted]
      background: color(surface-hover)

    // Keyboard focus gets a ring on top: the highlight alone is too faint to be the only focus sign.
    &:focus-visible
      outline: token(focus, width) solid color(focus)
      outline-offset: calc(#{token(focus, width)} * -1)

    &[data-disabled]
      cursor: not-allowed
      opacity: token(opacity, disabled)

    &--danger
      color: color(danger-text)

      &[data-highlighted]
        background: color(danger-subtle)

  &__separator
    height: border-width(thin)
    margin: space(1) 0
    background: color(border)

@keyframes ui-menu-in
  from
    opacity: 0
    scale: token(scale, pop)
</style>
