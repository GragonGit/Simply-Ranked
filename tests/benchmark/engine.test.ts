import { describe, expect, it } from 'vitest'
import { analyze, buildKnowledge, nextDuel, type Answer, type EngineInput } from '../../engine'
import { item } from '../engine/helpers'

// docs/DESIGN.md §4.10: all engine work for one answer (closure, placement, next duel, estimate) takes
// under 16 ms for 500 items on a mid-range phone. A test machine is usually faster than that phone, but
// a busy CI runner can be slower, so this checks the full 16 ms as the generous margin. Typical: ~2 ms.
const BUDGET_MS = 16
const SIZE = 500

/** A seeded shuffle, so every run measures the same list. */
function shuffled<T>(items: readonly T[], seed: number): T[] {
  let state = seed
  const random = () => {
    state = (state + 0x6D2B79F5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const result = [...items]
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1))
    ;[result[index], result[other]] = [result[other]!, result[index]!]
  }
  return result
}

/** A 500-item list whose first `placed` items were ranked by binary insertion, as the scheduler does it. */
function listWith(placed: number): EngineInput {
  const ids = Array.from({ length: SIZE }, (_, index) => item(index))
  const rank = new Map(shuffled(ids, 1).map((id, index) => [id, index]))
  const order = shuffled(ids, 2)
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
})
