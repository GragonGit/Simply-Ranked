<template>
  <UiBadge>{{ $t(labels[source]) }}</UiBadge>
</template>

<script setup lang="ts">
import type { AnswerSource } from '#engine'

defineProps<{
  source: AnswerSource
}>()

const labels = {
  duel: 'answer.source.duel',
  refine: 'answer.source.refine',
  inherited: 'answer.source.inherited',
  import: 'answer.source.import',
} as const
</script>
