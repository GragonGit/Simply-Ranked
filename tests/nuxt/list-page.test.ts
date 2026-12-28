import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { en } from './messages'
import { estimateDuels } from '#engine'
import App from '~/app.vue'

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

async function open(id: string) {
  const wrapper = await mountSuspended(App, { route: `/lists/${id}`, attachTo: document.body })
  mounted.push(wrapper)
  await settle()
  return wrapper
}

afterEach(async () => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
  const lists = useListsStore()
  for (const { id } of lists.lists) lists.deleteList(id)
  await useRouter().push('/')
})

const main = () => document.querySelector('main')!
const heading = () => main().querySelector('h1')?.textContent?.trim()
const named = (text: string) => [...document.querySelectorAll<HTMLElement>('main a, main button, [role="dialog"] button, [role="alertdialog"] button')]
  .find(element => element.textContent?.trim() === text || element.getAttribute('aria-label') === text)
const actionLabels = () => [...main().querySelectorAll('.list-page__actions > a, .list-page__actions > button')].map(element => element.textContent?.trim())
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')
const itemNames = () => [...main().querySelectorAll('.item-row__name')].map(element => element.textContent?.trim())

/** Types into a field, then lets Vue pass the value on, as a browser would before the next click. */
async function setValue(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  element.value = value
  element.dispatchEvent(new Event('input', { bubbles: true }))
  await settle()
}

async function click(element: HTMLElement | undefined) {
  element!.click()
  await settle()
}

async function choose(label: string) {
  const trigger = named(en.listPage.more)!
  trigger.focus()
  press('Enter', trigger)
  await settle()
  const item = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(entry => entry.textContent?.trim() === label)!
  item.focus()
  press('Enter', item)
  await settle()
}

const rowOf = (name: string) => [...main().querySelectorAll<HTMLElement>('.item-row')].find(row => row.querySelector('.item-row__name')?.textContent?.trim() === name)!
/** The name of the item whose row has the focus, if a row toggle has it. */
const focusedRow = () => (document.activeElement?.matches('.item-row__toggle') ? document.activeElement.querySelector('.item-row__name')?.textContent?.trim() : undefined)
const shown = (element: HTMLElement) => !element.closest<HTMLElement>('.item-row__details')?.style.display.includes('none')

/** Opens the item's row, then its edit dialog, as someone would. */
async function editItem(name: string) {
  const toggle = rowOf(name).querySelector<HTMLElement>('.item-row__toggle')!
  if (toggle.getAttribute('aria-expanded') === 'false') await click(toggle)
  const button = named(`Edit ${name}`)!
  expect(shown(button)).toBe(true)
  await click(button)
}

const seasons = (title = 'Seasons') => ({
  title,
  description: 'Which one is best?',
  items: [{ name: 'Spring' }, { name: 'Summer', description: 'Warm' }, { name: 'Autumn' }, { name: 'Winter' }],
})

/** Answers duels as someone who likes the items in the order they were entered. */
function answerDuels(id: string, count = Infinity) {
  const lists = useListsStore()
  const place = (itemId: string) => lists.list(id)!.items.findIndex(item => item.id === itemId)
  for (let duel = lists.nextDuel(id), done = 0; duel && done < count; duel = lists.nextDuel(id), done++) {
    const [winner, loser] = place(duel.a) < place(duel.b) ? [duel.a, duel.b] : [duel.b, duel.a]
    lists.answer(id, winner, loser)
  }
}

