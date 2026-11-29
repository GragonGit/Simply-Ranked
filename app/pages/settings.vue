<template>
  <UiEmptyState
    :title="$t('pages.settings')"
    icon="lucide:settings"
    heading-tag="h1"
  >
    {{ $t('placeholder.comingSoon') }}
  </UiEmptyState>
</template>

<script setup lang="ts">
// Placeholder until step 13 builds the settings.
const { t } = useI18n()
useHead({ title: () => t('pages.settings') })
</script>
