import { afterEach, describe, expect, it, vi } from 'vitest'
import { newId } from '~/persistence/ids'
import { migrate, SchemaError } from '~/persistence/migrations'
import { SCHEMA_VERSION, type Meta, type RankingList } from '~/persistence/schema'
import { appStorageSize, createListWriter, listKey, loadData, META_KEY, removeAppKeys, SAVE_DELAY_MS } from '~/persistence/storage'

/** A Storage in memory. `full` makes every write fail like a full localStorage. */
class MemoryStorage implements Storage {
  readonly data = new Map<string, string>()
  full = false
  get length() {
    return this.data.size
  }

  key(index: number) {
    return [...this.data.keys()][index] ?? null
  }

  getItem(key: string) {
    return this.data.get(key) ?? null
  }

  setItem(key: string, value: string) {
    if (this.full) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    this.data.set(key, value)
  }

  removeItem(key: string) {
    this.data.delete(key)
  }

  clear() {
    this.data.clear()
  }
}

const list = (id: string, title = id) => ({
  id, title, createdAt: 1, updatedAt: 1, items: [], order: [], log: [], refine: null, previousRanking: null,
}) as RankingList

function storageWith(meta: object | string | null, lists: RankingList[] = []) {
  const storage = new MemoryStorage()
  if (meta !== null) storage.setItem(META_KEY, typeof meta === 'string' ? meta : JSON.stringify(meta))
  lists.forEach(entry => storage.setItem(listKey(entry.id), JSON.stringify(entry)))
  return storage
}

afterEach(() => {
  vi.useRealTimers()
})

describe('newId', () => {
  it('makes 10-character base-36 IDs that differ', () => {
    const ids = Array.from({ length: 1000 }, () => newId())

    ids.forEach(id => expect(id).toMatch(/^[0-9a-z]{10}$/))
    expect(new Set(ids).size).toBe(1000)
  })

  it('skips bytes that would make some characters more likely', () => {
    const batches = [[255, 252, 0, 1, 2, 3, 4, 5, 6, 7], [8, 9, 10, 11, 12, 13, 14, 15, 16, 17]]
    const random = (bytes: Uint8Array<ArrayBuffer>) => {
      bytes.set(batches.shift()!)
      return bytes
    }

    expect(newId(random)).toBe('0123456789')
  })
})

describe('migrate', () => {
  const steps = { 1: (lists: unknown[]) => lists.map(entry => ({ ...(entry as object), v2: true })), 2: (lists: unknown[]) => lists.map(entry => ({ ...(entry as object), v3: true })) }

  it('leaves current data alone', () => {
    const lists = [{ id: 'a' }]

    expect(migrate(lists, SCHEMA_VERSION)).toBe(lists)
  })

  it('upgrades one version at a time', () => {
    expect(migrate([{ id: 'a' }], 1, steps, 3)).toEqual([{ id: 'a', v2: true, v3: true }])
    expect(migrate([{ id: 'a' }], 2, steps, 3)).toEqual([{ id: 'a', v3: true }])
  })

  it('rejects data from a newer app with a readable message', () => {
    expect(() => migrate([], SCHEMA_VERSION + 1)).toThrow(SchemaError)
    expect(() => migrate([], SCHEMA_VERSION + 1)).toThrow(/newer version of Simply Ranked/)
  })

  it.each([[0], [1.5], ['1'], [undefined]])('rejects the unknown version %s', (version) => {
    expect(() => migrate([], version)).toThrow(expect.objectContaining({ reason: 'unknown' }))
  })

  it('rejects a version it has no way to upgrade', () => {
    expect(() => migrate([], 1, {}, 2)).toThrow(expect.objectContaining({ reason: 'unknown' }))
  })
})

