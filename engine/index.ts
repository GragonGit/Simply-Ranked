// The ranking engine (docs/DESIGN.md §4): pure TypeScript, IDs in and out. The app imports it as #engine.
export type { Answer, AnswerEntry, AnswerSource, CycleEdge, EngineInput, ItemId, ListLog, LogEntry, Skip, SkipEntry } from './types'
export { CycleError, EngineInputError } from './errors'
export { buildKnowledge, comparable, isBetter, type Knowledge } from './knowledge'
export { checkAnswer, type AnswerCheck, type Conflict } from './cycles'
export { analyze, type Analysis, type ListStatus, type UnplacedItem } from './analysis'
export { estimateDuels } from './estimate'
export { nextDuel, type Duel } from './scheduler'
export { engineInput } from './log'
export { addItems, deleteAnswer, deleteItem, flipAnswer, replaceAnswers, startOver, undo, type LogChange } from './lifecycle'
export {
  ANSWER_WEIGHT,
  confidence,
  confidenceLevel,
  INHERITED_WEIGHT,
  LEVELS,
  LOCAL_DISTANCE,
  nextRefineDuel,
  REFINE_TARGET,
  rankingConfidence,
  towardTarget,
  type ConfidenceLevel,
  type LocalPair,
  type RankingConfidence,
} from './confidence'
export type { Pair } from './pairs'