describe('list page', () => {
  it('says when a list does not exist', async () => {
    await open('nosuchlist')

    expect(heading()).toBe(en.listPage.notFound.title)
    expect(main().querySelector('a[href="/"]')?.textContent?.trim()).toBe(en.notFound.home)
    await vi.waitFor(() => expect(document.title).toBe(`${en.listPage.notFound.title} · Simply Ranked`))
  })

  it('shows the list with its items in the order they were entered', async () => {
    const { id } = useListsStore().createList(seasons())
    await open(id)

    expect(heading()).toBe('Seasons')
    expect(main().textContent).toContain('Which one is best?')
    expect(main().textContent).toContain('4 items')
    expect(main().querySelector('.ui-badge')?.textContent?.trim()).toBe(en.lists.status.new)
    expect(itemNames()).toEqual(['Spring', 'Summer', 'Autumn', 'Winter'])
    expect(main().querySelector('.item-row__description')?.textContent?.trim()).toBe('Warm')
    await vi.waitFor(() => expect(document.title).toBe('Seasons · Simply Ranked'))
  })

  it('asks for items while a list has fewer than 2', async () => {
    const { id } = useListsStore().createList({ title: 'Empty', items: [] })
    await open(id)

    expect(actionLabels()).toEqual([en.listPage.addItems])
    expect(named(en.listPage.addItems)!.classList).toContain('ui-button--primary')
    expect(main().textContent).toContain(en.listPage.addAtLeast)
    expect(main().textContent).toContain(en.listPage.noItems)
  })

  it('offers the next step for each status', async () => {
    const lists = useListsStore()
    const fresh = lists.createList(seasons('Fresh'))
    const started = lists.createList(seasons('Started'))
    answerDuels(started.id, 1)
    const done = lists.createList(seasons('Done'))
    answerDuels(done.id)

    await open(fresh.id)
    expect(actionLabels()).toEqual([en.lists.start, en.listPage.addItems])
    expect(named(en.lists.start)!.getAttribute('href')).toBe(`/lists/${fresh.id}/duel`)
    expect(main().querySelector('[role="progressbar"]')).toBeNull()

    await open(started.id)
    expect(actionLabels()).toEqual([en.lists.continue, en.listPage.addItems, en.pages.history])
    expect(named(en.pages.history)!.getAttribute('href')).toBe(`/lists/${started.id}/history`)
    const left = lists.analysis(started.id).remainingEstimate
    expect(main().querySelector('[role="progressbar"]')?.getAttribute('aria-valuetext')).toBe(`~${left} duels left`)

    await open(done.id)
    expect(actionLabels()).toEqual([en.listPage.refine, en.listPage.addItems, en.pages.history])
    expect(named(en.listPage.refine)!.getAttribute('href')).toBe(`/lists/${done.id}/duel?mode=refine`)
  })
})

describe('editing the title and description', () => {
  it('saves the changes', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    await open(id)

    await click(named(en.listPage.edit))
    const [title, description] = [...dialog()!.querySelectorAll<HTMLInputElement>('input, textarea')]
    expect(title!.value).toBe('Seasons')
    expect(description!.value).toBe('Which one is best?')
    await setValue(title!, '  Jahreszeiten ')
    await setValue(description!, '  ')
    await click(named(en.common.save))

    expect(dialog()).toBeNull()
    expect(lists.list(id)).toMatchObject({ title: 'Jahreszeiten', description: undefined })
    expect(heading()).toBe('Jahreszeiten')
  })

  it('needs a title, and forgets changes when cancelled', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    await open(id)

    await click(named(en.listPage.edit))
    const title = dialog()!.querySelector<HTMLInputElement>('input')!
    await setValue(title, ' ')
    await click(named(en.common.save))
    expect(dialog()!.textContent).toContain(en.createList.errors.titleRequired)
    expect(document.activeElement).toBe(title)

    await click(named(en.common.cancel))
    expect(lists.list(id)!.title).toBe('Seasons')

    await click(named(en.listPage.edit))
    expect(dialog()!.querySelector<HTMLInputElement>('input')!.value).toBe('Seasons')
    expect(dialog()!.textContent).not.toContain(en.createList.errors.titleRequired)
  })

  it('is also in the menu', async () => {
    const { id } = useListsStore().createList(seasons())
    await open(id)

    await choose(en.listPage.edit)

    expect(dialog()?.textContent).toContain(en.listPage.editTitle)
  })
})

