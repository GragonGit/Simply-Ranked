import { getImage } from './images'
import { SCHEMA_VERSION } from './migrations'
import type { Item, RankingList, Timestamp } from './schema'

/** A file with one list or with all of them (docs/DESIGN.md §7.1). */
export interface ExportFile {
  app: 'simply-ranked'
  kind: 'list' | 'backup'
  schemaVersion: number
  appVersion: string
  exportedAt: Timestamp
  lists: RankingList[]
  /** The uploaded images by key, as data URLs. */
  images: Record<string, string>
}

export interface ExportOptions {
  /** Embeds the uploaded images. Without them, their items get no image. Image links stay either way. */
  uploads: boolean
  appVersion: string
  now?: Timestamp
}

export interface Export {
  file: ExportFile
  /** Uploaded images that couldn't be read, so their items go without. */
  missing: number
}

export async function createExport(kind: ExportFile['kind'], lists: readonly RankingList[], { uploads, appVersion, now = Date.now() }: ExportOptions): Promise<Export> {
  const keys = uploads ? [...new Set(lists.flatMap(list => list.items.flatMap(storedKey)))] : []
  const read = await Promise.all(keys.map(async key => [key, await embedded(key)] as const))
  const images = Object.fromEntries(read.filter((entry): entry is readonly [string, string] => entry[1] !== null))
  return {
    file: {
      app: 'simply-ranked',
      kind,
      schemaVersion: SCHEMA_VERSION,
      appVersion,
      exportedAt: now,
      // An upload that isn't in the file would point nowhere once imported.
      lists: lists.map(list => ({ ...list, items: list.items.map(item => (storedKey(item).every(key => key in images) ? item : withoutImage(item))) })),
      images,
    },
    missing: keys.length - Object.keys(images).length,
  }
}

/**
 * "simply-ranked-pizza-toppings-2026-12-19.json", from a list's title or "backup", and the local date. A `tag`
 * like "provisional" goes before the date.
 */
export function exportFileName(subject: string, at: Date, extension = 'json', tag?: string): string {
  const date = [at.getFullYear(), at.getMonth() + 1, at.getDate()].map(part => String(part).padStart(2, '0')).join('-')
  return `simply-ranked-${slug(subject) || 'list'}${tag ? `-${tag}` : ''}-${date}.${extension}`
}

/** Lowercase ASCII words joined by "-", accents dropped. Whatever has no such letters, e.g. Japanese, is left out. */
function slug(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '')
}

const storedKey = (item: Item) => (item.image?.kind === 'stored' ? [item.image.key] : [])

function withoutImage(item: Item): Item {
  const { image: _, ...rest } = item
  return rest
}

/** The upload as a data URL, or null if it's gone or can't be read, e.g. because the browser blocks IndexedDB. */
async function embedded(key: string): Promise<string | null> {
  try {
    const image = await getImage(key)
    return image ? `data:${image.type};base64,${base64(new Uint8Array(await image.blob.arrayBuffer()))}` : null
  }
  catch {
    return null
  }
}

function base64(bytes: Uint8Array): string {
  let binary = ''
  // In chunks: spreading a whole image into one call can exceed the argument limit.
  for (let start = 0; start < bytes.length; start += 0x8000) binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000))
  return btoa(binary)
}
