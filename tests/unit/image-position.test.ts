import { describe, expect, it } from 'vitest'
import { positionOf, shownShare, spotOf } from '../../app/utils/imagePosition'

const TALL = 0.5
const SQUARE = 1
const WIDE = 2

describe('image position', () => {
  it('knows which axes get cropped', () => {
    expect(shownShare(TALL)).toEqual({ x: 1, y: 0.375 })
    expect(shownShare(SQUARE)).toEqual({ x: 1, y: 0.75 })
    expect(shownShare(WIDE)).toEqual({ x: 0.5, y: 1 })
  })

  it.each([TALL, SQUARE, 1.2, WIDE])('keeps the middle of an image with ratio %d centered', (ratio) => {
    expect(positionOf({ x: 50, y: 50 }, ratio)).toEqual({ x: 50, y: 50 })
    expect(spotOf({ x: 50, y: 50 }, ratio)).toEqual({ x: 50, y: 50 })
  })

  it('brings a spot into the middle of the frame', () => {
    const { y } = positionOf({ x: 50, y: 30 }, TALL)
    // What `object-position` does: this share of the hidden part is cut off above the frame.
    const cutOff = y / 100 * (1 - 0.375)
    expect((cutOff + 0.375 / 2) * 100).toBeCloseTo(30, 0)
  })

  it('stops at the edges of the image', () => {
    expect(positionOf({ x: 50, y: 3 }, TALL)).toEqual({ x: 50, y: 0 })
    expect(positionOf({ x: 98, y: 50 }, WIDE)).toEqual({ x: 100, y: 50 })
  })

  it('leaves an axis that is never cropped in the middle', () => {
    expect(positionOf({ x: 10, y: 50 }, TALL).x).toBe(50)
    expect(positionOf({ x: 50, y: 90 }, WIDE).y).toBe(50)
  })

  it.each([[TALL, { x: 50, y: 20 }], [1.2, { x: 0, y: 80 }], [WIDE, { x: 100, y: 50 }]])('finds the spot of a position again, at ratio %d', (ratio, position) => {
    expect(positionOf(spotOf(position, ratio), ratio)).toEqual(position)
  })
})
