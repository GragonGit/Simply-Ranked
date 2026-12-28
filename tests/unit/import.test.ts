import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { createExport } from '../../app/persistence/export'
import { saveImage } from '../../app/persistence/images'
import { readImport } from '../../app/persistence/import'
import type { RankingList } from '../../app/persistence/schema'
import { SCHEMA_VERSION } from '../../app/persistence/migrations'

const measure = vi.fn(async () => ({ width: 512, height: 384 }))

function pizza(): RankingList {
  return {
    id: 'pizza00001',
    title: 'Pizza',
    description: 'For Friday',
    createdAt: 1,
    updatedAt: 2,
    items: [
      { id: 'margherita', name: 'Margherita', description: 'Tomato and basil', createdAt: 1 },
      { id: 'funghi0001', name: 'Funghi', image: { kind: 'url', url: 'https://example.com/funghi.webp', position: { x: 50, y: 20 } }, createdAt: 1 },
      { id: 'marinara01', name: 'Marinara', createdAt: 1 },
    ],
    order: ['funghi0001', 'margherita', 'marinara01'],
    log: [
      { kind: 'answer', id: 'answer0001', winner: 'margherita', loser: 'funghi0001', at: 3, source: 'duel' },
      { kind: 'skip', id: 'skip000001', a: 'marinara01', b: 'margherita', at: 4 },
      { kind: 'answer', id: 'answer0002', winner: 'funghi0001', loser: 'marinara01', at: 5, source: 'refine' },
    ],
    refine: { startedAt: 4, asked: [['funghi0001', 'marinara01']] },
    previousRanking: null,
  }
}

const file = (lists: unknown[], changes: Record<string, unknown> = {}) =>
  JSON.stringify({ app: 'simply-ranked', kind: 'list', schemaVersion: SCHEMA_VERSION, appVersion: '0.25.0', exportedAt: 6, lists, images: {}, ...changes })

const refused = async (text: string) => {
  const result = await readImport(text, measure)
  return result.ok ? null : result.problem
}

