import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { de, en } from './messages'
import { UiToaster } from '#components'

async function settle() {
  for (let i = 0; i < 5; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

const openToasts = () => [...document.querySelectorAll<HTMLElement>('.ui-toast')].filter(toast => toast.dataset.state === 'open')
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
  useToast().dismiss()
  await settle()
  unmount()
  document.body.innerHTML = ''
  await useNuxtApp().$i18n.setLocale('en')
})

describe('useUpdateToast', () => {
  it('offers the new version, and switches to it only from its button', async () => {
    const apply = vi.fn()
    useUpdateToast()(apply)
    await settle()

    const [toast] = openToasts()
    expect(toast?.textContent).toContain(en.update.ready)
    expect(toast?.textContent).toContain(en.update.kept)
    expect(apply).not.toHaveBeenCalled()

    button(en.update.reload)!.click()
    await settle()
    expect(apply).toHaveBeenCalledOnce()
  })

  it('shows one toast, even when an even newer version turns up', async () => {
    const offer = useUpdateToast()
    offer(() => {})
    offer(() => {})
    await settle()

    expect(openToasts()).toHaveLength(1)
  })

  it('speaks German too', async () => {
    await useNuxtApp().$i18n.setLocale('de')
    useUpdateToast()(() => {})
    await settle()

    expect(openToasts()[0]?.textContent).toContain(de.update.ready)
    expect(button(de.update.reload)).toBeDefined()
  })
})
