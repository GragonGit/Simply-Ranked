// Uploaded images in IndexedDB (docs/DESIGN.md §5.2 and §6): a small own wrapper, as the app needs only
// a handful of operations. Imports stay relative, so its tests can run in plain Node.

export const IMAGE_DATABASE = 'simply-ranked'
export const IMAGE_STORE = 'images'
const DATABASE_VERSION = 1

export interface StoredImage {
  readonly key: string
  readonly blob: Blob
  readonly type: string
  readonly width: number
  readonly height: number
  readonly bytes: number
  readonly createdAt: number
}

export interface ImageSummary {
  readonly key: string
  readonly createdAt: number
}

export interface ImageStore {
  put: (image: StoredImage) => Promise<void>
  get: (key: string) => Promise<StoredImage | undefined>
  remove: (keys: readonly string[]) => Promise<void>
  /** Every image's key and age, without loading the images themselves. */
  list: () => Promise<ImageSummary[]>
  close: () => void
}

const resultOf = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

const completionOf = (transaction: IDBTransaction) => new Promise<void>((resolve, reject) => {
  transaction.oncomplete = () => resolve()
  transaction.onerror = () => reject(transaction.error)
  transaction.onabort = () => reject(transaction.error)
})

/** `onClosed` runs when another tab deletes or upgrades the database; this connection is then closed. */
export async function openImageStore(factory: IDBFactory = indexedDB, onClosed?: () => void): Promise<ImageStore> {
  const request = factory.open(IMAGE_DATABASE, DATABASE_VERSION)
  request.onupgradeneeded = () => {
    request.result.createObjectStore(IMAGE_STORE, { keyPath: 'key' }).createIndex('createdAt', 'createdAt')
  }
  const database = await resultOf(request)
  // An open connection would block the other tab until this one closes.
  database.onversionchange = () => {
    database.close()
    onClosed?.()
  }

  const images = (mode: IDBTransactionMode) => {
    const transaction = database.transaction(IMAGE_STORE, mode)
    return { transaction, store: transaction.objectStore(IMAGE_STORE) }
  }

  return {
    async put(image) {
      const { transaction, store } = images('readwrite')
      store.put(image)
      await completionOf(transaction)
    },
    async get(key) {
      return await resultOf(images('readonly').store.get(key)) as StoredImage | undefined
    },
    async remove(keys) {
      const { transaction, store } = images('readwrite')
      keys.forEach(key => store.delete(key))
      await completionOf(transaction)
    },
    list() {
      const cursor = images('readonly').store.index('createdAt').openKeyCursor()
      const summaries: ImageSummary[] = []
      return new Promise((resolve, reject) => {
        cursor.onsuccess = () => {
          if (!cursor.result) return resolve(summaries)
          summaries.push({ key: String(cursor.result.primaryKey), createdAt: Number(cursor.result.key) })
          cursor.result.continue()
        }
        cursor.onerror = () => reject(cursor.error)
      })
    },
    close: () => database.close(),
  }
}

/** Images this young are never collected: another tab may have stored one whose list it hasn't saved yet. */
export const ORPHAN_GRACE_MS = 60 * 60 * 1000

/**
 * Deletes the stored images that no item refers to any more (docs/DESIGN.md §5.6), e.g. after an item
 * or list was deleted or an image replaced. Returns the deleted keys.
 */
export async function collectOrphanImages(images: ImageStore, referenced: ReadonlySet<string>, now = Date.now(), grace = ORPHAN_GRACE_MS): Promise<string[]> {
  const orphans = (await images.list())
    .filter(({ key, createdAt }) => !referenced.has(key) && now - createdAt >= grace)
    .map(({ key }) => key)
  if (orphans.length > 0) await images.remove(orphans)
  return orphans
}

/**
 * Deletes the whole image database. While another tab still holds it open, the browser finishes the
 * deletion once that tab lets go, so this doesn't wait for it.
 */
export function deleteImageDatabase(factory: IDBFactory = indexedDB): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = factory.deleteDatabase(IMAGE_DATABASE)
    request.onsuccess = () => resolve()
    request.onblocked = () => resolve()
    request.onerror = () => reject(request.error)
  })
}
