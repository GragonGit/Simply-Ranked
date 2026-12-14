import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { de, en } from './messages'
import App from '~/app.vue'

async function settle() {
  for (let i = 0; i < 5; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

const mounted: { unmount: () => void }[] = []

async function open(id: string) {
  const wrapper = await mountSuspended(App, { route: `/lists/${id}/history`, attachTo: document.body })
  mounted.push(wrapper)
  await settle()
}

afterEach(async () => {
  const { queue, answer } = useConfirmQueue()
  while (queue.value.length > 0) answer(false)
  await settle()
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
  const lists = useListsStore()
  for (const { id } of lists.lists) lists.deleteList(id)
  await useNuxtApp().$i18n.setLocale('en')
  await useRouter().push('/')
})

const HOUR = 3_600_000
const DAY = 24 * HOUR

const main = () => document.querySelector('main')!
const text = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim()
/** The texts of an element's children, e.g. the bits of a line of meta data. */
const parts = (element: Element | null | undefined) => [...element?.children ?? []].map(text)
const rows = () => [...main().querySelectorAll<HTMLElement>('.history__answer')]
const answers = () => rows().map(row => text(row.querySelector('.history__text')))
const confirmDialog = () => document.querySelector<HTMLElement>('[role="alertdialog"]')
const inConfirm = (label: string) => [...confirmDialog()!.querySelectorAll<HTMLElement>('button')].find(button => text(button) === label)!
const focusedLabel = () => document.activeElement?.getAttribute('aria-label') ?? text(document.activeElement)

/** A list of the given drinks, and their IDs by name. */
function drinks(...names: string[]) {
  const lists = useListsStore()
  const { id } = lists.createList({ title: 'Drinks', items: names.map(name => ({ name })) })
  return { id, ids: Object.fromEntries(lists.list(id)!.items.map(item => [item.name, item.id])) as Record<string, string> }
}

/** Runs `change` as if it happened `ago` milliseconds before now. */
function earlier(ago: number, change: () => void) {
  const spy = vi.spyOn(Date, 'now').mockReturnValue(Date.now() - ago)
  change()
  spy.mockRestore()
}

async function deleteAnswer(answer: string) {
  rows().find(row => text(row.querySelector('.history__text')) === answer)!.querySelector<HTMLElement>('.history__actions button')!.click()
  await settle()
  return text(confirmDialog())
}

describe('history page', () => {
  it('lists the answers newest first, numbered, with when and where they came from', async () => {
    const lists = useListsStore()
    const { id, ids } = drinks('Tea', 'Coffee', 'Cocoa', 'Milk')
    earlier(2 * DAY + HOUR, () => lists.answer(id, ids.Tea!, ids.Coffee!))
    earlier(2 * HOUR, () => lists.skip(id, ids.Coffee!, ids.Milk!))
    earlier(HOUR, () => lists.answer(id, ids.Coffee!, ids.Cocoa!))
    earlier(HOUR, () => lists.answer(id, ids.Cocoa!, ids.Milk!))
    // Coffee > Milk only went through Cocoa, so it's kept as an inherited answer.
    lists.deleteItem(id, ids.Cocoa!)
    await open(id)

    expect(text(main().querySelector('h1'))).toBe(en.pages.history)
    expect(text(main().querySelector('.history__list-title'))).toBe('Drinks')
    expect(parts(main().querySelector('.history__status'))).toEqual(['2 answers', en.lists.status.ranked])
    expect(answers()).toEqual(['Coffee beat Milk', 'Tea beat Coffee'])
    expect(rows().map(row => parts(row.querySelector('.history__meta')))).toEqual([
      ['#2', '·', 'now', en.history.source.inherited],
      ['#1', '·', '2 days ago', en.history.source.duel],
    ])
    const time = rows()[1]!.querySelector('time')!
    expect(new Date(time.getAttribute('datetime')!).getTime()).toBe(lists.list(id)!.log[0]!.at)
    await vi.waitFor(() => expect(document.title).toBe('History: Drinks · Simply Ranked'))
  })

  it('leaves skips out, and says when there are no answers yet', async () => {
    const lists = useListsStore()
    const { id, ids } = drinks('Tea', 'Coffee')
    lists.skip(id, ids.Tea!, ids.Coffee!)
    await open(id)

    expect(rows()).toEqual([])
    expect(text(main().querySelector('.ui-empty-state__title'))).toBe(en.history.empty.title)
    expect(text(main().querySelector('.ui-empty-state__description'))).toBe(en.history.empty.text)
    expect(main().querySelector('a')!.getAttribute('href')).toBe(`/lists/${id}`)
  })

  it('is translated', async () => {
    const lists = useListsStore()
    const { id, ids } = drinks('Tea', 'Coffee')
    earlier(2 * DAY + HOUR, () => lists.answer(id, ids.Tea!, ids.Coffee!))
    await useNuxtApp().$i18n.setLocale('de')
    await open(id)

    expect(answers()).toEqual(['Tea gewann gegen Coffee'])
    expect(parts(rows()[0]!.querySelector('.history__meta'))).toEqual(['#1', '·', 'vorgestern', de.history.source.duel])
    expect(rows()[0]!.querySelector('.history__actions button')!.getAttribute('aria-label')).toBe('„Tea gewann gegen Coffee“ löschen')
  })

  it('deletes an answer the ranking depends on, which puts the list back in progress', async () => {
    const lists = useListsStore()
    const { id, ids } = drinks('Tea', 'Coffee', 'Cocoa')
    lists.answer(id, ids.Tea!, ids.Coffee!)
    lists.answer(id, ids.Coffee!, ids.Cocoa!)
    await open(id)

    const question = await deleteAnswer('Coffee beat Cocoa')
    expect(question).toContain('Delete “Coffee beat Cocoa”?')
    expect(question).toContain(en.history.deleteConfirm.changed)
    inConfirm(en.lists.delete).click()
    await settle()

    expect(answers()).toEqual(['Tea beat Coffee'])
    expect(lists.analysis(id).status).toBe('in-progress')
    expect(parts(main().querySelector('.history__status'))).toEqual(['1 answer', en.lists.status.inProgress])
    await vi.waitFor(() => expect(focusedLabel()).toBe('Delete “Tea beat Coffee”'))
  })

  it('says when other answers back the ranking up, and keeps it ranked', async () => {
    const lists = useListsStore()
    const { id, ids } = drinks('Tea', 'Coffee', 'Cocoa')
    lists.answer(id, ids.Tea!, ids.Coffee!)
    lists.answer(id, ids.Coffee!, ids.Cocoa!)
    lists.answer(id, ids.Tea!, ids.Cocoa!)
    await open(id)

    expect(await deleteAnswer('Tea beat Cocoa')).toContain(en.history.deleteConfirm.kept)
    inConfirm(en.lists.delete).click()
    await settle()

    expect(answers()).toEqual(['Coffee beat Cocoa', 'Tea beat Coffee'])
    expect(lists.analysis(id).status).toBe('ranked')
    await vi.waitFor(() => expect(focusedLabel()).toBe('Delete “Coffee beat Cocoa”'))
  })

  it('says the list starts from scratch when its last answer goes, even if that answer placed nothing', async () => {
    const lists = useListsStore()
    const { id } = drinks('Tea', 'Coffee', 'Cocoa')
    // The ranking grows from the first item in the order, so an answer between the other two places nothing.
    const [, better, worse] = lists.list(id)!.order
    lists.answer(id, better!, worse!)
    const name = (itemId: string) => lists.list(id)!.items.find(item => item.id === itemId)!.name
    await open(id)

    expect(await deleteAnswer(`${name(better!)} beat ${name(worse!)}`)).toContain(en.history.deleteConfirm.last)
    inConfirm(en.lists.delete).click()
    await settle()

    expect(lists.analysis(id).status).toBe('new')
  })

  it('keeps the answer when the deletion is cancelled', async () => {
    const lists = useListsStore()
    const { id, ids } = drinks('Tea', 'Coffee')
    lists.answer(id, ids.Tea!, ids.Coffee!)
    await open(id)

    await deleteAnswer('Tea beat Coffee')
    inConfirm(en.common.cancel).click()
    await settle()

    expect(answers()).toEqual(['Tea beat Coffee'])
    await vi.waitFor(() => expect(focusedLabel()).toBe('Delete “Tea beat Coffee”'))
  })

  it('moves focus to the way back once the last answer is gone', async () => {
    const lists = useListsStore()
    const { id, ids } = drinks('Tea', 'Coffee')
    lists.answer(id, ids.Tea!, ids.Coffee!)
    await open(id)

    expect(await deleteAnswer('Tea beat Coffee')).toContain(en.history.deleteConfirm.last)
    inConfirm(en.lists.delete).click()
    await settle()

    expect(main().querySelector('.ui-empty-state')).not.toBeNull()
    expect(lists.analysis(id).status).toBe('new')
    await vi.waitFor(() => expect(focusedLabel()).toBe(en.history.back))
  })
})
