import { describe, expect, it } from 'vitest'
import { blobToDataUrl, buildExchangeFile, exportFileName, slugify, storedImageKeys } from '../../app/persistence/exchange'
import { SCHEMA_VERSION, type RankingList } from '../../app/persistence/schema'

function list(id: string, images: (string | null)[]): RankingList {
  return {
    id,
    title: id,
    createdAt: 1,
    updatedAt: 1,
    items: images.map((key, index) => ({
      id: `${id}-${index}`,
      name: `Item ${index}`,
      createdAt: 1,
      ...(key ? { image: key.startsWith('http') ? { kind: 'url' as const, url: key } : { kind: 'stored' as const, key } } : {}),
    })),
    order: images.map((_, index) => `${id}-${index}`),
    log: [],
    refine: null,
    previousRanking: null,
  }
}

describe('exchange file', () => {
  it('collects every stored image once and skips image links', () => {
    expect(storedImageKeys([list('a', ['k1', null, 'https://example.com/x.png']), list('b', ['k1', 'k2'])])).toEqual(['k1', 'k2'])
  })

  it('turns images into data URLs', async () => {
    const blob = new Blob([new Uint8Array([0, 1, 2, 250, 255])], { type: 'image/webp' })

    expect(await blobToDataUrl(blob)).toBe('data:image/webp;base64,AAEC+v8=')
  })

  it('handles images larger than one chunk', async () => {
    const bytes = new Uint8Array(100_000).map((_, index) => index % 256)
    const url = await blobToDataUrl(new Blob([bytes], { type: 'image/png' }))

    expect(Uint8Array.from(atob(url.split(',')[1]!), char => char.charCodeAt(0))).toEqual(bytes)
  })

  it('holds the format fields, the lists and the images that could be loaded', async () => {
    const lists = [list('a', ['k1', 'gone'])]
    const blob = new Blob(['x'], { type: 'image/webp' })

    const file = await buildExchangeFile('list', lists, async key => (key === 'k1' ? blob : undefined), { appVersion: '1.2.3', now: 42 })

    expect(file).toEqual({
      app: 'simply-ranked',
      kind: 'list',
      schemaVersion: SCHEMA_VERSION,
      appVersion: '1.2.3',
      exportedAt: 42,
      lists,
      images: { k1: 'data:image/webp;base64,eA==' },
    })
    expect(JSON.parse(JSON.stringify(file))).toEqual(file)
  })
})

describe('file names', () => {
  it('turns titles into short, safe slugs', () => {
    expect(slugify('Beste Käsesorten!', 'list')).toBe('beste-kasesorten')
    expect(slugify('Straße & Fluss', 'list')).toBe('strasse-fluss')
    expect(slugify('🍕🍕', 'list')).toBe('list')
    expect(slugify('a'.repeat(39) + ' bcd', 'list')).toBe('a'.repeat(39))
  })

  it('follows simply-ranked-<slug>-<yyyy-mm-dd>', () => {
    expect(exportFileName('pizza', 'json', new Date(2026, 0, 5, 23, 59))).toBe('simply-ranked-pizza-2026-01-05.json')
  })
})
