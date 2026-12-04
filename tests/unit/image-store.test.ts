import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanUpImages, copyStoredImage, saveUploadedImage } from '../../app/persistence/images'
import { collectOrphanImages, deleteImageDatabase, ORPHAN_GRACE_MS, openImageStore, type ImageStore, type StoredImage } from '../../app/persistence/imageStore'
import type { ImageEnvironment } from '../../app/utils/imageProcessing'

// Plain Node: its Blob survives IndexedDB's structured clone, happy-dom's doesn't.

let images: ImageStore

const image = (key: string, createdAt = 0): StoredImage => ({
  key, blob: new Blob([`image ${key}`], { type: 'image/webp' }), type: 'image/webp', width: 4, height: 3, bytes: 7, createdAt,
})

/** A browser stand-in that "encodes" every image as a small WebP. */
const webpOnly: ImageEnvironment = {
  decode: async () => ({ width: 1024, height: 768, close: () => {} }),
  render: () => ({ hasTransparency: () => false, encode: async type => new Blob(['pixels'], { type }) }),
}

beforeEach(async () => {
  images = await openImageStore(new IDBFactory())
})

afterEach(() => {
  images.close()
})

describe('image store', () => {
  it('keeps an image with its blob', async () => {
    await images.put(image('a', 5))
    const stored = await images.get('a')

    expect(stored).toMatchObject({ key: 'a', type: 'image/webp', width: 4, height: 3, bytes: 7, createdAt: 5 })
    expect(await stored!.blob.text()).toBe('image a')
    expect(await images.get('missing')).toBeUndefined()
  })

  it('lists keys and ages, and removes images', async () => {
    await images.put(image('b', 2))
    await images.put(image('a', 1))

    expect(await images.list()).toEqual([{ key: 'a', createdAt: 1 }, { key: 'b', createdAt: 2 }])
    await images.remove(['a'])
    expect((await images.list()).map(({ key }) => key)).toEqual(['b'])
  })
})

describe('orphan images', () => {
  it('deletes images no item refers to, once they are old enough', async () => {
    const now = 10 * ORPHAN_GRACE_MS
    await images.put(image('used', 0))
    await images.put(image('orphan', 0))
    await images.put(image('fresh', now - ORPHAN_GRACE_MS + 1))

    expect(await collectOrphanImages(images, new Set(['used']), now)).toEqual(['orphan'])
    expect((await images.list()).map(({ key }) => key).sort()).toEqual(['fresh', 'used'])
  })

  it('does nothing without orphans, and shrugs off a database that fails', async () => {
    await images.put(image('used', 0))

    expect(await collectOrphanImages(images, new Set(['used']))).toEqual([])
    expect(await cleanUpImages(new Set(), Promise.reject(new Error('blocked')))).toEqual([])
  })
})

describe('uploads and copies', () => {
  it('processes and stores an upload under a new key', async () => {
    const key = await saveUploadedImage(new Blob(['photo']), Promise.resolve(images), webpOnly)
    const stored = await images.get(key)

    expect(key).toMatch(/^[0-9a-z]{10}$/)
    expect(stored).toMatchObject({ type: 'image/webp', width: 512, height: 384, bytes: 6 })
    expect(await stored!.blob.text()).toBe('pixels')
  })

  it('copies an image to a new key, so lists never share one', async () => {
    await images.put(image('a', 0))
    const copy = await copyStoredImage('a', Promise.resolve(images))

    expect(copy).not.toBe('a')
    expect(await (await images.get(copy!))!.blob.text()).toBe('image a')
    expect(await images.get('a')).toBeDefined()
    expect(await copyStoredImage('missing', Promise.resolve(images))).toBeNull()
  })

  it('cleans up through the app connection', async () => {
    await images.put(image('orphan', 0))

    expect(await cleanUpImages(new Set(), Promise.resolve(images))).toEqual(['orphan'])
  })
})

describe('deleting the image database', () => {
  it('deletes every image, even while a connection is open', async () => {
    const factory = new IDBFactory()
    const onClosed = vi.fn()
    const open = await openImageStore(factory, onClosed)
    await open.put(image('a'))

    await deleteImageDatabase(factory)

    expect(onClosed).toHaveBeenCalled()
    const reopened = await openImageStore(factory)
    expect(await reopened.list()).toEqual([])
    reopened.close()
  })
})
