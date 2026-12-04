import type { ItemId, RankingState, Timestamp } from '../../engine'

/** The shape of stored lists (docs/DESIGN.md §5.1). A change needs a migration in migrations.ts. */
export const SCHEMA_VERSION = 1

export type ListId = string

export type ItemImage = { readonly kind: 'url', readonly url: string } | { readonly kind: 'stored', readonly key: string }

export interface Item {
  readonly id: ItemId
  /** Unique within its list, ignoring case. */
  readonly name: string
  readonly description?: string
  readonly image?: ItemImage
  readonly createdAt: Timestamp
}

/** A list as stored under its own localStorage key. The ranking part comes from the engine. */
export interface RankingList extends RankingState {
  readonly id: ListId
  readonly title: string
  readonly description?: string
  readonly createdAt: Timestamp
  readonly updatedAt: Timestamp
  /** In the order they were entered, which is how a new list shows them. */
  readonly items: readonly Item[]
}

/** Everything about the stored lists that isn't one list (docs/DESIGN.md §5.2). */
export interface Meta {
  readonly schemaVersion: number
  readonly listIds: readonly ListId[]
  readonly lastBackupAt?: Timestamp
  /** The first change after the last backup, for the backup reminder. */
  readonly changedSinceBackupAt?: Timestamp
  readonly reminderSnoozedUntil?: Timestamp
}
