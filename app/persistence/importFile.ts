import { z } from 'zod'
import { buildKnowledge, CycleError, EngineInputError, toEngineInput } from '../../engine'
import { LIMITS } from '../utils/limits'
import { EXCHANGE_APP, type ExchangeKind } from './exchange'
import { migrate, SchemaError } from './migrations'
import type { RankingList } from './schema'

// Reads an exported file (docs/DESIGN.md §7.1). Loaded only when something is imported, so Zod stays out
// of the start bundle. Imports stay relative, so its tests can run in plain Node.

export type ImportProblem = 'not-simply-ranked' | 'newer' | 'invalid'

export class ImportError extends Error {
  override readonly name = 'ImportError'

  constructor(readonly problem: ImportProblem, detail?: string) {
    super(detail ? `${problem}: ${detail}` : problem)
  }
}

export interface ParsedImport {
  readonly kind: ExchangeKind
  readonly lists: RankingList[]
  /** Uploaded images by key, as data URLs. */
  readonly images: Readonly<Record<string, string>>
}

const id = z.string().min(1).max(100)
const timestamp = z.number().int().nonnegative()
const text = (max: number) => z.string().trim().min(1).max(max)

const header = z.object({
  app: z.literal(EXCHANGE_APP),
  kind: z.enum(['list', 'backup']),
  schemaVersion: z.unknown(),
  lists: z.array(z.unknown()),
  images: z.record(z.string(), z.string()).default({}),
})

const image = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('url'), url: z.url({ protocol: /^https?$/ }) }),
  z.object({ kind: z.literal('stored'), key: id }),
])

const list = z.object({
  id,
  title: text(LIMITS.titleLength),
  description: z.string().trim().max(LIMITS.listDescriptionLength).optional(),
  createdAt: timestamp,
  updatedAt: timestamp,
  items: z.array(z.object({
    id,
    name: text(LIMITS.itemNameLength),
    description: z.string().trim().max(LIMITS.itemDescriptionLength).optional(),
    image: image.optional(),
    createdAt: timestamp,
  })).max(LIMITS.maxItems),
  order: z.array(id),
  log: z.array(z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('answer'), id, winner: id, loser: id, source: z.enum(['duel', 'refine', 'inherited', 'import']), at: timestamp }),
    z.object({ kind: z.literal('skip'), id, a: id, b: id, at: timestamp }),
  ])),
  refine: z.object({ startedAt: timestamp, asked: z.array(z.tuple([id, id])) }).nullable(),
  previousRanking: z.object({ rankedAt: timestamp, order: z.array(id) }).nullable(),
})

/** Rules Zod can't express: the order holds every item once and item names are unique. */
function checkConsistency(parsed: RankingList) {
  const ids = parsed.items.map(item => item.id)
  const names = parsed.items.map(item => item.name.toLocaleLowerCase())
  if (new Set(ids).size !== ids.length) throw new ImportError('invalid', `duplicate item ids in "${parsed.id}"`)
  if (new Set(names).size !== names.length) throw new ImportError('invalid', `duplicate item names in "${parsed.id}"`)
  if (parsed.order.length !== ids.length || !parsed.order.every(item => ids.includes(item))) {
    throw new ImportError('invalid', `order and items differ in "${parsed.id}"`)
  }
}

/** Empty descriptions are left out, like the app does when saving. */
function tidy(parsed: z.infer<typeof list>): RankingList {
  const { description, ...rest } = parsed
  return {
    ...rest,
    ...(description ? { description } : {}),
    items: parsed.items.map(({ description: itemDescription, ...item }) => ({ ...item, ...(itemDescription ? { description: itemDescription } : {}) })),
  }
}

/** The cycle in a list's answers, or null. Other engine errors mean the file is broken. */
export function findCycle(candidate: RankingList): CycleError | null {
  try {
    buildKnowledge(toEngineInput(candidate))
    return null
  }
  catch (error) {
    if (error instanceof CycleError) return error
    if (error instanceof EngineInputError) throw new ImportError('invalid', error.message)
    throw error
  }
}

/** Parses, migrates and validates a file. Cycles are left in: the import flow resolves them with the user. */
export function parseImport(content: string): ParsedImport {
  let json: unknown
  try {
    json = JSON.parse(content)
  }
  catch {
    throw new ImportError('not-simply-ranked', 'not JSON')
  }

  const file = header.safeParse(json)
  if (!file.success) {
    const isOurs = typeof json === 'object' && json !== null && (json as { app?: unknown }).app === EXCHANGE_APP
    throw new ImportError(isOurs ? 'invalid' : 'not-simply-ranked', file.error.message)
  }

  let migrated: unknown[]
  try {
    migrated = migrate(file.data.lists, file.data.schemaVersion)
  }
  catch (error) {
    if (error instanceof SchemaError) throw new ImportError(error.reason === 'newer' ? 'newer' : 'invalid', error.message)
    throw error
  }

  const lists = migrated.map((raw) => {
    const parsed = list.safeParse(raw)
    if (!parsed.success) throw new ImportError('invalid', parsed.error.message)
    const tidied = tidy(parsed.data)
    checkConsistency(tidied)
    findCycle(tidied)
    return tidied
  })

  if (new Set(lists.map(entry => entry.id)).size !== lists.length) throw new ImportError('invalid', 'duplicate list ids')
  return { kind: file.data.kind, lists, images: file.data.images }
}
