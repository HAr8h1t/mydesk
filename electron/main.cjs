const { app, BrowserWindow, dialog, globalShortcut, ipcMain, Menu, nativeImage, Notification, powerMonitor, safeStorage, screen, shell, Tray } = require('electron')
const { spawn } = require('node:child_process')
const fs = require('node:fs/promises')
const fsConstants = require('node:fs').constants
const { randomUUID } = require('node:crypto')
const path = require('node:path')
const { WellbeingStore, HEARTBEAT_SECONDS } = require('./wellbeing-store.cjs')
const { TaskStore } = require('./task-store.cjs')
const { ReminderStore } = require('./reminder-store.cjs')
const { ReminderScheduler } = require('./reminder-scheduler.cjs')
const { AlarmStore } = require('./alarm-store.cjs')
const { AlarmScheduler } = require('./alarm-scheduler.cjs')
const { NoteStore } = require('./note-store.cjs')
const { FocusStore } = require('./focus-store.cjs')
const { FocusScheduler } = require('./focus-scheduler.cjs')
const { SettingsStore } = require('./settings-store.cjs')
const { SearchService, MAX_QUERY_LENGTH } = require('./search-service.cjs')
const { AlarmToneService } = require('./alarm-tone-service.cjs')
const { registerAlarmToneIpc } = require('./ipc/alarm-tone-ipc.cjs')
const { SyncStore } = require('./sync-store.cjs')
const { AuthService, EncryptedCredentialStore } = require('./auth-service.cjs')
const { BackupScheduler } = require('./backup-scheduler.cjs')
const { isTrustedIpcSender, isTrustedRendererUrl } = require('./ipc-security.cjs')
const { createDatabaseSnapshot, inspectDatabaseBackup, updateAttachmentPaths } = require('./backup-service.cjs')
const { ShortcutManager } = require('./shortcut-manager.cjs')
const { createQuickReminder, isQuickCaptureRequestId } = require('./quick-capture.cjs')

let taskStore
let reminderStore
let reminderScheduler
let alarmStore
let alarmScheduler
let noteStore
let focusStore
let focusScheduler
let settingsStore
let searchService
let alarmToneService
let syncStore
let authService
let backupScheduler
let shortcutManager
let mainWindow
let quickCaptureWindow
let globalSearchWindow
let focusTimerWindow
let focusTimerReady = false
let tray
let databasePath
let wellbeingDatabasePath
let wellbeingStore
let foregroundProcess
let foregroundWindow
let foregroundRestartTimer
let wellbeingInterval
let powerListenersAttached = false
let systemInactive = false
let quickCaptureHideTimer
let quickCaptureBlurTimer
let globalSearchHideTimer
let globalSearchBlurTimer
let focusShieldEnabled = false
let lastTrackedProcess
let focusShieldCandidate
let databaseMaintenance = false
let trackingEnabled = true
let pendingDatabaseOperations = 0
let shutdownHandled = false
const pendingOperationWaiters = []

app.setName('MyDesk')
app.setAppUserModelId('com.mydesk.app')

const hasSingleInstanceLock = app.requestSingleInstanceLock()
if (!hasSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showMainWindow()
  })
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow()
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function toggleMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed() || !mainWindow.isVisible()) {
    showMainWindow()
    return
  }
  mainWindow.hide()
}

function shouldCloseToTray() {
  try {
    return settingsStore?.load().closeToTray !== false
  } catch (error) {
    console.error(`The close-to-tray preference could not be loaded: ${error.message}`)
    return true
  }
}

function sendMainWindowEvent(channel) {
  showMainWindow()
  if (!mainWindow || mainWindow.isDestroyed()) return
  const send = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return
    mainWindow.webContents.send(channel)
  }
  if (mainWindow.webContents.isLoading()) mainWindow.webContents.once('did-finish-load', send)
  else send()
}

function startFocusFromShortcut() {
  if (focusStore?.active()) {
    showFocusTimerWindow()
    return
  }
  sendMainWindowEvent('focus:start-requested')
}

function waitForPendingDatabaseOperations() {
  if (!pendingDatabaseOperations) return Promise.resolve()
  return new Promise(resolve => pendingOperationWaiters.push(resolve))
}

async function openStores() {
  wellbeingStore = new WellbeingStore(wellbeingDatabasePath)
  wellbeingStore.migrateFromLegacyDatabase(databasePath)
  syncStore = new SyncStore(databasePath)
  taskStore = new TaskStore(databasePath)
  reminderStore = new ReminderStore(databasePath)
  alarmStore = new AlarmStore(databasePath)
  noteStore = new NoteStore(databasePath)
  focusStore = new FocusStore(databasePath)
  settingsStore = new SettingsStore(databasePath)
  searchService = new SearchService(databasePath)
  const settings = settingsStore.load()
  focusShieldEnabled = settings.focusShieldEnabled
  trackingEnabled = settings.trackingEnabled
  focusShieldCandidate = undefined
  updateTitleBarTheme(settingsStore.load().theme)
  alarmToneService = new AlarmToneService(path.join(app.getPath('userData'), 'alarm-tones'))
  authService = new AuthService({
    syncStore,
    credentialStore: new EncryptedCredentialStore(
      path.join(app.getPath('userData'), 'auth-session.bin'),
      safeStorage,
    ),
    initialApiUrl: process.env.MYDESK_API_URL || 'http://localhost:3001',
  })
  await authService.initialize()
  reminderScheduler = new ReminderScheduler(
    reminderStore,
    () => BrowserWindow.getAllWindows(),
    () => syncStore.reconcileSnapshot('reminder', reminderStore.list()),
  )
  alarmScheduler = new AlarmScheduler(alarmStore, () => BrowserWindow.getAllWindows())
  focusScheduler = new FocusScheduler(
    focusStore,
    () => BrowserWindow.getAllWindows(),
    () => {
      reconcileSyncType('focus-session')
      reconcileSyncType('task')
      broadcastFocusState()
      broadcastDataChanged(['focus-session', 'task'])
    },
    {
      shouldNotify: () => settingsStore.load().focusNotificationsEnabled,
      onNotificationClick: () => {
        if (focusStore.active() || (focusTimerWindow && !focusTimerWindow.isDestroyed())) showFocusTimerWindow()
        else showMainWindow()
      },
    },
  )
  backupScheduler = new BackupScheduler(
    settingsStore,
    destination => withDatabaseMaintenance(() => createBackupFile(destination)),
    () => BrowserWindow.getAllWindows(),
    path.join(app.getPath('userData'), 'backups'),
  )
  const recoveredSession = focusStore.interruptActive(new Date(), true)
  if (recoveredSession) {
    reconcileSyncType('focus-session')
    reconcileSyncType('task')
    console.warn(`Recovered a focus session after application exit (${recoveredSession.status}).`)
    if (recoveredSession.status === 'interrupted') {
      notifyFocus(
        'Focus session interrupted',
        `MyDesk stopped while you were focusing. ${Math.floor(recoveredSession.durationSeconds / 60)} minutes were recorded.`,
      )
    }
  }
  reconcileLocalData()
}

function startSchedulers() {
  reminderScheduler?.start()
  alarmScheduler?.start()
  focusScheduler?.start()
  backupScheduler?.start()
}

function closeStores() {
  stopWellbeingTracking()
  clearTimeout(quickCaptureHideTimer)
  clearTimeout(quickCaptureBlurTimer)
  clearTimeout(globalSearchHideTimer)
  clearTimeout(globalSearchBlurTimer)
  tray?.destroy()
  tray = undefined
  reminderScheduler?.stop()
  alarmScheduler?.stop()
  focusScheduler?.stop()
  backupScheduler?.stop()
  const stores = [reminderStore, alarmStore, noteStore, focusStore, settingsStore, searchService, taskStore, syncStore]
  reminderStore = undefined
  alarmStore = undefined
  noteStore = undefined
  focusStore = undefined
  settingsStore = undefined
  searchService = undefined
  taskStore = undefined
  syncStore = undefined
  authService = undefined
  reminderScheduler = undefined
  alarmScheduler = undefined
  focusScheduler = undefined
  backupScheduler = undefined
  stores.forEach(store => store?.close())
  wellbeingStore?.close()
  wellbeingStore = undefined
}

function startForegroundWindowHelper() {
  if (process.platform !== 'win32') return
  const script = `
    [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding
    Add-Type -TypeDefinition @'
    using System;
    using System.Text;
    using System.Runtime.InteropServices;
    public static class MyDeskForegroundWindow {
      [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
      [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
      [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
    }
'@
    while ($true) {
      $handle = [MyDeskForegroundWindow]::GetForegroundWindow()
      if ($handle -ne [IntPtr]::Zero) {
        [uint32]$processId = 0
        [void][MyDeskForegroundWindow]::GetWindowThreadProcessId($handle, [ref]$processId)
        $process = Get-Process -Id $processId -ErrorAction SilentlyContinue
        if ($process) {
          $title = New-Object System.Text.StringBuilder 512
          [void][MyDeskForegroundWindow]::GetWindowText($handle, $title, $title.Capacity)
          $windowTitle = $title.ToString().Trim() -replace '[\\x00-\\x1F]', ''
          $appName = if ($process.MainWindowTitle) { $process.MainWindowTitle.Trim() -replace '[\\x00-\\x1F]', '' } else { $windowTitle }
          if (-not $appName) { $appName = $process.ProcessName }
          if (-not $windowTitle) { $windowTitle = $appName }
          [pscustomobject]@{
            processName = "$($process.ProcessName).exe"
            appName = $appName.Substring(0, [Math]::Min(180, $appName.Length))
            windowTitle = $windowTitle.Substring(0, [Math]::Min(240, $windowTitle.Length))
          } | ConvertTo-Json -Compress
        }
      }
      Start-Sleep -Seconds 2
    }
  `
  try {
    foregroundProcess = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    let output = ''
    foregroundProcess.stdout.setEncoding('utf8')
    foregroundProcess.stdout.on('data', chunk => {
      output += chunk
      const lines = output.split(/\r?\n/)
      output = lines.pop() || ''
      for (const line of lines) {
        try {
          const current = JSON.parse(line)
          if (typeof current.processName === 'string' && typeof current.appName === 'string') {
            foregroundWindow = {
              processName: current.processName,
              appName: current.appName,
              windowTitle: typeof current.windowTitle === 'string' ? current.windowTitle : current.appName,
            }
          }
        } catch (error) {
          console.warn('Unable to parse the foreground-window helper response.', error)
        }
      }
    })
    foregroundProcess.on('error', error => {
      console.error('The foreground-window helper could not be started.', error)
    })
    foregroundProcess.on('exit', (code, signal) => {
      foregroundProcess = undefined
      if (trackingEnabled && wellbeingInterval && !app.isQuitting) {
        console.error(`The foreground-window helper exited (${code ?? signal ?? 'unknown'}). Restarting in 5s…`)
        clearTimeout(foregroundRestartTimer)
        foregroundRestartTimer = setTimeout(() => {
          foregroundRestartTimer = undefined
          if (trackingEnabled && wellbeingInterval && !app.isQuitting) startForegroundWindowHelper()
        }, 5000)
      }
    })
  } catch (error) {
    console.error('The foreground-window helper could not be started.', error)
  }
}

