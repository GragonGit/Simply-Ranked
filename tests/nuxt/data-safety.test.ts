import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { click, closeApp, openApp, resetLists, settle } from './app-helpers'
import { en } from './messages'
import { imageStore } from '~/persistence/images'
import type { Meta } from '~/persistence/schema'
import { SETTINGS_STORAGE_KEY } from '~/persistence/settings'

const DAY = 24 * 60 * 60 * 1000
const lists = () => useListsStore()
const create = (title = 'Pizza') => lists().createList({ title }, [{ name: 'a' }, { name: 'b' }])
const text = () => document.body.textContent ?? ''
const openDialog = () => document.querySelector<HTMLElement>('[role="alertdialog"][data-state="open"]')

function setBackupState(state: Pick<Meta, 'lastBackupAt' | 'changedSinceBackupAt' | 'reminderSnoozedUntil'>) {
  const { lastBackupAt: _, changedSinceBackupAt: __, reminderSnoozedUntil: ___, ...rest } = lists().meta
  lists().meta = { ...rest, ...state }
}

async function clickInDialog(label: string) {
  const button = [...openDialog()!.querySelectorAll<HTMLElement>('button')].find(candidate => candidate.textContent?.trim() === label)
  if (!button) throw new Error(`No "${label}" in the dialog`)
  button.click()
  await settle()
}

let downloads = 0

beforeEach(() => {
  resetLists()
  downloads = 0
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:download')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
    downloads++
  })
})

afterEach(() => {
  closeApp()
  vi.restoreAllMocks()
})

describe('backup reminder on Home', () => {
  it('shows a week after the first change, and a backup puts it away', async () => {
    create()
    setBackupState({ changedSinceBackupAt: Date.now() - 8 * DAY })
    await openApp('/')
    expect(text()).toContain(en.reminder.title)
    expect(text()).toContain(en.reminder.never)

    await click(en.reminder.backup)

    await vi.waitFor(() => expect(downloads).toBe(1))
    await vi.waitFor(() => expect(text()).not.toContain(en.reminder.title))
  })

  it('says when the last backup was', async () => {
    create()
    setBackupState({ lastBackupAt: Date.now() - 14 * DAY, changedSinceBackupAt: Date.now() - DAY })
    await openApp('/')

    expect(text()).toContain('Your lists changed since your last backup 2 weeks ago.')
  })

  it('snoozes for a week', async () => {
    create()
    setBackupState({ changedSinceBackupAt: Date.now() - 8 * DAY })
    await openApp('/')

    await click(en.reminder.later)

    expect(text()).not.toContain(en.reminder.title)
    expect(lists().meta.reminderSnoozedUntil).toBeGreaterThan(Date.now() + 6 * DAY)
  })

  it('stays away while nothing changed since the last backup', async () => {
    create()
    setBackupState({ lastBackupAt: Date.now() - 30 * DAY })
    await openApp('/')

    expect(text()).not.toContain(en.reminder.title)
  })
})

describe('storage in Settings', () => {
  it('shows how much space the lists and everything else take up', async () => {
    create()
    // happy-dom has no StorageManager.
    Object.defineProperty(navigator, 'storage', { value: { estimate: async () => ({ usage: 1_250_000, quota: 1e9 }) }, configurable: true })
    try {
      await openApp('/settings')

      await vi.waitFor(() => expect(text()).toContain('of about 5 MB'))
      expect(text()).toContain('With images and the offline app: 1.3 MB')
    }
    finally {
      Reflect.deleteProperty(navigator, 'storage')
    }
  })

  it('deletes lists, images and settings after asking twice', async () => {
    const images = await imageStore()
    await images.put({ key: 'photo', blob: new Blob(['x']), type: 'image/webp', width: 1, height: 1, bytes: 1, createdAt: 0 })
    create()
    create('Fruits')
    localStorage.setItem(SETTINGS_STORAGE_KEY, '{"colorMode":"light"}')
    await openApp('/settings')

    await click(en.settings.deleteAll.button)
    expect(openDialog()?.textContent).toContain(en.settings.deleteAll.title)
    await clickInDialog(en.settings.deleteAll.continue)
    expect(openDialog()?.textContent).toContain(en.settings.deleteAll.sureTitle)
    await clickInDialog(en.settings.deleteAll.confirm)

    await vi.waitFor(() => expect(text()).toContain(en.settings.deleteAll.done))
    expect(lists().allLists).toEqual([])
    expect(localStorage.getItem(SETTINGS_STORAGE_KEY)).toBeNull()
    expect(await (await imageStore()).list()).toEqual([])
  })

  it('keeps everything when the second answer is no', async () => {
    create()
    await openApp('/settings')

    await click(en.settings.deleteAll.button)
    await clickInDialog(en.settings.deleteAll.continue)
    await clickInDialog(en.common.cancel)

    expect(lists().allLists).toHaveLength(1)
  })
})

describe('storage warnings', () => {
  it('warn while the storage is full, with a way to save a backup', async () => {
    const id = create()
    lists().flush()
    await openApp('/')
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    })

    lists().updateList(id, { title: 'Changed' })
    lists().flush()
    await settle()
    expect(text()).toContain(en.storage.quota.title)
    await click(en.storage.backup)
    await vi.waitFor(() => expect(downloads).toBe(1))

    setItem.mockRestore()
    lists().updateList(id, { title: 'Changed again' })
    lists().flush()
    await vi.waitFor(() => expect(text()).not.toContain(en.storage.quota.title))
  })

  it('warn when the browser blocks storage', async () => {
    const id = create()
    lists().flush()
    await openApp('/')
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })

    lists().updateList(id, { title: 'Changed' })
    lists().flush()
    await settle()

    expect(text()).toContain(en.storage.unavailable.title)
  })
})
