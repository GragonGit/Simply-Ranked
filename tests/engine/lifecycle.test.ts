import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  addItems,
  analyze,
  deleteAnswer,
  deleteItem,
  EngineInputError,
  engineInput,
  estimateDuels,
  flipAnswer,
  nextDuel,
  replaceAnswers,
  startOver,
  undo,
  type AnswerEntry,
  type AnswerSource,
  type ListLog,
  type LogEntry,
  type SkipEntry,
} from '../../engine'
import { rankedLog, seededRandom } from './helpers'

const answer = (winner: string, loser: string, source: AnswerSource = 'duel', id = `${winner}>${loser}`): AnswerEntry =>
  ({ kind: 'answer', id, winner, loser, source })
const skip = (a: string, b: string): SkipEntry => ({ kind: 'skip', id: `${a}?${b}`, a, b })
const list = (order: readonly string[], log: readonly LogEntry[] = []): ListLog => ({ order, log })
const stamp = (entry: Omit<AnswerEntry, 'id'>): AnswerEntry => ({ ...entry, id: 'inherited' })
const ids = (entries: readonly { id: string }[]) => entries.map(entry => entry.id)
const statusOf = (ranking: ListLog) => analyze(engineInput(ranking)).status

describe('engineInput', () => {
  it('splits the log into answers and skips, each in log order', () => {
    const log = [answer('a', 'b'), skip('b', 'c'), answer('b', 'c'), skip('a', 'c')]

    expect(engineInput(list(['a', 'b', 'c'], log))).toEqual({
      order: ['a', 'b', 'c'],
      answers: [log[0], log[2]],
      skips: [log[1], log[3]],
    })
  })
})

describe('undo', () => {
  it('takes back the newest answer or skip, one at a time', () => {
    let log: LogEntry[] = [answer('a', 'b'), skip('b', 'c'), answer('b', 'c', 'refine')]
    const undone: string[] = []
    for (let step = undo(log); step; step = undo(log)) {
      undone.push(step.undone.id)
      log = step.log
    }

    expect(undone).toEqual(['b>c', 'b?c', 'a>b'])
    expect(log).toEqual([])
  })

  it('leaves inherited and imported answers alone', () => {
    const log = [answer('c', 'd', 'import'), answer('a', 'b'), answer('b', 'c', 'inherited')]
    const step = undo(log)

    expect(ids(step!.log)).toEqual(['c>d', 'b>c'])
    expect(undo(step!.log)).toBeNull()
  })

  it('asks the undone duel again', () => {
    const before = list(['a', 'b', 'c'], [answer('a', 'b')])
    const duel = nextDuel(engineInput(before))!
    const after = list(before.order, [...before.log, answer(duel.a, duel.b)])

    expect(nextDuel(engineInput(after))).not.toEqual(duel)
    expect(nextDuel(engineInput(list(before.order, undo(after.log)!.log)))).toEqual(duel)
  })
})

describe('deleteAnswer', () => {
  const ranked = list(['a', 'b', 'c'], [answer('a', 'b'), skip('a', 'c'), answer('b', 'c')])

  it('unplaces the items that depended on it', () => {
    const log = deleteAnswer(ranked.log, 'b>c')
    const analysis = analyze(engineInput(list(ranked.order, log)))

    expect(ids(log)).toEqual(['a>b', 'a?c'])
    expect(analysis.status).toBe('in-progress')
    expect(analysis.unplaced.map(({ id }) => id)).toEqual(['c'])
  })

  it('makes a list new again when the last answer goes', () => {
    const log = deleteAnswer(deleteAnswer(ranked.log, 'a>b'), 'b>c')

    expect(statusOf(list(ranked.order, log))).toBe('new')
  })

  it('rejects an unknown answer and a skip', () => {
    expect(() => deleteAnswer(ranked.log, 'x>y')).toThrow(EngineInputError)
    expect(() => deleteAnswer(ranked.log, 'a?c')).toThrow(EngineInputError)
  })
})

