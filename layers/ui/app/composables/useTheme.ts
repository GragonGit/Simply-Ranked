import { createSharedComposable, useColorMode } from '@vueuse/core'

/** The user's theme choice. `auto` follows the operating system. */
export type ThemePreference = 'dark' | 'light' | 'auto'

export const isThemePreference = (value: unknown): value is ThemePreference =>
  value === 'dark' || value === 'light' || value === 'auto'

/**
 * The theme choice, shared app-wide. The layer doesn't save it: the app sets the saved value
 * before the first useTheme() call and persists changes itself.
 */
export const useThemePreference = () => useState<ThemePreference>('ui:theme-preference', () => 'dark')

/**
 * Applies the theme as `data-theme` on `<html>`, following the system while it's `auto`.
 * Dark is the default (docs/DESIGN.md §9.2).
 */
export const useTheme = createSharedComposable(() => {
  const mode = useColorMode({
    attribute: 'data-theme',
    storageRef: useThemePreference(),
  })

  return {
    /** What the user picked; writable. */
    preference: mode.store,
    /** The theme actually shown, with `auto` resolved. */
    theme: mode.state,
  }
})
