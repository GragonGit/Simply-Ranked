import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { de, en } from './messages'
import { buildKnowledge, engineInput } from '#engine'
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

/** The flip or delete button of the answer that reads `answer`. */
const button = (answer: string, action: 'flip' | 'delete') =>
  rows().find(row => text(row.querySelector('.history__text')) === answer)!.querySelector<HTMLElement>(`[data-action="${action}"]`)!

async function deleteAnswer(answer: string) {
  button(answer, 'delete').click()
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
      ['#2', '·', 'now', en.answer.source.inherited],
      ['#1', '·', '2 days ago', en.answer.source.duel],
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
    expect(parts(rows()[0]!.querySelector('.history__meta'))).toEqual(['#1', '·', 'vorgestern', de.answer.source.duel])
    expect(button('Tea gewann gegen Coffee', 'delete').getAttribute('aria-label')).toBe('„Tea gewann gegen Coffee“ löschen')
    expect(button('Tea gewann gegen Coffee', 'flip').getAttribute('aria-label')).toBe('„Tea gewann gegen Coffee“ umdrehen')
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

describe('flipping answers', () => {
  const alertDialogs = () => [...document.querySelectorAll<HTMLElement>('[role="alertdialog"]')]
  const conflictDialog = () => document.querySelector('.conflict-dialog__choices')?.closest<HTMLElement>('[role="alertdialog"]') ?? null
  const choices = () => [...conflictDialog()!.querySelectorAll<HTMLElement>('.conflict-dialog__choice')]
  const choiceTexts = () => choices().map(choice => text(choice.querySelector('.answer-text')))
  const checkedChoice = () => conflictDialog()!.querySelector<HTMLInputElement>('input:checked')!
  const askDialog = () => document.querySelector('.conflict-dialog__pair')?.closest<HTMLElement>('[role="alertdialog"]') ?? null
  const inConflict = (label: string) => [...(conflictDialog() ?? askDialog())!.querySelectorAll<HTMLElement>('button')].find(element => text(element) === label)!
  const pickNames = () => [...askDialog()!.querySelectorAll('.conflict-dialog__name')].map(text)

  async function flip(answer: string) {
    const target = button(answer, 'flip')
    target.focus()
    target.click()
    await settle()
  }

  async function choose(answer: string) {
    choices().find(choice => text(choice.querySelector('.answer-text')) === answer)!.querySelector('input')!.click()
    await settle()
  }

  async function press(label: string) {
    inConflict(label).click()
    await settle()
  }

  /** Picks `name` in the pair asked now. */
  async function pick(name: string, detail = 1) {
    const target = [...askDialog()!.querySelectorAll<HTMLElement>('.conflict-dialog__pick')].find(element => text(element.querySelector('.conflict-dialog__name')) === name)!
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }))
    await settle()
  }

  /** Throws a CycleError if a cycle was saved. */
  const expectNoCycle = (id: string) => expect(() => buildKnowledge(engineInput(useListsStore().list(id)!))).not.toThrow()

  /** Tea beat Coffee and Coffee beat Cocoa, so Tea beat Cocoa can't flip without one of them going. */
  function triangle() {
    const lists = useListsStore()
    const drink = drinks('Tea', 'Coffee', 'Cocoa')
    lists.answer(drink.id, drink.ids.Tea!, drink.ids.Coffee!)
    lists.answer(drink.id, drink.ids.Coffee!, drink.ids.Cocoa!)
    lists.answer(drink.id, drink.ids.Tea!, drink.ids.Cocoa!)
    return drink.id
  }

  it('flips an answer after asking, when no other answer speaks against it', async () => {
    const lists = useListsStore()
    const { id, ids } = drinks('Tea', 'Coffee', 'Cocoa')
    lists.answer(id, ids.Tea!, ids.Coffee!)
    lists.answer(id, ids.Coffee!, ids.Cocoa!)
    await open(id)

    await flip('Coffee beat Cocoa')
    expect(text(confirmDialog())).toContain('Flip “Coffee beat Cocoa”?')
    expect(text(confirmDialog())).toContain('It becomes “Cocoa beat Coffee”.')
    inConfirm(en.history.flipConfirm.confirm).click()
    await settle()

    expect(answers()).toEqual(['Cocoa beat Coffee', 'Tea beat Coffee'])
    expect(lists.analysis(id).status).toBe('in-progress')
    await vi.waitFor(() => expect(focusedLabel()).toBe('Flip “Cocoa beat Coffee”'))
  })

  it('keeps the answer when the flip is cancelled', async () => {
    const lists = useListsStore()
    const { id, ids } = drinks('Tea', 'Coffee')
    lists.answer(id, ids.Tea!, ids.Coffee!)
    await open(id)

    await flip('Tea beat Coffee')
    inConfirm(en.common.cancel).click()
    await settle()

    expect(answers()).toEqual(['Tea beat Coffee'])
  })

  it('asks which answer has to go when a flip contradicts others, suggesting the weakest', async () => {
    const id = triangle()
    await open(id)

    await flip('Tea beat Cocoa')

    expect(alertDialogs()).toEqual([conflictDialog()])
    expect(text(conflictDialog())).toContain(en.conflict.title)
    expect(text(conflictDialog())).toContain('You said “Tea beat Coffee” and “Coffee beat Cocoa”, but now “Cocoa beat Tea”. One of these has to go.')
    expect(choiceTexts()).toEqual(['Tea beat Coffee', 'Coffee beat Cocoa'])
    expect(parts(choices()[0]!.querySelector('.conflict-dialog__meta'))).toEqual(['#1', '·', 'now', en.answer.source.duel])
    // Both answers are as strong, so the older one is suggested.
    expect(text(choices()[0])).toContain(en.conflict.suggested)
    expect(text(choices()[1])).not.toContain(en.conflict.suggested)
    expect(checkedChoice().closest('label')).toBe(choices()[0])
    expect(document.activeElement).toBe(checkedChoice())
  })

  it.each([
    ['Tea beat Coffee', ['Cocoa beat Tea', 'Coffee beat Cocoa']],
    ['Coffee beat Cocoa', ['Cocoa beat Tea', 'Tea beat Coffee']],
  ])('drops “%s” and flips', async (dropped, remaining) => {
    const id = triangle()
    await open(id)

    await flip('Tea beat Cocoa')
    await choose(dropped)
    await press(en.conflict.drop)

    expect(conflictDialog()).toBeNull()
    expect(answers()).toEqual(remaining)
    expectNoCycle(id)
    await vi.waitFor(() => expect(focusedLabel()).toBe('Flip “Cocoa beat Tea”'))
  })

  it('changes nothing when the conflict is cancelled, with the button or Esc', async () => {
    const id = triangle()
    await open(id)
    const before = useListsStore().list(id)!.log

    await flip('Tea beat Cocoa')
    await press(en.common.cancel)
    expect(conflictDialog()).toBeNull()
    await vi.waitFor(() => expect(focusedLabel()).toBe('Flip “Tea beat Cocoa”'))

    await flip('Tea beat Cocoa')
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await settle()
    expect(conflictDialog()).toBeNull()

    expect(useListsStore().list(id)!.log).toBe(before)
  })

  it('asks again while another answer still contradicts, and saves nothing until it fits', async () => {
    const lists = useListsStore()
    const { id, ids } = drinks('Tea', 'Coffee', 'Cocoa', 'Milk')
    // Tea beats Milk by way of Coffee and of Cocoa, besides the direct answer.
    lists.answer(id, ids.Tea!, ids.Coffee!)
    lists.answer(id, ids.Coffee!, ids.Milk!)
    lists.answer(id, ids.Tea!, ids.Cocoa!)
    lists.answer(id, ids.Cocoa!, ids.Milk!)
    lists.answer(id, ids.Tea!, ids.Milk!)
    const before = lists.list(id)!.log
    await open(id)

    await flip('Tea beat Milk')
    expect(choiceTexts()).toEqual(['Tea beat Coffee', 'Coffee beat Milk'])
    await press(en.conflict.drop)
    expect(choiceTexts()).toEqual(['Tea beat Cocoa', 'Cocoa beat Milk'])
    expect(document.activeElement).toBe(checkedChoice())
    expect(lists.list(id)!.log).toBe(before)

    await press(en.common.cancel)
    expect(lists.list(id)!.log).toBe(before)

    await flip('Tea beat Milk')
    await press(en.conflict.drop)
    await press(en.conflict.drop)
    expect(answers()).toEqual(['Milk beat Tea', 'Cocoa beat Milk', 'Coffee beat Milk'])
    expectNoCycle(id)
  })

  it('drops agreeing answers on the same pair together', async () => {
    const lists = useListsStore()
    const { id, ids } = drinks('Tea', 'Coffee', 'Cocoa')
    lists.answer(id, ids.Tea!, ids.Coffee!)
    lists.answer(id, ids.Tea!, ids.Coffee!)
    lists.answer(id, ids.Coffee!, ids.Cocoa!)
    lists.answer(id, ids.Tea!, ids.Cocoa!)
    await open(id)

    await flip('Tea beat Cocoa')
    expect(text(choices()[0]!.querySelector('.conflict-dialog__meta'))).toBe('2 answers')
    // Said twice, Tea beat Coffee is the stronger one.
    expect(text(choices()[1])).toContain(en.conflict.suggested)
    await choose('Tea beat Coffee')
    await press(en.conflict.drop)

    expect(answers()).toEqual(['Cocoa beat Tea', 'Coffee beat Cocoa'])
    expectNoCycle(id)
  })

  it('is translated', async () => {
    const id = triangle()
    await useNuxtApp().$i18n.setLocale('de')
    await open(id)

    await flip('Tea gewann gegen Cocoa')

    expect(text(conflictDialog())).toContain('Du hast „Tea gewann gegen Coffee“ und „Coffee gewann gegen Cocoa“ gesagt, jetzt aber „Cocoa gewann gegen Tea“. Eine dieser Antworten muss weg.')
    expect(parts(choices()[0]!.querySelector('.conflict-dialog__meta'))).toEqual(['#1', '·', 'jetzt', de.answer.source.duel])
  })

  describe('asking again', () => {
    it('asks the pairs of the cycle one after another, and saves the fresh answers in place of its answers', async () => {
      const id = triangle()
      await open(id)

      await flip('Tea beat Cocoa')
      await press(en.conflict.askAgain)

      expect(conflictDialog()).toBeNull()
      expect(text(askDialog()!.querySelector('h2'))).toBe(en.duel.question)
      expect(text(askDialog())).toContain('Duel 1 of 3')
      expect(askDialog()!.querySelector('[role="group"]')!.getAttribute('aria-label')).toBe('Duel 1 of 3')
      expect(pickNames().toSorted()).toEqual(['Cocoa', 'Tea'])
      expect(document.activeElement).toBe(askDialog()!.querySelector('.conflict-dialog__pick'))

      await pick('Cocoa')
      expect(text(askDialog())).toContain('Duel 2 of 3')
      expect(pickNames().toSorted()).toEqual(['Coffee', 'Tea'])
      expect(document.activeElement).toBe(askDialog()!.querySelector('.conflict-dialog__pick'))
      await pick('Tea')
      expect(pickNames().toSorted()).toEqual(['Cocoa', 'Coffee'])
      expect(answers()).toEqual(['Tea beat Cocoa', 'Coffee beat Cocoa', 'Tea beat Coffee'])
      await pick('Cocoa')

      expect(askDialog()).toBeNull()
      expect(answers()).toEqual(['Cocoa beat Coffee', 'Tea beat Coffee', 'Cocoa beat Tea'])
      expect(parts(main().querySelector('.history__meta'))).toEqual(['#3', '·', 'now', en.answer.source.duel])
      expectNoCycle(id)
      await vi.waitFor(() => expect(focusedLabel()).toBe('Flip “Cocoa beat Coffee”'))
    })

    it('asks with the list\'s question, and asks a pair only once', async () => {
      const lists = useListsStore()
      const { id, ids } = drinks('Tea', 'Coffee')
      lists.updateList(id, { description: 'What do you drink in the morning?' })
      lists.answer(id, ids.Tea!, ids.Coffee!)
      lists.answer(id, ids.Tea!, ids.Coffee!)
      await open(id)

      await flip('Tea beat Coffee')
      await press(en.conflict.askAgain)

      expect(text(askDialog()!.querySelector('h2'))).toBe('What do you drink in the morning?')
      expect(text(askDialog())).toContain('Duel 1 of 1')
      await pick('Coffee')
      expect(answers()).toEqual(['Coffee beat Tea'])
    })

    it('ignores the second click of a double click', async () => {
      const id = triangle()
      await open(id)

      await flip('Tea beat Cocoa')
      await press(en.conflict.askAgain)
      await pick('Tea')
      await pick('Tea', 2)

      expect(text(askDialog())).toContain('Duel 2 of 3')
    })

    it('leaves a skipped pair without an answer, and logs the skip', async () => {
      const lists = useListsStore()
      const id = triangle()
      await open(id)

      await flip('Tea beat Cocoa')
      await press(en.conflict.askAgain)
      await press(en.duel.skip)
      await pick('Tea')
      await pick('Coffee')

      expect(answers()).toEqual(['Coffee beat Cocoa', 'Tea beat Coffee'])
      const skips = lists.list(id)!.log.filter(entry => entry.kind === 'skip')
      expect(skips.map(entry => [entry.a, entry.b].map(item => lists.list(id)!.items.find(({ id }) => id === item)!.name).toSorted()))
        .toEqual([['Cocoa', 'Tea']])
    })

    it('changes nothing when cancelled while asking, with the button or Esc', async () => {
      const id = triangle()
      await open(id)
      const before = useListsStore().list(id)!.log

      await flip('Tea beat Cocoa')
      await press(en.conflict.askAgain)
      await pick('Tea')
      await press(en.common.cancel)
      expect(askDialog()).toBeNull()
      await vi.waitFor(() => expect(focusedLabel()).toBe('Flip “Tea beat Cocoa”'))

      await flip('Tea beat Cocoa')
      await press(en.conflict.askAgain)
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      await settle()
      expect(askDialog()).toBeNull()

      expect(useListsStore().list(id)!.log).toBe(before)
    })

    it('comes back without asking again when the fresh answers contradict each other', async () => {
      const lists = useListsStore()
      const id = triangle()
      await open(id)
      const before = lists.list(id)!.log

      await flip('Tea beat Cocoa')
      await press(en.conflict.askAgain)
      await pick('Cocoa')
      await pick('Tea')
      await pick('Coffee')

      expect(text(conflictDialog())).toContain('You said “Cocoa beat Tea” and “Tea beat Coffee”, but now “Coffee beat Cocoa”.')
      expect(choiceTexts()).toEqual(['Cocoa beat Tea', 'Tea beat Coffee'])
      expect(text(choices()[0]!.querySelector('.conflict-dialog__meta'))).toBe(en.conflict.fresh)
      expect(inConflict(en.conflict.askAgain)).toBeUndefined()
      expect(document.activeElement).toBe(checkedChoice())
      expect(lists.list(id)!.log).toBe(before)

      await choose('Cocoa beat Tea')
      await press(en.conflict.drop)

      expect(conflictDialog()).toBeNull()
      expect(answers()).toEqual(['Coffee beat Cocoa', 'Tea beat Coffee'])
      expectNoCycle(id)
    })

    it('can drop a stored answer that contradicts the fresh ones', async () => {
      const lists = useListsStore()
      const { id, ids } = drinks('Tea', 'Coffee', 'Cocoa', 'Milk')
      lists.answer(id, ids.Tea!, ids.Coffee!)
      lists.answer(id, ids.Coffee!, ids.Cocoa!)
      lists.answer(id, ids.Tea!, ids.Cocoa!)
      lists.answer(id, ids.Tea!, ids.Milk!)
      lists.answer(id, ids.Milk!, ids.Coffee!)
      await open(id)

      await flip('Tea beat Cocoa')
      expect(choiceTexts()).toEqual(['Tea beat Coffee', 'Coffee beat Cocoa'])
      await press(en.conflict.askAgain)
      await pick('Cocoa')
      await pick('Coffee')
      await pick('Coffee')

      // Tea still beats Coffee by way of Milk.
      expect(choiceTexts()).toEqual(['Tea beat Milk', 'Milk beat Coffee'])
      expect(parts(choices()[0]!.querySelector('.conflict-dialog__meta'))).toEqual(['#4', '·', 'now', en.answer.source.duel])
      await choose('Tea beat Milk')
      await press(en.conflict.drop)

      expect(answers()).toEqual(['Coffee beat Cocoa', 'Coffee beat Tea', 'Cocoa beat Tea', 'Milk beat Coffee'])
      expectNoCycle(id)
    })

    it('is translated', async () => {
      const id = triangle()
      await useNuxtApp().$i18n.setLocale('de')
      await open(id)

      await flip('Tea gewann gegen Cocoa')
      await press(de.conflict.askAgain)
      expect(text(askDialog()!.querySelector('h2'))).toBe(de.duel.question)
      expect(text(askDialog())).toContain('Duell 1 von 3')
      expect(text(askDialog())).toContain(de.duel.or)
      await pick('Cocoa')
      await pick('Tea')
      await pick('Coffee')

      expect(text(choices()[0]!.querySelector('.conflict-dialog__meta'))).toBe(de.conflict.fresh)
    })
  })
})
