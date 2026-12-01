import { readSettings, saveSettings } from '~/persistence/settings'

export const useSettingsStore = defineStore('settings', () => {
  const saved = readSettings()

  /** The language picked in the app. Unset while the app follows the browser. */
  const locale = ref(typeof saved.locale === 'string' ? saved.locale : undefined)

  const colorMode = useThemePreference()
  if (isThemePreference(saved.colorMode)) colorMode.value = saved.colorMode

  watch([locale, colorMode], () => saveSettings({ locale: locale.value, colorMode: colorMode.value }))

  return { locale, colorMode }
})
