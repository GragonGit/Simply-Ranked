import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { computed } from 'vue'
import { copyImages, deleteImages, deleteImagesExcept, removeOrphans } from '~/persistence/images'
import { listKey, META_KEY } from '~/persistence/lists'
import type { LogEntry, RankingList } from '~/persistence/schema'
import { SCHEMA_VERSION } from '~/persistence/migrations'

// The test browser has no IndexedDB. Copies get the key "copy-<key>", and "missing000" has no image to copy.
vi.mock('~/persistence/images', () => ({
  copyImages: vi.fn(async (keys: string[]) => new Map(keys.filter(key => key !== 'missing000').map(key => [key, `copy-${key}`]))),
  deleteImages: vi.fn(async () => {}),
  deleteImagesExcept: vi.fn(async () => {}),
  removeOrphans: vi.fn(async () => 0),
}))

type ListsStore = ReturnType<typeof useListsStore>

let tabs: ListsStore[] = []

/** A fresh store, as in a newly opened tab. Every tab shares the one localStorage. */
function openTab(): ListsStore {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useListsStore(pinia)
  tabs.push(store)
  return store
}

/** Writes every waiting change in every tab, as when the page is closed. */
const saveNow = () => window.dispatchEvent(new Event('pagehide'))
/** How another tab's write to `key` reaches this one. `null`: it cleared the storage. */
const notify = (key: string | null) => window.dispatchEvent(new StorageEvent('storage', { key }))
/** Writes a list as another tab would. */
const storeRaw = (list: RankingList, schemaVersion = SCHEMA_VERSION) => localStorage.setItem(listKey(list.id), JSON.stringify({ schemaVersion, ...list }))

function ourKeys() {
  const keys: string[] = []
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index)!
    if (key.startsWith('simply-ranked:list:') || key === META_KEY) keys.push(key)
  }
  return keys
}

afterEach(() => {
  tabs.forEach(store => store.$dispose())
  tabs = []
  ourKeys().forEach(key => localStorage.removeItem(key))
  setActivePinia(useNuxtApp().$pinia)
  vi.restoreAllMocks()
})

const seasons = {
  title: 'Seasons',
  description: 'Which one is best?',
  items: [{ name: 'Spring' }, { name: 'Summer', description: 'Warm' }, { name: 'Autumn' }, { name: 'Winter' }],
}
const best = ['Summer', 'Spring', 'Autumn', 'Winter']

const idOf = (list: RankingList, name: string) => list.items.find(item => item.name === name)!.id
const namesOf = (store: ListsStore, id: string, ids: readonly string[]) =>
  ids.map(itemId => store.list(id)!.items.find(item => item.id === itemId)!.name)

/** Answers every duel as someone who likes `order` best first. */
function rank(store: ListsStore, id: string, order = best) {
  for (let duel = store.nextDuel(id); duel; duel = store.nextDuel(id)) {
    const [a, b] = namesOf(store, id, [duel.a, duel.b])
    const [winner, loser] = order.indexOf(a!) < order.indexOf(b!) ? [duel.a, duel.b] : [duel.b, duel.a]
    expect(store.answer(id, winner, loser)).toEqual({ ok: true })
  }
}

