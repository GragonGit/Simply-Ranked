import 'fake-indexeddb/auto'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ListInputError, useListsStore } from '~/stores/lists'
import { imageStore } from '~/persistence/images'
import { SCHEMA_VERSION, type RankingList } from '~/persistence/schema'
import { listKey, META_KEY, SAVE_DELAY_MS } from '~/persistence/storage'

let store: ReturnType<typeof useListsStore>

/** A fresh app start: a new store that loads from localStorage. */
function start() {
  setActivePinia(createPinia())
  store = useListsStore()
  return store
}

/** Saves everything and starts the app again, like a reload. */
function reload() {
  store.flush()
  store.$dispose()
  return start()
}

const itemIds = (id: string) => Object.fromEntries(store.lists[id]!.items.map(item => [item.name, item.id]))
const stored = (key: string) => JSON.parse(localStorage.getItem(key)!)

/** Creates a list and answers so that it is fully ranked by name: a > b > c > ... */
function rankedList(names: string[]) {
  const id = store.createList({ title: 'Ranked' }, names.map(name => ({ name })))
  const ids = itemIds(id)
  for (let duel = store.nextDuelOf(id); duel; duel = store.nextDuelOf(id)) {
    const [a, b] = [store.lists[id]!.items.find(item => item.id === duel!.a)!.name, store.lists[id]!.items.find(item => item.id === duel!.b)!.name]
    if (a < b) store.answer(id, duel.a, duel.b)
    else store.answer(id, duel.b, duel.a)
  }
  return { id, ids }
}

function otherTabWrites(key: string, value: unknown) {
  const newValue = value === null ? null : JSON.stringify(value)
  if (newValue === null) localStorage.removeItem(key)
  else localStorage.setItem(key, newValue)
  window.dispatchEvent(new StorageEvent('storage', { key, newValue, storageArea: localStorage }))
}

beforeEach(() => {
  localStorage.clear()
  start()
})

afterEach(() => {
  store.$dispose()
  vi.useRealTimers()
  vi.restoreAllMocks()
  localStorage.clear()
  setActivePinia(useNuxtApp().$pinia)
})

describe('lists store: lists and items', () => {
  it('creates a list with trimmed input, items as entered and a shuffled insertion order', () => {
    const id = store.createList({ title: '  Pasta ', description: ' ' }, [{ name: ' Penne ' }, { name: 'Fusilli', description: 'The spiral one' }, { name: 'Farfalle' }])
    const list = store.lists[id]!

    expect(list).toMatchObject({ id, title: 'Pasta', log: [], refine: null, previousRanking: null })
    expect(list.description).toBeUndefined()
    expect(list.items.map(item => item.name)).toEqual(['Penne', 'Fusilli', 'Farfalle'])
    expect(list.items[1]?.description).toBe('The spiral one')
    expect([...list.order].sort()).toEqual(list.items.map(item => item.id).sort())
    expect(store.analysisOf(id).status).toBe('new')
    expect(store.meta.listIds).toEqual([id])
  })

  it.each([
    ['empty-title', () => store.createList({ title: ' ' }, [{ name: 'a' }])],
    ['empty-name', () => store.createList({ title: 'T' }, [{ name: ' ' }])],
    ['duplicate-name', () => store.createList({ title: 'T' }, [{ name: 'Penne' }, { name: 'penne' }])],
    ['too-many-items', () => store.createList({ title: 'T' }, Array.from({ length: LIMITS.maxItems + 1 }, (_, index) => ({ name: `${index}` })))],
  ])('rejects input with %s', (problem, create) => {
    expect(create).toThrow(expect.objectContaining({ problem }))
    expect(store.meta.listIds).toEqual([])
  })

  it('edits and deletes lists', () => {
    const id = store.createList({ title: 'Pasta', description: 'Shapes' }, [{ name: 'a' }])
    store.updateList(id, { title: 'Noodles' })
    expect(store.lists[id]).toMatchObject({ title: 'Noodles' })
    expect(store.lists[id]?.description).toBeUndefined()

    store.deleteList(id)
    expect(store.lists[id]).toBeUndefined()
    expect(store.meta.listIds).toEqual([])
    expect(localStorage.getItem(listKey(id))).toBeNull()
  })

  it('adds items to a ranked list, which then needs duels for the new ones only', () => {
    const { id } = rankedList(['a', 'b', 'c'])
    const added = store.addItems(id, [{ name: 'd' }])

    expect(added.map(item => item.name)).toEqual(['d'])
    expect(store.analysisOf(id)).toMatchObject({ status: 'in-progress', remainingEstimate: 2 })
    expect(() => store.addItems(id, [{ name: 'A' }])).toThrow(ListInputError)
  })

  it('edits an item and keeps names unique', () => {
    const id = store.createList({ title: 'T' }, [{ name: 'a', description: 'old' }, { name: 'b' }])
    const { a } = itemIds(id)

    store.updateItem(id, a!, { name: 'z', description: null, image: { kind: 'url', url: 'https://example.com/z.png' } })
    expect(store.lists[id]!.items[0]).toEqual(expect.objectContaining({ name: 'z', image: { kind: 'url', url: 'https://example.com/z.png' } }))
    expect(store.lists[id]!.items[0]?.description).toBeUndefined()

    store.updateItem(id, a!, { image: null })
    expect(store.lists[id]!.items[0]?.image).toBeUndefined()
    expect(() => store.updateItem(id, a!, { name: 'B' })).toThrow(ListInputError)
    expect(() => store.updateItem(id, 'nope', { name: 'x' })).toThrow()
  })

  it('deletes an item from a ranked list without unranking it', () => {
    const { id, ids } = rankedList(['a', 'b', 'c', 'd'])
    store.deleteItem(id, ids.b!)

    expect(store.analysisOf(id)).toMatchObject({ status: 'ranked', chain: [ids.a, ids.c, ids.d] })
    expect(store.lists[id]!.items.map(item => item.name)).toEqual(['a', 'c', 'd'])
  })

  it('lists the most recently changed first', () => {
    vi.useFakeTimers({ now: 1000 })
    const older = store.createList({ title: 'Older' }, [{ name: 'a' }])
    vi.setSystemTime(2000)
    const newer = store.createList({ title: 'Newer' }, [{ name: 'a' }])
    expect(store.allLists.map(list => list.id)).toEqual([newer, older])

    vi.setSystemTime(3000)
    store.updateList(older, { title: 'Older, changed' })
    expect(store.allLists.map(list => list.id)).toEqual([older, newer])
  })
})

