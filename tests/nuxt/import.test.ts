import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, toRaw } from 'vue'
import { de, en } from './messages'
import App from '~/app.vue'
import { addImages, deleteImages } from '~/persistence/images'
import type { RankingList } from '~/persistence/schema'

// The test browser has no IndexedDB, so images are kept in a map. The real storage has its own tests.
const { stored } = vi.hoisted(() => ({ stored: new Map<string, Blob>() }))
vi.mock('~/persistence/images', () => ({
  saveImage: vi.fn(),
  getImage: vi.fn(async (key: string) => (stored.has(key) ? { key, blob: stored.get(key), type: stored.get(key)!.type } : undefined)),
  deleteImages: vi.fn(async (keys: Iterable<string>) => {
    for (const key of keys) stored.delete(key)
  }),
  copyImages: vi.fn(async () => new Map()),
  addImages: vi.fn(async (images: { key?: string, blob: Blob }[]) => images.map(({ key, blob }, index) => {
    const given = key !== undefined && !stored.has(key) ? key : `newkey${String(stored.size + index).padStart(4, '0')}`
    stored.set(given, blob)
    return given
  })),
}))

async function settle() {
  for (let i = 0; i < 5; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

const mounted: { unmount: () => void }[] = []

beforeEach(() => {
  // The test browser can't decode images.
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 512, height: 384, close: () => {} })))
  // Nor show them: its blobs aren't the ones Node's object URLs take.
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
})

afterEach(async () => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
  const lists = useListsStore()
  for (const { id } of lists.lists) lists.deleteList(id)
  stored.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
  await useNuxtApp().$i18n.setLocale('en')
  await useRouter().push('/')
})

async function open(route = '/') {
  mounted.push(await mountSuspended(App, { route, attachTo: document.body }))
  await settle()
}

const text = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim()
const buttons = (root: ParentNode = document) => [...root.querySelectorAll<HTMLButtonElement>('button')]
const button = (label: string, root?: ParentNode) => buttons(root).find(element => text(element) === label)
const clashDialog = () => document.querySelector<HTMLElement>('[role="alertdialog"]')
/** The newest toast. Older ones may still be on screen. */
const toast = () => text([...document.querySelectorAll('.ui-toast')].at(-1))

/** Picks a file in the Import button's file dialog. */
async function pick(content: string, name = 'simply-ranked-pizza-2026-12-19.json') {
  const input = document.querySelector<HTMLInputElement>('main input[type="file"]')!
  Object.defineProperty(input, 'files', { value: [new File([content], name, { type: 'application/json' })], configurable: true })
  input.dispatchEvent(new Event('change'))
  await settle()
}

function pizza(changes: Partial<RankingList> = {}): RankingList {
  return {
    id: 'pizza00001',
    title: 'Pizza',
    createdAt: 1_765_000_000_000,
    updatedAt: 1_766_000_000_000,
    items: [
      { id: 'margherita', name: 'Margherita', description: 'Tomato and basil', image: { kind: 'stored', key: 'upload0001' }, createdAt: 1 },
      { id: 'funghi0001', name: 'Funghi', image: { kind: 'url', url: 'https://example.com/funghi.webp' }, createdAt: 1 },
      { id: 'marinara01', name: 'Marinara', createdAt: 1 },
    ],
    order: ['funghi0001', 'margherita', 'marinara01'],
    log: [{ kind: 'answer', id: 'answer0001', winner: 'margherita', loser: 'funghi0001', at: 3, source: 'duel' }],
    refine: null,
    previousRanking: null,
    ...changes,
  }
}

const drinks = (): RankingList => ({ ...pizza(), id: 'drinks0001', title: 'Drinks', items: pizza().items.map(({ image, ...item }) => item) })

const file = (lists: RankingList[], kind = 'list') => JSON.stringify({
  app: 'simply-ranked',
  kind,
  schemaVersion: 1,
  appVersion: '0.25.0',
  exportedAt: 1_766_100_000_000,
  lists,
  images: lists.some(list => list.items.some(item => item.image?.kind === 'stored')) ? { upload0001: 'data:image/webp;base64,AQID' } : {},
})