describe('the lists store', () => {
  it('creates a list with its items ready to rank', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1000)
    const store = openTab()

    const list = store.createList(seasons)

    expect(list).toMatchObject({ title: 'Seasons', description: 'Which one is best?', createdAt: 1000, updatedAt: 1000, log: [], refine: null, previousRanking: null })
    expect(list.items).toEqual([
      { id: expect.stringMatching(/^[0-9a-z]{10}$/), name: 'Spring', createdAt: 1000 },
      { id: expect.stringMatching(/^[0-9a-z]{10}$/), name: 'Summer', description: 'Warm', createdAt: 1000 },
      { id: expect.stringMatching(/^[0-9a-z]{10}$/), name: 'Autumn', createdAt: 1000 },
      { id: expect.stringMatching(/^[0-9a-z]{10}$/), name: 'Winter', createdAt: 1000 },
    ])
    expect(list.order.toSorted()).toEqual(list.items.map(item => item.id).toSorted())
    expect(store.lists).toEqual([list])
    expect(store.analysis(list.id).status).toBe('new')
    expect(store.createList({ title: 'Empty', description: '', items: [] })).not.toHaveProperty('description')
  })

  it('ranks a list duel by duel, and a reload keeps everything', () => {
    const store = openTab()
    const { id } = store.createList(seasons)

    rank(store, id)

    expect(store.analysis(id)).toMatchObject({ status: 'ranked', progress: 1 })
    expect(namesOf(store, id, store.analysis(id).chain)).toEqual(best)
    expect(store.nextDuel(id)).toBeNull()

    saveNow()
    const reloaded = openTab()
    expect(reloaded.list(id)).toEqual(store.list(id))
    expect(reloaded.analysis(id).chain).toEqual(store.analysis(id).chain)
  })

  it('works out each version of a list once, and follows every change', () => {
    const store = openTab()
    const { id } = store.createList(seasons)
    const status = computed(() => store.analysis(id).status)
    const first = store.analysis(id)

    expect(store.analysis(id)).toBe(first)
    expect(status.value).toBe('new')

    const duel = store.nextDuel(id)!
    store.answer(id, duel.a, duel.b)
    expect(store.analysis(id)).not.toBe(first)
    expect(status.value).toBe('in-progress')
  })

  it('saves no answer that contradicts the earlier ones', () => {
    const store = openTab()
    const list = store.createList(seasons)
    const [spring, summer, autumn] = ['Spring', 'Summer', 'Autumn'].map(name => idOf(list, name)) as [string, string, string]
    store.answer(list.id, spring, summer)
    store.answer(list.id, summer, autumn)

    const check = store.answer(list.id, autumn, spring)

    expect(check).toMatchObject({ ok: false, cycle: [{ winner: autumn, loser: spring }, { winner: spring }, { winner: summer }] })
    expect(store.list(list.id)!.log).toHaveLength(2)
    expect(() => store.answer(list.id, spring, 'unknown')).toThrow()
  })

  it('takes back skips and answers, newest first', () => {
    const store = openTab()
    const list = store.createList(seasons)
    const [spring, summer, autumn] = ['Spring', 'Summer', 'Autumn'].map(name => idOf(list, name)) as [string, string, string]
    store.skip(list.id, spring, summer)
    store.answer(list.id, spring, autumn)

    expect(store.undo(list.id)).toMatchObject({ kind: 'answer', winner: spring, loser: autumn, source: 'duel', at: expect.any(Number) })
    expect(store.undo(list.id)).toMatchObject({ kind: 'skip', a: spring, b: summer })
    expect(store.undo(list.id)).toBeNull()
    expect(store.list(list.id)!.log).toEqual([])
    expect(() => store.skip(list.id, spring, spring)).toThrow()
    expect(() => store.skip(list.id, spring, 'unknown')).toThrow()
  })

  it('flips and deletes answers from the history, unless that makes a contradiction', () => {
    const store = openTab()
    const list = store.createList(seasons)
    const [spring, summer, autumn] = ['Spring', 'Summer', 'Autumn'].map(name => idOf(list, name)) as [string, string, string]
    store.answer(list.id, spring, summer)
    store.answer(list.id, summer, autumn)
    store.answer(list.id, spring, autumn)
    const [first, , third] = store.list(list.id)!.log

    expect(store.flipAnswer(list.id, third!.id)).toMatchObject({ ok: false })
    expect(store.list(list.id)!.log[2]).toEqual(third)

    expect(store.flipAnswer(list.id, first!.id)).toMatchObject({ ok: true })
    expect(store.list(list.id)!.log[0]).toEqual({ ...first, winner: summer, loser: spring })

    store.deleteAnswer(list.id, third!.id)
    expect(store.list(list.id)!.log.map(entry => entry.id)).not.toContain(third!.id)
  })

  it('drops answers together with a flip, and only once that leaves no contradiction', () => {
    const store = openTab()
    const list = store.createList(seasons)
    const [spring, summer, autumn, winter] = ['Spring', 'Summer', 'Autumn', 'Winter'].map(name => idOf(list, name)) as [string, string, string, string]
    // Besides the direct answer that gets flipped, Spring beats Winter by way of Summer and of Autumn.
    store.answer(list.id, spring, summer)
    store.answer(list.id, summer, winter)
    store.answer(list.id, spring, autumn)
    store.answer(list.id, autumn, winter)
    store.answer(list.id, spring, winter)
    const log = store.list(list.id)!.log
    const [viaSummer, , viaAutumn, , direct] = log as [LogEntry, LogEntry, LogEntry, LogEntry, LogEntry]

    expect(store.checkFlip(list.id, direct.id, [viaSummer.id])).toMatchObject({ ok: false })
    expect(store.flipAnswer(list.id, direct.id, [viaSummer.id])).toMatchObject({ ok: false })
    expect(store.list(list.id)!.log).toBe(log)

    expect(store.checkFlip(list.id, direct.id, [viaSummer.id, viaAutumn.id])).toEqual({ ok: true })
    expect(store.list(list.id)!.log).toBe(log)
    expect(store.flipAnswer(list.id, direct.id, [viaSummer.id, viaAutumn.id])).toMatchObject({ ok: true })
    expect(store.list(list.id)!.log.map(entry => entry.id)).toEqual([log[1]!.id, log[3]!.id, direct.id])
    expect(store.list(list.id)!.log[2]).toMatchObject({ winner: winter, loser: spring })
  })

  it('replaces answers with fresh ones, stamped with the time, and only when they leave no contradiction', () => {
    const store = openTab()
    const list = store.createList(seasons)
    const [spring, summer, autumn] = ['Spring', 'Summer', 'Autumn'].map(name => idOf(list, name)) as [string, string, string]
    store.answer(list.id, spring, summer)
    store.answer(list.id, summer, autumn)
    const log = store.list(list.id)!.log
    const [first, second] = log as [LogEntry, LogEntry]
    const fresh = (winner: string, loser: string) => ({ kind: 'answer', id: `${winner}>${loser}`, winner, loser, source: 'duel' } as const)
    const skip = { kind: 'skip', id: 'skip', a: spring, b: summer } as const

    expect(store.checkReplacement(list.id, [first.id], [fresh(autumn, summer)])).toMatchObject({ ok: false })
    expect(store.replaceAnswers(list.id, [first.id], [fresh(autumn, summer)])).toMatchObject({ ok: false })
    expect(store.list(list.id)!.log).toBe(log)

    expect(store.checkReplacement(list.id, [first.id, second.id], [skip, fresh(autumn, summer)])).toEqual({ ok: true })
    expect(store.list(list.id)!.log).toBe(log)
    const now = vi.spyOn(Date, 'now').mockReturnValue(42)
    expect(store.replaceAnswers(list.id, [first.id, second.id], [skip, fresh(autumn, summer)])).toMatchObject({ ok: true })
    now.mockRestore()
    expect(store.list(list.id)!.log).toEqual([{ ...skip, at: 42 }, { ...fresh(autumn, summer), at: 42 }])
  })

  it('runs a Refine session that asks each pair once, and keeps it over a reload', () => {
    vi.spyOn(Date, 'now').mockReturnValue(5000)
    const store = openTab()
    const list = store.createList(seasons)
    const [spring, summer, autumn, winter] = ['Spring', 'Summer', 'Autumn', 'Winter'].map(name => idOf(list, name)) as [string, string, string, string]
    store.answer(list.id, summer, spring)
    store.answer(list.id, spring, autumn)
    store.answer(list.id, autumn, winter)
    const next = () => {
      const duel = store.nextRefineDuel(list.id)
      return duel && namesOf(store, list.id, [duel.a, duel.b])
    }

    store.startRefine(list.id)
    expect(store.list(list.id)!.refine).toEqual({ startedAt: 5000, asked: [] })
    expect(next()).toEqual(['Summer', 'Winter'])
    expect(store.refineDuelsLeft(list.id)).toBe(3)

    store.replaceAnswers(list.id, [], [{ kind: 'answer', id: 'refine0001', winner: summer, loser: winter, source: 'refine' }])
    store.markAsked(list.id, summer, winter)
    expect(next()).toEqual(['Summer', 'Autumn'])
    store.skip(list.id, summer, autumn)
    store.markAsked(list.id, summer, autumn)
    expect(next()).toEqual(['Spring', 'Winter'])
    expect(store.refineDuelsLeft(list.id)).toBe(1)

    saveNow()
    const reloaded = openTab()
    expect(reloaded.list(list.id)!.refine).toEqual({ startedAt: 5000, asked: [[summer, winter], [summer, autumn]] })

    // Undo takes back the skip, so its pair comes back. A new session brings back every skipped pair.
    reloaded.undo(list.id)
    expect(reloaded.list(list.id)!.refine!.asked).toEqual([[summer, winter]])
    expect(reloaded.refineDuelsLeft(list.id)).toBe(2)
    reloaded.markAsked(list.id, spring, winter)
    expect(reloaded.refineDuelsLeft(list.id)).toBe(1)
    reloaded.startRefine(list.id)
    expect(reloaded.refineDuelsLeft(list.id)).toBe(2)
  })

  it('starts a Refine session with the first pair it asks, if none runs', () => {
    vi.spyOn(Date, 'now').mockReturnValue(6000)
    const store = openTab()
    const list = store.createList(seasons)
    const [spring, summer] = ['Spring', 'Summer'].map(name => idOf(list, name)) as [string, string]

    store.markAsked(list.id, spring, summer)

    expect(store.list(list.id)!.refine).toEqual({ startedAt: 6000, asked: [[spring, summer]] })
    expect(store.nextRefineDuel(list.id)).toBeNull()
    expect(store.refineDuelsLeft(list.id)).toBe(0)
  })

  it('adds items to a ranked list, which then only needs duels for them', () => {
    const store = openTab()
    const { id } = store.createList(seasons)
    rank(store, id)
    const before = store.list(id)!.order

    store.addItems(id, [{ name: 'Monsoon', description: 'Rainy' }])

    const after = store.list(id)!
    expect(after.items.at(-1)).toMatchObject({ name: 'Monsoon', description: 'Rainy' })
    expect(after.order).toEqual([...before, idOf(after, 'Monsoon')])
    expect(store.analysis(id).status).toBe('in-progress')
    expect(store.analysis(id).unplaced.map(item => item.id)).toEqual([idOf(after, 'Monsoon')])
  })

  it('edits lists and items without touching the ranking', () => {
    const store = openTab()
    const { id } = store.createList(seasons)
    rank(store, id)
    const chain = store.analysis(id).chain
    vi.spyOn(Date, 'now').mockReturnValue(5000)

    store.updateList(id, { title: 'Jahreszeiten', description: undefined })
    store.updateItem(id, idOf(store.list(id)!, 'Summer'), { name: 'Sommer', image: { kind: 'url', url: 'https://example.com/summer.webp', position: CENTERED } })

    expect(store.list(id)).toMatchObject({ title: 'Jahreszeiten', description: undefined, updatedAt: 5000 })
    expect(store.list(id)!.items[1]).toMatchObject({ name: 'Sommer', description: 'Warm', image: { kind: 'url' } })
    expect(store.analysis(id).chain).toEqual(chain)
  })

  it('deletes an item so that a ranked list stays ranked', () => {
    const store = openTab()
    const { id } = store.createList(seasons)
    rank(store, id)

    for (const name of ['Spring', 'Autumn']) store.deleteItem(id, idOf(store.list(id)!, name))

    const list = store.list(id)!
    expect(store.analysis(id).status).toBe('ranked')
    expect(namesOf(store, id, store.analysis(id).chain)).toEqual(['Summer', 'Winter'])
    expect(list.items.map(item => item.name)).toEqual(['Summer', 'Winter'])
    expect(list.order).toHaveLength(2)
    for (const entry of list.log) {
      expect(entry).toMatchObject({ id: expect.stringMatching(/^[0-9a-z]{10}$/), at: expect.any(Number) })
    }
  })

  it('deletes an item from a list in progress as if it never existed', () => {
    const store = openTab()
    const list = store.createList(seasons)
    const [spring, summer, autumn] = ['Spring', 'Summer', 'Autumn'].map(name => idOf(list, name)) as [string, string, string]
    store.answer(list.id, spring, summer)
    store.skip(list.id, summer, autumn)
    saveNow()
    storeRaw({ ...store.list(list.id)!, refine: { startedAt: 1, asked: [[spring, summer], [spring, autumn]] } })
    notify(listKey(list.id))

    store.deleteItem(list.id, summer)

    expect(store.list(list.id)).toMatchObject({ log: [], refine: { asked: [[spring, autumn]] } })
    expect(store.analysis(list.id).status).toBe('new')
  })

  it('starts over, keeping a ranked order to compare against', () => {
    const store = openTab()
    const { id } = store.createList(seasons)
    rank(store, id)
    const chain = store.analysis(id).chain
    vi.spyOn(Date, 'now').mockReturnValue(7000)

    store.startOver(id)
    expect(store.list(id)).toMatchObject({ log: [], refine: null, previousRanking: { rankedAt: 7000, order: chain } })
    expect(store.analysis(id).status).toBe('new')

    store.startOver(id)
    expect(store.list(id)!.previousRanking).toEqual({ rankedAt: 7000, order: chain })
  })

  it('clears the comparison', () => {
    const store = openTab()
    const { id } = store.createList(seasons)
    rank(store, id)
    store.startOver(id)
    rank(store, id)

    store.clearComparison(id)
    expect(store.list(id)!.previousRanking).toBeNull()
    expect(store.analysis(id).status).toBe('ranked')
  })

  it('asks the browser to keep its storage when the first list is created', async () => {
    const persist = vi.fn(async () => true)
    const persisted = vi.fn(async () => false)
    // The test browser has no navigator.storage.
    Object.defineProperty(navigator, 'storage', { value: { persist, persisted }, configurable: true })
    try {
      const store = openTab()

      store.createList(seasons)
      await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(1))
      store.createList(seasons)
      await new Promise(resolve => setTimeout(resolve, 0))

      expect(persisted).toHaveBeenCalledTimes(1)
      expect(persist).toHaveBeenCalledTimes(1)
    }
    finally {
      Reflect.deleteProperty(navigator, 'storage')
    }
  })

  it('duplicates a list with its progress, or fresh', async () => {
    vi.mocked(copyImages).mockClear()
    const store = openTab()
    const { id } = store.createList(seasons)
    rank(store, id)
    store.startOver(id)
    rank(store, id, [...best].reverse())
    const original = store.list(id)!
    vi.spyOn(Date, 'now').mockReturnValue(9000)

    const kept = await store.duplicateList(id, { title: 'Kept', withProgress: true })
    const fresh = await store.duplicateList(id, { title: 'Fresh', withProgress: false })

    expect(kept).toEqual({ ...original, id: kept.id, title: 'Kept', createdAt: 9000, updatedAt: 9000 })
    expect(kept.id).not.toBe(id)
    expect(store.analysis(kept.id).chain).toEqual(store.analysis(id).chain)
    expect(fresh).toMatchObject({ title: 'Fresh', items: original.items, log: [], refine: null, previousRanking: null })
    expect(fresh.order.toSorted()).toEqual(original.order.toSorted())
    expect(store.analysis(fresh.id).status).toBe('new')
    expect(store.list(id)).toBe(original)
    expect(copyImages).not.toHaveBeenCalled()

    saveNow()
    expect(openTab().list(kept.id)).toEqual(kept)
  })

  it('gives a copy its own copies of the stored images', async () => {
    vi.mocked(copyImages).mockClear()
    const store = openTab()
    const list = store.createList(seasons)
    const [spring, summer, autumn] = ['Spring', 'Summer', 'Autumn'].map(name => idOf(list, name)) as [string, string, string]
    store.updateItem(list.id, spring, { image: { kind: 'stored', key: 'image00001', position: { x: 50, y: 20 } } })
    store.updateItem(list.id, summer, { image: { kind: 'url', url: 'https://example.com/summer.webp', position: { x: 50, y: 20 } } })
    store.updateItem(list.id, autumn, { image: { kind: 'stored', key: 'missing000', position: { x: 50, y: 20 } } })

    const copy = await store.duplicateList(list.id, { title: 'Copy', withProgress: false })

    expect(copyImages).toHaveBeenCalledWith(['image00001', 'missing000'])
    expect(copy.items.map(item => item.image)).toEqual([
      { kind: 'stored', key: 'copy-image00001', position: { x: 50, y: 20 } },
      { kind: 'url', url: 'https://example.com/summer.webp', position: { x: 50, y: 20 } },
      undefined,
      undefined,
    ])
    expect(store.list(list.id)!.items[0]!.image).toEqual({ kind: 'stored', key: 'image00001', position: { x: 50, y: 20 } })
  })

  it('deletes a stored image once nothing refers to it', () => {
    vi.mocked(deleteImages).mockClear()
    const store = openTab()
    const list = store.createList(seasons)
    const [spring, summer, autumn] = ['Spring', 'Summer', 'Autumn'].map(name => idOf(list, name)) as [string, string, string]
    store.updateItem(list.id, spring, { image: { kind: 'stored', key: 'image00001', position: CENTERED } })
    store.updateItem(list.id, summer, { image: { kind: 'stored', key: 'image00002', position: CENTERED } })
    store.updateItem(list.id, autumn, { image: { kind: 'url', url: 'https://example.com/autumn.webp', position: CENTERED } })
    expect(deleteImages).not.toHaveBeenCalled()

    store.updateItem(list.id, spring, { name: 'Early spring' })
    store.updateItem(list.id, spring, { image: { kind: 'stored', key: 'image00001', position: CENTERED } })
    store.updateItem(list.id, autumn, { image: undefined })
    expect(deleteImages).not.toHaveBeenCalled()

    store.updateItem(list.id, spring, { image: { kind: 'stored', key: 'image00003', position: CENTERED } })
    expect(deleteImages).toHaveBeenLastCalledWith(['image00001'])
    store.updateItem(list.id, spring, { image: undefined })
    expect(deleteImages).toHaveBeenLastCalledWith(['image00003'])
    store.deleteItem(list.id, summer)
    expect(deleteImages).toHaveBeenLastCalledWith(['image00002'])
    expect(deleteImages).toHaveBeenCalledTimes(3)
  })

  it('deletes the stored images of a deleted list', () => {
    vi.mocked(deleteImages).mockClear()
    const store = openTab()
    const list = store.createList(seasons)
    store.updateItem(list.id, idOf(list, 'Spring'), { image: { kind: 'stored', key: 'image00001', position: CENTERED } })
    store.updateItem(list.id, idOf(list, 'Summer'), { image: { kind: 'url', url: 'https://example.com/summer.webp', position: CENTERED } })
    store.updateItem(list.id, idOf(list, 'Winter'), { image: { kind: 'stored', key: 'image00002', position: CENTERED } })

    store.deleteList(list.id)

    expect(deleteImages).toHaveBeenCalledExactlyOnceWith(['image00001', 'image00002'])
  })

  it('leaves the images alone when another tab deletes a list', () => {
    const store = openTab()
    const list = store.createList(seasons)
    store.updateItem(list.id, idOf(list, 'Spring'), { image: { kind: 'stored', key: 'image00001', position: CENTERED } })
    saveNow()
    vi.mocked(deleteImages).mockClear()

    localStorage.removeItem(listKey(list.id))
    notify(listKey(list.id))

    expect(store.list(list.id)).toBeUndefined()
    expect(deleteImages).not.toHaveBeenCalled()
  })

  it('deletes lists for good', () => {
    const store = openTab()
    const { id } = store.createList(seasons)
    saveNow()

    store.deleteList(id)
    saveNow()

    expect(store.lists).toEqual([])
    expect(localStorage.getItem(listKey(id))).toBeNull()
    expect(openTab().lists).toEqual([])
  })

  it('lists the most recently changed first', () => {
    const now = vi.spyOn(Date, 'now')
    const store = openTab()
    now.mockReturnValue(1)
    const older = store.createList({ ...seasons, title: 'Older' })
    now.mockReturnValue(2)
    store.createList({ ...seasons, title: 'Newer' })
    expect(store.lists.map(list => list.title)).toEqual(['Newer', 'Older'])

    now.mockReturnValue(3)
    store.updateList(older.id, { description: 'Changed' })
    expect(store.lists.map(list => list.title)).toEqual(['Older', 'Newer'])
  })
})

