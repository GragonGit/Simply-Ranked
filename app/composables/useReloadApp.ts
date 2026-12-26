export function useReloadApp() {
  const reloading = ref(false)

  function reload() {
    reloading.value = true
    void updateAndReload(navigator.serviceWorker, () => location.reload())
  }

  return { reloading, reload }
}
