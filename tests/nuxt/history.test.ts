import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { closeApp, itemId, openApp, resetLists, settle } from './app-helpers'
import { en } from './messages'

const lists = () => useListsStore()
const openDialogs = () => [...document.querySelectorAll<HTMLElement>('[role="alertdialog"][data-state="open"]')]
const conflictDialog = () => openDialogs().find(dialog => dialog.textContent?.includes(en.conflict.title))

async function clickInDialog(text: string) {
  const button = openDialogs().flatMap(dialog => [...dialog.querySelectorAll<HTMLElement>('button')]).find(candidate => candidate.textContent?.trim() === text)
  if (!button) throw new Error(`No button "${text}" in an open dialog`)
  button.click()
  await settle()
}

/** The answers as "winner>loser", oldest first. */
function answers(id: string) {
  const name = (item: string) => lists().lists[id]!.items.find(candidate => candidate.id === item)!.name
  return lists().lists[id]!.log.flatMap(entry => (entry.kind === 'answer' ? [`${name(entry.winner)}>${name(entry.loser)}`] : []))
}

/** a > b, b > c and a > c. Flipping a > c contradicts the other two. */
function triangle() {
  const id = lists().createList({ title: 'Letters' }, ['a', 'b', 'c'].map(name => ({ name })))
  const answer = (winner: string, loser: string) => lists().answer(id, itemId(id, winner), itemId(id, loser))
  answer('a', 'b')
  answer('b', 'c')
  answer('a', 'c')
  return id
}

async function flipNewest(id: string) {
  await openApp(`/lists/${id}/history`)
  document.querySelector<HTMLElement>('[aria-label="Flip answer #3"]')!.click()
  await settle()
  await clickInDialog(en.history.flip)
  expect(conflictDialog()).toBeDefined()
}

function selectStep(text: string) {
  const option = [...conflictDialog()!.querySelectorAll('label')].find(label => label.textContent?.includes(text))!
  option.querySelector('input')!.click()
}

beforeEach(resetLists)
afterEach(closeApp)

describe('history', () => {
  it('lists the answers newest first, without skips', async () => {
    const id = triangle()
    lists().skip(id, itemId(id, 'a'), itemId(id, 'b'))
    await openApp(`/lists/${id}/history`)

    const entries = [...document.querySelectorAll('.history__entry')]
    expect(entries.map(entry => entry.querySelector('.history__duel')?.textContent)).toEqual(['a beat c', 'b beat c', 'a beat b'])
    expect(entries.map(entry => entry.querySelector('.history__number')?.textContent)).toEqual(['#3', '#2', '#1'])
    expect(entries[0]!.textContent).toContain(en.history.source.duel)
  })

  it('deletes an answer after asking', async () => {
    const id = triangle()
    await openApp(`/lists/${id}/history`)

    document.querySelector<HTMLElement>('[aria-label="Delete answer #1"]')!.click()
    await settle()
    await clickInDialog(en.common.delete)

    expect(answers(id)).toEqual(['b>c', 'a>c'])
  })

  it('flips an answer that contradicts nothing', async () => {
    const id = lists().createList({ title: 'Letters' }, ['a', 'b'].map(name => ({ name })))
    lists().answer(id, itemId(id, 'a'), itemId(id, 'b'))
    await openApp(`/lists/${id}/history`)

    document.querySelector<HTMLElement>('[aria-label="Flip answer #1"]')!.click()
    await settle()
    await clickInDialog(en.history.flip)

    expect(conflictDialog()).toBeUndefined()
    expect(answers(id)).toEqual(['b>a'])
  })
})

describe('conflict dialog after a flip', () => {
  it('names the contradiction and pre-selects the weakest step, the oldest on a tie', async () => {
    const id = triangle()
    await flipNewest(id)

    expect(conflictDialog()!.textContent).toContain('You said a beats b and b beats c, but now c beats a.')
    const checked = conflictDialog()!.querySelector<HTMLInputElement>('input:checked')!.closest('label')!
    expect(checked.textContent).toContain('a beats b')
    expect(checked.textContent).toContain(en.conflict.suggested)
  })

  it('keeps the original answer on cancel', async () => {
    const id = triangle()
    await flipNewest(id)

    await clickInDialog(en.common.cancel)

    expect(conflictDialog()).toBeUndefined()
    expect(answers(id)).toEqual(['a>b', 'b>c', 'a>c'])
  })

  it('deletes the answer when the flipped one is dropped', async () => {
    const id = triangle()
    await flipNewest(id)

    selectStep('c beats a')
    await clickInDialog(en.conflict.drop)

    expect(answers(id)).toEqual(['a>b', 'b>c'])
  })

  it('drops the chosen step and then flips', async () => {
    const id = triangle()
    await flipNewest(id)

    await clickInDialog(en.conflict.drop)

    expect(answers(id)).toEqual(['b>c', 'c>a'])
    expect(lists().analysisOf(id).status).toBe('ranked')
  })

  it('asks every pair of the cycle again', async () => {
    const id = triangle()
    await flipNewest(id)

    await clickInDialog(en.conflict.askAgain)
    for (let pair = 1; pair <= 3; pair++) {
      expect(conflictDialog()!.textContent).toContain(`Pair ${pair} of 3`)
      const names = [...conflictDialog()!.querySelectorAll('.conflict__pair button')].map(button => button.textContent!.trim()).sort()
      await clickInDialog(names[0]!)
    }

    expect(conflictDialog()).toBeUndefined()
    expect(answers(id).sort()).toEqual(['a>b', 'a>c', 'b>c'])
    expect(lists().analysisOf(id).chain.map(item => lists().lists[id]!.items.find(candidate => candidate.id === item)!.name)).toEqual(['a', 'b', 'c'])
  })

  it('comes back without "Ask me again" when the fresh answers contradict each other', async () => {
    const id = triangle()
    await flipNewest(id)

    await clickInDialog(en.conflict.askAgain)
    for (const winner of ['c', 'a', 'b']) await clickInDialog(winner)

    expect(conflictDialog()!.textContent).toContain('but now b beats c')
    expect(openDialogs().some(dialog => dialog.textContent?.includes(en.conflict.askAgain))).toBe(false)
    await clickInDialog(en.conflict.drop)

    expect(conflictDialog()).toBeUndefined()
    expect(answers(id)).toHaveLength(2)
    expect(() => lists().analysisOf(id)).not.toThrow()
  })
})