describe('the lists store across tabs', () => {
  it('shows a list as soon as another tab creates it', () => {
    const [first, second] = [openTab(), openTab()]

    const { id } = first.createList(seasons)
    saveNow()
    notify(listKey(id))

    expect(second.list(id)).toEqual(first.list(id))
  })

  it('follows answers and deletions from another tab', () => {
    const [first, second] = [openTab(), openTab()]
    const { id } = first.createList(seasons)
    saveNow()
    notify(listKey(id))

    rank(first, id)
    saveNow()
    notify(listKey(id))
    expect(second.analysis(id).status).toBe('ranked')

    first.deleteList(id)
    saveNow()
    notify(listKey(id))
    expect(second.list(id)).toBeUndefined()
  })

  it('keeps its own change when another tab wrote the same list just before', () => {
    const store = openTab()
    const list = store.createList(seasons)
    saveNow()

    store.updateList(list.id, { title: 'Ours' })
    storeRaw({ ...list, title: 'Theirs' })
    notify(listKey(list.id))
    expect(store.list(list.id)!.title).toBe('Ours')

    saveNow()
    expect(openTab().list(list.id)!.title).toBe('Ours')
  })

  it('reloads everything when another tab clears the storage', () => {
    const store = openTab()
    const { id } = store.createList(seasons)
    saveNow()

    localStorage.removeItem(listKey(id))
    notify(null)

    expect(store.lists).toEqual([])
  })

  it('sets aside a list that a newer version of the app saved, and takes it back once it can read it', () => {
    const store = openTab()
    const list = store.createList(seasons)
    saveNow()

    storeRaw(list, SCHEMA_VERSION + 1)
    notify(listKey(list.id))
    expect(store.list(list.id)).toBeUndefined()
    expect(store.skipped).toEqual([{ key: listKey(list.id), reason: 'newer', title: 'Seasons' }])

    storeRaw(list)
    notify(listKey(list.id))
    expect(store.list(list.id)).toEqual(list)
    expect(store.skipped).toEqual([])
  })
})

