import { ceilLog2 } from './estimate'
import { buildKnowledge, type Knowledge } from './knowledge'
import type { EngineInput, ItemId } from './types'

/** New: no answers yet. Ranked: every item is placed. In progress: anything else. */
export type ListStatus = 'new' | 'in-progress' | 'ranked'

export interface UnplacedItem {
  readonly id: ItemId
  /**
   * The chain slots the item can still go into, `lo` to `hi` inclusive: slot `s` is right before
   * `chain[s]`. The candidates it still needs comparing with are `chain.slice(lo, hi)`.
   */
  readonly range: readonly [lo: number, hi: number]
  /** Every candidate is skipped, so the scheduler passes it by for now (docs/DESIGN.md §4.4). */
  readonly parked: boolean
}

export interface Analysis {
  readonly status: ListStatus
  /** The placed items, best first: the current ranking. */
  readonly chain: readonly ItemId[]
  /** The other items in insertion order, which is the order they get their duels in. */
  readonly unplaced: readonly UnplacedItem[]
  /** Duels still needed at most, if nothing is skipped (docs/DESIGN.md §4.5). */
  readonly remainingEstimate: number
  /** Answers so far ÷ (answers so far + remaining estimate), from 0 to 1. */
  readonly progress: number
}

/**
 * Derives the ranking state from the answers (docs/DESIGN.md §4.3). Pass `knowledge` if it is already
 * built for this input. Throws a CycleError if the answers contain a cycle.
 */
export function analyze(input: EngineInput, knowledge: Knowledge = buildKnowledge(input)): Analysis {
  const { graph, reach } = knowledge
  const size = graph.ids.length

  // In insertion order, an item joins the chain if its order against every chain item is known.
  // One pass is enough: the chain only grows, so an item that missed it never fits later.
  const chain: number[] = []
  const left: number[] = []
  for (let item = 0; item < size; item++) {
    let better = 0
    const fits = chain.every((member) => {
      if (reach.has(member, item)) better++
      return reach.has(member, item) || reach.has(item, member)
    })
    if (fits) chain.splice(better, 0, item)
    else left.push(item)
  }

  const skipped = new Set(input.skips.map(({ a, b }) => pairKey(graph.indexOf.get(a)!, graph.indexOf.get(b)!, size)))

  // The chain is totally ordered and the closure transitive, so the items known to be better form a
  // prefix and those known to be worse a suffix. The slots in between are the range.
  const unplaced = left.map((item): UnplacedItem => {
    const lo = chain.filter(member => reach.has(member, item)).length
    const hi = chain.length - chain.filter(member => reach.has(item, member)).length
    const parked = chain.slice(lo, hi).every(member => skipped.has(pairKey(item, member, size)))
    return { id: graph.ids[item]!, range: [lo, hi], parked }
  })

  const remainingEstimate = estimateRemaining(chain.length, unplaced)
  const done = input.answers.length
  const status: ListStatus = done === 0 ? 'new' : unplaced.length === 0 ? 'ranked' : 'in-progress'
  const progress = { 'new': 0, 'ranked': 1, 'in-progress': done / (done + remainingEstimate) }[status]

  return {
    status,
    chain: chain.map(item => graph.ids[item]!),
    unplaced,
    remainingEstimate,
    progress,
  }
}

const pairKey = (a: number, b: number, size: number) => Math.min(a, b) * size + Math.max(a, b)

/**
 * Walks the queue: a narrowed range costs ⌈log₂(slots)⌉. A fresh item (nothing known against the chain)
 * is inserted into the chain as it will be at its turn, one item longer per item before it.
 */
function estimateRemaining(chainSize: number, unplaced: readonly UnplacedItem[]): number {
  return unplaced.reduce((total, { range: [lo, hi] }, turn) => {
    const fresh = lo === 0 && hi === chainSize
    return total + ceilLog2(fresh ? chainSize + turn + 1 : hi - lo + 1)
  }, 0)
}