describe('flipAnswer', () => {
  it('swaps winner and loser in place and keeps everything else', () => {
    const log = [answer('a', 'b'), { ...answer('b', 'c', 'refine'), at: 42 }, skip('a', 'c')]
    const flipped = flipAnswer(list(['a', 'b', 'c'], log), 'b>c')

    expect(flipped).toEqual({ ok: true, log: [log[0], { ...answer('c', 'b', 'refine', 'b>c'), at: 42 }, log[2]] })
  })

  it('ignores the flipped answer itself in the cycle check', () => {
    expect(flipAnswer(list(['a', 'b'], [answer('a', 'b')]), 'a>b')).toMatchObject({ ok: true })
  })

  it('reports the cycle the flip would close, with the flipped answer first', () => {
    const ranked = list(['a', 'b', 'c'], [answer('a', 'b'), answer('b', 'c'), answer('a', 'c')])
    const flipped = flipAnswer(ranked, 'a>c')

    expect(flipped.ok).toBe(false)
    expect(!flipped.ok && flipped.cycle.map(edge => [edge.winner, edge.loser, ids(edge.answers)])).toEqual([
      ['c', 'a', []],
      ['a', 'b', ['a>b']],
      ['b', 'c', ['b>c']],
    ])
  })

  it('counts other answers on the same pair', () => {
    const twice = list(['a', 'b'], [answer('a', 'b'), answer('a', 'b', 'refine', 'again')])
    const flipped = flipAnswer(twice, 'a>b')

    expect(!flipped.ok && flipped.cycle.map(edge => ids(edge.answers))).toEqual([[], ['again']])
  })

  it('rejects an unknown answer', () => {
    expect(() => flipAnswer(list(['a', 'b'], [skip('a', 'b')]), 'a?b')).toThrow(EngineInputError)
  })
})

describe('replaceAnswers', () => {
  const ranked = list(['a', 'b', 'c'], [answer('a', 'b'), skip('a', 'c'), answer('b', 'c'), answer('a', 'c')])

  it('removes answers and appends the fresh answers and skips', () => {
    const fresh = [answer('c', 'a', 'duel', 'new'), skip('b', 'c')]

    expect(replaceAnswers(ranked, ['a>c', 'b>c'], fresh)).toEqual({ ok: true, log: [answer('a', 'b'), skip('a', 'c'), ...fresh] })
  })

  it('reports the first fresh answer that closes a cycle, with the answers before it', () => {
    const replaced = replaceAnswers(ranked, ['a>c'], [answer('c', 'b', 'duel', 'c>b'), answer('c', 'a', 'duel', 'c>a')])

    expect(!replaced.ok && replaced.cycle.map(edge => [edge.winner, edge.loser, ids(edge.answers)])).toEqual([
      ['c', 'b', []],
      ['b', 'c', ['b>c']],
    ])
  })

  it('checks fresh answers against each other', () => {
    const fresh = [answer('a', 'b', 'duel', 'x'), answer('b', 'c', 'duel', 'y'), answer('c', 'a', 'duel', 'z')]
    const replaced = replaceAnswers(ranked, ['a>b', 'b>c', 'a>c'], fresh)

    expect(!replaced.ok && replaced.cycle.map(edge => ids(edge.answers))).toEqual([[], ['x'], ['y']])
  })

  it('leaves out IDs it doesn\'t know', () => {
    expect(replaceAnswers(ranked, ['gone'], [])).toEqual({ ok: true, log: ranked.log })
  })
})

describe('addItems', () => {
  it('appends the new items, shuffled, after the existing ones', () => {
    const order = addItems(['a', 'b'], ['x', 'y', 'z'], seededRandom(1))

    expect(order.slice(0, 2)).toEqual(['a', 'b'])
    expect(order.slice(2).toSorted()).toEqual(['x', 'y', 'z'])
  })

  it('shuffles the same way for the same seed', () => {
    const batch = Array.from({ length: 20 }, (_, index) => `item${index}`)

    expect(addItems([], batch, seededRandom(7))).toEqual(addItems([], batch, seededRandom(7)))
    expect(addItems([], batch, seededRandom(7))).not.toEqual(addItems([], batch, seededRandom(8)))
  })

  it('makes every order equally likely', () => {
    const random = seededRandom(3)
    const counts = new Map<string, number>()
    for (let run = 0; run < 6000; run++) {
      const key = addItems([], ['x', 'y', 'z'], random).join('')
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }

    // About 1000 each; the standard deviation is about 29.
    expect(counts.size).toBe(6)
    for (const count of counts.values()) expect(Math.abs(count - 1000)).toBeLessThan(150)
  })

  it('rejects items that are already in the list or come twice', () => {
    expect(() => addItems(['a'], ['a'], Math.random)).toThrow(EngineInputError)
    expect(() => addItems(['a'], ['x', 'x'], Math.random)).toThrow(EngineInputError)
  })

  it('puts a ranked list back in progress, with duels for the new items only', () => {
    const ranked = list(['a', 'b', 'c'], [answer('a', 'b'), answer('b', 'c')])
    const analysis = analyze(engineInput(list(addItems(ranked.order, ['x', 'y'], seededRandom(1)), ranked.log)))

    expect(analysis.status).toBe('in-progress')
    expect(analysis.chain).toEqual(['a', 'b', 'c'])
    expect(analysis.unplaced.map(({ id }) => id).toSorted()).toEqual(['x', 'y'])
    expect(analysis.remainingEstimate).toBe(estimateDuels(2, 3))
  })
})

