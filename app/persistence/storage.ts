import { migrate, migrations } from './migrations'
import { SCHEMA_VERSION, type ListId, type Meta, type RankingList } from './schema'

// The lists in localStorage (docs/DESIGN.md §5.2). Every key carries the prefix, because all
// gragongit.github.io sites share one origin and its storage.
export const KEY_PREFIX = 'simply-ranked:'
export const META_KEY = 'simply-ranked:meta'
export const LIST_KEY_PREFIX = 'simply-ranked:list:'
export const listKey = (id: ListId) => `${LIST_KEY_PREFIX}${id}`

/** Changes in quick succession, like answering duels, end up in one write. */
export const SAVE_DELAY_MS = 150

/** `quota`: the storage is full. `unavailable`: writing failed for another reason, e.g. blocked storage. */
export type WriteProblem = 'quota' | 'unavailable'

export const emptyMeta = (): Meta => ({ schemaVersion: SCHEMA_VERSION, listIds: [] })

export function parseJson(text: string | null): unknown {
  if (text === null) return null
  try {
    return JSON.parse(text)
  }
  catch {
    return null
  }
}

export interface LoadedData {
  readonly meta: Meta
  readonly lists: readonly RankingList[]
  /** Lists named in the meta whose key is missing or broken. They are left out. */
  readonly unreadable: readonly ListId[]
}

/**
 * Reads every list, migrated to the current schema; migrated data is written back. Throws a SchemaError
 * for data from a newer app version, which must then not be written over.
 */
export function loadData(storage: Storage, steps = migrations, target = SCHEMA_VERSION): LoadedData {
  const stored = readMeta(storage)
  const found = stored.listIds.map(id => ({ id, list: parseJson(storage.getItem(listKey(id))) }))
  const readable = found.filter(({ list }) => list !== null)
  const lists = migrate(readable.map(({ list }) => list), stored.schemaVersion, steps, target) as RankingList[]
  const meta: Meta = { ...stored, schemaVersion: target }

  if (stored.schemaVersion < target) {
    lists.forEach(list => storage.setItem(listKey(list.id), JSON.stringify(list)))
    storage.setItem(META_KEY, JSON.stringify(meta))
  }

  return { meta, lists, unreadable: found.filter(({ list }) => list === null).map(({ id }) => id) }
}

/**
 * The stored meta. Without a readable one, the lists are found by their keys instead, so a lost meta
 * never hides lists (they can only be from this schema, as nothing older exists yet).
 */
function readMeta(storage: Storage): Meta {
  const stored = parseJson(storage.getItem(META_KEY)) as Partial<Meta> | null
  if (stored && Array.isArray(stored.listIds)) return stored as Meta

  const listIds = Array.from({ length: storage.length }, (_, index) => storage.key(index))
    .filter((key): key is string => key?.startsWith(LIST_KEY_PREFIX) ?? false)
    .map(key => key.slice(LIST_KEY_PREFIX.length))
  return { ...emptyMeta(), ...stored, listIds }
}

const appKeys = (storage: Storage) => Array.from({ length: storage.length }, (_, index) => storage.key(index))
  .filter((key): key is string => key?.startsWith(KEY_PREFIX) ?? false)

/**
 * Roughly how much of the storage quota the app's keys take up. Browsers count characters, and allow
 * about 5 million per site. The other gragongit.github.io sites share that quota.
 */
export function appStorageSize(storage: Storage): number {
  return appKeys(storage).reduce((sum, key) => sum + key.length + (storage.getItem(key)?.length ?? 0), 0)
}

/** Deletes every key of this app, settings included. Keys of other sites on the origin stay. */
export function removeAppKeys(storage: Storage) {
  appKeys(storage).forEach(key => storage.removeItem(key))
}

export interface ListWriter {
  /** Saves the list after a short pause, together with others changed meanwhile. */
  save: (list: RankingList) => void
  saveMeta: (meta: Meta) => void
  remove: (id: ListId) => void
  /** Writes everything pending right away, e.g. when the page is hidden. */
  flush: () => void
  /** Drops everything pending without writing it. */
  discard: () => void
}

const isQuotaError = (error: unknown) =>
  error instanceof DOMException && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')

/**
 * Writes lists and meta. Each write reports its outcome to `report` (null when it worked) instead of
 * throwing, so the app keeps working from memory. A list that failed to save stays pending and is
 * tried again with the next change.
 */
export function createListWriter(storage: Storage, report: (problem: WriteProblem | null) => void, delay = SAVE_DELAY_MS): ListWriter {
  const pending = new Map<ListId, RankingList>()
  let timer: ReturnType<typeof setTimeout> | undefined

  const write = (key: string, value: unknown) => {
    try {
      storage.setItem(key, JSON.stringify(value))
      report(null)
      return true
    }
    catch (error) {
      report(isQuotaError(error) ? 'quota' : 'unavailable')
      return false
    }
  }

  const flush = () => {
    clearTimeout(timer)
    timer = undefined
    for (const [id, list] of pending) {
      if (!write(listKey(id), list)) return
      pending.delete(id)
    }
  }

  return {
    save(list) {
      pending.set(list.id, list)
      clearTimeout(timer)
      timer = setTimeout(flush, delay)
    },
    saveMeta(meta) {
      write(META_KEY, meta)
    },
    remove(id) {
      pending.delete(id)
      try {
        storage.removeItem(listKey(id))
      }
      catch {
        report('unavailable')
      }
    },
    flush,
    discard() {
      clearTimeout(timer)
      timer = undefined
      pending.clear()
    },
  }
}
