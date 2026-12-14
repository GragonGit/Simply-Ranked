/**
 * Physics of the confetti burst (docs/DESIGN.md §3.5), in CSS pixels and seconds.
 * Speeds and gravity follow the viewport, so a phone gets the same show as a wide screen.
 */

export interface Viewport {
  width: number
  height: number
}

export interface ConfettiPiece {
  x: number
  y: number
  vx: number
  vy: number
  /** Varies a little, so some pieces float like paper and others drop. */
  drag: number
  rotation: number
  spin: number
  /** Turn around the piece's long side, drawn as a squashed height. */
  flip: number
  flipSpeed: number
  width: number
  height: number
  color: string
}

/** In viewport heights per second². */
const GRAVITY = 0.9
/** Radians to either side of straight up. */
const SPREAD = 1

/** Enough pieces to fill a wide screen without crowding a phone. */
export function confettiCount({ width, height }: Viewport) {
  return Math.round(Math.min(220, Math.max(90, (width * height) / 5000)))
}

/** Pieces launched upward from a bit below the middle of the viewport. */
export function burstConfetti(viewport: Viewport, colors: readonly string[], random = Math.random): ConfettiPiece[] {
  return Array.from({ length: confettiCount(viewport) }, () => {
    const angle = -Math.PI / 2 + (random() * 2 - 1) * SPREAD
    const speed = 1.3 + random()
    return {
      x: viewport.width / 2,
      y: viewport.height * 0.6,
      vx: Math.cos(angle) * speed * viewport.width * 0.8,
      vy: Math.sin(angle) * speed * viewport.height,
      drag: 2 + random() * 0.8,
      rotation: random() * Math.PI * 2,
      spin: (random() * 2 - 1) * 6,
      flip: random() * Math.PI * 2,
      flipSpeed: 4 + random() * 8,
      width: 6 + random() * 4,
      height: 10 + random() * 6,
      color: colors[Math.floor(random() * colors.length)] ?? '',
    }
  })
}

export function advanceConfetti(pieces: ConfettiPiece[], seconds: number, viewport: Viewport) {
  for (const piece of pieces) {
    const decay = Math.exp(-piece.drag * seconds)
    piece.vx *= decay
    piece.vy = piece.vy * decay + GRAVITY * viewport.height * seconds
    piece.x += piece.vx * seconds
    piece.y += piece.vy * seconds
    piece.rotation += piece.spin * seconds
    piece.flip += piece.flipSpeed * seconds
  }
}

/** Whether every piece has fallen out of sight. */
export function confettiLanded(pieces: readonly ConfettiPiece[], viewport: Viewport) {
  return pieces.every(piece => piece.y - piece.height > viewport.height)
}
