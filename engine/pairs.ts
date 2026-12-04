import type { ItemId } from './types'

/** One key for the pair {a, b}, whichever comes first. */
export const pairKey = (a: ItemId, b: ItemId) => (a < b ? `${a}\n${b}` : `${b}\n${a}`)
