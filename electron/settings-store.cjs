const { DatabaseSync } = require('node:sqlite')
const path = require('node:path')
const audioContract = require('../shared/audio-contract.json')
const { defaultShortcuts, validateShortcutPreferences } = require('./shortcut-manager.cjs')

const themes = new Set(['warm', 'calm', 'dark', 'ocean', 'forest'])
const alarmToneIds = new Set(audioContract.alarmTones.map(tone => tone.id))
const settingKeys = new Set([
  'theme',
  'calendar-events',
  'auto-backup-enabled',
  'backup-directory',
  'last-auto-backup-at',
  'sound-effects-enabled',
  'ui-sound-volume',
  'alarm-tone',
  'focus-shield-enabled',
  'tracking-enabled',
  'global-shortcuts',
  'focus-notifications-enabled',
  'close-to-tray',
  'focus-timer-always-on-top',
  'user-profile',
  'onboarding-state',
  'auto-start-initialized',
])

function isAlarmTone(value) {
  if (!value || typeof value !== 'object') return false
  if (value.type === 'built-in') {
    return alarmToneIds.has(value.id)
      && Object.keys(value).every(key => ['type', 'id'].includes(key))
  }
  return value.type === 'custom'
    && typeof value.id === 'string'
    && /^[0-9a-f-]{36}$/i.test(value.id)
    && typeof value.name === 'string'
    && value.name.length > 0
    && value.name.length <= 120
    && audioContract.allowedExtensions.includes(value.extension)
    && Object.keys(value).every(key => ['type', 'id', 'name', 'extension'].includes(key))
}

function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function isUserProfile(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  if (typeof value.name !== 'string') return false
  const trimmed = value.name.trim()
  if (!trimmed || trimmed.length > 80) return false
  if (!isCalendarDate(value.birthday)) return false
  if (value.completedAt !== undefined && (typeof value.completedAt !== 'string' || (value.completedAt && !Number.isFinite(Date.parse(value.completedAt))))) {
    return false
  }
  return Object.keys(value).every(key => ['name', 'birthday', 'completedAt'].includes(key))
}

function isOnboardingState(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  if (typeof value.completed !== 'boolean') return false
  if (!Number.isInteger(value.version) || value.version < 1) return false
  if (value.skipped !== undefined && typeof value.skipped !== 'boolean') return false
  if (value.completedAt !== undefined && (typeof value.completedAt !== 'string' || (value.completedAt && !Number.isFinite(Date.parse(value.completedAt))))) {
    return false
  }
  return Object.keys(value).every(key => ['completed', 'skipped', 'completedAt', 'version'].includes(key))
}

