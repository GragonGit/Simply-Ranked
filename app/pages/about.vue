<template>
  <UiEmptyState
    :title="$t('pages.about')"
    icon="lucide:info"
    heading-tag="h1"
  >
    {{ $t('placeholder.comingSoon') }}
  </UiEmptyState>
</template>

<script setup lang="ts">
// Placeholder until step 13 writes the About page.
const { t } = useI18n()
useHead({ title: () => t('pages.about') })
</script>
