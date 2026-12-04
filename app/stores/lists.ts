import {
  addItems as addToOrder,
  analyze,
  assessRanking,
  buildKnowledge,
  checkAnswer,
  deleteAnswer as removeAnswer,
  deleteItem as removeItem,
  flipAnswer as flip,
  newRankingState,
  nextDuel,
  nextRefineDuel,
  startOver as clearRanking,
  toEngineInput,
  undo as undoLast,
  type Analysis,
  type AnswerCheck,
  type AnswerEntry,
  type EngineInput,
  type FlipResult,
  type ItemId,
  type Knowledge,
  type LogEntry,
  type RankingAssessment,
} from '#engine'
import { newId } from '~/persistence/ids'
import { copyStoredImage } from '~/persistence/images'
import { SchemaError } from '~/persistence/migrations'
import type { Item, ItemImage, ListId, Meta, RankingList } from '~/persistence/schema'
import { createListWriter, emptyMeta, LIST_KEY_PREFIX, loadData, META_KEY, parseJson, removeAppKeys, type WriteProblem } from '~/persistence/storage'

export interface ItemInput {
  readonly name: string
  readonly description?: string
  readonly image?: ItemImage
}

export interface ListDetails {
  readonly title: string
  readonly description?: string
}

/** Input that would break a list. The forms check the same rules first and explain them. */
export class ListInputError extends Error {
  override readonly name = 'ListInputError'

  constructor(readonly problem: 'empty-title' | 'empty-name' | 'duplicate-name' | 'too-many-items') {
    super(`Invalid list input: ${problem}`)
  }
}

/** The engine's view of one list revision, computed once per revision. */
interface Derived {
  readonly input: EngineInput
  readonly knowledge: Knowledge
  readonly analysis: Analysis
}

const sameName = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase()

function cleanItems(existing: readonly Item[], inputs: readonly ItemInput[], now: number): Item[] {
  if (existing.length + inputs.length > LIMITS.maxItems) throw new ListInputError('too-many-items')
  const items: Item[] = []
  for (const input of inputs) {
    const name = input.name.trim()
    if (!name) throw new ListInputError('empty-name')
    if ([...existing, ...items].some(item => sameName(item.name, name))) throw new ListInputError('duplicate-name')
    const description = input.description?.trim()
    items.push({ id: newId(), name, createdAt: now, ...(description && { description }), ...(input.image && { image: input.image }) })
  }
  return items
}

function cleanDetails({ title, description }: ListDetails): ListDetails {
  const trimmed = title.trim()
  if (!trimmed) throw new ListInputError('empty-title')
  const about = description?.trim()
  return { title: trimmed, ...(about && { description: about }) }
}

/**
 * All lists, in memory and in localStorage (docs/DESIGN.md §5.3). Lists are plain, immutable objects:
 * every change replaces the list, which keeps the engine fast and lets it cache its results per revision.
 */
