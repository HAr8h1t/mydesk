const { contextBridge, ipcRenderer } = require('electron')

let quickCaptureCallback
let quickCapturePending = false
let quickCaptureFocusCallback
let quickCaptureFocusPending = false
let focusShortcutCallback
let pendingFocusShortcut
let globalSearchFocusCallback
let globalSearchFocusPending = false
let globalSearchExecuteCallback
const pendingGlobalSearchExecutes = []
ipcRenderer.on('notes:quick-capture', () => {
  if (quickCaptureCallback) quickCaptureCallback()
  else quickCapturePending = true
})
ipcRenderer.on('quick-capture:focus', () => {
  if (quickCaptureFocusCallback) quickCaptureFocusCallback()
  else quickCaptureFocusPending = true
})
ipcRenderer.on('global-search:focus', () => {
  if (globalSearchFocusCallback) globalSearchFocusCallback()
  else globalSearchFocusPending = true
})
ipcRenderer.on('global-search:execute', (_event, payload) => {
  if (globalSearchExecuteCallback) globalSearchExecuteCallback(payload)
  else pendingGlobalSearchExecutes.push(payload)
})
ipcRenderer.on('focus:start-requested', () => {
  if (focusShortcutCallback) focusShortcutCallback()
  else pendingFocusShortcut = true
})
contextBridge.exposeInMainWorld('mydesk', {
  platform: process.platform,

  versions: {
    electron: process.versions.electron
  },

  wellbeing: {
    getSummary: dateKey => ipcRenderer.invoke('wellbeing:summary', dateKey),
    getRange: (startKey, endKey) => ipcRenderer.invoke('wellbeing:range', startKey, endKey),
    getHistory: (startKey, endKey) => ipcRenderer.invoke('wellbeing:history', startKey, endKey),
    deleteDate: dateKey => ipcRenderer.invoke('wellbeing:delete-date', dateKey),
    deleteRange: (startKey, endKey) => ipcRenderer.invoke('wellbeing:delete-range', startKey, endKey),
    setAppCategory: (processName, category) => ipcRenderer.invoke('wellbeing:set-app-category', processName, category),
    getLimits: () => ipcRenderer.invoke('wellbeing:get-limits'),
    setAppLimit: (processName, limitMinutes) => ipcRenderer.invoke('wellbeing:set-app-limit', processName, limitMinutes),
    onUpdated: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('wellbeing:updated', listener)
      return () => ipcRenderer.removeListener('wellbeing:updated', listener)
    },
    quickCapture: {
      submit: payload => ipcRenderer.invoke('quick-capture:submit', payload),
      shortcut: () => ipcRenderer.invoke('quick-capture:shortcut'),
      hide: () => ipcRenderer.invoke('quick-capture:hide'),
      onFocusRequested: callback => {
        quickCaptureFocusCallback = callback
        if (quickCaptureFocusPending) {
          quickCaptureFocusPending = false
          callback()
        }
        return () => {
          if (quickCaptureFocusCallback === callback) quickCaptureFocusCallback = undefined
        }
      },
    },
    focusShield: {
      onAlert: callback => {
        const listener = (_event, payload) => callback(payload)
        ipcRenderer.on('focus-shield:alert', listener)
        return () => ipcRenderer.removeListener('focus-shield:alert', listener)
      },
    },
  },
  app: {
    getLoginItemSettings: () => ipcRenderer.invoke('app:login-item-settings'),
    setLoginItemSettings: openAtLogin => ipcRenderer.invoke('app:set-login-item-settings', openAtLogin),
    shortcutStatus: () => ipcRenderer.invoke('app:shortcut-status'),
    onShortcutStatus: callback => {
      const listener = (_event, status) => callback(status)
      ipcRenderer.on('app:shortcut-status', listener)
      return () => ipcRenderer.removeListener('app:shortcut-status', listener)
    },
  },
  windowControls: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
    hideToTray: () => ipcRenderer.invoke('window:hide-to-tray'),
    isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
    onMaximizedChanged: callback => {
      const listener = (_event, maximized) => callback(Boolean(maximized))
      ipcRenderer.on('window:maximized-changed', listener)
      return () => ipcRenderer.removeListener('window:maximized-changed', listener)
    },
  },
  tasks: {
    load: () => ipcRenderer.invoke('tasks:list'),
    save: tasks => ipcRenderer.invoke('tasks:save', tasks),
    historyForDate: date => ipcRenderer.invoke('tasks:history-for-date', date),
  },
  reminders: {
    load: () => ipcRenderer.invoke('reminders:list'),
    save: reminders => ipcRenderer.invoke('reminders:save', reminders),
    complete: id => ipcRenderer.invoke('reminders:complete', id),
    snooze: (id, minutes) => ipcRenderer.invoke('reminders:snooze', id, minutes),
    delete: id => ipcRenderer.invoke('reminders:delete', id),
    onTriggered: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('reminders:triggered', listener)
      return () => ipcRenderer.removeListener('reminders:triggered', listener)
    },
    onError: callback => {
      const listener = (_event, message) => callback(message)
      ipcRenderer.on('reminders:error', listener)
      return () => ipcRenderer.removeListener('reminders:error', listener)
    },
  },
  alarms: {
    load: () => ipcRenderer.invoke('alarms:list'),
    save: (alarms, profiles) => ipcRenderer.invoke('alarms:save', alarms, profiles),
    snooze: (id, minutes) => ipcRenderer.invoke('alarms:snooze', id, minutes),
    dismiss: id => ipcRenderer.invoke('alarms:dismiss', id),
    setEnabled: (id, enabled) => ipcRenderer.invoke('alarms:set-enabled', id, enabled),
    delete: id => ipcRenderer.invoke('alarms:delete', id),
    onTriggered: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('alarms:triggered', listener)
      return () => ipcRenderer.removeListener('alarms:triggered', listener)
    },
    onError: callback => {
      const listener = (_event, message) => callback(message)
      ipcRenderer.on('alarms:error', listener)
      return () => ipcRenderer.removeListener('alarms:error', listener)
    },
  },
  notes: {
    load: () => ipcRenderer.invoke('notes:list'),
    saveAll: notes => ipcRenderer.invoke('notes:save-all', notes),
    search: (query, includeArchived = false) => ipcRenderer.invoke('notes:search', query, includeArchived),
    history: noteId => ipcRenderer.invoke('notes:history', noteId),
    delete: noteId => ipcRenderer.invoke('notes:delete', noteId),
    addAttachments: noteId => ipcRenderer.invoke('notes:add-attachments', noteId),
    removeAttachment: (noteId, attachmentId) => ipcRenderer.invoke('notes:remove-attachment', noteId, attachmentId),
    openAttachment: (noteId, attachmentId) => ipcRenderer.invoke('notes:open-attachment', noteId, attachmentId),
    onQuickCapture: callback => {
      quickCaptureCallback = callback
      if (quickCapturePending) {
        quickCapturePending = false
        callback()
      }
      return () => {
        if (quickCaptureCallback === callback) quickCaptureCallback = undefined
      }
    },
  },
  focus: {
    active: () => ipcRenderer.invoke('focus:active'),
    scheduled: () => ipcRenderer.invoke('focus:scheduled'),
    saveScheduled: block => ipcRenderer.invoke('focus:save-scheduled', block),
    deleteScheduled: id => ipcRenderer.invoke('focus:delete-scheduled', id),
    start: session => ipcRenderer.invoke('focus:start', session),
    finish: (id, discard = false) => ipcRenderer.invoke('focus:finish', id, discard),
    pause: id => ipcRenderer.invoke('focus:pause', id),
    resume: id => ipcRenderer.invoke('focus:resume', id),
    showTimer: () => ipcRenderer.invoke('focus:show-timer'),
    recordManual: session => ipcRenderer.invoke('focus:record-manual', session),
    history: (startAt, endAt) => ipcRenderer.invoke('focus:history', startAt, endAt),
    summary: (startAt, endAt) => ipcRenderer.invoke('focus:summary', startAt, endAt),
    onCompleted: callback => {
      const listener = (_event, session) => callback(session)
      ipcRenderer.on('focus:completed', listener)
      return () => ipcRenderer.removeListener('focus:completed', listener)
    },
    onUpdated: callback => {
      const listener = (_event, session) => callback(session)
      ipcRenderer.on('focus:updated', listener)
      return () => ipcRenderer.removeListener('focus:updated', listener)
    },
    onShortcutStart: callback => {
      focusShortcutCallback = callback
      if (pendingFocusShortcut) {
        pendingFocusShortcut = false
        callback()
      }
      return () => {
        if (focusShortcutCallback === callback) focusShortcutCallback = undefined
      }
    },
    onError: callback => {
      const listener = (_event, message) => callback(message)
      ipcRenderer.on('focus:error', listener)
      return () => ipcRenderer.removeListener('focus:error', listener)
    },
  },
  settings: {
    load: () => ipcRenderer.invoke('settings:load'),
    save: (key, value) => ipcRenderer.invoke('settings:save', key, value),
    chooseAlarmTone: () => ipcRenderer.invoke('settings:choose-alarm-tone'),
    getAlarmToneData: (id, extension) => ipcRenderer.invoke('settings:get-alarm-tone-data', id, extension),
  },
  search: {
    query: (query, options) => ipcRenderer.invoke('search:query', query, options),
  },
  globalSearch: {
    hide: () => ipcRenderer.invoke('global-search:hide'),
    shortcut: () => ipcRenderer.invoke('global-search:shortcut'),
    theme: () => ipcRenderer.invoke('global-search:theme'),
    execute: payload => ipcRenderer.invoke('global-search:execute', payload),
    onFocusRequested: callback => {
      globalSearchFocusCallback = callback
      if (globalSearchFocusPending) {
        globalSearchFocusPending = false
        callback()
      }
      return () => {
        if (globalSearchFocusCallback === callback) globalSearchFocusCallback = undefined
      }
    },
    onThemeUpdated: callback => {
      const listener = (_event, theme) => callback(theme)
      ipcRenderer.on('global-search:theme-updated', listener)
      return () => ipcRenderer.removeListener('global-search:theme-updated', listener)
    },
    onExecuteRequested: callback => {
      globalSearchExecuteCallback = callback
      while (pendingGlobalSearchExecutes.length) {
        callback(pendingGlobalSearchExecutes.shift())
      }
      return () => {
        if (globalSearchExecuteCallback === callback) globalSearchExecuteCallback = undefined
      }
    },
  },
  sync: {
    state: () => ipcRenderer.invoke('sync:state'),
    activateAccount: accountId => ipcRenderer.invoke('sync:activate-account', accountId),
    logout: () => ipcRenderer.invoke('sync:logout'),
    pending: () => ipcRenderer.invoke('sync:pending'),
    markInFlight: operationIds => ipcRenderer.invoke('sync:mark-in-flight', operationIds),
    retry: (operationId, error, retryAt) => ipcRenderer.invoke('sync:retry', operationId, error, retryAt),
    markSynced: (operationId, serverVersion) => ipcRenderer.invoke('sync:mark-synced', operationId, serverVersion),
    conflicts: () => ipcRenderer.invoke('sync:conflicts'),
    resolveConflict: (id, resolution) => ipcRenderer.invoke('sync:resolve-conflict', id, resolution),
    cursor: () => ipcRenderer.invoke('sync:cursor'),
    setCursor: value => ipcRenderer.invoke('sync:set-cursor', value),
    push: operations => ipcRenderer.invoke('sync:push', operations),
    pull: cursor => ipcRenderer.invoke('sync:pull', cursor),
    registerDevice: device => ipcRenderer.invoke('sync:register-device', device),
    applyRemote: record => ipcRenderer.invoke('sync:apply-remote', record),
    onUpdated: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('sync:updated', listener)
      return () => ipcRenderer.removeListener('sync:updated', listener)
    },
  },
  auth: {
    status: () => ipcRenderer.invoke('auth:status'),
    configure: apiUrl => ipcRenderer.invoke('auth:configure', apiUrl),
    register: (email, password) => ipcRenderer.invoke('auth:register', email, password),
    login: (email, password) => ipcRenderer.invoke('auth:login', email, password),
    logout: () => ipcRenderer.invoke('auth:logout'),
  },
  backups: {
    create: () => ipcRenderer.invoke('backups:create'),
    restore: () => ipcRenderer.invoke('backups:restore'),
    export: kind => ipcRenderer.invoke('backups:export', kind),
    chooseDirectory: () => ipcRenderer.invoke('backups:choose-directory'),
    onError: callback => {
      const listener = (_event, message) => callback(message)
      ipcRenderer.on('backups:error', listener)
      return () => ipcRenderer.removeListener('backups:error', listener)
    },
  },
})