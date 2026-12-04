import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeApp, openApp, resetLists, settle } from './app-helpers'
import { en } from './messages'

const lists = () => useListsStore()
const create = (names: string[]) => lists().createList({ title: 'Seasons' }, names.map(name => ({ name })))
const cardNames = () => [...document.querySelectorAll('.duel-card__name')].map(name => name.textContent?.trim() ?? '')
const announcement = () => document.querySelector('[aria-live="polite"].duel__announcer')?.textContent?.trim()

async function press(key: string, options: KeyboardEventInit = {}, target: Element = document.body) {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options }))
  await settle()
}

beforeEach(resetLists)
afterEach(closeApp)

describe('duel screen', () => {
  it('ranks a whole list with the keyboard and then shows the list', async () => {
    const id = create(['Winter', 'Autumn', 'Summer', 'Spring'])
    await openApp(`/lists/${id}/duel`)

    for (let round = 0; round < 10 && cardNames().length; round++) {
      const [left, right] = cardNames()
      await press(left! < right! ? 'ArrowLeft' : 'ArrowRight')
    }

    await vi.waitFor(() => expect(useRouter().currentRoute.value.fullPath).toBe(`/lists/${id}`))
    await vi.waitFor(() => expect(document.body.textContent).toContain(en.ranking.ready))
    const { status, chain } = lists().analysisOf(id)
    expect(status).toBe('ranked')
    const name = (itemId: string) => lists().lists[id]!.items.find(item => item.id === itemId)!.name
    expect(chain.map(name)).toEqual(['Autumn', 'Spring', 'Summer', 'Winter'])
  })

  it('continues where it left off after a reload', async () => {
    const id = create(['a', 'b', 'c', 'd'])
    await openApp(`/lists/${id}/duel`)
    await press('ArrowLeft')
    await press('ArrowRight')

    lists().flush()
    closeApp()
    lists().$dispose()
    delete useNuxtApp().$pinia.state.value.lists
    await openApp(`/lists/${id}/duel`)

    expect(lists().lists[id]!.log).toHaveLength(2)
    expect(document.querySelector('.duel__meta')?.textContent).toContain('Duel 3')
    expect(cardNames()).toHaveLength(2)
  })

  it('picks the clicked card and counts the duels', async () => {
    const id = create(['a', 'b', 'c'])
    await openApp(`/lists/${id}/duel`)
    expect(document.querySelector('.duel__meta')?.textContent).toContain('Duel 1')

    const [left] = cardNames()
    document.querySelector<HTMLElement>('.duel-card')!.click()
    await settle()

    const [entry] = lists().lists[id]!.log
    expect(entry).toMatchObject({ kind: 'answer', source: 'duel' })
    expect(announcement()).toBe(`${left} wins.`)
    expect(document.querySelector('.duel__meta')?.textContent).toContain('Duel 2')
  })

  it('skips with Space and takes it back with Ctrl+Z', async () => {
    const id = create(['a', 'b', 'c'])
    await openApp(`/lists/${id}/duel`)
    const undo = () => [...document.querySelectorAll('button')].find(button => button.textContent?.trim() === en.duel.undo)!
    expect(undo().disabled).toBe(true)

    await press(' ')
    expect(lists().lists[id]!.log).toMatchObject([{ kind: 'skip' }])
    expect(announcement()).toBe(en.duel.announceSkip)
    expect(undo().disabled).toBe(false)

    await press('z', { ctrlKey: true })
    expect(lists().lists[id]!.log).toEqual([])
    expect(announcement()).toBe(en.duel.announceUndo)
  })

  it('explains why a skipped pair comes back', async () => {
    const id = create(['a', 'b'])
    await openApp(`/lists/${id}/duel`)
    expect(document.body.textContent).not.toContain(en.duel.reask)

    await press(' ')

    expect(document.body.textContent).toContain(en.duel.reask)
  })

  it('ignores shortcuts while a dialog is open or a field has focus', async () => {
    const id = create(['a', 'b'])
    await openApp(`/lists/${id}/duel`)

    const field = document.createElement('input')
    document.body.append(field)
    await press('ArrowLeft', {}, field)
    field.remove()

    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    document.body.append(dialog)
    await press('ArrowLeft')
    dialog.remove()

    expect(lists().lists[id]!.log).toEqual([])
  })

  it('leaves with Escape and keeps the answers so far', async () => {
    const id = create(['a', 'b', 'c'])
    await openApp(`/lists/${id}/duel`)
    await press('ArrowLeft')

    await press('Escape')

    await vi.waitFor(() => expect(useRouter().currentRoute.value.path).toBe(`/lists/${id}`))
    expect(lists().lists[id]!.log).toHaveLength(1)
  })

  it('asks for more items when there are too few', async () => {
    const id = create(['a'])
    await openApp(`/lists/${id}/duel`)

    expect(document.body.textContent).toContain(en.list.tooFew)
    expect(document.querySelector('.duel-card')).toBeNull()
  })

  it('says so when a list does not exist', async () => {
    await openApp('/lists/nope/duel')

    expect(document.querySelector('h1')?.textContent).toContain(en.list.notFound.title)
  })
})
