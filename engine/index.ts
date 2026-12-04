// The ranking engine (docs/DESIGN.md §4): pure TypeScript, IDs in and out. The app imports it as #engine.
export type {
  Answer,
  AnswerEntry,
  AnswerSource,
  CycleEdge,
  EngineInput,
  ItemId,
  LogEntry,
  PreviousRanking,
  RankingState,
  RefineSession,
  Skip,
  SkipEntry,
  Timestamp,
} from './types'
export { CycleError, EngineInputError } from './errors'
export { buildKnowledge, comparable, isBetter, type Knowledge } from './knowledge'
export { checkAnswer, type AnswerCheck } from './cycles'
export { analyze, type Analysis, type ListStatus, type UnplacedItem } from './analysis'
export { estimateDuels } from './estimate'
export { nextDuel, type Duel } from './scheduler'
export {
  ANSWER_WEIGHT,
  assessRanking,
  CONFIDENCE_LEVELS,
  confidence,
  INHERITED_WEIGHT,
  LOCAL_DISTANCE,
  nextRefineDuel,
  REFINE_TARGET,
  type ConfidenceLevel,
  type ItemConfidence,
  type LocalPair,
  type RankingAssessment,
} from './confidence'
export {
  addItems,
  canUndo,
  deleteAnswer,
  deleteItem,
  flipAnswer,
  newRankingState,
  startOver,
  toEngineInput,
  undo,
  type EntryFactory,
  type FlipResult,
} from './state'
