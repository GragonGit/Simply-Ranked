import { isSchemaVersion, migrateList, migrations as allMigrations, NewerSchemaError, SCHEMA_VERSION, type Migration } from './migrations'
import type { ListId, Meta, RankingList } from './schema'
import { isStorageFull } from '../utils/storageFull'

// All gragongit.github.io projects share one origin and its localStorage, so every key is prefixed
// (docs/DESIGN.md §5.2). Each list has its own key, so a change writes only that list.
const PREFIX = 'simply-ranked:'
export const META_KEY = `${PREFIX}meta`
const LIST_PREFIX = `${PREFIX}list:`
export const listKey = (id: ListId) => LIST_PREFIX + id

export interface WriteFailure {
  readonly key: string
  /** The storage is full, rather than blocked. */
  readonly full: boolean
}

export interface SkippedList {
  readonly key: string
  /** `newer`: saved by a newer version of the app. Either way the key is left as it is. */
  readonly reason: 'damaged' | 'newer'
  /** If it can still be read. */
  readonly title?: string
}

export interface LoadedLists {
  /** False when the browser blocks storage. Changes then only last until the tab closes. */
  readonly available: boolean
  readonly meta: Meta
  readonly lists: RankingList[]
  readonly skipped: SkippedList[]
}

export interface ListStorageOptions {
  /** localStorage by default, or null if the browser blocks it. */
  storage?: Storage | null
  /** How long changes are collected before they are written together, in ms. */
  delay?: number
  /** A write failed. It is tried again with the next one. */
  onWriteError?: (failure: WriteFailure) => void
  /** Everything that was waiting is written. */
  onSaved?: () => void
  /** Only for testing migrations. */
  schema?: { version: number, migrations: Readonly<Record<number, Migration>> }
}

export type ListStorage = ReturnType<typeof createListStorage>

/**
 * Loads and saves lists and `meta` in localStorage (docs/DESIGN.md §5.3). Writes are collected and
 * written at most `delay` ms after the first change, and right away when the page is hidden. Every
 * stored value carries its schema version, so each list migrates on its own (§5.4).
 */
