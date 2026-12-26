export default defineNuxtPlugin({
  name: 'simply-ranked:clean-images',
  dependsOn: ['pinia'],
  setup() {
    onNuxtReady(() => useListsStore().removeUnusedImages().catch(() => {}))
  },
})
