import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { de, en } from './messages'
import type { Analysis } from '#engine'
import { RankingView } from '#components'
import App from '~/app.vue'

async function settle() {
  for (let i = 0; i < 5; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

const mounted: { unmount: () => void }[] = []

async function openPage(id: string) {
  const wrapper = await mountSuspended(App, { route: `/lists/${id}`, attachTo: document.body })
  mounted.push(wrapper)
  await settle()
}

afterEach(async () => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
  const lists = useListsStore()
  for (const { id } of lists.lists) lists.deleteList(id)
  await useNuxtApp().$i18n.setLocale('en')
  await useRouter().push('/')
})

const main = () => document.querySelector('main')!
const section = () => main().querySelector<HTMLElement>('.list-page__items')!
const rows = (selector = '.item-row') => [...section().querySelectorAll<HTMLElement>(selector)]
const text = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim()
const nameOf = (row: HTMLElement) => text(row.querySelector('.item-row__name'))

const seasons = () => useListsStore().createList({
  title: 'Seasons',
  items: ['Spring', 'Summer', 'Autumn', 'Winter'].map(name => ({ name })),
})

/** Answers every duel the way someone would who likes the items in this order, best first. */
function rank(id: string, liked: string[], count = Infinity) {
  const lists = useListsStore()
  const place = (itemId: string) => liked.indexOf(lists.list(id)!.items.find(item => item.id === itemId)!.name)
  for (let duel = lists.nextDuel(id), done = 0; duel && done < count; duel = lists.nextDuel(id), done++) {
    const [winner, loser] = place(duel.a) < place(duel.b) ? [duel.a, duel.b] : [duel.b, duel.a]
    lists.answer(id, winner, loser)
  }
}

describe('ranking view on the list page', () => {
  it('shows a new list as it was entered, without places', async () => {
    const { id } = seasons()
    await openPage(id)

    expect(text(section().querySelector('h2'))).toBe(en.listPage.items)
    expect(rows().map(nameOf)).toEqual(['Spring', 'Summer', 'Autumn', 'Winter'])
    expect(rows('.item-row__rank')).toEqual([])
    expect(rows('.item-row__toggle')).toEqual([])
  })

  it('shows a ranked list best first, with the top three on the podium', async () => {
    const { id } = seasons()
    rank(id, ['Winter', 'Autumn', 'Summer', 'Spring'])
    await openPage(id)

    expect(text(section().querySelector('h2'))).toBe(en.rankingView.title)
    expect(section().querySelector('.ui-badge')).toBeNull()
    expect(rows('ol > .item-row').map(nameOf)).toEqual(['Winter', 'Autumn', 'Summer', 'Spring'])
    expect(rows('.item-row__rank').map(text)).toEqual(['1', '2', '3', '4'])
    expect(rows().map(row => [...row.classList].filter(name => name.startsWith('item-row--top-')))).toEqual([['item-row--top-1'], ['item-row--top-2'], ['item-row--top-3'], []])
    expect(section().querySelector('.ranking-view__unplaced')).toBeNull()
  })

  it('opens the direct duels of an item', async () => {
    const lists = useListsStore()
    const { id } = lists.createList({ title: 'Drinks', items: [{ name: 'Tea' }, { name: 'Coffee' }, { name: 'Cocoa' }] })
    const ids = Object.fromEntries(lists.list(id)!.items.map(item => [item.name, item.id]))
    lists.answer(id, ids.Tea!, ids.Coffee!)
    lists.answer(id, ids.Tea!, ids.Cocoa!)
    lists.answer(id, ids.Coffee!, ids.Cocoa!)
    await openPage(id)
    const [tea, coffee] = rows('.item-row__toggle')

    expect(tea!.getAttribute('aria-expanded')).toBe('false')
    tea!.click()
    await settle()
    expect(tea!.getAttribute('aria-expanded')).toBe('true')
    const details = document.getElementById(tea!.getAttribute('aria-controls')!)!
    expect(details.hidden || details.style.display === 'none').toBe(false)
    expect(text(details)).toBe('Beat: Coffee and Cocoa')

    coffee!.click()
    await settle()
    expect(text(document.getElementById(coffee!.getAttribute('aria-controls')!))).toBe('Beat: Cocoa · Lost to: Tea')
  })

  it('leaves out answers inherited from deleted items, which were no duels', async () => {
    const lists = useListsStore()
    const { id } = lists.createList({ title: 'Drinks', items: [{ name: 'Tea' }, { name: 'Coffee' }, { name: 'Cocoa' }] })
    const ids = Object.fromEntries(lists.list(id)!.items.map(item => [item.name, item.id]))
    lists.answer(id, ids.Tea!, ids.Coffee!)
    lists.answer(id, ids.Coffee!, ids.Cocoa!)
    lists.deleteItem(id, ids.Coffee!)
    await openPage(id)

    rows('.item-row__toggle')[0]!.click()
    await settle()

    expect(text(section().querySelector('.item-row__details'))).toBe(en.rankingView.noDuels)
  })

  it('marks a list in progress as provisional and shows what is not placed yet', async () => {
    const { id } = seasons()
    rank(id, ['Winter', 'Autumn', 'Summer', 'Spring'], 1)
    await openPage(id)

    expect(text(section().querySelector('h2'))).toBe(en.rankingView.title)
    expect(text(section().querySelector('.ui-badge'))).toBe(en.rankingView.provisional)
    expect(rows('ol > .item-row')).toHaveLength(2)
    expect(text(section().querySelector('.ranking-view__unplaced h3'))).toBe(en.rankingView.unplaced)
    expect(rows('.ranking-view__unplaced .item-row__note').map(text)).toEqual([en.rankingView.range.anywhere, en.rankingView.range.anywhere])
  })

  it('is translated', async () => {
    const lists = useListsStore()
    const { id } = lists.createList({ title: 'Drinks', items: [{ name: 'Tea' }, { name: 'Coffee' }, { name: 'Cocoa' }] })
    rank(id, ['Tea', 'Coffee', 'Cocoa'])
    await useNuxtApp().$i18n.setLocale('de')
    await openPage(id)

    rows('.item-row__toggle')[1]!.click()
    await settle()

    expect(text(section().querySelector('h2'))).toBe(de.rankingView.title)
    expect(text(section().querySelector('.item-row__toggle[aria-expanded="true"] + .item-row__details, .item-row__details:not([style*="none"])'))).toBe('Gewonnen gegen: Cocoa · Verloren gegen: Tea')
  })
})

describe('ranking strength', () => {
  const meter = () => main().querySelector<HTMLElement>('[role="meter"]')

  /** Tea beat Coffee, Coffee beat Cocoa and Tea beat Cocoa, each said `times` times. */
  function drinks(times = 1) {
    const lists = useListsStore()
    const { id } = lists.createList({ title: 'Drinks', items: [{ name: 'Tea' }, { name: 'Coffee' }, { name: 'Cocoa' }] })
    const [tea, coffee, cocoa] = lists.list(id)!.items.map(item => item.id) as [string, string, string]
    for (let time = 0; time < times; time++) {
      lists.answer(id, tea, coffee)
      lists.answer(id, coffee, cocoa)
      lists.answer(id, tea, cocoa)
    }
    return id
  }

  const refine = () => [...main().querySelectorAll('.list-page__actions a')].find(link => text(link) === en.listPage.refine)

  it('shows how strong a ranked list is', async () => {
    // Neighbors 0.8 each. Tea and Cocoa: the direct answer and the route through Coffee, 1 − 0.2 × 0.36.
    // That's 84 % on average, shown against the 95 % target.
    await openPage(drinks())

    expect(meter()!.getAttribute('aria-label')).toBe(en.listPage.strength)
    expect(meter()!.getAttribute('aria-valuenow')).toBe('88')
    expect(meter()!.getAttribute('aria-valuetext')).toBe('88%')
    expect(text(meter()!.nextElementSibling)).toBe('Ranking strength 88%')
    expect(refine()).toBeDefined()
  })

  it('reads 100 % once Refine\'s target is reached, and offers no more Refine', async () => {
    await openPage(drinks(2))

    expect(meter()!.getAttribute('aria-valuenow')).toBe('100')
    expect(refine()).toBeUndefined()
  })

  it('isn\'t shown while the list isn\'t ranked', async () => {
    const { id } = seasons()
    await openPage(id)
    expect(meter()).toBeNull()

    rank(id, ['Winter', 'Autumn', 'Summer', 'Spring'], 2)
    await settle()
    expect(meter()).toBeNull()
    expect(main().querySelector('[role="progressbar"]')).not.toBeNull()
  })

  it('is translated', async () => {
    await useNuxtApp().$i18n.setLocale('de')
    await openPage(drinks())

    expect(meter()!.getAttribute('aria-label')).toBe(de.listPage.strength)
    expect(text(meter()!.nextElementSibling)).toBe('Ranking-Stärke 88 %')
  })
})

describe('RankingView', () => {
  it('says where unplaced items may still go, the best known places first', async () => {
    const list = useListsStore().createList({ title: 'Letters', items: 'ABCDEFG'.split('').map(name => ({ name })) })
    const [a, b, c, d, e, f, g] = list.items.map(item => item.id)
    const analysis: Analysis = {
      status: 'in-progress',
      chain: [a!, b!, c!],
      unplaced: [
        { id: d!, range: [0, 3], parked: false },
        { id: e!, range: [2, 3], parked: false },
        { id: f!, range: [1, 2], parked: false },
        { id: g!, range: [0, 1], parked: true },
      ],
      remainingEstimate: 6,
      progress: 0.4,
    }
    const wrapper = await mountSuspended(RankingView, { props: { list, analysis } })
    mounted.push(wrapper)

    expect(wrapper.findAll('.ranking-view__unplaced .item-row').map(row => `${row.find('.item-row__name').text()}: ${row.find('.item-row__note').text()}`)).toEqual([
      'G: Above #2',
      'F: Between #1 and #3',
      'E: Below #2',
      'D: Could go anywhere',
    ])
  })
})
