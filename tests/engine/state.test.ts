import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  addItems,
  analyze,
  canUndo,
  deleteAnswer,
  deleteItem,
  EngineInputError,
  estimateDuels,
  flipAnswer,
  newRankingState,
  startOver,
  toEngineInput,
  undo,
  type LogEntry,
  type RankingState,
} from '../../engine'
import { item, seeded, simulate, stateOf } from './helpers'

const analysisOf = (state: RankingState) => analyze(toEngineInput(state))
const make = { now: 99, newId: () => 'new' }
const describeLog = (log: readonly LogEntry[]) =>
  log.map(entry => (entry.kind === 'answer' ? `${entry.winner}>${entry.loser}:${entry.source}` : `skip ${entry.a}~${entry.b}`))

// a > b > c > d, each pair answered directly and nothing else.
const ranked = stateOf(['a', 'b', 'c', 'd'], [['a', 'b'], ['b', 'c'], ['c', 'd']])

/** A list ranked by the simulated user, as a state. */
const rankedState = fc.integer({ min: 2, max: 25 })
  .chain(size => fc.tuple(
    fc.shuffledSubarray(Array.from({ length: size }, (_, index) => item(index)), { minLength: size, maxLength: size }),
    fc.shuffledSubarray(Array.from({ length: size }, (_, index) => item(index)), { minLength: size, maxLength: size }),
  ))
  .map(([hidden, order]) => {
    const { answers } = simulate(hidden, order)
    const log: LogEntry[] = answers.map((answer, at) => ({ ...answer, kind: 'answer', at }))
    return { hidden, state: { order, log, refine: null, previousRanking: null } as RankingState }
  })

describe('toEngineInput', () => {
  it('passes every answer and only the skips whose pair has no answer', () => {
    const input = toEngineInput(stateOf(['a', 'b', 'c'], [{ skip: ['a', 'b'] }, ['b', 'a'], { skip: ['a', 'c'] }]))

    expect(input.answers.map(answer => answer.id)).toEqual(['answer1'])
    expect(input.skips.map(skip => skip.id)).toEqual(['skip2'])
  })

  it('keeps only the latest skip of a pair, ordered by when it was last skipped', () => {
    const input = toEngineInput(stateOf(['a', 'b', 'c'], [{ skip: ['a', 'b'] }, { skip: ['a', 'c'] }, { skip: ['b', 'a'] }]))

    expect(input.skips.map(skip => skip.id)).toEqual(['skip1', 'skip2'])
  })
})

describe('add items (DESIGN §4.9)', () => {
  it('creates a list in a shuffled insertion order', () => {
    const state = newRankingState(['a', 'b', 'c', 'd', 'e'], seeded(1))

    expect([...state.order].sort()).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(state.order).toEqual(newRankingState(['a', 'b', 'c', 'd', 'e'], seeded(1)).order)
    expect(state).toMatchObject({ log: [], refine: null, previousRanking: null })
  })

  it('appends a shuffled batch, so a ranked list is in progress and only the new items need duels', () => {
    const state = addItems(ranked, ['x', 'y', 'z'], seeded(7))

    expect(state.order.slice(0, 4)).toEqual(ranked.order)
    expect([...state.order.slice(4)].sort()).toEqual(['x', 'y', 'z'])
    expect(analysisOf(state).status).toBe('in-progress')
    expect(analysisOf(state).remainingEstimate).toBe(estimateDuels(3, 4))
  })

  it('rejects items that are already in the list or repeated', () => {
    expect(() => addItems(ranked, ['a'], seeded(1))).toThrow(EngineInputError)
    expect(() => addItems(ranked, ['x', 'x'], seeded(1))).toThrow(EngineInputError)
  })
})

describe('rename, edit or change an image (DESIGN §4.9)', () => {
  it('has no effect, because the ranking state holds no names, descriptions or images', () => {
    expect(Object.keys(ranked).sort()).toEqual(['log', 'order', 'previousRanking', 'refine'])
  })
})

