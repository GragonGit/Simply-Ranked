import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Reka renders its positioned parts (menus, tooltips, popovers, …) inside a wrapper element, and teleports
// toasts into their viewport. Vue's scope attribute doesn't reach the styled element in either case, so
// scoped styles silently don't apply. Components using these parts need unscoped styles.
const POSITIONED_PARTS = /\b(?:(?:DropdownMenu|ContextMenu|Tooltip|Popover|HoverCard|Select|Combobox|Menubar|NavigationMenu)Content|ToastRoot|ToastViewport)\b/

const componentsDir = new URL('../../layers/ui/app/components/', import.meta.url)
const components = readdirSync(componentsDir)
  .filter(file => file.endsWith('.vue'))
  .map(file => ({ file, source: readFileSync(new URL(file, componentsDir), 'utf8') }))
  .filter(({ source }) => POSITIONED_PARTS.test(source))

describe('components with positioned Reka parts', () => {
  it('exist (otherwise this check would silently test nothing)', () => {
    expect(components.map(({ file }) => file)).toEqual(expect.arrayContaining(['Menu.vue', 'Tooltip.vue', 'Toast.vue', 'Toaster.vue']))
  })

  it.each(components)('$file uses unscoped styles', ({ source }) => {
    expect(source).not.toMatch(/<style[^>]*\bscoped\b/)
  })
})
