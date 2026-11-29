<template>
  <UiEmptyState
    :title="$t('pages.list')"
    icon="lucide:list-ordered"
    heading-tag="h1"
  >
    {{ $t('placeholder.comingSoon') }}
  </UiEmptyState>
</template>

<script setup lang="ts">
// Placeholder until the list page is built.
const { t } = useI18n()
useHead({ title: () => t('pages.list') })
</script>
