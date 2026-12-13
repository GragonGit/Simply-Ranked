import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { en } from './messages'
import { estimateDuels } from '#engine'
import App from '~/app.vue'

async function settle() {
  for (let i = 0; i < 5; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

const mounted: { unmount: () => void }[] = []

async function open(id: string) {
  const wrapper = await mountSuspended(App, { route: `/lists/${id}/duel`, attachTo: document.body })
  mounted.push(wrapper)
  await settle()
  return wrapper
}

afterEach(async () => {
  useToast().dismiss()
  await settle()
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
  const lists = useListsStore()
  for (const { id } of lists.lists) lists.deleteList(id)
  await useRouter().push('/')
})

const seasons = () => useListsStore().createList({
  title: 'Seasons',
  description: 'Which season do you like best?',
  items: ['Spring', 'Summer', 'Autumn', 'Winter'].map(name => ({ name })),
})

const main = () => document.querySelector('main')!
const path = () => useRouter().currentRoute.value.path
const cards = () => [...main().querySelectorAll<HTMLElement>('.duel-card')]
const cardNames = () => cards().map(card => card.querySelector('.duel-card__name')!.textContent!.trim())
const button = (text: string) => [...main().querySelectorAll<HTMLElement>('button, a')].find(element => element.textContent?.trim() === text)!
const progress = () => main().querySelector('.duel__progress span')!.textContent!.trim()
const announcement = () => main().querySelector('.duel__announcer')!.textContent!.trim()
const hint = () => main().querySelector('.duel__hint')?.textContent?.trim()

/** The answers as winner and loser names, and the number of skips. */
function log(id: string) {
  const list = useListsStore().list(id)!
  const name = (itemId: string) => list.items.find(item => item.id === itemId)!.name
  return {
    answers: list.log.flatMap(entry => (entry.kind === 'answer' ? [`${name(entry.winner)} > ${name(entry.loser)}`] : [])),
    skips: list.log.filter(entry => entry.kind === 'skip').length,
  }
}

async function press(key: string, options: KeyboardEventInit = {}, target: Element = document.body) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options })
  target.dispatchEvent(event)
  await settle()
  return event
}

async function click(element: HTMLElement, detail = 1) {
  element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }))
  await settle()
}

