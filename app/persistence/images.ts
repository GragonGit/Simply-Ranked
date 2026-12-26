import { createId } from './ids'

// Uploaded images live in IndexedDB, which has far more room than localStorage (docs/DESIGN.md §5.2, §6).

const DB_NAME = 'simply-ranked'
const DB_VERSION = 1
const STORE = 'images'

/** Orphans younger than this stay: another tab may have stored the image without saving its item yet. */
export const ORPHAN_GRACE_MS = 24 * 60 * 60 * 1000

export interface StoredImage {
  readonly key: string
  readonly blob: Blob
  /** The MIME type it was encoded as. */
  readonly type: string
  readonly width: number
  readonly height: number
  readonly bytes: number
  readonly createdAt: number
}

export interface NewImage {
  readonly blob: Blob
  readonly width: number
  readonly height: number
}

/** Stores an image under a new key, which goes into the item as `{ kind: 'stored', key }`. */
export async function saveImage({ blob, width, height }: NewImage): Promise<string> {
  const key = createId()
  await write(store => store.add({ key, blob, type: blob.type, width, height, bytes: blob.size, createdAt: Date.now() }))
  return key
}

/**
 * Stores imported images (docs/DESIGN.md §7.1) and resolves to the key each one got, in order. One keeps
 * its `key` unless an image here already has it. Without a `key` it gets a new one.
 */
export async function addImages(images: readonly (NewImage & { key?: string })[]): Promise<string[]> {
  const keys: string[] = []
  const claimed = new Set<string>()
  await write((store) => {
    const add = (index: number, image: NewImage, key: string) => {
      keys[index] = key
      store.add({ key, blob: image.blob, type: image.blob.type, width: image.width, height: image.height, bytes: image.blob.size, createdAt: Date.now() })
    }
    images.forEach(({ key, ...image }, index) => {
      if (key === undefined) return add(index, image, createId())
      const existing = store.getKey(key)
      existing.onsuccess = () => {
        // Two images may want the same key, and neither is stored yet when both look.
        const free = existing.result === undefined && !claimed.has(key)
        claimed.add(key)
        add(index, image, free ? key : createId())
      }
    })
  })
  return keys
}

export async function getImage(key: string): Promise<StoredImage | undefined> {
  const db = await database()
  return request<StoredImage | undefined>(db.transaction(STORE).objectStore(STORE).get(key))
}

/** In bytes, all images together. */
export async function storedImagesSize(): Promise<number> {
  const db = await database()
  const images = await request<StoredImage[]>(db.transaction(STORE).objectStore(STORE).getAll())
  return images.reduce((total, { bytes }) => total + bytes, 0)
}

export async function deleteImages(keys: Iterable<string>): Promise<void> {
  await write((store) => {
    for (const key of keys) store.delete(key)
  })
}

/**
 * Copies images under new keys, so a duplicated list never shares an image with its original
 * (docs/DESIGN.md §6). Returns the new key for each old one. Keys without an image are left out.
 */
export async function copyImages(keys: Iterable<string>): Promise<Map<string, string>> {
  const originals = await Promise.all([...new Set(keys)].map(getImage))
  const copies = new Map<string, string>()
  await write((store) => {
    for (const original of originals) {
      if (!original) continue
      const key = createId()
      store.add({ ...original, key, createdAt: Date.now() })
      copies.set(original.key, key)
    }
  })
  return copies
}

/**
 * Deletes images no item uses any more (docs/DESIGN.md §5.6), and returns how many. `inUse` must hold
 * every key any list refers to, so it must not run while a list can't be read.
 */
export async function removeOrphans(inUse: ReadonlySet<string>, now = Date.now()): Promise<number> {
  let removed = 0
  await write((store) => {
    const cursor = store.openCursor()
    cursor.onsuccess = () => {
      if (!cursor.result) return
      const image = cursor.result.value as StoredImage
      if (!inUse.has(image.key) && image.createdAt < now - ORPHAN_GRACE_MS) {
        cursor.result.delete()
        removed++
      }
      cursor.result.continue()
    }
  })
  return removed
}

/** Deletes every image but these, however new (Replace everything, docs/DESIGN.md §7.1). */
export async function deleteImagesExcept(keep: ReadonlySet<string>): Promise<void> {
  await write((store) => {
    const cursor = store.openCursor()
    cursor.onsuccess = () => {
      if (!cursor.result) return
      if (!keep.has((cursor.result.value as StoredImage).key)) cursor.result.delete()
      cursor.result.continue()
    }
  })
}

let opened: Promise<IDBDatabase> | undefined

function database(): Promise<IDBDatabase> {
  opened ??= new Promise((resolve, reject) => {
    const opening = indexedDB.open(DB_NAME, DB_VERSION)
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE, { keyPath: 'key' })
    opening.onsuccess = () => {
      const db = opening.result
      // Another tab wants to upgrade or delete the database (e.g. "delete all data"), so step aside.
      db.onversionchange = () => {
        db.close()
        opened = undefined
      }
      resolve(db)
    }
    opening.onerror = () => {
      opened = undefined
      reject(opening.error)
    }
  })
  return opened
}

/** Runs `work` in one write transaction and resolves once everything in it is stored. */
async function write(work: (store: IDBObjectStore) => void): Promise<void> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readwrite')
    transaction.oncomplete = () => resolve()
    // A failed request or a full disk aborts the whole transaction, with the reason by then.
    transaction.onabort = () => reject(transaction.error)
    work(transaction.objectStore(STORE))
  })
}

function request<T>(pending: IDBRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    pending.onsuccess = () => resolve(pending.result as T)
    pending.onerror = () => reject(pending.error)
  })
}
