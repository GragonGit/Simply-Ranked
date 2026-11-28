import { readSettings, saveSettings } from '~/persistence/settings'

// Picks the language before the app shows anything: the saved choice, then the browser's languages,
// then English (docs/DESIGN.md §10). Only a switch made in the app is saved, so until then the app
// keeps following the browser.
export default defineNuxtPlugin({
  name: 'simply-ranked:locale',
  // Runs after the i18n module has set its default, then switches to the picked language.
  dependsOn: ['i18n:plugin:route-locale-detect'],
  async setup(nuxtApp) {
    const i18n = nuxtApp.$i18n

    await i18n.setLocale(pickLocale(readSettings().locale, navigator.languages, i18n.localeCodes.value, i18n.defaultLocale))

    watch(i18n.locale, locale => saveSettings({ locale }))

    // Screen readers pick their pronunciation from it.
    useHead({ htmlAttrs: { lang: i18n.locale } })
  },
})
