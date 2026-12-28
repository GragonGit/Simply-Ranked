import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { de, en } from './messages'
import { UiConfirmDialog } from '#components'
import IndexPage from '~/pages/index.vue'

// Reka opens menus and dialogs, and moves focus, across a few ticks.
async function settle() {
  for (let i = 0; i < 5; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

const press = (key: string, target: Element | null = document.activeElement) =>
  target?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))

const mounted: { unmount: () => void }[] = []

/** The home page with the confirm dialog the layout provides. */
async function mountHome() {
  const wrapper = await mountSuspended(defineComponent({
    setup: () => () => [h('main', h(IndexPage)), h(UiConfirmDialog)],
  }), { attachTo: document.body })
  mounted.push(wrapper)
  return wrapper
}

const heading = () => document.querySelector('h1')

afterEach(async () => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
  const lists = useListsStore()
  for (const { id } of lists.lists) lists.deleteList(id)
  await useNuxtApp().$i18n.setLocale('en')
  vi.restoreAllMocks()
})

const buttonNamed = (text: string) => [...document.querySelectorAll<HTMLElement>('button')].find(button => button.textContent?.trim() === text)
const cards = () => [...document.querySelectorAll<HTMLElement>('.list-card')]
const cardTitled = (title: string) => cards().find(card => card.querySelector('h2')?.textContent?.trim() === title)!
const menuLabels = () => [...document.querySelectorAll('[role="menuitem"]')].map(item => item.textContent?.trim())

async function openMenu(title: string) {
  const trigger = cardTitled(title).querySelector<HTMLElement>('.list-card__actions button')!
  trigger.focus()
  press('Enter', trigger)
  await settle()
}

async function choose(title: string, label: string) {
  await openMenu(title)
  const item = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(entry => entry.textContent?.trim() === label)!
  item.focus()
  press('Enter', item)
  await settle()
}

const seasons = () => ({ title: 'Seasons', items: ['Spring', 'Summer', 'Autumn', 'Winter'].map(name => ({ name })) })

/** Every change a millisecond later than the one before, so the order of the cards is certain. Restore it before mounting. */
function tickingClock() {
  let now = 0
  return vi.spyOn(Date, 'now').mockImplementation(() => ++now)
}

const copiesOf = (title: string) => useListsStore().lists.filter(list => list.title === `${title} (copy)`)

/** Answers duels as someone who likes the items in the order they were entered. */
function answerDuels(id: string, count = Infinity) {
  const lists = useListsStore()
  const place = (itemId: string) => lists.list(id)!.items.findIndex(item => item.id === itemId)
  for (let duel = lists.nextDuel(id), done = 0; duel && done < count; duel = lists.nextDuel(id), done++) {
    const [winner, loser] = place(duel.a) < place(duel.b) ? [duel.a, duel.b] : [duel.b, duel.a]
    lists.answer(id, winner, loser)
  }
}

describe('home page without lists', () => {
  it('invites to make a list or to try an example', async () => {
    await mountHome()

    expect(document.querySelector('h1')?.textContent?.trim()).toBe(en.home.empty.title)
    expect(document.querySelector('a[href="/lists/new"]')?.textContent?.trim()).toBe(en.pages.newList)
    expect(document.querySelector('h2')?.textContent?.trim()).toBe(en.home.examples)
    for (const example of ['seasons', 'pizza', 'fruits'] as const) expect(buttonNamed(en.examples[example].title)).toBeDefined()
  })

  it('creates an example list with its items', async () => {
    await mountHome()

    buttonNamed(en.examples.pizza.title)!.click()
    await settle()

    const [list] = useListsStore().lists
    expect(list).toMatchObject({ title: 'Pizza toppings', description: en.examples.pizza.description })
    expect(list!.items.map(item => item.name)).toEqual(en.examples.pizza.items.split('\n'))
    expect(list!.items.map(item => item.image)).toEqual(EXAMPLE_IMAGES.pizza.map(url => ({ kind: 'url', url, position: CENTERED })))
    expect(cardTitled('Pizza toppings')).toBeDefined()
    expect(document.activeElement).toBe(heading())
  })

  it('creates the examples in the language the app shows', async () => {
    await useNuxtApp().$i18n.setLocale('de')
    await mountHome()

    buttonNamed(de.examples.fruits.title)!.click()
    await settle()

    const [list] = useListsStore().lists
    expect(list!.title).toBe('Obst')
    expect(list!.items.map(item => item.name)).toEqual(de.examples.fruits.items.split('\n'))
    expect(list!.items).toHaveLength(15)
  })
})

