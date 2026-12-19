const maxReminderMinutes = 7 * 24 * 60

function isQuickCaptureRequestId(value) {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

function createQuickReminder(text, id, now = new Date()) {
  const match = text.match(/^\/reminder(?:\s+(\d+)(m|h|d)?(?:\s+([\s\S]+))?)?$/i)
  if (!match) {
    return { ok: false, message: 'Use /reminder <time> [title], such as /reminder 10m Call back.' }
  }
  const amount = match[1] ? Number(match[1]) : 10
  const unit = (match[2] || 'm').toLowerCase()
  const multiplier = unit === 'd' ? 1440 : unit === 'h' ? 60 : 1
  const minutes = amount * multiplier
  if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > maxReminderMinutes) {
    return { ok: false, message: 'Reminder time must be between 1 minute and 7 days.' }
  }
  const title = (match[3] || 'Quick reminder').trim()
  if (!title || title.length > 240) {
    return { ok: false, message: 'Reminder titles must be between 1 and 240 characters.' }
  }
  const scheduledAt = new Date(now.getTime() + minutes * 60_000).toISOString()
  return {
    ok: true,
    reminder: {
      id,
      title,
      description: '',
      sourceType: 'quick-capture',
      sourceId: '',
      sourceTitle: '',
      scheduledAt,
      nextAt: scheduledAt,
      nextKind: 'schedule',
      repeat: 'none',
      priority: 'Medium',
      sound: 'system',
      escalationMinutes: 0,
      escalationCount: 0,
      maxEscalations: 3,
      status: 'active',
      createdAt: now.toISOString(),
      scheduleRevisionAt: '',
      lastNotifiedAt: '',
      lastDeliveryKind: '',
      completedAt: '',
      snoozedUntil: '',
      legacyKey: '',
    },
    message: `Reminder set for ${minutes} minute${minutes === 1 ? '' : 's'}.`,
  }
}

module.exports = { createQuickReminder, isQuickCaptureRequestId, maxReminderMinutes }
