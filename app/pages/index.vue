<template>
  <div class="placeholder">
    <h1 class="placeholder__title">
      Simply <span class="placeholder__accent">Ranked</span>
    </h1>
    <p class="placeholder__text">
      {{ $t('placeholder.text') }}
    </p>
  </div>
</template>

<style lang="sass" scoped>
.placeholder
  display: grid
  place-content: center
  gap: space(3)
  min-height: 100%
  padding-block: space(16)
  text-align: center

  &__title
    font-size: font-size(display)
    font-weight: font-weight(extrabold)

  &__accent
    color: color(accent-text)

  &__text
    font-size: font-size(lg)
    color: color(text-muted)
    text-wrap: balance
</style>
