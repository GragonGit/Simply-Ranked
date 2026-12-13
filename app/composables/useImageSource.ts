import { getImage } from '~/persistence/images'
import type { PickedImage } from '~/utils/pickedImage'

interface Entry {
  readonly url: Promise<string | undefined>
  users: number
}

// A stored image is read once and shared as an object URL while anything shows it.
const entries = new Map<string, Entry>()

function acquire(key: string): Promise<string | undefined> {
  let entry = entries.get(key)
  if (!entry) {
    entry = {
      url: getImage(key).then(image => image && URL.createObjectURL(image.blob), () => undefined),
      users: 0,
    }
    entries.set(key, entry)
  }
  entry.users++
  return entry.url
}

function release(key: string) {
  const entry = entries.get(key)
  if (!entry || --entry.users > 0) return
  entries.delete(key)
  void entry.url.then(url => url && URL.revokeObjectURL(url))
}

/** Where to load an item's image from: its URL, the preview of a picked one, or the stored one. */
export function useImageSource(image: MaybeRefOrGetter<PickedImage | undefined>) {
  const src = ref<string>()

  // By value, so a new list version with the same image doesn't reload it.
  const source = computed(() => {
    const current = toValue(image)
    if (!current) return ''
    if (current.kind === 'stored') return `stored:${current.key}`
    return `src:${current.kind === 'url' ? current.url : current.preview}`
  })

  watch(source, (current, _, onCleanup) => {
    src.value = undefined
    if (current.startsWith('src:')) src.value = current.slice(4)
    if (!current.startsWith('stored:')) return

    const key = current.slice(7)
    let active = true
    void acquire(key).then((url) => {
      if (active) src.value = url
    })
    onCleanup(() => {
      active = false
      release(key)
    })
  }, { immediate: true })

  return src
}
