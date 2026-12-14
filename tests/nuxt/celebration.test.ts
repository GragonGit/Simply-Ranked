import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import App from '~/app.vue'

async function settle() {
  for (let i = 0; i < 5; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

const mounted: { unmount: () => void }[] = []

async function open(route: string) {
  const wrapper = await mountSuspended(App, { route, attachTo: document.body })
  mounted.push(wrapper)
  await settle()
  return wrapper
}

// happy-dom has no 2D canvas.
const drawn = vi.fn()
beforeEach(() => {
  drawn.mockClear()
  const context = { setTransform() {}, clearRect() {}, rotate() {}, scale() {}, fillRect: drawn }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
})

afterEach(async () => {
  vi.restoreAllMocks()
  useToast().dismiss()
  await settle()
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
  const lists = useListsStore()
  for (const { id } of lists.lists) lists.deleteList(id)
  await useRouter().push('/')
})

const path = () => useRouter().currentRoute.value.path
const confetti = () => document.querySelector<HTMLElement>('.celebration-overlay')

function reduceMotion() {
  const original = window.matchMedia.bind(window)
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => {
    const list = original(query)
    if (query === '(prefers-reduced-motion: reduce)') Object.defineProperty(list, 'matches', { value: true })
    return list
  })
}

/** A list one answer away from being ranked, open on the duel page. */
async function almostRanked() {
  const list = useListsStore().createList({ title: 'Pair', items: [{ name: 'Tea' }, { name: 'Coffee' }] })
  await open(`/lists/${list.id}/duel`)
  return list.id
}

async function finish() {
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }))
  await toListPage()
}

/** The list page loads lazily, which can take longer than a few ticks on a cold start. */
async function toListPage() {
  await vi.waitFor(() => expect(path()).toMatch(/^\/lists\/[^/]+$/))
  await settle()
}

describe('celebration', () => {
  it('bursts confetti once over the list just ranked', async () => {
    const id = await almostRanked()

    await finish()

    expect(path()).toBe(`/lists/${id}`)
    expect(confetti()?.tagName).toBe('CANVAS')
    expect(confetti()!.getAttribute('aria-hidden')).toBe('true')
    expect(drawn).toHaveBeenCalled()

    confetti()!.dispatchEvent(new Event('animationend', { bubbles: true }))
    await settle()
    expect(confetti()).toBeNull()

    await useRouter().push('/')
    await useRouter().push(`/lists/${id}`)
    await settle()
    expect(confetti()).toBeNull()
  })

  it('fades in a calm glow instead with reduced motion', async () => {
    reduceMotion()
    await almostRanked()

    await finish()

    expect(confetti()?.tagName).toBe('DIV')
    expect(confetti()!.classList).toContain('celebration-overlay--calm')
    expect(drawn).not.toHaveBeenCalled()
    confetti()!.dispatchEvent(new Event('animationend', { bubbles: true }))
    await settle()
    expect(confetti()).toBeNull()
  })

  it('stays quiet when another tab finished the ranking', async () => {
    const id = await almostRanked()
    const lists = useListsStore()
    const duel = lists.nextDuel(id)!

    lists.answer(id, duel.a, duel.b)
    await toListPage()

    expect(path()).toBe(`/lists/${id}`)
    expect(confetti()).toBeNull()
  })
})