describe('the lists store replacing everything', () => {
  const restored = (id: string, key: string): RankingList => ({
    id,
    title: 'Restored',
    createdAt: 1,
    updatedAt: 2,
    items: [{ id: 'item000001', name: 'Spring', image: { kind: 'stored', key, position: CENTERED }, createdAt: 1 }, { id: 'item000002', name: 'Summer', createdAt: 1 }],
    order: ['item000001', 'item000002'],
    log: [],
    refine: null,
    previousRanking: null,
  })

  it('leaves exactly the restored lists and the images they use', async () => {
    localStorage.setItem(listKey('broken0001'), 'not a list')
    const store = openTab()
    const kept = store.createList(seasons)
    store.createList({ ...seasons, title: 'Gone' })
    expect(store.skipped).toHaveLength(1)

    await store.replaceAll([restored('restored01', 'image00001'), restored(kept.id, 'image00002')])

    expect(store.lists.map(list => list.id).toSorted()).toEqual([kept.id, 'restored01'].toSorted())
    expect(store.list(kept.id)).toEqual(restored(kept.id, 'image00002'))
    expect(store.skipped).toEqual([])
    expect(ourKeys().toSorted()).toEqual([listKey(kept.id), listKey('restored01'), META_KEY].toSorted())
    expect(deleteImagesExcept).toHaveBeenCalledExactlyOnceWith(new Set(['image00001', 'image00002']))
  })

  it('leaves the images alone while it can\'t save', async () => {
    localStorage.setItem(META_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1 }))
    const store = openTab()

    await store.replaceAll([restored('restored01', 'image00001')])

    expect(store.lists.map(list => list.id)).toEqual(['restored01'])
    expect(deleteImagesExcept).not.toHaveBeenCalled()
  })
})

