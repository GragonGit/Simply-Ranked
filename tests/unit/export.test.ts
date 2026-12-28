import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createExport, exportFileName } from '../../app/persistence/export'
import { saveImage } from '../../app/persistence/images'
import type { RankingList } from '../../app/persistence/schema'
import { SCHEMA_VERSION } from '../../app/persistence/migrations'

const deleteDatabase = () => new Promise<void>((resolve, reject) => {
  const deleting = indexedDB.deleteDatabase('simply-ranked')
  deleting.onsuccess = () => resolve()
  deleting.onerror = () => reject(deleting.error)
})

beforeEach(deleteDatabase)

afterEach(() => {
  vi.restoreAllMocks()
})

const upload = (bytes: number[]) => saveImage({ blob: new Blob([new Uint8Array(bytes)], { type: 'image/webp' }), width: 512, height: 384 })

function pizza(images: { margherita?: string, funghi?: string }): RankingList {
  return {
    id: 'pizza00001',
    title: 'Pizza',
    createdAt: 1,
    updatedAt: 2,
    items: [
      { id: 'margherita', name: 'Margherita', ...(images.margherita ? { image: { kind: 'stored', key: images.margherita, position: { x: 50, y: 20 } } } : {}), createdAt: 1 },
      { id: 'funghi0001', name: 'Funghi', ...(images.funghi ? { image: { kind: 'stored', key: images.funghi, position: { x: 50, y: 20 } } } : {}), createdAt: 1 },
      { id: 'marinara01', name: 'Marinara', image: { kind: 'url', url: 'https://example.com/marinara.webp', position: { x: 50, y: 20 } }, createdAt: 1 },
    ],
    order: ['margherita', 'funghi0001', 'marinara01'],
    log: [{ kind: 'answer', id: 'answer0001', winner: 'margherita', loser: 'funghi0001', source: 'duel', at: 3 }],
    refine: null,
    previousRanking: { rankedAt: 4, order: ['funghi0001', 'margherita', 'marinara01'] },
  }
}

describe('createExport', () => {
  it('writes the lists as they are, with the uploads as data URLs', async () => {
    const margherita = await upload([0, 1, 2, 250, 255])
    const funghi = await upload([42])
    const list = pizza({ margherita, funghi })

    const { file, missing } = await createExport('list', [list], { uploads: true, appVersion: '0.22.0', now: 5000 })

    expect(file).toEqual({
      app: 'simply-ranked',
      kind: 'list',
      schemaVersion: SCHEMA_VERSION,
      appVersion: '0.22.0',
      exportedAt: 5000,
      lists: [list],
      images: { [margherita]: 'data:image/webp;base64,AAEC+v8=', [funghi]: 'data:image/webp;base64,Kg==' },
    })
    expect(missing).toBe(0)
    expect(JSON.parse(JSON.stringify(file))).toEqual(file)
  })

  it('embeds an image once, however many items use it', async () => {
    const shared = await upload([1, 2, 3])

    const { file } = await createExport('backup', [pizza({ margherita: shared, funghi: shared }), { ...pizza({ margherita: shared }), id: 'pizza00002' }], { uploads: true, appVersion: '0.22.0' })

    expect(Object.keys(file.images)).toEqual([shared])
    expect(file.lists).toHaveLength(2)
  })

  it('leaves out the uploads on request, but keeps image links', async () => {
    const margherita = await upload([0, 1, 2])

    const { file, missing } = await createExport('list', [pizza({ margherita })], { uploads: false, appVersion: '0.22.0' })

    expect(file.images).toEqual({})
    expect(file.lists[0]!.items.map(item => item.image)).toEqual([undefined, undefined, { kind: 'url', url: 'https://example.com/marinara.webp', position: { x: 50, y: 20 } }])
    expect(file.lists[0]!.items[0]).not.toHaveProperty('image')
    expect(missing).toBe(0)
  })

  it('leaves out uploads that are gone, and counts them', async () => {
    const margherita = await upload([7])

    const { file, missing } = await createExport('list', [pizza({ margherita, funghi: 'gone000001' })], { uploads: true, appVersion: '0.22.0' })

    expect(Object.keys(file.images)).toEqual([margherita])
    expect(file.lists[0]!.items[0]!.image).toEqual({ kind: 'stored', key: margherita, position: { x: 50, y: 20 } })
    expect(file.lists[0]!.items[1]).not.toHaveProperty('image')
    expect(missing).toBe(1)
  })

  it('still exports when the browser blocks IndexedDB', async () => {
    vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      const opening = {} as IDBOpenDBRequest
      queueMicrotask(() => opening.onerror?.(new Event('error')))
      return opening
    })

    const { file, missing } = await createExport('list', [pizza({ margherita: 'image00001' })], { uploads: true, appVersion: '0.22.0' })

    expect(file.images).toEqual({})
    expect(file.lists[0]!.items[0]).not.toHaveProperty('image')
    expect(missing).toBe(1)
  })

  it('embeds large images whole', async () => {
    const bytes = Array.from({ length: 100_000 }, (_, index) => index % 256)
    const key = await upload(bytes)

    const { file } = await createExport('list', [pizza({ margherita: key })], { uploads: true, appVersion: '0.22.0' })

    const decoded = Uint8Array.from(atob(file.images[key]!.split(',')[1]!), char => char.charCodeAt(0))
    expect([...decoded]).toEqual(bytes)
  })
})

describe('exportFileName', () => {
  const on = new Date(2026, 11, 9, 23, 30)

  it.each([
    ['Pizza toppings', 'pizza-toppings'],
    ['  Best of 2026!! ', 'best-of-2026'],
    ['Äpfel & Birnen', 'apfel-birnen'],
    ['Große Straße', 'grosse-strasse'],
    ['Crème brûlée', 'creme-brulee'],
    ['寿司', 'list'],
    ['backup', 'backup'],
    ['A very long title that goes on and on until it is cut', 'a-very-long-title-that-goes-on-and-on-un'],
    [`${'x'.repeat(39)} yes`, 'x'.repeat(39)],
  ])('names "%s" after %s and the local date', (subject, name) => {
    expect(exportFileName(subject, on)).toBe(`simply-ranked-${name}-2026-12-09.json`)
  })

  it('takes another extension and a tag', () => {
    expect(exportFileName('Pizza', on, 'csv')).toBe('simply-ranked-pizza-2026-12-09.csv')
    expect(exportFileName('Pizza', on, 'md', 'provisional')).toBe('simply-ranked-pizza-provisional-2026-12-09.md')
  })
})
