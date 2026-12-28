import { z } from 'zod'
import { buildKnowledge, CycleError, engineInput } from '#engine'
import { imageUrl } from '../utils/images'
import { nameKey } from '../utils/itemText'
import { LIMITS } from '../utils/limits'
import type { NewImage } from './images'
import { isSchemaVersion, migrateList, SCHEMA_VERSION } from './migrations'
import type { RankingList } from './schema'

// Reads an exported file back in (docs/DESIGN.md §7.1). It's loaded on demand, and Zod with it.

/** Why a file can't be imported. `list` is the title of the list at fault. */
export type ImportProblem
  = | { kind: 'not-ours' }
    | { kind: 'newer' }
    | { kind: 'empty' }
    | { kind: 'damaged', list?: string }
    | { kind: 'image', list: string }

export interface ImportFile {
  /** A single list's file, or a backup of all lists. */
  kind: 'list' | 'backup'
  exportedAt: number
  /** Checked and migrated, as they are in the file. Their answers may still form cycles. */
  lists: RankingList[]
  /** The uploads the lists use, by their key in the file. */
  images: Map<string, NewImage>
}

export type ImportResult = { ok: true, file: ImportFile } | { ok: false, problem: ImportProblem }

/** The size of an image, or null if it can't be decoded. */
export type Measure = (blob: Blob) => Promise<{ width: number, height: number } | null>

/**
 * Checks a file's text and decodes its uploads, without saving anything. One list that isn't right
 * refuses the whole file.
 */
export async function readImport(text: string, measure: Measure = measureImage): Promise<ImportResult> {
  let data: unknown
  try {
    data = JSON.parse(text)
  }
  catch {
    return refuse({ kind: 'not-ours' })
  }
  if (!isRecord(data) || data.app !== 'simply-ranked') return refuse({ kind: 'not-ours' })
  if (!isSchemaVersion(data.schemaVersion)) return refuse({ kind: 'damaged' })
  if (data.schemaVersion > SCHEMA_VERSION) return refuse({ kind: 'newer' })

  const file = envelope.safeParse(data)
  if (!file.success) return refuse({ kind: 'damaged' })
  if (file.data.lists.length === 0) return refuse({ kind: 'empty' })

  const lists: RankingList[] = []
  for (const raw of file.data.lists) {
    if (!isRecord(raw)) return refuse({ kind: 'damaged' })
    const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title : undefined
    const parsed = migrated(raw, data.schemaVersion)
    if (!parsed?.success) return refuse({ kind: 'damaged', list: title })
    const list: RankingList = parsed.data
    if (!consistent(list, file.data.images)) return refuse({ kind: 'damaged', list: list.title })
    lists.push(list)
  }
  if (new Set(lists.map(list => list.id)).size < lists.length) return refuse({ kind: 'damaged' })

  const images = new Map<string, NewImage>()
  for (const list of lists) {
    for (const key of list.items.flatMap(item => (item.image?.kind === 'stored' ? [item.image.key] : []))) {
      if (images.has(key)) continue
      const blob = blobOf(file.data.images[key]!)
      const size = blob && await measure(blob)
      if (!blob || !size) return refuse({ kind: 'image', list: list.title })
      images.set(key, { blob, ...size })
    }
  }
  return { ok: true, file: { kind: file.data.kind, exportedAt: file.data.exportedAt, lists, images } }
}

const refuse = (problem: ImportProblem): ImportResult => ({ ok: false, problem })

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

// The schema of docs/DESIGN.md §5.1 with the limits of §15. Keys it doesn't know are dropped.
const id = z.string().regex(/^[0-9a-z]{10}$/)
const timestamp = z.number().int().nonnegative()
const percent = z.number().min(0).max(100)
const position = z.object({ x: percent, y: percent })
const text = (max: number) => z.string().max(max).refine(value => value.trim().length > 0)

const listSchema = z.object({
  id,
  title: text(LIMITS.listTitle),
  description: z.string().max(LIMITS.listDescription).optional(),
  createdAt: timestamp,
  updatedAt: timestamp,
  items: z.array(z.object({
    id,
    name: text(LIMITS.itemName),
    description: z.string().max(LIMITS.itemDescription).optional(),
    image: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('url'), url: z.string().refine(url => imageUrl(url) !== null), position }),
      z.object({ kind: z.literal('stored'), key: id, position }),
    ]).optional(),
    createdAt: timestamp,
  })).max(LIMITS.maxItems),
  order: z.array(id),
  log: z.array(z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('answer'), id, winner: id, loser: id, at: timestamp, source: z.enum(['duel', 'refine', 'inherited', 'import']) }),
    z.object({ kind: z.literal('skip'), id, a: id, b: id, at: timestamp }),
  ])),
  // Both may name items deleted since, as the app leaves them there.
  refine: z.object({ startedAt: timestamp, asked: z.array(z.tuple([id, id])) }).nullable(),
  previousRanking: z.object({ rankedAt: timestamp, order: z.array(id) }).nullable(),
})

function migrated(raw: Record<string, unknown>, version: number) {
  try {
    return listSchema.safeParse(migrateList(raw, version))
  }
  catch {
    // A migration that trips over a list it doesn't expect.
    return null
  }
}

const envelope = z.object({
  kind: z.enum(['list', 'backup']),
  exportedAt: timestamp,
  lists: z.array(z.unknown()),
  images: z.record(z.string(), z.string()),
})

/** What the schema can't see: IDs that must match up, and names that must differ. Cycles are settled later. */
function consistent(list: RankingList, images: Readonly<Record<string, string>>): boolean {
  const ids = new Set(list.items.map(item => item.id))
  const isItem = (itemId: string) => ids.has(itemId)
  const matching = ids.size === list.items.length
    && new Set(list.items.map(item => nameKey(item.name))).size === list.items.length
    && new Set(list.order).size === list.order.length && list.order.length === ids.size && list.order.every(isItem)
    && new Set(list.log.map(entry => entry.id)).size === list.log.length
    && list.log.every(entry => (entry.kind === 'answer' ? [entry.winner, entry.loser] : [entry.a, entry.b]).every(isItem))
    && list.items.every(item => item.image?.kind !== 'stored' || Object.hasOwn(images, item.image.key))
  if (!matching) return false
  try {
    buildKnowledge(engineInput(list))
    return true
  }
  catch (error) {
    // Anything else the engine refuses, e.g. an item compared with itself.
    return error instanceof CycleError
  }
}

const DATA_URL = /^data:(image\/[\w.+-]+);base64,([A-Za-z0-9+/]*={0,2})$/

function blobOf(dataUrl: string): Blob | null {
  const [, type, base64] = DATA_URL.exec(dataUrl) ?? []
  if (!type || base64 === undefined) return null
  try {
    return new Blob([Uint8Array.from(atob(base64), char => char.charCodeAt(0))], { type })
  }
  catch {
    return null
  }
}

async function measureImage(blob: Blob): Promise<{ width: number, height: number } | null> {
  try {
    const bitmap = await createImageBitmap(blob)
    const size = { width: bitmap.width, height: bitmap.height }
    bitmap.close()
    return size
  }
  catch {
    return null
  }
}