export function createListStorage(options: ListStorageOptions = {}) {
  const storage = options.storage === undefined ? localStorageIfAvailable() : options.storage
  const { delay = 150, onWriteError, onSaved } = options
  const { version, migrations } = options.schema ?? { version: SCHEMA_VERSION, migrations: allMigrations }

  let meta: Meta = { schemaVersion: version }
  let metaSaved = false
  /** By key: what to write, or null to remove the key. */
  const pending = new Map<string, object | null>()
  let timer: ReturnType<typeof setTimeout> | undefined

  /** Throws a NewerSchemaError if a newer version of the app has saved its data here. */
  function load(): LoadedLists {
    if (!storage) return { available: false, meta, lists: [], skipped: [] }

    const storedMeta = readMeta()
    if (storedMeta && storedMeta.schemaVersion > version) throw new NewerSchemaError(storedMeta.schemaVersion)
    metaSaved = storedMeta?.schemaVersion === version
    meta = { ...storedMeta, schemaVersion: version }

    const lists: RankingList[] = []
    const skipped: SkippedList[] = []
    for (const key of keysStartingWith(LIST_PREFIX, storage)) {
      const list = readKey(key)
      if (typeof list === 'object') lists.push(list)
      else if (list !== 'missing') skipped.push(skippedList(key, list))
    }

    flush()
    return { available: true, meta, lists, skipped }
  }

  /**
   * `meta` as stored now, after another tab changed it. A change of this tab's that is still waiting wins,
   * like for lists (docs/DESIGN.md §5.5). So does this tab's own `meta` if the stored one is from a newer version.
   */
  function reloadMeta(): Meta {
    const stored = readMeta()
    if (!pending.has(META_KEY) && (!stored || stored.schemaVersion <= version)) {
      metaSaved = stored?.schemaVersion === version
      meta = { ...stored, schemaVersion: version }
    }
    return meta
  }

  function readMeta() {
    const stored = readJson(storage?.getItem(META_KEY) ?? null)
    return isRecord(stored) && isSchemaVersion(stored.schemaVersion) ? stored as Record<string, unknown> & Meta : null
  }

  /** The list as stored now, e.g. after another tab changed it. Older ones are migrated and saved back. */
  function read(id: ListId): RankingList | SkippedList['reason'] | 'missing' {
    return readKey(listKey(id))
  }

  function skippedList(key: string, reason: SkippedList['reason']): SkippedList {
    const stored = readJson(storage?.getItem(key) ?? null)
    return isRecord(stored) && typeof stored.title === 'string' ? { key, reason, title: stored.title } : { key, reason }
  }

  function readKey(key: string): RankingList | SkippedList['reason'] | 'missing' {
    const raw = storage?.getItem(key) ?? null
    if (raw === null) return 'missing'
    const stored = readJson(raw)
    if (!isRecord(stored) || !isSchemaVersion(stored.schemaVersion)) return 'damaged'
    if (stored.schemaVersion > version) return 'newer'

    const { schemaVersion, ...data } = stored
    let list: Record<string, unknown>
    try {
      list = migrateList(data, schemaVersion, migrations, version)
    }
    catch {
      return 'damaged'
    }
    if (!isList(list, key)) return 'damaged'
    if (schemaVersion < version) queue(key, list)
    return list
  }

  /** Whether a change to the list is still waiting to be written. */
  function isPending(id: ListId) {
    return pending.has(listKey(id))
  }

  function save(list: RankingList) {
    queue(listKey(list.id), list)
  }

  function remove(id: ListId) {
    queue(listKey(id), null)
  }

  /** Returns `meta` with the changes. An `undefined` value removes the field. */
  function updateMeta(changes: Partial<Omit<Meta, 'schemaVersion'>>): Meta {
    meta = { ...meta, ...changes }
    queue(META_KEY, meta)
    return meta
  }

  function queue(key: string, value: object | null) {
    pending.set(key, value)
    if (!metaSaved) pending.set(META_KEY, meta)
    timer ??= setTimeout(flush, delay)
  }

  /** Writes everything that is waiting now. */
  function flush() {
    clearTimeout(timer)
    timer = undefined
    // Removed lists go first, so the space they free is there for the rest.
    const removalsFirst = [...pending].sort(([, a], [, b]) => Number(a !== null) - Number(b !== null))
    for (const [key, value] of removalsFirst) {
      try {
        if (value === null) storage?.removeItem(key)
        else storage?.setItem(key, JSON.stringify({ schemaVersion: version, ...value }))
        pending.delete(key)
        if (key === META_KEY) metaSaved = true
      }
      catch (error) {
        onWriteError?.({ key, full: isStorageFull(error) })
      }
    }
    if (pending.size === 0) onSaved?.()
  }

  // Mobile browsers often close a hidden tab without `pagehide`, so `visibilitychange` covers that.
  const flushWhenHidden = () => {
    if (document.visibilityState === 'hidden') flush()
  }
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', flushWhenHidden)

  /** Writes what is waiting and stops listening to the page. */
  function dispose() {
    flush()
    window.removeEventListener('pagehide', flush)
    document.removeEventListener('visibilitychange', flushWhenHidden)
  }

  return { load, read, skippedList, reloadMeta, isPending, save, remove, updateMeta, flush, dispose }
}

/** The ID of the list stored under `key`, or null for any other key. */
export const listIdOf = (key: string): ListId | null => (key.startsWith(LIST_PREFIX) ? key.slice(LIST_PREFIX.length) : null)

/** In bytes, including lists that can't be opened. */
export function storedListsSize(): number {
  const storage = localStorageIfAvailable()
  if (!storage) return 0
  return new Blob(keysStartingWith(LIST_PREFIX, storage).flatMap(key => [key, storage.getItem(key) ?? ''])).size
}

/** Removes every key of the app, its settings too. */
export function clearStorage() {
  const storage = localStorageIfAvailable()
  if (!storage) return
  for (const key of keysStartingWith(PREFIX, storage)) storage.removeItem(key)
}

function localStorageIfAvailable(): Storage | null {
  try {
    // Throws when the browser blocks storage for this site.
    return window.localStorage
  }
  catch {
    return null
  }
}

function keysStartingWith(prefix: string, storage: Storage): string[] {
  const keys: string[] = []
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index)
    if (key?.startsWith(prefix)) keys.push(key)
  }
  return keys
}

function readJson(raw: string | null): unknown {
  try {
    return raw === null ? null : JSON.parse(raw)
  }
  catch {
    return null
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Enough of a list's shape that the app can open it. */
const isList = (value: Record<string, unknown>, key: string): value is Record<string, unknown> & RankingList =>
  typeof value.id === 'string'
  && listKey(value.id) === key
  && typeof value.title === 'string'
  && Array.isArray(value.items)
  && Array.isArray(value.order)
  && Array.isArray(value.log)
