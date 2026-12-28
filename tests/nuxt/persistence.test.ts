import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createListStorage, listKey, META_KEY, type ListStorageOptions, type WriteFailure } from '~/persistence/lists'
import { NewerSchemaError, SCHEMA_VERSION } from '~/persistence/migrations'
import type { RankingList } from '~/persistence/schema'

/** localStorage in memory that throws QuotaExceededError like a browser once it holds more than `limit` characters. */
function memoryStorage(limit = Infinity) {
  const data = new Map<string, string>()
  const size = () => [...data].reduce((sum, [key, value]) => sum + key.length + value.length, 0)
  const storage = {
    data,
    limit,
    get length() {
      return data.size
    },
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => {
      const before = data.get(key)
      data.set(key, value)
      if (size() > storage.limit) {
        if (before === undefined) data.delete(key)
        else data.set(key, before)
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
      }
    }),
    removeItem: (key: string) => void data.delete(key),
    clear: () => data.clear(),
  }
  return storage
}

const list = (id: string, changes: Partial<RankingList> = {}): RankingList => ({
  id,
  title: `List ${id}`,
  description: 'Dinner ideas',
  createdAt: 1,
  updatedAt: 2,
  items: [
    { id: 'pizza00001', name: 'Pizza', createdAt: 1, image: { kind: 'url', url: 'https://example.com/pizza.webp', position: { x: 50, y: 20 } } },
    { id: 'sushi00001', name: 'Sushi', description: 'Fresh', createdAt: 1, image: { kind: 'stored', key: 'image00001', position: { x: 50, y: 20 } } },
    { id: 'tacos00001', name: 'Tacos', createdAt: 1 },
  ],
  order: ['sushi00001', 'pizza00001', 'tacos00001'],
  log: [
    { kind: 'answer', id: 'entry00001', winner: 'sushi00001', loser: 'pizza00001', source: 'duel', at: 3 },
    { kind: 'skip', id: 'entry00002', a: 'tacos00001', b: 'sushi00001', at: 4 },
  ],
  refine: { startedAt: 5, asked: [['sushi00001', 'pizza00001']] },
  previousRanking: { rankedAt: 6, order: ['pizza00001', 'sushi00001', 'tacos00001'] },
  ...changes,
})

const stored = (storage: ReturnType<typeof memoryStorage>, key: string) => JSON.parse(storage.data.get(key) ?? 'null')

let opened: ReturnType<typeof createListStorage>[] = []
const open = (options: ListStorageOptions) => {
  const lists = createListStorage(options)
  opened.push(lists)
  return lists
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  opened.forEach(lists => lists.dispose())
  opened = []
  vi.useRealTimers()
})

