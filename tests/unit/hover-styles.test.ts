import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// On touch screens a tap triggers :hover and leaves it stuck until the next tap elsewhere. Hover styles
// therefore go through the `hover` mixin in _mixins.sass, which limits them to devices that can hover.
const root = fileURLToPath(new URL('../../', import.meta.url))
const MIXINS = join('layers', 'ui', 'app', 'assets', 'sass', '_mixins.sass')

function stylesIn(dir: string): string[] {
  return readdirSync(join(root, dir), { recursive: true, encoding: 'utf8' })
    .filter(file => /\.(?:vue|sass|scss|css)$/.test(file))
    .map(file => join(dir, file))
}

const files = [...stylesIn('app'), ...stylesIn('layers')].filter(file => file !== MIXINS)

describe('hover styles', () => {
  it('are checked in the app and the UI layer', () => {
    expect(files.length).toBeGreaterThan(20)
  })

  it.each(files)('%s uses the hover mixin instead of a bare :hover', (file) => {
    const source = readFileSync(join(root, file), 'utf8')
    // In .vue files only the style blocks count: templates and scripts may mention hover in prose.
    const styles = file.endsWith('.vue') ? source.split('<style').slice(1).join('\n') : source

    expect(styles).not.toMatch(/:hover\b/)
  })
})
