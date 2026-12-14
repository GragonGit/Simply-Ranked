<template>
  <i18n-t
    keypath="answer.beat"
    :tag="tag"
    class="answer-text"
    scope="global"
  >
    <template #winner>
      <strong>{{ winner }}</strong>
    </template>
    <template #loser>
      <strong>{{ loser }}</strong>
    </template>
  </i18n-t>
</template>

<script setup lang="ts">
/** "**Pizza** beat **Sushi**", with the item names. */
withDefaults(defineProps<{
  winner: string
  loser: string
  tag?: string
}>(), {
  tag: 'span',
})
</script>

<style lang="sass" scoped>
.answer-text
  overflow-wrap: anywhere

  strong
    font-weight: font-weight(semibold)
</style>
