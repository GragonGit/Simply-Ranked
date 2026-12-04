import { describe, expect, it } from 'vitest'
import { BACKUP_REMINDER_AFTER_MS, isBackupDue } from '../../app/utils/backupReminder'
import type { Meta } from '../../app/persistence/schema'

const DAY = 24 * 60 * 60 * 1000
const now = 100 * DAY
const meta = (extra: Partial<Meta>): Meta => ({ schemaVersion: 1, listIds: ['a'], ...extra })

describe('isBackupDue', () => {
  it('waits for changes since the last backup', () => {
    expect(isBackupDue(meta({ lastBackupAt: now - 30 * DAY }), now)).toBe(false)
    expect(isBackupDue(meta({}), now)).toBe(false)
  })

  it('reminds a week after the last backup, if something changed since', () => {
    const changed = { changedSinceBackupAt: now - DAY }

    expect(isBackupDue(meta({ ...changed, lastBackupAt: now - BACKUP_REMINDER_AFTER_MS + 1 }), now)).toBe(false)
    expect(isBackupDue(meta({ ...changed, lastBackupAt: now - BACKUP_REMINDER_AFTER_MS }), now)).toBe(true)
  })

  it('reminds a week after the first change when there was never a backup', () => {
    expect(isBackupDue(meta({ changedSinceBackupAt: now - 6 * DAY }), now)).toBe(false)
    expect(isBackupDue(meta({ changedSinceBackupAt: now - 8 * DAY }), now)).toBe(true)
  })

  it('stays quiet while snoozed', () => {
    const due = { changedSinceBackupAt: now - 8 * DAY }

    expect(isBackupDue(meta({ ...due, reminderSnoozedUntil: now + 1 }), now)).toBe(false)
    expect(isBackupDue(meta({ ...due, reminderSnoozedUntil: now }), now)).toBe(true)
  })
})
