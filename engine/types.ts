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

/** Epoch milliseconds. */
export type Timestamp = number

export interface AnswerEntry extends Answer {
  readonly kind: 'answer'
  readonly at: Timestamp
}

export interface SkipEntry extends Skip {
  readonly kind: 'skip'
  readonly at: Timestamp
}

/** What happened in a list, in order (docs/DESIGN.md §5.1). */
export type LogEntry = AnswerEntry | SkipEntry

export interface RefineSession {
  readonly startedAt: Timestamp
  /** The pairs asked so far in this session; none is asked twice. */
  readonly asked: readonly (readonly [ItemId, ItemId])[]
}

/** The order of a list when it was started over, to show how items moved since. */
export interface PreviousRanking {
  readonly rankedAt: Timestamp
  readonly order: readonly ItemId[]
}

/** The ranking side of a list: what the engine derives everything from and what its helpers change. */
export interface RankingState {
  /** Insertion order: shuffled once when the list is created, new items appended. */
  readonly order: readonly ItemId[]
  readonly log: readonly LogEntry[]
  readonly refine: RefineSession | null
  readonly previousRanking: PreviousRanking | null
}
