import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { de, en } from './messages'
import App from '~/app.vue'
import { deleteImagesExcept, storedImagesSize } from '~/persistence/images'
import { listKey, META_KEY } from '~/persistence/lists'
import { SETTINGS_STORAGE_KEY } from '~/persistence/settings'

// The test browser has no IndexedDB. The real storage has its own tests.
vi.mock('~/persistence/images', () => ({
  getImage: vi.fn(async () => undefined),
  deleteImages: vi.fn(async () => {}),
  deleteImagesExcept: vi.fn(async () => {}),
  storedImagesSize: vi.fn(async () => 2_340_000),
}))

async function settle() {
  for (let i = 0; i < 5; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

const mounted: { unmount: () => void }[] = []

beforeEach(() => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})

afterEach(async () => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
  await useListsStore().deleteAll()
  localStorage.removeItem('other-app:data')
  vi.restoreAllMocks()
  vi.clearAllMocks()
  await useNuxtApp().$i18n.setLocale('en')
  await useRouter().push('/')
})

const text = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim()
const buttons = (root: ParentNode) => [...root.querySelectorAll<HTMLButtonElement>('button')]
const button = (label: string, root: ParentNode = document.querySelector('main')!) => buttons(root).find(element => text(element) === label)
const dialog = () => [...document.querySelectorAll<HTMLElement>('[role="alertdialog"]')].at(-1) ?? null
const toast = () => text([...document.querySelectorAll('.ui-toast')].at(-1))
const usage = () => [...document.querySelectorAll('main dd')].map(text)
const ourKeys = () => Object.keys(localStorage).filter(key => key.startsWith('simply-ranked:'))

const create = (title: string) => useListsStore().createList({ title, items: [{ name: 'Spring' }, { name: 'Summer' }] })

async function open() {
  mounted.push(await mountSuspended(App, { route: '/settings', attachTo: document.body }))
  await settle()
}

async function click(label: string, root?: ParentNode) {
  button(label, root)!.click()
  await settle()
}

describe('storage usage in Settings', () => {
  it('shows what the lists and the uploaded images take, and keeps up with changes', async () => {
    await open()
    expect(usage()).toEqual(['0 kB', '2.3 MB'])

    create('Seasons')
    await settle()
    expect(usage()[0]).toMatch(/^0\.\d kB$/)
    expect(usage()[0]).not.toBe('0 kB')
  })

  it('says so when the images can\'t be read', async () => {
    vi.mocked(storedImagesSize).mockRejectedValueOnce(new Error('blocked'))
    await open()

    expect(usage()[1]).toBe(en.settings.storage.unknown)
  })
})

describe('deleting all data', () => {
  it('asks twice, then leaves nothing of the app behind', async () => {
    create('Seasons')
    create('Weather')
    localStorage.setItem(listKey('broken0001'), 'not a list')
    localStorage.setItem('other-app:data', 'not ours')
    await open()
    useSettingsStore().colorMode = 'light'
    await useNuxtApp().$i18n.setLocale('de')
    await settle()
    expect(ourKeys()).toContain(SETTINGS_STORAGE_KEY)

    await click(de.settings.storage.deleteAll)
    expect(text(dialog())).toContain('Deine 2 Listen, ihre Bilder und deine Einstellungen werden gelöscht.')
    await click(de.settings.storage.deleteAll, dialog()!)
    expect(text(dialog()?.querySelector('h2'))).toBe(de.deleteAll.confirm.title)
    expect(useListsStore().lists).toHaveLength(2)
    await click(de.settings.storage.deleteAll, dialog()!)

    await vi.waitFor(() => expect(useRoute().path).toBe('/'))
    expect(useListsStore().lists).toEqual([])
    expect(deleteImagesExcept).toHaveBeenCalledExactlyOnceWith(new Set())
    // The browser's language and the default theme are back.
    expect(useNuxtApp().$i18n.locale.value).toBe('en')
    expect(useSettingsStore().colorMode).toBe('dark')
    await vi.waitFor(() => expect(toast()).toContain(en.deleteAll.deleted))
    window.dispatchEvent(new Event('pagehide'))
    expect(ourKeys()).toEqual([])
    expect(localStorage.getItem('other-app:data')).toBe('not ours')
  })

  it('offers a backup first and stays open for the answer', async () => {
    create('Seasons')
    await open()

    await click(en.settings.storage.deleteAll)
    await click(en.settings.backup.download, dialog()!)

    expect(useListsStore().meta.lastBackupAt).toBeDefined()
    expect(text(dialog()?.querySelector('h2'))).toBe(en.deleteAll.title)
    expect(useListsStore().lists).toHaveLength(1)
  })

  it('offers no backup without lists', async () => {
    await open()
    await click(en.settings.storage.deleteAll)

    expect(buttons(dialog()!).map(text)).toEqual([en.common.cancel, en.settings.storage.deleteAll])
  })

  it('changes nothing when either question is cancelled, and gives the focus back', async () => {
    create('Seasons')
    await open()

    await click(en.settings.storage.deleteAll)
    await click(en.common.cancel, dialog()!)
    expect(dialog()).toBeNull()
    await vi.waitFor(() => expect(document.activeElement).toBe(button(en.settings.storage.deleteAll)))

    await click(en.settings.storage.deleteAll)
    await click(en.settings.storage.deleteAll, dialog()!)
    await click(en.common.cancel, dialog()!)
    expect(dialog()).toBeNull()
    await vi.waitFor(() => expect(document.activeElement).toBe(button(en.settings.storage.deleteAll)))

    expect(useListsStore().lists).toHaveLength(1)
    expect(deleteImagesExcept).not.toHaveBeenCalled()
    expect(useRoute().path).toBe('/settings')
  })

  it('says so when the images couldn\'t be deleted', async () => {
    vi.mocked(deleteImagesExcept).mockRejectedValueOnce(new Error('blocked'))
    create('Seasons')
    await open()

    await click(en.settings.storage.deleteAll)
    await click(en.settings.storage.deleteAll, dialog()!)
    await click(en.settings.storage.deleteAll, dialog()!)

    await vi.waitFor(() => expect(toast()).toContain(en.deleteAll.imagesFailed))
    expect(ourKeys().filter(key => key !== META_KEY)).toEqual([])
  })
})
