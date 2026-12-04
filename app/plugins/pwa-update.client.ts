// Offers a new version once it's downloaded (docs/DESIGN.md §8.4). The app never reloads on its own,
// so no duel is interrupted.
export default defineNuxtPlugin({
  name: 'simply-ranked:pwa-update',
  dependsOn: ['vite-pwa:nuxt:client:plugin', 'simply-ranked:settings'],
  setup(nuxtApp) {
    const pwa = usePWA()
    const { t } = nuxtApp.$i18n
    const toast = useToast()

    watch(() => pwa.needRefresh, (needRefresh) => {
      if (!needRefresh) return
      toast.show({
        title: t('update.title'),
        duration: Infinity,
        action: { label: t('update.reload'), altText: t('update.reloadAlt'), onSelect: () => pwa.updateServiceWorker(true) },
      })
    }, { immediate: true })
  },
})