function pauseFocusSession(id) {
  if (typeof id !== 'string' || !id || id.length > 120) throw new TypeError('A focus session id is required.')
  const paused = focusStore.pause(id)
  focusScheduler.refresh()
  broadcastFocusState()
  return focusSessionSnapshot(paused)
}

function resumeFocusSession(id) {
  if (typeof id !== 'string' || !id || id.length > 120) throw new TypeError('A focus session id is required.')
  const resumed = focusStore.resume(id)
  focusScheduler.refresh()
  broadcastFocusState()
  return focusSessionSnapshot(resumed)
}

function finishFocusSession(id, cancel) {
  if (typeof id !== 'string' || !id || id.length > 120 || typeof cancel !== 'boolean') {
    throw new TypeError('A focus session id and end choice are required.')
  }
  const finished = focusStore.finish(id, new Date(), cancel)
  reconcileSyncType('focus-session')
  reconcileSyncType('task')
  focusScheduler.refresh()
  if (finished?.status === 'cancelled') {
    notifyFocus('Focus session cancelled', 'The session was cancelled and not counted as completed work.')
  } else if (finished?.status === 'completed') {
    notifyFocus('Focus session complete', finished.taskTitle ? `You focused on ${finished.taskTitle}.` : 'Your focus session is complete.')
  }
  if (finished) broadcastFocusCompleted(finished)
  broadcastFocusState()
  broadcastDataChanged(['focus-session', 'task'])
  return finished
}

function showFocusTimerWindow() {
  if (!focusStore?.active()) {
    if (focusTimerWindow && !focusTimerWindow.isDestroyed() && focusTimerReady) {
      focusTimerWindow.show()
      focusTimerWindow.focus()
    }
    return
  }
  if (!focusTimerWindow || focusTimerWindow.isDestroyed()) {
    const { x, y, width, height } = screen.getPrimaryDisplay().workArea
    focusTimerReady = false
    focusTimerWindow = new BrowserWindow({
      title: 'MyDesk Focus Timer',
      width: 360,
      height: 276,
      x: Math.max(x, x + width - 380),
      y: Math.max(y, y + height - 296),
      frame: false,
      resizable: false,
      show: false,
      alwaysOnTop: settingsStore.load().focusTimerAlwaysOnTop,
      skipTaskbar: true,
      backgroundColor: '#f7f7f4',
      webPreferences: {
        preload: path.join(__dirname, 'focus-timer-preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false,
        webviewTag: false,
        devTools: !app.isPackaged,
      },
    })
    focusTimerWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    focusTimerWindow.webContents.on('will-navigate', (event, url) => {
      if (!isTrustedRendererUrl(url, {
        isPackaged: app.isPackaged,
        devServerUrl: process.env.VITE_DEV_SERVER_URL,
        appPath: app.getAppPath(),
      })) event.preventDefault()
    })
    focusTimerWindow.webContents.on('will-redirect', (event, url) => {
      if (!isTrustedRendererUrl(url, {
        isPackaged: app.isPackaged,
        devServerUrl: process.env.VITE_DEV_SERVER_URL,
        appPath: app.getAppPath(),
      })) event.preventDefault()
    })
    focusTimerWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
      console.error(`MyDesk Focus Timer failed to load (${errorCode}): ${errorDescription} (${validatedURL})`)
    })
    focusTimerWindow.once('ready-to-show', () => {
      focusTimerReady = true
      if (!focusTimerWindow || focusTimerWindow.isDestroyed()) return
      if (focusStore?.active()) {
        focusTimerWindow.show()
        focusTimerWindow.focus()
      }
    })
    focusTimerWindow.on('close', event => {
      if (!app.isQuitting) {
        event.preventDefault()
        focusTimerWindow.hide()
      }
    })
    focusTimerWindow.on('closed', () => {
      focusTimerWindow = null
      focusTimerReady = false
    })

    if (app.isPackaged) {
      focusTimerWindow.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'), {
        query: { 'focus-timer': '1' },
      }).catch(error => console.error(`MyDesk Focus Timer could not load: ${error.message}`))
    } else {
      const url = new URL(process.env.VITE_DEV_SERVER_URL)
      url.searchParams.set('focus-timer', '1')
      focusTimerWindow.loadURL(url.toString()).catch(error => {
        console.error(`MyDesk Focus Timer could not load: ${error.message}`)
      })
    }
    return
  }
  if (focusTimerReady) {
    focusTimerWindow.show()
    focusTimerWindow.focus()
  }
}

function refreshTrayMenu() {
  if (!tray) return
  const active = Boolean(focusStore?.active())
  const items = [
    { label: 'Open MyDesk', click: showMainWindow },
    { label: 'Quick Capture', click: openQuickCaptureWindow },
    { label: 'Global Search', click: openGlobalSearchWindow },
    { label: 'Start Focus Session', enabled: !active, click: startFocusFromShortcut },
  ]
  if (active) items.push({ label: 'Show Focus Timer', click: showFocusTimerWindow })
  items.push(
    { type: 'separator' },
    {
      label: 'Quit Completely',
      click: () => {
        app.isQuitting = true
        app.quit()
      },
    },
  )
  tray.setContextMenu(Menu.buildFromTemplate(items))
}

function handleSystemInactive() {
  systemInactive = true
  lastTrackedProcess = undefined
  focusShieldCandidate = undefined
}

function handleSystemActive() {
  systemInactive = false
  lastTrackedProcess = undefined
  focusShieldCandidate = undefined
}

function attachPowerListeners() {
  if (powerListenersAttached) return
  powerListenersAttached = true
  powerMonitor.on('suspend', handleSystemInactive)
  powerMonitor.on('lock-screen', handleSystemInactive)
  powerMonitor.on('resume', handleSystemActive)
  powerMonitor.on('unlock-screen', handleSystemActive)
}

function detachPowerListeners() {
  if (!powerListenersAttached) return
  powerListenersAttached = false
  powerMonitor.removeListener('suspend', handleSystemInactive)
  powerMonitor.removeListener('lock-screen', handleSystemInactive)
  powerMonitor.removeListener('resume', handleSystemActive)
  powerMonitor.removeListener('unlock-screen', handleSystemActive)
}

function startWellbeingTracking() {
  if (!trackingEnabled || wellbeingInterval) return
  systemInactive = false
  attachPowerListeners()
  startForegroundWindowHelper()
  wellbeingInterval = setInterval(() => {
    if (databaseMaintenance || !wellbeingStore || !foregroundWindow || systemInactive) return
    if (powerMonitor.getSystemIdleTime() > 60) {
      lastTrackedProcess = undefined
      focusShieldCandidate = undefined
      return
    }
    const { processName, appName, windowTitle } = foregroundWindow
    if (!processName || !appName) return
    const now = new Date()
    const todayKey = dateStamp(now)
    const switched = Boolean(lastTrackedProcess && lastTrackedProcess.toLowerCase() !== processName.toLowerCase())
    try {
      wellbeingStore.recordUsage(todayKey, processName, appName, now.toISOString(), now.getHours(), switched, {
        seconds: HEARTBEAT_SECONDS,
        windowTitle: windowTitle || appName,
      })
    } catch (error) {
      console.error('Foreground app usage could not be saved.', error)
      return
    }
    lastTrackedProcess = processName
    updateFocusShield(processName, now)
    BrowserWindow.getAllWindows().forEach(window => {
      if (!window.isDestroyed()) window.webContents.send('wellbeing:updated', { dateKey: todayKey })
    })
  }, HEARTBEAT_SECONDS * 1000)
}

function stopWellbeingTracking() {
  clearInterval(wellbeingInterval)
  wellbeingInterval = undefined
  clearTimeout(foregroundRestartTimer)
  foregroundRestartTimer = undefined
  detachPowerListeners()
  foregroundProcess?.kill()
  foregroundProcess = undefined
  foregroundWindow = undefined
  lastTrackedProcess = undefined
  focusShieldCandidate = undefined
}

function updateFocusShield(processName, now) {
  const session = focusStore?.active()
  const category = wellbeingStore?.categoryFor(processName)
  if (!focusShieldEnabled || session?.mode !== 'focus'
    || !['Browsing', 'Communication', 'Entertainment'].includes(category)) {
    focusShieldCandidate = undefined
    return
  }
  if (focusShieldCandidate?.processName.toLowerCase() !== processName.toLowerCase()) {
    focusShieldCandidate = { processName, startedAt: now.getTime(), notified: false }
    return
  }
  if (focusShieldCandidate.notified || now.getTime() - focusShieldCandidate.startedAt <= 15_000) return
  focusShieldCandidate.notified = true
  const taskName = session.taskTitle || 'your focus session'
  const body = `You're focusing on ${taskName}. Return to deep work?`
  if (Notification.isSupported()) {
    new Notification({ title: 'Focus Shield', body }).show()
  } else if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('focus-shield:alert', { taskName, body })
  }
}

