import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { EngineInputError } from '../../engine'
import { buildGraph, edgeKey, shortestPath } from '../../engine/graph'
import { anyAnswers, input, naiveDistances } from './helpers'

describe('buildGraph', () => {
  it('numbers the items in insertion order', () => {
    const graph = buildGraph(input(['c', 'a', 'b']))

    expect(graph.ids).toEqual(['c', 'a', 'b'])
    expect([...graph.indexOf]).toEqual([['c', 0], ['a', 1], ['b', 2]])
  })

  it('turns answers into edges and groups agreeing answers on one edge', () => {
    const graph = buildGraph(input(['a', 'b', 'c'], [['a', 'b'], ['a', 'c'], ['a', 'b']]))

    expect(graph.children).toEqual([[1, 2], [], []])
    expect(graph.edges.get(edgeKey(graph, 0, 1))?.map(answer => answer.id)).toEqual(['answer0', 'answer2'])
    expect(graph.edges.get(edgeKey(graph, 0, 2))?.map(answer => answer.id)).toEqual(['answer1'])
  })

  it.each([
    ['an item listed twice', input(['a', 'b', 'a'])],
    ['an answer with an unknown winner', input(['a'], [['x', 'a']])],
    ['an answer with an unknown loser', input(['a'], [['a', 'x']])],
    ['an answer comparing an item with itself', input(['a'], [['a', 'a']])],
    ['a skip with an unknown item', input(['a'], [], [['a', 'x']])],
    ['a skip pairing an item with itself', input(['a'], [], [['a', 'a']])],
  ])('rejects %s', (_, broken) => {
    expect(() => buildGraph(broken)).toThrow(EngineInputError)
  })
})

describe('shortestPath', () => {
  const graph = buildGraph(input(['a', 'b', 'c', 'd'], [['a', 'b'], ['b', 'c'], ['c', 'd'], ['a', 'c'], ['d', 'b']]))

  it('takes the fewest answers', () => {
    expect(shortestPath(graph, 0, 3)).toEqual([0, 2, 3])
    expect(shortestPath(graph, 0, 1)).toEqual([0, 1])
  })

  it('finds the shortest cycle through an item when start and end are the same', () => {
    expect(shortestPath(graph, 1, 1)).toEqual([1, 2, 3, 1])
  })

  it('returns null without a path', () => {
    expect(shortestPath(graph, 3, 0)).toBeNull()
    expect(shortestPath(graph, 0, 0)).toBeNull()
  })

  it('matches the reference distances, cycles included', () => {
    fc.assert(fc.property(anyAnswers, ({ size, edges, input }) => {
      const graph = buildGraph(input)
      const distance = naiveDistances(size, edges)

      for (let from = 0; from < size; from++) {
        for (let to = 0; to < size; to++) {
          const path = shortestPath(graph, from, to)
          const expected = distance[from]![to]!
          if (expected === Infinity) {
            expect(path).toBeNull()
            continue
          }
          expect(path).toHaveLength(expected + 1)
          expect(path![0]).toBe(from)
          expect(path!.at(-1)).toBe(to)
          path!.slice(1).forEach((node, step) => expect(graph.children[path![step]!]).toContain(node))
        }
      }
    }))
  })
})
