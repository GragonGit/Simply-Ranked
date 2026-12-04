<template>
  <UiEmptyState
    icon="lucide:search-x"
    :title="$t('list.notFound.title')"
    heading-tag="h1"
  >
    {{ $t('list.notFound.text') }}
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
