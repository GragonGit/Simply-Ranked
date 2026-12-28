/** The version of the stored data (docs/DESIGN.md §5.4). Raise it with every migration. */
export const SCHEMA_VERSION = 2

/** Upgrades one list by one version. It gets the list as stored, without its `schemaVersion`. */
export type Migration = (list: Record<string, unknown>) => Record<string, unknown>

/** By the version they upgrade from: `migrations[1]` turns a v1 list into v2. */
export const migrations: Readonly<Record<number, Migration>> = {
  1: withImagePositions,
}

/** Images had no position before. They were always cropped around their center. */
function withImagePositions(list: Record<string, unknown>) {
  const items = list.items as { image?: object }[]
  return { ...list, items: items.map(item => (item.image ? { ...item, image: { ...item.image, position: { x: 50, y: 50 } } } : item)) }
}

/** The data was saved by a newer version of the app, which this one can't read. */
export class NewerSchemaError extends Error {
  constructor(readonly version: number) {
    super(`Schema version ${version} is newer than this app can read`)
    this.name = 'NewerSchemaError'
  }
}

export const isSchemaVersion = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 1

/**
 * Brings a list saved with schema `version` up to `target`, one version at a time. Throws a
 * NewerSchemaError if it's newer than `target`.
 */
export function migrateList(
  list: Record<string, unknown>,
  version: number,
  steps: Readonly<Record<number, Migration>> = migrations,
  target = SCHEMA_VERSION,
): Record<string, unknown> {
  if (version > target) throw new NewerSchemaError(version)
  let migrated = list
  for (let from = version; from < target; from++) {
    const step = steps[from]
    if (!step) throw new Error(`No migration from schema version ${from}`)
    migrated = step(migrated)
  }
  return migrated
}
