import type { MaybeRefOrGetter } from 'vue'
import { imageStore } from '~/persistence/images'
import type { ItemImage } from '~/persistence/schema'

// Object URLs for stored images, made once per key and kept for the session: the images are small.
const storedUrls = new Map<string, Promise<string | null>>()

function storedUrl(key: string): Promise<string | null> {
  let url = storedUrls.get(key)
  if (!url) {
    url = imageStore()
      .then(images => images.get(key))
      .then(image => (image ? URL.createObjectURL(image.blob) : null))
      .catch(() => null)
    storedUrls.set(key, url)
  }
  return url
}

const sameImage = (a: ItemImage | null | undefined, b: ItemImage | null | undefined) =>
  a?.kind === b?.kind && (a?.kind === 'url' ? a.url === (b as typeof a).url : a?.key === (b as typeof a | undefined)?.key)

/** The address to show an image from. Null without an image, while a stored one loads, or if it's gone. */
export function useImageUrl(image: MaybeRefOrGetter<ItemImage | null | undefined>) {
  const url = ref<string | null>(null)

  watch(() => toValue(image), async (current, previous) => {
    if (sameImage(current, previous) && url.value) return
    url.value = current?.kind === 'url' ? current.url : null
    if (current?.kind !== 'stored') return
    const loaded = await storedUrl(current.key)
    if (sameImage(toValue(image), current)) url.value = loaded
  }, { immediate: true })

  return url
}
