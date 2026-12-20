// Offline start and updates (docs/DESIGN.md §8.4). modules/pwa.ts writes the service worker into production
// builds only.
const UPDATE_CHECK_INTERVAL = 60 * 60 * 1000

export default defineNuxtPlugin({
  name: 'simply-ranked:service-worker',
  setup() {
    if (import.meta.dev || !('serviceWorker' in navigator)) return
    const { baseURL } = useRuntimeConfig().app
    const offerUpdate = useUpdateToast()

    onNuxtReady(async () => {
      // Registering fails e.g. when the browser blocks storage for the site. The app then works, just not offline.
      const registration = await registerServiceWorker(navigator.serviceWorker, {
        url: `${baseURL}sw.js`,
        scope: baseURL,
        onUpdate: offerUpdate,
        reload: () => location.reload(),
      }).catch(() => undefined)
      if (!registration) return

      // Browsers look for a new version when a page loads, and an installed app can stay open for days.
      const check = () => registration.update().catch(() => {})
      setInterval(check, UPDATE_CHECK_INTERVAL)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void check()
      })
    })
  },
})