describe('delete an item from a ranked list (DESIGN §4.9)', () => {
  it('lets the neighbors inherit their order when the item was the only link between them', () => {
    const state = deleteItem(ranked, 'b', make)

    expect(state.order).toEqual(['a', 'c', 'd'])
    expect(describeLog(state.log)).toEqual(['c>d:duel', 'a>c:inherited'])
    expect(state.log.at(-1)).toMatchObject({ id: 'new', at: 99 })
    expect(analysisOf(state)).toMatchObject({ status: 'ranked', chain: ['a', 'c', 'd'] })
  })

  it('adds nothing when the neighbors are linked anyway', () => {
    const state = deleteItem(stateOf(ranked.order, [['a', 'b'], ['b', 'c'], ['c', 'd'], ['a', 'c']]), 'b', make)

    expect(describeLog(state.log)).toEqual(['c>d:duel', 'a>c:duel'])
  })

  it('adds nothing for the first or the last item', () => {
    expect(describeLog(deleteItem(ranked, 'a', make).log)).toEqual(['b>c:duel', 'c>d:duel'])
    expect(describeLog(deleteItem(ranked, 'd', make).log)).toEqual(['a>b:duel', 'b>c:duel'])
  })

  it('forgets the item in the Refine session and the previous ranking', () => {
    const state = deleteItem(
      { ...ranked, refine: { startedAt: 1, asked: [['a', 'c'], ['b', 'd']] }, previousRanking: { rankedAt: 1, order: ['b', 'a', 'c', 'd'] } },
      'b',
      make,
    )

    expect(state.refine?.asked).toEqual([['a', 'c']])
    expect(state.previousRanking?.order).toEqual(['a', 'c', 'd'])
  })

  it('keeps any ranked list ranked, whichever item is deleted', () => {
    fc.assert(fc.property(rankedState, fc.nat(), ({ hidden, state }, pick) => {
      const removed = hidden[pick % hidden.length]!
      const analysis = analysisOf(deleteItem(state, removed, make))

      expect(analysis.chain).toEqual(hidden.filter(id => id !== removed))
      expect(analysis.status).toBe(hidden.length > 2 ? 'ranked' : 'new')
    }), { numRuns: 300 })
  })
})

describe('delete an item from a partly ranked list (DESIGN §4.9)', () => {
  it('removes it with its answers and skips, as if it never existed', () => {
    const partly = stateOf(['a', 'b', 'c', 'x'], [['a', 'b'], ['a', 'x'], { skip: ['x', 'c'] }, ['b', 'c']])
    const state = deleteItem(partly, 'a', make)

    expect(describeLog(state.log)).toEqual(['skip x~c', 'b>c:duel'])
    expect(analysisOf(state)).toEqual(analysisOf(stateOf(['b', 'c', 'x'], [{ skip: ['x', 'c'] }, ['b', 'c']])))
  })

  it('never adds answers, and can unplace items that depended on the deleted one', () => {
    // b > x > c places x; without x nothing links b and c any more.
    const state = deleteItem(stateOf(['b', 'x', 'c', 'y'], [['b', 'x'], ['x', 'c']]), 'x', make)

    expect(describeLog(state.log)).toEqual([])
    expect(analysisOf(state).unplaced.map(({ id }) => id)).toEqual(['c', 'y'])
  })

  it('rejects unknown items', () => {
    expect(() => deleteItem(ranked, 'x', make)).toThrow(EngineInputError)
  })
})

describe('delete an answer (DESIGN §4.9)', () => {
  it('removes it, and items that depended on it become unplaced', () => {
    const state = deleteAnswer(ranked, 'answer1')

    expect(describeLog(state.log)).toEqual(['a>b:duel', 'c>d:duel'])
    expect(analysisOf(state)).toMatchObject({ status: 'in-progress', chain: ['a', 'b'] })
  })

  it('rejects unknown answers and skips', () => {
    expect(() => deleteAnswer(ranked, 'nope')).toThrow(EngineInputError)
    expect(() => deleteAnswer(stateOf(['a', 'b'], [{ skip: ['a', 'b'] }]), 'skip0')).toThrow(EngineInputError)
  })
})

