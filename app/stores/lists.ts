import {
  addItems as shuffleIn,
  analyze,
  buildKnowledge,
  checkAnswer,
  deleteAnswer as withoutAnswer,
  deleteItem as withoutItem,
  engineInput,
  EngineInputError,
  flipAnswer as flipped,
  nextDuel as pickDuel,
  nextRefineDuel as pickRefineDuel,
  rankingStrength,
  refineDuelsLeft as refineLeft,
  replaceAnswers as replaced,
  startOver as cleared,
  undo as withoutNewest,
  type Analysis,
  type AnswerCheck,
  type AnswerEntry,
  type Duel,
  type EngineInput,
  type ItemId,
  type Knowledge,
  type LogChange,
  type RankingStrength,
  type SkipEntry,
} from '#engine'
import { createId } from '~/persistence/ids'
import { copyImages, deleteImages, deleteImagesExcept, removeOrphans } from '~/persistence/images'
import { clearStorage, createListStorage, listIdOf, META_KEY, storedListsSize, type SkippedList, type WriteFailure } from '~/persistence/lists'
import { NewerSchemaError, SCHEMA_VERSION } from '~/persistence/migrations'
import { requestPersistence } from '~/persistence/persist'
import type { Item, ItemImage, ListId, LogEntry, Meta, RankingList } from '~/persistence/schema'

export interface NewItem {
  name: string
  description?: string
  image?: ItemImage
}

/** An answer or skip not saved yet, e.g. from "Ask me again" (docs/DESIGN.md §3.7). */
export type FreshEntry = AnswerEntry | SkipEntry

export interface NewList {
  title: string
  description?: string
  items: NewItem[]
}

/** What the engine makes of one version of a list. */
interface Derived {
  readonly input: EngineInput
  readonly knowledge: Knowledge
  readonly analysis: Analysis
}