class SettingsStore {
  constructor(databasePath) {
    this.database = new DatabaseSync(databasePath)
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `)
  }

  load() {
    const settings = Object.fromEntries(this.database.prepare('SELECT key, value FROM app_settings')
      .all().map(row => [row.key, JSON.parse(row.value)]))
    return {
      theme: themes.has(settings.theme) ? settings.theme : 'warm',
      events: Array.isArray(settings['calendar-events']) ? settings['calendar-events'] : [],
      hasCalendarEvents: Object.prototype.hasOwnProperty.call(settings, 'calendar-events'),
      autoBackupEnabled: settings['auto-backup-enabled'] === true,
      backupDirectory: typeof settings['backup-directory'] === 'string' ? settings['backup-directory'] : '',
      lastAutoBackupAt: typeof settings['last-auto-backup-at'] === 'string' ? settings['last-auto-backup-at'] : '',
      soundEffectsEnabled: settings['sound-effects-enabled'] !== false,
      focusShieldEnabled: settings['focus-shield-enabled'] === true,
      trackingEnabled: settings['tracking-enabled'] !== false,
      globalShortcuts: settings['global-shortcuts']
        ? validateShortcutPreferences(settings['global-shortcuts'])
        : { ...defaultShortcuts },
      focusNotificationsEnabled: settings['focus-notifications-enabled'] !== false,
      closeToTray: settings['close-to-tray'] !== false,
      focusTimerAlwaysOnTop: settings['focus-timer-always-on-top'] !== false,
      uiSoundVolume: Number.isFinite(settings['ui-sound-volume'])
        ? Math.min(1, Math.max(0, settings['ui-sound-volume']))
        : 0.25,
      alarmTone: isAlarmTone(settings['alarm-tone'])
        ? settings['alarm-tone']
        : { type: 'built-in', id: 'alarm-default' },
      userProfile: isUserProfile(settings['user-profile']) ? settings['user-profile'] : null,
      onboardingState: isOnboardingState(settings['onboarding-state']) ? settings['onboarding-state'] : null,
      autoStartInitialized: settings['auto-start-initialized'] === true,
    }
  }

  save(key, value) {
    if (!settingKeys.has(key)) throw new TypeError('This application setting cannot be changed.')
    if (key === 'theme' && !themes.has(value)) throw new TypeError('Choose a supported color theme.')
    if (key === 'calendar-events' && (!Array.isArray(value) || value.length > 10_000)) {
      throw new TypeError('Calendar events must be a list of no more than 10,000 entries.')
    }
    if (key === 'calendar-events' && value.some(event => (
      !event || typeof event.id !== 'string' || !event.id || event.id.length > 120
      || typeof event.title !== 'string' || event.title.length > 240
      || !isCalendarDate(event.date)
    ))) {
      throw new TypeError('Each calendar event must have an id, title, and valid date.')
    }
    if (key === 'auto-backup-enabled' && typeof value !== 'boolean') {
      throw new TypeError('Automatic backup must be enabled or disabled.')
    }
    if (key === 'backup-directory' && (
      typeof value !== 'string' || value.length > 2048 || (value && !path.isAbsolute(value))
    )) {
      throw new TypeError('Choose a valid backup folder.')
    }
    if (key === 'last-auto-backup-at' && (typeof value !== 'string' || (value && !Number.isFinite(Date.parse(value))))) {
      throw new TypeError('The last automatic backup date is invalid.')
    }
    if (key === 'sound-effects-enabled' && typeof value !== 'boolean') {
      throw new TypeError('Sound effects must be enabled or disabled.')
    }
    if (key === 'focus-shield-enabled' && typeof value !== 'boolean') {
      throw new TypeError('Focus Shield must be enabled or disabled.')
    }
    if (key === 'tracking-enabled' && typeof value !== 'boolean') {
      throw new TypeError('Digital wellbeing tracking must be enabled or disabled.')
    }
    if (key === 'global-shortcuts') value = validateShortcutPreferences(value)
    if (['focus-notifications-enabled', 'close-to-tray', 'focus-timer-always-on-top'].includes(key)
      && typeof value !== 'boolean') {
      throw new TypeError('This desktop preference must be enabled or disabled.')
    }
    if (key === 'ui-sound-volume' && (!Number.isFinite(value) || value < 0 || value > 1)) {
      throw new TypeError('Sound volume must be between 0 and 1.')
    }
    if (key === 'alarm-tone' && !isAlarmTone(value)) {
      throw new TypeError('Choose a supported built-in or personal alarm tone.')
    }
    if (key === 'user-profile') {
      if (!isUserProfile(value)) throw new TypeError('Enter your name and a valid birthday.')
      const today = new Date().toISOString().slice(0, 10)
      if (value.birthday > today) throw new RangeError('Birthday cannot be in the future.')
      value = {
        name: value.name.trim(),
        birthday: value.birthday,
        completedAt: value.completedAt || new Date().toISOString(),
      }
    }
    if (key === 'onboarding-state') {
      if (!isOnboardingState(value)) throw new TypeError('Onboarding state is invalid.')
      value = {
        completed: value.completed,
        skipped: value.skipped === true,
        completedAt: value.completedAt || new Date().toISOString(),
        version: value.version,
      }
    }
    if (key === 'auto-start-initialized' && typeof value !== 'boolean') {
      throw new TypeError('Auto-start initialization state must be a boolean.')
    }
    this.database.prepare(`
      INSERT INTO app_settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(key, JSON.stringify(value))
    return value
  }

  close() {
    this.database.close()
  }
}

module.exports = { SettingsStore, isAlarmTone, isCalendarDate, isUserProfile, isOnboardingState }
