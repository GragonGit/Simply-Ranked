import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { en } from './messages'
import { ItemAvatar } from '#components'
import App from '~/app.vue'
import { getImage, saveImage } from '~/persistence/images'
import IndexPage from '~/pages/index.vue'

// The test browser has no IndexedDB, so images are kept in a map. The real storage has its own tests.
const { stored, processImage } = vi.hoisted(() => ({
  stored: new Map<string, Blob>(),
  processImage: vi.fn(),
}))
vi.mock('~/persistence/images', () => {
  let next = 0
  return {
    saveImage: vi.fn(async ({ blob }: { blob: Blob }) => {
      const key = `image${String(++next).padStart(5, '0')}`
      stored.set(key, blob)
      return key
    }),
    getImage: vi.fn(async (key: string) => (stored.has(key) ? { key, blob: stored.get(key) } : undefined)),
    deleteImages: vi.fn(async (keys: string[]) => keys.forEach(key => stored.delete(key))),
    copyImages: vi.fn(async () => new Map()),
  }
})
// Decoding and resizing need a real browser. That part has its own tests too.
mockNuxtImport('processImage', () => processImage)

async function settle() {
  for (let i = 0; i < 5; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

const mounted: { unmount: () => void }[] = []
let objectUrls = 0

beforeEach(() => {
  objectUrls = 0
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:test/${++objectUrls}`)
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  processImage.mockReset()
  processImage.mockImplementation(async (file: Blob) => ({ blob: new Blob([file], { type: 'image/webp' }), width: 512, height: 384 }))
})

afterEach(async () => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
  const lists = useListsStore()
  for (const { id } of lists.lists) lists.deleteList(id)
  stored.clear()
  vi.mocked(getImage).mockClear()
  vi.restoreAllMocks()
  await useRouter().push('/')
})

const photo = () => new File(['pixels'], 'photo.jpg', { type: 'image/jpeg' })

describe('ItemAvatar', () => {
  async function avatar(props: InstanceType<typeof ItemAvatar>['$props']) {
    const wrapper = await mountSuspended(ItemAvatar, { props })
    mounted.push(wrapper)
    await settle()
    return wrapper
  }

  it('shows the initials without an image', async () => {
    const wrapper = await avatar({ name: 'Pizza Margherita' })

    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toBe('PM')
  })

  it('shows an image from the web without telling the site where it is shown', async () => {
    const wrapper = await avatar({ name: 'Pizza', image: { kind: 'url', url: 'https://example.com/pizza.webp', position: CENTERED } })
    const images = wrapper.findAll('img')

    expect(images).toHaveLength(1)
    expect(images[0]!.attributes()).toMatchObject({ src: 'https://example.com/pizza.webp', alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' })
  })

  it('crops an image around its position, but shows a whole one in the middle', async () => {
    const image = { ...linkedImage('https://example.com/face.webp'), position: { x: 30, y: 10 } }
    const wrapper = await avatar({ name: 'Ann', image })
    const position = () => wrapper.find('img').element.style.objectPosition

    expect(position()).toBe('30% 10%')

    await wrapper.setProps({ whole: true })
    expect(position()).toBe('')
  })

  it('falls back to the initials when the image fails to load', async () => {
    const wrapper = await avatar({ name: 'Pizza', image: { kind: 'url', url: 'https://example.com/gone.webp', position: CENTERED } })

    await wrapper.find('.item-avatar__image').trigger('error')

    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toBe('P')
    expect(wrapper.emitted('broken')).toEqual([[true]])
  })

  it('shows a stored image, and the initials if it is missing', async () => {
    const key = await saveImage({ blob: new Blob(['x']), width: 1, height: 1 })

    const found = await avatar({ name: 'Pizza', image: { kind: 'stored', key, position: CENTERED } })
    const missing = await avatar({ name: 'Pasta', image: { kind: 'stored', key: 'nosuchkey0', position: CENTERED } })

    expect(found.find('.item-avatar__image').attributes('src')).toMatch(/^blob:/)
    expect(missing.find('img').exists()).toBe(false)
    expect(missing.text()).toBe('P')
  })

  it('reads a stored image once for everything that shows it, and lets it go after the last', async () => {
    const key = await saveImage({ blob: new Blob(['x']), width: 1, height: 1 })

    const first = await avatar({ name: 'A', image: { kind: 'stored', key, position: CENTERED } })
    const second = await avatar({ name: 'B', image: { kind: 'stored', key, position: CENTERED } })
    expect(getImage).toHaveBeenCalledTimes(1)
    expect(first.find('.item-avatar__image').attributes('src')).toBe(second.find('.item-avatar__image').attributes('src'))

    first.unmount()
    await settle()
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
    second.unmount()
    await settle()
    expect(URL.revokeObjectURL).toHaveBeenCalledOnce()
  })
})

describe('item images in the item dialog', () => {
  async function openItem(name: string) {
    const lists = useListsStore()
    const list = lists.createList({ title: 'Pizza', items: [{ name: 'Margherita' }, { name: 'Funghi' }] })
    const wrapper = await mountSuspended(App, { route: `/lists/${list.id}`, attachTo: document.body })
    mounted.push(wrapper)
    await settle()
    await click([...document.querySelectorAll<HTMLElement>('.item-row__toggle')].find(toggle => toggle.querySelector('.item-row__name')?.textContent?.trim() === name))
    await click(document.querySelector<HTMLElement>(`[aria-label="Edit ${name}"]`))
    return { lists, list, itemId: list.items.find(item => item.name === name)!.id }
  }

  const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')
  const button = (text: string) => [...dialog()!.querySelectorAll<HTMLElement>('button')].find(element => element.textContent?.trim() === text)
  const preview = () => dialog()!.querySelector('.image-picker__preview .item-avatar__image')?.getAttribute('src')
  const picker = () => dialog()!.querySelector('.image-picker')
  const pickerError = () => dialog()!.querySelector('.image-picker__error')!.textContent!.trim()
  const urlField = () => dialog()!.querySelector<HTMLInputElement>('.image-picker input[type="url"]')!

  async function click(element: HTMLElement | null | undefined) {
    element!.click()
    await settle()
  }

  async function drop(file: File) {
    dialog()!.querySelector('.image-picker .ui-file-drop')!.dispatchEvent(Object.assign(new Event('drop', { bubbles: true, cancelable: true }), {
      dataTransfer: { files: [file], dropEffect: 'none' },
    }))
    await settle()
  }

  async function typeUrl(address: string) {
    urlField().value = address
    urlField().dispatchEvent(new Event('input', { bubbles: true }))
    await settle()
  }

  async function useUrl(address: string) {
    await typeUrl(address)
    await click(button(en.imagePicker.useUrl))
  }

  it('stores a picked image when the item is saved', async () => {
    const { lists, list, itemId } = await openItem('Margherita')

    await drop(photo())
    expect(processImage).toHaveBeenCalledOnce()
    expect(preview()).toMatch(/^blob:/)
    expect(stored.size).toBe(0)
    await click(button(en.common.save))

    const image = lists.list(list.id)!.items.find(item => item.id === itemId)!.image
    expect(image).toEqual({ kind: 'stored', key: expect.any(String), position: CENTERED })
    expect(stored.has((image as { key: string }).key)).toBe(true)
    expect(document.querySelector('.item-row .item-avatar__image')?.getAttribute('src')).toMatch(/^blob:/)
  })

  it('stores nothing when the dialog is cancelled', async () => {
    const { lists, list } = await openItem('Margherita')

    await drop(photo())
    await click(button(en.common.cancel))

    expect(stored.size).toBe(0)
    expect(lists.list(list.id)!.items.every(item => !item.image)).toBe(true)
  })

  it('replaces a stored image with one from the web, and deletes the old one', async () => {
    const { lists, list, itemId } = await openItem('Margherita')
    await drop(photo())
    await click(button(en.common.save))
    const [oldKey] = stored.keys()

    await click(document.querySelector<HTMLElement>('[aria-label="Edit Margherita"]'))
    await useUrl('https://example.com/margherita.webp')
    expect(preview()).toBe('https://example.com/margherita.webp')
    await click(button(en.common.save))

    expect(lists.list(list.id)!.items.find(item => item.id === itemId)!.image).toEqual({ kind: 'url', url: 'https://example.com/margherita.webp', position: CENTERED })
    expect(stored.has(oldKey!)).toBe(false)
  })

  it('keeps the address of the image in its field, and accents Use only for a new one', async () => {
    const address = 'https://example.com/margherita.webp'
    const { lists, list, itemId } = await openItem('Margherita')
    const use = () => button(en.imagePicker.useUrl)!
    expect(use().hasAttribute('disabled')).toBe(true)

    await typeUrl(address)
    expect(use().hasAttribute('disabled')).toBe(false)
    expect(use().classList).toContain('ui-button--primary')
    await click(use())
    expect(urlField().value).toBe(address)
    expect(use().hasAttribute('disabled')).toBe(true)
    expect(use().classList).not.toContain('ui-button--primary')
    expect(document.activeElement).toBe(picker())
    await click(button(en.common.save))

    await click(document.querySelector<HTMLElement>('[aria-label="Edit Margherita"]'))
    expect(urlField().value).toBe(address)
    await drop(photo())
    expect(urlField().value).toBe('')
    await click(button(en.common.cancel))
    expect(lists.list(list.id)!.items.find(item => item.id === itemId)!.image).toEqual({ kind: 'url', url: address, position: CENTERED })
  })

  it('offers the image types in the file dialog one by one', async () => {
    await openItem('Margherita')
    const accept = dialog()!.querySelector<HTMLInputElement>('.image-picker input[type="file"]')!.accept

    expect(accept).toContain('image/jpeg')
    expect(accept).not.toContain('*')
  })

  it('removes an image', async () => {
    const { lists, list, itemId } = await openItem('Margherita')
    lists.updateItem(list.id, itemId, { image: { kind: 'url', url: 'https://example.com/margherita.webp', position: CENTERED } })
    await click(button(en.common.cancel))
    await click(document.querySelector<HTMLElement>('[aria-label="Edit Margherita"]'))

    await click(button(en.imagePicker.remove))
    expect(preview()).toBeUndefined()
    expect(document.activeElement).toBe(picker())
    await click(button(en.common.save))

    expect(lists.list(list.id)!.items.find(item => item.id === itemId)!.image).toBeUndefined()
  })

  it('takes an image pasted from the clipboard, but leaves pasted text alone', async () => {
    await openItem('Margherita')
    const paste = (types: string[], files: File[]) => {
      const event = Object.assign(new Event('paste', { bubbles: true, cancelable: true }), { clipboardData: { types, files } })
      dialog()!.querySelector('input')!.dispatchEvent(event)
      return event
    }

    const text = paste(['text/plain', 'Files'], [photo()])
    await settle()
    expect(text.defaultPrevented).toBe(false)
    expect(processImage).not.toHaveBeenCalled()

    const image = paste(['Files'], [photo()])
    await settle()
    expect(image.defaultPrevented).toBe(true)
    expect(preview()).toMatch(/^blob:/)
  })

  it('says that a picked image is being prepared', async () => {
    await openItem('Margherita')
    let finish = () => {}
    processImage.mockImplementationOnce(() => new Promise((resolve) => {
      finish = () => resolve({ blob: photo(), width: 512, height: 384 })
    }))
    const note = dialog()!.querySelector('.image-picker__note')!
    expect(note.getAttribute('aria-live')).toBe('polite')

    await drop(photo())
    expect(note.textContent?.trim()).toBe(en.imagePicker.processing)
    expect(document.activeElement).toBe(picker())
    finish()
    await settle()
    expect(note.textContent?.trim()).toBe('')
  })

  it('explains why an image was not taken', async () => {
    await openItem('Margherita')

    processImage.mockRejectedValueOnce(new ImageError('too-large'))
    await drop(photo())
    expect(pickerError()).toBe(en.imagePicker.errors.tooLarge)

    processImage.mockRejectedValueOnce(new ImageError('unreadable'))
    await drop(photo())
    expect(pickerError()).toBe(en.imagePicker.errors.unreadable)

    await drop(new File(['text'], 'notes.txt', { type: 'text/plain' }))
    expect(pickerError()).toBe(en.imagePicker.errors.wrongType)
    expect(preview()).toBeUndefined()

    await useUrl('javascript:alert(1)')
    expect(dialog()!.textContent).toContain(en.imagePicker.errors.url)
    expect(preview()).toBeUndefined()
  })
})

describe('list card thumbnails', () => {
  const url = (name: string) => `https://example.com/${name}.webp`

  /** Answers every duel as someone who likes the items in reverse of the order they were entered. */
  function rankReversed(id: string) {
    const lists = useListsStore()
    const place = (itemId: string) => -lists.list(id)!.items.findIndex(item => item.id === itemId)
    for (let duel = lists.nextDuel(id); duel; duel = lists.nextDuel(id)) {
      const [winner, loser] = place(duel.a) < place(duel.b) ? [duel.a, duel.b] : [duel.b, duel.a]
      lists.answer(id, winner, loser)
    }
  }

  async function thumbnails() {
    const wrapper = await mountSuspended(IndexPage)
    mounted.push(wrapper)
    await settle()
    return Object.fromEntries(wrapper.findAll('.list-card').map((card) => {
      const image = card.find('.list-card__thumbnail .item-avatar__image')
      return [card.find('h2').text(), image.exists() ? image.attributes('src') : card.find('.list-card__thumbnail').text()]
    }))
  }

  it('shows the best placed image, else the first one entered, else the initials', async () => {
    const lists = useListsStore()
    const items = ['Spring', 'Summer', 'Autumn', 'Winter'].map(name => ({ name }))
    const ranked = lists.createList({ title: 'Ranked', items })
    const fresh = lists.createList({ title: 'Fresh', items })
    lists.createList({ title: 'Plain list', items })
    for (const list of [ranked, fresh]) {
      for (const name of ['Summer', 'Winter']) lists.updateItem(list.id, list.items.find(item => item.name === name)!.id, { image: { kind: 'url', url: url(name), position: CENTERED } })
    }
    rankReversed(ranked.id)

    expect(await thumbnails()).toEqual({ 'Ranked': url('Winter'), 'Fresh': url('Summer'), 'Plain list': 'PL' })
  })

  it('ignores the item a list starts with before any duel', async () => {
    const lists = useListsStore()
    const names = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight']
    const list = lists.createList({ title: 'Fresh', items: names.map(name => ({ name })) })
    // The engine's chain already holds one item, picked at random: a fixed pick would hide the bug.
    expect(lists.analysis(list.id).chain).toHaveLength(1)
    for (const item of list.items) lists.updateItem(list.id, item.id, { image: { kind: 'url', url: url(item.name), position: CENTERED } })

    expect(await thumbnails()).toEqual({ Fresh: url('One') })
  })
})
