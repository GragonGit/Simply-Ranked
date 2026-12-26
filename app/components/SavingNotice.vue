<template>
  <UiNotice
    v-if="lists.problem"
    tone="warning"
    icon="lucide:triangle-alert"
    :title="$t(`saving.${lists.problem}.title`)"
  >
    <p>{{ $t(`saving.${lists.problem}.text`) }}</p>
    <template
      v-if="lists.problem === 'newer'"
      #actions
    >
      <UiButton
        size="sm"
        variant="primary"
        :loading="reloading"
        @click="reload"
      >
        {{ $t('update.reload') }}
      </UiButton>
    </template>
  </UiNotice>
</template>

<script setup lang="ts">
const lists = useListsStore()
const { reloading, reload } = useReloadApp()
</script>
