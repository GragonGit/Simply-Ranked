export interface ServiceWorkerOptions {
  /** Where sw.js is served. */
  url: string
  /** The addresses it serves: the base path. */
  scope: string
  /** A new version is ready. `apply` switches to it. */
  onUpdate: (apply: () => void) => void
  /** Called once the new version has taken over, after `apply`. */
  reload: () => void
}

/**
 * Registers the service worker (docs/DESIGN.md §8.4) and passes on every new version it finds. Nothing reloads
 * until `apply` is called, so no duel is interrupted.
 */
export async function registerServiceWorker(container: ServiceWorkerContainer, { url, scope, onUpdate, reload }: ServiceWorkerOptions) {
  const registration = await container.register(url, { scope })

  let applying = false
  container.addEventListener('controllerchange', () => {
    if (applying) reload()
  })
  const offer = () => onUpdate(() => {
    const waiting = registration.waiting
    // Another tab has switched already.
    if (!waiting) return reload()
    applying = true
    waiting.postMessage('skip-waiting')
  })

  // Found on an earlier visit, while another tab kept the old version running.
  if (registration.waiting && container.controller) offer()
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing
    worker?.addEventListener('statechange', () => {
      // Without a controller this is the first install, and the page already runs this version.
      if (worker.state === 'installed' && container.controller) offer()
    })
  })
  return registration
}