describe('adding items', () => {
  it('adds new items with an estimate of the extra duels', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    await open(id)

    await click(named(en.listPage.addItems))
    await setValue(dialog()!.querySelector('textarea')!, 'Monsoon\nDry season | Hot')
    expect(dialog()!.querySelector('.item-text__summary')?.textContent?.trim()).toBe(`2 items · ~${estimateDuels(2, 4)} more duels`)
    await click(named(en.listPage.add))

    expect(dialog()).toBeNull()
    expect(itemNames()).toEqual(['Spring', 'Summer', 'Autumn', 'Winter', 'Monsoon', 'Dry season'])
    expect(lists.list(id)!.items[5]).toMatchObject({ name: 'Dry season', description: 'Hot' })
  })

  it('shows the images of new items with image links', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    await open(id)

    await click(named(en.listPage.addItems))
    await setValue(dialog()!.querySelector('textarea')!, 'Monsoon | | https://example.com/monsoon.webp\nDry season | Hot | ftp://example.com/dry.webp')
    expect(dialog()!.querySelector('.ui-field__error')?.textContent?.trim()).toBe('The image link in line 2 isn\'t a web address')
    await click(named(en.listPage.add))
    expect(lists.list(id)!.items).toHaveLength(4)

    await setValue(dialog()!.querySelector('textarea')!, 'Monsoon | | https://example.com/monsoon.webp\nDry season | Hot')
    await click(named(en.listPage.add))

    expect(dialog()).toBeNull()
    expect(lists.list(id)!.items[4]).toMatchObject({ name: 'Monsoon', image: { kind: 'url', url: 'https://example.com/monsoon.webp', position: CENTERED } })
    expect(rowOf('Monsoon').querySelector('img')?.getAttribute('src')).toBe('https://example.com/monsoon.webp')
  })

  it('refuses names the list already has', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    await open(id)

    await click(named(en.listPage.addItems))
    await setValue(dialog()!.querySelector('textarea')!, 'Monsoon\nsummer')
    expect(dialog()!.textContent).toContain('1 name appears more than once')
    await click(named(en.listPage.add))
    expect(lists.list(id)!.items).toHaveLength(4)

    await click(named(en.itemInput.removeDuplicates))
    expect(dialog()!.querySelector('textarea')!.value).toBe('Monsoon')
    await click(named(en.listPage.add))
    expect(lists.list(id)!.items.map(item => item.name)).toContain('Monsoon')
  })

  it('adds nothing from an empty input', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    await open(id)

    await click(named(en.listPage.addItems))
    await click(named(en.listPage.add))

    expect(dialog()).not.toBeNull()
    expect(lists.list(id)!.items).toHaveLength(4)
  })

  it('makes a ranked list in progress again', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    answerDuels(id)
    await open(id)
    expect(main().querySelector('.ui-badge')?.textContent?.trim()).toBe(en.lists.status.ranked)

    await click(named(en.listPage.addItems))
    await setValue(dialog()!.querySelector('textarea')!, 'Monsoon')
    await click(named(en.listPage.add))

    expect(lists.analysis(id).status).toBe('in-progress')
    expect(main().querySelector('.ui-badge')?.textContent?.trim()).toBe(en.lists.status.inProgress)
    expect(actionLabels()[0]).toBe(en.lists.continue)
  })
})

describe('duplicating and deleting', () => {
  it('opens the copy', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    answerDuels(id, 2)
    await open(id)

    await choose(en.lists.duplicateWithProgress)

    const copy = lists.lists.find(list => list.title === 'Seasons (copy)')!
    expect(copy.log).toHaveLength(2)
    await vi.waitFor(() => expect(useRoute().path).toBe(`/lists/${copy.id}`))
  })

  it('goes home after deleting the list', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    await open(id)

    await choose(en.lists.delete)
    await click(named(en.lists.delete))

    expect(lists.list(id)).toBeUndefined()
    await vi.waitFor(() => expect(useRoute().path).toBe('/'))
  })
})

describe('starting over', () => {
  const confirmDialog = () => document.querySelector<HTMLElement>('[role="alertdialog"]')
  const described = () => document.getElementById(confirmDialog()!.getAttribute('aria-describedby')!)?.textContent?.trim()
  const menuLabels = async () => {
    const trigger = named(en.listPage.more)!
    trigger.focus()
    press('Enter', trigger)
    await settle()
    const labels = [...document.querySelectorAll('[role="menuitem"]')].map(entry => entry.textContent?.trim())
    press('Escape', document.activeElement)
    await settle()
    return labels
  }

  it('clears the answers of a ranked list, keeping its ranking to compare with', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    answerDuels(id)
    const chain = lists.analysis(id).chain
    await open(id)

    await choose(en.listPage.startOver)
    expect(confirmDialog()!.getAttribute('aria-labelledby') && document.getElementById(confirmDialog()!.getAttribute('aria-labelledby')!)?.textContent?.trim()).toBe('Start over with “Seasons”?')
    expect(described()).toBe(en.listPage.startOverConfirm.ranked)
    await click([...confirmDialog()!.querySelectorAll<HTMLElement>('button')].find(button => button.textContent?.trim() === en.listPage.startOver))

    expect(lists.list(id)).toMatchObject({ log: [], previousRanking: { order: chain } })
    await vi.waitFor(() => expect(document.activeElement).toBe(named(en.listPage.more)))
    expect(actionLabels()).toEqual([en.lists.start, en.listPage.addItems])
    expect(itemNames()).toEqual(['Spring', 'Summer', 'Autumn', 'Winter'])
    expect(await menuLabels()).not.toContain(en.listPage.startOver)
  })

  it('keeps everything when cancelled, and says less for a list in progress', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    answerDuels(id, 2)
    await open(id)

    await choose(en.listPage.startOver)
    expect(described()).toBe(en.listPage.startOverConfirm.text)
    await click(named(en.common.cancel))

    expect(lists.list(id)!.log).toHaveLength(2)
    expect(lists.analysis(id).status).toBe('in-progress')
  })

  it('isn\'t offered before the first answer', async () => {
    const { id } = useListsStore().createList(seasons())
    await open(id)

    expect(await menuLabels()).not.toContain(en.listPage.startOver)
  })

  it('clears the comparison once asked to', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    answerDuels(id)
    lists.startOver(id)
    answerDuels(id)
    await open(id)

    await click(named(en.rankingView.clearComparison))
    expect(document.getElementById(confirmDialog()!.getAttribute('aria-labelledby')!)?.textContent?.trim()).toBe(en.rankingView.clearConfirm.title)
    await click(named(en.common.cancel))
    expect(lists.list(id)!.previousRanking).not.toBeNull()

    await click(named(en.rankingView.clearComparison))
    await click([...confirmDialog()!.querySelectorAll<HTMLElement>('button')].find(button => button.textContent?.trim() === en.rankingView.clearComparison))

    expect(lists.list(id)!.previousRanking).toBeNull()
    expect(main().querySelector('.list-page__comparison, .ranking-view__move')).toBeNull()
    await vi.waitFor(() => expect(document.activeElement).toBe(main().querySelector('.item-row__toggle')))
  })
})

