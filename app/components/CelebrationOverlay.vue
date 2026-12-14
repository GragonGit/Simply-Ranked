<template>
  <div
    v-if="calm"
    class="celebration-overlay celebration-overlay--calm"
    aria-hidden="true"
    @animationend="emit('done')"
  />
  <canvas
    v-else
    ref="canvas"
    class="celebration-overlay"
    aria-hidden="true"
    @animationend="emit('done')"
  />
</template>

<script setup lang="ts">
const emit = defineEmits<{ done: [] }>()

const COLORS = ['medal-1', 'medal-2', 'medal-3', 'accent', 'accent-text', 'monogram-3', 'monogram-4', 'monogram-8']

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
let frame = 0

onMounted(() => {
  const element = canvas.value
  const context = element?.getContext('2d')
  if (!element || !context) return

  const viewport = { width: innerWidth, height: innerHeight }
  const ratio = devicePixelRatio || 1
  element.width = Math.round(viewport.width * ratio)
  element.height = Math.round(viewport.height * ratio)
  const style = getComputedStyle(element)
  const pieces = burstConfetti(viewport, COLORS.map(name => style.getPropertyValue(`--sr-color-${name}`).trim()))

  let last: number | undefined
  const tick = (time: number) => {
    // After a pause, e.g. in a background tab, the pieces go on from where they were.
    advanceConfetti(pieces, Math.min(0.05, (time - (last ?? time)) / 1000), viewport)
    last = time
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, element.width, element.height)
    for (const piece of pieces) {
      context.setTransform(ratio, 0, 0, ratio, piece.x * ratio, piece.y * ratio)
      context.rotate(piece.rotation)
      context.scale(1, Math.cos(piece.flip))
      context.fillStyle = piece.color
      context.fillRect(-piece.width / 2, -piece.height / 2, piece.width, piece.height)
    }
    if (confettiLanded(pieces, viewport)) emit('done')
    else frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
})

onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<style lang="sass" scoped>
.celebration-overlay
  position: fixed
  inset: 0
  z-index: z(celebration)
  width: 100%
  height: 100%
  pointer-events: none
  animation: celebration-overlay-out duration(celebration) linear forwards

  // A soft glow from the top that comes and goes, without anything moving. Behind the page, so text stays crisp.
  &--calm
    z-index: -1
    // Gold would mix with the violet into brown.
    background: radial-gradient(ellipse 45% 50% at 15% 0%, color-mix(in srgb, color(monogram-3) 35%, transparent), transparent), radial-gradient(ellipse 50% 60% at 50% 0%, color-mix(in srgb, color(accent) 40%, transparent), transparent), radial-gradient(ellipse 45% 50% at 85% 0%, color-mix(in srgb, color(monogram-8) 35%, transparent), transparent)
    animation: celebration-overlay-glow duration(celebration) ease(standard) forwards

@keyframes celebration-overlay-out
  70%
    opacity: 1
  to
    opacity: 0

@keyframes celebration-overlay-glow
  from, to
    opacity: 0
  30%
    opacity: 1
</style>
