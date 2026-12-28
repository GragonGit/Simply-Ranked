import { describe, expect, it } from 'vitest'
import { BACKUP_REMINDER_INTERVAL, backupDue, daysSince } from '../../app/utils/backupReminder'
import { SCHEMA_VERSION } from '../../app/persistence/migrations'

const DAY = 24 * 60 * 60 * 1000
const now = 100 * DAY
const meta = (fields: { lastBackupAt?: number, changedSinceBackupAt?: number, reminderSnoozedUntil?: number }) => ({ schemaVersion: SCHEMA_VERSION, ...fields })

describe('backupDue', () => {
  it('waits a week', () => {
    expect(BACKUP_REMINDER_INTERVAL).toBe(7 * DAY)
  })

  it('stays quiet while nothing changed since the last backup, however old', () => {
    expect(backupDue(meta({ lastBackupAt: now - 90 * DAY }), now)).toBe(false)
    expect(backupDue(meta({}), now)).toBe(false)
  })

  it('reminds once the last backup is a week old and something changed since', () => {
    expect(backupDue(meta({ lastBackupAt: now - 7 * DAY + 1, changedSinceBackupAt: now - 7 * DAY + 2 }), now)).toBe(false)
    expect(backupDue(meta({ lastBackupAt: now - 7 * DAY, changedSinceBackupAt: now - 7 * DAY + 2 }), now)).toBe(true)
    // A change today after a backup long ago is due right away.
    expect(backupDue(meta({ lastBackupAt: now - 30 * DAY, changedSinceBackupAt: now }), now)).toBe(true)
  })

  it('counts from the first change when there was no backup yet', () => {
    expect(backupDue(meta({ changedSinceBackupAt: now - 6 * DAY }), now)).toBe(false)
    expect(backupDue(meta({ changedSinceBackupAt: now - 7 * DAY }), now)).toBe(true)
  })

  it('stays quiet until "Later" runs out', () => {
    const due = { lastBackupAt: now - 30 * DAY, changedSinceBackupAt: now - 20 * DAY }
    expect(backupDue(meta({ ...due, reminderSnoozedUntil: now + 1 }), now)).toBe(false)
    expect(backupDue(meta({ ...due, reminderSnoozedUntil: now }), now)).toBe(true)
  })
})

describe('daysSince', () => {
  it('counts whole days', () => {
    expect(daysSince(now - 12 * DAY - 5, now)).toBe(12)
    expect(daysSince(now - DAY + 1, now)).toBe(0)
    // Another tab's clock may be a little ahead.
    expect(daysSince(now + 5, now)).toBe(0)
  })
})