describe('editing items', () => {
  // Name and description: the image picker has inputs of its own.
  const fields = () => [...dialog()!.querySelectorAll<HTMLInputElement>('form > .ui-field input')]

  it.each([
    ['a new list', 0],
    ['a list in progress, placed or not', 2],
    ['a ranked list', Infinity],
  ])('shows an item\'s edit button only once its row is opened, in %s', async (_, answers) => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    answerDuels(id, answers)
    await open(id)
    const editButtons = () => [...main().querySelectorAll<HTMLElement>('.item-row__details button')]

    expect(editButtons().map(button => button.getAttribute('aria-label')).toSorted()).toEqual(['Edit Autumn', 'Edit Spring', 'Edit Summer', 'Edit Winter'])
    expect(editButtons().filter(shown)).toEqual([])

    for (const name of ['Spring', 'Summer', 'Autumn', 'Winter']) {
      await editItem(name)
      expect(dialog()!.querySelector('input')!.value).toBe(name)
      await click(named(en.common.cancel))
    }
    expect(editButtons().filter(shown)).toHaveLength(4)
    expect(editButtons().map(button => button.textContent?.trim())).toEqual(Array(4).fill(en.common.edit))
  })

  it('saves a new name and description', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    answerDuels(id, 2)
    const before = lists.analysis(id)
    await open(id)

    await editItem('Summer')
    const [name, description] = fields()
    expect(dialog()!.textContent).toContain(en.itemDialog.title)
    expect([name!.value, description!.value]).toEqual(['Summer', 'Warm'])
    await setValue(name!, '  High summer ')
    await setValue(description!, ' ')
    await click(named(en.common.save))

    expect(dialog()).toBeNull()
    expect(lists.list(id)!.items[1]).toMatchObject({ name: 'High summer', description: undefined })
    expect(itemNames()).toContain('High summer')
    expect(itemNames()).not.toContain('Summer')
    expect(lists.analysis(id)).toEqual(before)
  })

  it('needs a name that no other item has', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    await open(id)

    await editItem('Summer')
    const [name] = fields()
    await setValue(name!, ' ')
    await click(named(en.common.save))
    expect(dialog()!.textContent).toContain(en.itemDialog.errors.nameRequired)
    expect(document.activeElement).toBe(name)

    await setValue(name!, 'spring')
    expect(dialog()!.textContent).toContain('“Spring” is already in the list')
    await click(named(en.common.save))
    expect(lists.list(id)!.items[1]!.name).toBe('Summer')

    await setValue(name!, 'SUMMER')
    await click(named(en.common.save))
    expect(lists.list(id)!.items[1]!.name).toBe('SUMMER')
  })

  it('limits the name and description to their lengths', async () => {
    const { id } = useListsStore().createList(seasons())
    await open(id)

    await editItem('Summer')

    expect(fields().map(field => field.getAttribute('maxlength'))).toEqual(['100', '200'])
  })
})

