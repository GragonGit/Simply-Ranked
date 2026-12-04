import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { click, closeApp, itemId, openApp, openMenu, rankByName, resetLists, settle } from './app-helpers'
import { en } from './messages'

const lists = () => useListsStore()
const create = (names: string[], title = 'Pasta') => lists().createList({ title }, names.map(name => ({ name })))
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"], [role="alertdialog"]')
const statusText = () => document.querySelector('.list-page__status')?.textContent ?? ''
const itemNames = () => [...document.querySelectorAll('.item-list__name, .ranking-row__name')].map(name => name.textContent?.trim())
const toggleOf = (name: string) => [...document.querySelectorAll<HTMLElement>('.ranking-row__toggle')].find(toggle => toggle.querySelector('.ranking-row__name')?.textContent?.trim() === name)!

async function clickInDialog(text: string) {
  const button = [...dialog()!.querySelectorAll<HTMLElement>('button')].find(candidate => candidate.textContent?.trim() === text)!
  button.click()
  await settle()
}

async function typeInto(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  element.value = value
  element.dispatchEvent(new Event('input', { bubbles: true }))
  await settle()
}

beforeEach(resetLists)
afterEach(closeApp)

describe('list page', () => {
  it('says so when a list does not exist', async () => {
    await openApp('/lists/nope')

    expect(document.querySelector('h1')?.textContent).toContain(en.list.notFound.title)
  })

  it('asks for more items before ranking can start', async () => {
    await openApp(`/lists/${create(['Penne'])}`)

    expect(document.body.textContent).toContain(en.list.tooFew)
    expect(document.querySelector('.list-page__actions')?.textContent).not.toContain(en.list.start)
  })

  it('starts the ranking of a new list on the duel screen', async () => {
    const id = create(['Penne', 'Fusilli'])
    await openApp(`/lists/${id}`)

    expect(statusText()).toContain(en.status.new)
    expect(document.querySelector(`a[href="/lists/${id}/duel"]`)?.textContent?.trim()).toBe(en.list.start)
  })

  it('adds items, which puts a ranked list back in progress', async () => {
    const id = create(['a', 'b'])
    rankByName(id)
    await openApp(`/lists/${id}`)
    expect(statusText()).toContain(en.status.ranked)

    await click(en.list.addItems)
    await typeInto(dialog()!.querySelector('textarea')!, 'c\nd')
    await click(en.list.add)

    // New items are queued in random order.
    expect(itemNames().slice(0, 2)).toEqual(['a', 'b'])
    expect(itemNames().slice(2).sort()).toEqual(['c', 'd'])
    expect(statusText()).toContain(en.status['in-progress'])
    expect(statusText()).toMatch(/about \d+ duels? left/)
  })

  it('edits an item and refuses a name another item has', async () => {
    const id = create(['Penne', 'Fusilli'])
    await openApp(`/lists/${id}`)

    document.querySelector<HTMLElement>('[aria-label="Edit Penne"]')!.click()
    await settle()
    const name = dialog()!.querySelector('input')!
    await typeInto(name, 'fusilli')
    expect(dialog()!.textContent).toContain(en.list.nameTaken)

    await typeInto(name, 'Rigatoni')
    await typeInto(dialog()!.querySelector('textarea')!, 'Ridged tubes')
    await click(en.common.save)
    expect(itemNames()).toEqual(['Rigatoni', 'Fusilli'])
    expect(lists().lists[id]!.items[0]!.description).toBe('Ridged tubes')
  })

  it('deletes an item from a ranked list and says it stays ranked', async () => {
    const id = create(['a', 'b', 'c'])
    rankByName(id)
    await openApp(`/lists/${id}`)

    toggleOf('b').click()
    await settle()
    const deleteButton = document.querySelector<HTMLElement>('[aria-label="Delete b"]')!
    deleteButton.focus()
    deleteButton.click()
    await settle()
    expect(dialog()!.textContent).toContain(en.list.deleteItemRanked)
    await clickInDialog(en.common.delete)

    expect(itemNames()).toEqual(['a', 'c'])
    expect(statusText()).toContain(en.status.ranked)
    expect(document.body.textContent).toContain('"b" deleted')
    await vi.waitFor(() => expect(document.activeElement?.tagName).toBe('H1'))
  })

  it('shows a ranked list numbered, with the top 3 on the podium', async () => {
    const id = create(['a', 'b', 'c', 'd'])
    rankByName(id)
    await openApp(`/lists/${id}`)

    expect(document.querySelector('.list-page__section h2')?.textContent?.trim()).toBe(en.ranking.title)
    expect(itemNames()).toEqual(['a', 'b', 'c', 'd'])
    const rows = [...document.querySelectorAll('.ranking__row')]
    expect(rows.map(row => row.querySelector('.ranking__rank')?.textContent)).toEqual(['1', '2', '3', '4'])
    expect(rows.map(row => [1, 2, 3].find(place => row.classList.contains(`ranking__row--podium-${place}`)))).toEqual([1, 2, 3, undefined])
  })

  it('expands an item to show its direct duels', async () => {
    const id = create(['a', 'b', 'c'])
    rankByName(id)
    await openApp(`/lists/${id}`)

    const toggle = toggleOf('a')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    toggle.click()
    await settle()

    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    const details = document.getElementById(toggle.getAttribute('aria-controls')!)!
    expect(details.textContent).toContain(en.ranking.beat)
    expect(details.textContent).not.toContain(en.ranking.lostTo)
  })

  it('marks an unfinished ranking as provisional and shows where open items can go', async () => {
    const id = create(['a', 'b', 'c'])
    rankByName(id)
    lists().addItems(id, [{ name: 'd' }, { name: 'e' }])
    lists().answer(id, itemId(id, 'a'), itemId(id, 'd'))
    lists().answer(id, itemId(id, 'd'), itemId(id, 'c'))
    await openApp(`/lists/${id}`)

    const heading = document.querySelector('.list-page__section h2')?.textContent
    expect(heading).toContain(en.ranking.soFar)
    expect(heading).toContain(en.ranking.provisional)
    const unplaced = document.querySelector('.ranking__unplaced')!
    expect(unplaced.querySelector('h3')?.textContent).toContain(en.ranking.notPlaced)
    const notes = [...unplaced.querySelectorAll('.ranking-row')].map(row => [
      row.querySelector('.ranking-row__name')?.textContent?.trim(),
      row.querySelector('.ranking-row__note')?.textContent?.trim(),
    ])
    expect(Object.fromEntries(notes)).toEqual({ d: 'between #1 and #3', e: en.ranking.range.anywhere })
  })

  it('edits the list details and deletes the list', async () => {
    const id = create(['a', 'b'])
    await openApp(`/lists/${id}`)

    await openMenu(document.querySelector<HTMLElement>(`.list-page__actions [aria-label="${en.common.moreActions}"]`)!)
    await click(en.list.edit)
    await typeInto(dialog()!.querySelector('input')!, 'Noodles')
    await click(en.common.save)
    expect(document.querySelector('h1')?.textContent?.trim()).toBe('Noodles')

    await openMenu(document.querySelector<HTMLElement>(`.list-page__actions [aria-label="${en.common.moreActions}"]`)!)
    await click(en.list.delete)
    await click(en.common.delete)
    expect(lists().lists[id]).toBeUndefined()
    expect(useRouter().currentRoute.value.path).toBe('/')
  })
})
