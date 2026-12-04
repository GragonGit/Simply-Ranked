import { BitMatrix } from './bitset'
import { suggestDrop } from './confidence'
import { CycleError } from './errors'
import { buildGraph, indexOfItem, pathEdges, shortestPath, type AnswerGraph } from './graph'
import type { EngineInput, ItemId } from './types'

/** What the answers imply: the answer graph and its transitive closure (docs/DESIGN.md §4.2). */
export interface Knowledge {
  readonly graph: AnswerGraph
  /** `reach.has(a, b)`: a is better than b, directly or through a chain of answers (indices). */
  readonly reach: BitMatrix
}

/** Throws an EngineInputError for inconsistent input and a CycleError if the answers contain a cycle. */
export function buildKnowledge(input: EngineInput): Knowledge {
  const graph = buildGraph(input)
  return { graph, reach: transitiveClosure(graph) }
}

/** Whether `a` is known to be better than `b`. */
export function isBetter(knowledge: Knowledge, a: ItemId, b: ItemId): boolean {
  return knowledge.reach.has(indexOfItem(knowledge.graph, a), indexOfItem(knowledge.graph, b))
}

/** Whether the order of `a` and `b` is known, either way. */
export function comparable(knowledge: Knowledge, a: ItemId, b: ItemId): boolean {
  return isBetter(knowledge, a, b) || isBetter(knowledge, b, a)
}

/**
 * Every item reaches its children and everything they reach. Visiting items in reverse topological
 * order means the children's rows are complete before they are merged in.
 */
function transitiveClosure(graph: AnswerGraph): BitMatrix {
  const order = topologicalOrder(graph)
  const reach = new BitMatrix(graph.ids.length)

  for (let position = order.length - 1; position >= 0; position--) {
    const node = order[position]!
    for (const child of graph.children[node]!) {
      reach.set(node, child)
      reach.orRow(node, child)
    }
  }
  return reach
}

/** Kahn's algorithm: winners before losers. Throws a CycleError if the answers contain a cycle. */
function topologicalOrder(graph: AnswerGraph): number[] {
  const size = graph.ids.length
  const incoming = new Uint32Array(size)
  for (const children of graph.children) {
    for (const child of children) incoming[child]!++
  }

  const order: number[] = []
  for (let node = 0; node < size; node++) {
    if (incoming[node] === 0) order.push(node)
  }
  for (let head = 0; head < order.length; head++) {
    for (const child of graph.children[order[head]!]!) {
      if (--incoming[child]! === 0) order.push(child)
    }
  }

  if (order.length < size) {
    const node = nodeOnCycle(graph, incoming)
    const cycle = pathEdges(graph, shortestPath(graph, node, node)!)
    throw new CycleError(cycle, suggestDrop(graph, cycle))
  }
  return order
}

/**
 * An item on a cycle. Kahn's algorithm leaves exactly the items that are on a cycle or below one, each
 * with a remaining parent among them. Walking from parent to parent must therefore run in a circle.
 */
function nodeOnCycle(graph: AnswerGraph, incoming: Uint32Array): number {
  const parents: number[][] = graph.ids.map(() => [])
  graph.children.forEach((children, parent) => {
    for (const child of children) parents[child]!.push(parent)
  })

  const left = (node: number) => incoming[node]! > 0
  const visited = new Uint8Array(graph.ids.length)
  let node = incoming.findIndex(count => count > 0)
  while (!visited[node]) {
    visited[node] = 1
    node = parents[node]!.find(left)!
  }
  return node
}
