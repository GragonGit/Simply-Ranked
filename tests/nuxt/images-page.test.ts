import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { en } from './messages'
import App from '~/app.vue'

async function settle() {
  for (let i = 0; i < 5; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

const mounted: { unmount: () => void }[] = []

/** Anna and Cleo have an image, Ben has none. */
function people() {
  const image = (name: string) => linkedImage(`https://example.com/${name}.webp`)
  return useListsStore().createList({ title: 'People', items: [{ name: 'Anna', image: image('anna') }, { name: 'Ben' }, { name: 'Cleo', image: image('cleo') }] }).id
}

async function visit(path: string) {
  const wrapper = await mountSuspended(App, { route: path, attachTo: document.body })
  mounted.push(wrapper)
  await settle()
}

/** Opens the page and pretends that each image has loaded and is 200 px wide and 400 px high. */
async function open(id: string) {
  await visit(`/lists/${id}/images`)
  for (const frame of document.querySelectorAll<HTMLElement>('.image-spot__frame')) {
    const image = frame.querySelector('img')!
    Object.defineProperties(image, { naturalWidth: { value: 200 }, naturalHeight: { value: 400 } })
    frame.getBoundingClientRect = () => new DOMRect(0, 0, 200, 400)
    image.dispatchEvent(new Event('load'))
  }
  await settle()
}

afterEach(async () => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
  const lists = useListsStore()
  for (const { id } of lists.lists) lists.deleteList(id)
  vi.restoreAllMocks()
  await useRouter().push('/')
})

const main = () => document.querySelector('main')!
const card = (name: string) => [...main().querySelectorAll('.images__item')].find(element => element.querySelector('h2')!.textContent!.trim() === name)!
const heights = (id: string) => useListsStore().list(id)!.items.map(item => item.image?.position.y)
const undoButton = () => main().querySelector<HTMLElement>('.images__undo')

async function point(name: string, type: string, clientY: number, pointerType = 'mouse') {
  card(name).querySelector('.image-spot__frame')!.dispatchEvent(new PointerEvent(type, { clientX: 100, clientY, pointerId: 1, isPrimary: true, bubbles: true, pointerType }))
  await settle()
}

async function pressUndo() {
  const target = document.activeElement ?? document.body
  target.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }))
  await settle()
}

describe('adjust images page', () => {
  it('shows every item with an image, and saves a click right away', async () => {
    const id = people()
    await open(id)

    expect([...main().querySelectorAll('.images__item h2')].map(element => element.textContent!.trim())).toEqual(['Anna', 'Cleo'])
    await point('Cleo', 'pointerdown', 40)

    expect(heights(id)).toEqual([50, undefined, 0])
    expect(card('Cleo').querySelector<HTMLElement>('.item-avatar__image')!.style.objectPosition).toBe('50% 0%')
  })

  it('takes back moves of any image, with the button and with Ctrl+Z', async () => {
    const id = people()
    await open(id)
    expect(undoButton()).toBeNull()

    await point('Anna', 'pointerdown', 40)
    await point('Cleo', 'pointerdown', 360)
    await point('Anna', 'pointerdown', 360)
    expect(heights(id)).toEqual([100, undefined, 100])

    await pressUndo()
    expect(heights(id)).toEqual([0, undefined, 100])
    undoButton()!.click()
    await settle()
    expect(heights(id)).toEqual([0, undefined, 50])
    expect(card('Cleo').contains(document.activeElement)).toBe(true)
    await pressUndo()
    expect(heights(id)).toEqual([50, undefined, 50])
    expect(undoButton()).toBeNull()
  })

  it('only takes taps from a finger, so a swipe can scroll', async () => {
    const id = people()
    await open(id)

    await point('Anna', 'pointerdown', 40, 'touch')
    await point('Anna', 'pointermove', 80, 'touch')
    await point('Anna', 'pointercancel', 80, 'touch')
    expect(heights(id)).toEqual([50, undefined, 50])

    await point('Anna', 'pointerdown', 40, 'touch')
    await point('Anna', 'pointerup', 40, 'touch')
    expect(heights(id)).toEqual([0, undefined, 50])
  })

  it('follows a position changed elsewhere', async () => {
    const id = people()
    await open(id)
    const lists = useListsStore()
    const anna = lists.list(id)!.items[0]!

    lists.updateItem(id, anna.id, { image: { ...anna.image!, position: { x: 50, y: 0 } } })
    await settle()

    expect(card('Anna').querySelector<HTMLElement>('.image-spot__marker')!.style.top).toBe('18.75%')
  })

  it('says which images can\'t be loaded', async () => {
    const id = people()
    await open(id)

    card('Anna').querySelector('.image-spot__image')!.dispatchEvent(new Event('error'))
    await settle()

    expect(card('Anna').textContent).toContain(en.imagePicker.broken)
    expect(card('Anna').querySelector('.image-spot')).toBeNull()
    expect(card('Cleo').querySelector('.image-spot')).not.toBeNull()
  })

  it('explains itself while there are no images, and is only in the menu once there are', async () => {
    const lists = useListsStore()
    const { id } = lists.createList({ title: 'Plain', items: [{ name: 'Dora' }] })
    await visit(`/lists/${id}/images`)
    expect(main().textContent).toContain(en.imagesPage.empty.title)

    const menu = async () => {
      const trigger = main().querySelector<HTMLElement>(`[aria-label="${en.listPage.more}"]`)!
      trigger.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }))
      trigger.click()
      await settle()
      const items = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
      return items
    }
    await useRouter().push(`/lists/${id}`)
    await settle()
    expect((await menu()).map(entry => entry.textContent!.trim())).not.toContain(en.pages.images)

    await useRouter().push(`/lists/${people()}`)
    await settle()
    const entry = (await menu()).find(item => item.textContent!.trim() === en.pages.images)!
    entry.click()
    await vi.waitFor(() => expect(main().querySelector('h1')!.textContent!.trim()).toBe(en.pages.images))
  })
})
