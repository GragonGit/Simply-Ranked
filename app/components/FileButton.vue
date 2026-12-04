<template>
  <UiButton
    v-bind="$attrs"
    @click="input?.click()"
  >
    <slot />
  </UiButton>
  <input
    ref="input"
    type="file"
    :accept="accept"
    hidden
    @change="picked"
  >
</template>

<script setup lang="ts">
// A button that opens the file picker and hands over the chosen file.
defineOptions({ inheritAttrs: false })

defineProps<{ accept: string }>()

const emit = defineEmits<{ select: [file: File] }>()

const input = useTemplateRef('input')

function picked() {
  const file = input.value?.files?.[0]
  // Cleared, so picking the same file again still counts as a change.
  if (input.value) input.value.value = ''
  if (file) emit('select', file)
}
</script>
