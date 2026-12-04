import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { click, closeApp, openApp, openMenu, rankByName, resetLists, settle } from './app-helpers'
import { en } from './messages'

const lists = () => useListsStore()
const create = (names: string[], title = 'Pizza') => lists().createList({ title }, names.map(name => ({ name })))
const today = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

let downloads: { name: string, blob: Blob }[] = []

beforeEach(() => {
  resetLists()
  downloads = []
  let blob: Blob
  vi.spyOn(URL, 'createObjectURL').mockImplementation((object) => {
    blob = object as Blob
    return 'blob:download'
  })
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ name: this.download, blob })
  })
})

afterEach(() => {
  closeApp()
  vi.restoreAllMocks()
})

async function downloaded() {
  await vi.waitFor(() => expect(downloads).toHaveLength(1))
  return { name: downloads[0]!.name, text: await downloads[0]!.blob.text() }
}

describe('JSON export', () => {
  it('downloads a full backup and records it', async () => {
    create(['a', 'b'])
    create(['c'], 'Fruits')
    expect(lists().meta.changedSinceBackupAt).toBeDefined()
    await openApp('/settings')
    expect(document.body.textContent).toContain(en.settings.noBackup)

    await click(en.export.backup)

    const { name, text } = await downloaded()
    expect(name).toBe(`simply-ranked-backup-${today()}.json`)
    const file = JSON.parse(text)
    expect(file).toMatchObject({ app: 'simply-ranked', kind: 'backup', schemaVersion: 1, images: {} })
    expect(file.lists.map((list: { title: string }) => list.title).sort()).toEqual(['Fruits', 'Pizza'])
    await vi.waitFor(() => expect(lists().meta.lastBackupAt).toBeDefined())
    expect(lists().meta.changedSinceBackupAt).toBeUndefined()
    expect(document.body.textContent).toContain('Last backup:')
  })

  it('downloads one list from the list page', async () => {
    const id = create(['a', 'b'], 'Beste Käsesorten')
    const lastBackup = lists().meta.lastBackupAt
    await openApp(`/lists/${id}`)

    await openMenu(document.querySelector<HTMLElement>(`.list-page__actions [aria-label="${en.common.moreActions}"]`)!)
    await click(en.export.listFile)

    const { name, text } = await downloaded()
    expect(name).toBe(`simply-ranked-beste-kasesorten-${today()}.json`)
    const file = JSON.parse(text)
    expect(file.kind).toBe('list')
    expect(file.lists).toEqual([lists().lists[id]])
    expect(lists().meta.lastBackupAt).toBe(lastBackup)
  })
})

describe('ranking export', () => {
  it('previews, copies and downloads the ranking in the chosen format', async () => {
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    const id = create(['a', 'b, c'])
    rankByName(id)
    await openApp(`/lists/${id}`)

    await click(en.export.rankingButton)
    const preview = () => document.querySelector<HTMLTextAreaElement>('[role="dialog"] textarea')!.value
    expect(preview()).toBe('Pizza\n\n1. a\n2. b, c\n')

    document.querySelector<HTMLInputElement>('[role="dialog"] input[value="csv"]')!.click()
    await settle()
    expect(preview()).toBe('rank,name,description\r\n1,a,\r\n2,"b, c",\r\n')

    await click(en.export.copy)
    expect(writeText).toHaveBeenCalledWith(preview())

    await click(en.export.download)
    const { name, text } = await downloaded()
    expect(name).toBe(`simply-ranked-pizza-${today()}.csv`)
    expect(text).toBe(preview())
  })

  it('marks an unfinished ranking as provisional', async () => {
    const id = create(['a', 'b', 'c'])
    lists().answer(id, lists().lists[id]!.items[0]!.id, lists().lists[id]!.items[1]!.id)
    await openApp(`/lists/${id}`)

    await click(en.export.rankingButton)

    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(en.export.provisionalNote)
    expect(document.querySelector<HTMLTextAreaElement>('[role="dialog"] textarea')!.value).toMatch(/^Pizza \(Provisional\)\n/)
  })
})
