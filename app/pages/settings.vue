<template>
  <div class="settings">
    <h1>{{ $t('pages.settings') }}</h1>

    <UiCard
      as="section"
      class="settings__card"
    >
      <UiSegmentedControl
        v-model="language"
        :label="$t('settings.language')"
        :options="languageOptions"
      />
      <UiSegmentedControl
        v-model="settings.colorMode"
        :label="$t('settings.theme')"
        :options="themeOptions"
      />
    </UiCard>
  </div>
</template>

<script setup lang="ts">
const { t, locale, locales, setLocale } = useI18n()
const settings = useSettingsStore()

useHead({ title: () => t('pages.settings') })

const language = computed({
  get: () => locale.value,
  set: code => setLocale(code),
})

// Each language in its own words, so people can find theirs whatever the app shows.
const languageOptions = computed(() => locales.value.map(({ code, name }) => ({ value: code, label: name ?? code })))

const themeOptions = computed(() => [
  { value: 'dark' as const, label: t('settings.themes.dark'), icon: 'lucide:moon' },
  { value: 'light' as const, label: t('settings.themes.light'), icon: 'lucide:sun' },
  { value: 'auto' as const, label: t('settings.themes.auto'), icon: 'lucide:monitor' },
])
</script>

<style lang="sass" scoped>
.settings
  display: grid
  gap: space(6)
  max-width: token(width, content)
  margin-inline: auto

  &__card
    display: grid
    gap: space(6)
</style>
