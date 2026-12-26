import { storedImagesSize } from '~/persistence/images'

/** What the app takes in this browser, in bytes. `images` is null if they can't be read. */
export function useStorageUsage() {
  const lists = useListsStore()
  const visibility = useDocumentVisibility()
  const usage = ref<{ lists: number, images: number | null }>()

  // Another tab may have changed the images by the time this one is looked at again.
  watch([() => lists.lists, () => lists.skipped, visibility], async () => {
    const images = await storedImagesSize().catch(() => null)
    usage.value = { lists: lists.storedSize(), images }
  }, { immediate: true })

  return usage
}
