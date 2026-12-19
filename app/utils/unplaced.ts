import type { Analysis } from '#engine'
import type { Item } from '~/persistence/schema'

/** The items not placed yet, as the list page shows them (docs/DESIGN.md §3.6). */
export interface UnplacedItem {
  item: Item
  /** The chain slots it may still go into, from `lo` to `hi` (engine/analysis.ts). */
  range: readonly [number, number]
}

/** Known ranges first, from the top, then the items that could still go anywhere. In entry order on a tie. */
export function unplacedInOrder(analysis: Analysis, items: readonly Item[]): UnplacedItem[] {
  const size = analysis.chain.length
  const byId = new Map(items.map(item => [item.id, item]))
  const entry = new Map(items.map((item, index) => [item.id, index]))
  const anywhere = ([lo, hi]: readonly [number, number]) => Number(lo === 0 && hi === size)
  return analysis.unplaced
    .map(({ id, range }) => ({ item: byId.get(id)!, range }))
    .toSorted((a, b) => anywhere(a.range) - anywhere(b.range)
      || a.range[0] - b.range[0]
      || a.range[1] - b.range[1]
      || entry.get(a.item.id)! - entry.get(b.item.id)!)
}