describe('readImport', () => {
  it('reads an exported list back as it was, with its uploaded image', async () => {
    const key = await saveImage({ blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' }), width: 512, height: 384 })
    const list = pizza()
    list.items[2] = { ...list.items[2]!, image: { kind: 'stored', key, position: { x: 50, y: 20 } } }
    const { file: exported } = await createExport('list', [list], { uploads: true, appVersion: '0.25.0' })

    const result = await readImport(JSON.stringify(exported), measure)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.file.lists).toEqual([list])
    expect([...result.file.images.keys()]).toEqual([key])
    const image = result.file.images.get(key)!
    expect(image).toMatchObject({ width: 512, height: 384 })
    expect(image.blob.type).toBe('image/webp')
    expect([...new Uint8Array(await image.blob.arrayBuffer())]).toEqual([1, 2, 3])
  })

  it('reads every list of a backup', async () => {
    const other: RankingList = { ...pizza(), id: 'drinks0001', title: 'Drinks' }
    const result = await readImport(file([pizza(), other], { kind: 'backup' }), measure)
    expect(result.ok && result.file.lists.map(list => list.title)).toEqual(['Pizza', 'Drinks'])
    expect(result.ok && result.file).toMatchObject({ kind: 'backup', exportedAt: 6 })
  })

  it('keeps what the app leaves behind about deleted items', async () => {
    const list = { ...pizza(), refine: { startedAt: 4, asked: [['deleted001', 'margherita']] }, previousRanking: { rankedAt: 2, order: ['deleted001', 'margherita'] } }
    expect(await refused(file([list]))).toBeNull()
  })

  it('drops what it doesn\'t know', async () => {
    const list = { ...pizza(), extra: true, items: pizza().items.map(item => ({ ...item, extra: true })) }
    const result = await readImport(file([list]), measure)
    expect(result.ok && result.file.lists).toEqual([pizza()])
  })

  it.each([
    ['text', 'pizza'],
    ['a number', '42'],
    ['an array', '[]'],
    ['another app\'s file', JSON.stringify({ app: 'other', lists: [] })],
  ])('refuses %s as not one of its files', async (_, text) => {
    expect(await refused(text)).toEqual({ kind: 'not-ours' })
  })

  it('refuses a file from a newer version', async () => {
    expect(await refused(file([{ anything: true }], { schemaVersion: SCHEMA_VERSION + 1 }))).toEqual({ kind: 'newer' })
  })

  it('refuses a file without lists', async () => {
    expect(await refused(file([]))).toEqual({ kind: 'empty' })
  })

  it.each([
    ['no version', { schemaVersion: undefined }],
    ['no kind', { kind: undefined }],
    ['a kind it doesn\'t know', { kind: 'settings' }],
    ['no export time', { exportedAt: undefined }],
    ['no lists', { lists: 'all' }],
    ['images that aren\'t text', { images: { a: 1 } }],
    ['a list that isn\'t one', { lists: ['Pizza'] }],
    ['the same list twice', { lists: [pizza(), pizza()] }],
  ])('refuses a file with %s as damaged', async (_, changes) => {
    expect(await refused(file([pizza()], changes))).toEqual({ kind: 'damaged' })
  })

  it('centers the images of a file from version 1', async () => {
    const { position: _, ...image } = pizza().items[1]!.image!
    const old = { ...pizza(), items: pizza().items.map((item, index) => (index === 1 ? { ...item, image } : item)) }

    const result = await readImport(file([old], { schemaVersion: 1 }), measure)

    expect(result.ok && result.file.lists[0]!.items[1]!.image).toEqual({ ...image, position: { x: 50, y: 50 } })
  })

  const damaged = (change: (list: RankingList & Record<string, unknown>) => unknown): [string, unknown] => {
    const list = structuredClone(pizza()) as RankingList & Record<string, unknown>
    change(list)
    return [file([list]), list]
  }

  it.each([
    ['a title over 80 characters', (list: RankingList) => (list.title = 'x'.repeat(81))],
    ['a description over 500 characters', (list: RankingList) => (list.description = 'x'.repeat(501))],
    ['a wrong ID', (list: RankingList) => (list.id = 'Pizza')],
    ['a negative time', (list: RankingList) => (list.updatedAt = -1)],
    ['an item without a name', (list: RankingList) => (list.items[0]!.name = '')],
    ['an item name over 100 characters', (list: RankingList) => (list.items[0]!.name = 'x'.repeat(101))],
    ['an item description over 200 characters', (list: RankingList) => (list.items[0]!.description = 'x'.repeat(201))],
    ['two items with the same name', (list: RankingList) => (list.items[2]!.name = ' FUNGHI')],
    ['two items with the same ID', (list: RankingList) => (list.items[2]!.id = 'funghi0001')],
    ['more than 500 items', (list: RankingList) => {
      list.items = Array.from({ length: 501 }, (_, index) => ({ id: `item${String(index).padStart(6, '0')}`, name: `Item ${index}`, createdAt: 1 }))
      list.order = list.items.map(item => item.id)
      list.log = []
    }],
    ['an image link that isn\'t one', (list: RankingList) => (list.items[1]!.image = { kind: 'url', url: 'javascript:alert(1)', position: { x: 50, y: 20 } })],
    ['an image position outside of the image', (list: RankingList) => (list.items[1]!.image = { ...list.items[1]!.image!, position: { x: 50, y: 101 } })],
    ['an image without a position', (list: RankingList) => delete (list.items[1]!.image as { position?: object }).position],
    ['an upload missing from the file', (list: RankingList) => (list.items[1]!.image = { kind: 'stored', key: 'missing001', position: { x: 50, y: 20 } })],
    ['an item missing from the order', (list: RankingList) => (list.order = list.order.slice(1))],
    ['an unknown item in the order', (list: RankingList) => (list.order[0] = 'unknown001')],
    ['an item twice in the order', (list: RankingList) => (list.order[0] = 'margherita')],
    ['an answer about an unknown item', (list: RankingList) => (list.log[0] = { ...list.log[0]!, winner: 'unknown001' } as RankingList['log'][number])],
    ['a skip about an unknown item', (list: RankingList) => (list.log[1] = { ...list.log[1]!, a: 'unknown001' } as RankingList['log'][number])],
    ['an answer comparing an item with itself', (list: RankingList) => (list.log[0] = { ...list.log[0]!, loser: 'margherita' } as RankingList['log'][number])],
    ['two log entries with the same ID', (list: RankingList) => (list.log[1] = { ...list.log[1]!, id: 'answer0001' })],
    ['an answer from nowhere', (list: RankingList) => (list.log[0] = { ...list.log[0]!, source: 'guess' } as unknown as RankingList['log'][number])],
  ])('names the list with %s as damaged', async (_, change) => {
    const [text] = damaged(change)
    expect(await refused(text)).toEqual({ kind: 'damaged', list: (JSON.parse(text).lists[0] as RankingList).title })
  })

  it('can\'t name a damaged list without a title', async () => {
    expect(await refused(file([{ ...pizza(), title: '  ' }]))).toEqual({ kind: 'damaged' })
  })

  it('reads a list whose answers go in a circle, for the import to settle', async () => {
    const list = pizza()
    list.log.push({ kind: 'answer', id: 'answer0003', winner: 'marinara01', loser: 'margherita', at: 6, source: 'import' })
    const result = await readImport(file([list]), measure)
    expect(result.ok && result.file.lists).toEqual([list])
  })

  it.each([
    ['isn\'t a data URL', 'https://example.com/a.webp'],
    ['isn\'t an image', 'data:text/plain;base64,AQID'],
    ['isn\'t base64', 'data:image/webp;base64,%%%'],
    ['has a broken end', 'data:image/webp;base64,AQIDB'],
  ])('names the list with an upload that %s', async (_, url) => {
    const list = pizza()
    list.items[0] = { ...list.items[0]!, image: { kind: 'stored', key: 'upload0001', position: { x: 50, y: 20 } } }
    expect(await refused(file([list], { images: { upload0001: url } }))).toEqual({ kind: 'image', list: 'Pizza' })
  })

  it('names the list with an upload the browser can\'t decode', async () => {
    const list = pizza()
    list.items[0] = { ...list.items[0]!, image: { kind: 'stored', key: 'upload0001', position: { x: 50, y: 20 } } }
    measure.mockResolvedValueOnce(null as never)
    expect(await refused(file([list], { images: { upload0001: 'data:image/webp;base64,AQID' } }))).toEqual({ kind: 'image', list: 'Pizza' })
  })
})
