<template>
  <UiBadge :tone="tones[status]">
    {{ $t(labels[status]) }}
  </UiBadge>
</template>

<script setup lang="ts">
import type { ListStatus } from '#engine'

defineProps<{
  status: ListStatus
}>()

const tones = { 'new': 'neutral', 'in-progress': 'accent', 'ranked': 'success' } as const
const labels = { 'new': 'lists.status.new', 'in-progress': 'lists.status.inProgress', 'ranked': 'lists.status.ranked' } as const
</script>
