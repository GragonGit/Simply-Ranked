import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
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

async function open(id: string, mode?: 'refine') {
  const wrapper = await mountSuspended(App, { route: `/lists/${id}/duel${mode ? `?mode=${mode}` : ''}`, attachTo: document.body })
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
    // Two items right after their duel have nothing left to check either.
    await open(ranked.id, 'refine')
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

  it('keeps a line free for a missing description only when the list has some', async () => {
    const lists = useListsStore()
    const some = lists.createList({ title: 'Some', items: [{ name: 'A', description: 'First' }, { name: 'B' }] })
    const descriptions = () => cards().map(card => card.querySelector('.duel-card__description')?.textContent)

    await open(some.id)
    expect(descriptions().toSorted()).toEqual(['', 'First'])

    await open(seasons().id)
    expect(descriptions()).toEqual([undefined, undefined])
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

  it('passes the focus on when the last undo turns the button off', async () => {
    const list = seasons()
    await open(list.id)
    await press('ArrowLeft')
    await press('ArrowLeft')

    button(en.duel.undo).focus()
    await click(button(en.duel.undo))
    expect(document.activeElement).toBe(button(en.duel.undo))
    await click(button(en.duel.undo))
    expect(document.activeElement).toBe(main().querySelector('h1'))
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

  it('shows the whole images with the button or ↑, until it is switched off or the page is left', async () => {
    const image = { kind: 'url' as const, url: 'https://example.com/a.png', position: CENTERED }
    const list = useListsStore().createList({ title: 'Faces', items: ['A', 'B', 'C'].map(name => ({ name, image })) })
    const whole = () => cards().map(card => card.querySelector('img')!.classList.contains('item-avatar__image--whole'))
    const toggle = () => button(en.duel.fullImages)
    await open(list.id)
    expect(toggle().getAttribute('aria-pressed')).toBe('false')
    expect(whole()).toEqual([false, false])

    expect((await press('ArrowUp')).defaultPrevented).toBe(true)
    expect(toggle().getAttribute('aria-pressed')).toBe('true')
    expect(whole()).toEqual([true, true])

    await press('ArrowLeft')
    expect(whole()).toEqual([true, true])

    await click(toggle())
    expect(whole()).toEqual([false, false])

    await click(toggle())
    await press('Escape')
    await useRouter().push(`/lists/${list.id}/duel`)
    await settle()
    expect(whole()).toEqual([false, false])
  })

  it('has no switch for full images in a list without images, and leaves ↑ to the browser', async () => {
    await open(seasons().id)

    expect(button(en.duel.fullImages)).toBeUndefined()
    expect(main().querySelector('.duel__legend')!.textContent).not.toContain(en.duel.fullImages)
    expect((await press('ArrowUp')).defaultPrevented).toBe(false)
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

describe('Refine', () => {
  const best = ['Summer', 'Spring', 'Autumn', 'Winter']
  const meter = () => main().querySelector('.duel__progress [role="progressbar"]')!
  const toast = () => document.querySelector('.ui-toast')?.textContent ?? ''
  const conflictDialog = () => document.querySelector<HTMLElement>('[role="alertdialog"]')
  const inDialog = (label: string) => [...conflictDialog()!.querySelectorAll<HTMLElement>('button')].find(element => element.textContent?.trim() === label)!
  const sources = (id: string) => useListsStore().list(id)!.log.flatMap(entry => (entry.kind === 'answer' ? [entry.source] : []))

  /** The Seasons ranked as `best` with only the neighbors compared, so 3 of their 6 nearby pairs. */
  function rankedSeasons() {
    const lists = useListsStore()
    const list = seasons()
    const [summer, spring, autumn, winter] = best.map(name => list.items.find(item => item.name === name)!.id)
    lists.answer(list.id, summer!, spring!)
    lists.answer(list.id, spring!, autumn!)
    lists.answer(list.id, autumn!, winter!)
    return list
  }

  /** Picks as someone who likes `best`, and returns the winner and the loser. */
  async function agree() {
    const [left, right] = cardNames() as [string, string]
    const leftWins = best.indexOf(left) < best.indexOf(right)
    await press(leftWins ? 'ArrowLeft' : 'ArrowRight')
    return leftWins ? [left, right] : [right, left]
  }

  async function pickName(name: string) {
    await press(cardNames()[0] === name ? 'ArrowLeft' : 'ArrowRight')
  }

  it('checks a ranked list pair by pair until every nearby pair is compared', async () => {
    const list = rankedSeasons()
    await open(list.id, 'refine')

    expect(document.title).toContain('Refine: Seasons')
    expect(cardNames().toSorted()).toEqual(['Summer', 'Winter'])
    expect(progress()).toBe('Ranking strength 50% · 3 duels left')
    expect(meter().getAttribute('aria-valuenow')).toBe('50')
    expect(meter().getAttribute('aria-valuetext')).toBe('Ranking strength 50%, 3 to go.')

    expect(await agree()).toEqual(['Summer', 'Winter'])
    expect(announcement()).toBe('Summer beats Winter. Ranking strength 66%, 2 to go.')
    expect(progress()).toBe('Ranking strength 66% · 2 duels left')
    await agree()
    expect(progress()).toBe('Ranking strength 83% · 1 duel left')
    await agree()

    // The list page may still be loading.
    await vi.waitFor(() => expect(path()).toBe(`/lists/${list.id}`))
    expect(toast()).toContain('“Seasons” is fully checked')
    expect(log(list.id).answers.slice(3)).toEqual(['Summer > Winter', 'Summer > Autumn', 'Spring > Winter'])
    expect(sources(list.id)).toEqual(['duel', 'duel', 'duel', 'refine', 'refine', 'refine'])
  })

  it('goes on with the same session after a reload, and asks a skipped pair in the next one', async () => {
    const list = rankedSeasons()
    useListsStore().startRefine(list.id)
    const wrapper = await open(list.id, 'refine')

    await press(' ')
    expect(cardNames().toSorted()).toEqual(['Autumn', 'Summer'])
    wrapper.unmount()
    await open(list.id, 'refine')
    expect(cardNames().toSorted()).toEqual(['Autumn', 'Summer'])
    expect(progress()).toBe('Ranking strength 50% · 2 duels left')

    await agree()
    await agree()
    // The list page may still be loading.
    await vi.waitFor(() => expect(path()).toBe(`/lists/${list.id}`))
    expect(toast()).toContain(en.duel.refinePaused)
    expect(toast()).toContain(en.duel.refineSkipped)

    // Refine on the list page starts a new session. Links don't navigate in the test browser, so the
    // route is opened by hand.
    const refine = button(en.listPage.refine)
    await click(refine)
    await useRouter().push(refine.getAttribute('href')!)
    await settle()
    expect(cardNames().toSorted()).toEqual(['Summer', 'Winter'])
  })

  it('brings an undone pair back, and undoes into normal duels until the list is ranked again', async () => {
    const list = rankedSeasons()
    await open(list.id, 'refine')

    await agree()
    await press('z', { ctrlKey: true })
    expect(cardNames().toSorted()).toEqual(['Summer', 'Winter'])
    expect(progress()).toBe('Ranking strength 50% · 3 duels left')

    await press('z', { ctrlKey: true })
    expect(useListsStore().analysis(list.id).status).toBe('in-progress')
    expect(progress()).toMatch(/^Duel 3 · /)
    while (progress().startsWith('Duel')) await agree()

    expect(path()).toBe(`/lists/${list.id}/duel`)
    expect(progress()).toMatch(/^Ranking strength /)
    expect(toast()).toBe('')
  })

  it('opens the conflict dialog for an answer that contradicts the others, and saves nothing on Cancel', async () => {
    const list = rankedSeasons()
    await open(list.id, 'refine')

    await pickName('Winter')
    expect(conflictDialog()?.textContent).toContain('but now “Winter beat Summer”')
    await click(inDialog(en.common.cancel))
    expect(conflictDialog()).toBeNull()
    expect(cardNames().toSorted()).toEqual(['Summer', 'Winter'])
    expect(log(list.id).answers).toEqual(['Summer > Spring', 'Spring > Autumn', 'Autumn > Winter'])

    // Every answer of the loop is as strong as the others, so the oldest is suggested.
    await pickName('Winter')
    await click(inDialog(en.conflict.drop))
    expect(log(list.id).answers).toEqual(['Spring > Autumn', 'Autumn > Winter', 'Winter > Summer'])
    expect(sources(list.id).at(-1)).toBe('refine')
    expect(path()).toBe(`/lists/${list.id}/duel`)
    expect(progress()).toBe('Ranking strength 50% · 3 duels left')
  })

  it('takes the answers given when the conflict dialog asks the pairs again', async () => {
    const list = rankedSeasons()
    await open(list.id, 'refine')

    await pickName('Winter')
    await click(inDialog(en.conflict.askAgain))
    for (const name of ['Summer', 'Summer', 'Spring', 'Autumn']) {
      const target = [...conflictDialog()!.querySelectorAll<HTMLElement>('.conflict-dialog__pick')].find(element => element.querySelector('.conflict-dialog__name')!.textContent!.trim() === name)!
      await click(target)
    }

    expect(conflictDialog()).toBeNull()
    expect(log(list.id).answers).toEqual(['Summer > Winter', 'Summer > Spring', 'Spring > Autumn', 'Autumn > Winter'])
    expect(announcement()).toBe('Ranking strength 66%, 2 to go.')
    expect(cardNames().toSorted()).toEqual(['Autumn', 'Summer'])
  })
})
