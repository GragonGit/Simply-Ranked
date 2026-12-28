import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { de, en } from './messages'
import App from '~/app.vue'
import type { ExportFile } from '~/persistence/export'
import { META_KEY } from '~/persistence/lists'
import type { Meta } from '~/persistence/schema'
import { SCHEMA_VERSION } from '~/persistence/migrations'

// The test browser has no IndexedDB. These lists have no uploaded images, so nothing reads them.
vi.mock('~/persistence/images', () => ({
  getImage: vi.fn(async () => undefined),
  deleteImages: vi.fn(async () => {}),
  storedImagesSize: vi.fn(async () => 0),
}))

const DAY = 24 * 60 * 60 * 1000

async function settle() {
  for (let i = 0; i < 5; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

const mounted: { unmount: () => void }[] = []
/** What the page handed to the browser to download. */
let downloads: Blob[] = []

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
    downloads.push(blobs.get(this.href)!)
  })
})

afterEach(async () => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
  const lists = useListsStore()
  for (const { id } of lists.lists) lists.deleteList(id)
  setMeta({})
  localStorage.removeItem(META_KEY)
  vi.restoreAllMocks()
  await useNuxtApp().$i18n.setLocale('en')
  await useRouter().push('/')
})

/** Saves `meta` as another tab would, so the app reads it from there. */
function setMeta(meta: Omit<Meta, 'schemaVersion'>) {
  window.dispatchEvent(new Event('pagehide'))
  localStorage.setItem(META_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, ...meta }))
  window.dispatchEvent(new StorageEvent('storage', { key: META_KEY }))
}

const savedMeta = () => JSON.parse(localStorage.getItem(META_KEY)!) as Meta

const seasons = () => useListsStore().createList({ title: 'Seasons', items: [{ name: 'Spring' }, { name: 'Summer' }] })

async function open(route: string) {
  mounted.push(await mountSuspended(App, { route, attachTo: document.body }))
  await settle()
}

const main = () => document.querySelector('main')!
const text = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim()
const reminder = () => main().querySelector('.backup-reminder')
const button = (label: string) => [...main().querySelectorAll<HTMLButtonElement>('button')].find(element => text(element) === label)
const since = (messages: typeof en, days: number) => messages.backupReminder.since.split(' | ')[1]!.replace('{n}', String(days))

describe('the backup reminder', () => {
  it('stays away while nothing changed since the last backup', async () => {
    seasons()
    setMeta({ lastBackupAt: Date.now() - 30 * DAY })
    await open('/')

    expect(reminder()).toBeNull()
  })

  it('stays away for a week after the last backup, changes or not', async () => {
    seasons()
    setMeta({ lastBackupAt: Date.now() - 6 * DAY, changedSinceBackupAt: Date.now() - 5 * DAY })
    await open('/')

    expect(reminder()).toBeNull()
  })

  it('comes once the last backup is a week old and the lists changed since, at the top of Home', async () => {
    seasons()
    setMeta({ lastBackupAt: Date.now() - 12 * DAY - 1000, changedSinceBackupAt: Date.now() - DAY })
    await open('/')

    expect(text(reminder())).toContain(en.backupReminder.title)
    expect(text(reminder())).toContain(since(en, 12))
    expect(text(reminder())).toContain(en.backupReminder.why)
    expect(main().querySelector('.home')!.firstElementChild).toBe(reminder())
    expect(reminder()!.getAttribute('aria-labelledby')).toBe(reminder()!.querySelector('.ui-notice__title')!.id)
  })

  it('comes a week after the first change when there was no backup yet', async () => {
    seasons()
    setMeta({ changedSinceBackupAt: Date.now() - 7 * DAY })
    await open('/')

    expect(text(reminder())).toContain(en.backupReminder.never)
  })

  it('stays away without lists, since there is nothing to back up', async () => {
    setMeta({ changedSinceBackupAt: Date.now() - 30 * DAY })
    await open('/')

    expect(reminder()).toBeNull()
  })

  it('downloads a backup in one click, then goes, and the focus moves on to the heading', async () => {
    const list = seasons()
    setMeta({ changedSinceBackupAt: Date.now() - 8 * DAY })
    await open('/')

    button(en.settings.backup.download)!.click()
    await vi.waitFor(() => expect(downloads).toHaveLength(1))
    await settle()

    const file = JSON.parse(await downloads[0]!.text()) as ExportFile
    expect(file.kind).toBe('backup')
    expect(file.lists.map(saved => saved.id)).toEqual([list.id])
    expect(reminder()).toBeNull()
    expect(document.activeElement).toBe(main().querySelector('h1'))
    window.dispatchEvent(new Event('pagehide'))
    expect(savedMeta()).toEqual({ schemaVersion: SCHEMA_VERSION, lastBackupAt: file.exportedAt })
  })

  it('waits a week after "Later"', async () => {
    seasons()
    setMeta({ changedSinceBackupAt: Date.now() - 8 * DAY })
    await open('/')

    const before = Date.now()
    button(en.backupReminder.later)!.click()
    await settle()

    expect(reminder()).toBeNull()
    expect(downloads).toEqual([])
    expect(document.activeElement).toBe(main().querySelector('h1'))
    window.dispatchEvent(new Event('pagehide'))
    expect(savedMeta().reminderSnoozedUntil).toBeGreaterThanOrEqual(before + 7 * DAY)
    expect(savedMeta().reminderSnoozedUntil).toBeLessThanOrEqual(Date.now() + 7 * DAY)
  })

  it('goes when another tab downloads a backup', async () => {
    seasons()
    setMeta({ changedSinceBackupAt: Date.now() - 8 * DAY })
    await open('/')
    expect(reminder()).not.toBeNull()

    setMeta({ lastBackupAt: Date.now() })
    await settle()
    expect(reminder()).toBeNull()
  })

  it('speaks German', async () => {
    seasons()
    setMeta({ lastBackupAt: Date.now() - 9 * DAY, changedSinceBackupAt: Date.now() - DAY })
    await useNuxtApp().$i18n.setLocale('de')
    await open('/')

    expect(text(reminder())).toContain(de.backupReminder.title)
    expect(text(reminder())).toContain(since(de, 9))
    expect(button(de.backupReminder.later)).toBeDefined()
    expect(button(de.settings.backup.download)).toBeDefined()
  })
})

describe('the last backup in Settings', () => {
  it('says when the last backup was, or that there was none yet', async () => {
    seasons()
    setMeta({})
    await open('/settings')
    expect(text(main())).toContain(en.settings.backup.never)

    // The page's clock ticks once a minute, so it may be a moment behind.
    setMeta({ lastBackupAt: Date.now() - 3 * DAY - 60_000 })
    await settle()
    expect(text(main())).toContain(en.settings.backup.last.replace('{when}', '3 days ago'))

    await useNuxtApp().$i18n.setLocale('de')
    await settle()
    expect(text(main())).toContain(de.settings.backup.last.replace('{when}', 'vor 3 Tagen'))
  })

  it('updates right after a backup', async () => {
    seasons()
    setMeta({})
    await open('/settings')

    button(en.settings.backup.download)!.click()
    await vi.waitFor(() => expect(downloads).toHaveLength(1))
    await settle()
    expect(text(main())).toContain(en.settings.backup.last.replace('{when}', 'now'))
  })
})
