import { mountSuspended } from '@nuxt/test-utils/runtime'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { de } from './messages'
import SettingsPage from '~/pages/settings.vue'
import { SETTINGS_STORAGE_KEY } from '~/persistence/settings'

const saved = () => JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) ?? '{}')

afterEach(async () => {
  setActivePinia(useNuxtApp().$pinia)
  await useNuxtApp().$i18n.setLocale('en')
  await nextTick()
  // Back to "nothing picked yet", as on a first visit.
  useSettingsStore().$patch({ locale: undefined, colorMode: 'dark' })
  await nextTick()
  localStorage.removeItem(SETTINGS_STORAGE_KEY)
})

describe('settings page', () => {
  it('switches the theme right away and remembers it', async () => {
    const wrapper = await mountSuspended(SettingsPage)

    await wrapper.find('input[value="light"]').setValue()

    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    await vi.waitFor(() => expect(saved().colorMode).toBe('light'))
  })

  it('switches the language right away and remembers it', async () => {
    const wrapper = await mountSuspended(SettingsPage)

    await wrapper.find('input[value="de"]').setValue()

    await vi.waitFor(() => expect(wrapper.find('h1').text()).toBe(de.pages.settings))
    await vi.waitFor(() => expect(saved().locale).toBe('de'))
  })

  it('names each language in its own words', async () => {
    const wrapper = await mountSuspended(SettingsPage)
    const labels = () => wrapper.findAll('label').map(label => label.text())

    expect(labels()).toContain('Deutsch')

    await useNuxtApp().$i18n.setLocale('de')
    await vi.waitFor(() => expect(wrapper.find('h1').text()).toBe(de.pages.settings))
    expect(labels()).toContain('English')
  })
})

describe('settings store', () => {
  it('saves the theme but no language until one is picked', async () => {
    useSettingsStore().colorMode = 'auto'
    await nextTick()

    expect(saved()).toEqual({ colorMode: 'auto' })
  })

  it('starts from the saved settings and skips values it does not know', () => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ locale: 'de', colorMode: 'purple' }))

    setActivePinia(createPinia())
    const settings = useSettingsStore()

    expect(settings.locale).toBe('de')
    expect(settings.colorMode).toBe('dark')
    settings.$dispose()
  })
})