describe('home page with lists', () => {
  it('shows a card per list, the most recently changed first', async () => {
    const lists = useListsStore()
    const clock = tickingClock()
    const fresh = lists.createList({ ...seasons(), title: 'Fresh' })
    const started = lists.createList({ ...seasons(), title: 'Started' })
    const done = lists.createList({ ...seasons(), title: 'Done' })
    answerDuels(done.id)
    answerDuels(started.id, 1)
    clock.mockRestore()
    await mountHome()

    expect(document.querySelector('h1')?.textContent?.trim()).toBe(en.home.title)
    expect(cards().map(card => card.querySelector('h2')?.textContent?.trim())).toEqual(['Started', 'Done', 'Fresh'])
    expect(cardTitled('Fresh').querySelector('a')?.getAttribute('href')).toBe(`/lists/${fresh.id}`)
    expect(cardTitled('Fresh').textContent).toContain('4 items')
    expect(cardTitled('Fresh').querySelector('.ui-badge')?.textContent?.trim()).toBe(en.lists.status.new)
    expect(cardTitled('Done').querySelector('.ui-badge')?.textContent?.trim()).toBe(en.lists.status.ranked)
    expect(cardTitled('Started').querySelector('.ui-badge')?.textContent?.trim()).toBe(en.lists.status.inProgress)
  })

  it('shows progress and the duels left only while a list is in progress', async () => {
    const lists = useListsStore()
    const started = lists.createList({ ...seasons(), title: 'Started' })
    lists.createList({ ...seasons(), title: 'Fresh' })
    answerDuels(started.id, 1)
    await mountHome()

    const progress = cardTitled('Started').querySelector('[role="progressbar"]')!
    const left = lists.analysis(started.id).remainingEstimate
    expect(progress.getAttribute('aria-valuenow')).toBe(String(Math.round(lists.analysis(started.id).progress * 100)))
    expect(progress.getAttribute('aria-valuetext')).toBe(`~${left} duels left`)
    expect(cardTitled('Fresh').querySelector('[role="progressbar"]')).toBeNull()
  })

  it('follows every change to the lists', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    await mountHome()

    answerDuels(id)
    await nextTick()
    expect(cardTitled('Seasons').querySelector('.ui-badge')?.textContent?.trim()).toBe(en.lists.status.ranked)

    lists.createList({ ...seasons(), title: 'Another' })
    lists.deleteList(id)
    await nextTick()
    expect(cards().map(card => card.querySelector('h2')?.textContent?.trim())).toEqual(['Another'])
  })

  it('offers the actions that fit the list', async () => {
    const lists = useListsStore()
    lists.createList({ ...seasons(), title: 'Fresh' })
    lists.createList({ title: 'Tiny', items: [{ name: 'Alone' }] })
    const done = lists.createList({ ...seasons(), title: 'Done' })
    answerDuels(done.id)
    const started = lists.createList({ ...seasons(), title: 'Started' })
    answerDuels(started.id, 1)
    await mountHome()

    await openMenu('Fresh')
    expect(menuLabels()).toEqual(['Open', 'Start ranking', 'Duplicate', 'Export', 'Delete'])
    press('Escape')
    await settle()

    await openMenu('Started')
    expect(menuLabels()).toEqual(['Open', 'Continue', 'Duplicate with progress', 'Duplicate without progress', 'Export', 'Delete'])
    press('Escape')
    await settle()

    await openMenu('Done')
    expect(menuLabels()).toEqual(['Open', 'Duplicate with progress', 'Duplicate without progress', 'Export', 'Delete'])
    press('Escape')
    await settle()

    await openMenu('Tiny')
    expect(menuLabels()).toEqual(['Open', 'Duplicate', 'Export', 'Delete'])
  })

  it('duplicates a list with its progress or without', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    answerDuels(id, 2)
    await mountHome()

    await choose('Seasons', 'Duplicate with progress')
    expect(copiesOf('Seasons')).toEqual([expect.objectContaining({ log: lists.list(id)!.log })])

    await choose('Seasons', 'Duplicate without progress')
    expect(copiesOf('Seasons').map(copy => copy.log.length).toSorted()).toEqual([0, 2])
    expect(cards()).toHaveLength(3)
  })

  it('shortens the title of a copy so it stays within 80 characters', async () => {
    const lists = useListsStore()
    lists.createList({ ...seasons(), title: 'x'.repeat(80) })
    await mountHome()

    await choose('x'.repeat(80), 'Duplicate')

    expect(copiesOf('x'.repeat(73))).toHaveLength(1)
  })

  it('deletes a list only after asking', async () => {
    const lists = useListsStore()
    lists.createList(seasons())
    await mountHome()

    await choose('Seasons', 'Delete')
    expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain('Delete “Seasons”?')
    buttonNamed('Cancel')!.click()
    await settle()
    expect(lists.lists).toHaveLength(1)
    expect(document.activeElement).toBe(cardTitled('Seasons').querySelector('.list-card__actions button'))

    await choose('Seasons', 'Delete')
    buttonNamed('Delete')!.click()
    await settle()
    expect(lists.lists).toEqual([])
    expect(heading()?.textContent?.trim()).toBe(en.home.empty.title)
    expect(document.activeElement).toBe(heading())
  })
})