describe('deleting items', () => {
  const idOf = (listId: string, name: string) => useListsStore().list(listId)!.items.find(item => item.name === name)!.id
  const mentions = (listId: string, itemId: string) => useListsStore().list(listId)!.log
    .filter(entry => (entry.kind === 'answer' ? [entry.winner, entry.loser] : [entry.a, entry.b]).includes(itemId))

  const inConfirm = (label: string) => [...document.querySelectorAll<HTMLElement>('[role="alertdialog"] button')].find(button => button.textContent?.trim() === label)

  async function deleteItem(name: string) {
    await editItem(name)
    await click(named(en.itemDialog.delete))
    return document.querySelector('[role="alertdialog"]')!.textContent!
  }

  it('removes an item from a new list', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    await open(id)

    const question = await deleteItem('Summer')
    expect(question).toContain('Delete “Summer”?')
    expect(question).toContain(en.itemDialog.deleteConfirm.new)
    await click(inConfirm(en.lists.delete))

    expect(dialog()).toBeNull()
    expect(itemNames()).toEqual(['Spring', 'Autumn', 'Winter'])
    expect(lists.analysis(id).status).toBe('new')
  })

  it('moves focus to the item that took its place', async () => {
    const lists = useListsStore()
    const { id } = lists.createList({ title: 'Trio', items: [{ name: 'Tea' }, { name: 'Coffee' }, { name: 'Cocoa' }] })
    await open(id)

    await deleteItem('Coffee')
    await click(inConfirm(en.lists.delete))
    await vi.waitFor(() => expect(focusedRow()).toBe('Cocoa'))

    await deleteItem('Cocoa')
    await click(inConfirm(en.lists.delete))
    await vi.waitFor(() => expect(focusedRow()).toBe('Tea'))

    await deleteItem('Tea')
    await click(inConfirm(en.lists.delete))
    await vi.waitFor(() => expect(document.activeElement?.textContent?.trim()).toBe(en.listPage.addItems))
  })

  it('keeps the item when the deletion is cancelled', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    await open(id)

    await deleteItem('Summer')
    await click(inConfirm(en.common.cancel))

    expect(lists.list(id)!.items).toHaveLength(4)
    expect(dialog()?.textContent).toContain(en.itemDialog.title)
  })

  it('removes an item and its answers from a list in progress', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    answerDuels(id, 2)
    const [first] = lists.list(id)!.log
    const name = lists.list(id)!.items.find(item => first!.kind === 'answer' && item.id === first!.winner)!.name
    const itemId = idOf(id, name)
    await open(id)

    expect(await deleteItem(name)).toContain(en.itemDialog.deleteConfirm.inProgress)
    await click(inConfirm(en.lists.delete))

    expect(lists.list(id)!.items.map(item => item.id)).not.toContain(itemId)
    expect(mentions(id, itemId)).toEqual([])
    expect(lists.analysis(id).status).not.toBe('ranked')
  })

  it('keeps a ranked list ranked, in the same order', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    answerDuels(id)
    await open(id)

    expect(await deleteItem('Summer')).toContain(en.itemDialog.deleteConfirm.ranked)
    await click(inConfirm(en.lists.delete))

    const { status, chain } = lists.analysis(id)
    expect(status).toBe('ranked')
    expect(chain).toEqual(['Spring', 'Autumn', 'Winter'].map(name => idOf(id, name)))
    expect(main().querySelector('.ui-badge')?.textContent?.trim()).toBe(en.lists.status.ranked)
  })

  it('moves focus to the item that moved up in the ranking', async () => {
    const lists = useListsStore()
    const { id } = lists.createList(seasons())
    answerDuels(id)
    await open(id)

    await deleteItem('Summer')
    await click(inConfirm(en.lists.delete))

    await vi.waitFor(() => expect(focusedRow()).toBe('Autumn'))
  })

  it('asks for items again once fewer than 2 are left', async () => {
    const lists = useListsStore()
    const { id } = lists.createList({ title: 'Pair', items: [{ name: 'Tea' }, { name: 'Coffee' }] })
    answerDuels(id)
    await open(id)
    expect(lists.analysis(id).status).toBe('ranked')

    await deleteItem('Coffee')
    await click(inConfirm(en.lists.delete))

    // Without a neighbour on each side there's no answer to inherit, so nothing is left to show in History.
    expect(lists.analysis(id).status).toBe('new')
    expect(actionLabels()).toEqual([en.listPage.addItems])
    expect(main().textContent).toContain(en.listPage.addAtLeast)
  })
})
