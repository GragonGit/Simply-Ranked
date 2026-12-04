<template>
  <div class="shell">
    <a
      href="#main"
      class="shell__skip"
      @click.prevent="skipToContent"
    >{{ $t('app.skipToContent') }}</a>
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
          icon-only-below="sm"
        >
          {{ $t('pages.about') }}
        </UiButton>
        <UiButton
          to="/settings"
          variant="ghost"
          size="sm"
          icon="lucide:settings"
          icon-only-below="sm"
        >
          {{ $t('pages.settings') }}
        </UiButton>
      </nav>
    </header>

    <main
      id="main"
      class="shell__main"
      tabindex="-1"
    >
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

    <UiConfirmDialog />
    <ConflictDialog />
    <!-- `{hotkey}` stays a placeholder: the toaster fills in the key. -->
    <UiToaster
      :label="$t('toasts.region', { hotkey: '{hotkey}' })"
      :toast-label="$t('toasts.label')"
      :close-label="$t('toasts.dismiss')"
    />
  </div>
</template>

<script setup lang="ts">
const { version } = useRuntimeConfig().public
useStorageWarnings()

// Focus instead of following the link: the router would treat the hash as a navigation.
function skipToContent() {
  document.getElementById('main')?.focus()
}
</script>

<style lang="sass" scoped>
.shell
  display: flex
  flex-direction: column
  min-height: 100dvh

  &__skip
    position: absolute
    inset-block-start: space(2)
    inset-inline-start: space(2)
    z-index: z(overlay)
    padding: space(2) space(4)
    font-weight: font-weight(semibold)
    color: color(on-accent)
    background: color(accent)
    border-radius: radius(md)

    &:not(:focus)
      @include visually-hidden

  &__header,
  &__main,
  &__footer
    width: 100%
    max-width: token(width, page)
    margin-inline: auto

    @include safe-padding(left, space(4))
    @include safe-padding(right, space(4))

    @include bp-up(md)
      @include safe-padding(left, space(6))
      @include safe-padding(right, space(6))

  &__header
    display: flex
    flex-wrap: wrap
    gap: space(2) space(4)
    align-items: center
    justify-content: space-between
    padding-bottom: space(4)

    @include safe-padding(top, space(4))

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

    // A target for the skip link, not a control, so it needs no ring.
    &:focus-visible
      outline: none

  &__footer
    display: flex
    flex-wrap: wrap
    gap: space(1) space(6)
    justify-content: center
    padding-top: space(5)
    font-size: font-size(sm)

    @include safe-padding(bottom, space(5))

    a
      // A taller box than the text alone, so the links are easy to tap.
      padding-block: space(1)
      color: color(text-subtle)
      text-decoration: none

      @include hover
        color: color(text-muted)
        text-decoration: underline
</style>
