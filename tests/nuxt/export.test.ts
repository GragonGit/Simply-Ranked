import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { de, en } from './messages'
import App from '~/app.vue'
import type { ExportFile } from '~/persistence/export'
import { META_KEY } from '~/persistence/lists'
import { SCHEMA_VERSION } from '~/persistence/migrations'

// The test browser has no IndexedDB, so images are kept in a map. The real storage has its own tests.
const { stored } = vi.hoisted(() => ({ stored: new Map<string, Blob>() }))
vi.mock('~/persistence/images', () => ({
  saveImage: vi.fn(),
  getImage: vi.fn(async (key: string) => (stored.has(key) ? { key, blob: stored.get(key), type: stored.get(key)!.type } : undefined)),
  deleteImages: vi.fn(async () => {}),
  copyImages: vi.fn(async () => new Map()),
  storedImagesSize: vi.fn(async () => 0),
}))

async function settle() {
  for (let i = 0; i < 5; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

const press = (key: string, target: Element | null = document.activeElement) =>
  target?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))

const mounted: { unmount: () => void }[] = []
/** What the page handed to the browser to download, oldest first. */
let downloads: { name: string, blob: Blob }[] = []

beforeEach(() => {
  downloads = []
  const blobs = new Map<string, Blob>()
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    const url = `blob:test/${blobs.size + 1}`
    blobs.set(url, blob as Blob)
    return url
  })
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ name: this.download, blob: blobs.get(this.href)! })
  })
})

afterEach(async () => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
  const lists = useListsStore()
  for (const { id } of lists.lists) lists.deleteList(id)
  stored.clear()
  localStorage.removeItem(META_KEY)
  vi.restoreAllMocks()
  await useNuxtApp().$i18n.setLocale('en')
  await useRouter().push('/')
})

async function open(route: string) {
  mounted.push(await mountSuspended(App, { route, attachTo: document.body }))
  await settle()
}

const main = () => document.querySelector('main')!
const text = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim()
const button = (label: string) => [...main().querySelectorAll<HTMLButtonElement>('button')].find(element => text(element) === label)