/** All lists, saved to localStorage and kept in step with other tabs (docs/DESIGN.md §5.3, §5.5). */
export const useListsStore = defineStore('lists', () => {
  /** Why changes aren't saved: the browser blocks storage, or a newer version of the app saved the data. */
  const problem = ref<'unavailable' | 'newer' | null>(null)
  /** Stored lists that can't be opened. They are left as they are. */
  const skipped = shallowRef<SkippedList[]>([])
  /** The last write that failed, e.g. because the storage is full. It is tried again with the next one. */
  const writeFailure = shallowRef<WriteFailure | null>(null)
  /** When the last backup was, and whether anything changed since (docs/DESIGN.md §5.6). */
  const meta = shallowRef<Meta>({ schemaVersion: SCHEMA_VERSION })

  // Every change replaces the list with a new object, so each version can be computed once (`derived`).
  const byId = shallowReactive(new Map<ListId, RankingList>())
  let storage = openStorage()
  loadAll()

  function openStorage() {
    return createListStorage({
      onWriteError: (failure) => {
        writeFailure.value = failure
      },
      onSaved: () => {
        writeFailure.value = null
      },
    })
  }

  function loadAll() {
    try {
      const loaded = storage.load()
      if (!loaded.available) problem.value = 'unavailable'
      meta.value = loaded.meta
      skipped.value = loaded.skipped
      byId.clear()
      for (const list of loaded.lists) byId.set(list.id, list)
    }
    catch (error) {
      if (!(error instanceof NewerSchemaError)) throw error
      // Writing would destroy data this version can't read, so changes only last until the tab closes.
      storage.dispose()
      storage = createListStorage({ storage: null })
      problem.value = 'newer'
    }
  }

  /** The most recently changed first. */
  const lists = computed(() => [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt))

  function list(id: ListId): RankingList | undefined {
    return byId.get(id)
  }

  const computedVersions = new WeakMap<RankingList, Derived>()
  function derived(id: ListId): Derived {
    const current = get(id)
    let result = computedVersions.get(current)
    if (!result) {
      const input = engineInput(current)
      const knowledge = buildKnowledge(input)
      result = { input, knowledge, analysis: analyze(input, knowledge) }
      computedVersions.set(current, result)
    }
    return result
  }

  /** Status, the ranking so far, the unplaced items and the progress. */
  function analysis(id: ListId): Analysis {
    return derived(id).analysis
  }

  const computedStrengths = new WeakMap<RankingList, RankingStrength | null>()
  /** How much of the ranking was checked (docs/DESIGN.md §4.7), or null while the list isn't ranked. */
  function strength(id: ListId): RankingStrength | null {
    const current = get(id)
    let result = computedStrengths.get(current)
    if (result === undefined) {
      const { input, knowledge, analysis } = derived(id)
      result = rankingStrength(input, knowledge, analysis)
      computedStrengths.set(current, result)
    }
    return result
  }

  /** The duel to ask next, or null once the list is ranked. */
  function nextDuel(id: ListId): Duel | null {
    const { input, analysis } = derived(id)
    return pickDuel(input, analysis)
  }

  /** The next duel of the running Refine session (docs/DESIGN.md §4.8), or null once it has nothing left to ask. */
  function nextRefineDuel(id: ListId): Duel | null {
    return pickRefineDuel(derived(id).input, get(id).refine?.asked ?? [], strength(id))
  }

  /** How many duels the running Refine session has left, the next one included. */
  function refineDuelsLeft(id: ListId): number {
    return refineLeft(derived(id).input, get(id).refine?.asked ?? [], strength(id))
  }

  /** A new Refine session asks again the pairs skipped in the last one. */
  function startRefine(id: ListId) {
    update(id, () => ({ refine: { startedAt: Date.now(), asked: [] } }))
  }

  function endRefine(id: ListId) {
    update(id, () => ({ refine: null }))
  }

  /** Refine asked `a` vs `b`, so it doesn't ask it again in this session. A session starts if none runs. */
  function markAsked(id: ListId, a: ItemId, b: ItemId) {
    update(id, list => ({ refine: { startedAt: list.refine?.startedAt ?? Date.now(), asked: [...list.refine?.asked ?? [], [a, b]] } }))
  }

  function createList({ title, description, items }: NewList): RankingList {
    const first = byId.size === 0
    const now = Date.now()
    const created = newItems(items, [], now)
    const list: RankingList = {
      id: createId(candidate => byId.has(candidate)),
      title,
      ...(description ? { description } : {}),
      createdAt: now,
      updatedAt: now,
      items: created,
      order: shuffleIn([], created.map(item => item.id), Math.random),
      log: [],
      refine: null,
      previousRanking: null,
    }
    put(list)
    if (first) void requestPersistence()
    return list
  }

  /**
   * Saves a list from a file as it is (docs/DESIGN.md §7.1). One with the ID of a list here replaces it,
   * and the images only the old one used are deleted.
   */
  function importList(list: RankingList) {
    const first = byId.size === 0
    const replaced = byId.get(list.id)
    put(list)
    const kept = new Set(list.items.map(item => storedKey(item.image)))
    forgetImages(replaced?.items.map(item => item.image).filter(image => !kept.has(storedKey(image))) ?? [])
    if (first) void requestPersistence()
  }

  /**
   * Leaves exactly these lists and the images they use (Replace everything, docs/DESIGN.md §7.1). Lists
   * that can't be opened go too.
   */
  async function replaceAll(restored: readonly RankingList[]) {
    const keep = new Set(restored.map(list => list.id))
    for (const id of byId.keys()) {
      if (!keep.has(id)) remove(id)
    }
    for (const { key } of skipped.value) remove(listIdOf(key)!)
    byId.clear()
    skipped.value = []
    for (const list of restored) put(list)
    // Otherwise the images may belong to lists this tab can't see: blocked, or saved by a newer version.
    if (problem.value !== null) return
    // Written first, so a crash in between never leaves the old lists without their images.
    storage.flush()
    await deleteImagesExcept(new Set(restored.flatMap(list => list.items.map(item => storedKey(item.image)).filter(key => key !== undefined))))
      .catch(() => {})
  }

  function deleteDamaged() {
    const damaged = skipped.value.filter(({ reason }) => reason === 'damaged')
    for (const { key } of damaged) remove(listIdOf(key)!)
    skipped.value = skipped.value.filter(entry => !damaged.includes(entry))
  }

  /** Deletes stored images no list uses. Images of lists this tab can't see would look unused, so then it does nothing. */
  async function removeUnusedImages() {
    if (problem.value !== null || skipped.value.length > 0) return
    await removeOrphans(new Set(lists.value.flatMap(list => list.items.map(item => storedKey(item.image)).filter(key => key !== undefined))))
  }

  /** What the lists take in localStorage, in bytes. */
  function storedSize(): number {
    storage.flush()
    return storedListsSize()
  }

  /** Deletes every list, image and setting saved in this browser. Rejects if the images couldn't be deleted. */
  async function deleteAll() {
    storage.dispose()
    clearStorage()
    problem.value = null
    writeFailure.value = null
    storage = openStorage()
    loadAll()
    await deleteImagesExcept(new Set())
  }

  function updateList(id: ListId, changes: Partial<Pick<RankingList, 'title' | 'description'>>) {
    update(id, () => changes)
  }

  function deleteList(id: ListId) {
    const list = byId.get(id)
    byId.delete(id)
    remove(id)
    forgetImages(list?.items.map(item => item.image) ?? [])
  }

  /**
   * Copies a list with its own copies of its images (docs/DESIGN.md §6). With `withProgress` it keeps
   * the answers and skips. Otherwise it starts fresh, shuffled anew like a new list.
   */
  async function duplicateList(id: ListId, { title, withProgress }: { title: string, withProgress: boolean }): Promise<RankingList> {
    const original = get(id)
    const stored = original.items.flatMap(item => (item.image?.kind === 'stored' ? [item.image.key] : []))
    const copies = stored.length > 0 ? await copyImages(stored) : new Map<string, string>()
    const now = Date.now()
    const copy: RankingList = {
      ...original,
      id: createId(candidate => byId.has(candidate)),
      title,
      createdAt: now,
      updatedAt: now,
      items: original.items.map(item => withCopiedImage(item, copies)),
      order: withProgress ? original.order : shuffleIn([], original.order, Math.random),
      log: withProgress ? original.log : [],
      refine: null,
      previousRanking: withProgress ? original.previousRanking : null,
    }
    put(copy)
    return copy
  }

  /** Only the new items need duels. A ranked list is in progress again. */
  function addItems(id: ListId, items: NewItem[]) {
    update(id, (list) => {
      const added = newItems(items, list.items, Date.now())
      return {
        items: [...list.items, ...added],
        order: shuffleIn(list.order, added.map(item => item.id), Math.random),
      }
    })
  }

  /** A replaced or removed stored image is deleted. */
  function updateItem(id: ListId, itemId: ItemId, changes: Partial<Pick<Item, 'name' | 'description' | 'image'>>) {
    const before = get(id).items.find(item => item.id === itemId)?.image
    update(id, list => ({ items: list.items.map(item => (item.id === itemId ? { ...item, ...changes } : item)) }))
    if ('image' in changes && storedKey(before) !== storedKey(changes.image)) forgetImages([before])
  }

  /** A ranked list stays ranked. From a list in progress, the item goes as if it never existed (§4.9). */
  function deleteItem(id: ListId, itemId: ItemId) {
    const image = get(id).items.find(item => item.id === itemId)?.image
    update(id, (list) => {
      const { order, log } = withoutItem(list, itemId, answer => ({ ...answer, id: newEntryId(list), at: Date.now() }))
      return {
        items: list.items.filter(item => item.id !== itemId),
        order,
        log,
        refine: list.refine && { ...list.refine, asked: list.refine.asked.filter(pair => !pair.includes(itemId)) },
      }
    })
    forgetImages([image])
  }

  /** Saves "`winner` beats `loser`" unless it contradicts what is known. Then nothing is saved. */
  function answer(id: ListId, winner: ItemId, loser: ItemId): AnswerCheck {
    const check = checkAnswer(derived(id).knowledge, winner, loser)
    if (check.ok) append(id, { kind: 'answer', winner, loser, source: 'duel' })
    return check
  }

  function skip(id: ListId, a: ItemId, b: ItemId) {
    const { order } = get(id)
    if (a === b || !order.includes(a) || !order.includes(b)) throw new EngineInputError(`Can't skip "${a}" vs "${b}"`)
    append(id, { kind: 'skip', a, b })
  }

  /** Whether there's an answer or skip from a duel to take back. */
  function canUndo(id: ListId): boolean {
    return withoutNewest(get(id).log) !== null
  }

  /** Takes back the newest answer or skip from a duel, and returns it. Refine asks its pair again. */
  function undo(id: ListId): LogEntry | null {
    const result = withoutNewest(get(id).log)
    if (!result) return null
    const { undone } = result
    const pair = undone.kind === 'answer' ? [undone.winner, undone.loser] : [undone.a, undone.b]
    update(id, list => ({
      log: result.log,
      refine: list.refine && { ...list.refine, asked: list.refine.asked.filter(asked => !pair.every(item => asked.includes(item))) },
    }))
    return undone
  }

  function deleteAnswer(id: ListId, answerId: string) {
    update(id, list => ({ log: withoutAnswer(list.log, answerId) }))
  }

  /**
   * What deleting the answer would do: `last` leaves the list without answers, `changed` moves an item
   * or changes where an unplaced one may go, and `kept` leaves the ranking as it is.
   */
  function answerDeletion(id: ListId, answerId: string): 'last' | 'changed' | 'kept' {
    const list = get(id)
    const without = analyze(engineInput({ order: list.order, log: withoutAnswer(list.log, answerId) }))
    // Checked first: an answer that placed nothing leaves the placement as it was, yet the list is new again.
    if (without.status === 'new') return 'last'
    const placement = ({ chain, unplaced }: Analysis) => JSON.stringify([chain, unplaced.map(({ id, range }) => [id, range])])
    return placement(without) === placement(derived(id).analysis) ? 'kept' : 'changed'
  }

  /**
   * Swaps winner and loser, and removes the answers in `dropping`, unless the flip still contradicts the
   * other answers. Then nothing changes, and the conflict says which answers are in the way.
   */
  function flipAnswer(id: ListId, answerId: string, dropping: readonly string[] = []): LogChange<LogEntry> {
    const result = flipWithout(id, answerId, dropping)
    if (result.ok) update(id, () => ({ log: result.log }))
    return result
  }

  /** Whether `flipAnswer` would work, without changing anything. */
  function checkFlip(id: ListId, answerId: string, dropping: readonly string[] = []): AnswerCheck {
    const result = flipWithout(id, answerId, dropping)
    return result.ok ? { ok: true } : result
  }

  function flipWithout(id: ListId, answerId: string, dropping: readonly string[]): LogChange<LogEntry> {
    const list = get(id)
    return flipped({ order: list.order, log: list.log.filter(entry => !dropping.includes(entry.id)) }, answerId)
  }

  /**
   * Removes the answers in `removing` and appends the `fresh` answers and skips, from "Ask me again" or Refine,
   * unless a fresh answer closes a cycle. Then nothing changes, and the conflict says which answers are in the way.
   */
  function replaceAnswers(id: ListId, removing: readonly string[], fresh: readonly FreshEntry[]): LogChange<LogEntry> {
    const result = replacing(id, removing, fresh)
    if (result.ok) update(id, () => ({ log: result.log }))
    return result
  }

  /** Whether `replaceAnswers` would work, without changing anything. */
  function checkReplacement(id: ListId, removing: readonly string[], fresh: readonly FreshEntry[]): AnswerCheck {
    const result = replacing(id, removing, fresh)
    return result.ok ? { ok: true } : result
  }

  function replacing(id: ListId, removing: readonly string[], fresh: readonly FreshEntry[]): LogChange<LogEntry> {
    const at = Date.now()
    return replaced(get(id), removing, fresh.map(entry => ({ ...entry, at })))
  }

  /** Clears all answers and skips. A ranked list keeps its ranking to compare against. */
  function startOver(id: ListId) {
    update(id, (list) => {
      const { log, previousRanking } = cleared(list)
      return {
        log,
        refine: null,
        previousRanking: previousRanking ? { rankedAt: Date.now(), order: previousRanking } : list.previousRanking,
      }
    })
  }

  /** A backup of every list was downloaded, with or without the uploaded images (docs/DESIGN.md §5.6). */
  function recordBackup(at: number) {
    meta.value = storage.updateMeta({ lastBackupAt: at, changedSinceBackupAt: undefined, reminderSnoozedUntil: undefined })
  }

  /** "Later" on the backup reminder: it stays away until then. */
  function snoozeBackupReminder(until: number) {
    meta.value = storage.updateMeta({ reminderSnoozedUntil: until })
  }

  /** Forgets the ranking from before Start over, so the ranking shows no movement. */
  function clearComparison(id: ListId) {
    update(id, () => ({ previousRanking: null }))
  }

  function get(id: ListId): RankingList {
    const found = byId.get(id)
    if (!found) throw new Error(`Unknown list "${id}"`)
    return found
  }

  function put(list: RankingList) {
    byId.set(list.id, list)
    if (skipped.value.length > 0) skipped.value = skipped.value.filter(({ key }) => listIdOf(key) !== list.id)
    storage.save(list)
    noteChange()
  }

  function remove(id: ListId) {
    storage.remove(id)
    noteChange()
  }

  /** Remembers the first change since the last backup, which the backup reminder counts from. */
  function noteChange() {
    if (meta.value.changedSinceBackupAt === undefined) meta.value = storage.updateMeta({ changedSinceBackupAt: Date.now() })
  }

  function update(id: ListId, changes: (list: RankingList) => Partial<RankingList>) {
    const list = get(id)
    put({ ...list, ...changes(list), updatedAt: Date.now() })
  }

  function append(id: ListId, entry: Omit<AnswerEntry, 'id'> | Omit<SkipEntry, 'id'>) {
    update(id, list => ({ log: [...list.log, { ...entry, id: newEntryId(list), at: Date.now() }] }))
  }

  // Another tab changed a list. Its own `storage` events never reach the tab that wrote.
  function onStorage(event: StorageEvent) {
    if (problem.value === 'newer') return
    if (event.key === null) {
      loadAll()
      return
    }
    if (event.key === META_KEY) {
      meta.value = storage.reloadMeta()
      return
    }
    const id = listIdOf(event.key)
    // This tab's own change is written after theirs, so it wins, and the other tab gets it next.
    if (id === null || storage.isPending(id)) return

    const stored = storage.read(id)
    const key = event.key
    skipped.value = skipped.value.filter(entry => entry.key !== key)
    if (typeof stored === 'object') {
      byId.set(id, stored)
    }
    else {
      byId.delete(id)
      if (stored !== 'missing') skipped.value = [...skipped.value, storage.skippedList(key, stored)]
    }
  }
  window.addEventListener('storage', onStorage)
  onScopeDispose(() => {
    window.removeEventListener('storage', onStorage)
    storage.dispose()
  })

  return {
    problem,
    skipped,
    writeFailure,
    meta,
    lists,
    list,
    analysis,
    strength,
    nextDuel,
    nextRefineDuel,
    refineDuelsLeft,
    startRefine,
    endRefine,
    markAsked,
    createList,
    importList,
    replaceAll,
    deleteDamaged,
    removeUnusedImages,
    storedSize,
    deleteAll,
    updateList,
    deleteList,
    duplicateList,
    addItems,
    updateItem,
    deleteItem,
    answer,
    skip,
    canUndo,
    undo,
    deleteAnswer,
    answerDeletion,
    flipAnswer,
    checkFlip,
    replaceAnswers,
    checkReplacement,
    startOver,
    clearComparison,
    recordBackup,
    snoozeBackupReminder,
  }
})

