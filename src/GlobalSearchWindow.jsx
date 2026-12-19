import { useCallback, useEffect, useMemo, useState } from 'react'
import GlobalSearchPalette from './components/GlobalSearchPalette.jsx'
import { createCommandRegistry } from './features/search/command-registry.js'
import './App.css'

const miniIcons = {
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  check: <><path d="m5 12 4 4L19 6" /><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9" /></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  note: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h6" /></>,
  arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
  spark: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z" /></>,
}

function MiniIcon({ name, size = 18 }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {miniIcons[name] || miniIcons.search}
    </svg>
  )
}

function formatShortcut(accelerator) {
  return String(accelerator || 'Control+Alt+K')
    .replace('Control', 'CTRL')
    .replace('Alt', 'ALT')
    .replace('Shift', 'SHIFT')
    .replace('Super', 'WIN')
    .toUpperCase()
}

export default function GlobalSearchWindow() {
  const [theme, setTheme] = useState('warm')
  const [shortcut, setShortcut] = useState('Control+Alt+K')
  const [focusSignal, setFocusSignal] = useState(0)

  useEffect(() => {
    const api = window.mydesk?.globalSearch
    if (!api) return undefined
    api.theme?.().then(value => {
      if (typeof value === 'string' && value) setTheme(value)
    }).catch(() => {})
    api.shortcut?.().then(value => {
      if (typeof value === 'string' && value) setShortcut(value)
    }).catch(() => {})
    const unsubscribeTheme = api.onThemeUpdated?.(value => {
      if (typeof value === 'string' && value) setTheme(value)
    })
    const unsubscribeFocus = api.onFocusRequested?.(() => {
      setFocusSignal(count => count + 1)
    })
    return () => {
      unsubscribeTheme?.()
      unsubscribeFocus?.()
    }
  }, [])

  const runCommand = useCallback((commandId, params = {}) => {
    window.mydesk?.globalSearch?.execute?.({
      kind: 'command',
      commandId,
      params,
    })
  }, [])

  const commands = useMemo(() => createCommandRegistry({
    navigate: view => runCommand(
      {
        Dashboard: 'nav-dashboard',
        Calendar: 'nav-calendar',
        Notes: 'nav-notes',
        Reminders: 'nav-reminders',
        'Digital Wellbeing': 'nav-digital-wellbeing',
        Settings: 'nav-settings',
      }[view] || 'nav-dashboard',
    ),
    openTasksView: filter => runCommand(
      filter === 'Overdue'
        ? 'prod-overdue-tasks'
        : filter === 'Completed'
          ? 'prod-completed-tasks'
          : 'nav-tasks',
    ),
    openGoals: () => runCommand('nav-goals'),
    openTimeline: date => runCommand('nav-timeline', date ? { date } : {}),
    showTodayTasks: date => runCommand('prod-today-tasks', date ? { date } : {}),
    openCreateTask: params => runCommand('create-task', params || {}),
    createNote: text => runCommand('create-note', text ? { text } : {}),
    openCreateReminder: params => runCommand('create-reminder', params || {}),
    openCreateEvent: params => runCommand('create-event', params || {}),
    startFocus: minutes => runCommand('prod-start-focus', { minutes: Number(minutes) || 25 }),
  }), [runCommand])

  const handleExecuteResult = useCallback(action => {
    if (!action) return
    window.mydesk?.globalSearch?.execute?.({
      kind: 'result',
      action,
    })
  }, [])

  const handleClose = useCallback(() => {
    window.mydesk?.globalSearch?.hide?.()
  }, [])

  return (
    <main className="app-shell global-search-window-page" data-theme={theme}>
      <GlobalSearchPalette
        Icon={MiniIcon}
        commands={commands}
        localData={{}}
        onExecuteResult={handleExecuteResult}
        onClose={handleClose}
        embedded
        shortcutLabel={formatShortcut(shortcut)}
        focusSignal={focusSignal}
      />
    </main>
  )
}
