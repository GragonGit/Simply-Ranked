import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { de, en } from './messages'
import App from '~/app.vue'
import { addImages } from '~/persistence/images'
import { listKey } from '~/persistence/lists'
import type { RankingList } from '~/persistence/schema'
import { SCHEMA_VERSION } from '~/persistence/migrations'

// The test browser has no IndexedDB, so images are kept in a map. The real storage has its own tests.
const { stored } = vi.hoisted(() => ({ stored: new Map<string, Blob>() }))
vi.mock('~/persistence/images', () => ({
  saveImage: vi.fn(),
  getImage: vi.fn(async (key: string) => (stored.has(key) ? { key, blob: stored.get(key), type: stored.get(key)!.type } : undefined)),
  deleteImages: vi.fn(async (keys: Iterable<string>) => {
    for (const key of keys) stored.delete(key)
  }),
  deleteImagesExcept: vi.fn(async (keep: ReadonlySet<string>) => {
    for (const key of [...stored.keys()]) {
      if (!keep.has(key)) stored.delete(key)
    }
  }),
  copyImages: vi.fn(async () => new Map()),
  storedImagesSize: vi.fn(async () => 0),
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

async function open() {
  mounted.push(await mountSuspended(App, { route: '/settings', attachTo: document.body }))
  await settle()
}

const text = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim()
const buttons = (root: ParentNode = document) => [...root.querySelectorAll<HTMLButtonElement>('button')]
const button = (label: string, root?: ParentNode) => buttons(root).find(element => text(element) === label)
/** The dialog on top. A confirmation opens over the one that asked for it. */
const dialog = () => [...document.querySelectorAll<HTMLElement>('[role="alertdialog"]')].at(-1) ?? null
/** The newest toast. Older ones may still be on screen. */
const toast = () => text([...document.querySelectorAll('.ui-toast')].at(-1))

/** Picks a file in the Restore button's file dialog. */
async function pick(content: string) {
  const input = document.querySelector<HTMLInputElement>('main input[type="file"]')!
  Object.defineProperty(input, 'files', { value: [new File([content], 'simply-ranked-backup-2026-12-19.json', { type: 'application/json' })], configurable: true })
  input.dispatchEvent(new Event('change'))
  await settle()
}

async function click(label: string) {
  button(label, dialog()!)!.click()
  await settle()
}

function pizza(changes: Partial<RankingList> = {}): RankingList {
  return {
    id: 'pizza00001',
    title: 'Pizza',
    createdAt: 1_765_000_000_000,
    updatedAt: 1_766_000_000_000,
    items: [
      { id: 'margherita', name: 'Margherita', image: { kind: 'stored', key: 'upload0001', position: { x: 50, y: 20 } }, createdAt: 1 },
      { id: 'funghi0001', name: 'Funghi', createdAt: 1 },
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

const backup = (lists: RankingList[], kind = 'backup') => JSON.stringify({
  app: 'simply-ranked',
  kind,
  schemaVersion: SCHEMA_VERSION,
  appVersion: '0.26.0',
  // The dialog shows the local time.
  exportedAt: new Date(2026, 11, 3, 14, 5).getTime(),
  lists,
  images: { upload0001: 'data:image/webp;base64,AQID' },
})

const titles = () => useListsStore().lists.map(list => list.title).toSorted()

/** Lists already here: Seasons, and an older Pizza with the same upload, as on the device the backup came from. */
function listsHere() {
  const lists = useListsStore()
  lists.createList({ title: 'Seasons', items: [{ name: 'Spring' }, { name: 'Summer' }] })
  lists.importList(pizza({ title: 'Old pizza', updatedAt: 1_765_500_000_000 }))
  stored.set('upload0001', new Blob(['old']))
  stored.set('orphan0001', new Blob(['left behind']))
}

describe('restoring a backup in Settings', () => {
  it('restores straight away while there are no lists, and goes to Home', async () => {
    await open()
    expect(button(en.settings.restore.button, document.querySelector('main')!)).toBeDefined()

    await pick(backup([pizza(), drinks()]))

    await vi.waitFor(() => expect(useRoute().path).toBe('/'))
    expect(useListsStore().list('pizza00001')).toEqual(pizza())
    expect(titles()).toEqual(['Drinks', 'Pizza'])
    expect([...new Uint8Array(await stored.get('upload0001')!.arrayBuffer())]).toEqual([1, 2, 3])
    await vi.waitFor(() => expect(toast()).toContain('2 lists restored'))
  })

  it('refuses a single list\'s file, and saves nothing', async () => {
    await open()

    await pick(backup([pizza()], 'list'))

    await vi.waitFor(() => expect(toast()).toContain(en.restore.failed))
    expect(toast()).toContain(en.restore.single)
    expect(useListsStore().lists).toEqual([])
    expect(addImages).not.toHaveBeenCalled()
    expect(useRoute().path).toBe('/settings')
  })

  it('explains why a file can\'t be restored', async () => {
    await open()

    await pick(JSON.stringify({ app: 'simply-ranked', schemaVersion: SCHEMA_VERSION + 1 }))

    await vi.waitFor(() => expect(toast()).toContain(en.restore.failed))
    expect(toast()).toContain(en.import.problems.newer)
  })

  it('asks how to restore while there are lists here, and Cancel changes nothing', async () => {
    await open()
    listsHere()

    await pick(backup([pizza(), drinks()]))

    expect(text(dialog()?.querySelector('h2'))).toBe(en.restore.question.title)
    expect(text(dialog())).toContain('The backup from Dec 3, 2026, 2:05 PM holds 2 lists. You have 2 lists here.')
    expect(buttons(dialog()!).map(text)).toEqual([en.common.cancel, en.restore.question.merge, en.restore.question.replace])

    await click(en.common.cancel)
    expect(dialog()).toBeNull()
    expect(titles()).toEqual(['Old pizza', 'Seasons'])
    expect(addImages).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(document.activeElement).toBe(button(en.settings.restore.button)))
  })

  it('merges: keeps the lists that aren\'t in the backup, and asks about those that are', async () => {
    await open()
    listsHere()
    await pick(backup([pizza(), drinks()]))

    await click(en.restore.question.merge)
    expect(text(dialog()?.querySelector('h2'))).toBe('“Pizza” is already here')
    expect(buttons(dialog()!).map(text)).toEqual([en.restore.cancel, en.import.clash.copy, en.import.clash.replace])
    await click(en.import.clash.replace)

    await vi.waitFor(() => expect(useRoute().path).toBe('/'))
    expect(titles()).toEqual(['Drinks', 'Pizza', 'Seasons'])
    await vi.waitFor(() => expect(toast()).toContain('2 lists restored'))
  })

  it('asks again before replacing everything, and Cancel there changes nothing', async () => {
    await open()
    listsHere()
    await pick(backup([pizza(), drinks()]))

    await click(en.restore.question.replace)
    expect(text(dialog()?.querySelector('h2'))).toBe(en.restore.confirm.title)
    expect(text(dialog())).toContain('Your 2 lists and their images will be gone for good.')

    await click(en.common.cancel)
    expect(dialog()).toBeNull()
    expect(titles()).toEqual(['Old pizza', 'Seasons'])
    expect(addImages).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(document.activeElement).toBe(button(en.settings.restore.button)))
  })

  it('asks about each list that\'s here in turn, starting at Cancel each time', async () => {
    await open()
    listsHere()
    useListsStore().importList(drinks())
    await pick(backup([pizza(), drinks()]))

    await click(en.restore.question.merge)
    expect(text(dialog()?.querySelector('h2'))).toBe('“Pizza” is already here')
    await click(en.import.clash.copy)

    expect(text(dialog()?.querySelector('h2'))).toBe('“Drinks” is already here')
    await vi.waitFor(() => expect(document.activeElement).toBe(button(en.restore.cancel, dialog()!)))
    await click(en.import.clash.replace)

    await vi.waitFor(() => expect(useRoute().path).toBe('/'))
    expect(titles()).toEqual(['Drinks', 'Old pizza', 'Pizza (copy)', 'Seasons'])
  })

  it('replaces everything with exactly the lists and images of the backup', async () => {
    await open()
    listsHere()
    localStorage.setItem(listKey('broken0001'), 'not a list')
    window.dispatchEvent(new StorageEvent('storage', { key: listKey('broken0001') }))
    await pick(backup([pizza(), drinks()]))

    await click(en.restore.question.replace)
    await click(en.restore.question.replace)

    await vi.waitFor(() => expect(useRoute().path).toBe('/'))
    expect(titles()).toEqual(['Drinks', 'Pizza'])
    // The old Pizza's upload had the key, so the one from the backup got a new one.
    const key = useListsStore().list('pizza00001')!.items.find(item => item.image)!.image
    expect(key).toEqual({ kind: 'stored', key: expect.not.stringMatching('upload0001'), position: { x: 50, y: 20 } })
    expect(useListsStore().list('pizza00001')).toEqual({ ...pizza(), items: pizza().items.map(item => (item.image ? { ...item, image: key } : item)) })
    expect([...stored.keys()]).toEqual([key!.kind === 'stored' && key!.key])
    expect([...new Uint8Array(await [...stored.values()][0]!.arrayBuffer())]).toEqual([1, 2, 3])
    expect(useListsStore().skipped).toEqual([])
    expect(localStorage.getItem(listKey('broken0001'))).toBeNull()
    await vi.waitFor(() => expect(toast()).toContain('2 lists restored'))
  })

  it('settles the backup\'s cycles when replacing everything, and Cancel there changes nothing', async () => {
    await open()
    listsHere()
    const cyclic = pizza({ log: [
      { kind: 'answer', id: 'answer0001', winner: 'margherita', loser: 'funghi0001', at: 3, source: 'duel' },
      { kind: 'answer', id: 'answer0002', winner: 'funghi0001', loser: 'marinara01', at: 4, source: 'duel' },
      { kind: 'answer', id: 'answer0003', winner: 'marinara01', loser: 'margherita', at: 6, source: 'duel' },
    ] })
    await pick(backup([cyclic]))

    await click(en.restore.question.replace)
    await click(en.restore.question.replace)
    expect(text(dialog()?.querySelector('h2'))).toBe('The answers in “Pizza” contradict each other')

    await click(en.restore.cancel)
    expect(dialog()).toBeNull()
    expect(titles()).toEqual(['Old pizza', 'Seasons'])
    expect([...stored.keys()].toSorted()).toEqual(['orphan0001', 'upload0001'])
    expect(useRoute().path).toBe('/settings')
  })

  it('speaks German', async () => {
    await useNuxtApp().$i18n.setLocale('de')
    await open()
    listsHere()

    await pick(backup([pizza(), drinks()]))
    expect(text(dialog())).toContain('Das Backup vom 03.12.2026, 14:05 enthält 2 Listen. Du hast hier 2 Listen.')

    await click(de.restore.question.merge)
    await click(de.import.clash.replace)
    await vi.waitFor(() => expect(toast()).toContain('2 Listen wiederhergestellt'))
  })
})