const storedKey = (image: ItemImage | undefined) => (image?.kind === 'stored' ? image.key : undefined)

/**
 * Deletes stored images nothing refers to any more. Only from this tab's own changes: the tab that made a
 * change cleans up after it. Best effort: whatever is left is collected later (docs/DESIGN.md §5.6).
 */
function forgetImages(images: readonly (ItemImage | undefined)[]) {
  const keys = images.map(storedKey).filter(key => key !== undefined)
  if (keys.length > 0) deleteImages(keys).catch(() => {})
}

function newItems(items: NewItem[], existing: readonly Item[], now: number): Item[] {
  const ids = new Set(existing.map(item => item.id))
  return items.map(({ name, description, image }) => {
    const id = createId(candidate => ids.has(candidate))
    ids.add(id)
    return { id, name, ...(description ? { description } : {}), ...(image ? { image } : {}), createdAt: now }
  })
}

const newEntryId = (list: RankingList) => createId(candidate => list.log.some(entry => entry.id === candidate))

/** The item pointing at its copied image, or without an image if the original was missing. */
function withCopiedImage(item: Item, copies: ReadonlyMap<string, string>): Item {
  if (item.image?.kind !== 'stored') return item
  const { image, ...rest } = item
  const key = copies.get(image.key)
  return key ? { ...rest, image: { kind: 'stored', key } } : rest
}
