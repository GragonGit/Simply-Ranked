<template>
  <canvas
    ref="canvas"
    class="confetti"
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
// A short burst from both lower corners. With reduced motion it draws nothing and ends right away,
// so the page can show its calm fade instead (docs/DESIGN.md §3.5).
const emit = defineEmits<{ done: [] }>()

const PIECES = 160
/** In px per ms². */
const GRAVITY = 0.0018
/** Share of the speed kept per ms. */
const DRAG = 0.9988
const COLORS = ['accent', 'accent-text', 'success', 'warning', 'danger-text', 'avatar-2', 'avatar-3']

interface Piece {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  angle: number
  spin: number
}

const canvas = useTemplateRef('canvas')
const reducedMotion = usePreferredReducedMotion()
let frame = 0

function cssValue(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

function launch(width: number, height: number): Piece[] {
  const colors = COLORS.map(name => cssValue(`--sr-color-${name}`))
  return Array.from({ length: PIECES }, (_, index) => {
    const fromLeft = index % 2 === 0
    const angle = (fromLeft ? -1 : -2) * Math.PI / 3 + (Math.random() - 0.5) * 0.8
    const speed = 1 + Math.random() * 0.9
    return {
      x: fromLeft ? 0 : width,
      y: height * 0.8,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 8 + Math.random() * 6,
      color: colors[index % colors.length]!,
      angle: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.02,
    }
  })
}

onMounted(() => {
  const context = canvas.value?.getContext('2d')
  if (reducedMotion.value === 'reduce' || !context) {
    emit('done')
    return
  }

  const duration = durationInMs(cssValue('--sr-duration-celebrate'))
  const ratio = window.devicePixelRatio || 1
  const width = window.innerWidth
  const height = window.innerHeight
  context.canvas.width = width * ratio
  context.canvas.height = height * ratio
  context.scale(ratio, ratio)

  const pieces = launch(width, height)
  let start: number | undefined
  let last = 0

  const draw = (now: number) => {
    start ??= now
    const elapsed = now - start
    const step = Math.min(now - (last || now), 32)
    last = now

    context.clearRect(0, 0, width, height)
    // Fades out over the last 40 %.
    context.globalAlpha = Math.min(1, (duration - elapsed) / (duration * 0.4))
    for (const piece of pieces) {
      piece.vy += GRAVITY * step
      piece.vx *= DRAG ** step
      piece.vy *= DRAG ** step
      piece.x += piece.vx * step
      piece.y += piece.vy * step
      piece.angle += piece.spin * step

      context.save()
      context.translate(piece.x, piece.y)
      context.rotate(piece.angle)
      // Squashing by the cosine makes the piece look like it tumbles.
      context.scale(1, Math.cos(piece.angle * 2))
      context.fillStyle = piece.color
      context.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2)
      context.restore()
    }

    if (elapsed < duration) frame = requestAnimationFrame(draw)
    else emit('done')
  }
  frame = requestAnimationFrame(draw)
})

onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<style lang="sass" scoped>
.confetti
  position: fixed
  inset: 0
  z-index: z(overlay)
  width: 100%
  height: 100%
  pointer-events: none
</style>