async function createTray() {
  let icon
  try {
    icon = await app.getFileIcon(process.execPath, { size: 'small' })
  } catch (error) {
    console.error('The MyDesk tray icon could not be loaded from the application executable.', error)
  }
  const iconPath = app.isPackaged
    ? path.join(app.getAppPath(), 'dist', 'favicon.svg')
    : path.join(__dirname, '..', 'public', 'favicon.svg')
  if (!icon || icon.isEmpty()) icon = nativeImage.createFromPath(iconPath)
  if (icon.isEmpty()) {
    console.error('The MyDesk tray icon could not be loaded.')
    return
  }
  try {
    tray = new Tray(icon)
  } catch (error) {
    console.error('The MyDesk system tray could not be created.', error)
    return
  }
  tray.setToolTip('MyDesk')
  refreshTrayMenu()
  tray.on('double-click', () => {
    showMainWindow()
  })
}

function reconcileLocalData() {
  for (const entityType of [
    'task',
    'reminder',
    'note',
    'alarm',
    'calendar-event',
    'focus-session',
    'scheduled-focus-block',
  ]) reconcileSyncType(entityType)
}

function reconcileSyncType(entityType) {
  const records = {
    task: () => taskStore.list(),
    reminder: () => reminderStore.list(),
    note: () => noteStore.list().map(note => ({
      ...note,
      history: noteStore.history(note.id),
    })),
    alarm: () => alarmStore.list().alarms,
    'calendar-event': () => settingsStore.load().events,
    'focus-session': () => focusStore.exportAll().filter(session => session.status !== 'active'),
    'scheduled-focus-block': () => focusStore.exportScheduled(),
  }[entityType]
  if (!records) throw new TypeError(`Unsupported sync entity type: ${entityType}`)
  return syncStore.reconcileSnapshot(entityType, records())
}

async function applyRemoteToLocal(remote) {
  const { entityType, recordId, payload, deletedAt } = remote
  const deleting = Boolean(deletedAt)
  if (entityType === 'task') {
    const tasks = taskStore.list().filter(task => task.id !== recordId)
    if (!deleting) {
      const local = taskStore.list().find(task => task.id === recordId)
      tasks.push({ ...payload, attachments: local?.attachments || [] })
    }
    const ids = new Set(tasks.map(task => task.id))
    taskStore.save(tasks.map(task => ({
      ...task,
      dependencies: (task.dependencies || []).filter(id => ids.has(id)),
    })))
  } else if (entityType === 'reminder') {
    const reminders = reminderStore.list().filter(item => item.id !== recordId)
    if (!deleting) reminders.push(payload)
    reminderStore.save(reminders)
    reminderScheduler.refresh()
  } else if (entityType === 'note') {
    if (deleting) await removeStoredAttachments(noteStore.delete(recordId))
    else noteStore.save(payload)
  } else if (entityType === 'alarm') {
    const current = alarmStore.list()
    const alarms = current.alarms.filter(item => item.id !== recordId)
    if (!deleting) alarms.push(payload)
    alarmStore.save(alarms, current.profiles)
    alarmScheduler.refresh()
  } else if (entityType === 'calendar-event') {
    const events = settingsStore.load().events.filter(item => item.id !== recordId)
    if (!deleting) events.push(payload)
    settingsStore.save('calendar-events', events)
  } else if (['focus-session', 'scheduled-focus-block'].includes(entityType)) {
    focusStore.applySyncRecord(entityType, recordId, payload, deletedAt)
    if (entityType === 'focus-session') focusScheduler.refresh()
  } else {
    throw new TypeError(`Unsupported remote sync entity type: ${entityType}`)
  }
}

async function applyRemote(remote) {
  const previous = syncStore.record(remote.entityType, remote.recordId)
  const result = syncStore.applyRemote(remote)
  if (!result.applied) {
    if (result.conflict) {
      syncStore.recordConflict({
        accountId: remote.accountId,
        entityType: remote.entityType,
        recordId: remote.recordId,
        localPayload: result.conflict.local,
        remotePayload: result.conflict.remote,
      })
    }
    return result
  }
  try {
    await applyRemoteToLocal(remote)
  } catch (error) {
    syncStore.restoreRecord(remote.entityType, remote.recordId, previous)
    throw error
  }
  BrowserWindow.getAllWindows().forEach(window => {
    if (!window.isDestroyed()) {
      window.webContents.send('sync:updated', { entityTypes: [remote.entityType], recordId: remote.recordId })
    }
  })
  return result
}

async function withDatabaseMaintenance(operation) {
  if (databaseMaintenance) throw new Error('Another backup or restore operation is already in progress.')
  databaseMaintenance = true
  reminderScheduler?.stop()
  alarmScheduler?.stop()
  focusScheduler?.stop()
  backupScheduler?.stop()
  try {
    await waitForPendingDatabaseOperations()
    return await operation()
  } finally {
    databaseMaintenance = false
    reminderScheduler?.start()
    alarmScheduler?.start()
    focusScheduler?.start()
    backupScheduler?.start()
  }
}

function registerIpcHandler(channel, handler) {
  ipcMain.handle(channel, async (event, ...args) => {
    const securityOptions = {
      isPackaged: app.isPackaged,
      devServerUrl: process.env.VITE_DEV_SERVER_URL,
      appPath: app.getAppPath(),
    }
    const trusted = channel === 'search:query'
      ? [mainWindow, globalSearchWindow].some(window => isTrustedIpcSender(event, window, securityOptions))
      : isTrustedIpcSender(
          event,
          channel.startsWith('quick-capture:')
            ? quickCaptureWindow
            : channel.startsWith('global-search:')
              ? globalSearchWindow
              : channel.startsWith('focus-timer:')
                ? focusTimerWindow
                : mainWindow,
          securityOptions,
        )
    if (!trusted) {
      console.warn(`Rejected ${channel} IPC from an untrusted renderer frame.`)
      throw new Error('IPC request rejected: untrusted renderer frame.')
    }
    if (databaseMaintenance) {
      throw new Error('This operation is temporarily unavailable during a backup or restore.')
    }
    const tracksDatabaseOperation = !channel.startsWith('backups:')
    if (tracksDatabaseOperation) pendingDatabaseOperations += 1
    try {
      return await handler(event, ...args)
    } finally {
      if (tracksDatabaseOperation) {
        pendingDatabaseOperations -= 1
        if (!pendingDatabaseOperations) {
          pendingOperationWaiters.splice(0).forEach(resolve => resolve())
        }
      }
    }
  })
}

function broadcastDataChanged(entityTypes) {
  BrowserWindow.getAllWindows().forEach(window => {
    if (!window.isDestroyed()) window.webContents.send('sync:updated', { entityTypes })
  })
}

function focusSessionSnapshot(session = focusStore?.active()) {
  if (!session) return null
  return {
    id: session.id,
    mode: session.mode,
    taskId: session.taskId,
    taskTitle: session.taskTitle,
    project: session.project,
    category: session.category,
    startedAt: session.startedAt,
    plannedEndAt: session.plannedEndAt,
    targetMinutes: session.targetMinutes,
    status: session.status,
    pausedAt: session.pausedAt,
    pausedRemainingSeconds: session.pausedRemainingSeconds,
    remainingSeconds: session.remainingSeconds,
  }
}

function broadcastFocusState() {
  const active = focusSessionSnapshot()
  BrowserWindow.getAllWindows().forEach(window => {
    if (!window.isDestroyed()) window.webContents.send('focus:updated', active)
  })
  refreshTrayMenu()
}

function broadcastFocusCompleted(session) {
  BrowserWindow.getAllWindows().forEach(window => {
    if (!window.isDestroyed()) window.webContents.send('focus:completed', session)
  })
}

function notifyFocus(title, body) {
  let enabled
  try {
    enabled = settingsStore?.load().focusNotificationsEnabled
  } catch (error) {
    console.error(`Focus notification preferences could not be loaded: ${error.message}`)
    return
  }
  if (!enabled) return
  if (!Notification.isSupported()) {
    console.error(`Desktop notifications are unavailable; ${title.toLowerCase()} was not shown.`)
    return
  }
  try {
    const notification = new Notification({ title, body })
    notification.on('click', () => {
      if (focusStore?.active() || (focusTimerWindow && !focusTimerWindow.isDestroyed())) showFocusTimerWindow()
      else showMainWindow()
    })
    notification.show()
  } catch (error) {
    console.error(`Could not show the focus notification "${title}": ${error.message}`)
  }
}

const attachmentTypes = {
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.md': 'text/markdown',
  '.txt': 'text/plain',
}

function getManagedAttachmentPath(filePath) {
  const directory = path.resolve(app.getPath('userData'), 'note-attachments')
  const resolved = path.resolve(filePath)
  if (path.dirname(resolved) !== directory) {
    throw new TypeError('The requested file is outside MyDesk note storage.')
  }
  return resolved
}

