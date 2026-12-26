import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addImages, copyImages, deleteImages, deleteImagesExcept, getImage, ORPHAN_GRACE_MS, removeOrphans, saveImage, storedImagesSize } from '../../app/persistence/images'

/** As another tab's "delete all data" would. The open connection must step aside, or this never finishes. */
const deleteDatabase = () => new Promise<void>((resolve, reject) => {
  const deleting = indexedDB.deleteDatabase('simply-ranked')
  deleting.onsuccess = () => resolve()
  deleting.onerror = () => reject(deleting.error)
})

const webp = (content: string) => ({ blob: new Blob([content], { type: 'image/webp' }), width: 512, height: 384 })

beforeEach(deleteDatabase)

afterEach(() => {
  vi.restoreAllMocks()
})

describe('image storage', () => {
  it('stores an image and gives it back', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1000)

    const key = await saveImage(webp('summer'))
    const image = await getImage(key)

    expect(key).toMatch(/^[0-9a-z]{10}$/)
    expect(image).toMatchObject({ key, type: 'image/webp', width: 512, height: 384, bytes: 6, createdAt: 1000 })
    expect(await image!.blob.text()).toBe('summer')
  })

  it('has nothing under a key it doesn\'t know', async () => {
    expect(await getImage('unknown000')).toBeUndefined()
  })

  it('deletes images', async () => {
    const [summer, winter] = [await saveImage(webp('summer')), await saveImage(webp('winter'))]

    await deleteImages([summer])

    expect(await getImage(summer)).toBeUndefined()
    expect(await getImage(winter)).toBeDefined()
  })

  it('copies images under new keys, for a duplicated list', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1000)
    const summer = await saveImage(webp('summer'))
    now.mockReturnValue(2000)

    const copies = await copyImages([summer, summer, 'unknown000'])

    expect([...copies.keys()]).toEqual([summer])
    const copy = await getImage(copies.get(summer)!)
    expect(copy).toMatchObject({ type: 'image/webp', width: 512, height: 384, bytes: 6, createdAt: 2000 })
    expect(copy!.key).not.toBe(summer)
    expect(await copy!.blob.text()).toBe('summer')
    expect(await getImage(summer)).toMatchObject({ key: summer, createdAt: 1000 })
  })

  it('stores imported images under their own keys while those are free', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1000)
    const taken = await saveImage(webp('here already'))

    const keys = await addImages([
      { key: 'freekey001', ...webp('free') },
      { key: taken, ...webp('taken') },
      webp('no key'),
      { key: 'twice00001', ...webp('first') },
      { key: 'twice00001', ...webp('second') },
    ])

    expect(keys[0]).toBe('freekey001')
    expect(keys[3]).toBe('twice00001')
    expect(new Set(keys).size).toBe(5)
    expect(keys.every(key => /^[0-9a-z]{10}$/.test(key))).toBe(true)
    const stored = await Promise.all(keys.map(getImage))
    expect(await Promise.all(stored.map(image => image!.blob.text()))).toEqual(['free', 'taken', 'no key', 'first', 'second'])
    expect(stored[0]).toMatchObject({ type: 'image/webp', width: 512, height: 384, bytes: 4, createdAt: 1000 })
    expect(await (await getImage(taken))!.blob.text()).toBe('here already')
  })

  it('removes images no list uses, once they are a day old', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(0)
    const used = await saveImage(webp('used'))
    const orphan = await saveImage(webp('orphan'))
    now.mockReturnValue(ORPHAN_GRACE_MS)
    const fresh = await saveImage(webp('fresh'))

    expect(await removeOrphans(new Set([used]), ORPHAN_GRACE_MS + 1)).toBe(1)

    expect(await getImage(used)).toBeDefined()
    expect(await getImage(orphan)).toBeUndefined()
    expect(await getImage(fresh)).toBeDefined()
  })

  it('deletes every image but the ones to keep, however new', async () => {
    const [kept, other, fresh] = [await saveImage(webp('kept')), await saveImage(webp('other')), await saveImage(webp('fresh'))]

    await deleteImagesExcept(new Set([kept, 'unknown000']))

    expect(await getImage(kept)).toBeDefined()
    expect(await getImage(other)).toBeUndefined()
    expect(await getImage(fresh)).toBeUndefined()
  })

  it('adds up what the images take', async () => {
    expect(await storedImagesSize()).toBe(0)

    await saveImage(webp('summer'))
    await saveImage(webp('fall'))
    expect(await storedImagesSize()).toBe(10)
  })

  it('lets another tab delete the whole database, and starts over after', async () => {
    const summer = await saveImage(webp('summer'))

    await deleteDatabase()

    expect(await getImage(summer)).toBeUndefined()
    expect(await getImage(await saveImage(webp('winter')))).toBeDefined()
  })
})
