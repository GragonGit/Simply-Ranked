import { fileURLToPath } from 'node:url'
import { THEME_STORAGE_KEY } from './shared/theme'

// The design system layer (docs/DESIGN.md §9): tokens, global styles, theme and the Ui* components.
const resolve = (path: string) => fileURLToPath(new URL(path, import.meta.url))

// Absolute file: URLs, because Sass reads a leading "#" (as in Nuxt's #layers/ui alias) as a URL fragment.
const sassUrl = (name: string) => new URL(`./app/assets/sass/${name}`, import.meta.url).href

// Runs before the first paint, so people who chose light (or auto on a light system) see no dark flash.
const earlyThemeScript = `try{var m=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});`
  + `if(m==='light'||(m==='auto'&&matchMedia('(prefers-color-scheme: light)').matches))`
  + `document.documentElement.setAttribute('data-theme','light')}catch(e){}`

export default defineNuxtConfig({
  modules: ['@nuxt/fonts', '@nuxt/icon'],

  $development: {
    hooks: {
      // The design system preview. It's added in development only, so production builds never contain it.
      'pages:extend'(pages) {
        pages.push({ name: 'dev-ui', path: '/dev/ui', file: resolve('./app/dev/UiShowcase.vue') })
      },
    },
  },

  // Button.vue → <UiButton>
  components: [{ path: resolve('./app/components'), prefix: 'Ui' }],

  app: {
    head: {
      script: [{ innerHTML: earlyThemeScript }],
    },
  },

  css: [resolve('./app/assets/sass/base.sass')],

  vite: {
    css: {
      preprocessorOptions: {
        sass: {
          // Token helpers and mixins in every <style lang="sass">, e.g. color(text), space(4), @include bp-up(md).
          // Indented syntax, so no semicolons.
          additionalData: `@use "${sassUrl('functions')}" as *\n@use "${sassUrl('mixins')}" as *\n`,
        },
      },
    },
  },

  fonts: {
    families: [
      // Variable font, self-hosted: downloaded at build time, never loaded from Google at runtime.
      { name: 'Plus Jakarta Sans', provider: 'google', weights: ['200 800'], styles: ['normal'], subsets: ['latin', 'latin-ext'] },
    ],
  },

  icon: {
    mode: 'svg',
    // Every icon is bundled at build time; the Iconify API is never contacted.
    provider: 'none',
    fallbackToApi: false,
    serverBundle: false,
    collections: ['lucide'],
    clientBundle: {
      // Finds full names like `lucide:trophy` in the source. A missing icon fails the production build.
      scan: { globInclude: ['**/*.{vue,ts}'] },
    },
  },
})
