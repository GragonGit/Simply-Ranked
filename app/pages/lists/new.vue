<template>
  <UiEmptyState
    :title="$t('pages.newList')"
    icon="lucide:list-plus"
    heading-tag="h1"
  >
    {{ $t('placeholder.comingSoon') }}
  </UiEmptyState>
</template>

<script setup lang="ts">
// Placeholder until the list creation is built.
const { t } = useI18n()
useHead({ title: () => t('pages.newList') })
</script>
