/** The backup reminder on Home (docs/DESIGN.md §5.6). */
export function useBackupReminder() {
  const lists = useListsStore()
  // The reminder can come due while the app stays open.
  const now = useNow({ interval: 60_000 })

  const due = computed(() => lists.lists.length > 0 && backupDue(lists.meta, now.value.getTime()))
  /** Null without a backup. */
  const daysSinceBackup = computed(() => {
    const { lastBackupAt } = lists.meta
    return lastBackupAt === undefined ? null : daysSince(lastBackupAt, now.value.getTime())
  })

  function later() {
    lists.snoozeBackupReminder(Date.now() + BACKUP_REMINDER_INTERVAL)
  }

  return { due, daysSinceBackup, later }
}
