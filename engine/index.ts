// The ranking engine (docs/DESIGN.md §4): pure TypeScript, IDs in and out. The app imports it as #engine.
export type { Answer, AnswerSource, CycleEdge, EngineInput, ItemId, Skip } from './types'
export { CycleError, EngineInputError } from './errors'
export { buildKnowledge, comparable, isBetter, type Knowledge } from './knowledge'
export { checkAnswer, type AnswerCheck } from './cycles'
