import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { earlyThemeScript } from './app/persistence/settings'

const version = readFileSync(new URL('./VERSION', import.meta.url), 'utf8').trim()

export default defineNuxtConfig({
  modules: ['@nuxt/eslint', '@nuxtjs/i18n', '@pinia/nuxt', '@vueuse/nuxt'],

  ssr: false,

  devtools: { enabled: true },

  app: {
    baseURL: process.env.NUXT_APP_BASE_URL || '/',
    head: {
      htmlAttrs: { lang: 'en' },
      title: 'Simply Ranked',
      viewport: 'width=device-width, initial-scale=1, viewport-fit=cover',
      meta: [
        { name: 'description', content: 'Rank anything through simple 1-on-1 duels. Your data stays in your browser.' },
      ],
      script: [{ innerHTML: earlyThemeScript }],
    },
  },

  runtimeConfig: {
    public: {
      version,
    },
  },

  alias: {
    '#engine': fileURLToPath(new URL('./engine', import.meta.url)),
  },

  compatibilityDate: '2026-11-25',

  nitro: {
    preset: 'github_pages',
  },

  typescript: {
    strict: true,
    tsConfig: {
      compilerOptions: {
        noUncheckedIndexedAccess: true,
      },
    },
    nodeTsConfig: {
      include: ['../vitest.config.ts', '../tests/engine/**/*', '../tests/unit/**/*', '../tests/benchmark/**/*'],
    },
  },

  eslint: {
    config: {
      stylistic: true,
    },
  },

  i18n: {
    // Every message comes from the locale files, which are compiled at build time, so the browser
    // doesn't need the message compiler.
    bundle: { runtimeOnly: true, dropMessageCompiler: true },
    strategy: 'no_prefix',
    detectBrowserLanguage: false,
    defaultLocale: 'en',
    locales: [
      { code: 'en', language: 'en', name: 'English', file: 'en.json' },
      { code: 'de', language: 'de', name: 'Deutsch', file: 'de.json' },
    ],
  },
})
