import { EngineInputError } from './errors'
import type { Answer, CycleEdge, EngineInput, ItemId } from './types'

/** The answers as a directed graph on dense indices `0..n-1` (insertion order), winner → loser. */
export interface AnswerGraph {
  readonly ids: readonly ItemId[]
  readonly indexOf: ReadonlyMap<ItemId, number>
  /** The items each item beat directly, each listed once. */
  readonly children: readonly (readonly number[])[]
  /** The answers behind each edge, by `edgeKey`. Agreeing answers on the same pair add up as evidence. */
  readonly edges: ReadonlyMap<number, readonly Answer[]>
  /** Each answer's place in the chronological list: lower is older. */
  readonly answerAge: ReadonlyMap<Answer, number>
}

export const edgeKey = (graph: Pick<AnswerGraph, 'ids'>, winner: number, loser: number) => winner * graph.ids.length + loser

/** The item's index, or an EngineInputError for an ID that isn't in the list. */
export function indexOfItem(graph: AnswerGraph, id: ItemId): number {
  const index = graph.indexOf.get(id)
  if (index === undefined) throw new EngineInputError(`Unknown item "${id}"`)
  return index
}

/** Maps the items to indices and the answers to edges. Throws an EngineInputError for inconsistent input. */
export function buildGraph(input: EngineInput): AnswerGraph {
  const indexOf = new Map<ItemId, number>()
  for (const id of input.order) {
    if (indexOf.has(id)) throw new EngineInputError(`Item "${id}" appears twice in the order`)
    indexOf.set(id, indexOf.size)
  }

  const graph: AnswerGraph = {
    ids: input.order,
    indexOf,
    children: input.order.map(() => []),
    edges: new Map(),
    answerAge: new Map(input.answers.map((answer, age) => [answer, age])),
  }
  const children = graph.children as number[][]
  const edges = graph.edges as Map<number, Answer[]>

  for (const answer of input.answers) {
    const winner = indexOfItem(graph, answer.winner)
    const loser = indexOfItem(graph, answer.loser)
    if (winner === loser) throw new EngineInputError(`Answer "${answer.id}" compares "${answer.winner}" with itself`)

    const key = edgeKey(graph, winner, loser)
    const agreeing = edges.get(key)
    if (agreeing) {
      agreeing.push(answer)
    }
    else {
      edges.set(key, [answer])
      children[winner]!.push(loser)
    }
  }

  for (const skip of input.skips) {
    if (indexOfItem(graph, skip.a) === indexOfItem(graph, skip.b)) {
      throw new EngineInputError(`Skip "${skip.id}" pairs "${skip.a}" with itself`)
    }
  }

  return graph
}

/**
 * The shortest chain of answer edges from `from` to `to`, as indices including both ends, or null if
 * there is none. With `from === to` it is the shortest cycle through that item.
 */
export function shortestPath(graph: AnswerGraph, from: number, to: number): number[] | null {
  const previous = new Int32Array(graph.ids.length).fill(-1)
  const queue = [from]
  previous[from] = from

  for (let head = 0; head < queue.length; head++) {
    const node = queue[head]!
    for (const child of graph.children[node]!) {
      if (child === to) {
        const path = [to]
        for (let step = node; step !== from; step = previous[step]!) path.push(step)
        path.push(from)
        return path.reverse()
      }
      if (previous[child] === -1) {
        previous[child] = node
        queue.push(child)
      }
    }
  }

  return null
}

/** The edges along a path of indices, with the answers behind each. */
export function pathEdges(graph: AnswerGraph, path: readonly number[]): CycleEdge[] {
  return path.slice(1).map((loser, step) => {
    const winner = path[step]!
    return { winner: graph.ids[winner]!, loser: graph.ids[loser]!, answers: graph.edges.get(edgeKey(graph, winner, loser))! }
  })
}
