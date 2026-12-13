<template>
  <UiEmptyState
    :title="$t('listPage.notFound.title')"
    icon="lucide:search-x"
    heading-tag="h1"
  >
    {{ $t('listPage.notFound.text') }}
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
