<template>
  <TooltipProvider
    :delay-duration="400"
    :skip-delay-duration="300"
  >
    <TooltipRoot ignore-non-keyboard-focus>
      <TooltipTrigger as-child>
        <slot />
      </TooltipTrigger>
      <TooltipPortal>
        <TooltipContent
          class="ui-tooltip"
          :side="side"
          :side-offset="6"
          :collision-padding="8"
        >
          {{ content }}
        </TooltipContent>
      </TooltipPortal>
    </TooltipRoot>
  </TooltipProvider>
</template>

<script setup lang="ts">
import { TooltipContent, TooltipPortal, TooltipProvider, TooltipRoot, TooltipTrigger } from 'reka-ui'

// Shows `content` on hover and keyboard focus (not on touch, and not when focus is moved after a click),
// and adds it to the trigger's accessible description while open.
// Reka needs a provider around every tooltip; each UiTooltip brings its own.
// Offsets and delays are in px and ms because Reka positions in JavaScript.
withDefaults(defineProps<{
  content: string
  side?: 'top' | 'right' | 'bottom' | 'left'
}>(), {
  side: 'top',
})
</script>

<!-- Not scoped: Reka wraps the tooltip in a positioning element, and Vue's scope attribute lands on that
     wrapper instead of the tooltip. The ui- prefix keeps these class names unique. -->
<style lang="sass">
.ui-tooltip
  z-index: z(tooltip)
  max-width: token(width, tooltip)
  padding: space(1) space(2)
  font-size: font-size(xs)
  font-weight: font-weight(semibold)
  line-height: line-height(normal)
  color: color(bg)
  background: color(text)
  border-radius: radius(sm)
  box-shadow: shadow(md)
  transform-origin: var(--reka-tooltip-content-transform-origin)

  &[data-state='delayed-open'],
  &[data-state='instant-open']
    animation: ui-tooltip-in duration(fast) ease(standard)

    @include reduced-motion
      animation: none

@keyframes ui-tooltip-in
  from
    opacity: 0
    scale: token(scale, pop)
</style>
