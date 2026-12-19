import { usePreferredDark } from '@vueuse/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

afterEach(async () => {
  useTheme().preference.value = 'dark'
  await nextTick()
})

describe('useTheme', () => {
  it('starts in dark mode', () => {
    const { preference, theme } = useTheme()

    expect(preference.value).toBe('dark')
    expect(theme.value).toBe('dark')
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })

  it('applies the chosen theme', async () => {
    useTheme().preference.value = 'light'
    await nextTick()

    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
  })

  it('follows the system while set to auto', async () => {
    const { preference, theme } = useTheme()

    preference.value = 'auto'
    await nextTick()

    expect(theme.value).toBe(usePreferredDark().value ? 'dark' : 'light')
  })

  it('gives the browser\'s bars the background of the theme shown', async () => {
    const themeColor = () => document.querySelector('meta[name="theme-color"]')?.getAttribute('content')
    const { themeColors } = useRuntimeConfig().public
    expect(themeColors.dark).not.toBe(themeColors.light)

    await vi.waitFor(() => expect(themeColor()).toBe(themeColors.dark))

    useTheme().preference.value = 'light'
    await vi.waitFor(() => expect(themeColor()).toBe(themeColors.light))
  })

  it('shares one choice with useThemePreference', async () => {
    useThemePreference().value = 'light'
    await nextTick()

    expect(useTheme().preference.value).toBe('light')
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
  })
})
