import { analyze } from './analysis'
import { checkAnswer, type AnswerCheck } from './cycles'
import { EngineInputError } from './errors'
import { buildKnowledge, isBetter } from './knowledge'
import { pairKey } from './pairs'
import type { AnswerEntry, EngineInput, ItemId, LogEntry, RankingState, SkipEntry, Timestamp } from './types'

// Pure helpers for every change to a list's ranking (docs/DESIGN.md §4.9). Each returns a new state.

/** What a helper needs to write a new log entry. The engine can't make IDs or read the clock itself. */
export interface EntryFactory {
  readonly now: Timestamp
  readonly newId: () => string
}

export type FlipResult = { readonly ok: true, readonly state: RankingState } | Extract<AnswerCheck, { ok: false }>

const involves = (entry: LogEntry, item: ItemId) =>
  entry.kind === 'answer' ? entry.winner === item || entry.loser === item : entry.a === item || entry.b === item

/**
 * The engine's view of a state: every answer, and the skips still active. A skip stays active until its
 * pair has an answer. Of several skips on one pair only the latest counts, and it sets the pair's age.
 */
export function toEngineInput(state: RankingState): EngineInput {
  const answers = state.log.filter((entry): entry is AnswerEntry => entry.kind === 'answer')
  const answered = new Set(answers.map(answer => pairKey(answer.winner, answer.loser)))

  const latestSkips = new Map<string, SkipEntry>()
  for (const entry of state.log) {
    if (entry.kind !== 'skip') continue
    const key = pairKey(entry.a, entry.b)
    if (answered.has(key)) continue
    latestSkips.delete(key)
    latestSkips.set(key, entry)
  }

  return { order: state.order, answers, skips: [...latestSkips.values()] }
}

/** A new list's state: its items in a random insertion order, nothing asked yet. */
export function newRankingState(items: readonly ItemId[], random: () => number): RankingState {
  return addItems({ order: [], log: [], refine: null, previousRanking: null }, items, random)
}

/**
 * Appends items to the insertion order, shuffled as a batch with `random` (e.g. Math.random, or a seeded
 * generator in tests). On a ranked list only the new items need duels.
 */
export function addItems(state: RankingState, items: readonly ItemId[], random: () => number): RankingState {
  const known = new Set(state.order)
  for (const item of items) {
    if (known.has(item)) throw new EngineInputError(`Item "${item}" is already in the list`)
    known.add(item)
  }

  const batch = [...items]
  for (let index = batch.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1))
    ;[batch[index], batch[other]] = [batch[other]!, batch[index]!]
  }
  return { ...state, order: [...state.order, ...batch] }
}

/** The duel screen's undo takes back the user's own duel and refine answers and skips, never inherited or imported answers. */
const isUndoable = (entry: LogEntry) => entry.kind === 'skip' || entry.source === 'duel' || entry.source === 'refine'

export const canUndo = (state: RankingState) => state.log.some(isUndoable)

/** Takes back the newest undoable entry. `undone` is null when there is nothing to undo. */
export function undo(state: RankingState): { state: RankingState, undone: LogEntry | null } {
  const index = state.log.findLastIndex(isUndoable)
  if (index === -1) return { state, undone: null }

  const undone = state.log[index]!
  // A refine answer that is taken back may be asked again in the same session.
  const refine = state.refine && undone.kind === 'answer' && undone.source === 'refine'
    ? { ...state.refine, asked: state.refine.asked.filter(([a, b]) => pairKey(a, b) !== pairKey(undone.winner, undone.loser)) }
    : state.refine

  return { state: { ...state, log: state.log.toSpliced(index, 1), refine }, undone }
}

function findAnswer(state: RankingState, answerId: string): AnswerEntry {
  const entry = state.log.find((entry): entry is AnswerEntry => entry.kind === 'answer' && entry.id === answerId)
  if (!entry) throw new EngineInputError(`Unknown answer "${answerId}"`)
  return entry
}

/** Removes an answer (from the history). Items that depended on it become unplaced again. */
export function deleteAnswer(state: RankingState, answerId: string): RankingState {
  const answer = findAnswer(state, answerId)
  return { ...state, log: state.log.filter(entry => entry !== answer) }
}

/**
 * Swaps an answer's winner and loser, in place. Checked for cycles without the original answer, so only
 * other answers can contradict the flip. On a conflict nothing changes and the cycle comes back.
 */
export function flipAnswer(state: RankingState, answerId: string): FlipResult {
  const answer = findAnswer(state, answerId)
  const without = { ...state, log: state.log.filter(entry => entry !== answer) }

  const check = checkAnswer(buildKnowledge(toEngineInput(without)), answer.loser, answer.winner)
  if (!check.ok) return check

  const flipped: AnswerEntry = { ...answer, winner: answer.loser, loser: answer.winner }
  return { ok: true, state: { ...state, log: state.log.map(entry => (entry === answer ? flipped : entry)) } }
}

/**
 * Deletes an item with its answers and skips. On a ranked list its chain neighbors P > X > Q keep their
 * order: if nothing but X linked them, an inherited answer P > Q is added, so the list stays ranked. On any
 * other list the item is removed as if it never existed, and affected items may need new duels.
 */
export function deleteItem(state: RankingState, item: ItemId, make: EntryFactory): RankingState {
  if (!state.order.includes(item)) throw new EngineInputError(`Unknown item "${item}"`)
  const analysis = analyze(toEngineInput(state))

  const order = state.order.filter(id => id !== item)
  let log = state.log.filter(entry => !involves(entry, item))

  if (analysis.status === 'ranked') {
    const position = analysis.chain.indexOf(item)
    const above = analysis.chain[position - 1]
    const below = analysis.chain[position + 1]
    if (above !== undefined && below !== undefined && !isBetter(buildKnowledge(toEngineInput({ ...state, order, log })), above, below)) {
      log = [...log, { kind: 'answer', id: make.newId(), winner: above, loser: below, source: 'inherited', at: make.now }]
    }
  }

  return {
    order,
    log,
    refine: state.refine && { ...state.refine, asked: state.refine.asked.filter(pair => !pair.includes(item)) },
    previousRanking: state.previousRanking && { ...state.previousRanking, order: state.previousRanking.order.filter(id => id !== item) },
  }
}

/**
 * Clears answers, skips and the Refine session, so the list is new again. A ranked order is kept as the
 * previous ranking, to show later how items moved. Otherwise an older previous ranking stays.
 */
export function startOver(state: RankingState): RankingState {
  const analysis = analyze(toEngineInput(state))
  const previousRanking = analysis.status === 'ranked'
    ? { rankedAt: state.log.findLast(entry => entry.kind === 'answer')!.at, order: analysis.chain }
    : state.previousRanking

  return { order: state.order, log: [], refine: null, previousRanking }
}
