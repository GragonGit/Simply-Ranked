<template>
  <div class="shell">
    <header class="shell__header">
      <NuxtLink
        to="/"
        class="shell__brand"
      >
        <UiIcon
          name="lucide:trophy"
          size="lg"
          class="shell__logo"
        />
        <span>Simply <span class="shell__accent">Ranked</span></span>
      </NuxtLink>

      <nav class="shell__nav">
        <UiButton
          to="/about"
          variant="ghost"
          size="sm"
          icon="lucide:info"
        >
          {{ $t('pages.about') }}
        </UiButton>
        <UiButton
          to="/settings"
          variant="ghost"
          size="sm"
          icon="lucide:settings"
        >
          {{ $t('pages.settings') }}
        </UiButton>
      </nav>
    </header>

    <main class="shell__main">
      <slot />
    </main>

    <footer class="shell__footer">
      <NuxtLink :to="externalLinks.changelog">
        {{ $t('app.version', { version }) }}
      </NuxtLink>
      <NuxtLink :to="externalLinks.repo">
        GitHub
      </NuxtLink>
      <NuxtLink :to="externalLinks.legal">
        {{ $t('footer.legal') }}
      </NuxtLink>
    </footer>
  </div>
</template>

<script setup lang="ts">
const { version } = useRuntimeConfig().public
</script>

<style lang="sass" scoped>
.shell
  display: flex
  flex-direction: column
  min-height: 100dvh

  &__header,
  &__main,
  &__footer
    width: 100%
    max-width: token(width, page)
    margin-inline: auto
    padding-inline: space(4)

    @include bp-up(md)
      padding-inline: space(6)

  &__header
    display: flex
    flex-wrap: wrap
    gap: space(2) space(4)
    align-items: center
    justify-content: space-between
    padding-block: space(4)

  &__brand
    display: flex
    gap: space(2)
    align-items: center
    font-size: font-size(lg)
    font-weight: font-weight(extrabold)
    color: color(text)
    text-decoration: none
    border-radius: radius(sm)

  &__logo,
  &__accent
    color: color(accent-text)

  &__nav
    display: flex
    gap: space(1)

    // NuxtLink marks the link of the current page.
    [aria-current='page']
      color: color(accent-text)

  &__main
    flex: 1
    padding-block: space(6)

  &__footer
    display: flex
    flex-wrap: wrap
    gap: space(2) space(6)
    justify-content: center
    padding-block: space(6)
    font-size: font-size(sm)

    a
      color: color(text-subtle)
      text-decoration: none

      &:hover
        color: color(text-muted)
        text-decoration: underline
</style>
