// Applies the saved settings before the app shows anything.
export default defineNuxtPlugin({
  name: 'simply-ranked:settings',
  // The i18n module sets its default language first; this then switches to the picked one.
  dependsOn: ['pinia', 'i18n:plugin:route-locale-detect'],
  async setup(nuxtApp) {
    const settings = useSettingsStore()

    // The store has set the saved theme by now. From here on it stays applied, and `auto`
    // follows the system.
    const { theme } = useTheme()
    // The browser's bars, and the installed app's, take the background of the theme shown (docs/DESIGN.md §8.4).
    const { themeColors } = useRuntimeConfig().public
    useHead({ meta: [{ name: 'theme-color', content: () => themeColors[theme.value === 'light' ? 'light' : 'dark'] }] })

    // The saved choice, then the browser's languages, then English (docs/DESIGN.md §10). Only a
    // switch made in the app is saved, so until then the app keeps following the browser.
    const i18n = nuxtApp.$i18n
    await i18n.setLocale(pickLocale(settings.locale, navigator.languages, i18n.localeCodes.value, i18n.defaultLocale))
    watch(i18n.locale, (locale) => {
      settings.locale = locale
    })

    // Screen readers pick their pronunciation from it.
    useHead({ htmlAttrs: { lang: i18n.locale } })
  },
})
