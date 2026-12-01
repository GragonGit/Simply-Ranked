import { usePreferredDark } from '@vueuse/core'
import { afterEach, describe, expect, it } from 'vitest'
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

  it('shares one choice with useThemePreference', async () => {
    useThemePreference().value = 'light'
    await nextTick()

    expect(useTheme().preference.value).toBe('light')
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
  })
})
