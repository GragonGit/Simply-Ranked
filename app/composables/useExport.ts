import { buildExchangeFile, exportFileName, slugify, type ExchangeKind } from '~/persistence/exchange'
import { imageStore } from '~/persistence/images'
import type { ListId, RankingList } from '~/persistence/schema'

/** Downloads lists as JSON files to import again later (docs/DESIGN.md §7.1). */
export function useExport() {
  const lists = useListsStore()
  const { version } = useRuntimeConfig().public

  // Without IndexedDB the file still holds everything else; items then show their monogram.
  async function loadImage(key: string) {
    try {
      return (await (await imageStore()).get(key))?.blob
    }
    catch {
      return undefined
    }
  }

  async function download(kind: ExchangeKind, selected: readonly RankingList[], name: string) {
    const file = await buildExchangeFile(kind, selected, loadImage, { appVersion: version, now: Date.now() })
    downloadFile(exportFileName(name, 'json', new Date()), JSON.stringify(file), 'application/json')
  }

  async function exportList(id: ListId) {
    const list = lists.lists[id]
    if (list) await download('list', [list], slugify(list.title, 'list'))
  }

  /** Every list in one file. Counts as a backup, so the reminder waits for new changes. */
  async function exportBackup() {
    await download('backup', lists.allLists, 'backup')
    lists.markBackedUp()
  }

  return { exportList, exportBackup }
}
