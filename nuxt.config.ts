import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// VERSION is the single source of truth for the app version (docs/DESIGN.md §14.3).
const version = readFileSync(new URL('./VERSION', import.meta.url), 'utf8').trim()

export default defineNuxtConfig({
  modules: ['@nuxt/eslint', '@vueuse/nuxt'],

  // Client-only single-page app: GitHub Pages serves static files, there is no server.
  ssr: false,

  devtools: { enabled: true },

  app: {
    // "/" locally, "/Simply-Ranked/" in the deploy workflow.
    baseURL: process.env.NUXT_APP_BASE_URL || '/',
    head: {
      htmlAttrs: { lang: 'en' },
      title: 'Simply Ranked',
      meta: [
        { name: 'description', content: 'Rank anything through simple 1-on-1 duels. Your data stays in your browser.' },
      ],
    },
  },

  runtimeConfig: {
    public: {
      version,
    },
  },

  alias: {
    // Pure TypeScript ranking engine (docs/DESIGN.md §4).
    '#engine': fileURLToPath(new URL('./engine', import.meta.url)),
  },

  compatibilityDate: '2026-11-25',

  nitro: {
    // Emits 404.html (SPA fallback that makes deep links work) and .nojekyll.
    preset: 'github_pages',
  },

  typescript: {
    strict: true,
    tsConfig: {
      compilerOptions: {
        noUncheckedIndexedAccess: true,
      },
    },
    // Engine and unit tests run in plain Node (see vitest.config.ts), so they're type-checked in the "node" context.
    nodeTsConfig: {
      include: ['../vitest.config.ts', '../tests/engine/**/*', '../tests/unit/**/*'],
    },
  },

  eslint: {
    config: {
      // Formatting is handled by ESLint Stylistic (2 spaces, single quotes, no semicolons); no Prettier.
      stylistic: true,
    },
  },
})
