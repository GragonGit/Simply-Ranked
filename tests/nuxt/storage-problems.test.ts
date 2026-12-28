import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { nextTick } from 'vue'
import { en } from './messages'
import App from '~/app.vue'
import { copyImages } from '~/persistence/images'
import { listKey, META_KEY } from '~/persistence/lists'
import type { RankingList } from '~/persistence/schema'
import { SCHEMA_VERSION } from '~/persistence/migrations'

// The test browser has no IndexedDB. The real storage has its own tests.
vi.mock('~/persistence/images', () => ({
  getImage: vi.fn(async () => undefined),
  addImages: vi.fn(async () => []),
  copyImages: vi.fn(async () => new Map()),
  deleteImages: vi.fn(async () => {}),
  deleteImagesExcept: vi.fn(async () => {}),
  removeOrphans: vi.fn(async () => 0),
  storedImagesSize: vi.fn(async () => 0),
}))

const quotaError = () => new DOMException('The quota has been exceeded.', 'QuotaExceededError')

async function settle() {
  for (let i = 0; i < 5; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

const mounted: { unmount: () => void }[] = []

afterEach(async () => {
  useToast().dismiss()
  await settle()
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
  await useListsStore().deleteAll()
  await useRouter().push('/')
})

async function open(route: string) {
  mounted.push(await mountSuspended(App, { route, attachTo: document.body }))
  await settle()
}

const text = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim()
const buttons = (root: ParentNode) => [...root.querySelectorAll<HTMLButtonElement>('button')]
const button = (label: string, root: ParentNode = document) => buttons(root).find(element => text(element) === label)
const notices = () => [...document.querySelectorAll('main .ui-notice')]
const toasts = () => [...document.querySelectorAll<HTMLElement>('.ui-toast')].filter(toast => toast.dataset.state === 'open').map(text)
const one = (message: string) => message.split(' | ')[0]!

const list = (id: string, title: string): RankingList => ({
  id,
  title,
  createdAt: 1,
  updatedAt: 2,
  items: [{ id: 'item000001', name: 'Spring', createdAt: 1 }, { id: 'item000002', name: 'Summer', createdAt: 1 }],
  order: ['item000001', 'item000002'],
  log: [],
  refine: null,
  previousRanking: null,
})

/** Saves a value as another tab would. `null` as the key makes the app load everything again. */
async function store(key: string, value: string, notify: string | null = key) {
  localStorage.setItem(key, value)
  window.dispatchEvent(new StorageEvent('storage', { key: notify }))
  await settle()
}

async function pick(lists: RankingList[]) {
  const input = document.querySelector<HTMLInputElement>('main input[type="file"]')!
  const content = JSON.stringify({ app: 'simply-ranked', kind: 'backup', schemaVersion: SCHEMA_VERSION, appVersion: '0.31.0', exportedAt: 1, lists, images: {} })
  Object.defineProperty(input, 'files', { value: [new File([content], 'backup.json')], configurable: true })
  input.dispatchEvent(new Event('change'))
  await settle()
}

async function press(element: HTMLElement) {
  element.focus()
  element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  await settle()
}

describe('while nothing can be saved', () => {
  it.each(['/', '/settings', '/about'])('says on %s that a newer version saved the data, and offers to reload', async (route) => {
    await open(route)
    expect(notices()).toHaveLength(0)

    await store(META_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1 }), null)

    expect(text(notices()[0])).toContain(en.saving.newer.title)
    expect(button(en.update.reload, notices()[0])).toBeDefined()
  })
})

