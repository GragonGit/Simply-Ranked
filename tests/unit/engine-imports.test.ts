import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// The engine is pure TypeScript and imports only from engine/ (docs/DESIGN.md §4.1). Its tsconfig keeps
// browser and Node globals out; this keeps packages and app code out.
const engineDir = fileURLToPath(new URL('../../engine/', import.meta.url))
const files = readdirSync(engineDir, { recursive: true, encoding: 'utf8' }).filter(file => file.endsWith('.ts'))

const IMPORT = /\b(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]|\bimport\s+['"]([^'"]+)['"]/g

describe('engine imports', () => {
  it('are checked in every engine file', () => {
    expect(files).toEqual(expect.arrayContaining(['index.ts', 'knowledge.ts']))
  })

  it.each(files)('%s imports only from engine/', (file) => {
    const source = readFileSync(join(engineDir, file), 'utf8')
    const specifiers = [...source.matchAll(IMPORT)].map(match => match[1] ?? match[2] ?? match[3]!)

    for (const specifier of specifiers) {
      const target = resolve(dirname(join(engineDir, file)), specifier)
      const outside = !specifier.startsWith('.') || relative(engineDir, target).startsWith('..')
      expect(outside, `"${specifier}" leaves engine/`).toBe(false)
    }
  })
})