describe('duel screen', () => {
  it('shows "List not found" for an unknown list', async () => {
    await open('nosuchlist')

    expect(main().querySelector('h1')?.textContent?.trim()).toBe(en.listPage.notFound.title)
  })

  it('goes to the list page when there is nothing to ask', async () => {
    const lists = useListsStore()
    const single = lists.createList({ title: 'Single', items: [{ name: 'Alone' }] })
    const ranked = lists.createList({ title: 'Pair', items: [{ name: 'A' }, { name: 'B' }] })
    const duel = lists.nextDuel(ranked.id)!
    lists.answer(ranked.id, duel.a, duel.b)

    await open(single.id)
    expect(path()).toBe(`/lists/${single.id}`)
    await open(ranked.id)
    expect(path()).toBe(`/lists/${ranked.id}`)
  })

  it('shows the next duel as two cards with the question and the progress', async () => {
    const list = seasons()
    const duel = useListsStore().nextDuel(list.id)!
    const name = (itemId: string) => list.items.find(item => item.id === itemId)!.name
    await open(list.id)

    expect(main().querySelector('h1')?.textContent?.trim()).toBe('Seasons')
    expect(main().querySelector('.duel__question')?.textContent?.trim()).toBe('Which season do you like best?')
    expect(cardNames().toSorted()).toEqual([name(duel.a), name(duel.b)].toSorted())
    expect(cards().map(card => card.getAttribute('aria-keyshortcuts'))).toEqual(['ArrowLeft', 'ArrowRight'])
    expect(progress()).toBe(`Duel 1 · ~${estimateDuels(4)} duels left`)
    expect(hint()).toBeUndefined()
    expect(document.title).toContain('Duel: Seasons')
  })

  it('picks a card by click or arrow key, and says so', async () => {
    const list = seasons()
    await open(list.id)

    let [left, right] = cardNames()
    await click(cards()[0]!)
    expect(log(list.id).answers).toEqual([`${left} > ${right}`])
    expect(announcement()).toBe(`${left} beats ${right}. Duel 2, about ${useListsStore().analysis(list.id).remainingEstimate} to go.`)

    ;[left, right] = cardNames()
    expect((await press('ArrowRight')).defaultPrevented).toBe(true)
    expect(log(list.id).answers.at(-1)).toBe(`${right} > ${left}`)
    expect(progress()).toMatch(/^Duel 3 · /)
  })

  it('ignores the second click of a double click, which would answer the next duel', async () => {
    const list = seasons()
    await open(list.id)

    await click(cards()[0]!, 2)

    expect(log(list.id).answers).toEqual([])
  })

  it('skips with Space or the button, and undoes with Ctrl+Z, ⌘+Z or the button', async () => {
    const list = seasons()
    await open(list.id)
    expect(button(en.duel.undo).hasAttribute('disabled')).toBe(true)

    await press(' ')
    expect(log(list.id).skips).toBe(1)
    expect(announcement()).toMatch(/^Skipped\. Duel 1, /)
    await click(button(en.duel.undo))
    expect(log(list.id).skips).toBe(0)
    expect(announcement()).toMatch(/^Undone\. /)

    await click(button(en.duel.skip))
    await press('ArrowLeft')
    expect(log(list.id)).toEqual({ answers: [expect.any(String)], skips: 1 })
    await press('z', { ctrlKey: true })
    await press('Z', { metaKey: true })
    expect(log(list.id)).toEqual({ answers: [], skips: 0 })
    expect(button(en.duel.undo).hasAttribute('disabled')).toBe(true)
  })

  it('brings an undone duel back on the same sides', async () => {
    const list = seasons()
    await open(list.id)
    const before = cardNames()

    await press('ArrowLeft')
    await press('z', { ctrlKey: true })

    expect(cardNames()).toEqual(before)
  })

  it('leaves with Esc or "Done for now", keeping every answer', async () => {
    const list = seasons()
    await open(list.id)
    await press('ArrowLeft')

    await press('Escape')
    expect(path()).toBe(`/lists/${list.id}`)
    expect(log(list.id).answers).toHaveLength(1)

    await open(list.id)
    expect(button(en.duel.leave).getAttribute('href')).toBe(`/lists/${list.id}`)
  })

  it('keeps the shortcuts quiet while typing, in dialogs, for held keys and with other modifiers', async () => {
    const list = seasons()
    await open(list.id)
    const field = main().appendChild(document.createElement('input'))
    const dialog = document.body.appendChild(Object.assign(document.createElement('div'), { role: 'dialog' }))
    dialog.setAttribute('role', 'dialog')

    expect((await press('ArrowLeft', {}, field)).defaultPrevented).toBe(false)
    expect((await press('ArrowLeft')).defaultPrevented).toBe(false)
    dialog.remove()
    expect((await press('ArrowLeft', { repeat: true })).defaultPrevented).toBe(true)
    await press('ArrowLeft', { shiftKey: true })
    await press('ArrowLeft', { altKey: true })
    await press('z')

    expect(log(list.id)).toEqual({ answers: [], skips: 0 })
  })

  it('lets Space press a focused button instead of skipping', async () => {
    const list = seasons()
    await open(list.id)
    const card = cards()[0]!
    card.focus()

    expect((await press(' ', {}, card)).defaultPrevented).toBe(false)
    expect(log(list.id).skips).toBe(0)
  })

  it('says when a skipped duel comes back as the only way forward', async () => {
    const list = useListsStore().createList({ title: 'Pair', items: [{ name: 'Tea' }, { name: 'Coffee' }] })
    await open(list.id)

    await press(' ')

    expect(cardNames().toSorted()).toEqual(['Coffee', 'Tea'])
    expect(hint()).toBe(en.duel.reask)
    expect(announcement()).toContain(en.duel.reask)
    await press(' ')
    expect(log(list.id).skips).toBe(2)
  })

  it('ranks the Seasons with the keyboard alone, and goes on where it left off', async () => {
    const list = seasons()
    const liked = ['Winter', 'Autumn', 'Summer', 'Spring']
    let wrapper = await open(list.id)

    for (let answered = 0; path().endsWith('/duel'); answered++) {
      expect(answered).toBeLessThan(estimateDuels(4) + 1)
      if (answered === 2) {
        const pair = cardNames().toSorted()
        wrapper.unmount()
        wrapper = await open(list.id)
        expect(cardNames().toSorted()).toEqual(pair)
        expect(progress()).toMatch(/^Duel 3 · /)
      }
      const [left, right] = cardNames()
      await press(liked.indexOf(left!) < liked.indexOf(right!) ? 'ArrowLeft' : 'ArrowRight')
    }

    const lists = useListsStore()
    expect(path()).toBe(`/lists/${list.id}`)
    expect(lists.analysis(list.id).chain.map(id => list.items.find(item => item.id === id)!.name)).toEqual(liked)
    expect(document.querySelector('.ui-toast')?.textContent).toContain(en.duel.ranked.replace('{title}', 'Seasons'))
  })
})
