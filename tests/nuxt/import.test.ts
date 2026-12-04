import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeApp, itemId, openApp, rankByName, resetLists, settle } from './app-helpers'
import { en } from './messages'
import { SCHEMA_VERSION, type RankingList } from '~/persistence/schema'

const lists = () => useListsStore()
const create = (names: string[], title = 'Pizza') => lists().createList({ title }, names.map(name => ({ name })))
const openDialog = () => document.querySelector<HTMLElement>('[role="alertdialog"][data-state="open"]')

function fileOf(stored: RankingList[], extra: Record<string, unknown> = {}) {
  const content = JSON.stringify({ app: 'simply-ranked', kind: 'backup', schemaVersion: SCHEMA_VERSION, appVersion: '0', exportedAt: 1, lists: stored, images: {}, ...extra })
  return new File([content], 'backup.json', { type: 'application/json' })
}

/** Picks a file in the file button that shows `label`. */
async function pick(label: string, file: File) {
  const button = [...document.querySelectorAll('button')].find(candidate => candidate.textContent?.trim() === label)
  if (!button) throw new Error(`No "${label}" button`)
  const input = button.nextElementSibling as HTMLInputElement
  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  input.dispatchEvent(new Event('change'))
  await settle()
}

/** Like pick, for files that lead to a question first. */
async function pickAndWait(label: string, file: File) {
  await pick(label, file)
  await vi.waitFor(() => expect(openDialog()).toBeTruthy())
  await settle()
}

async function clickInDialog(text: string) {
  const button = [...openDialog()!.querySelectorAll<HTMLElement>('button')].find(candidate => candidate.textContent?.trim() === text)
  if (!button) throw new Error(`No "${text}" in the dialog`)
  button.click()
  await settle()
}

const snapshot = (id: string) => structuredClone(lists().lists[id]!)

beforeEach(resetLists)
afterEach(closeApp)

describe('import on Home', () => {
  it('round-trips a list without losing anything', async () => {
    const id = create(['a', 'b', 'c'])
    rankByName(id)
    lists().skip(id, itemId(id, 'a'), itemId(id, 'c'))
    const before = snapshot(id)
    lists().deleteList(id)
    await openApp('/')

    await pick(en.import.button, fileOf([before]))

    await vi.waitFor(() => expect(lists().lists[id]).toBeDefined())
    const { updatedAt: _, ...after } = lists().lists[id]!
    const { updatedAt: __, ...original } = before
    expect(after).toEqual(original)
    expect(document.body.textContent).toContain('1 list imported')
  })

  it('asks on a clash, then imports a copy or replaces', async () => {
    const id = create(['a', 'b'])
    const exported = snapshot(id)
    lists().updateList(id, { title: 'Changed here' })
    await openApp('/')

    await pickAndWait(en.import.button, fileOf([exported]))
    expect(openDialog()?.textContent).toContain('"Pizza" is already here')
    await clickInDialog(en.import.asCopy)
    await vi.waitFor(() => expect(lists().allLists).toHaveLength(2))
    const copy = lists().allLists.find(list => list.id !== id)!
    expect(copy.title).toBe('Pizza (copy)')
    expect(lists().lists[id]!.title).toBe('Changed here')
    // One imported list opens right away.
    await vi.waitFor(() => expect(useRouter().currentRoute.value.path).toBe(`/lists/${copy.id}`), { timeout: 5000 })
    await openApp('/')

    await pickAndWait(en.import.button, fileOf([exported]))
    await clickInDialog(en.import.replace)
    await vi.waitFor(() => expect(lists().lists[id]!.title).toBe('Pizza'))
    expect(lists().allLists).toHaveLength(2)
  })

  it('resolves cycles before saving, and saves nothing on cancel', async () => {
    const id = create(['a', 'b', 'c'])
    const [a, b, c] = ['a', 'b', 'c'].map(name => itemId(id, name))
    const answer = (key: string, winner: string, loser: string) => ({ kind: 'answer' as const, id: key, winner, loser, source: 'import' as const, at: 1 })
    const cyclic = { ...snapshot(id), log: [answer('x1', a!, b!), answer('x2', b!, c!), answer('x3', c!, a!)] }
    lists().deleteList(id)
    await openApp('/')

    await pickAndWait(en.import.button, fileOf([cyclic]))
    expect(openDialog()?.textContent).toContain('These answers can\'t all be true')
    await clickInDialog(en.common.cancel)
    expect(lists().lists[id]).toBeUndefined()

    await pickAndWait(en.import.button, fileOf([cyclic]))
    await clickInDialog(en.conflict.drop)
    await vi.waitFor(() => expect(lists().lists[id]).toBeDefined())
    expect(lists().lists[id]!.log).toHaveLength(2)
    expect(lists().analysisOf(id).status).toBe('ranked')
  })

  it.each([
    ['a file from another app', new File(['{"hello":1}'], 'x.json'), en.import.problems['not-simply-ranked']],
    ['a damaged file', fileOf([{ id: 'x' } as unknown as RankingList]), en.import.problems.invalid],
    ['a file from a newer version', fileOf([], { schemaVersion: SCHEMA_VERSION + 1 }), en.import.problems.newer],
  ])('explains why %s can\'t be imported', async (_, file, message) => {
    create(['a'])
    await openApp('/')

    await pick(en.import.button, file)

    await vi.waitFor(() => expect(document.body.textContent).toContain(message))
    expect(lists().allLists).toHaveLength(1)
  })
})

describe('restore in Settings', () => {
  it('merges a backup into the lists here', async () => {
    const backup = snapshot(create(['a', 'b'], 'From backup'))
    lists().deleteList(backup.id)
    const here = create(['c'], 'Here')
    await openApp('/settings')

    await pickAndWait(en.import.restore, fileOf([backup]))
    expect(openDialog()?.textContent).toContain(en.import.restoreTitle)
    await clickInDialog(en.import.merge)

    await vi.waitFor(() => expect(lists().allLists.map(list => list.title).sort()).toEqual(['From backup', 'Here']))
    expect(lists().lists[here]).toBeDefined()
  })

  it('replaces everything only after a second question', async () => {
    const backup = snapshot(create(['a', 'b'], 'From backup'))
    lists().deleteList(backup.id)
    create(['c'], 'Here')
    await openApp('/settings')

    await pickAndWait(en.import.restore, fileOf([backup]))
    await clickInDialog(en.import.replaceAll)
    expect(openDialog()?.textContent).toContain(en.import.replaceAllTitle)
    await clickInDialog(en.common.cancel)
    expect(lists().allLists.map(list => list.title)).toEqual(['Here'])

    await pickAndWait(en.import.restore, fileOf([backup]))
    await clickInDialog(en.import.replaceAll)
    await clickInDialog(en.import.replaceAll)
    await vi.waitFor(() => expect(lists().allLists.map(list => list.title)).toEqual(['From backup']))
  })
})