describe('loadData', () => {
  it('starts empty', () => {
    expect(loadData(new MemoryStorage())).toEqual({ meta: { schemaVersion: SCHEMA_VERSION, listIds: [] }, lists: [], unreadable: [] })
  })

  it('reads the meta and every list it names, and reports broken ones', () => {
    const storage = storageWith({ schemaVersion: 1, listIds: ['a', 'b', 'gone'], lastBackupAt: 5 }, [list('a'), list('b')])
    storage.setItem(listKey('b'), '{broken')

    const data = loadData(storage)
    expect(data.meta).toEqual({ schemaVersion: 1, listIds: ['a', 'b', 'gone'], lastBackupAt: 5 })
    expect(data.lists.map(entry => entry.id)).toEqual(['a'])
    expect(data.unreadable).toEqual(['b', 'gone'])
  })

  it('finds the lists by their keys when the meta is lost', () => {
    const storage = storageWith('{broken', [list('a'), list('b')])
    storage.setItem('simply-kanban:board', '{}')

    expect(loadData(storage).lists.map(entry => entry.id).sort()).toEqual(['a', 'b'])
  })

  it('migrates old data and writes it back', () => {
    const storage = storageWith({ schemaVersion: 1, listIds: ['a'] }, [list('a')])

    const data = loadData(storage, { 1: lists => lists.map(entry => ({ ...(entry as object), title: 'migrated' })) }, 2)
    expect(data.lists[0]?.title).toBe('migrated')
    expect(JSON.parse(storage.getItem(listKey('a'))!).title).toBe('migrated')
    expect(JSON.parse(storage.getItem(META_KEY)!).schemaVersion).toBe(2)
  })

  it('refuses data from a newer app', () => {
    expect(() => loadData(storageWith({ schemaVersion: SCHEMA_VERSION + 1, listIds: [] }))).toThrow(SchemaError)
  })
})

describe('createListWriter', () => {
  const meta: Meta = { schemaVersion: 1, listIds: ['a'] }

  it('writes changes after a short pause, several in one go', () => {
    vi.useFakeTimers()
    const storage = new MemoryStorage()
    const writer = createListWriter(storage, () => {})

    writer.save(list('a', 'first'))
    writer.save(list('a', 'second'))
    writer.save(list('b'))
    vi.advanceTimersByTime(SAVE_DELAY_MS - 1)
    expect(storage.length).toBe(0)

    vi.advanceTimersByTime(1)
    expect(JSON.parse(storage.getItem(listKey('a'))!).title).toBe('second')
    expect(storage.getItem(listKey('b'))).not.toBeNull()
  })

  it('writes at once on flush, and the meta right away', () => {
    const storage = new MemoryStorage()
    const writer = createListWriter(storage, () => {})

    writer.saveMeta(meta)
    expect(JSON.parse(storage.getItem(META_KEY)!)).toEqual(meta)

    writer.save(list('a'))
    writer.flush()
    expect(storage.getItem(listKey('a'))).not.toBeNull()
  })

  it('reports a full storage and keeps the list to try again with the next change', () => {
    const storage = new MemoryStorage()
    const report = vi.fn()
    const writer = createListWriter(storage, report)

    storage.full = true
    writer.save(list('a'))
    writer.flush()
    expect(report).toHaveBeenLastCalledWith('quota')
    expect(storage.getItem(listKey('a'))).toBeNull()

    storage.full = false
    writer.save(list('b'))
    writer.flush()
    expect(report).toHaveBeenLastCalledWith(null)
    expect(storage.getItem(listKey('a'))).not.toBeNull()
    expect(storage.getItem(listKey('b'))).not.toBeNull()
  })

  it('reports other failures as unavailable storage', () => {
    const storage = new MemoryStorage()
    storage.setItem = () => {
      throw new Error('SecurityError')
    }
    const report = vi.fn()

    createListWriter(storage, report).saveMeta(meta)
    expect(report).toHaveBeenCalledWith('unavailable')
  })

  it('drops changes still waiting on discard', () => {
    const storage = new MemoryStorage()
    const writer = createListWriter(storage, () => {})

    writer.save(list('a'))
    writer.discard()
    writer.flush()
    expect(storage.length).toBe(0)
  })

  it('removes a list, together with a change still waiting', () => {
    const storage = storageWith(null, [list('a')])
    const writer = createListWriter(storage, () => {})

    writer.save(list('a', 'changed'))
    writer.remove('a')
    writer.flush()
    expect(storage.getItem(listKey('a'))).toBeNull()
  })
})

describe('keys of this app', () => {
  const shared = () => {
    const storage = storageWith({ schemaVersion: 1, listIds: ['a'] }, [list('a')])
    storage.setItem('simply-ranked:settings', '{}')
    storage.setItem('other-game:save', 'x'.repeat(1000))
    return storage
  }

  it('measures only the keys of this app', () => {
    const storage = shared()
    const ours = [...storage.data].filter(([key]) => key.startsWith('simply-ranked:'))

    expect(appStorageSize(storage)).toBe(ours.reduce((sum, [key, value]) => sum + key.length + value.length, 0))
  })

  it('deletes only the keys of this app', () => {
    const storage = shared()

    removeAppKeys(storage)
    expect([...storage.data.keys()]).toEqual(['other-game:save'])
  })
})