describe('deleteItem', () => {
  const chain = list(['a', 'b', 'c'], [answer('a', 'b'), skip('b', 'c'), answer('b', 'c'), skip('a', 'c')])

  it('keeps a ranked list ranked with an inherited answer between the neighbors', () => {
    const rest = deleteItem(chain, 'b', stamp)

    expect(rest).toEqual({ order: ['a', 'c'], log: [skip('a', 'c'), answer('a', 'c', 'inherited', 'inherited')] })
    expect(analyze(engineInput(rest))).toMatchObject({ status: 'ranked', chain: ['a', 'c'] })
  })

  it('inherits nothing when the neighbors were answered directly', () => {
    const rest = deleteItem(list(chain.order, [...chain.log, answer('a', 'c')]), 'b', stamp)

    expect(ids(rest.log)).toEqual(['a?c', 'a>c'])
  })

  it('inherits nothing for the best or the worst item', () => {
    expect(ids(deleteItem(chain, 'a', stamp).log)).toEqual(['b?c', 'b>c'])
    expect(ids(deleteItem(chain, 'c', stamp).log)).toEqual(['a>b'])
  })

  it('removes an item from a partly ranked list as if it never existed', () => {
    const partly = list(['a', 'x', 'b', 'c'], [answer('a', 'x'), skip('c', 'a'), answer('x', 'b')])
    const rest = deleteItem(partly, 'x', stamp)

    expect(statusOf(partly)).toBe('in-progress')
    expect(rest).toEqual({ order: ['a', 'b', 'c'], log: [skip('c', 'a')] })
    expect(analyze(engineInput(rest)).unplaced.map(({ id }) => id)).toEqual(['b', 'c'])
  })

  it('removes an item from a new list', () => {
    expect(deleteItem(list(['a', 'b', 'c']), 'b', stamp)).toEqual({ order: ['a', 'c'], log: [] })
  })

  it('rejects an unknown item', () => {
    expect(() => deleteItem(chain, 'x', stamp)).toThrow(EngineInputError)
  })

  it('keeps a ranked list ranked in the same order, whichever items go one after another', () => {
    const withDeletions = rankedLog.chain(ranked => fc.tuple(
      fc.constant(ranked),
      fc.shuffledSubarray(ranked.hidden, { minLength: ranked.hidden.length - 1, maxLength: ranked.hidden.length - 1 }),
    ))

    fc.assert(fc.property(withDeletions, ([{ hidden, list: ranked }, deletions]) => {
      let current = ranked
      for (const [index, gone] of deletions.entries()) {
        const before = current.log
        current = deleteItem(current, gone, entry => ({ ...entry, id: `inherited${index}` }))
        const analysis = analyze(engineInput(current))

        expect(analysis.chain).toEqual(hidden.filter(id => current.order.includes(id)))
        expect(analysis.unplaced).toEqual([])
        expect(analysis.status).toBe(current.order.length < 2 ? 'new' : 'ranked')
        const added = current.log.filter(entry => !before.includes(entry))
        expect(added.length).toBeLessThanOrEqual(1)
        expect(added.every(entry => entry.kind === 'answer' && entry.source === 'inherited')).toBe(true)
      }
    }), { numRuns: 500 })
  })
})

describe('startOver', () => {
  it('clears the log and keeps a ranked order to compare against', () => {
    const ranked = list(['c', 'a', 'b'], [answer('a', 'b'), skip('a', 'c'), answer('b', 'c')])

    expect(startOver(ranked)).toEqual({ log: [], previousRanking: ['a', 'b', 'c'] })
  })

  it('keeps no order from a list that is not ranked', () => {
    expect(startOver(list(['a', 'b', 'c'], [answer('a', 'b')]))).toEqual({ log: [], previousRanking: null })
    expect(startOver(list(['a', 'b']))).toEqual({ log: [], previousRanking: null })
  })
})
