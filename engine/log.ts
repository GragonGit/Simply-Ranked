import type { AnswerEntry, EngineInput, ListLog, LogEntry, SkipEntry } from './types'

export const isAnswer = (entry: LogEntry): entry is AnswerEntry => entry.kind === 'answer'
export const isSkip = (entry: LogEntry): entry is SkipEntry => entry.kind === 'skip'

/** What the engine reads from a stored list: its answers and skips, each still in log order. */
export function engineInput(list: ListLog): EngineInput {
  return {
    order: list.order,
    answers: list.log.filter(isAnswer),
    skips: list.log.filter(isSkip),
  }
}