describe('lists store: duplicating', () => {
  async function listWithImages() {
    const images = await imageStore()
    await images.put({ key: 'photo', blob: new Blob(['x']), type: 'image/webp', width: 1, height: 1, bytes: 1, createdAt: 0 })
    const id = store.createList({ title: 'Original', description: 'Notes' }, [
      { name: 'a', image: { kind: 'stored', key: 'photo' } },
      { name: 'b', image: { kind: 'url', url: 'https://example.com/b.png' } },
      { name: 'c', image: { kind: 'stored', key: 'gone' } },
    ])
    const duel = store.nextDuelOf(id)!
    store.answer(id, duel.a, duel.b)
    return { id, images }
  }

  it('copies a list with its progress, and its stored images to new keys', async () => {
    const { id, images } = await listWithImages()
    const copy = await store.duplicateList(id, { title: 'Copy', withProgress: true })
    const [a, b, c] = store.lists[copy]!.items

    expect(store.lists[copy]).toMatchObject({ title: 'Copy', description: 'Notes', order: store.lists[id]!.order, log: store.lists[id]!.log })
    expect(a?.image).toEqual({ kind: 'stored', key: expect.not.stringMatching(/^photo$/) })
    expect(await images.get((a!.image as { key: string }).key)).toBeDefined()
    expect(b?.image).toEqual({ kind: 'url', url: 'https://example.com/b.png' })
    expect(c?.image).toBeUndefined()
    expect(store.meta.listIds).toEqual([id, copy])
  })

  it('copies a list fresh, without its answers', async () => {
    const { id } = await listWithImages()
    const copy = await store.duplicateList(id, { title: 'Fresh', withProgress: false })

    expect(store.lists[copy]).toMatchObject({ log: [], refine: null, previousRanking: null })
    expect(store.analysisOf(copy).status).toBe('new')
  })

  it('knows which stored images are still in use', async () => {
    const { id } = await listWithImages()

    expect([...store.referencedImageKeys].sort()).toEqual(['gone', 'photo'])
    store.deleteList(id)
    expect(store.referencedImageKeys.size).toBe(0)
  })
})

