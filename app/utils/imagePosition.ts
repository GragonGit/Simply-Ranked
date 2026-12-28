import type { ImagePosition } from '../persistence/schema'

/** A point on the whole image, in percent from its top left corner. */
export interface ImageSpot {
  readonly x: number
  readonly y: number
}

/** Duel cards on wide screens. They cut the most off the top and bottom, and square frames off the sides. */
const WIDEST_FRAME = 4 / 3

/** How much of the image shows in the frame that cuts off the most, per axis. 1 is all of it. */
export function shownShare(ratio: number): { x: number, y: number } {
  return { x: Math.min(1, 1 / ratio), y: Math.min(1, ratio / WIDEST_FRAME) }
}

/** The position that brings a spot as close to the middle of the frame as the image's edges allow. */
export function positionOf(spot: ImageSpot, ratio: number): ImagePosition {
  const shown = shownShare(ratio)
  const along = (value: number, share: number) =>
    share === 1 ? 50 : Math.min(100, Math.max(0, Math.round((value - share * 50) / (1 - share))))
  return { x: along(spot.x, shown.x), y: along(spot.y, shown.y) }
}

/** The spot that a position shows in the middle of the frame. */
export function spotOf(position: ImagePosition, ratio: number): ImageSpot {
  const shown = shownShare(ratio)
  const along = (value: number, share: number) => share * 50 + value * (1 - share)
  return { x: along(position.x, shown.x), y: along(position.y, shown.y) }
}