async function removeStoredAttachments(paths) {
  for (const filePath of paths) {
    try {
      await fs.unlink(getManagedAttachmentPath(filePath))
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
}

function getBackupAttachmentDirectory(backupPath) {
  const name = path.basename(backupPath, path.extname(backupPath))
  return path.join(path.dirname(backupPath), `${name}-attachments`)
}

async function pathExists(filePath) {
  try {
    await fs.access(filePath)
    return true
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
}

async function copyNoteAttachments(destinationDirectory) {
  await fs.mkdir(destinationDirectory, { recursive: true })
  const notes = noteStore.list()
  const hasAttachments = notes.some(note => note.attachments.length)
  if (hasAttachments) {
    const managedDirectory = path.join(app.getPath('userData'), 'note-attachments')
    const stats = await fs.lstat(managedDirectory)
    if (!stats.isDirectory()) throw new TypeError('MyDesk note attachments must be stored in a regular directory.')
  }
  for (const note of notes) {
    for (const attachment of note.attachments) {
      const sourcePath = getManagedAttachmentPath(noteStore.attachmentPath(note.id, attachment.id))
      const name = path.win32.basename(sourcePath)
      if (!/^[\w.-]+$/.test(name) || name === '.' || name === '..') {
        throw new TypeError('A note attachment has an invalid stored path.')
      }
      const source = await fs.lstat(sourcePath)
      if (!source.isFile()) throw new TypeError(`Note attachment ${attachment.name} is not a regular file.`)
      await fs.copyFile(sourcePath, path.join(destinationDirectory, name), fsConstants.COPYFILE_EXCL)
    }
  }
}

async function createBackupFile(destinationPath) {
  if (path.resolve(destinationPath) === path.resolve(databasePath)) {
    throw new TypeError('A backup cannot overwrite the active application database.')
  }
  const token = randomUUID()
  const temporaryDatabase = `${destinationPath}.${token}.tmp`
  const attachmentDirectory = getBackupAttachmentDirectory(destinationPath)
  const temporaryAttachments = `${attachmentDirectory}.${token}.tmp`
  const previousDatabase = `${destinationPath}.${token}.previous`
  const previousAttachments = `${attachmentDirectory}.${token}.previous`
  let databaseMoved = false
  let attachmentsMoved = false
  let newDatabaseInstalled = false
  let newAttachmentsInstalled = false

  try {
    await fs.mkdir(path.dirname(destinationPath), { recursive: true })
    createDatabaseSnapshot(databasePath, temporaryDatabase)
    await copyNoteAttachments(temporaryAttachments)
    if (await pathExists(destinationPath)) {
      await fs.rename(destinationPath, previousDatabase)
      databaseMoved = true
    }
    if (await pathExists(attachmentDirectory)) {
      await fs.rename(attachmentDirectory, previousAttachments)
      attachmentsMoved = true
    }
    await fs.rename(temporaryDatabase, destinationPath)
    newDatabaseInstalled = true
    await fs.rename(temporaryAttachments, attachmentDirectory)
    newAttachmentsInstalled = true
  } catch (error) {
    const cleanup = []
    if (newDatabaseInstalled) cleanup.push(() => fs.rm(destinationPath, { force: true }))
    if (newAttachmentsInstalled) cleanup.push(() => fs.rm(attachmentDirectory, { recursive: true, force: true }))
    if (databaseMoved) cleanup.push(() => fs.rename(previousDatabase, destinationPath))
    if (attachmentsMoved) cleanup.push(() => fs.rename(previousAttachments, attachmentDirectory))
    for (const action of cleanup) {
      try {
        await action()
      } catch (cleanupError) {
        console.error('Unable to roll back an incomplete backup replacement.', cleanupError)
      }
    }
    throw error
  } finally {
    await Promise.all([
      fs.rm(temporaryDatabase, { force: true }).catch(error => console.error('Unable to remove a temporary backup database.', error)),
      fs.rm(temporaryAttachments, { recursive: true, force: true }).catch(error => console.error('Unable to remove temporary backup attachments.', error)),
    ])
  }

  if (databaseMoved) await fs.rm(previousDatabase, { force: true }).catch(error => console.error('Unable to remove a superseded backup database.', error))
  if (attachmentsMoved) await fs.rm(previousAttachments, { recursive: true, force: true }).catch(error => console.error('Unable to remove superseded backup attachments.', error))
  return destinationPath
}

async function prepareRestoreFiles(backupPath, token) {
  const attachments = inspectDatabaseBackup(backupPath)
  const sourceAttachments = getBackupAttachmentDirectory(backupPath)
  const temporaryDatabase = path.join(app.getPath('userData'), `mydesk-restore-${token}.sqlite`)
  const temporaryAttachments = path.join(app.getPath('userData'), `mydesk-restore-${token}-attachments`)
  await fs.copyFile(backupPath, temporaryDatabase, fsConstants.COPYFILE_EXCL)
  await fs.mkdir(temporaryAttachments, { recursive: true })
  try {
    if (attachments.length) {
      const directoryStats = await fs.lstat(sourceAttachments)
      if (!directoryStats.isDirectory()) throw new TypeError('The backup attachment folder must be a regular directory.')
    }
    for (const attachment of attachments) {
      const name = path.win32.basename(attachment.filePath)
      if (!/^[\w.-]+$/.test(name) || name === '.' || name === '..') {
        throw new TypeError('The selected backup contains an invalid attachment path.')
      }
      const source = path.join(sourceAttachments, name)
      const stats = await fs.lstat(source)
      if (!stats.isFile()) throw new TypeError(`The backup attachment ${name} is not a regular file.`)
      await fs.copyFile(source, path.join(temporaryAttachments, name), fsConstants.COPYFILE_EXCL)
    }
    updateAttachmentPaths(temporaryDatabase, path.join(app.getPath('userData'), 'note-attachments'))
    inspectDatabaseBackup(temporaryDatabase)
    return { temporaryDatabase, temporaryAttachments }
  } catch (error) {
    await fs.rm(temporaryDatabase, { force: true })
    await fs.rm(temporaryAttachments, { recursive: true, force: true })
    throw error
  }
}

async function restoreBackupFile(backupPath) {
  if (path.resolve(backupPath) === path.resolve(databasePath)) {
    throw new TypeError('The active application database cannot be restored as a backup.')
  }
  return withDatabaseMaintenance(async () => {
    const token = randomUUID()
    const safetyPath = path.join(app.getPath('userData'), 'backups', `mydesk-before-restore-${Date.now()}.sqlite`)
    const staged = await prepareRestoreFiles(backupPath, token)
    let safetyCreated = false
    try {
      await createBackupFile(safetyPath)
      safetyCreated = true
      closeStores()

      const displacedDatabase = `${databasePath}.${token}.previous`
      const attachmentDirectory = path.join(app.getPath('userData'), 'note-attachments')
      const displacedAttachments = `${attachmentDirectory}.${token}.previous`
      let oldDatabaseMoved = false
      let oldAttachmentsMoved = false
      let newDatabaseInstalled = false
      let newAttachmentsInstalled = false
      try {
        await fs.rename(databasePath, displacedDatabase)
        oldDatabaseMoved = true
        if (await pathExists(attachmentDirectory)) {
          await fs.rename(attachmentDirectory, displacedAttachments)
          oldAttachmentsMoved = true
        }
        await fs.rename(staged.temporaryAttachments, attachmentDirectory)
        newAttachmentsInstalled = true
        await fs.rename(staged.temporaryDatabase, databasePath)
        newDatabaseInstalled = true
        await openStores()
      } catch (error) {
        closeStores()
        if (newDatabaseInstalled) await fs.rm(databasePath, { force: true })
        if (newAttachmentsInstalled) await fs.rm(attachmentDirectory, { recursive: true, force: true })
        if (oldDatabaseMoved) await fs.rename(displacedDatabase, databasePath)
        if (oldAttachmentsMoved) await fs.rename(displacedAttachments, attachmentDirectory)
        await openStores()
        throw error
      }
      if (oldDatabaseMoved) await fs.rm(displacedDatabase, { force: true }).catch(error => console.error('Unable to remove the replaced database after restore.', error))
      if (oldAttachmentsMoved) await fs.rm(displacedAttachments, { recursive: true, force: true }).catch(error => console.error('Unable to remove replaced attachments after restore.', error))
      startSchedulers()
      return { restored: true, safetyBackup: path.basename(safetyPath) }
    } catch (error) {
      if (!taskStore) {
        await openStores()
        startSchedulers()
      }
      if (!safetyCreated) {
        console.error('Restore failed before the pre-restore safety backup was completed.')
      }
      throw error
    } finally {
      await fs.rm(staged.temporaryDatabase, { force: true })
      await fs.rm(staged.temporaryAttachments, { recursive: true, force: true })
      if (!wellbeingInterval && wellbeingStore) startWellbeingTracking()
      if (!tray && !app.isQuitting) await createTray()
    }
  })
}

async function exportNotesWithFiles(notes) {
  return Promise.all(notes.map(async note => ({
    ...note,
    history: noteStore.history(note.id),
    attachments: await Promise.all(note.attachments.map(async attachment => {
      const filePath = getManagedAttachmentPath(noteStore.attachmentPath(note.id, attachment.id))
      const stats = await fs.lstat(filePath)
      if (!stats.isFile()) throw new TypeError(`Note attachment ${attachment.name} is not a regular file.`)
      const data = await fs.readFile(filePath)
      return { ...attachment, contentBase64: data.toString('base64') }
    })),
  })))
}

async function getExportData(kind) {
  if (!['all', 'notes', 'tasks', 'calendar'].includes(kind)) {
    throw new TypeError('Choose a supported export type.')
  }
  const events = settingsStore.load().events
  if (kind === 'notes') return { format: 'mydesk-notes', version: 1, notes: await exportNotesWithFiles(noteStore.list()) }
  if (kind === 'tasks') return { format: 'mydesk-tasks', version: 1, tasks: taskStore.list() }
  if (kind === 'calendar') return { format: 'mydesk-calendar', version: 1, events }
  const settings = settingsStore.load()
  delete settings.backupDirectory
  delete settings.events
  delete settings.hasCalendarEvents
  return {
    format: 'mydesk-data-export',
    version: 1,
    exportedAt: new Date().toISOString(),
    tasks: taskStore.list(),
    reminders: reminderStore.list(),
    alarms: { ...alarmStore.list(), history: alarmStore.exportHistory() },
    notes: await exportNotesWithFiles(noteStore.list()),
    events,
    focusSessions: focusStore.exportAll(),
    scheduledFocusBlocks: focusStore.exportScheduled(),
    settings,
  }
}

registerIpcHandler('tasks:list', () => ({
  tasks: taskStore.list(),
  hasImportedLegacyTasks: taskStore.hasImportedLegacyTasks(),
}))
registerIpcHandler('tasks:save', (_event, tasks) => {
  taskStore.save(tasks)
  reminderStore.importLegacyTaskReminders(tasks)
  reconcileSyncType('task')
  reconcileSyncType('reminder')
  reminderScheduler.refresh()
  return reminderStore.list()
})
registerIpcHandler('tasks:history-for-date', (_event, date) => {
  const parsedDate = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? new Date(`${date}T00:00:00.000Z`)
    : null
  if (!parsedDate || !Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
    throw new TypeError('A calendar date is required to search task history.')
  }
  return taskStore.historyForDate(date)
})
registerIpcHandler('reminders:list', () => {
  reminderStore.importLegacyTaskReminders(taskStore.list())
  reconcileSyncType('reminder')
  reminderScheduler.refresh()
  return reminderStore.list()
})
registerIpcHandler('reminders:save', (_event, reminders) => {
  reminderStore.save(reminders)
  reconcileSyncType('reminder')
  reminderScheduler.refresh()
  return reminderStore.list()
})
registerIpcHandler('reminders:complete', (_event, id) => {
  const reminder = reminderStore.complete(id)
  reconcileSyncType('reminder')
  reminderScheduler.refresh()
  return reminder
})
registerIpcHandler('reminders:snooze', (_event, id, minutes) => {
  const reminder = reminderStore.snooze(id, minutes)
  reconcileSyncType('reminder')
  reminderScheduler.refresh()
  return reminder
})
registerIpcHandler('reminders:delete', (_event, id) => {
  const deleted = reminderStore.delete(id)
  reconcileSyncType('reminder')
  reminderScheduler.refresh()
  return deleted
})
registerIpcHandler('alarms:list', () => alarmStore.list())
registerIpcHandler('alarms:save', (_event, alarms, profiles) => {
  const saved = alarmStore.save(alarms, profiles)
  reconcileSyncType('alarm')
  alarmScheduler.refresh()
  return saved
})
registerIpcHandler('alarms:snooze', (_event, id, minutes) => {
  const alarm = alarmStore.snooze(id, minutes)
  reconcileSyncType('alarm')
  alarmScheduler.refresh()
  return alarm
})
registerIpcHandler('alarms:dismiss', (_event, id) => {
  const alarm = alarmStore.dismiss(id)
  reconcileSyncType('alarm')
  alarmScheduler.refresh()
  return alarm
})
registerIpcHandler('alarms:set-enabled', (_event, id, enabled) => {
  const alarm = alarmStore.setEnabled(id, enabled)
  reconcileSyncType('alarm')
  alarmScheduler.refresh()
  return alarm
})
registerIpcHandler('alarms:delete', (_event, id) => {
  const deleted = alarmStore.delete(id)
  reconcileSyncType('alarm')
  alarmScheduler.refresh()
  return deleted
})
registerIpcHandler('notes:list', () => ({
  notes: noteStore.list(),
  hasImportedLegacyNotes: noteStore.hasImportedLegacyNotes(),
}))
registerIpcHandler('notes:save-all', (_event, notes) => {
  const saved = noteStore.saveAll(notes)
  reconcileSyncType('note')
  return saved
})
registerIpcHandler('notes:save', (_event, note) => {
  const saved = noteStore.save(note)
  reconcileSyncType('note')
  return saved
})
registerIpcHandler('notes:search', (_event, query, includeArchived) => noteStore.search(query, Boolean(includeArchived)))
registerIpcHandler('notes:history', (_event, noteId) => noteStore.history(noteId))
registerIpcHandler('notes:delete', async (_event, noteId) => {
  await removeStoredAttachments(noteStore.delete(noteId))
  reconcileSyncType('note')
  return noteStore.list()
})
registerIpcHandler('notes:add-attachments', async (_event, noteId) => {
  if (!noteStore.list().some(note => note.id === noteId)) {
    throw new TypeError('The note for these attachments does not exist.')
  }
  const options = {
    properties: ['openFile', 'multiSelections'],
  }
  const window = BrowserWindow.getFocusedWindow()
  const selection = window
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options)
  if (selection.canceled) return noteStore.attachments(noteId)
  if (selection.filePaths.length > 10) throw new RangeError('Choose no more than 10 files at a time.')

  const directory = path.join(app.getPath('userData'), 'note-attachments')
  await fs.mkdir(directory, { recursive: true })
  const copiedPaths = []
  const attachments = []
  try {
    for (const sourcePath of selection.filePaths) {
      const source = await fs.stat(sourcePath)
      if (source.size > 25 * 1024 * 1024) {
        throw new RangeError(`${path.basename(sourcePath)} is larger than the 25 MB per-file limit.`)
      }
      const id = randomUUID()
      const extension = path.extname(sourcePath).toLowerCase()
      const filePath = path.join(directory, `${id}${extension}`)
      await fs.copyFile(sourcePath, filePath, fsConstants.COPYFILE_EXCL)
      copiedPaths.push(filePath)
      attachments.push({
        id,
        name: path.basename(sourcePath),
        size: source.size,
        type: attachmentTypes[extension] || 'application/octet-stream',
        filePath,
      })
    }
    const saved = noteStore.addAttachments(noteId, attachments)
    reconcileSyncType('note')
    return saved
  } catch (error) {
    await Promise.all(copiedPaths.map(async filePath => {
      try {
        await fs.unlink(filePath)
      } catch (cleanupError) {
        console.error(`Unable to remove incomplete note attachment ${filePath}.`, cleanupError)
      }
    }))
    throw error
  }
})
registerIpcHandler('notes:remove-attachment', async (_event, noteId, attachmentId) => {
  const filePath = noteStore.removeAttachment(noteId, attachmentId)
  if (filePath) await removeStoredAttachments([filePath])
  reconcileSyncType('note')
  return noteStore.list().find(note => note.id === noteId)?.attachments || []
})
registerIpcHandler('notes:open-attachment', async (_event, noteId, attachmentId) => {
  const filePath = noteStore.attachmentPath(noteId, attachmentId)
  if (!filePath) throw new TypeError('The requested note attachment does not exist.')
  const error = await shell.openPath(getManagedAttachmentPath(filePath))
  if (error) throw new Error(`Unable to open attachment: ${error}`)
})
registerIpcHandler('settings:load', () => settingsStore.load())
registerIpcHandler('search:query', (_event, query, options) => {
  if (typeof query !== 'string') throw new TypeError('Search query must be a string.')
  if (query.length > MAX_QUERY_LENGTH) throw new RangeError(`Search query must be at most ${MAX_QUERY_LENGTH} characters.`)
  const safeOptions = {}
  if (options && typeof options === 'object' && !Array.isArray(options)) {
    if (options.limitPerCategory !== undefined) {
      if (!Number.isInteger(options.limitPerCategory) || options.limitPerCategory < 1 || options.limitPerCategory > 20) {
        throw new RangeError('limitPerCategory must be an integer between 1 and 20.')
      }
      safeOptions.limitPerCategory = options.limitPerCategory
    }
  }
  if (!searchService) throw new Error('Search service is not initialized yet.')
  return searchService.search(query, safeOptions)
})
registerIpcHandler('settings:save', async (_event, key, value) => {
  const previousTone = key === 'alarm-tone' ? settingsStore.load().alarmTone : null
  const saved = settingsStore.save(key, value)
  if (key === 'global-shortcuts') {
    const status = shortcutManager.apply(saved)
    BrowserWindow.getAllWindows().forEach(window => {
      if (!window.isDestroyed()) window.webContents.send('app:shortcut-status', status)
    })
  }
  if (key === 'theme') {
    updateTitleBarTheme(value)
    if (focusTimerWindow && !focusTimerWindow.isDestroyed()) {
      focusTimerWindow.webContents.send('focus-timer:theme-updated', value)
    }
    if (globalSearchWindow && !globalSearchWindow.isDestroyed()) {
      globalSearchWindow.webContents.send('global-search:theme-updated', value)
    }
  }
  if (key === 'focus-timer-always-on-top' && focusTimerWindow && !focusTimerWindow.isDestroyed()) {
    focusTimerWindow.setAlwaysOnTop(value)
  }
  if (key === 'close-to-tray' && app.getLoginItemSettings().openAtLogin) {
    app.setLoginItemSettings({ openAtLogin: true, args: value ? ['--hidden'] : [] })
  }
  if (key === 'tracking-enabled') {
    trackingEnabled = value
    if (value) {
      if (!wellbeingInterval && wellbeingStore) startWellbeingTracking()
    } else {
      stopWellbeingTracking()
    }
  }
  if (key === 'focus-shield-enabled') {
    focusShieldEnabled = value
    focusShieldCandidate = undefined
  }
  if (key === 'calendar-events') reconcileSyncType('calendar-event')
  if (['auto-backup-enabled', 'backup-directory'].includes(key)) backupScheduler.refresh()
  if (previousTone?.type === 'custom' && value?.type === 'built-in') {
    alarmToneService.remove(previousTone.id, previousTone.extension).catch(error => {
      console.error('Unable to remove the replaced alarm ringtone.', error)
    })
  }
  return saved
})
registerIpcHandler('app:login-item-settings', () => ({
  openAtLogin: app.getLoginItemSettings().openAtLogin,
}))
registerIpcHandler('app:shortcut-status', () => shortcutManager?.getStatus() || {})
registerIpcHandler('app:set-login-item-settings', (_event, openAtLogin) => {
  if (typeof openAtLogin !== 'boolean') throw new TypeError('Login startup must be enabled or disabled.')
  app.setLoginItemSettings({ openAtLogin, args: openAtLogin && shouldCloseToTray() ? ['--hidden'] : [] })
  return { openAtLogin: app.getLoginItemSettings().openAtLogin }
})
registerIpcHandler('window:minimize', () => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize()
})
registerIpcHandler('window:toggle-maximize', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return { maximized: false }
  if (mainWindow.isMaximized()) mainWindow.unmaximize()
  else mainWindow.maximize()
  return { maximized: mainWindow.isMaximized() }
})
registerIpcHandler('window:is-maximized', () => ({
  maximized: Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isMaximized()),
}))
registerIpcHandler('window:hide-to-tray', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return
  if (tray && shouldCloseToTray()) mainWindow.hide()
  else mainWindow.close()
})
registerIpcHandler('wellbeing:summary', (_event, dateKey) => {
  return wellbeingStore.summary(dateKey)
})
registerIpcHandler('wellbeing:range', (_event, startKey, endKey) => {
  return wellbeingStore.range(startKey, endKey)
})
registerIpcHandler('wellbeing:history', (_event, startKey, endKey) => {
  return wellbeingStore.history(startKey, endKey)
})
registerIpcHandler('wellbeing:delete-date', (_event, dateKey) => {
  wellbeingStore.deleteDate(dateKey)
  return wellbeingStore.history(dateKey, dateKey)
})
registerIpcHandler('wellbeing:delete-range', (_event, startKey, endKey) => {
  wellbeingStore.deleteRange(startKey, endKey)
  return wellbeingStore.history(startKey, endKey)
})
registerIpcHandler('wellbeing:set-app-category', (_event, processName, category) => {
  wellbeingStore.setAppCategory(processName, category)
  const todayKey = dateStamp(new Date())
  BrowserWindow.getAllWindows().forEach(window => {
    if (!window.isDestroyed()) window.webContents.send('wellbeing:updated', { dateKey: todayKey })
  })
  return true
})
registerIpcHandler('wellbeing:get-limits', () => {
  return wellbeingStore.getAppLimits()
})
registerIpcHandler('wellbeing:set-app-limit', (_event, processName, limitMinutes) => {
  const result = wellbeingStore.setAppLimit(processName, limitMinutes)
  const todayKey = dateStamp(new Date())
  BrowserWindow.getAllWindows().forEach(window => {
    if (!window.isDestroyed()) window.webContents.send('wellbeing:updated', { dateKey: todayKey })
  })
  return result
})
registerIpcHandler('quick-capture:submit', async (_event, rawText) => {
    if (!rawText || typeof rawText !== 'object' || Array.isArray(rawText)
      || !isQuickCaptureRequestId(rawText.requestId)
      || Object.keys(rawText).some(key => !['requestId', 'text'].includes(key))) {
      throw new TypeError('Quick capture requires a valid request id and text.')
    }
    if (typeof rawText.text !== 'string') throw new TypeError('Quick capture text must be a string.')
    if (rawText.text.length > 500) {
      throw new TypeError('Quick capture must be no more than 500 characters.')
    }
    const text = rawText.text.trim()
    if (!text) return { ok: false, message: 'Enter a task, note, or focus command.' }
    const now = new Date()
    const timestamp = now.toISOString()
    const requestId = rawText.requestId
    const noteCommand = text.match(/^\/note(?:\s+([\s\S]+))?$/i)
    const focusCommand = text.match(/^\/focus(?:\s+([\s\S]*))?$/i)

    if (noteCommand) {
      const body = (noteCommand[1] || '').trim()
      if (!body) return { ok: false, message: 'Add text after /note.' }
      if (noteStore.list().some(note => note.id === requestId)) {
        return { ok: true, message: 'This capture was already saved.' }
      }
      noteStore.save({
        id: requestId,
        title: 'Quick note',
        body: `${now.toLocaleString()}\n\n${body}`,
        category: 'Quick capture',
        createdAt: timestamp,
        updatedAt: timestamp,
        dailyDate: dateStamp(now),
      })
      reconcileSyncType('note')
      broadcastDataChanged(['note'])
      return { ok: true, message: 'Quick note saved.' }
    }

    if (/^\/reminder(?:\s|$)/i.test(text)) {
      const { ok, reminder, message } = createQuickReminder(text, requestId, now)
      if (!ok) return { ok: false, message }
      if (reminderStore.list().some(item => item.id === reminder.id)) {
        return { ok: true, message: 'This capture was already saved.' }
      }
      reminderStore.save([...reminderStore.list(), reminder])
      reconcileSyncType('reminder')
      reminderScheduler.refresh()
      broadcastDataChanged(['reminder'])
      return { ok: true, message }
    }

    if (focusCommand) {
      const focusArguments = (focusCommand[1] || '').trim()
      const firstSpace = focusArguments.search(/\s/)
      const durationToken = firstSpace < 0 ? focusArguments : focusArguments.slice(0, firstSpace)
      if (durationToken && !/^\d+$/.test(durationToken)) {
        return { ok: false, message: 'Use /focus <minutes> [task name].' }
      }
      const targetMinutes = durationToken ? Number(durationToken) : 25
      if (!Number.isInteger(targetMinutes) || targetMinutes < 1 || targetMinutes > 240) {
        return { ok: false, message: 'Focus duration must be between 1 and 240 minutes.' }
      }
      const taskTitle = firstSpace < 0 ? '' : focusArguments.slice(firstSpace + 1).trim()
      if (focusStore.exportAll().some(session => session.id === requestId)) {
        return { ok: true, message: 'This focus capture was already started.' }
      }
      const task = taskTitle
        ? taskStore.list().find(item => item.title.toLowerCase() === taskTitle.toLowerCase())
        : null
      const started = focusStore.start({
        id: requestId,
        mode: 'focus',
        targetMinutes,
        taskId: task?.id || '',
        taskTitle: task?.title || taskTitle,
        project: task?.project || '',
        category: task?.category || 'Deep Work',
      }, now)
      reconcileSyncType('focus-session')
      focusScheduler.refresh()
      showFocusTimerWindow()
      notifyFocus('Focus session started', `Your ${targetMinutes}-minute session is underway.`)
      broadcastFocusState()
      broadcastDataChanged(['focus-session'])
      return { ok: true, message: `Started ${targetMinutes} minutes of focus.` }
    }

    if (text.startsWith('/')) {
      return { ok: false, message: 'Use /focus <minutes> [task name], /note <text>, /reminder <time> [title], or enter a task title.' }
    }
    if (text.length > 240) return { ok: false, message: 'Task titles must be no more than 240 characters.' }
    if (taskStore.list().some(task => task.id === requestId)) {
      return { ok: true, message: 'This capture was already saved.' }
    }
    const task = {
      id: requestId,
      title: text,
      done: false,
      status: 'pending',
      startDate: dateStamp(now),
      startTime: '',
      dueDate: '',
      originalDueDate: '',
      priority: 'Medium',
      category: 'Personal',
      tags: [],
      subtasks: [],
      dependencies: [],
      repeat: 'none',
      estimatedMinutes: '',
      actualMinutes: 0,
      project: '',
      goal: '',
      eventId: '',
      reminderAt: '',
      notes: '',
      attachments: [],
      history: [{ id: randomUUID(), at: timestamp, action: 'Task created', fromDate: '', toDate: '' }],
      createdAt: timestamp,
      completedAt: '',
    }
    taskStore.save([...taskStore.list(), task])
    reconcileSyncType('task')
    reconcileSyncType('reminder')
    reminderScheduler.refresh()
    broadcastDataChanged(['task'])
    return { ok: true, message: 'Task added for today.' }
  })
  registerIpcHandler('quick-capture:shortcut', () => settingsStore.load().globalShortcuts.quickCapture)
  registerIpcHandler('quick-capture:hide', () => {
    hideQuickCaptureWindow()
    return true
  })
function sanitizeSearchExecutePayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Invalid global search action payload.')
  }
  if (payload.kind === 'command') {
    if (typeof payload.commandId !== 'string' || !payload.commandId.trim() || payload.commandId.length > 80) {
      throw new TypeError('A valid command id is required.')
    }
    const safeParams = {}
    if (payload.params && typeof payload.params === 'object' && !Array.isArray(payload.params)) {
      for (const [key, value] of Object.entries(payload.params)) {
        if (!/^[a-zA-Z0-9_]{1,40}$/.test(key)) continue
        if (typeof value === 'string') safeParams[key] = value.slice(0, 500)
        else if (typeof value === 'number' && Number.isFinite(value)) safeParams[key] = value
      }
    }
    return { kind: 'command', commandId: payload.commandId.trim(), params: safeParams }
  }
  if (payload.kind === 'result') {
    const action = payload.action
    const allowedTypes = new Set(['open-task', 'open-note', 'open-timeline', 'navigate'])
    if (!action || typeof action !== 'object' || Array.isArray(action) || !allowedTypes.has(action.type)) {
      throw new TypeError('A valid search result action is required.')
    }
    const safeAction = { type: action.type }
    for (const field of ['id', 'query', 'date', 'view']) {
      if (typeof action[field] === 'string') safeAction[field] = action[field].slice(0, 240)
    }
    return { kind: 'result', action: safeAction }
  }
  throw new TypeError('Unsupported global search execution kind.')
}
registerIpcHandler('global-search:shortcut', () => settingsStore.load().globalShortcuts.globalSearch)
registerIpcHandler('global-search:theme', () => settingsStore.load().theme)
registerIpcHandler('global-search:hide', () => {
  hideGlobalSearchWindow()
  return true
})
registerIpcHandler('global-search:execute', (_event, payload) => {
  const safePayload = sanitizeSearchExecutePayload(payload)
  if (globalSearchWindow && !globalSearchWindow.isDestroyed()) {
    clearTimeout(globalSearchHideTimer)
    clearTimeout(globalSearchBlurTimer)
    globalSearchWindow.hide()
    globalSearchWindow.setOpacity(1)
  }
  showMainWindow()
  if (!mainWindow || mainWindow.isDestroyed()) return false
  const deliver = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return
    mainWindow.webContents.send('global-search:execute', safePayload)
  }
  if (mainWindow.webContents.isLoading()) mainWindow.webContents.once('did-finish-load', deliver)
  else deliver()
  return true
})
registerAlarmToneIpc({
  registerIpcHandler,
  dialog,
  BrowserWindow,
  getSettingsStore: () => settingsStore,
  getAlarmToneService: () => alarmToneService,
})
registerIpcHandler('focus:active', () => focusSessionSnapshot())
registerIpcHandler('focus:scheduled', () => focusStore.scheduled())
registerIpcHandler('focus:save-scheduled', (_event, block) => {
  const saved = focusStore.saveScheduled(block)
  reconcileSyncType('scheduled-focus-block')
  return saved
})
registerIpcHandler('focus:delete-scheduled', (_event, id) => {
  const deleted = focusStore.deleteScheduled(id)
  reconcileSyncType('scheduled-focus-block')
  return deleted
})
registerIpcHandler('focus:start', (_event, session) => {
  const started = focusStore.start(session)
  reconcileSyncType('focus-session')
  focusScheduler.refresh()
  showFocusTimerWindow()
  notifyFocus(
    started.mode === 'break' ? 'Break started' : 'Focus session started',
    started.taskTitle || `Your ${started.targetMinutes}-minute session is underway.`,
  )
  broadcastFocusState()
  return started
})
registerIpcHandler('focus:finish', (_event, id, discard) => {
  return finishFocusSession(id, discard)
})
registerIpcHandler('focus:pause', (_event, id) => {
  return pauseFocusSession(id)
})
registerIpcHandler('focus:resume', (_event, id) => {
  return resumeFocusSession(id)
})
registerIpcHandler('focus:show-timer', () => {
  if (!focusStore.active()) return false
  showFocusTimerWindow()
  return true
})
registerIpcHandler('focus-timer:state', () => ({
  session: focusSessionSnapshot(),
  theme: settingsStore.load().theme,
}))
registerIpcHandler('focus-timer:pause', (_event, id) => pauseFocusSession(id))
registerIpcHandler('focus-timer:resume', (_event, id) => resumeFocusSession(id))
registerIpcHandler('focus-timer:finish', (_event, id, cancel) => finishFocusSession(id, cancel))
registerIpcHandler('focus-timer:hide', () => {
  if (focusTimerWindow && !focusTimerWindow.isDestroyed()) focusTimerWindow.hide()
  return true
})
registerIpcHandler('focus:record-manual', (_event, session) => {
  const saved = focusStore.recordManual(session)
  reconcileSyncType('focus-session')
  reconcileSyncType('task')
  return saved
})
registerIpcHandler('focus:history', (_event, startAt, endAt) => focusStore.historyForRange(startAt, endAt))
registerIpcHandler('focus:summary', (_event, startAt, endAt) => focusStore.summaryForRange(startAt, endAt))
registerIpcHandler('sync:state', () => syncStore.state())
registerIpcHandler('sync:activate-account', (_event, accountId) => syncStore.setActiveAccount(accountId))
registerIpcHandler('sync:logout', () => syncStore.clearActiveAccount())
registerIpcHandler('sync:pending', () => syncStore.pending())
registerIpcHandler('sync:mark-in-flight', (_event, operationIds) => {
  if (!Array.isArray(operationIds) || operationIds.length > 500
    || operationIds.some(id => typeof id !== 'string' || !id)) {
    throw new TypeError('A valid sync operation list is required.')
  }
  syncStore.markInFlight(operationIds)
  return syncStore.state()
})
registerIpcHandler('sync:retry', (_event, operationId, error, retryAt) => {
  if (typeof operationId !== 'string' || !operationId || typeof error !== 'string'
    || !Number.isFinite(Date.parse(retryAt))) {
    throw new TypeError('Valid sync retry details are required.')
  }
  syncStore.markRetry(operationId, error, retryAt)
  return syncStore.state()
})
registerIpcHandler('sync:mark-synced', (_event, operationId, serverVersion) => {
  if (typeof operationId !== 'string' || !operationId || !Number.isInteger(serverVersion) || serverVersion < 1) {
    throw new TypeError('Valid sync acknowledgement details are required.')
  }
  return syncStore.markSynced(operationId, serverVersion)
})
registerIpcHandler('sync:conflicts', () => syncStore.conflicts())
registerIpcHandler('sync:cursor', () => syncStore.cursor())
registerIpcHandler('sync:set-cursor', (_event, value) => syncStore.setCursor(value))
registerIpcHandler('sync:push', (_event, operations) => {
  if (!Array.isArray(operations) || operations.length > 100) {
    throw new TypeError('Provide no more than 100 sync operations.')
  }
  return authService.push(operations)
})
registerIpcHandler('sync:pull', (_event, cursor) => authService.pull(cursor))
registerIpcHandler('sync:register-device', (_event, device) => authService.registerDevice(device))
registerIpcHandler('sync:apply-remote', (_event, remote) => applyRemote(remote))
registerIpcHandler('sync:resolve-conflict', async (_event, id, resolution) => {
  if (resolution === 'keep-remote') {
    const conflict = syncStore.conflicts().find(item => item.id === id)
    if (!conflict) return false
    await applyRemoteToLocal(conflict.remotePayload)
  }
  const resolved = syncStore.resolveConflict(id, resolution)
  if (resolved) {
    BrowserWindow.getAllWindows().forEach(window => {
      if (!window.isDestroyed()) window.webContents.send('sync:updated', { conflictsChanged: true })
    })
  }
  return resolved
})
registerIpcHandler('auth:status', () => authService.status())
registerIpcHandler('auth:configure', (_event, apiUrl) => authService.configure(apiUrl))
registerIpcHandler('auth:register', (_event, email, password) => authService.register(email, password))
registerIpcHandler('auth:login', (_event, email, password) => authService.login(email, password))
registerIpcHandler('auth:logout', () => authService.logout())
registerIpcHandler('backups:create', async () => {
  const suggested = `mydesk-backup-${dateStamp()}.sqlite`
  const options = {
    defaultPath: path.join(app.getPath('documents'), suggested),
    filters: [{ name: 'SQLite backup', extensions: ['sqlite', 'db'] }],
  }
  const window = BrowserWindow.getFocusedWindow()
  const selection = window
    ? await dialog.showSaveDialog(window, options)
    : await dialog.showSaveDialog(options)
  if (selection.canceled || !selection.filePath) return { canceled: true }
  await withDatabaseMaintenance(() => createBackupFile(selection.filePath))
  return { canceled: false, filePath: selection.filePath }
})
registerIpcHandler('backups:restore', async () => {
  const options = {
    properties: ['openFile'],
    filters: [{ name: 'SQLite backup', extensions: ['sqlite', 'db'] }],
  }
  const window = BrowserWindow.getFocusedWindow()
  const selection = window
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options)
  if (selection.canceled || !selection.filePaths[0]) return { canceled: true }
  return restoreBackupFile(selection.filePaths[0])
})
registerIpcHandler('backups:export', async (_event, kind) => {
  const data = await withDatabaseMaintenance(() => getExportData(kind))
  const names = {
    all: 'mydesk-data-export',
    notes: 'mydesk-notes',
    tasks: 'mydesk-tasks',
    calendar: 'mydesk-calendar',
  }
  const options = {
    defaultPath: path.join(app.getPath('documents'), `${names[kind] || 'mydesk-export'}.json`),
    filters: [{ name: 'JSON export', extensions: ['json'] }],
  }
  const window = BrowserWindow.getFocusedWindow()
  const selection = window
    ? await dialog.showSaveDialog(window, options)
    : await dialog.showSaveDialog(options)
  if (selection.canceled || !selection.filePath) return { canceled: true }
  if (path.resolve(selection.filePath) === path.resolve(databasePath)) {
    throw new TypeError('An export cannot overwrite the active application database.')
  }
  const temporaryPath = `${selection.filePath}.${randomUUID()}.tmp`
  try {
    await fs.writeFile(temporaryPath, `${JSON.stringify(data, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' })
    await fs.rename(temporaryPath, selection.filePath)
  } catch (error) {
    await fs.rm(temporaryPath, { force: true }).catch(cleanupError => {
      console.error('Unable to remove a partial JSON export.', cleanupError)
    })
    throw error
  }
  return { canceled: false, filePath: selection.filePath }
})
registerIpcHandler('backups:choose-directory', async () => {
  const options = { properties: ['openDirectory', 'createDirectory'] }
  const window = BrowserWindow.getFocusedWindow()
  const selection = window
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options)
  return selection.canceled ? '' : selection.filePaths[0]
})
function dateStamp(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const themeBackgroundColors = {
  warm: '#f7f7f4',
  calm: '#f4f3ef',
  dark: '#181e1f',
  ocean: '#eef5f7',
  forest: '#f0f4ed',
}

function updateTitleBarTheme(theme, window = mainWindow) {
  if (!window || window.isDestroyed()) return
  const bg = themeBackgroundColors[theme] || themeBackgroundColors.warm
  if (typeof window.setBackgroundColor === 'function') {
    window.setBackgroundColor(bg)
  }
}

function hideQuickCaptureWindow() {
  if (!quickCaptureWindow || quickCaptureWindow.isDestroyed() || !quickCaptureWindow.isVisible()) return
  clearTimeout(quickCaptureHideTimer)
  clearTimeout(quickCaptureBlurTimer)
  quickCaptureWindow.setOpacity(0)
  quickCaptureHideTimer = setTimeout(() => {
    if (!quickCaptureWindow || quickCaptureWindow.isDestroyed()) return
    quickCaptureWindow.hide()
    quickCaptureWindow.setOpacity(1)
  }, 140)
}

function showQuickCaptureWindow() {
  if (!quickCaptureWindow || quickCaptureWindow.isDestroyed()) {
    const { x, y, width } = screen.getPrimaryDisplay().workArea
    quickCaptureWindow = new BrowserWindow({
      width: 560,
      height: 220,
      x: Math.round(x + (width - 560) / 2),
      y: y + 72,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      resizable: false,
      show: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false,
        webviewTag: false,
        devTools: !app.isPackaged,
      },
    })
    quickCaptureWindow.setAlwaysOnTop(true)
    quickCaptureWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    quickCaptureWindow.webContents.on('will-navigate', (event, url) => {
      if (!isTrustedRendererUrl(url, {
        isPackaged: app.isPackaged,
        devServerUrl: process.env.VITE_DEV_SERVER_URL,
        appPath: app.getAppPath(),
      })) event.preventDefault()
    })
    quickCaptureWindow.webContents.on('will-redirect', (event, url) => {
      if (!isTrustedRendererUrl(url, {
        isPackaged: app.isPackaged,
        devServerUrl: process.env.VITE_DEV_SERVER_URL,
        appPath: app.getAppPath(),
      })) event.preventDefault()
    })
    quickCaptureWindow.once('ready-to-show', () => {
      if (!quickCaptureWindow || quickCaptureWindow.isDestroyed()) return
      quickCaptureWindow.setOpacity(1)
      quickCaptureWindow.show()
      quickCaptureWindow.focus()
    })
    quickCaptureWindow.on('blur', () => {
      clearTimeout(quickCaptureBlurTimer)
      quickCaptureBlurTimer = setTimeout(hideQuickCaptureWindow, 100)
    })
    quickCaptureWindow.on('closed', () => {
      clearTimeout(quickCaptureHideTimer)
      clearTimeout(quickCaptureBlurTimer)
      clearTimeout(quickCaptureBlurTimer)
      quickCaptureWindow = null
    })

    if (app.isPackaged) {
      quickCaptureWindow.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'), {
        query: { 'quick-capture': '1' },
      })
    } else {
      const url = new URL(process.env.VITE_DEV_SERVER_URL)
      url.searchParams.set('quick-capture', '1')
      quickCaptureWindow.loadURL(url.toString())
    }
    return
  }

  clearTimeout(quickCaptureHideTimer)
  quickCaptureWindow.setOpacity(1)
  if (quickCaptureWindow.isVisible()) {
    hideQuickCaptureWindow()
    return
  }
  quickCaptureWindow.show()
  quickCaptureWindow.focus()
  quickCaptureWindow.webContents.send('quick-capture:focus')
}

function openQuickCaptureWindow() {
  if (!quickCaptureWindow || quickCaptureWindow.isDestroyed()) {
    showQuickCaptureWindow()
    return
  }
  clearTimeout(quickCaptureHideTimer)
  clearTimeout(quickCaptureBlurTimer)
  quickCaptureWindow.setOpacity(1)
  quickCaptureWindow.show()
  quickCaptureWindow.focus()
  quickCaptureWindow.webContents.send('quick-capture:focus')
}

function hideGlobalSearchWindow() {
  if (!globalSearchWindow || globalSearchWindow.isDestroyed() || !globalSearchWindow.isVisible()) return
  clearTimeout(globalSearchHideTimer)
  clearTimeout(globalSearchBlurTimer)
  globalSearchWindow.setOpacity(0)
  globalSearchHideTimer = setTimeout(() => {
    if (!globalSearchWindow || globalSearchWindow.isDestroyed()) return
    globalSearchWindow.hide()
    globalSearchWindow.setOpacity(1)
  }, 120)
}

function showGlobalSearchWindow() {
  if (!globalSearchWindow || globalSearchWindow.isDestroyed()) {
    const { x, y, width, height } = screen.getPrimaryDisplay().workArea
    const winWidth = Math.min(860, Math.max(460, width - 48))
    const winHeight = Math.min(560, Math.max(380, height - 100))
    globalSearchWindow = new BrowserWindow({
      title: 'MyDesk Search',
      width: winWidth,
      height: winHeight,
      x: Math.round(x + (width - winWidth) / 2),
      y: Math.round(y + Math.min(72, Math.max(24, (height - winHeight) / 4))),
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      resizable: false,
      show: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false,
        webviewTag: false,
        devTools: !app.isPackaged,
      },
    })
    globalSearchWindow.setAlwaysOnTop(true)
    globalSearchWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    globalSearchWindow.webContents.on('will-navigate', (event, url) => {
      if (!isTrustedRendererUrl(url, {
        isPackaged: app.isPackaged,
        devServerUrl: process.env.VITE_DEV_SERVER_URL,
        appPath: app.getAppPath(),
      })) event.preventDefault()
    })
    globalSearchWindow.webContents.on('will-redirect', (event, url) => {
      if (!isTrustedRendererUrl(url, {
        isPackaged: app.isPackaged,
        devServerUrl: process.env.VITE_DEV_SERVER_URL,
        appPath: app.getAppPath(),
      })) event.preventDefault()
    })
    globalSearchWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
      console.error(`MyDesk Global Search window failed to load (${errorCode}): ${errorDescription} (${validatedURL})`)
    })
    globalSearchWindow.once('ready-to-show', () => {
      if (!globalSearchWindow || globalSearchWindow.isDestroyed()) return
      globalSearchWindow.setOpacity(1)
      globalSearchWindow.show()
      globalSearchWindow.focus()
      globalSearchWindow.webContents.send('global-search:focus')
    })
    globalSearchWindow.on('blur', () => {
      clearTimeout(globalSearchBlurTimer)
      globalSearchBlurTimer = setTimeout(hideGlobalSearchWindow, 110)
    })
    globalSearchWindow.on('closed', () => {
      clearTimeout(globalSearchHideTimer)
      clearTimeout(globalSearchBlurTimer)
      globalSearchWindow = null
    })

    if (app.isPackaged) {
      globalSearchWindow.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'), {
        query: { 'global-search': '1' },
      }).catch(error => console.error(`MyDesk Global Search could not load: ${error.message}`))
    } else {
      const url = new URL(process.env.VITE_DEV_SERVER_URL)
      url.searchParams.set('global-search', '1')
      globalSearchWindow.loadURL(url.toString()).catch(error => {
        console.error(`MyDesk Global Search could not load: ${error.message}`)
      })
    }
    return
  }

  clearTimeout(globalSearchHideTimer)
  clearTimeout(globalSearchBlurTimer)
  globalSearchWindow.setOpacity(1)
  if (globalSearchWindow.isVisible()) {
    hideGlobalSearchWindow()
    return
  }
  globalSearchWindow.show()
  globalSearchWindow.focus()
  globalSearchWindow.webContents.send('global-search:focus')
}

function openGlobalSearchWindow() {
  if (!globalSearchWindow || globalSearchWindow.isDestroyed()) {
    showGlobalSearchWindow()
    return
  }
  clearTimeout(globalSearchHideTimer)
  clearTimeout(globalSearchBlurTimer)
  globalSearchWindow.setOpacity(1)
  globalSearchWindow.show()
  globalSearchWindow.focus()
  globalSearchWindow.webContents.send('global-search:focus')
}

function createWindow() {
  mainWindow = new BrowserWindow({
    title: 'MyDesk',
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    show: false,
    frame: false,
    titleBarStyle: 'hidden',
    hasShadow: true,
    backgroundColor: themeBackgroundColors[settingsStore?.load().theme] || themeBackgroundColors.warm,

    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      devTools: !app.isPackaged,
    }
  })
  updateTitleBarTheme(settingsStore?.load().theme || 'warm', mainWindow)

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isTrustedRendererUrl(url, {
      isPackaged: app.isPackaged,
      devServerUrl: process.env.VITE_DEV_SERVER_URL,
      appPath: app.getAppPath(),
    })) {
      event.preventDefault()
    }
  })
  mainWindow.webContents.on('will-redirect', (event, url) => {
    if (!isTrustedRendererUrl(url, {
      isPackaged: app.isPackaged,
      devServerUrl: process.env.VITE_DEV_SERVER_URL,
      appPath: app.getAppPath(),
    })) {
      event.preventDefault()
    }
  })

  mainWindow.once('ready-to-show', () => {
    if (!process.argv.includes('--hidden')) {
      mainWindow.show()
      mainWindow.focus()
    }
  })
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error(`MyDesk renderer failed to load (${errorCode}): ${errorDescription} (${validatedURL})`)
    if (app.isPackaged && errorCode !== -3) {
      dialog.showErrorBox('MyDesk could not load', `The interface failed to load (${errorCode}): ${errorDescription}\n\n${validatedURL}`)
    }
  })
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('MyDesk renderer process exited unexpectedly:', details)
    if (app.isPackaged && !app.isQuitting && details.reason !== 'clean-exit') {
      dialog.showErrorBox('MyDesk stopped unexpectedly', `The interface process stopped (${details.reason}). Please restart MyDesk.`)
    }
  })
  mainWindow.on('close', event => {
    if (app.isQuitting) return
    if (tray && shouldCloseToTray()) {
      event.preventDefault()
      mainWindow.hide()
      return
    }
    app.isQuitting = true
    app.quit()
  })
  mainWindow.on('maximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:maximized-changed', true)
    }
  })
  mainWindow.on('unmaximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:maximized-changed', false)
    }
  })
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  if (app.isPackaged) {
    mainWindow.loadFile(
      path.join(app.getAppPath(), 'dist', 'index.html')
    ).catch(error => {
      console.error(`MyDesk could not load dist/index.html: ${error.message}`)
      dialog.showErrorBox('MyDesk could not load', error.message || 'Unable to load the application interface.')
    })
  } else {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL).catch(error => {
      console.error(`MyDesk could not load dev server URL: ${error.message}`)
    })
  }
}

app.whenReady().then(async () => {
  if (!hasSingleInstanceLock) return
  try {
    Menu.setApplicationMenu(null)
    databasePath = path.join(app.getPath('userData'), 'mydesk.sqlite')
    wellbeingDatabasePath = path.join(app.getPath('userData'), 'wellbeing.db')
    await openStores()
    if (process.platform === 'win32' && app.isPackaged && !settingsStore.load().autoStartInitialized) {
      app.setLoginItemSettings({ openAtLogin: true, args: ['--hidden'] })
      settingsStore.save('auto-start-initialized', true)
    }
    startSchedulers()
    await createTray()
    startWellbeingTracking()
    createWindow()
    shortcutManager = new ShortcutManager(globalShortcut, {
      quickCapture: showQuickCaptureWindow,
      globalSearch: showGlobalSearchWindow,
      startFocus: startFocusFromShortcut,
      toggleMainWindow,
    })
    const shortcutStatus = shortcutManager.apply(settingsStore.load().globalShortcuts)
    if (Object.values(shortcutStatus).some(status => !status.registered)) {
      console.warn('One or more MyDesk keyboard shortcuts could not be registered:', shortcutStatus)
    }
  } catch (error) {
    const message = error?.stack || error?.message || String(error)
    console.error('MyDesk failed to start:', message)
    try {
      const userDataDir = app.getPath('userData')
      await fs.mkdir(userDataDir, { recursive: true })
      await fs.writeFile(path.join(userDataDir, 'startup-error.log'), `[${new Date().toISOString()}]\n${message}\n`, 'utf8')
    } catch {
      // Best-effort log write only.
    }
    dialog.showErrorBox('MyDesk failed to start', `${error?.message || String(error)}\n\nDetails were saved to startup-error.log inside your MyDesk user data folder.`)
    app.isQuitting = true
    app.quit()
    return
  }

  app.on('activate', () => {
    const window = mainWindow
    if (!window) {
      createWindow()
    } else {
      window.show()
      window.focus()
    }
  })

  app.on('before-quit', () => {
    if (shutdownHandled) return
    shutdownHandled = true
    app.isQuitting = true
    try {
      const interrupted = focusStore?.interruptActive(new Date())
      if (interrupted) {
        reconcileSyncType('focus-session')
        reconcileSyncType('task')
      }
    } catch (error) {
      console.error(`The active focus session could not be finalized before quitting: ${error.message}`)
    }
    shortcutManager?.unregisterAll()
    closeStores()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !tray) {
    app.quit()
  }
})