describe('lists store: duels', () => {
  it('records answers and skips, and takes them back', () => {
    const id = store.createList({ title: 'T' }, [{ name: 'a' }, { name: 'b' }, { name: 'c' }])
    const first = store.nextDuelOf(id)!

    store.skip(id, first.a, first.b)
    expect(store.lists[id]!.log.map(entry => entry.kind)).toEqual(['skip'])
    expect(store.answer(id, first.a, first.b)).toEqual({ ok: true })
    expect(store.analysisOf(id).status).toBe('in-progress')

    expect(store.undo(id)?.kind).toBe('answer')
    expect(store.undo(id)?.kind).toBe('skip')
    expect(store.undo(id)).toBeNull()
    expect(store.analysisOf(id).status).toBe('new')
  })

  it('does not store an answer that contradicts earlier ones, and reports the cycle', () => {
    const { id, ids } = rankedList(['a', 'b', 'c'])
    const before = store.lists[id]

    const check = store.answer(id, ids.c!, ids.a!, 'refine')
    expect(check.ok).toBe(false)
    if (!check.ok) expect(check.cycle[0]).toMatchObject({ winner: ids.c, loser: ids.a, answers: [] })
    expect(store.lists[id]).toBe(before)
  })

  it('flips, drops and deletes answers', () => {
    const id = store.createList({ title: 'T' }, [{ name: 'a' }, { name: 'b' }, { name: 'c' }])
    const { a, b, c } = itemIds(id)
    store.answer(id, a!, b!)
    store.answer(id, b!, c!)
    store.answer(id, a!, c!)
    const [ab, bc, ac] = store.lists[id]!.log.map(entry => entry.id)

    // c > a contradicts a > b > c, so the flip is refused and nothing changes.
    const before = store.lists[id]
    expect(store.flipAnswer(id, ac!).ok).toBe(false)
    expect(store.lists[id]).toBe(before)

    store.dropAnswers(id, [ab!])
    store.deleteAnswer(id, bc!)
    expect(store.lists[id]!.log.map(entry => entry.id)).toEqual([ac])

    expect(store.flipAnswer(id, ac!).ok).toBe(true)
    expect(store.lists[id]!.log[0]).toMatchObject({ winner: c, loser: a })
  })

  it('starts over, keeping the ranked order to compare with later', () => {
    const { id, ids } = rankedList(['x', 'y'])

    store.startOver(id)
    expect(store.lists[id]).toMatchObject({ log: [], previousRanking: { order: [ids.x, ids.y] } })
    expect(store.analysisOf(id).status).toBe('new')

    store.clearPreviousRanking(id)
    expect(store.lists[id]!.previousRanking).toBeNull()
  })

  it('remembers what Refine asked, for answers and for skips', () => {
    const { id } = rankedList(['a', 'b', 'c', 'd'])
    store.startRefine(id)

    const duel = store.nextRefineDuelOf(id)!
    expect(duel.kind).toBe('refine')
    store.answer(id, duel.a, duel.b, 'refine')
    const next = store.nextRefineDuelOf(id)
    if (next) store.skip(id, next.a, next.b, 'refine')

    expect(store.lists[id]!.refine!.asked).toHaveLength(next ? 2 : 1)
    expect(store.lists[id]!.log.filter(entry => entry.kind === 'skip')).toEqual([])
    expect(store.assessmentOf(id)?.strength).toBeGreaterThan(0)

    store.endRefine(id)
    expect(store.lists[id]!.refine).toBeNull()
  })

  it('computes the engine results once per revision', () => {
    const id = store.createList({ title: 'T' }, [{ name: 'a' }, { name: 'b' }])
    const first = store.analysisOf(id)

    expect(store.analysisOf(id)).toBe(first)
    const duel = store.nextDuelOf(id)!
    store.answer(id, duel.a, duel.b)
    expect(store.analysisOf(id)).not.toBe(first)
  })
})

