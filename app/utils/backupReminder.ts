import type { Meta } from '../persistence/schema'

const DAY = 24 * 60 * 60 * 1000

/** How long after the last backup the reminder comes, and how long "Later" keeps it away (docs/DESIGN.md §5.6). */
export const BACKUP_REMINDER_INTERVAL = 7 * DAY

/**
 * Whether to remind of a backup: something changed since the last one, and the last backup is at least a week
 * old. Without a backup, the first change counts instead.
 */
export function backupDue({ lastBackupAt, changedSinceBackupAt, reminderSnoozedUntil }: Meta, now: number): boolean {
  if (changedSinceBackupAt === undefined) return false
  if (reminderSnoozedUntil !== undefined && now < reminderSnoozedUntil) return false
  return now - (lastBackupAt ?? changedSinceBackupAt) >= BACKUP_REMINDER_INTERVAL
}

/** Whole days from `at` until `now`. */
export const daysSince = (at: number, now: number) => Math.floor(Math.max(0, now - at) / DAY)
