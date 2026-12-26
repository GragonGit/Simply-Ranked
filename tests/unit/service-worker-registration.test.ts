import { describe, expect, it, vi } from 'vitest'
import { registerServiceWorker, updateAndReload } from '../../app/utils/serviceWorker'

class FakeWorker extends EventTarget {
  state = 'installing'
  readonly postMessage = vi.fn()
}

class FakeRegistration extends EventTarget {
  installing: FakeWorker | null = null
  waiting: FakeWorker | null = null

  /** The browser has found a new version and installs it. */
  install() {
    const worker = new FakeWorker()
    this.installing = worker
    this.dispatchEvent(new Event('updatefound'))
    this.installing = null
    this.waiting = worker
    worker.state = 'installed'
    worker.dispatchEvent(new Event('statechange'))
    return worker
  }
}

class FakeContainer extends EventTarget {
  readonly registration = new FakeRegistration()
  readonly register = vi.fn(async () => this.registration)
  /** The worker that serves the page. None on the first visit. */
  constructor(public controller: object | null) {
    super()
  }

  /** A waiting worker has taken over the page. */
  takeOver() {
    this.controller = {}
    this.registration.waiting = null
    this.dispatchEvent(new Event('controllerchange'))
  }
}

async function register(container: FakeContainer) {
  const onUpdate = vi.fn<(apply: () => void) => void>()
  const reload = vi.fn()
  await registerServiceWorker(container as unknown as ServiceWorkerContainer, {
    url: '/Simply-Ranked/sw.js',
    scope: '/Simply-Ranked/',
    onUpdate,
    reload,
  })
  /** The `apply` of the latest offer. */
  const apply = () => onUpdate.mock.lastCall![0]()
  return { onUpdate, reload, apply }
}

describe('registerServiceWorker', () => {
  it('registers sw.js for the base path', async () => {
    const container = new FakeContainer(null)
    await register(container)
    expect(container.register).toHaveBeenCalledWith('/Simply-Ranked/sw.js', { scope: '/Simply-Ranked/' })
  })

  it('offers a new version once it is installed', async () => {
    const container = new FakeContainer({})
    const { onUpdate } = await register(container)
    expect(onUpdate).not.toHaveBeenCalled()

    container.registration.install()
    expect(onUpdate).toHaveBeenCalledOnce()
  })

  it('offers nothing on the first install, when the page already runs that version', async () => {
    const container = new FakeContainer(null)
    const { onUpdate } = await register(container)

    container.registration.install()
    expect(onUpdate).not.toHaveBeenCalled()
  })

  it('offers a version that was already waiting', async () => {
    const container = new FakeContainer({})
    container.registration.waiting = new FakeWorker()
    const { onUpdate } = await register(container)

    expect(onUpdate).toHaveBeenCalledOnce()
  })

  it('switches only when asked, and reloads once the new version has taken over', async () => {
    const container = new FakeContainer({})
    const { reload, apply } = await register(container)
    const worker = container.registration.install()
    expect(worker.postMessage).not.toHaveBeenCalled()

    apply()
    expect(worker.postMessage).toHaveBeenCalledWith('skip-waiting')
    expect(reload).not.toHaveBeenCalled()

    container.takeOver()
    expect(reload).toHaveBeenCalledOnce()
  })

  it('leaves the page alone when another tab switches', async () => {
    const container = new FakeContainer({})
    const { reload } = await register(container)
    container.registration.install()

    container.takeOver()
    expect(reload).not.toHaveBeenCalled()
  })

  it('just reloads when another tab has switched already', async () => {
    const container = new FakeContainer({})
    const { reload, apply } = await register(container)
    container.registration.install()
    container.takeOver()

    apply()
    expect(reload).toHaveBeenCalledOnce()
  })
})

describe('updateAndReload', () => {
  function container(update: (registration: FakeRegistration) => Promise<void>) {
    const registration = Object.assign(new FakeRegistration(), { update: () => update(registration) })
    return { registration, container: { getRegistration: async () => registration } as unknown as ServiceWorkerContainer }
  }

  it('switches to a new version before it reloads', async () => {
    const { registration, container: found } = container(async (registration) => {
      registration.installing = new FakeWorker()
    })
    const reload = vi.fn()
    await updateAndReload(found, reload)

    const worker = registration.installing!
    expect(worker.postMessage).toHaveBeenCalledWith('skip-waiting')
    expect(reload).not.toHaveBeenCalled()

    worker.state = 'activated'
    worker.dispatchEvent(new Event('statechange'))
    expect(reload).toHaveBeenCalledOnce()
  })

  it('switches to a version that is already waiting, even offline', async () => {
    const { registration, container: found } = container(() => Promise.reject(new TypeError('offline')))
    registration.waiting = new FakeWorker()
    await updateAndReload(found, vi.fn())

    expect(registration.waiting.postMessage).toHaveBeenCalledWith('skip-waiting')
  })

  it('just reloads without a new version or a service worker', async () => {
    const reload = vi.fn()
    await updateAndReload(container(async () => {}).container, reload)
    await updateAndReload(undefined, reload)

    expect(reload).toHaveBeenCalledTimes(2)
  })
})
