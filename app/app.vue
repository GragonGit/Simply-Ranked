<script setup lang="ts">
const { version } = useRuntimeConfig().public
</script>

<template>
  <main>
    <h1>Simply Ranked</h1>
    <p>Rank anything through simple 1-on-1 duels. Coming soon.</p>
    <p>v{{ version }}</p>
  </main>
</template>
