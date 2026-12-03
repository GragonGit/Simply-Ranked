/** ⌈log₂ x⌉ for whole numbers x ≥ 1, without floating point. */
export const ceilLog2 = (x: number) => 32 - Math.clz32(x - 1)

/**
 * The most duels binary insertion needs to place `itemCount` new items into a chain of `chainSize`:
 * inserting into a chain of m items takes at most ⌈log₂(m + 1)⌉ duels (docs/DESIGN.md §4.5).
 * A fresh list starts with an empty chain, and its first item is placed for free.
 */
export function estimateDuels(itemCount: number, chainSize = 0): number {
  let total = 0
  for (let size = chainSize; size < chainSize + itemCount; size++) total += ceilLog2(size + 1)
  return total
}