describe('the lists store deleting all data', () => {
  it('measures the saved lists, changes still waiting and unreadable ones included', () => {
    const store = openTab()
    expect(store.storedSize()).toBe(0)

    const { id } = store.createList({ title: 'Käse', items: [] })
    const size = store.storedSize()
    // "ä" takes two bytes.
    expect(size).toBe(listKey(id).length + localStorage.getItem(listKey(id))!.length + 1)

    localStorage.setItem(listKey('broken0001'), 'not a list')
    expect(store.storedSize()).toBe(size + listKey('broken0001').length + 'not a list'.length)
  })

  it('leaves no key and no image, not even from changes still waiting', async () => {
    localStorage.setItem(listKey('broken0001'), 'not a list')
    const store = openTab()
    store.createList(seasons)

    await store.deleteAll()
    saveNow()

    expect(store.lists).toEqual([])
    expect(store.skipped).toEqual([])
    expect(store.meta).toEqual({ schemaVersion: SCHEMA_VERSION })
    expect(ourKeys()).toEqual([])
    expect(deleteImagesExcept).toHaveBeenLastCalledWith(new Set())
  })

  it('saves again after deleting data from a newer version of the app', async () => {
    localStorage.setItem(META_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1 }))
    const store = openTab()
    expect(store.problem).toBe('newer')

    await store.deleteAll()
    expect(store.problem).toBeNull()

    const { id } = store.createList(seasons)
    saveNow()
    expect(ourKeys().toSorted()).toEqual([listKey(id), META_KEY])
  })
})

