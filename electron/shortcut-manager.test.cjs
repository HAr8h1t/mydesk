const assert = require('node:assert/strict')
const test = require('node:test')
const {
  ShortcutManager,
  defaultShortcuts,
  validateShortcutPreferences,
} = require('./shortcut-manager.cjs')

function createGlobalShortcut(blocked = []) {
  const registrations = new Map()
  return {
    registrations,
    register(accelerator, callback) {
      if (blocked.includes(accelerator) || registrations.has(accelerator)) return false
      registrations.set(accelerator, callback)
      return true
    },
    unregister(accelerator) {
      registrations.delete(accelerator)
    },
  }
}

test('validates distinct shortcuts with supported modifier/key combinations', () => {
  assert.deepEqual(validateShortcutPreferences(defaultShortcuts), defaultShortcuts)
  assert.equal(defaultShortcuts.globalSearch, 'Control+Alt+K')
  const legacy = {
    quickCapture: defaultShortcuts.quickCapture,
    startFocus: defaultShortcuts.startFocus,
    toggleMainWindow: defaultShortcuts.toggleMainWindow,
  }
  assert.deepEqual(validateShortcutPreferences(legacy), defaultShortcuts)
  assert.throws(() => validateShortcutPreferences({
    ...defaultShortcuts,
    startFocus: defaultShortcuts.quickCapture,
  }), /different keyboard shortcut/)
  assert.throws(() => validateShortcutPreferences({
    ...defaultShortcuts,
    startFocus: 'Space',
  }), /supported key and modifier/)
  assert.throws(() => validateShortcutPreferences({
    ...defaultShortcuts,
    startFocus: 'Control+Control+F',
  }), /supported key and modifier/)
})

test('reports conflicts without taking or unregistering another application shortcut', () => {
  const blocked = defaultShortcuts.quickCapture
  const nativeShortcuts = createGlobalShortcut([blocked])
  const manager = new ShortcutManager(nativeShortcuts, {
    quickCapture() {},
    globalSearch() {},
    startFocus() {},
    toggleMainWindow() {},
  })

  const status = manager.apply(defaultShortcuts)
  assert.equal(status.quickCapture.registered, false)
  assert.match(status.quickCapture.message, /already in use/)
  assert.equal(status.globalSearch.registered, true)
  assert.equal(status.startFocus.registered, true)
  assert.equal(nativeShortcuts.registrations.has(blocked), false)
})

test('keeps the previous shortcut registered when a replacement is occupied', () => {
  const nativeShortcuts = createGlobalShortcut(['Control+Alt+Q'])
  const manager = new ShortcutManager(nativeShortcuts, {
    quickCapture() {},
    globalSearch() {},
    startFocus() {},
    toggleMainWindow() {},
  })
  manager.apply(defaultShortcuts)

  const updated = {
    ...defaultShortcuts,
    quickCapture: 'Control+Alt+Q',
  }
  const status = manager.apply(updated)
  assert.equal(status.quickCapture.registered, false)
  assert.equal(nativeShortcuts.registrations.has(defaultShortcuts.quickCapture), true)
})

test('unregisters only shortcuts owned by MyDesk', () => {
  const nativeShortcuts = createGlobalShortcut(['Control+Alt+Q'])
  const manager = new ShortcutManager(nativeShortcuts, {
    quickCapture() {},
    globalSearch() {},
    startFocus() {},
    toggleMainWindow() {},
  })
  manager.apply(defaultShortcuts)
  manager.unregisterAll()
  assert.deepEqual([...nativeShortcuts.registrations.keys()], [])
})
