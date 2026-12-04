import { cleanUpImages } from '~/persistence/images'

// Deletes stored images no item refers to any more, once the browser is idle after startup
// (docs/DESIGN.md §5.6).
export default defineNuxtPlugin({
  name: 'simply-ranked:image-cleanup',
  dependsOn: ['pinia'],
  setup(nuxtApp) {
    nuxtApp.hook('app:mounted', () => {
      const run = () => {
        const lists = useListsStore()
        // Lists that couldn't be read may refer to images too, so nothing is deleted then.
        if (lists.loadError || lists.unreadable.length > 0) return
        void cleanUpImages(lists.referencedImageKeys)
      }
      if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 10_000 })
      else setTimeout(run, 2000)
    })
  },
})
