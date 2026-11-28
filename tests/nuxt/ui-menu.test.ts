import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { UiButton, UiIconButton, UiMenu, UiTooltip } from '#components'

// Reka opens, moves focus and closes across a few ticks.
async function settle() {
  for (let i = 0; i < 5; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

function press(key: string, target: Element | null = document.activeElement) {
  target?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
}

const mounted: { unmount: () => void }[] = []

async function mount(...args: Parameters<typeof mountSuspended>) {
  const wrapper = await mountSuspended(...args)
  mounted.push(wrapper)
  return wrapper
}

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
})

const menu = () => document.querySelector<HTMLElement>('[role="menu"]')
const menuItem = (label: string) => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(item => item.textContent?.trim() === label)

describe('UiMenu', () => {
  async function mountMenu(trigger: 'button' | 'icon-button' = 'button') {
    const selected = { open: vi.fn(), duplicate: vi.fn(), export: vi.fn(), delete: vi.fn() }
    const items: UiMenuItem[] = [
      { label: 'Open', onSelect: selected.open },
      { label: 'Duplicate', onSelect: selected.duplicate },
      { label: 'Export', disabled: true, onSelect: selected.export },
      { separator: true },
      { label: 'Delete', tone: 'danger', onSelect: selected.delete },
    ]
    await mount(defineComponent({
      setup: () => () => h(UiMenu, { items }, {
        trigger: () => trigger === 'button'
          ? h(UiButton, { class: 'trigger' }, () => 'Actions')
          : h(UiIconButton, { class: 'trigger', icon: 'lucide:ellipsis-vertical', label: 'List actions' }),
      }),
    }), { attachTo: document.body })

    const button = document.querySelector<HTMLElement>('.trigger')!
    return { selected, button }
  }

  it('opens from the keyboard and focuses the first item', async () => {
    const { button } = await mountMenu()
    button.focus()

    press('Enter', button)
    await settle()

    expect(menu()).not.toBeNull()
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(menuItem('Open'))
  })

  it('moves with the arrow keys, picks with Enter, then closes and returns focus', async () => {
    const { button, selected } = await mountMenu()
    button.focus()
    press('Enter', button)
    await settle()

    press('ArrowDown')
    await settle()
    expect(document.activeElement).toBe(menuItem('Duplicate'))

    press('Enter')
    await settle()

    expect(selected.duplicate).toHaveBeenCalledOnce()
    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(button)
  })

  it('skips disabled items and jumps to an item by typing its name', async () => {
    const { button } = await mountMenu()
    button.focus()
    press('Enter', button)
    await settle()

    press('ArrowDown')
    press('ArrowDown')
    await settle()
    expect(document.activeElement).toBe(menuItem('Delete'))

    press('ArrowUp')
    press('ArrowUp')
    await settle()
    press('d')
    press('e')
    await settle()
    expect(document.activeElement).toBe(menuItem('Delete'))
  })

  it('closes on Esc without picking anything', async () => {
    const { button, selected } = await mountMenu()
    button.focus()
    press('Enter', button)
    await settle()

    press('Escape')
    await settle()

    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(button)
    expect(Object.values(selected).every(spy => spy.mock.calls.length === 0)).toBe(true)
  })

  it('marks danger items and shows separators', async () => {
    const { button } = await mountMenu()
    button.focus()
    press('Enter', button)
    await settle()

    expect(menuItem('Delete')?.classList.contains('ui-menu__item--danger')).toBe(true)
    expect(menuItem('Export')?.hasAttribute('data-disabled')).toBe(true)
    expect(document.querySelectorAll('[role="separator"]')).toHaveLength(1)
  })

  it('works with an icon button as trigger, which keeps its name', async () => {
    const { button } = await mountMenu('icon-button')
    button.focus()

    press('Enter', button)
    await settle()

    expect(button.tagName).toBe('BUTTON')
    expect(button.getAttribute('aria-label')).toBe('List actions')
    expect(button.getAttribute('aria-haspopup')).toBe('menu')
    expect(menu()).not.toBeNull()
  })
})

describe('UiTooltip', () => {
  it('describes its trigger while shown on keyboard focus', async () => {
    await mount(defineComponent({
      setup: () => () => h(UiTooltip, { content: 'Sorted by your duels' }, () => h('button', { class: 'trigger' }, 'Info')),
    }), { attachTo: document.body })
    const trigger = document.querySelector<HTMLElement>('.trigger')!

    trigger.focus()
    trigger.dispatchEvent(new FocusEvent('focus'))
    await settle()

    const describedBy = trigger.getAttribute('aria-describedby')
    expect(describedBy).toBeTruthy()
    const description = document.getElementById(describedBy!)
    expect(description?.getAttribute('role')).toBe('tooltip')
    expect(description?.textContent).toBe('Sorted by your duels')
  })

  it('hides again on Esc', async () => {
    await mount(defineComponent({
      setup: () => () => h(UiTooltip, { content: 'Sorted by your duels' }, () => h('button', { class: 'trigger' }, 'Info')),
    }), { attachTo: document.body })
    const trigger = document.querySelector<HTMLElement>('.trigger')!
    trigger.focus()
    trigger.dispatchEvent(new FocusEvent('focus'))
    await settle()

    press('Escape', trigger)
    await settle()

    expect(trigger.getAttribute('aria-describedby')).toBeNull()
    expect(document.querySelector('[role="tooltip"]')).toBeNull()
  })
})

describe('UiIconButton tooltip', () => {
  it('shows its label as a tooltip', async () => {
    await mount(UiIconButton, { props: { icon: 'lucide:x', label: 'Close' }, attachTo: document.body })
    const button = document.querySelector<HTMLElement>('button')!

    button.focus()
    button.dispatchEvent(new FocusEvent('focus'))
    await settle()

    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe('Close')
  })

  it('can do without the tooltip', async () => {
    await mount(UiIconButton, { props: { icon: 'lucide:x', label: 'Close', tooltip: false }, attachTo: document.body })
    const button = document.querySelector<HTMLElement>('button')!

    button.focus()
    button.dispatchEvent(new FocusEvent('focus'))
    await settle()

    expect(document.querySelector('[role="tooltip"]')).toBeNull()
    expect(button.getAttribute('aria-label')).toBe('Close')
  })
})
