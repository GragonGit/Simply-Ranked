// The ranking engine (docs/DESIGN.md §4): pure TypeScript, IDs in and out. The app imports it as #engine.
export type { Answer, AnswerEntry, AnswerSource, CycleEdge, EngineInput, ItemId, ListLog, LogEntry, Skip, SkipEntry } from './types'
export { CycleError, EngineInputError } from './errors'
export { buildKnowledge, comparable, isBetter, type Knowledge } from './knowledge'
export { checkAnswer, firstCycle, type AnswerCheck, type Conflict } from './cycles'
export { analyze, type Analysis, type ListStatus, type UnplacedItem } from './analysis'
export { estimateDuels } from './estimate'
export { nextDuel, type Duel } from './scheduler'
export { engineInput } from './log'
export { addItems, deleteAnswer, deleteItem, flipAnswer, replaceAnswers, startOver, undo, type LogChange } from './lifecycle'
export {
  ANSWER_WEIGHT,
  confidence,
  INHERITED_WEIGHT,
  LOCAL_DISTANCE,
  nextRefineDuel,
  rankingStrength,
  refineDuelsLeft,
  type LocalPair,
  type RankingStrength,
} from './confidence'
export type { Pair } from './pairs'
