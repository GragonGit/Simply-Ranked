import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { REFINE_TARGET } from '../../engine'
import { pairKey } from '../../engine/pairs'
import { click, closeApp, itemId, openApp, openMenu, rankByName, resetLists, settle } from './app-helpers'
import { en } from './messages'

const lists = () => useListsStore()
const create = (names: string[]) => lists().createList({ title: 'Letters' }, names.map(name => ({ name })))
const cardNames = () => [...document.querySelectorAll('.duel-card__name')].map(name => name.textContent?.trim() ?? '')
const path = () => useRouter().currentRoute.value.path
const openDialog = () => document.querySelector<HTMLElement>('[role="alertdialog"][data-state="open"]')

async function press(key: string) {
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  await settle()
}

/** Picks the name that comes first in the alphabet, which agrees with rankByName. */
async function pickByName() {
  const [left, right] = cardNames()
  await press(left! < right! ? 'ArrowLeft' : 'ArrowRight')
}

async function openListMenu() {
  await openMenu(document.querySelector<HTMLElement>(`.list-page__actions [aria-label="${en.common.moreActions}"]`)!)
}

async function clickInDialog(text: string) {
  const button = [...openDialog()!.querySelectorAll<HTMLElement>('button')].find(candidate => candidate.textContent?.trim() === text)!
  button.click()
  await settle()
}

const movementLabels = () => Object.fromEntries([...document.querySelectorAll('.ranking__row')].map(row => [
  row.querySelector('.ranking-row__name')?.textContent?.trim(),
  row.querySelector('.ranking-row__movement .ranking-row__hidden')?.textContent?.trim(),
]))

beforeEach(resetLists)
afterEach(closeApp)

describe('Refine', () => {
  it('raises a ranked list to the target strength without repeating a pair', async () => {
    const id = create(['a', 'b', 'c', 'd', 'e', 'f'])
    rankByName(id)
    await openApp(`/lists/${id}`)
    const before = lists().assessmentOf(id)!.strength
    expect(before).toBeLessThan(REFINE_TARGET)
    expect(document.querySelector('.list-page__status')?.textContent).toContain(`Ranking strength ${Math.round(before * 100)}%`)

    await click(en.list.refine)
    await vi.waitFor(() => expect(useRouter().currentRoute.value.query.mode).toBe('refine'))
    await settle()
    expect(document.querySelector('.duel__list')?.textContent).toContain(en.duel.refineMode)
    for (let round = 0; round < 30 && path().endsWith('/duel'); round++) await pickByName()

    await vi.waitFor(() => expect(path()).toBe(`/lists/${id}`))
    expect(lists().assessmentOf(id)!.strength).toBeGreaterThanOrEqual(REFINE_TARGET)
    expect(lists().lists[id]!.refine).toBeNull()
    const refined = lists().lists[id]!.log.filter(entry => entry.kind === 'answer' && entry.source === 'refine')
    const pairs = refined.map(entry => entry.kind === 'answer' ? pairKey(entry.winner, entry.loser) : '')
    expect(new Set(pairs).size).toBe(pairs.length)
    await vi.waitFor(() => expect(document.body.textContent).toContain('Done refining'))
  })

  it('continues the same session after leaving', async () => {
    const id = create(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'])
    rankByName(id)
    await openApp(`/lists/${id}`)
    await click(en.list.refine)
    await vi.waitFor(() => expect(path()).toBe(`/lists/${id}/duel`))
    await settle()
    await pickByName()
    expect(path()).toBe(`/lists/${id}/duel`)
    await press('Escape')
    await vi.waitFor(() => expect(path()).toBe(`/lists/${id}`))

    expect(document.querySelector('.list-page__actions')?.textContent).toContain(en.list.continueRefine)
    await click(en.list.continueRefine)
    expect(lists().lists[id]!.refine!.asked).toHaveLength(1)
  })

  it('opens the conflict dialog when an answer contradicts the ranking', async () => {
    const id = create(['a', 'b', 'c', 'd'])
    rankByName(id)
    await openApp(`/lists/${id}/duel?mode=refine`)

    const [left, right] = cardNames()
    await press(left! > right! ? 'ArrowLeft' : 'ArrowRight')

    expect(openDialog()?.textContent).toContain(en.conflict.title)
    await clickInDialog(en.common.cancel)
    expect(lists().lists[id]!.log.some(entry => entry.kind === 'answer' && entry.source === 'refine')).toBe(false)
  })

  it('shows how sure each place is', async () => {
    const id = create(['a', 'b', 'c'])
    rankByName(id)
    await openApp(`/lists/${id}`)

    const indicators = [...document.querySelectorAll('.ranking-row__confidence')]
    expect(indicators).toHaveLength(3)
    expect(Object.values(en.ranking.confidence)).toContain(indicators[0]!.textContent?.trim())
  })
})

describe('Start over', () => {
  it('starts fresh after asking and shows how items moved once ranked again', async () => {
    const id = create(['a', 'b', 'c', 'd'])
    rankByName(id)
    await openApp(`/lists/${id}`)

    await openListMenu()
    await click(en.list.startOver)
    expect(openDialog()?.textContent).toContain(en.list.startOverRanked)
    await clickInDialog(en.list.startOver)
    expect(lists().analysisOf(id).status).toBe('new')

    // Last in the new order, so the others' moves stay easy to read.
    lists().addItems(id, [{ name: '0' }])
    const name = (item: string) => lists().lists[id]!.items.find(candidate => candidate.id === item)!.name
    for (let duel = lists().nextDuelOf(id); duel; duel = lists().nextDuelOf(id)) {
      const [winner, loser] = name(duel.a) > name(duel.b) ? [duel.a, duel.b] : [duel.b, duel.a]
      lists().answer(id, winner, loser)
    }
    await settle()

    expect(movementLabels()).toEqual({ d: 'up 3 places', c: 'up 1 place', b: 'down 1 place', a: 'down 3 places', 0: 'new' })
    expect(document.querySelector('.list-page__comparison')).not.toBeNull()

    await openListMenu()
    await click(en.list.clearComparison)
    expect(lists().lists[id]!.previousRanking).toBeNull()
    expect(document.querySelector('.ranking-row__movement')).toBeNull()
  })

  it('hides movement while the list is still in progress', async () => {
    const id = create(['a', 'b', 'c'])
    rankByName(id)
    lists().startOver(id)
    lists().answer(id, itemId(id, 'b'), itemId(id, 'a'))
    await openApp(`/lists/${id}`)

    expect(lists().analysisOf(id).status).toBe('in-progress')
    expect(document.querySelector('.ranking-row__movement')).toBeNull()
  })
})
