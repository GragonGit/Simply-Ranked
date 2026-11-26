<template>
  <main class="placeholder">
    <h1 class="placeholder__title">
      Simply <span class="placeholder__accent">Ranked</span>
    </h1>
    <p class="placeholder__text">
      Rank anything through simple 1-on-1 duels. Coming soon.
    </p>
    <p class="placeholder__version">
      v{{ version }}
    </p>
  </main>
</template>

<script setup lang="ts">
const { version } = useRuntimeConfig().public
</script>

<style lang="scss" scoped>
.placeholder {
  display: grid;
  place-content: center;
  gap: space(3);
  min-height: 100dvh;
  padding: space(6);
  text-align: center;

  &__title {
    font-size: font-size(display);
    font-weight: font-weight(extrabold);
  }

  &__accent {
    color: color(accent-text);
  }

  &__text {
    font-size: font-size(lg);
    color: color(text-muted);
  }

  &__version {
    font-size: font-size(sm);
    color: color(text-subtle);
  }
}
</style>
