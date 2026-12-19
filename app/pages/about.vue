<template>
  <article class="about">
    <h1>{{ $t('pages.about') }}</h1>
    <p class="about__intro">
      {{ $t('about.intro') }}
    </p>

    <section class="about__section">
      <h2 class="about__heading">
        <UiIcon name="lucide:swords" />
        {{ $t('about.how.title') }}
      </h2>
      <ul class="about__list">
        <li>{{ $t('about.how.pick') }}</li>
        <li>{{ $t('about.how.smart') }}</li>
        <li>{{ $t('about.how.skip') }}</li>
        <li>{{ $t('about.how.result') }}</li>
      </ul>
      <NuxtLink
        :to="externalLinks.algorithm"
        class="about__link"
      >
        {{ $t('about.how.details') }}
        <UiIcon name="lucide:arrow-up-right" />
      </NuxtLink>
    </section>

    <section class="about__section">
      <h2 class="about__heading">
        <UiIcon name="lucide:shield-check" />
        {{ $t('about.data.title') }}
      </h2>
      <p>{{ $t('about.data.text') }}</p>
      <p>{{ $t('about.data.images') }}</p>
    </section>

    <section class="about__section">
      <h2 class="about__heading">
        <UiIcon name="lucide:hard-drive-download" />
        {{ $t('about.backup.title') }}
      </h2>
      <p>{{ $t('about.backup.text') }}</p>
      <i18n-t
        keypath="about.backup.advice"
        tag="p"
        scope="global"
      >
        <template #settings>
          <NuxtLink to="/settings">
            {{ $t('about.backup.settings') }}
          </NuxtLink>
        </template>
      </i18n-t>
    </section>

    <section class="about__section">
      <h2 class="about__heading">
        <UiIcon name="lucide:smartphone" />
        {{ $t('about.app.title') }}
      </h2>
      <p>{{ $t('about.app.text') }}</p>
      <p>{{ $t('about.app.iphone') }}</p>
    </section>

    <section class="about__section">
      <h2 class="about__heading">
        <UiIcon name="lucide:code" />
        {{ $t('about.source.title') }}
      </h2>
      <p>{{ $t('about.source.text') }}</p>
      <NuxtLink
        :to="externalLinks.repo"
        class="about__link"
      >
        {{ $t('about.source.link') }}
        <UiIcon name="lucide:arrow-up-right" />
      </NuxtLink>
    </section>
  </article>
</template>

<script setup lang="ts">
const { t } = useI18n()
useHead({ title: () => t('pages.about') })
</script>

<style lang="sass" scoped>
.about
  display: grid
  gap: space(8)
  max-width: token(width, prose)
  margin-inline: auto

  &__intro
    font-size: font-size(lg)
    color: color(text-muted)

  &__section
    display: grid
    gap: space(3)
    justify-items: start

  &__heading
    display: flex
    gap: space(2)
    align-items: center
    font-size: font-size(xl)

    .ui-icon
      color: color(accent-text)

  &__list
    display: grid
    gap: space(2)
    padding-inline-start: space(5)

  &__link
    display: inline-flex
    gap: space(1)
    align-items: center
    font-weight: font-weight(semibold)
</style>
