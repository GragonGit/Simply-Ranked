import { describe, expect, it } from 'vitest'
import { isSchemaVersion, migrateList, migrations, NewerSchemaError, SCHEMA_VERSION, type Migration } from '../../app/persistence/migrations'

describe('migrateList', () => {
  const steps: Record<number, Migration> = {
    1: list => ({ ...list, steps: [...(list.steps as number[]), 1] }),
    2: list => ({ ...list, steps: [...(list.steps as number[]), 2] }),
  }

  it('upgrades one version at a time, from the stored one to the newest', () => {
    expect(migrateList({ steps: [] }, 1, steps, 3)).toEqual({ steps: [1, 2] })
    expect(migrateList({ steps: [] }, 2, steps, 3)).toEqual({ steps: [2] })
  })

  it('leaves a current list as it is', () => {
    const list = { steps: [] }

    expect(migrateList(list, 3, steps, 3)).toBe(list)
  })

  it('refuses a list from a newer version', () => {
    const error = (() => {
      try {
        migrateList({}, 4, steps, 3)
      }
      catch (error) {
        return error
      }
    })()

    expect(error).toBeInstanceOf(NewerSchemaError)
    expect(error).toHaveProperty('version', 4)
  })

  it('fails when a step is missing', () => {
    expect(() => migrateList({}, 1, { 2: steps[2]! }, 3)).toThrow('No migration from schema version 1')
  })

  it('has a migration for every version before the current one', () => {
    for (let version = 1; version < SCHEMA_VERSION; version++) expect(migrations[version]).toBeTypeOf('function')
    expect(migrations[SCHEMA_VERSION]).toBeUndefined()
  })
})

describe('migrations', () => {
  it('centers every image when upgrading from version 1', () => {
    const items = [
      { name: 'Link', image: { kind: 'url', url: 'https://example.com/a.png' } },
      { name: 'Upload', image: { kind: 'stored', key: 'upload0001' } },
      { name: 'None' },
    ]

    expect(migrateList({ title: 'Pizza', items }, 1, migrations, 2)).toEqual({ title: 'Pizza', items: [
      { name: 'Link', image: { kind: 'url', url: 'https://example.com/a.png', position: { x: 50, y: 50 } } },
      { name: 'Upload', image: { kind: 'stored', key: 'upload0001', position: { x: 50, y: 50 } } },
      { name: 'None' },
    ] })
  })
})

describe('isSchemaVersion', () => {
  it('accepts whole numbers from 1', () => {
    expect([1, 2, 30].every(isSchemaVersion)).toBe(true)
    expect([0, -1, 1.5, '1', null, undefined].some(isSchemaVersion)).toBe(false)
  })
})
