import { BACKUP_SNOOZE_MS, isBackupDue } from '~/utils/backupReminder'

/** The backup reminder on Home (docs/DESIGN.md §5.6). */
export function useBackupReminder() {
  const lists = useListsStore()
  const now = useNow({ interval: 60 * 60 * 1000 })

  const due = computed(() => !lists.loadError && lists.allLists.length > 0 && isBackupDue(lists.meta, now.value.getTime()))

  function snooze() {
    lists.snoozeBackupReminder(Date.now() + BACKUP_SNOOZE_MS)
  }

  return { due, snooze }
}