const bytes = async (key: string) => [...new Uint8Array(await stored.get(key)!.arrayBuffer())]

describe('importing on Home', () => {
  it('offers Import in the empty state and next to New list', async () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
    await open()

    button(en.import.button, document.querySelector('main')!)!.click()
    expect(click).toHaveBeenCalledOnce()
    expect(click.mock.contexts[0]).toMatchObject({ type: 'file', accept: '.json,application/json' })

    useListsStore().createList({ title: 'Seasons', items: [{ name: 'Spring' }, { name: 'Summer' }] })
    await settle()
    expect([...document.querySelectorAll('.home__actions a, .home__actions button')].map(text)).toEqual([en.import.button, en.pages.newList])
  })

  it('imports a list with its uploaded image and opens it', async () => {
    await open()

    await pick(file([pizza()]))

    await vi.waitFor(() => expect(useRoute().path).toBe('/lists/pizza00001'))
    expect(useListsStore().list('pizza00001')).toEqual(pizza())
    expect(await bytes('upload0001')).toEqual([1, 2, 3])
    await vi.waitFor(() => expect(toast()).toContain('“Pizza” imported'))
  })

  it('imports every list of a backup and stays on Home', async () => {
    await open()

    await pick(file([pizza(), drinks()], 'backup'))

    await vi.waitFor(() => expect(toast()).toContain('2 lists imported'))
    expect(useRoute().path).toBe('/')
    expect([...document.querySelectorAll('.list-card h2')].map(text).toSorted()).toEqual(['Drinks', 'Pizza'])
  })

  it('explains why a file can\'t be imported, and saves nothing', async () => {
    await open()

    await pick(file([pizza({ title: '' }), drinks()]))
    await vi.waitFor(() => expect(toast()).toContain(en.import.failed))
    expect(toast()).toContain(en.import.problems.damaged)
    expect(useListsStore().lists).toEqual([])
    expect(addImages).not.toHaveBeenCalled()

    await pick(file([drinks(), pizza({ items: [...pizza().items, { id: 'margheri02', name: 'margherita', createdAt: 1 }] })]))
    await vi.waitFor(() => expect(toast()).toContain('The list “Pizza” in it is damaged.'))

    await pick(JSON.stringify({ app: 'simply-ranked', schemaVersion: 99, lists: [] }))
    await vi.waitFor(() => expect(toast()).toContain(en.import.problems.newer))

    await pick('Margherita\nFunghi', 'pizza.txt')
    await vi.waitFor(() => expect(toast()).toContain(en.import.problems.notOurs))
    expect(useListsStore().lists).toEqual([])
  })

  it('says when there\'s no room for the images', async () => {
    vi.mocked(addImages).mockRejectedValueOnce(new DOMException('Full', 'QuotaExceededError'))
    await open()

    await pick(file([pizza()]))

    await vi.waitFor(() => expect(toast()).toContain(en.import.problems.storage))
    expect(useListsStore().lists).toEqual([])
  })
})

