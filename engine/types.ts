/** An item's ID, unique within its list. */
export type ItemId = string

/** Where an answer comes from. `inherited` answers keep a ranked list ranked when an item is deleted. */
export type AnswerSource = 'duel' | 'refine' | 'inherited' | 'import'

/** "`winner` is better than `loser`". Answers are the only source of truth for the order. */
export interface Answer {
  readonly id: string
  readonly winner: ItemId
  readonly loser: ItemId
  readonly source: AnswerSource
}

/** "Can't decide right now" for a pair. It stays active until an answer for the pair exists. */
export interface Skip {
  readonly id: string
  readonly a: ItemId
  readonly b: ItemId
}

export interface AnswerEntry extends Answer {
  readonly kind: 'answer'
}

export interface SkipEntry extends Skip {
  readonly kind: 'skip'
}

/** A list keeps its answers and skips in one log, in the order they happened, so undo can take back the newest of either. */
export type LogEntry = AnswerEntry | SkipEntry

/**
 * A list as it is stored (docs/DESIGN.md §5.1), as far as the engine is concerned. The stored entries
 * carry more, such as a time; the lifecycle helpers keep it because they are generic in the entry type.
 */
export interface ListLog<E extends LogEntry = LogEntry> {
  /** Insertion order: shuffled once when the list is created, new items appended. */
  readonly order: readonly ItemId[]
  /** Chronological. */
  readonly log: readonly E[]
}

/** Everything the engine needs about a list (docs/DESIGN.md §4.2). */
export interface EngineInput {
  /** Insertion order: shuffled once when the list is created, new items appended. */
  readonly order: readonly ItemId[]
  /** Chronological. */
  readonly answers: readonly Answer[]
  /** Chronological. */
  readonly skips: readonly Skip[]
}

/**
 * One step of a cycle: `winner` beats `loser` because of `answers` (several when they agree).
 * Empty `answers` marks the answer that is being checked and isn't stored yet.
 */
export interface CycleEdge {
  readonly winner: ItemId
  readonly loser: ItemId
  readonly answers: readonly Answer[]
}