async function openMenu(trigger: HTMLElement) {
  trigger.focus()
  press('Enter', trigger)
  await settle()
  return [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
}

async function choose(trigger: HTMLElement, label: string) {
  const item = (await openMenu(trigger)).find(entry => text(entry) === label)!
  item.focus()
  press('Enter', item)
  await settle()
}

const moreActions = () => main().querySelector<HTMLElement>(`[aria-label="${en.listPage.more}"]`)!
const exportMenu = () => main().querySelector<HTMLElement>(`.list-page__toolbar [aria-label="${en.listPage.export}"]`)!
const today = () => {
  const now = new Date()
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(part => String(part).padStart(2, '0')).join('-')
}

async function downloaded(index = 0): Promise<ExportFile> {
  await vi.waitFor(() => expect(downloads.length).toBeGreaterThan(index))
  expect(downloads[index]!.blob.type).toBe('application/json')
  return JSON.parse(await downloads[index]!.blob.text())
}

const seasons = () => useListsStore().createList({ title: 'Best seasons', items: ['Spring', 'Summer', 'Autumn', 'Winter'].map(name => ({ name })) })

/** A list whose first item has an upload and whose second an image link. */
function pizza() {
  const lists = useListsStore()
  const list = lists.createList({ title: 'Pizza', items: [{ name: 'Margherita' }, { name: 'Funghi' }] })
  stored.set('upload0001', new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' }))
  lists.updateItem(list.id, list.items[0]!.id, { image: { kind: 'stored', key: 'upload0001', position: { x: 50, y: 20 } } })
  lists.updateItem(list.id, list.items[1]!.id, { image: { kind: 'url', url: 'https://example.com/funghi.webp', position: { x: 50, y: 20 } } })
  return lists.list(list.id)!
}

describe('exporting a list', () => {
  it('downloads the list as a JSON file named after it', async () => {
    const list = seasons()
    await open(`/lists/${list.id}`)

    // Nothing to rank yet, so the list is all there is to export.
    expect((await openMenu(exportMenu())).map(text)).toEqual([en.listPage.exportList])
    press('Escape')
    await settle()
    const more = (await openMenu(moreActions())).map(text)
    press('Escape')
    await settle()
    expect(more).not.toContain(en.lists.export)

    await choose(exportMenu(), en.listPage.exportList)

    const file = await downloaded()
    expect(downloads[0]!.name).toBe(`simply-ranked-best-seasons-${today()}.json`)
    expect(file).toEqual({
      app: 'simply-ranked',
      kind: 'list',
      schemaVersion: SCHEMA_VERSION,
      appVersion: useRuntimeConfig().public.version,
      exportedAt: expect.any(Number),
      lists: [list],
      images: {},
    })
    expect(localStorage.getItem(META_KEY) ?? '').not.toContain('lastBackupAt')
  })

  it('embeds uploaded images, or leaves them out on request', async () => {
    const list = pizza()
    await open(`/lists/${list.id}`)

    await choose(exportMenu(), en.listPage.exportList)
    const full = await downloaded(0)
    expect(full.images).toEqual({ upload0001: 'data:image/webp;base64,AQID' })
    expect(full.lists).toEqual([list])

    await choose(exportMenu(), en.listPage.exportListWithoutUploads)
    const small = await downloaded(1)
    expect(small.images).toEqual({})
    expect(small.lists[0]!.items.map(item => item.image)).toEqual([undefined, { kind: 'url', url: 'https://example.com/funghi.webp', position: { x: 50, y: 20 } }])
  })

  it('says when an upload couldn\'t be read', async () => {
    const list = pizza()
    stored.clear()
    await open(`/lists/${list.id}`)

    await choose(exportMenu(), en.listPage.exportList)

    expect((await downloaded()).lists[0]!.items[0]).not.toHaveProperty('image')
    await vi.waitFor(() => expect(text(document.querySelector('.ui-toast'))).toContain('1 uploaded image couldn\'t be read and is missing from the file'))
  })

  it('is in the menu of each list card', async () => {
    const list = pizza()
    await open('/')

    const trigger = main().querySelector<HTMLElement>(`[aria-label="${en.lists.actions.replace('{title}', 'Pizza')}"]`)!
    await choose(trigger, en.lists.exportWithoutUploads)

    const file = await downloaded()
    expect(file.lists.map(exported => exported.id)).toEqual([list.id])
    expect(file.images).toEqual({})
  })
})

describe('backup in the settings', () => {
  const card = () => main().querySelectorAll('.settings__card')[1]!

  it('has nothing to back up without lists', async () => {
    await open('/settings')

    expect(text(card().querySelector('h2'))).toBe(en.settings.backup.title)
    expect(text(card())).toContain(en.settings.backup.empty)
    expect(card().querySelector('button')).toBeNull()
  })

  it('downloads every list in one file and remembers when', async () => {
    const first = seasons()
    const second = useListsStore().createList({ title: 'Drinks', items: [{ name: 'Tea' }] })
    await open('/settings')
    expect(button(en.settings.backup.downloadWithoutUploads)).toBeUndefined()
    expect(text(card())).not.toContain(en.settings.backup.withoutUploads)

    button(en.settings.backup.download)!.click()

    const file = await downloaded()
    expect(downloads[0]!.name).toBe(`simply-ranked-backup-${today()}.json`)
    expect(file.kind).toBe('backup')
    expect(file.lists.map(list => list.id).toSorted()).toEqual([first.id, second.id].toSorted())
    await vi.waitFor(() => expect(JSON.parse(localStorage.getItem(META_KEY)!).lastBackupAt).toBe(file.exportedAt))
  })

  it('offers a smaller file without uploaded images', async () => {
    pizza()
    seasons()
    await open('/settings')
    expect(text(card())).toContain(en.settings.backup.withoutUploads)

    button(en.settings.backup.downloadWithoutUploads)!.click()

    const file = await downloaded()
    expect(file.images).toEqual({})
    expect(file.lists.flatMap(list => list.items).filter(item => item.image)).toEqual([expect.objectContaining({ image: { kind: 'url', url: 'https://example.com/funghi.webp', position: { x: 50, y: 20 } } })])
    await vi.waitFor(() => expect(JSON.parse(localStorage.getItem(META_KEY)!).lastBackupAt).toBe(file.exportedAt))
  })

  it('is translated', async () => {
    pizza()
    await useNuxtApp().$i18n.setLocale('de')
    await open('/settings')

    expect(text(card().querySelector('h2'))).toBe(de.settings.backup.title)
    expect([...card().querySelectorAll('button')].map(text)).toEqual([de.settings.backup.download, de.settings.backup.downloadWithoutUploads])
  })
})

describe('exporting the ranking', () => {
  const toast = () => text(document.querySelector('.ui-toast'))

  function snacks() {
    return useListsStore().createList({
      title: 'Snacks',
      items: [{ name: 'Crisps', description: 'Salt, vinegar' }, { name: 'Nuts' }, { name: 'Pretzels' }, { name: 'Olives' }],
    })
  }

  /** Answers every duel the way someone would who likes the items in this order, best first. */
  function rank(id: string, liked: string[]) {
    const lists = useListsStore()
    const place = (itemId: string) => liked.indexOf(lists.list(id)!.items.find(item => item.id === itemId)!.name)
    for (let duel = lists.nextDuel(id); duel; duel = lists.nextDuel(id)) {
      const [winner, loser] = place(duel.a) < place(duel.b) ? [duel.a, duel.b] : [duel.b, duel.a]
      lists.answer(id, winner, loser)
    }
  }

  /** Crisps beat Nuts, so those two are placed and the others aren't yet. */
  function started() {
    // Keeps the shuffle from reordering the items, so Crisps and Nuts are the first two the engine places.
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.99)
    const list = snacks()
    random.mockRestore()
    useListsStore().answer(list.id, list.items[0]!.id, list.items[1]!.id)
    return list
  }

  async function file(index: number) {
    await vi.waitFor(() => expect(downloads.length).toBeGreaterThan(index))
    const { name, blob } = downloads[index]!
    return { name, type: blob.type, bytes: new Uint8Array(await blob.arrayBuffer()), content: await blob.text() }
  }

  it('copies the ranking as text or Markdown', async () => {
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    const list = snacks()
    rank(list.id, ['Nuts', 'Crisps', 'Olives', 'Pretzels'])
    await open(`/lists/${list.id}`)

    expect((await openMenu(exportMenu())).map(text)).toEqual([
      en.rankingExport.copyText,
      en.rankingExport.copyMarkdown,
      en.rankingExport.downloadText,
      en.rankingExport.downloadMarkdown,
      en.rankingExport.downloadCsv,
      en.listPage.exportList,
    ])
    press('Escape')
    await settle()

    await choose(exportMenu(), en.rankingExport.copyText)
    expect(writeText).toHaveBeenLastCalledWith('Snacks\n\n1. Nuts\n2. Crisps — Salt, vinegar\n3. Olives\n4. Pretzels')
    await vi.waitFor(() => expect(toast()).toContain(en.rankingExport.copied))

    await choose(exportMenu(), en.rankingExport.copyMarkdown)
    expect(writeText).toHaveBeenLastCalledWith('# Snacks\n\n1. Nuts\n2. Crisps — Salt, vinegar\n3. Olives\n4. Pretzels')
  })

  it('says when the browser won\'t copy', async () => {
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new DOMException('Denied', 'NotAllowedError'))
    await open(`/lists/${started().id}`)

    await choose(exportMenu(), en.rankingExport.copyText)

    await vi.waitFor(() => expect(toast()).toContain(en.rankingExport.copyFailed))
  })

  it('downloads the ranking so far, marked as provisional', async () => {
    await open(`/lists/${started().id}`)

    await choose(exportMenu(), en.rankingExport.downloadText)
    expect(await file(0)).toMatchObject({
      name: `simply-ranked-snacks-provisional-${today()}.txt`,
      type: 'text/plain;charset=utf-8',
      content: 'Snacks (provisional)\n\n1. Crisps — Salt, vinegar\n2. Nuts\n\nNot yet placed:\n- Pretzels\n- Olives\n',
    })

    await choose(exportMenu(), en.rankingExport.downloadMarkdown)
    expect(await file(1)).toMatchObject({
      name: `simply-ranked-snacks-provisional-${today()}.md`,
      type: 'text/markdown;charset=utf-8',
      content: '# Snacks (provisional)\n\n1. Crisps — Salt, vinegar\n2. Nuts\n\n## Not yet placed\n\n- Pretzels\n- Olives\n',
    })

    await choose(exportMenu(), en.rankingExport.downloadCsv)
    const csv = await file(2)
    expect(csv).toMatchObject({ name: `simply-ranked-snacks-provisional-${today()}.csv`, type: 'text/csv;charset=utf-8' })
    expect([...csv.bytes.slice(0, 3)]).toEqual([0xEF, 0xBB, 0xBF])
    expect(csv.content.replace(/^\uFEFF/, '')).toBe('rank,name,description\r\n1,Crisps,"Salt, vinegar"\r\n2,Nuts,\r\n,Pretzels,\r\n,Olives,\r\n')
  })

  it('names a finished ranking after the list alone', async () => {
    const list = snacks()
    rank(list.id, ['Nuts', 'Crisps', 'Olives', 'Pretzels'])
    await open(`/lists/${list.id}`)

    await choose(exportMenu(), en.rankingExport.downloadCsv)

    expect((await file(0)).name).toBe(`simply-ranked-snacks-${today()}.csv`)
  })

  it('is translated', async () => {
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    await useNuxtApp().$i18n.setLocale('de')
    await open(`/lists/${started().id}`)
    const trigger = main().querySelector<HTMLElement>(`.list-page__toolbar [aria-label="${de.listPage.export}"]`)!

    await choose(trigger, de.rankingExport.copyText)

    expect(writeText).toHaveBeenLastCalledWith('Snacks (vorläufig)\n\n1. Crisps — Salt, vinegar\n2. Nuts\n\nNoch nicht eingeordnet:\n- Pretzels\n- Olives')
    await vi.waitFor(() => expect(toast()).toContain(de.rankingExport.copied))
  })
})
