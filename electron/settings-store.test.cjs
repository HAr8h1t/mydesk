const assert = require('node:assert/strict')
const test = require('node:test')
const { SettingsStore } = require('./settings-store.cjs')
const { defaultShortcuts } = require('./shortcut-manager.cjs')

test('persists themes and calendar events with validation', t => {
  const store = new SettingsStore(':memory:')
  t.after(() => store.close())
  const events = [{ id: 'event-1', title: 'Lecture', date: '2025-04-03' }]

  assert.equal(store.load().soundEffectsEnabled, true)
  assert.equal(store.load().focusShieldEnabled, false)
  assert.equal(store.load().trackingEnabled, true)
  assert.deepEqual(store.load().globalShortcuts, defaultShortcuts)
  assert.equal(store.load().focusNotificationsEnabled, true)
  assert.equal(store.load().closeToTray, true)
  assert.equal(store.load().focusTimerAlwaysOnTop, true)
  assert.equal(store.load().uiSoundVolume, 0.25)
  assert.equal(store.load().onboardingState, null)
  assert.equal(store.load().autoStartInitialized, false)
  assert.deepEqual(store.load().alarmTone, { type: 'built-in', id: 'alarm-default' })
  store.save('theme', 'calm')
  assert.equal(store.load().theme, 'calm')
  store.save('theme', 'ocean')
  store.save('calendar-events', events)
  store.save('sound-effects-enabled', false)
  store.save('focus-shield-enabled', true)
  store.save('tracking-enabled', false)
  store.save('auto-start-initialized', true)
  store.save('ui-sound-volume', 0.4)
  store.save('alarm-tone', { type: 'built-in', id: 'alarm-soft' })
  store.save('onboarding-state', {
    completed: true,
    skipped: true,
    completedAt: '2026-12-19T12:00:00.000Z',
    version: 1,
  })
  store.save('global-shortcuts', {
    quickCapture: 'Control+Alt+Q',
    startFocus: 'Control+Alt+G',
    toggleMainWindow: 'Control+Alt+H',
  })
  store.save('close-to-tray', false)
  assert.equal(store.load().theme, 'ocean')
  assert.deepEqual(store.load().events, events)
  assert.equal(store.load().soundEffectsEnabled, false)
  assert.equal(store.load().focusShieldEnabled, true)
  assert.equal(store.load().trackingEnabled, false)
  assert.equal(store.load().autoStartInitialized, true)
  assert.equal(store.load().uiSoundVolume, 0.4)
  assert.deepEqual(store.load().alarmTone, { type: 'built-in', id: 'alarm-soft' })
  assert.deepEqual(store.load().onboardingState, {
    completed: true,
    skipped: true,
    completedAt: '2026-12-19T12:00:00.000Z',
    version: 1,
  })
  assert.equal(store.load().globalShortcuts.quickCapture, 'Control+Alt+Q')
  assert.equal(store.load().closeToTray, false)
  assert.throws(() => store.save('theme', 'unknown'), /supported color theme/)
  assert.throws(() => store.save('calendar-events', [{ id: 'broken' }]), /valid date/)
  assert.throws(() => store.save('calendar-events', [{
    id: 'invalid-date',
    title: 'Impossible event',
    date: '2025-02-31',
  }]), /valid date/)
  assert.throws(() => store.save('backup-directory', 'relative/backups'), /valid backup folder/)
  assert.throws(() => store.save('ui-sound-volume', 1.1), /between 0 and 1/)
  assert.throws(() => store.save('focus-shield-enabled', 'yes'), /Focus Shield/)
  assert.throws(() => store.save('tracking-enabled', 'yes'), /tracking/)
  assert.throws(() => store.save('auto-start-initialized', 'yes'), /Auto-start/)
  assert.throws(() => store.save('global-shortcuts', {
    ...defaultShortcuts,
    startFocus: defaultShortcuts.quickCapture,
  }), /different keyboard shortcut/)
  assert.throws(() => store.save('focus-notifications-enabled', 'yes'), /enabled or disabled/)
  assert.throws(() => store.save('alarm-tone', { type: 'built-in', id: 'unknown' }), /supported built-in/)
  assert.throws(() => store.save('onboarding-state', { completed: 'yes', version: 1 }), /Onboarding state/)
  assert.throws(() => store.save('onboarding-state', { completed: true, version: 0 }), /Onboarding state/)
})
