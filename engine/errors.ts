import type { CycleEdge } from './types'

/** The input breaks a rule that the stores and the import guarantee, e.g. an answer about an unknown item. */
export class EngineInputError extends Error {
  override readonly name = 'EngineInputError'
}

/**
 * The answers contain a cycle, so they can't describe an order (docs/DESIGN.md §4.6). Only imported data
 * can get here; `suggestedDrop` is the step the import's conflict dialog pre-selects.
 */
export class CycleError extends Error {
  override readonly name = 'CycleError'

  constructor(readonly cycle: readonly CycleEdge[], readonly suggestedDrop: CycleEdge) {
    super(`The answers contain a cycle: ${[...cycle.map(edge => edge.winner), cycle[0]?.winner].join(' > ')}`)
  }
}
