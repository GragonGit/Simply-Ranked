import { describe, expect, it } from 'vitest'
import { analyze, buildKnowledge, newRankingState, nextDuel, nextRefineDuel, type Answer, type EngineInput } from '../../engine'
import { item, seeded } from '../engine/helpers'

// docs/DESIGN.md §4.10: all engine work for one answer (closure, placement, next duel, estimate) takes
// under 16 ms for 500 items on a mid-range phone. A test machine is usually faster than that phone, but
// a busy CI runner can be slower, so this checks the full 16 ms as the generous margin. Typical: ~2 ms.
const BUDGET_MS = 16
const SIZE = 500

/** A 500-item list whose first `placed` items were ranked by binary insertion, as the scheduler does it. */
function listWith(placed: number): EngineInput {
  const ids = Array.from({ length: SIZE }, (_, index) => item(index))
  const rank = new Map(newRankingState(ids, seeded(1)).order.map((id, index) => [id, index]))
  const order = newRankingState(ids, seeded(2)).order
  const chain: string[] = []
  const answers: Answer[] = []

  for (const id of order.slice(0, placed)) {
    let lo = 0
    let hi = chain.length
    while (lo < hi) {
      const middle = (lo + hi) >>> 1
      const other = chain[middle]!
      const better = rank.get(id)! < rank.get(other)!
      answers.push({ id: `answer${answers.length}`, winner: better ? id : other, loser: better ? other : id, source: 'duel' })
      if (better) hi = middle
      else lo = middle + 1
    }
    chain.splice(lo, 0, id)
  }
  return { order, answers, skips: [] }
}

function medianMs(run: () => void): number {
  for (let warmUp = 0; warmUp < 3; warmUp++) run()
  const times = Array.from({ length: 15 }, () => {
    const start = performance.now()
    run()
    return performance.now() - start
  }).sort((a, b) => a - b)
  return times[Math.floor(times.length / 2)]!
}

describe('engine speed with 500 items', () => {
  it.each([[250], [499]])('handles one answer with %i items ranked within the budget', (placed) => {
    const list = listWith(placed)
    const answerStep = () => nextDuel(list, analyze(list, buildKnowledge(list)))

    expect(list.answers.length).toBeGreaterThan(placed)
    expect(medianMs(answerStep)).toBeLessThan(BUDGET_MS)
  })

  it('handles one Refine answer on a ranked list within the budget', () => {
    const list = listWith(SIZE)
    const refineStep = () => {
      const knowledge = buildKnowledge(list)
      const analysis = analyze(list, knowledge)
      return { analysis, duel: nextRefineDuel(knowledge, analysis, []) }
    }

    expect(refineStep().analysis.status).toBe('ranked')
    expect(medianMs(refineStep)).toBeLessThan(BUDGET_MS)
  })
})