describe('the lists store and lists that can\'t be opened', () => {
  it('deletes the damaged ones and leaves those from a newer version', () => {
    localStorage.setItem(listKey('broken0001'), 'not a list')
    localStorage.setItem(listKey('future0001'), JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1 }))
    const store = openTab()

    store.deleteDamaged()
    saveNow()

    expect(store.skipped).toEqual([{ key: listKey('future0001'), reason: 'newer' }])
    expect(ourKeys()).not.toContain(listKey('broken0001'))
    expect(ourKeys()).toContain(listKey('future0001'))
  })

  it('forgets the damaged one once the list is imported again', () => {
    localStorage.setItem(listKey('broken0001'), 'not a list')
    const store = openTab()
    const list = { ...store.createList(seasons), id: 'broken0001' }

    store.importList(list)

    expect(store.skipped).toEqual([])
    expect(store.list('broken0001')).toEqual(list)
  })

  it('removes unused images only while it can see every list', async () => {
    vi.mocked(removeOrphans).mockClear()
    const store = openTab()
    store.createList({ title: 'Seasons', items: [{ name: 'Spring', image: { kind: 'stored', key: 'image00001', position: CENTERED } }, { name: 'Summer' }] })
    await store.removeUnusedImages()
    expect(removeOrphans).toHaveBeenCalledExactlyOnceWith(new Set(['image00001']))

    localStorage.setItem(listKey('broken0001'), 'not a list')
    await openTab().removeUnusedImages()
    localStorage.setItem(META_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1 }))
    await openTab().removeUnusedImages()
    expect(removeOrphans).toHaveBeenCalledOnce()
  })
})

