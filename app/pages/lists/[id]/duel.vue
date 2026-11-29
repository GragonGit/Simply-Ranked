<template>
  <UiEmptyState
    :title="$t('pages.duel')"
    icon="lucide:swords"
    heading-tag="h1"
  >
    {{ $t('placeholder.comingSoon') }}
  </UiEmptyState>
</template>

<script setup lang="ts">
// Placeholder until the duel screen is built.
const { t } = useI18n()
useHead({ title: () => t('pages.duel') })
</script>