describe('the list storage', () => {
  it('loads saved lists back exactly as they were', () => {
    const storage = memoryStorage()
    const lists = open({ storage })
    lists.load()
    lists.save(list('first00001'))
    lists.save(list('second0001', { description: undefined, refine: null, previousRanking: null }))
    lists.flush()

    const loaded = open({ storage }).load()

    expect(loaded.available).toBe(true)
    expect(loaded.meta).toEqual({ schemaVersion: SCHEMA_VERSION })
    expect(loaded.skipped).toEqual([])
    expect(loaded.lists).toEqual([list('first00001'), list('second0001', { description: undefined, refine: null, previousRanking: null })])
  })

  it('keeps each list under its own prefixed key, with the schema version', () => {
    const storage = memoryStorage()
    const lists = open({ storage })
    lists.load()
    lists.save(list('first00001'))
    lists.flush()

    expect([...storage.data.keys()]).toEqual(['simply-ranked:list:first00001', 'simply-ranked:meta'])
    expect(stored(storage, listKey('first00001'))).toEqual({ schemaVersion: SCHEMA_VERSION, ...list('first00001') })
    expect(stored(storage, META_KEY)).toEqual({ schemaVersion: SCHEMA_VERSION })
  })

  it('writes changes together, at most 150 ms after the first one', () => {
    const storage = memoryStorage()
    const lists = open({ storage })
    lists.load()

    lists.save(list('first00001', { title: 'Old' }))
    vi.advanceTimersByTime(100)
    lists.save(list('first00001', { title: 'New' }))
    lists.save(list('second0001'))
    vi.advanceTimersByTime(49)
    expect(storage.setItem).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(storage.setItem).toHaveBeenCalledTimes(3)
    expect(stored(storage, listKey('first00001')).title).toBe('New')
  })

  it('writes right away when the page is hidden or closed', () => {
    const storage = memoryStorage()
    const lists = open({ storage })
    lists.load()

    lists.save(list('first00001'))
    window.dispatchEvent(new Event('pagehide'))
    expect(storage.data.has(listKey('first00001'))).toBe(true)

    lists.save(list('second0001'))
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    vi.restoreAllMocks()
    expect(storage.data.has(listKey('second0001'))).toBe(true)
  })

  it('removes a deleted list, even with a change still waiting', () => {
    const storage = memoryStorage()
    const lists = open({ storage })
    lists.load()
    lists.save(list('first00001'))
    lists.flush()

    lists.save(list('first00001', { title: 'Changed' }))
    lists.remove('first00001')
    lists.flush()

    expect(storage.data.has(listKey('first00001'))).toBe(false)
    expect(open({ storage }).load().lists).toEqual([])
  })

  it('keeps backup dates in meta', () => {
    const storage = memoryStorage()
    const lists = open({ storage })
    lists.load()
    lists.updateMeta({ lastBackupAt: 7 })
    lists.flush()

    expect(open({ storage }).load().meta).toEqual({ schemaVersion: SCHEMA_VERSION, lastBackupAt: 7 })
  })

  it('removes a meta field set to undefined', () => {
    const storage = memoryStorage()
    const lists = open({ storage })
    lists.load()
    lists.updateMeta({ lastBackupAt: 7, changedSinceBackupAt: 5 })
    expect(lists.updateMeta({ changedSinceBackupAt: undefined })).toEqual({ schemaVersion: SCHEMA_VERSION, lastBackupAt: 7, changedSinceBackupAt: undefined })
    lists.flush()

    expect(open({ storage }).load().meta).toEqual({ schemaVersion: SCHEMA_VERSION, lastBackupAt: 7 })
  })

  it('reloads meta another tab saved, unless its own change is still waiting', () => {
    const storage = memoryStorage()
    const mine = open({ storage })
    mine.load()
    const theirs = open({ storage })
    theirs.load()

    theirs.updateMeta({ lastBackupAt: 7 })
    theirs.flush()
    expect(mine.reloadMeta()).toEqual({ schemaVersion: SCHEMA_VERSION, lastBackupAt: 7 })

    mine.updateMeta({ reminderSnoozedUntil: 9 })
    theirs.updateMeta({ lastBackupAt: 8 })
    theirs.flush()
    expect(mine.reloadMeta()).toEqual({ schemaVersion: SCHEMA_VERSION, lastBackupAt: 7, reminderSnoozedUntil: 9 })
  })

  it('keeps its own meta when another tab saved one of a newer version', () => {
    const storage = memoryStorage()
    const lists = open({ storage })
    lists.load()
    lists.updateMeta({ lastBackupAt: 7 })
    lists.flush()

    storage.data.set(META_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1, lastBackupAt: 8 }))
    expect(lists.reloadMeta()).toEqual({ schemaVersion: SCHEMA_VERSION, lastBackupAt: 7 })
  })

  it('starts from empty meta again once another tab cleared the storage', () => {
    const storage = memoryStorage()
    const lists = open({ storage })
    lists.load()
    lists.updateMeta({ lastBackupAt: 7 })
    lists.flush()

    storage.clear()
    expect(lists.load().meta).toEqual({ schemaVersion: SCHEMA_VERSION })
  })

  it('starts from empty meta again once another tab deleted all data', () => {
    const storage = memoryStorage()
    const lists = open({ storage })
    lists.load()
    lists.updateMeta({ lastBackupAt: 7 })
    lists.flush()

    storage.data.delete(META_KEY)
    expect(lists.reloadMeta()).toEqual({ schemaVersion: SCHEMA_VERSION })
    lists.save(list('first00001'))
    lists.flush()
    expect(stored(storage, META_KEY)).toEqual({ schemaVersion: SCHEMA_VERSION })
  })

  it('ignores and keeps the keys of the settings and of other sites on the same origin', () => {
    const storage = memoryStorage()
    storage.data.set('simply-ranked:settings', '{"colorMode":"light"}')
    storage.data.set('other-app:list:first00001', 'not ours')
    const lists = open({ storage })

    expect(lists.load()).toMatchObject({ lists: [], skipped: [] })

    lists.save(list('first00001'))
    lists.flush()
    expect(storage.data.get('simply-ranked:settings')).toBe('{"colorMode":"light"}')
    expect(storage.data.get('other-app:list:first00001')).toBe('not ours')
  })

  it('skips lists it cannot read and never changes them', () => {
    const storage = memoryStorage()
    const unreadable = {
      'simply-ranked:list:broken0001': '{"schemaVersion":1,',
      'simply-ranked:list:noversion1': JSON.stringify(list('noversion1')),
      'simply-ranked:list:noitems001': JSON.stringify({ schemaVersion: SCHEMA_VERSION, ...list('noitems001'), items: undefined }),
      'simply-ranked:list:otherid001': JSON.stringify({ schemaVersion: SCHEMA_VERSION, ...list('first00001') }),
      'simply-ranked:list:future0001': JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1, ...list('future0001') }),
    }
    Object.entries(unreadable).forEach(([key, value]) => storage.data.set(key, value))
    const lists = open({ storage })

    expect(lists.load()).toMatchObject({
      lists: [],
      skipped: [
        { key: 'simply-ranked:list:broken0001', reason: 'damaged' },
        { key: 'simply-ranked:list:noversion1', reason: 'damaged' },
        { key: 'simply-ranked:list:noitems001', reason: 'damaged' },
        { key: 'simply-ranked:list:otherid001', reason: 'damaged' },
        { key: 'simply-ranked:list:future0001', reason: 'newer' },
      ],
    })

    lists.save(list('second0001'))
    lists.flush()
    Object.entries(unreadable).forEach(([key, value]) => expect(storage.data.get(key)).toBe(value))
  })

  it('refuses to load anything a newer version of the app has saved', () => {
    const storage = memoryStorage()
    storage.data.set(META_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1 }))

    expect(() => open({ storage }).load()).toThrow(NewerSchemaError)
  })

  it('migrates older lists when loading and saves them right back', () => {
    const storage = memoryStorage()
    storage.data.set(META_KEY, '{"schemaVersion":1}')
    storage.data.set(listKey('first00001'), JSON.stringify({ schemaVersion: 1, ...list('first00001') }))
    const schema = { version: 2, migrations: { 1: (old: Record<string, unknown>) => ({ ...old, title: 'Migrated' }) } }

    const loaded = open({ storage, schema }).load()

    expect(loaded.lists).toEqual([list('first00001', { title: 'Migrated' })])
    expect(stored(storage, listKey('first00001'))).toMatchObject({ schemaVersion: 2, title: 'Migrated' })
    expect(stored(storage, META_KEY)).toEqual({ schemaVersion: 2 })
  })

  it('reads a single list again, as after another tab changed it', () => {
    const storage = memoryStorage()
    const schema = { version: 2, migrations: { 1: (old: Record<string, unknown>) => ({ ...old, title: 'Migrated' }) } }
    const lists = open({ storage, schema })
    lists.load()

    expect(lists.read('first00001')).toBe('missing')
    storage.data.set(listKey('first00001'), '{"schemaVersion":2,')
    expect(lists.read('first00001')).toBe('damaged')
    storage.data.set(listKey('first00001'), JSON.stringify({ schemaVersion: 3, ...list('first00001') }))
    expect(lists.read('first00001')).toBe('newer')

    storage.data.set(listKey('first00001'), JSON.stringify({ schemaVersion: 1, ...list('first00001') }))
    expect(lists.read('first00001')).toEqual(list('first00001', { title: 'Migrated' }))
    expect(lists.isPending('first00001')).toBe(true)
    lists.flush()
    expect(lists.isPending('first00001')).toBe(false)
    expect(stored(storage, listKey('first00001'))).toMatchObject({ schemaVersion: 2, title: 'Migrated' })
  })

  it('treats a list whose migration fails as damaged', () => {
    const storage = memoryStorage()
    storage.data.set(listKey('first00001'), JSON.stringify({ schemaVersion: 1, ...list('first00001') }))
    const schema = { version: 2, migrations: {} }

    expect(open({ storage, schema }).load().skipped).toEqual([{ key: listKey('first00001'), reason: 'damaged', title: 'List first00001' }])
  })

  it('reports a full storage and tries again with the next write', () => {
    const storage = memoryStorage(1000)
    const failures: WriteFailure[] = []
    const lists = open({ storage, onWriteError: failure => failures.push(failure) })
    lists.load()

    lists.save(list('first00001', { title: 'x'.repeat(1000) }))
    lists.flush()
    expect(failures).toContainEqual({ key: listKey('first00001'), full: true })
    expect(storage.data.has(listKey('first00001'))).toBe(false)

    storage.limit = Infinity
    lists.save(list('second0001'))
    lists.flush()
    expect(open({ storage }).load().lists.map(({ id }) => id)).toEqual(['first00001', 'second0001'])
  })

  it('writes a failed change once deleting another list has made room, and says so', () => {
    const storage = memoryStorage()
    const onSaved = vi.fn()
    const lists = open({ storage, onSaved })
    lists.load()
    lists.save(list('first00001', { description: 'x'.repeat(1000) }))
    lists.flush()
    storage.limit = 2000

    onSaved.mockClear()
    lists.save(list('second0001', { description: 'x'.repeat(1000) }))
    lists.flush()
    expect(onSaved).not.toHaveBeenCalled()

    lists.remove('first00001')
    lists.flush()
    expect(onSaved).toHaveBeenCalledOnce()
    expect(open({ storage }).load().lists.map(({ id }) => id)).toEqual(['second0001'])
  })

  it('reports other write errors as not full', () => {
    const storage = memoryStorage()
    storage.setItem.mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError')
    })
    const failures: WriteFailure[] = []
    const lists = open({ storage, onWriteError: failure => failures.push(failure) })
    lists.load()

    lists.save(list('first00001'))
    lists.flush()
    expect(failures).toContainEqual({ key: listKey('first00001'), full: false })
  })

  it('works on without storage, keeping changes only in the tab', () => {
    const onWriteError = vi.fn()
    const lists = open({ storage: null, onWriteError })

    expect(lists.load()).toEqual({ available: false, meta: { schemaVersion: SCHEMA_VERSION }, lists: [], skipped: [] })
    lists.save(list('first00001'))
    lists.flush()
    expect(onWriteError).not.toHaveBeenCalled()
  })

  it('uses localStorage by default', () => {
    const lists = open({})
    lists.load()
    lists.save(list('first00001'))
    lists.flush()

    expect(JSON.parse(localStorage.getItem(listKey('first00001'))!)).toMatchObject({ schemaVersion: SCHEMA_VERSION, id: 'first00001' })
    localStorage.removeItem(listKey('first00001'))
    localStorage.removeItem(META_KEY)
  })
})
