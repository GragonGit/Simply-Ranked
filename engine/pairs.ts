import type { ItemId } from './types'

/** Two items, in either order. */
export type Pair = readonly [ItemId, ItemId]

/** The same key for a pair, whichever item comes first. */
export const pairKey = (a: ItemId, b: ItemId) => (a < b ? `${a}\n${b}` : `${b}\n${a}`)
