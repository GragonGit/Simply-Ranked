import { describe, expect, it } from 'vitest'
import { advanceConfetti, burstConfetti, confettiCount, confettiLanded } from '../../app/utils/confetti'

/** The same numbers on every run. */
function seeded(seed = 1) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

const wide = { width: 1280, height: 900 }
const phone = { width: 360, height: 640 }

function run(viewport: typeof wide, seconds: number) {
  const pieces = burstConfetti(viewport, ['gold', 'violet'], seeded())
  for (let time = 0; time < seconds; time += 1 / 60) advanceConfetti(pieces, 1 / 60, viewport)
  return pieces
}

describe('confetti', () => {
  it('fills a wide screen with more pieces than a phone, within bounds', () => {
    expect(confettiCount(wide)).toBe(220)
    expect(confettiCount(phone)).toBe(90)
    expect(confettiCount({ width: 1000, height: 700 })).toBe(140)
  })

  it('bursts from one point, upward and to both sides, in the given colors', () => {
    const pieces = burstConfetti(wide, ['gold', 'violet'], seeded())

    expect(new Set(pieces.map(piece => `${piece.x},${piece.y}`))).toEqual(new Set(['640,540']))
    expect(pieces.every(piece => piece.vy < 0)).toBe(true)
    expect(pieces.some(piece => piece.vx < 0) && pieces.some(piece => piece.vx > 0)).toBe(true)
    expect(new Set(pieces.map(piece => piece.color))).toEqual(new Set(['gold', 'violet']))
  })

  it('rises close to the top, then falls out of sight', () => {
    const top = Math.min(...run(wide, 0.5).map(piece => piece.y))
    expect(top).toBeLessThan(wide.height * 0.1)
    expect(top).toBeGreaterThan(-wide.height * 0.2)

    expect(confettiLanded(run(wide, 2), wide)).toBe(false)
    expect(confettiLanded(run(wide, 8), wide)).toBe(true)
  })

  it('looks the same on a phone, relative to its screen', () => {
    const relative = (viewport: typeof wide) => run(viewport, 1).map(piece => [piece.x / viewport.width, piece.y / viewport.height])
    const onPhone = relative(phone)

    expect(onPhone.length).toBeLessThan(relative(wide).length)
    relative(wide).slice(0, onPhone.length).forEach(([x, y], index) => {
      expect(onPhone[index]![0]).toBeCloseTo(x!, 5)
      expect(onPhone[index]![1]).toBeCloseTo(y!, 5)
    })
  })
})
