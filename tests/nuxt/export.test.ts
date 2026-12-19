import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { de, en } from './messages'
import App from '~/app.vue'
import type { ExportFile } from '~/persistence/export'
import { META_KEY } from '~/persistence/lists'

// The test browser has no IndexedDB, so images are kept in a map. The real storage has its own tests.
const { stored } = vi.hoisted(() => ({ stored: new Map<string, Blob>() }))
vi.mock('~/persistence/images', () => ({
  saveImage: vi.fn(),
  getImage: vi.fn(async (key: string) => (stored.has(key) ? { key, blob: stored.get(key), type: stored.get(key)!.type } : undefined)),
  deleteImages: vi.fn(async () => {}),
  copyImages: vi.fn(async () => new Map()),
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
  lists.updateItem(list.id, list.items[0]!.id, { image: { kind: 'stored', key: 'upload0001' } })
  lists.updateItem(list.id, list.items[1]!.id, { image: { kind: 'url', url: 'https://example.com/funghi.webp' } })
  return lists.list(list.id)!
}

describe('exporting a list', () => {
  it('downloads the list as a JSON file named after it', async () => {
    const list = seasons()
    await open(`/lists/${list.id}`)

    const labels = (await openMenu(moreActions())).map(text)
    press('Escape')
    await settle()
    expect(labels).toContain(en.lists.export)
    expect(labels).not.toContain(en.lists.exportWithoutUploads)

    await choose(moreActions(), en.lists.export)

    const file = await downloaded()
    expect(downloads[0]!.name).toBe(`simply-ranked-best-seasons-${today()}.json`)
    expect(file).toEqual({
      app: 'simply-ranked',
      kind: 'list',
      schemaVersion: 1,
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

    await choose(moreActions(), en.lists.export)
    const full = await downloaded(0)
    expect(full.images).toEqual({ upload0001: 'data:image/webp;base64,AQID' })
    expect(full.lists).toEqual([list])

    await choose(moreActions(), en.lists.exportWithoutUploads)
    const small = await downloaded(1)
    expect(small.images).toEqual({})
    expect(small.lists[0]!.items.map(item => item.image)).toEqual([undefined, { kind: 'url', url: 'https://example.com/funghi.webp' }])
  })

  it('says when an upload couldn\'t be read', async () => {
    const list = pizza()
    stored.clear()
    await open(`/lists/${list.id}`)

    await choose(moreActions(), en.lists.export)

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
    expect(file.lists.flatMap(list => list.items).filter(item => item.image)).toEqual([expect.objectContaining({ image: { kind: 'url', url: 'https://example.com/funghi.webp' } })])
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
