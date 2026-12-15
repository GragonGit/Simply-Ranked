import { analyze } from './analysis'
import { checkAnswer, type Conflict } from './cycles'
import { EngineInputError } from './errors'
import { buildKnowledge } from './knowledge'
import { engineInput, isAnswer } from './log'
import type { AnswerEntry, ItemId, ListLog, LogEntry } from './types'

// The changes to a list from docs/DESIGN.md §4.9. Each returns new arrays and leaves its input alone.
// Renaming or editing an item isn't here: the engine only ever sees item IDs.

/** Answers from duels and Refine, and skips. Inherited and imported answers didn't come from a duel, so undo leaves them. */
const fromUser = (entry: LogEntry) => entry.kind === 'skip' || entry.source === 'duel' || entry.source === 'refine'

/**
 * Takes back the newest answer or skip the user gave, or returns null if there is none. Since entries
 * are only ever appended, that puts the ranking back exactly where it was before them.
 */
export function undo<E extends LogEntry>(log: readonly E[]): { log: E[], undone: E } | null {
  const index = log.findLastIndex(fromUser)
  if (index < 0) return null
  return { log: log.filter((_, at) => at !== index), undone: log[index]! }
}

/** Removes an answer. Items that depended on it become unplaced again. */
export function deleteAnswer<E extends LogEntry>(log: readonly E[], answerId: string): E[] {
  const index = indexOfAnswer(log, answerId)
  return log.filter((_, at) => at !== index)
}

/** The changed log, or the conflict that keeps a change from being made. */
export type LogChange<E extends LogEntry> = { readonly ok: true, readonly log: E[] } | Conflict

/**
 * Swaps an answer's winner and loser, keeping its place in the log. The answer itself doesn't count in
 * the cycle check, but other answers on the same pair do. A failed check returns the conflict as
 * `checkAnswer` does, with the flipped answer first.
 */
export function flipAnswer<E extends LogEntry>(list: ListLog<E>, answerId: string): LogChange<E> {
  const index = indexOfAnswer(list.log, answerId)
  const answer = list.log[index] as E & AnswerEntry
  const others = list.log.filter((_, at) => at !== index)

  const check = checkAnswer(buildKnowledge(engineInput({ order: list.order, log: others })), answer.loser, answer.winner)
  if (!check.ok) return check
  return { ok: true, log: list.log.map((entry, at) => (at === index ? { ...answer, winner: answer.loser, loser: answer.winner } : entry)) }
}

/**
 * Removes the entries in `removing` and appends `fresh` answers and skips in their place, as "Ask me again"
 * does (docs/DESIGN.md §3.7). Each fresh answer is checked against the log before it, so a conflict is
 * about the first one that closes a cycle, which comes first in it.
 */
export function replaceAnswers<E extends LogEntry>(list: ListLog<E>, removing: readonly string[], fresh: readonly E[]): LogChange<E> {
  let log = list.log.filter(entry => !removing.includes(entry.id))
  for (const entry of fresh) {
    if (isAnswer(entry)) {
      const check = checkAnswer(buildKnowledge(engineInput({ order: list.order, log })), entry.winner, entry.loser)
      if (!check.ok) return check
    }
    log = [...log, entry]
  }
  return { ok: true, log }
}

/**
 * Appends new items to the insertion order, shuffled as a batch (docs/DESIGN.md §4.4). A new list is
 * an empty order plus its items. `random` returns numbers from 0 up to 1, like `Math.random`.
 */
export function addItems(order: readonly ItemId[], ids: readonly ItemId[], random: () => number): ItemId[] {
  const known = new Set(order)
  for (const id of ids) {
    if (known.has(id)) throw new EngineInputError(`Item "${id}" is already in the list`)
    known.add(id)
  }

  // Fisher–Yates
  const batch = [...ids]
  for (let index = batch.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1))
    ;[batch[index], batch[other]] = [batch[other]!, batch[index]!]
  }
  return [...order, ...batch]
}

/**
 * Removes an item with all its answers and skips. On a partly ranked list that is all, as if the item
 * never existed. A ranked list stays ranked: if its neighbors `P > item > Q` were only ordered through
 * the item, `stamp` turns an inherited `P > Q` answer into a log entry, which goes at the end.
 */
export function deleteItem<E extends LogEntry>(
  list: ListLog<E>,
  item: ItemId,
  stamp: (answer: Omit<AnswerEntry, 'id'>) => E,
): { order: ItemId[], log: E[] } {
  if (!list.order.includes(item)) throw new EngineInputError(`Unknown item "${item}"`)

  const { status, chain } = analyze(engineInput(list))
  const involved = (entry: LogEntry) => isAnswer(entry)
    ? entry.winner === item || entry.loser === item
    : entry.a === item || entry.b === item
  const rest = { order: list.order.filter(id => id !== item), log: list.log.filter(entry => !involved(entry)) }
  if (status !== 'ranked') return rest

  // Every other pair keeps a path: whatever was better than the item reaches P, and Q reaches whatever
  // was worse, without going through the item. Only P > Q can be lost, and with the item gone they are
  // neighbors, so only a direct answer orders them.
  const position = chain.indexOf(item)
  const better = chain[position - 1]
  const worse = chain[position + 1]
  if (better === undefined || worse === undefined) return rest
  if (rest.log.some(entry => isAnswer(entry) && entry.winner === better && entry.loser === worse)) return rest

  return { ...rest, log: [...rest.log, stamp({ kind: 'answer', winner: better, loser: worse, source: 'inherited' })] }
}

/**
 * Clears every answer and skip, keeping the items and their order. `previousRanking` is the order to
 * compare the new ranking against, or null if the list wasn't ranked.
 */
export function startOver<E extends LogEntry>(list: ListLog<E>): { log: E[], previousRanking: ItemId[] | null } {
  const { status, chain } = analyze(engineInput(list))
  return { log: [], previousRanking: status === 'ranked' ? [...chain] : null }
}

function indexOfAnswer(log: readonly LogEntry[], answerId: string): number {
  const index = log.findIndex(entry => isAnswer(entry) && entry.id === answerId)
  if (index < 0) throw new EngineInputError(`Unknown answer "${answerId}"`)
  return index
}