describe('the lists store when saving fails', () => {
  it('never writes over data from a newer version of the app', () => {
    localStorage.setItem(META_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1 }))
    localStorage.setItem(listKey('future0001'), JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1, id: 'future0001' }))
    const store = openTab()

    expect(store.problem).toBe('newer')
    expect(store.lists).toEqual([])

    store.createList(seasons)
    saveNow()
    notify(listKey('future0001'))
    expect(ourKeys().toSorted()).toEqual([listKey('future0001'), META_KEY])
    expect(localStorage.getItem(META_KEY)).toBe(JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1 }))
  })

  it('remembers a write that failed', () => {
    const store = openTab()
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    })
    // vi.restoreAllMocks() leaves this stub on happy-dom's localStorage, and every later write would fail.
    onTestFinished(() => setItem.mockRestore())

    store.createList(seasons)
    saveNow()

    expect(store.writeFailure).toMatchObject({ full: true })
  })

  it('keeps working in the tab when the browser blocks storage', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Access denied', 'SecurityError')
    })
    const store = openTab()
    vi.restoreAllMocks()

    expect(store.problem).toBe('unavailable')
    const { id } = store.createList(seasons)
    saveNow()
    expect(store.list(id)).toBeDefined()
    expect(localStorage.getItem(listKey(id))).toBeNull()
  })
})

