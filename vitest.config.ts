import { fileURLToPath } from 'node:url'
import { defineVitestProject } from '@nuxt/test-utils/config'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      {
        // The ranking engine is pure TypeScript, so its tests run in plain Node without booting Nuxt.
        // They import the engine through relative paths.
        test: {
          name: 'engine',
          include: ['tests/engine/**/*.test.ts'],
          environment: 'node',
          // Property tests rank thousands of simulated lists. Under coverage that takes several seconds.
          testTimeout: 30_000,
        },
      },
      {
        // Timing checks. Coverage and tests running next to them slow them down, so `test` and `test:coverage`
        // leave them out and `test:bench` runs them on their own (also in CI).
        test: {
          name: 'benchmark',
          include: ['tests/benchmark/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        // Other plain-Node tests, e.g. checks on the design tokens.
        // App code they import reaches the engine through its alias, which Nuxt would otherwise provide.
        resolve: {
          alias: { '#engine': fileURLToPath(new URL('./engine', import.meta.url)) },
        },
        test: {
          name: 'unit',
          include: ['tests/unit/**/*.test.ts'],
          environment: 'node',
        },
      },
      await defineVitestProject({
        // Components, stores and composables run inside a Nuxt app (auto-imports, runtime config, plugins).
        test: {
          name: 'nuxt',
          include: ['tests/nuxt/**/*.test.ts'],
          environment: 'nuxt',
          // Booting the Nuxt app for a test file can take longer than the default 10 s when every
          // worker is busy, e.g. under coverage. Seen as whole files timing out in their setup.
          hookTimeout: 30_000,
        },
      }),
    ],
    coverage: {
      provider: 'v8',
      // The coverage bar applies to the engine only (docs/DESIGN.md §12).
      include: ['engine/**/*.ts'],
      thresholds: {
        lines: 95,
        functions: 95,
        branches: 95,
        statements: 95,
      },
    },
  },
})
