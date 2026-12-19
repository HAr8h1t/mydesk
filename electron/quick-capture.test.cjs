const assert = require('node:assert/strict')
const test = require('node:test')
const { createQuickReminder, isQuickCaptureRequestId } = require('./quick-capture.cjs')

test('builds one-shot quick reminders with minute, hour, and day durations', () => {
  const now = new Date('2026-12-19T10:00:00.000Z')
  const minute = createQuickReminder('/reminder 10m Call back', 'capture-id', now)
  assert.equal(minute.ok, true)
  assert.equal(minute.reminder.title, 'Call back')
  assert.equal(minute.reminder.nextAt, '2026-12-19T10:10:00.000Z')
  assert.equal(createQuickReminder('/reminder 1h', 'capture-id', now).reminder.nextAt, '2026-12-19T11:00:00.000Z')
  assert.equal(createQuickReminder('/reminder 1d', 'capture-id', now).reminder.nextAt, '2026-12-20T10:00:00.000Z')
})

test('rejects invalid quick reminder syntax, durations, and oversized titles', () => {
  assert.match(createQuickReminder('/reminder later', 'id').message, /Use \/reminder/)
  assert.match(createQuickReminder('/reminder 0m', 'id').message, /between 1 minute/)
  assert.match(createQuickReminder('/reminder 8d', 'id').message, /between 1 minute/)
  assert.match(createQuickReminder(`/reminder 5m ${'x'.repeat(241)}`, 'id').message, /240 characters/)
})

test('accepts UUID request tokens for retry-safe quick capture', () => {
  assert.equal(isQuickCaptureRequestId('96ae7035-8db7-4af4-8cf4-8f5da38afce1'), true)
  assert.equal(isQuickCaptureRequestId('../capture'), false)
})