export const useListsStore = defineStore('lists', () => {
  const lists = shallowRef<Readonly<Record<ListId, RankingList>>>({})
  const meta = shallowRef<Meta>(emptyMeta())
  /** Set when the stored data can't be read, e.g. from a newer app version. Nothing is written then. */
  const loadError = shallowRef<SchemaError | null>(null)
  const unreadable = shallowRef<readonly ListId[]>([])
  /** The last failed write, until a write succeeds again. */
  const writeProblem = shallowRef<WriteProblem | null>(null)

  const writer = createListWriter(localStorage, problem => (writeProblem.value = problem))

  function load() {
    try {
      const data = loadData(localStorage)
      meta.value = data.meta
      lists.value = Object.fromEntries(data.lists.map(list => [list.id, list]))
      unreadable.value = data.unreadable
      loadError.value = null
    }
    catch (error) {
      if (!(error instanceof SchemaError)) throw error
      loadError.value = error
    }
  }
  load()

  useEventListener(window, 'pagehide', () => writer.flush())
  useEventListener(window, 'storage', applyStorageEvent)

  /** The lists named in the meta, most recently changed first. */
  const allLists = computed(() => meta.value.listIds
    .map(id => lists.value[id])
    .filter((list): list is RankingList => list !== undefined)
    .sort((a, b) => b.updatedAt - a.updatedAt))

  /** The keys of every stored image an item refers to, so the rest can be cleaned up. */
  const referencedImageKeys = computed(() => new Set(Object.values(lists.value).flatMap(list =>
    list.items.flatMap(item => (item.image?.kind === 'stored' ? [item.image.key] : [])))))

  function listOf(id: ListId): RankingList {
    const list = lists.value[id]
    if (!list) throw new Error(`Unknown list "${id}"`)
    return list
  }

  // --- Engine results, memoized per list revision -----------------------------------------------

  const cache = new WeakMap<RankingList, Derived>()
  function derive(list: RankingList): Derived {
    let derived = cache.get(list)
    if (!derived) {
      const input = toEngineInput(list)
      const knowledge = buildKnowledge(input)
      derived = { input, knowledge, analysis: analyze(input, knowledge) }
      cache.set(list, derived)
    }
    return derived
  }

  const analysisOf = (id: ListId): Analysis => derive(listOf(id)).analysis
  const nextDuelOf = (id: ListId) => {
    const { input, analysis } = derive(listOf(id))
    return nextDuel(input, analysis)
  }
  const assessmentOf = (id: ListId): RankingAssessment | null => {
    const { knowledge, analysis } = derive(listOf(id))
    return assessRanking(knowledge, analysis)
  }
  const nextRefineDuelOf = (id: ListId) => {
    const list = listOf(id)
    const { knowledge, analysis } = derive(list)
    return nextRefineDuel(knowledge, analysis, list.refine?.asked ?? [])
  }

  // --- Writing ------------------------------------------------------------------------------------

  function writable() {
    if (loadError.value) throw loadError.value
  }

  function setMeta(next: Meta) {
    meta.value = next
    writer.saveMeta(next)
  }

  /** Stores a new revision of a list and marks that there are changes since the last backup. */
  function commit(next: RankingList) {
    writable()
    const list = { ...next, updatedAt: Date.now() }
    lists.value = { ...lists.value, [list.id]: list }
    writer.save(list)
    if (meta.value.changedSinceBackupAt === undefined) setMeta({ ...meta.value, changedSinceBackupAt: list.updatedAt })
    return list
  }

  function update(id: ListId, change: (list: RankingList) => RankingList) {
    return commit(change(listOf(id)))
  }

  const entryFactory = () => ({ now: Date.now(), newId: () => newId() })

  // --- Lists --------------------------------------------------------------------------------------

  /** Creates a list with its items in a random insertion order and returns its ID. */
  function createList(details: ListDetails, inputs: readonly ItemInput[]): ListId {
    writable()
    const now = Date.now()
    const items = cleanItems([], inputs, now)
    const list: RankingList = {
      id: newId(),
      ...cleanDetails(details),
      createdAt: now,
      updatedAt: now,
      items,
      ...newRankingState(items.map(item => item.id), Math.random),
    }
    commit(list)
    setMeta({ ...meta.value, listIds: [...meta.value.listIds, list.id] })
    return list.id
  }

  /** Saves an imported list as it is, replacing a list with the same ID. */
  function putList(list: RankingList) {
    commit(list)
    if (!meta.value.listIds.includes(list.id)) setMeta({ ...meta.value, listIds: [...meta.value.listIds, list.id] })
  }

  function updateList(id: ListId, details: ListDetails) {
    update(id, ({ description: _, ...list }) => ({ ...list, ...cleanDetails(details) }))
  }

  function deleteList(id: ListId) {
    writable()
    listOf(id)
    const { [id]: _, ...rest } = lists.value
    lists.value = rest
    writer.remove(id)
    setMeta({ ...meta.value, listIds: meta.value.listIds.filter(other => other !== id) })
  }

  /**
   * Copies a list under a new title. `withProgress` keeps its answers, skips and Refine session; without
   * it the copy starts fresh in a new insertion order. Stored images are copied too, so the two lists
   * never share one (an image that is already gone is left out).
   */
  async function duplicateList(id: ListId, { title, withProgress }: { title: string, withProgress: boolean }): Promise<ListId> {
    writable()
    const source = listOf(id)
    const items = await Promise.all(source.items.map(async (item): Promise<Item> => {
      if (item.image?.kind !== 'stored') return item
      const key = await copyStoredImage(item.image.key)
      const { image: _, ...rest } = item
      return key ? { ...rest, image: { kind: 'stored', key } } : rest
    }))

    const now = Date.now()
    const ranking = withProgress
      ? { order: source.order, log: source.log, refine: source.refine, previousRanking: source.previousRanking }
      : newRankingState(items.map(item => item.id), Math.random)
    const copy: RankingList = {
      ...ranking,
      id: newId(),
      ...cleanDetails({ title, description: source.description }),
      createdAt: now,
      updatedAt: now,
      items,
    }
    commit(copy)
    setMeta({ ...meta.value, listIds: [...meta.value.listIds, copy.id] })
    return copy.id
  }

  // --- Items --------------------------------------------------------------------------------------

  function addItems(id: ListId, inputs: readonly ItemInput[]): Item[] {
    let added: Item[] = []
    update(id, (list) => {
      added = cleanItems(list.items, inputs, Date.now())
      return { ...list, ...addToOrder(list, added.map(item => item.id), Math.random), items: [...list.items, ...added] }
    })
    return added
  }

  /** Changes an item's name, description or image. `null` removes the description or image. */
  function updateItem(id: ListId, itemId: ItemId, changes: { name?: string, description?: string | null, image?: ItemImage | null }) {
    update(id, (list) => {
      const others = list.items.filter(item => item.id !== itemId)
      const current = list.items.find(item => item.id === itemId)
      if (!current) throw new Error(`Unknown item "${itemId}"`)

      const name = changes.name?.trim() ?? current.name
      if (!name) throw new ListInputError('empty-name')
      if (others.some(item => sameName(item.name, name))) throw new ListInputError('duplicate-name')

      const { description: _description, image: _image, ...rest } = current
      const description = changes.description === undefined ? current.description : changes.description?.trim()
      const image = changes.image === undefined ? current.image : changes.image
      const next: Item = { ...rest, name, ...(description && { description }), ...(image && { image }) }
      return { ...list, items: list.items.map(item => (item.id === itemId ? next : item)) }
    })
  }

  /** Deletes an item. A ranked list stays ranked (docs/DESIGN.md §4.9). */
  function deleteItem(id: ListId, itemId: ItemId) {
    update(id, list => ({ ...list, ...removeItem(list, itemId, entryFactory()), items: list.items.filter(item => item.id !== itemId) }))
  }

  // --- Duels --------------------------------------------------------------------------------------

  /**
   * Records "`winner` beats `loser`". An answer that contradicts earlier ones is not stored; the result
   * then holds the cycle for the conflict dialog. Refine answers also count as asked in the session.
   */
  function answer(id: ListId, winner: ItemId, loser: ItemId, source: 'duel' | 'refine' = 'duel'): AnswerCheck {
    const list = listOf(id)
    const check = checkAnswer(derive(list).knowledge, winner, loser)
    if (!check.ok) return check

    const entry: AnswerEntry = { kind: 'answer', id: newId(), winner, loser, source, at: Date.now() }
    const refine = source === 'refine' && list.refine
      ? { ...list.refine, asked: [...list.refine.asked, [winner, loser] as const] }
      : list.refine
    commit({ ...list, log: [...list.log, entry], refine })
    return check
  }

  /**
   * "Can't decide right now". In a duel it is logged as a skip, so the scheduler looks for another way.
   * In Refine the pair only counts as asked, since the order is known anyway.
   */
  function skip(id: ListId, a: ItemId, b: ItemId, mode: 'duel' | 'refine' = 'duel') {
    update(id, list => (mode === 'refine' && list.refine
      ? { ...list, refine: { ...list.refine, asked: [...list.refine.asked, [a, b] as const] } }
      : { ...list, log: [...list.log, { kind: 'skip', id: newId(), a, b, at: Date.now() }] }))
  }

  /** Takes back the newest answer or skip from the duel screen, and returns it (null if there was none). */
  function undo(id: ListId): LogEntry | null {
    const { state, undone } = undoLast(listOf(id))
    if (undone) update(id, list => ({ ...list, ...state }))
    return undone
  }

  function deleteAnswer(id: ListId, answerId: string) {
    update(id, list => ({ ...list, ...removeAnswer(list, answerId) }))
  }

  /** Drops answers, e.g. the step of a cycle chosen in the conflict dialog. */
  function dropAnswers(id: ListId, answerIds: readonly string[]) {
    update(id, list => ({ ...list, log: list.log.filter(entry => entry.kind !== 'answer' || !answerIds.includes(entry.id)) }))
  }

  /** Swaps an answer's winner and loser, unless that contradicts other answers. */
  function flipAnswer(id: ListId, answerId: string): FlipResult {
    const result = flip(listOf(id), answerId)
    if (result.ok) update(id, list => ({ ...list, ...result.state }))
    return result
  }

  function startOver(id: ListId) {
    update(id, list => ({ ...list, ...clearRanking(list) }))
  }

  /** Starts a new Refine session; nothing is asked in it yet. */
  function startRefine(id: ListId) {
    update(id, list => ({ ...list, refine: { startedAt: Date.now(), asked: [] } }))
  }

  /** After a full backup: nothing has changed since. */
  function markBackedUp(at = Date.now()) {
    const { changedSinceBackupAt: _, ...rest } = meta.value
    setMeta({ ...rest, lastBackupAt: at })
  }

  /** "Remind me in a week" on the backup reminder. */
  function snoozeBackupReminder(until: number) {
    writable()
    setMeta({ ...meta.value, reminderSnoozedUntil: until })
  }

  /**
   * Deletes every list and the app's other keys, settings included (docs/DESIGN.md §3.10). Works on data
   * from a newer version too, as a way out. The images are deleted separately.
   */
  function deleteAllData() {
    writer.discard()
    try {
      removeAppKeys(localStorage)
    }
    catch {
      // Blocked storage holds nothing to delete.
    }
    lists.value = {}
    meta.value = emptyMeta()
    unreadable.value = []
    loadError.value = null
    writeProblem.value = null
  }

  /** Ends the Refine session, e.g. once the target strength is reached. */
  function endRefine(id: ListId) {
    update(id, list => ({ ...list, refine: null }))
  }

  function clearPreviousRanking(id: ListId) {
    update(id, list => ({ ...list, previousRanking: null }))
  }

  // --- Other tabs ---------------------------------------------------------------------------------

  /** Picks up changes another tab wrote (docs/DESIGN.md §5.5). The last write wins. */
  function applyStorageEvent(event: StorageEvent) {
    if (event.storageArea !== localStorage) return
    if (event.key === null) return load()

    if (event.key === META_KEY) {
      const next = parseJson(event.newValue) as Meta | null
      // Removed, e.g. by "Delete all data" in another tab.
      if (!next) return load()
      if (next.schemaVersion > meta.value.schemaVersion) return load()
      meta.value = next
      for (const id of next.listIds) {
        if (lists.value[id]) continue
        const list = parseJson(localStorage.getItem(`${LIST_KEY_PREFIX}${id}`)) as RankingList | null
        if (list) lists.value = { ...lists.value, [id]: list }
      }
      return
    }

    if (event.key.startsWith(LIST_KEY_PREFIX)) {
      const id = event.key.slice(LIST_KEY_PREFIX.length)
      const list = parseJson(event.newValue) as RankingList | null
      if (list) {
        lists.value = { ...lists.value, [id]: list }
      }
      else {
        const { [id]: _, ...rest } = lists.value
        lists.value = rest
      }
    }
  }

  return {
    lists,
    meta,
    loadError,
    unreadable,
    writeProblem,
    allLists,
    referencedImageKeys,
    analysisOf,
    nextDuelOf,
    assessmentOf,
    nextRefineDuelOf,
    createList,
    putList,
    updateList,
    deleteList,
    duplicateList,
    addItems,
    updateItem,
    deleteItem,
    answer,
    skip,
    undo,
    deleteAnswer,
    dropAnswers,
    flipAnswer,
    startOver,
    startRefine,
    endRefine,
    markBackedUp,
    snoozeBackupReminder,
    deleteAllData,
    clearPreviousRanking,
    /** Writes pending changes now. Tests use it, and the page does it when hidden. */
    flush: () => writer.flush(),
  }
})