describe('lists store: storage', () => {
  it('keeps everything across a reload', () => {
    const { id } = rankedList(['a', 'b', 'c', 'd'])
    store.startRefine(id)
    const other = store.createList({ title: 'Other', description: 'Notes' }, [{ name: 'x' }, { name: 'y' }])
    const duel = store.nextDuelOf(other)!
    store.skip(other, duel.a, duel.b)
    const before = { lists: store.lists, meta: store.meta }

    reload()
    expect(store.lists).toEqual(before.lists)
    expect(store.meta).toEqual(before.meta)
    expect(store.analysisOf(id).status).toBe('ranked')
  })

  it('writes a changed list after a short pause, or right away when the page is hidden', () => {
    vi.useFakeTimers()
    const id = store.createList({ title: 'T' }, [{ name: 'a' }, { name: 'b' }])
    expect(stored(META_KEY).listIds).toEqual([id])
    expect(localStorage.getItem(listKey(id))).toBeNull()

    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect(stored(listKey(id)).title).toBe('T')

    store.updateList(id, { title: 'Changed' })
    window.dispatchEvent(new Event('pagehide'))
    expect(stored(listKey(id)).title).toBe('Changed')
  })

  it('keeps working from memory when the storage is full, and saves once there is room', () => {
    const id = store.createList({ title: 'T' }, [{ name: 'a' }, { name: 'b' }])
    store.flush()
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    })

    store.updateList(id, { title: 'Changed' })
    store.flush()
    expect(store.writeProblem).toBe('quota')
    expect(store.lists[id]?.title).toBe('Changed')

    setItem.mockRestore()
    store.updateList(id, { title: 'Changed again' })
    store.flush()
    expect(store.writeProblem).toBeNull()
    expect(stored(listKey(id)).title).toBe('Changed again')
  })

  it('snoozes the backup reminder', () => {
    store.createList({ title: 'T' }, [{ name: 'a' }])

    store.snoozeBackupReminder(1234)
    expect(reload().meta.reminderSnoozedUntil).toBe(1234)
  })

  it('deletes all data, settings included, but leaves other sites alone', () => {
    const id = store.createList({ title: 'T' }, [{ name: 'a' }])
    store.flush()
    store.updateList(id, { title: 'Not saved yet' })
    localStorage.setItem('simply-ranked:settings', '{"colorMode":"light"}')
    localStorage.setItem('other-game:save', '1')

    store.deleteAllData()
    store.flush()

    expect(store.allLists).toEqual([])
    expect(Object.keys(localStorage)).toEqual(['other-game:save'])
    expect(reload().allLists).toEqual([])
  })

  it('reports lists it could not read and shows the rest', () => {
    const id = store.createList({ title: 'T' }, [{ name: 'a' }])
    store.flush()
    localStorage.setItem(listKey(id), '{broken')

    reload()
    expect(store.unreadable).toEqual([id])
    expect(store.allLists).toEqual([])
  })

  it('never writes over data from a newer app version', () => {
    const newer = JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1, listIds: ['x'] })
    localStorage.setItem(META_KEY, newer)

    reload()
    expect(store.loadError?.reason).toBe('newer')
    expect(() => store.createList({ title: 'T' }, [{ name: 'a' }])).toThrow(/newer version/)
    expect(localStorage.getItem(META_KEY)).toBe(newer)
  })
})

describe('lists store: other tabs', () => {
  const fromOtherTab = (id: string, title: string): RankingList => ({
    id, title, createdAt: 1, updatedAt: 1, items: [], order: [], log: [], refine: null, previousRanking: null,
  })

  it('shows a list created in another tab, and its changes', () => {
    const mine = store.createList({ title: 'Mine' }, [{ name: 'a' }])
    otherTabWrites(META_KEY, { ...store.meta, listIds: [mine, 'theirs'] })
    otherTabWrites(listKey('theirs'), fromOtherTab('theirs', 'Theirs'))
    expect(store.allLists.map(list => list.title).sort()).toEqual(['Mine', 'Theirs'])

    otherTabWrites(listKey('theirs'), { ...fromOtherTab('theirs', 'Renamed'), updatedAt: 2 })
    expect(store.lists.theirs?.title).toBe('Renamed')
  })

  it('reads a list the other tab saved before its meta', () => {
    localStorage.setItem(listKey('theirs'), JSON.stringify(fromOtherTab('theirs', 'Theirs')))
    otherTabWrites(META_KEY, { schemaVersion: SCHEMA_VERSION, listIds: ['theirs'] })

    expect(store.allLists.map(list => list.title)).toEqual(['Theirs'])
  })

  it('drops a list another tab deleted', () => {
    const id = store.createList({ title: 'T' }, [{ name: 'a' }])
    store.flush()
    otherTabWrites(listKey(id), null)
    otherTabWrites(META_KEY, { ...store.meta, listIds: [] })

    expect(store.lists[id]).toBeUndefined()
    expect(store.allLists).toEqual([])
  })

  it('reloads everything when another tab clears the storage, and ignores other storage', () => {
    store.createList({ title: 'T' }, [{ name: 'a' }])
    localStorage.clear()
    window.dispatchEvent(new StorageEvent('storage', { key: null, storageArea: localStorage }))
    expect(store.allLists).toEqual([])

    window.dispatchEvent(new StorageEvent('storage', { key: META_KEY, newValue: '{}', storageArea: sessionStorage }))
    otherTabWrites(META_KEY, null)
    expect(store.meta.listIds).toEqual([])
  })

  it('stops writing when another tab saved data from a newer app version', () => {
    otherTabWrites(META_KEY, { schemaVersion: SCHEMA_VERSION + 1, listIds: [] })

    expect(store.loadError?.reason).toBe('newer')
  })
})
