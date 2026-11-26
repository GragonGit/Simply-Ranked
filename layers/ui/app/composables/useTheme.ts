import { createSharedComposable, useColorMode } from '@vueuse/core'
import { THEME_STORAGE_KEY } from '../../shared/theme'

/** The user's theme choice. `auto` follows the operating system. */
export type ThemePreference = 'dark' | 'light' | 'auto'

/**
 * The colour theme, shared app-wide. Sets `data-theme` on `<html>` and remembers the choice.
 * Dark is the default (docs/DESIGN.md §9.2).
 */
export const useTheme = createSharedComposable(() => {
  const mode = useColorMode({
    attribute: 'data-theme',
    storageKey: THEME_STORAGE_KEY,
    initialValue: 'dark',
  })

  return {
    /** What the user picked; writable. */
    preference: mode.store,
    /** The theme actually shown, with `auto` resolved. */
    theme: mode.state,
  }
})