describe('a damaged list', () => {
  const broken = JSON.stringify({ schemaVersion: SCHEMA_VERSION, ...list('broken0001', 'Pizza'), items: undefined })

  it('comes back from a backup, and the other lists in it are left alone', async () => {
    useListsStore().importList(list('season0001', 'Seasons'))
    await open('/')
    await store(listKey('broken0001'), broken)
    expect(text(notices()[0])).toContain(one(en.unreadable.damaged.title))
    expect(text(notices()[0])).toContain('This affects “Pizza”.')

    button(en.unreadable.damaged.recover)!.click()
    await pick([list('season0001', 'Old seasons'), list('broken0001', 'Pizza'), list('other00001', 'Other')])

    await vi.waitFor(() => expect(toasts()).toEqual([expect.stringContaining('1 list restored')]))
    expect(useListsStore().lists.map(({ title }) => title).toSorted()).toEqual(['Pizza', 'Seasons'])
    expect(notices()).toHaveLength(0)
    await vi.waitFor(() => expect(document.activeElement?.tagName).toBe('H1'))
  })

  it('stays when the file doesn\'t have it, and Import still imports everything afterwards', async () => {
    await open('/')
    await store(listKey('broken0001'), broken)

    button(en.unreadable.damaged.recover)!.click()
    await pick([list('other00001', 'Other')])
    await vi.waitFor(() => expect(toasts()[0]).toContain(en.unreadable.notIncluded))
    expect(useListsStore().lists).toEqual([])
    expect(notices()).toHaveLength(1)

    button(en.import.button)!.click()
    await pick([list('other00001', 'Other'), list('third00001', 'Third')])
    await vi.waitFor(() => expect(useListsStore().lists).toHaveLength(2))
  })

  it('is deleted only after a question', async () => {
    await open('/')
    await store(listKey('broken0001'), 'not a list')
    expect(text(notices()[0])).not.toContain('This affects')

    button(en.lists.delete, notices()[0])!.click()
    await settle()
    const dialog = document.querySelector('[role="alertdialog"]')!
    expect(text(dialog)).toContain(one(en.unreadable.deleteConfirm.title))
    expect(localStorage.getItem(listKey('broken0001'))).not.toBeNull()

    button(en.lists.delete, dialog)!.click()
    await settle()
    window.dispatchEvent(new Event('pagehide'))
    expect(notices()).toHaveLength(0)
    expect(localStorage.getItem(listKey('broken0001'))).toBeNull()
  })
})

it('offers a reload, and no delete, for a list from a newer version', async () => {
  await open('/')
  await store(listKey('future0001'), JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1, title: 'Pizza' }))

  expect(text(notices()[0])).toContain(one(en.unreadable.newer.title))
  expect(buttons(notices()[0]!).map(text)).toEqual([en.update.reload])
})

describe('a full storage', () => {
  it('says so once, links to the settings, and stops once saving works again', async () => {
    await open('/')
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw quotaError()
    })
    onTestFinished(() => setItem.mockRestore())
    const save = async () => {
      window.dispatchEvent(new Event('pagehide'))
      await settle()
    }

    const { id } = useListsStore().createList({ title: 'Seasons', items: [] })
    await save()
    useListsStore().updateList(id, { title: 'Weather' })
    await save()
    expect(toasts()).toEqual([expect.stringContaining(en.saving.full)])

    button(en.pages.settings, document.querySelector('.ui-toast')!)!.click()
    await vi.waitFor(() => expect(useRoute().path).toBe('/settings'))

    setItem.mockRestore()
    useListsStore().updateList(id, { title: 'Seasons' })
    await save()
    expect(toasts()).toEqual([])
    expect(useListsStore().writeFailure).toBeNull()
  })

  it('says why a list can\'t be duplicated', async () => {
    vi.mocked(copyImages).mockRejectedValueOnce(quotaError())
    useListsStore().createList({ title: 'Seasons', items: [{ name: 'Spring', image: { kind: 'stored', key: 'image00001', position: CENTERED } }] })
    await open('/')

    await press(document.querySelector<HTMLElement>('.list-card__actions button')!)
    await press([...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(item => text(item) === en.lists.duplicate)!)

    expect(toasts()).toEqual([expect.stringContaining(en.saving.full)])
    expect(useListsStore().lists).toHaveLength(1)
  })
})