describe('flip an answer (DESIGN §4.9)', () => {
  it('swaps winner and loser in place', () => {
    const result = flipAnswer(ranked, 'answer1')

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.state.log[1]).toEqual({ kind: 'answer', id: 'answer1', winner: 'c', loser: 'b', source: 'duel', at: 1 })
    // a > b and c > b, c > d: nothing orders c against a any more.
    expect(analysisOf(result.state)).toMatchObject({ status: 'in-progress', chain: ['a', 'b'] })
  })

  it('ignores the original answer when checking for cycles', () => {
    expect(flipAnswer(stateOf(['a', 'b'], [['a', 'b']]), 'answer0').ok).toBe(true)
  })

  it('reports the cycle when other answers contradict the flip, and changes nothing', () => {
    const state = stateOf(['a', 'b', 'c'], [['a', 'b'], ['b', 'c'], ['a', 'c']])
    const result = flipAnswer(state, 'answer2')

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.cycle.map(edge => `${edge.winner}>${edge.loser}`)).toEqual(['c>a', 'a>b', 'b>c'])
  })

  it('finds an agreeing answer on the same pair as a conflict', () => {
    const result = flipAnswer(stateOf(['a', 'b'], [['a', 'b'], ['a', 'b', 'refine']]), 'answer1')

    expect(result.ok).toBe(false)
  })
})

describe('undo on the duel screen (DESIGN §4.9)', () => {
  it('takes back the newest answer or skip', () => {
    const state = stateOf(['a', 'b', 'c'], [['a', 'b'], { skip: ['c', 'a'] }])

    expect(canUndo(state)).toBe(true)
    const first = undo(state)
    expect(first.undone?.id).toBe('skip1')
    const second = undo(first.state)
    expect(second.undone?.id).toBe('answer0')
    expect(canUndo(second.state)).toBe(false)
    expect(undo(second.state)).toEqual({ state: second.state, undone: null })
  })

  it('never takes back inherited or imported answers', () => {
    const state = stateOf(['a', 'b', 'c'], [['a', 'b'], ['b', 'c', 'inherited'], ['a', 'c', 'import']])

    const { state: after, undone } = undo(state)
    expect(undone?.id).toBe('answer0')
    expect(describeLog(after.log)).toEqual(['b>c:inherited', 'a>c:import'])
    expect(canUndo(after)).toBe(false)
  })

  it('lets a refine pair be asked again once its answer is taken back', () => {
    const state = stateOf(['a', 'b', 'c'], [['a', 'b'], ['b', 'c'], ['a', 'c', 'refine']], {
      refine: { startedAt: 5, asked: [['b', 'a'], ['c', 'a']] },
    })

    expect(undo(state).state.refine).toEqual({ startedAt: 5, asked: [['b', 'a']] })
    expect(undo({ ...state, refine: null }).state.refine).toBeNull()
  })
})

describe('start over (DESIGN §4.9)', () => {
  it('clears answers, skips and Refine, and keeps a ranked order as the previous ranking', () => {
    const state = startOver({ ...ranked, refine: { startedAt: 1, asked: [] } })

    expect(state).toEqual({ order: ranked.order, log: [], refine: null, previousRanking: { rankedAt: 2, order: ['a', 'b', 'c', 'd'] } })
    expect(analysisOf(state).status).toBe('new')
  })

  it('keeps an older previous ranking when the list is not ranked', () => {
    const previousRanking = { rankedAt: 1, order: ['d', 'c', 'b', 'a'] }
    const state = startOver(stateOf(['a', 'b', 'c', 'd'], [['a', 'b']], { previousRanking }))

    expect(state.previousRanking).toBe(previousRanking)
  })
})
