<template>
  <UiEmptyState
    :title="$t('pages.history')"
    icon="lucide:history"
    heading-tag="h1"
  >
    {{ $t('placeholder.comingSoon') }}
  </UiEmptyState>
</template>

<script setup lang="ts">
// Placeholder until the history page is built.
const { t } = useI18n()
useHead({ title: () => t('pages.history') })
</script>
