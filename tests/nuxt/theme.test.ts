import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

const STORAGE_KEY = 'simply-ranked:color-mode'

describe('useTheme', () => {
  it('starts in dark mode', () => {
    const { preference, theme } = useTheme()

    expect(preference.value).toBe('dark')
    expect(theme.value).toBe('dark')
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })

  it('applies and remembers the chosen theme', async () => {
    const { preference } = useTheme()

    preference.value = 'light'
    await nextTick()

    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('light')
  })

  it('shares one state across callers', async () => {
    const first = useTheme()
    const second = useTheme()

    first.preference.value = 'auto'
    await nextTick()

    expect(second.preference.value).toBe('auto')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('auto')
  })
})