describe('a list that\'s already here', () => {
  /** Pizza as imported before and renamed since. */
  async function importedBefore() {
    await open()
    await pick(file([pizza()]))
    useListsStore().updateList('pizza00001', { title: 'Pizza night' })
    await useRouter().push('/')
    await settle()
  }

  it('asks whether to replace it or import a copy', async () => {
    await importedBefore()

    await pick(file([pizza()]))

    expect(text(clashDialog()?.querySelector('h2'))).toBe('“Pizza” is already here')
    expect(text(clashDialog())).toMatch(/Your list was last changed on .+2026.+, the one in the file on Dec \d+, 2025/)
    expect(buttons(clashDialog()!).map(text)).toEqual([en.import.clash.cancel, en.import.clash.copy, en.import.clash.replace])
    expect(document.activeElement).toBe(button(en.import.clash.cancel, clashDialog()!))
  })

  it('gives the focus back to Import after Cancel', async () => {
    await importedBefore()
    const importButton = button(en.import.button, document.querySelector('.home__actions')!)!
    importButton.focus()

    await pick(file([pizza()]))
    button(en.import.clash.cancel, clashDialog()!)!.click()
    await settle()

    expect(clashDialog()).toBeNull()
    expect(document.activeElement).toBe(importButton)
    expect(importButton.disabled).toBe(false)
  })

  it('replaces it, and lets go of the images only the old one used', async () => {
    await importedBefore()

    await pick(file([pizza()]))
    button(en.import.clash.replace, clashDialog()!)!.click()
    await settle()

    const replaced = useListsStore().list('pizza00001')!
    const key = (replaced.items[0]!.image as { key: string }).key
    expect(key).not.toBe('upload0001')
    expect(replaced).toEqual(pizza({ items: pizza().items.map((item, index) => (index === 0 ? { ...item, image: { kind: 'stored', key } } : item)) }))
    expect(await bytes(key)).toEqual([1, 2, 3])
    expect(deleteImages).toHaveBeenLastCalledWith(['upload0001'])
    expect(useListsStore().lists).toHaveLength(1)
    await vi.waitFor(() => expect(useRoute().path).toBe('/lists/pizza00001'))
  })

  it('imports a copy with its own IDs next to it', async () => {
    await importedBefore()

    await pick(file([pizza()]))
    button(en.import.clash.copy, clashDialog()!)!.click()
    await settle()

    const lists = useListsStore()
    const copy = lists.lists.find(list => list.id !== 'pizza00001')!
    expect(copy.title).toBe('Pizza (copy)')
    expect(copy.id).toMatch(/^[0-9a-z]{10}$/)
    expect(copy.log).toEqual(pizza().log)
    const key = (copy.items[0]!.image as { key: string }).key
    expect(key).not.toBe('upload0001')
    expect(await bytes(key)).toEqual([1, 2, 3])
    expect(lists.list('pizza00001')!.title).toBe('Pizza night')
    expect(stored.has('upload0001')).toBe(true)
    await vi.waitFor(() => expect(useRoute().path).toBe(`/lists/${copy.id}`))
  })

  it('asks for each such list, and Cancel imports none of them', async () => {
    await importedBefore()
    await pick(file([drinks()]))
    await useRouter().push('/')
    await settle()
    const before = structuredClone(useListsStore().lists.map(list => toRaw(list)))

    await pick(file([pizza(), { ...drinks(), id: 'newlist001', title: 'Snacks' }, drinks()], 'backup'))
    expect(text(clashDialog()?.querySelector('h2'))).toBe('“Pizza” is already here')
    button(en.import.clash.replace, clashDialog()!)!.click()
    await settle()
    expect(text(clashDialog()?.querySelector('h2'))).toBe('“Drinks” is already here')
    button(en.import.clash.cancel, clashDialog()!)!.click()
    await settle()

    expect(clashDialog()).toBeNull()
    expect(useListsStore().lists.map(list => toRaw(list))).toEqual(before)
    expect(addImages).toHaveBeenCalledTimes(2)
    expect(text(document.body)).not.toContain('lists imported')
  })

  it('is translated', async () => {
    await importedBefore()
    await useNuxtApp().$i18n.setLocale('de')
    await settle()
    expect(button(de.import.button, document.querySelector('.home__actions')!)).toBeDefined()

    await pick(file([pizza()]))

    expect(text(clashDialog()?.querySelector('h2'))).toBe('„Pizza“ gibt es hier schon')
    expect(text(clashDialog())).toMatch(/Deine Liste wurde zuletzt am .+ geändert, die aus der Datei am .+2025.+\./)
    expect(buttons(clashDialog()!).map(text)).toEqual([de.import.clash.cancel, de.import.clash.copy, de.import.clash.replace])
  })
})
