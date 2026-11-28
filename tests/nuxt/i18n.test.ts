import { readFileSync } from 'node:fs'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import IndexPage from '~/pages/index.vue'
import { readSettings, saveSettings, SETTINGS_STORAGE_KEY } from '~/persistence/settings'

const i18n = () => useNuxtApp().$i18n

// Read as plain JSON (relative to the project root): an import would give the messages precompiled
// by the i18n module.
const de = JSON.parse(readFileSync('i18n/locales/de.json', 'utf8'))

afterEach(async () => {
  await i18n().setLocale('en')
  localStorage.removeItem(SETTINGS_STORAGE_KEY)
})

describe('languages', () => {
  it('starts in English in an English browser', () => {
    // happy-dom reports navigator.languages as ['en-US', 'en'].
    expect(i18n().locale.value).toBe('en')
  })

  it('shows the start page in German', async () => {
    await i18n().setLocale('de')
    const wrapper = await mountSuspended(IndexPage)

    // Taken from the file, so rewording the text doesn't break the test.
    expect(wrapper.text()).toContain(de.placeholder.text)
    expect(wrapper.text()).toContain(`v${useRuntimeConfig().public.version}`)
  })

  it('remembers a switch and marks the page language', async () => {
    await i18n().setLocale('de')

    expect(readSettings().locale).toBe('de')
    await vi.waitFor(() => expect(document.documentElement.lang).toBe('de'))
  })

  it('sets no cookie', async () => {
    await i18n().setLocale('de')
    await i18n().setLocale('en')

    expect(document.cookie).toBe('')
  })
})

describe('settings storage', () => {
  it('reads nothing from missing or unreadable data', () => {
    expect(readSettings()).toEqual({})

    localStorage.setItem(SETTINGS_STORAGE_KEY, '{broken')
    expect(readSettings()).toEqual({})

    localStorage.setItem(SETTINGS_STORAGE_KEY, '[]')
    expect(readSettings()).toEqual({})
  })

  it('keeps the other settings when saving one', () => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ colorMode: 'light' }))

    saveSettings({ locale: 'de' })

    expect(JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY)!)).toEqual({ colorMode: 'light', locale: 'de' })
  })
})
