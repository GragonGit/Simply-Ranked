import { createExport, exportFileName, type ExportFile } from '~/persistence/export'
import type { RankingList } from '~/persistence/schema'

/** Whether any of the lists has an uploaded image, which an export may leave out. */
export const hasUploads = (lists: readonly RankingList[]) => lists.some(list => list.items.some(item => item.image?.kind === 'stored'))

/** JSON export of one list or of all of them (docs/DESIGN.md §7.1). */
export function useExport() {
  const { t } = useI18n()
  const lists = useListsStore()
  const toast = useToast()
  const appVersion = useRuntimeConfig().public.version

  async function save(kind: ExportFile['kind'], chosen: readonly RankingList[], uploads: boolean, subject: string): Promise<ExportFile> {
    const { file, missing } = await createExport(kind, chosen, { uploads, appVersion })
    downloadFile(exportFileName(subject, new Date(file.exportedAt)), JSON.stringify(file), 'application/json')
    if (missing > 0) toast.show({ title: t('export.missing', missing), tone: 'warning' })
    return file
  }

  /** "Export", and "without uploaded images" if the list has any. A menu that also exports other things names the list. */
  function exportItems(list: RankingList, labels = { full: t('lists.export'), withoutUploads: t('lists.exportWithoutUploads') }): UiMenuItem[] {
    return [
      { label: labels.full, icon: 'lucide:download', onSelect: () => save('list', [list], true, list.title) },
      ...(hasUploads([list])
        ? [{ label: labels.withoutUploads, icon: 'lucide:image-off', onSelect: () => save('list', [list], false, list.title) }]
        : []),
    ]
  }

  /** Every list in one file. It counts as a backup (docs/DESIGN.md §5.6). */
  async function downloadBackup(uploads: boolean) {
    const file = await save('backup', lists.lists, uploads, 'backup')
    lists.recordBackup(file.exportedAt)
  }

  return { exportItems, downloadBackup }
}
