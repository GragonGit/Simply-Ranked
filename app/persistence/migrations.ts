import { SCHEMA_VERSION } from './schema'

/** Upgrades lists by one schema version. */
export type Migration = (lists: unknown[]) => unknown[]

/**
 * The upgrades, keyed by the version they start from: `migrations[1]` turns v1 lists into v2 lists.
 * Empty while there is only schema v1 (docs/DESIGN.md §5.4).
 */
export const migrations: Readonly<Record<number, Migration>> = {}

/** Stored or imported data this app can't read. `newer` comes from a newer app version. */
export class SchemaError extends Error {
  override readonly name = 'SchemaError'

  constructor(readonly reason: 'newer' | 'unknown', readonly version: unknown) {
    super(reason === 'newer'
      ? `The data is from a newer version of Simply Ranked (schema ${String(version)}). Please update the app.`
      : `The data has an unknown schema version (${String(version)}).`)
  }
}

/** Brings lists saved with schema `version` up to the current one, one step at a time, on load and on import. */
export function migrate(lists: unknown[], version: unknown, steps = migrations, target = SCHEMA_VERSION): unknown[] {
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) throw new SchemaError('unknown', version)
  if (version > target) throw new SchemaError('newer', version)

  let current = lists
  for (let from = version; from < target; from++) {
    const step = steps[from]
    if (!step) throw new SchemaError('unknown', version)
    current = step(current)
  }
  return current
}
