import type { AnswerEntry, ItemId, SkipEntry } from '#engine'

// Schema v2 (docs/DESIGN.md §5.1). Changing these types needs a migration (./migrations.ts).

export type { ItemId }
/** 10 random base36 characters (./ids.ts). */
export type ListId = string
/** Epoch milliseconds. */
export type Timestamp = number

export interface RankingList {
  id: ListId
  title: string
  description?: string
  createdAt: Timestamp
  updatedAt: Timestamp
  /** As entered, which is the order the list shows them in. */
  items: Item[]
  /** Insertion order for the engine: shuffled once, new items appended. */
  order: ItemId[]
  /** Answers and skips, chronological. */
  log: LogEntry[]
  /** The running Refine session and the pairs it asked, so leaving and coming back continues it. */
  refine: { startedAt: Timestamp, asked: [ItemId, ItemId][] } | null
  /** The ranking before the last Start over, to show how items moved. */
  previousRanking: { rankedAt: Timestamp, order: ItemId[] } | null
}

export interface Item {
  id: ItemId
  /** Unique per list, case-insensitive. */
  name: string
  description?: string
  image?: ItemImage
  createdAt: Timestamp
}

/** A link to an image elsewhere, or an upload kept in IndexedDB under `key`. */
export type ItemImage = ({ kind: 'url', url: string } | { kind: 'stored', key: string }) & { position: ImagePosition }

/** What shows of a cropped image, as CSS `object-position` in percent. The center is 50, 50. */
export interface ImagePosition {
  readonly x: number
  readonly y: number
}

export type LogEntry = (AnswerEntry | SkipEntry) & { readonly at: Timestamp }

export interface Meta {
  schemaVersion: number
  lastBackupAt?: Timestamp
  changedSinceBackupAt?: Timestamp
  reminderSnoozedUntil?: Timestamp
}
