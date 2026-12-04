import { processImage, type ImageEnvironment } from '../utils/imageProcessing'
import { newId } from './ids'
import { collectOrphanImages, deleteImageDatabase, openImageStore, type ImageStore } from './imageStore'

let connection: Promise<ImageStore> | null = null

/** The app's connection to the image database, opened on first use and opened again after a failure. */
export function imageStore(): Promise<ImageStore> {
  // The default factory is read inside, so a browser without IndexedDB rejects here instead of throwing.
  connection ??= openImageStore(undefined, () => (connection = null)).catch((error: unknown) => {
    connection = null
    throw error
  })
  return connection
}

/** Deletes every stored image, together with the database. */
export async function deleteAllImages(factory: IDBFactory = indexedDB) {
  const open = connection
  connection = null
  if (open) (await open.catch(() => null))?.close()
  await deleteImageDatabase(factory)
}

/** Processes an uploaded image, stores it and returns the key for `{ kind: 'stored', key }`. */
export async function saveUploadedImage(file: Blob, images = imageStore(), environment?: ImageEnvironment): Promise<string> {
  const processed = await processImage(file, environment)
  const key = newId()
  await (await images).put({ key, ...processed, bytes: processed.blob.size, createdAt: Date.now() })
  return key
}

/** Copies a stored image to a new key, so two lists never share one. Null if the image is gone. */
export async function copyStoredImage(key: string, images = imageStore()): Promise<string | null> {
  const store = await images
  const image = await store.get(key)
  if (!image) return null
  const copy = newId()
  await store.put({ ...image, key: copy, createdAt: Date.now() })
  return copy
}

/** Deletes images no item refers to. Failures are ignored: the next start tries again. */
export async function cleanUpImages(referenced: ReadonlySet<string>, images = imageStore()): Promise<string[]> {
  try {
    return await collectOrphanImages(await images, referenced)
  }
  catch {
    return []
  }
}
