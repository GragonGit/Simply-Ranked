import { describe, expect, it } from 'vitest'
import { buildExchangeFile, dataUrlToBlob } from '../../app/persistence/exchange'
import { findCycle, ImportError, parseImport, type ImportProblem } from '../../app/persistence/importFile'
import { SCHEMA_VERSION, type RankingList } from '../../app/persistence/schema'

const answer = (id: string, winner: string, loser: string) => ({ kind: 'answer' as const, id, winner, loser, source: 'duel' as const, at: 5 })

function list(overrides: Partial<RankingList> = {}): RankingList {
  return {
    id: 'list1',
    title: 'Pizza',
    description: 'Best ones',
    createdAt: 1,
    updatedAt: 2,
    items: [
      { id: 'a', name: 'Margherita', createdAt: 1, description: 'Classic', image: { kind: 'stored', key: 'img1' } },
      { id: 'b', name: 'Diavola', createdAt: 1, image: { kind: 'url', url: 'https://example.com/d.png' } },
      { id: 'c', name: 'Funghi', createdAt: 1 },
    ],
    order: ['b', 'a', 'c'],
    log: [answer('x1', 'a', 'b'), { kind: 'skip', id: 'x2', a: 'b', b: 'c', at: 6 }],
    refine: null,
    previousRanking: { rankedAt: 3, order: ['a', 'b', 'gone'] },
    ...overrides,
  }
}

const file = (lists: unknown[], extra: Record<string, unknown> = {}) => JSON.stringify({
  app: 'simply-ranked', kind: 'list', schemaVersion: SCHEMA_VERSION, appVersion: '0.16.0', exportedAt: 9, lists, images: {}, ...extra,
})

function problemOf(content: string): ImportProblem | undefined {
  try {
    parseImport(content)
  }
  catch (error) {
    if (error instanceof ImportError) return error.problem
    throw error
  }
}

describe('parseImport', () => {
  it('reads what the export writes, unchanged', async () => {
    const lists = [list()]
    const exported = await buildExchangeFile('backup', lists, async () => new Blob(['x'], { type: 'image/webp' }), { appVersion: '0.16.0', now: 9 })

    const parsed = parseImport(JSON.stringify(exported))

    expect(parsed).toEqual({ kind: 'backup', lists, images: exported.images })
  })

  it('drops unknown fields and empty descriptions', () => {
    const raw = { ...list(), extra: true, description: '  ', items: list().items.map(item => ({ ...item, description: '', extra: 1 })) }

    const [parsed] = parseImport(file([raw])).lists

    expect(parsed).not.toHaveProperty('extra')
    expect(parsed).not.toHaveProperty('description')
    expect(parsed!.items.every(item => !('description' in item) && !('extra' in item))).toBe(true)
  })

  it('keeps cycles in, for the import flow to resolve', () => {
    const cyclic = list({ log: [answer('x1', 'a', 'b'), answer('x2', 'b', 'c'), answer('x3', 'c', 'a')] })

    const [parsed] = parseImport(file([cyclic])).lists

    expect(findCycle(parsed!)?.cycle).toHaveLength(3)
    expect(findCycle(list())).toBeNull()
  })

  it.each([
    ['not JSON', 'nope {', 'not-simply-ranked'],
    ['another app\'s JSON', JSON.stringify({ hello: 'world' }), 'not-simply-ranked'],
    ['a newer schema', file([list()], { schemaVersion: SCHEMA_VERSION + 1 }), 'newer'],
    ['an unknown schema', file([list()], { schemaVersion: 0 }), 'invalid'],
    ['a broken header', file([list()], { kind: 'everything' }), 'invalid'],
    ['a missing title', file([list({ title: '' })]), 'invalid'],
    ['a title that is too long', file([list({ title: 'x'.repeat(81) })]), 'invalid'],
    ['an image link that is not http', file([list({ items: [{ id: 'a', name: 'A', createdAt: 1, image: { kind: 'url', url: 'javascript:alert(1)' } }], order: ['a'], log: [], previousRanking: null })]), 'invalid'],
    ['an order that misses an item', file([list({ order: ['a', 'b'] })]), 'invalid'],
    ['two items with one name', file([list({ items: list().items.map(item => ({ ...item, name: 'Same' })) })]), 'invalid'],
    ['an answer about an unknown item', file([list({ log: [answer('x1', 'a', 'zzz')] })]), 'invalid'],
    ['one list twice', file([list(), list()]), 'invalid'],
  ])('rejects %s', (_, content, problem) => {
    expect(problemOf(content)).toBe(problem)
  })
})

describe('dataUrlToBlob', () => {
  it('decodes base64 images', async () => {
    const blob = dataUrlToBlob('data:image/webp;base64,AAEC+v8=')!

    expect(blob.type).toBe('image/webp')
    expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([0, 1, 2, 250, 255])
  })

  it('refuses anything that is not a base64 image', () => {
    expect(dataUrlToBlob('data:text/html;base64,PGI+')).toBeNull()
    expect(dataUrlToBlob('https://example.com/a.png')).toBeNull()
    expect(dataUrlToBlob('data:image/png;base64,***')).toBeNull()
  })
})
