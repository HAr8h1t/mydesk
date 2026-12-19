const shortcutActions = ['quickCapture', 'globalSearch', 'startFocus', 'toggleMainWindow']
const defaultShortcuts = Object.freeze({
  quickCapture: 'Control+Alt+Space',
  globalSearch: 'Control+Alt+K',
  startFocus: 'Control+Alt+F',
  toggleMainWindow: 'Control+Alt+M',
})
const modifiers = new Set(['Control', 'Alt', 'Shift', 'Super'])
const supportedKeys = /^(?:[A-Z0-9]|Space|F(?:[1-9]|1[0-2])|Tab|Escape|Enter|Return|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Up|Down|Left|Right|Plus|Minus|Comma|Period|PrintScreen|ScrollLock|Pause)$/

function validateShortcutPreferences(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Configure all MyDesk keyboard shortcuts.')
  }
  const normalized = value.globalSearch === undefined && Object.keys(value).length === shortcutActions.length - 1
    ? { ...value, globalSearch: defaultShortcuts.globalSearch }
    : value
  if (Object.keys(normalized).length !== shortcutActions.length
    || shortcutActions.some(action => typeof normalized[action] !== 'string')) {
    throw new TypeError('Configure all MyDesk keyboard shortcuts.')
  }
  const result = {}
  const accelerators = new Set()
  for (const action of shortcutActions) {
    const accelerator = normalized[action]
    const parts = accelerator.split('+')
    const key = parts.pop()
    if (!supportedKeys.test(key) || !parts.length || parts.some(part => !modifiers.has(part))
      || new Set(parts).size !== parts.length) {
      throw new TypeError(`The ${action} shortcut must include a supported key and modifier.`)
    }
    if (accelerators.has(accelerator)) {
      throw new TypeError('Each MyDesk action must use a different keyboard shortcut.')
    }
    accelerators.add(accelerator)
    result[action] = accelerator
  }
  return result
}

class ShortcutManager {
  constructor(globalShortcut, callbacks) {
    this.globalShortcut = globalShortcut
    this.callbacks = callbacks
    this.registered = new Map()
    this.status = Object.fromEntries(shortcutActions.map(action => [action, {
      accelerator: defaultShortcuts[action],
      registered: false,
      message: 'Not registered.',
    }]))
  }

  apply(preferences) {
    const shortcuts = validateShortcutPreferences(preferences)
    for (const action of shortcutActions) this.register(action, shortcuts[action])
    return this.getStatus()
  }

  register(action, accelerator) {
    const existing = this.registered.get(action)
    if (existing === accelerator) {
      this.status[action] = { accelerator, registered: true, message: 'Registered.' }
      return
    }
    let acquired = false
    try {
      acquired = this.globalShortcut.register(accelerator, this.callbacks[action])
    } catch (error) {
      this.status[action] = {
        accelerator,
        registered: false,
        message: `Could not register ${accelerator}: ${error.message}`,
      }
      return
    }
    if (!acquired) {
      this.status[action] = {
        accelerator,
        registered: false,
        message: `${accelerator} is already in use by another application. Choose a different shortcut.`,
      }
      return
    }
    if (existing) this.globalShortcut.unregister(existing)
    this.registered.set(action, accelerator)
    this.status[action] = { accelerator, registered: true, message: 'Registered.' }
  }

  getStatus() {
    return Object.fromEntries(Object.entries(this.status).map(([action, status]) => [
      action,
      { ...status },
    ]))
  }

  unregisterAll() {
    for (const accelerator of this.registered.values()) this.globalShortcut.unregister(accelerator)
    this.registered.clear()
    for (const action of shortcutActions) {
      this.status[action] = {
        accelerator: this.status[action].accelerator,
        registered: false,
        message: 'Not registered.',
      }
    }
  }
}

module.exports = { ShortcutManager, defaultShortcuts, shortcutActions, validateShortcutPreferences }
