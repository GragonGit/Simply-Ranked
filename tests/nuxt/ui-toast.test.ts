import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { UiToaster } from '#components'

async function settle(ms = 0) {
  for (let i = 0; i < 5; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, ms))
  }
}

const toasts = () => [...document.querySelectorAll<HTMLElement>('.ui-toast')]
const openToasts = () => toasts().filter(toast => toast.dataset.state === 'open')
const button = (text: string) => [...document.querySelectorAll<HTMLElement>('button')].find(b => b.textContent?.trim() === text)

let unmount: () => void

beforeEach(async () => {
  const wrapper = await mountSuspended(UiToaster, {
    props: { label: 'Notifications ({hotkey})', toastLabel: 'Notification', closeLabel: 'Dismiss' },
    attachTo: document.body,
  })
  unmount = () => wrapper.unmount()
})

afterEach(async () => {
  // The toast queue is shared app state: empty it while the toaster still listens.
  useToast().dismiss()
  await settle()
  unmount()
  document.body.innerHTML = ''
})

describe('useToast with UiToaster', () => {
  it('offers a labelled toast area', () => {
    expect(document.querySelector('[role="region"]')?.getAttribute('aria-label')).toBe('Notifications (F8)')
  })

  it('shows a toast with its title, description and tone', async () => {
    useToast().show({ title: 'List saved', description: '12 items', tone: 'success' })
    await settle()

    const [toast] = openToasts()
    expect(toast?.textContent).toContain('List saved')
    expect(toast?.textContent).toContain('12 items')
    expect(toast?.dataset.status).toBe('success')
  })

  it('queues toasts, newest first', async () => {
    const { show } = useToast()
    show({ title: 'First' })
    show({ title: 'Second' })
    await settle()

    expect(openToasts().map(toast => toast.querySelector('.ui-toast__title')?.textContent?.trim())).toEqual(['Second', 'First'])
  })

  it('announces problems right away and everything else politely', async () => {
    const { show } = useToast()
    show({ title: 'Storage is full', tone: 'danger' })
    show({ title: 'List saved' })
    await settle(10)

    const announcements = [...document.querySelectorAll('[aria-live]')].map(el => [el.getAttribute('aria-live'), el.textContent])
    expect(announcements).toContainEqual(['assertive', expect.stringContaining('Storage is full')])
    expect(announcements).toContainEqual(['polite', expect.stringContaining('List saved')])
  })

  it('runs the action and closes the toast', async () => {
    const onSelect = vi.fn()
    useToast().show({ title: 'Item deleted', action: { label: 'Undo', altText: 'Undo from the list page', onSelect } })
    await settle()

    button('Undo')!.click()
    await settle()

    expect(onSelect).toHaveBeenCalledOnce()
    expect(openToasts()).toHaveLength(0)
  })

  it('closes with its close button', async () => {
    useToast().show({ title: 'List saved' })
    await settle()

    document.querySelector<HTMLElement>('[aria-label="Dismiss"]')!.click()
    await settle()

    expect(openToasts()).toHaveLength(0)
  })

  it('dismisses one toast by id, or all of them', async () => {
    const { show, dismiss } = useToast()
    const first = show({ title: 'First' })
    show({ title: 'Second' })
    show({ title: 'Third' })
    await settle()

    dismiss(first)
    await settle()
    expect(openToasts()).toHaveLength(2)

    dismiss()
    await settle()
    expect(openToasts()).toHaveLength(0)
  })

  it('closes on its own after its duration', async () => {
    // Long enough to still be open after settling on a busy machine, short enough to wait for.
    useToast().show({ title: 'Quick one', duration: 500 })
    await settle()
    expect(openToasts()).toHaveLength(1)

    await vi.waitFor(() => expect(openToasts()).toHaveLength(0), { timeout: 3000 })
  })

  it('moves focus to the toasts with F8', async () => {
    useToast().show({ title: 'List saved', duration: Infinity })
    await settle()

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'F8', code: 'F8', bubbles: true }))
    await settle()

    expect(document.querySelector('[role="region"]')?.contains(document.activeElement)).toBe(true)
  })
})
