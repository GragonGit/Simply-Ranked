import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { en } from './messages'
import App from '~/app.vue'

// Reka menus and dialogs open and close across a few ticks.
async function settle() {
  for (let i = 0; i < 6; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

let unmount = () => {}
async function openHome() {
  const wrapper = await mountSuspended(App, { route: '/', attachTo: document.body })
  unmount = () => wrapper.unmount()
  await settle()
}

const cards = () => [...document.querySelectorAll<HTMLElement>('.list-card')]
const titles = () => cards().map(card => card.querySelector('h2')?.textContent?.trim())
const clickable = (text: string) => [...document.querySelectorAll<HTMLElement>('button, a, [role="menuitem"]')].find(element => element.textContent?.trim() === text)

async function openMenuOf(card: HTMLElement) {
  const title = card.querySelector('h2')!.textContent!.trim()
  const trigger = card.querySelector<HTMLElement>(`[aria-label="${en.home.moreActionsFor.replace('{title}', title)}"]`)!
  trigger.focus()
  trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  await settle()
}

beforeEach(() => {
  const lists = useListsStore()
  lists.allLists.forEach(list => lists.deleteList(list.id))
})

afterEach(() => {
  unmount()
  document.body.innerHTML = ''
  vi.useRealTimers()
})

describe('home page', () => {
  it('offers examples while there are no lists, and creates them in the current language', async () => {
    await openHome()
    expect(document.body.textContent).toContain(en.home.empty.title)

    clickable(en.examples.seasons.title)!.click()
    await settle()

    expect(titles()).toEqual([en.examples.seasons.title])
    expect(cards()[0]!.textContent).toContain('4 items')
    expect(cards()[0]!.textContent).toContain(en.status.new)
    expect(useListsStore().allLists[0]!.items.map(item => item.name)).toEqual(en.examples.seasons.items.split('\n'))
  })

  it('shows the most recently changed list first, with progress while in progress', async () => {
    vi.useFakeTimers({ now: 1000, toFake: ['Date'] })
    const lists = useListsStore()
    const older = lists.createList({ title: 'Older' }, [{ name: 'a' }, { name: 'b' }, { name: 'c' }])
    vi.setSystemTime(2000)
    lists.createList({ title: 'Newer' }, [{ name: 'x' }, { name: 'y' }])
    vi.setSystemTime(3000)
    const duel = lists.nextDuelOf(older)!
    lists.answer(older, duel.a, duel.b)

    await openHome()
    expect(titles()).toEqual(['Older', 'Newer'])
    const progress = cards()[0]!.querySelector('[role="progressbar"]')
    expect(progress?.getAttribute('aria-valuetext')).toMatch(/^\d+ % ranked$/)
    expect(cards()[1]!.querySelector('[role="progressbar"]')).toBeNull()
  })

  it('duplicates a list and deletes one after asking, then says so', async () => {
    useListsStore().createList({ title: 'Pasta' }, [{ name: 'Penne' }, { name: 'Fusilli' }])
    await openHome()

    await openMenuOf(cards()[0]!)
    clickable(en.home.menu.duplicateFresh)!.click()
    await settle()
    expect(titles()).toContain('Pasta (copy)')
    expect(document.body.textContent).toContain('"Pasta (copy)" created')

    const copy = () => cards().find(card => card.textContent?.includes('Pasta (copy)'))!
    await openMenuOf(copy())
    clickable(en.home.menu.delete)!.click()
    await settle()
    clickable(en.common.cancel)!.click()
    // Back on the menu button, as the menu item that opened the question is gone.
    await vi.waitFor(() => expect(document.activeElement).toBe(copy().querySelector('.list-card__menu')))

    await openMenuOf(copy())
    clickable(en.home.menu.delete)!.click()
    await settle()
    expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain('Delete "Pasta (copy)"?')

    clickable(en.common.delete)!.click()
    await settle()
    expect(titles()).toEqual(['Pasta'])
    expect(document.body.textContent).toContain('"Pasta (copy)" deleted')
    // Its menu button is gone, so focus goes on from the page heading.
    await vi.waitFor(() => expect(document.activeElement?.textContent).toBe(en.home.title))
  })
})
