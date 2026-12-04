import { analyze, type Analysis } from './analysis'
import { pairKey } from './pairs'
import type { EngineInput, ItemId, Skip } from './types'

export interface Duel {
  /** The unplaced item that is being placed, or in Refine the better-ranked item. */
  readonly a: ItemId
  /** The chain item it is compared with. */
  readonly b: ItemId
  /**
   * `insert`: the next step of a binary search. `reask`: a skipped pair again, because every open item is
   * parked. `refine`: two ranked items close to each other, to check their order (`nextRefineDuel`).
   */
  readonly kind: 'insert' | 'reask' | 'refine'
}

/**
 * The next duel to ask, or null when the list is ranked (docs/DESIGN.md §4.4). Only unknown pairs are
 * ever asked: the candidates in a range are exactly the chain items the item can't be ordered against.
 * Pass `analysis` if it is already computed for this input.
 */
export function nextDuel(input: EngineInput, analysis: Analysis = analyze(input)): Duel | null {
  const { chain, unplaced } = analysis
  const lastSkipped = latestSkips(input.skips)
  const skipped = (a: ItemId, b: ItemId) => lastSkipped.has(pairKey(a, b))

  // The first item in insertion order that has a candidate left to ask, against the one closest to the
  // middle of its range. Each answer then rules out half of the range.
  for (const { id, range: [lo, hi], parked } of unplaced) {
    if (parked) continue
    const pivot = fromMiddle(lo, hi).find(position => !skipped(id, chain[position]!))!
    return { a: id, b: chain[pivot]!, kind: 'insert' }
  }

  // Every open item is parked, so every candidate pair was skipped. Ask the one skipped longest ago.
  let oldest: Duel | null = null
  let oldestAt = Infinity
  for (const { id, range: [lo, hi] } of unplaced) {
    for (const member of chain.slice(lo, hi)) {
      const at = lastSkipped.get(pairKey(id, member))!
      if (at < oldestAt) {
        oldestAt = at
        oldest = { a: id, b: member, kind: 'reask' }
      }
    }
  }
  return oldest
}

/** When each pair was last skipped, as a position in the chronological skip log. Skipping again moves a pair to the back. */
function latestSkips(skips: readonly Skip[]): Map<string, number> {
  const latest = new Map<string, number>()
  skips.forEach(({ a, b }, at) => latest.set(pairKey(a, b), at))
  return latest
}

/** The candidate positions `lo..hi-1`, closest to the middle first (the better-ranked one on a tie). */
function fromMiddle(lo: number, hi: number): number[] {
  const middle = (lo + hi - 1) / 2
  return Array.from({ length: hi - lo }, (_, index) => lo + index)
    .sort((p, q) => Math.abs(p - middle) - Math.abs(q - middle))
}
