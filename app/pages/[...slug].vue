<template>
  <UiEmptyState
    :title="$t('notFound.title')"
    icon="lucide:map-pin-off"
    heading-tag="h1"
  >
    {{ $t('notFound.text') }}

    <template #actions>
      <UiButton
        to="/"
        variant="primary"
        icon="lucide:house"
      >
        {{ $t('notFound.home') }}
      </UiButton>
    </template>
  </UiEmptyState>
</template>

<script setup lang="ts">
// Every address no other page matches. On GitHub Pages, 404.html starts the app, so deep links
// to real pages still work and only unknown ones end up here.
const { t } = useI18n()
useHead({ title: () => t('notFound.title') })
</script>
