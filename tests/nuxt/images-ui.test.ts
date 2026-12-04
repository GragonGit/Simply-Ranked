import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { click, closeApp, itemId, openApp, resetLists, settle } from './app-helpers'
import { en } from './messages'
import { ImagePicker, ItemAvatar, UiFileDrop } from '#components'
import type { ItemImage } from '~/persistence/schema'
import { ImageProcessingError } from '~/utils/imageProcessing'

// The real image database is tested in tests/unit; here it is a stand-in.
const images = vi.hoisted(() => ({
  stored: new Map<string, Blob>([['photo', new Blob(['pixels'], { type: 'image/webp' })]]),
  saveUploadedImage: vi.fn(async () => 'uploaded'),
}))
vi.mock('~/persistence/images', () => ({
  imageStore: async () => ({ get: async (key: string) => (images.stored.has(key) ? { blob: images.stored.get(key) } : undefined) }),
  saveUploadedImage: images.saveUploadedImage,
  copyStoredImage: async () => null,
  cleanUpImages: async () => [],
}))

const imgs = (root: ParentNode = document) => [...root.querySelectorAll('img')]

let unmount = () => {}
async function mountPicker(initial: ItemImage | null = null) {
  const model = ref<ItemImage | null>(initial)
  const wrapper = await mountSuspended(defineComponent({
    setup: () => () => h(ImagePicker, { 'name': 'Penne', 'modelValue': model.value, 'onUpdate:modelValue': (value: ItemImage | null) => (model.value = value) }),
  }), { attachTo: document.body })
  unmount = () => wrapper.unmount()
  return { wrapper, model }
}

beforeEach(() => {
  images.saveUploadedImage.mockReset().mockResolvedValue('uploaded')
})

afterEach(() => {
  unmount()
  closeApp()
})

describe('ItemAvatar', () => {
  it('shows a linked image uncropped over a blurred copy, without sending a referrer', async () => {
    const wrapper = await mountSuspended(ItemAvatar, { props: { name: 'Penne', image: { kind: 'url', url: 'https://example.com/penne.png' } } })
    const [backdrop, image] = imgs(wrapper.element)

    expect(backdrop?.className).toContain('backdrop')
    expect(image?.getAttribute('src')).toBe('https://example.com/penne.png')
    expect(image?.getAttribute('referrerpolicy')).toBe('no-referrer')
    expect(image?.getAttribute('loading')).toBe('lazy')
  })

  it('falls back to the initials when the image fails to load', async () => {
    const wrapper = await mountSuspended(ItemAvatar, { props: { name: 'Penne rigate', image: { kind: 'url', url: 'https://example.com/gone.png' } } })

    await wrapper.findAll('img')[1]!.trigger('error')
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toBe('PR')
  })

  it('shows a stored image from the image database, and initials when it is gone', async () => {
    // Node's createObjectURL doesn't take happy-dom's Blob; in the browser both are the same.
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:stored-photo')
    const stored = await mountSuspended(ItemAvatar, { props: { name: 'Penne', image: { kind: 'stored', key: 'photo' } } })
    await vi.waitFor(() => expect(stored.find('img').attributes('src')).toMatch(/^blob:/))

    const gone = await mountSuspended(ItemAvatar, { props: { name: 'Penne', image: { kind: 'stored', key: 'missing' } } })
    await settle()
    expect(gone.text()).toBe('P')
  })
})

describe('ImagePicker', () => {
  it('stores an upload and points the item at it', async () => {
    const { wrapper, model } = await mountPicker()
    const file = new File(['photo'], 'penne.jpg', { type: 'image/jpeg' })

    wrapper.findComponent(UiFileDrop).vm.$emit('select', [file])
    await settle()
    expect(images.saveUploadedImage).toHaveBeenCalledWith(file)
    expect(model.value).toEqual({ kind: 'stored', key: 'uploaded' })
  })

  it('explains an upload it can\'t use', async () => {
    images.saveUploadedImage.mockRejectedValue(new ImageProcessingError('too-large'))
    const { wrapper, model } = await mountPicker()

    wrapper.findComponent(UiFileDrop).vm.$emit('select', [new File(['x'], 'huge.png', { type: 'image/png' })])
    await settle()
    expect(wrapper.text()).toContain('The image is larger than 20 MB.')
    expect(model.value).toBeNull()
  })

  it('takes a pasted image', async () => {
    const { model } = await mountPicker()
    const paste = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent
    Object.defineProperty(paste, 'clipboardData', { value: { files: [new File(['x'], 'shot.png', { type: 'image/png' })] } })

    document.body.dispatchEvent(paste)
    await settle()
    expect(paste.defaultPrevented).toBe(true)
    expect(model.value).toEqual({ kind: 'stored', key: 'uploaded' })
  })

  it('accepts only http(s) links', async () => {
    const { wrapper, model } = await mountPicker()
    const input = wrapper.find('input[type="url"]')

    await input.setValue('ftp://example.com/x.png')
    await click(en.images.useUrl)
    expect(wrapper.text()).toContain(en.images.badUrl)
    expect(model.value).toBeNull()

    await input.setValue(' https://example.com/x.png ')
    await click(en.images.useUrl)
    expect(model.value).toEqual({ kind: 'url', url: 'https://example.com/x.png' })
  })

  it('removes an image', async () => {
    const { model } = await mountPicker({ kind: 'url', url: 'https://example.com/x.png' })

    await click(en.images.remove)
    expect(model.value).toBeNull()
  })
})

describe('item images on the list page', () => {
  beforeEach(resetLists)

  it('saves an image link with the item and shows it in the list', async () => {
    const id = useListsStore().createList({ title: 'Pasta' }, [{ name: 'Penne' }, { name: 'Fusilli' }])
    await openApp(`/lists/${id}`)

    document.querySelector<HTMLElement>('[aria-label="Edit Penne"]')!.click()
    await settle()
    const input = document.querySelector<HTMLInputElement>('[role="dialog"] input[type="url"]')!
    input.value = 'https://example.com/penne.png'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await click(en.images.useUrl)
    await click(en.common.save)

    expect(useListsStore().lists[id]!.items.find(item => item.id === itemId(id, 'Penne'))!.image).toEqual({ kind: 'url', url: 'https://example.com/penne.png' })
    expect(imgs(document.querySelector('.item-list')!).some(img => img.getAttribute('src') === 'https://example.com/penne.png')).toBe(true)
  })
})
