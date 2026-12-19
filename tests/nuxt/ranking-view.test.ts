import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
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
    // A row opens just for its edit button: there are no duels yet.
    rows('.item-row__toggle')[0]!.click()
    await settle()
    expect(rows('.item-row__duels')).toEqual([])
    expect(text(rows('.item-row__details')[0])).toBe(en.common.edit)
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
    expect(text(details.querySelector('.item-row__duels'))).toBe('Beat: Coffee and Cocoa')

    coffee!.click()
    await settle()
    expect(text(document.getElementById(coffee!.getAttribute('aria-controls')!)!.querySelector('.item-row__duels'))).toBe('Beat: Cocoa · Lost to: Tea')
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

    expect(text(section().querySelector('.item-row__duels'))).toBe(en.rankingView.noDuels)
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

  it('opens an item that isn\'t placed yet to show its duels so far', async () => {
    const lists = useListsStore()
    const { id } = lists.createList({ title: 'Drinks', items: [{ name: 'Tea' }, { name: 'Coffee' }, { name: 'Cocoa' }] })
    const ids = Object.fromEntries(lists.list(id)!.items.map(item => [item.name, item.id]))
    lists.answer(id, ids.Tea!, ids.Coffee!)
    lists.answer(id, ids.Cocoa!, ids.Coffee!)
    await openPage(id)
    // Tea or Cocoa, whichever the shuffled order placed second: they were never compared.
    const unplaced = rows('.ranking-view__unplaced .item-row')
    expect(unplaced).toHaveLength(1)

    unplaced[0]!.querySelector<HTMLElement>('.item-row__toggle')!.click()
    await settle()

    expect(text(unplaced[0]!.querySelector('.item-row__duels'))).toBe('Beat: Coffee')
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
    expect(text(section().querySelector('.item-row__details:not([style*="none"]) .item-row__duels'))).toBe('Gewonnen gegen: Cocoa · Verloren gegen: Tea')
  })
})

describe('ranking strength', () => {
  const meter = () => main().querySelector<HTMLElement>('[role="meter"]')
  const refine = () => [...main().querySelectorAll('.list-page__actions a')].find(link => text(link) === en.listPage.refine)

  /** The drinks in this order, each answered against the next. With `all`, every pair answered. */
  function drinks(names: string[], all = false) {
    const lists = useListsStore()
    const { id } = lists.createList({ title: 'Drinks', items: names.map(name => ({ name })) })
    const ids = lists.list(id)!.items.map(item => item.id)
    ids.forEach((better, place) => {
      for (const worse of ids.slice(place + 1, all ? undefined : place + 2)) lists.answer(id, better, worse)
    })
    return id
  }

  it('shows how much of a ranked list was compared directly', async () => {
    // Neighbors only: 3 of the 6 pairs up to 3 places apart.
    await openPage(drinks(['Tea', 'Coffee', 'Cocoa', 'Milk']))

    expect(meter()!.getAttribute('aria-label')).toBe(en.listPage.strength)
    expect(meter()!.getAttribute('aria-valuenow')).toBe('50')
    expect(meter()!.getAttribute('aria-valuetext')).toBe('50%')
    expect(text(meter()!.nextElementSibling)).toBe('Ranking strength 50%')
    expect(refine()).toBeDefined()
  })

  it.each([
    ['two items after their duel', ['Tea', 'Coffee'], false],
    ['every pair compared', ['Tea', 'Coffee', 'Cocoa', 'Milk'], true],
  ])('reads 100 %% with %s, and offers no more Refine', async (_, names, all) => {
    await openPage(drinks(names, all))

    expect(meter()!.getAttribute('aria-valuenow')).toBe('100')
    expect(refine()).toBeUndefined()
    // Add items takes the lead, but nothing is missing.
    expect(main().querySelector('.list-page__hint')).toBeNull()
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
    await openPage(drinks(['Tea', 'Coffee', 'Cocoa', 'Milk']))

    expect(meter()!.getAttribute('aria-label')).toBe(de.listPage.strength)
    expect(text(meter()!.nextElementSibling)).toBe('Ranking-Stärke 50 %')
  })
})

describe('movement after Start over', () => {
  const comparison = () => text(main().querySelector('.list-page__comparison > span'))
  /** Each placed item with what its badge shows, its tone and what screen readers hear. */
  const movement = () => rows('ol > .item-row').map(row => [
    nameOf(row),
    text(row.querySelector('.ranking-view__move .ui-badge')),
    [...row.querySelector('.ranking-view__move .ui-badge')!.classList].find(name => name.startsWith('ui-badge--'))!.slice('ui-badge--'.length),
    text(row.querySelector('.ranking-view__spoken')),
  ])

  /** Winter, Autumn, Summer, Spring. Then started over on Dec 15, without Autumn and with Monsoon. */
  function rerankedSeasons() {
    const lists = useListsStore()
    const { id } = seasons()
    rank(id, ['Winter', 'Autumn', 'Summer', 'Spring'])
    vi.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 11, 15, 12))
    lists.startOver(id)
    vi.restoreAllMocks()
    lists.deleteItem(id, lists.list(id)!.items.find(item => item.name === 'Autumn')!.id)
    lists.addItems(id, [{ name: 'Monsoon' }])
    return id
  }

  it('shows how far each item moved, by place number, once the list is ranked again', async () => {
    const id = rerankedSeasons()
    rank(id, ['Spring', 'Winter', 'Summer', 'Monsoon'])
    await openPage(id)

    expect(comparison()).toBe('Compared with your ranking from Dec 15, 2026')
    expect(movement()).toEqual([
      ['Spring', '3', 'success', 'Up 3 places'],
      ['Winter', '1', 'danger', 'Down 1 place'],
      // Third before too, though Autumn above it is gone.
      ['Summer', '0', 'neutral', en.rankingView.movement.same],
      ['Monsoon', en.rankingView.movement.new, 'accent', en.rankingView.movement.new],
    ])
    expect(rows('.ranking-view__move .ui-badge').every(badge => badge.getAttribute('aria-hidden') === 'true')).toBe(true)
  })

  it('isn\'t shown until the list is ranked again', async () => {
    const id = rerankedSeasons()
    await openPage(id)
    expect(comparison()).toBeUndefined()

    rank(id, ['Spring', 'Winter', 'Summer', 'Monsoon'], 2)
    await settle()
    expect(comparison()).toBeUndefined()
    expect(rows('.ranking-view__move')).toEqual([])
  })

  it('is translated', async () => {
    const id = rerankedSeasons()
    rank(id, ['Spring', 'Winter', 'Summer', 'Monsoon'])
    await useNuxtApp().$i18n.setLocale('de')
    await openPage(id)

    expect(comparison()).toBe('Verglichen mit deinem Ranking vom 15.12.2026')
    expect(movement().map(([, , , spoken]) => spoken)).toEqual(['3 Plätze nach oben', '1 Platz nach unten', de.rankingView.movement.same, de.rankingView.movement.new])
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
