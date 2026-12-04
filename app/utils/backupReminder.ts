import type { Meta } from '../persistence/schema'

// Relative imports, so its tests can run in plain Node.

const DAY_MS = 24 * 60 * 60 * 1000

/** How old the last backup, or the first change without one, gets before the reminder shows. */
export const BACKUP_REMINDER_AFTER_MS = 7 * DAY_MS
export const BACKUP_SNOOZE_MS = 7 * DAY_MS

/** Whether to remind of a backup (docs/DESIGN.md §5.6): changes since the last one, a week old, not snoozed. */
export function isBackupDue(meta: Meta, now: number): boolean {
  if (meta.changedSinceBackupAt === undefined) return false
  if (meta.reminderSnoozedUntil !== undefined && now < meta.reminderSnoozedUntil) return false
  return now - (meta.lastBackupAt ?? meta.changedSinceBackupAt) >= BACKUP_REMINDER_AFTER_MS
}