describe('the lists store and backups', () => {
  const savedMeta = () => JSON.parse(localStorage.getItem(META_KEY)!)

  it('doesn\'t count upgrading old data as a change', () => {
    const image = { kind: 'url', url: 'https://example.com/spring.webp' }
    const list = { id: 'old0000001', title: 'Old', createdAt: 1, updatedAt: 2, log: [], refine: null, previousRanking: null, items: [{ id: 'item000001', name: 'Spring', image, createdAt: 1 }], order: ['item000001'] }
    localStorage.setItem(META_KEY, '{"schemaVersion":1,"lastBackupAt":7}')
    localStorage.setItem(listKey('old0000001'), JSON.stringify({ schemaVersion: 1, ...list }))

    const store = openTab()

    expect(store.list('old0000001')!.items[0]!.image).toEqual({ ...image, position: CENTERED })
    expect(store.list('old0000001')!.updatedAt).toBe(list.updatedAt)
    expect(JSON.parse(localStorage.getItem(listKey('old0000001'))!)).toMatchObject({ schemaVersion: SCHEMA_VERSION, items: [{ image: { position: CENTERED } }] })
    expect(savedMeta()).toEqual({ schemaVersion: SCHEMA_VERSION, lastBackupAt: 7 })
  })

  it('notes the first change since the last backup, and a backup clears it', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1000)
    const store = openTab()
    const { id } = store.createList(seasons)
    expect(store.meta.changedSinceBackupAt).toBe(1000)

    now.mockReturnValue(2000)
    store.updateList(id, { title: 'Weather' })
    expect(store.meta.changedSinceBackupAt).toBe(1000)

    store.recordBackup(3000)
    expect(store.meta).toEqual({ schemaVersion: SCHEMA_VERSION, lastBackupAt: 3000 })

    now.mockReturnValue(4000)
    store.deleteList(id)
    saveNow()
    expect(savedMeta()).toEqual({ schemaVersion: SCHEMA_VERSION, lastBackupAt: 3000, changedSinceBackupAt: 4000 })
  })

  it('remembers "Later" until the next backup', () => {
    const store = openTab()
    store.createList(seasons)

    store.snoozeBackupReminder(5000)
    saveNow()
    expect(savedMeta().reminderSnoozedUntil).toBe(5000)
    expect(openTab().meta.reminderSnoozedUntil).toBe(5000)

    store.recordBackup(6000)
    saveNow()
    expect(savedMeta()).toEqual({ schemaVersion: SCHEMA_VERSION, lastBackupAt: 6000 })
  })

  it('picks up a backup from another tab, and keeps it with its own next change', () => {
    const mine = openTab()
    const { id } = mine.createList(seasons)
    saveNow()

    const theirs = openTab()
    theirs.recordBackup(7000)
    saveNow()
    notify(META_KEY)
    expect(mine.meta).toEqual({ schemaVersion: SCHEMA_VERSION, lastBackupAt: 7000 })

    vi.spyOn(Date, 'now').mockReturnValue(8000)
    mine.updateList(id, { title: 'Weather' })
    saveNow()
    expect(savedMeta()).toEqual({ schemaVersion: SCHEMA_VERSION, lastBackupAt: 7000, changedSinceBackupAt: 8000 })
  })
})
