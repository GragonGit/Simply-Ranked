import type { ListStatus } from '#engine'
import type { RankingList } from '~/persistence/schema'

/** Duplicating and deleting a list, as the list cards and the list page offer it. */
export function useListActions() {
  const { t } = useI18n()
  const lists = useListsStore()
  const confirm = useConfirm()
  const toast = useToast()

  /** "Seasons (copy)", shortening the original title if the copy would be too long. */
  function copyTitle(title: string) {
    const room = LIMITS.listTitle - t('lists.copyTitle', { title: '' }).length
    return t('lists.copyTitle', { title: title.slice(0, room).trimEnd() })
  }

  /** One entry for a list without answers, otherwise one with and one without the progress. */
  function duplicateItems(list: RankingList, status: ListStatus, onCopied?: (copy: RankingList) => void): UiMenuItem[] {
    const duplicate = (withProgress: boolean) => async () => {
      try {
        const copy = await lists.duplicateList(list.id, { title: copyTitle(list.title), withProgress })
        onCopied?.(copy)
      }
      catch (error) {
        toast.show({ title: t('lists.duplicateFailed'), description: isStorageFull(error) ? t('saving.full') : undefined, tone: 'danger' })
      }
    }
    if (status === 'new') return [{ label: t('lists.duplicate'), icon: 'lucide:copy', onSelect: duplicate(false) }]
    return [
      { label: t('lists.duplicateWithProgress'), icon: 'lucide:copy', onSelect: duplicate(true) },
      { label: t('lists.duplicateFresh'), icon: 'lucide:copy-slash', onSelect: duplicate(false) },
    ]
  }

  /**
   * Deletes the list after asking, and tells whether it did. `before` runs once confirmed, e.g. to leave
   * the list's page first, so it never shows "List not found". `returnFocus` works as in useConfirm().
   */
  async function remove(list: RankingList, { before, returnFocus }: { before?: () => unknown, returnFocus?: () => HTMLElement | null | undefined } = {}): Promise<boolean> {
    const confirmed = await confirm({
      title: t('lists.deleteConfirm.title', { title: list.title }),
      description: t('lists.deleteConfirm.text'),
      confirmLabel: t('lists.delete'),
      cancelLabel: t('common.cancel'),
      tone: 'danger',
      returnFocus,
    })
    if (!confirmed) return false
    await before?.()
    lists.deleteList(list.id)
    return true
  }

  return { copyTitle, duplicateItems, remove }
}
