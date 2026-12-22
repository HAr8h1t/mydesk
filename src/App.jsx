import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import {
  configureSoundEffects,
  audioMimeTypes,
  allowedAudioExtensions,
  alarmTones,
  isValidAudioBytes,
  maxCustomToneBytes,
  playAlarmTone,
  playSoundEffect,
  playTonePreview,
  stopAlarmTone,
  stopTonePreview,
} from './services/sound-effects.js'
import SyncAccountPanel from './components/SyncAccountPanel.jsx'
import OnboardingModal from './components/OnboardingModal.jsx'
import GettingStartedSection from './components/GettingStartedSection.jsx'
import {
  ONBOARDING_STORAGE_KEY,
  createOnboardingState,
  isValidOnboardingState,
  shouldShowOnboarding,
} from './features/onboarding/onboarding-content.js'
import GlobalSearchPalette from './components/GlobalSearchPalette.jsx'
import { createCommandRegistry } from './features/search/command-registry.js'
import NotesView from './features/notes/NotesView.jsx'
import StudioDashboard from './features/dashboard/StudioDashboard.jsx'
import DigitalWellbeingPage from './features/wellbeing/DigitalWellbeingPage.jsx'

const initialTasks = [
  { id: createId(), title: 'Review weekly priorities', done: false },
  { id: createId(), title: 'Send the project proposal', done: false },
  { id: createId(), title: 'Set up your MyDesk workspace', done: true },
]

const eventCategories = [
  { name: 'Personal', color: '#d98262' },
  { name: 'Work', color: '#6f8fc2' },
  { name: 'Health', color: '#70a486' },
  { name: 'Other', color: '#9a82b8' },
]

const taskPriorities = ['Low', 'Medium', 'High', 'Urgent']
const taskStatuses = ['pending', 'postponed', 'completed']
const reminderRepeats = ['none', 'daily', 'weekly', 'monthly']
const defaultGlobalShortcuts = {
  quickCapture: 'Control+Alt+Space',
  globalSearch: 'Control+Alt+K',
  startFocus: 'Control+Alt+F',
  toggleMainWindow: 'Control+Alt+M',
}
const shortcutLabels = {
  quickCapture: 'Quick Capture',
  globalSearch: 'Global Search',
  startFocus: 'Start Focus Session',
  toggleMainWindow: 'Show / Hide MyDesk',
}

const initialNotes = [
  {
    id: createId(),
    title: 'A little more focus',
    body: 'Make room for the work that matters. One thoughtful step at a time.',
    updatedAt: new Date().toISOString(),
  },
  {
    id: createId(),
    title: 'Ideas for later',
    body: 'A calmer morning routine\nA short walk after lunch\nMore time away from screens',
    updatedAt: new Date().toISOString(),
  },
]

const navigation = [
  { label: 'Dashboard', icon: 'home' },
  { label: 'Timeline', icon: 'clock' },
  { label: 'Focus', icon: 'clock' },
  { label: 'Calendar', icon: 'calendar' },
  { label: 'Tasks', icon: 'check' },
  { label: 'Reminders', icon: 'bell' },
  { label: 'Alarms', icon: 'clock' },
  { label: 'Notes', icon: 'note' },
  { label: 'Digital Wellbeing', icon: 'spark' },
  { label: 'Password Vault', icon: 'lock' },
  { label: 'Settings', icon: 'settings' },
]

const iconContent = {
  home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  check: <><path d="m5 12 4 4L19 6" /><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9" /></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  note: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h6" /></>,
  lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 1 1 8 0v3M12 14v3" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a7.8 7.8 0 0 1-1.8 1l-.3 1.8h-2.8l-.3-1.8a7.8 7.8 0 0 1-1.8-1l-1.7.7-1.4-2.4 1.4-1.1a7.5 7.5 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a7.8 7.8 0 0 1 1.8-1l.3-1.8h2.8l.3 1.8a7.8 7.8 0 0 1 1.8 1l1.7-.7 1.4 2.4-1.4 1.1a7.5 7.5 0 0 1 0 2Z" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
  trash: <><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5" /></>,
  pin: <><path d="m16 3 5 5-4 1-4 4v5l-2 2-2-7-7-7 2-2h5l4-4Z" /><path d="m2 22 7-7" /></>,
  spark: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z" /></>,
  brand: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><path d="m12 5 1.6 5.4L19 12l-5.4 1.6L12 19l-1.6-5.4L5 12l5.4-1.6L12 5Z" /><path d="M12 1v2m0 18v2M1 12h2m18 0h2" /></>,
  edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" /></>,
  sidebarCollapse: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16m9-8h-6m0 0 3-3m-3 3 3 3" /></>,
  sidebarExpand: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16m3-8h6m0 0-3-3m3 3-3 3" /></>,
}

function Icon({ name, size = 20 }) {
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
      {iconContent[name]}
    </svg>
  )
}

function readStorage(key, fallback) {
  try {
    const saved = localStorage.getItem(key)
    return saved ? JSON.parse(saved) : fallback
  } catch (error) {
    console.error(`Unable to load ${key} from local storage.`, error)
    return fallback
  }
}

function formatDate(value) {
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(value))
}

function dateKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function parseDateKey(value) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function addDays(date, amount) {
  const next = new Date(date)
  next.setDate(next.getDate() + amount)
  return next
}

function startOfWeek(date) {
  const start = new Date(date)
  start.setDate(start.getDate() - start.getDay())
  start.setHours(0, 0, 0, 0)
  return start
}

function formatTime(value) {
  if (!value) return ''
  const [hours, minutes] = value.split(':').map(Number)
  return new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit', hourCycle: 'h12' })
    .format(new Date(2000, 0, 1, hours, minutes))
}

function formatDateTimeCompact(value) {
  const date = new Date(value)
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hourCycle: 'h12' }).format(date)
    : ''
}

function createId() {
  return crypto.randomUUID()
}

function normalizeTask(task) {
  const createdAt = task.createdAt || new Date().toISOString()
  const status = task.status || (task.done ? 'completed' : 'pending')
  return {
    ...task,
    status,
    done: status === 'completed',
    startDate: task.startDate || '',
    startTime: task.startTime || '',
    dueDate: task.dueDate || '',
    originalDueDate: task.originalDueDate ?? task.dueDate ?? '',
    priority: task.priority || 'Medium',
    category: task.category || 'Personal',
    tags: Array.isArray(task.tags) ? task.tags : [],
    subtasks: Array.isArray(task.subtasks) ? task.subtasks : [],
    dependencies: Array.isArray(task.dependencies) ? task.dependencies : [],
    repeat: task.repeat || 'none',
    estimatedMinutes: task.estimatedMinutes ?? '',
    actualMinutes: task.actualMinutes ?? 0,
    project: task.project || '',
    goal: task.goal || '',
    eventId: task.eventId || '',
    reminderAt: task.reminderAt || '',
    notes: task.notes || '',
    attachments: Array.isArray(task.attachments) ? task.attachments : [],
    history: Array.isArray(task.history) ? task.history : [{
      id: createId(),
      at: createdAt,
      action: 'Task created',
      fromDate: '',
      toDate: task.dueDate || '',
    }],
    createdAt,
    completedAt: task.completedAt || '',
  }
}

function normalizeNote(note) {
  const updatedAt = note.updatedAt || new Date().toISOString()
  return {
    ...note,
    createdAt: note.createdAt || updatedAt,
    updatedAt,
    category: note.category || '',
    tags: Array.isArray(note.tags) ? note.tags : [],
    pinned: Boolean(note.pinned),
    archived: Boolean(note.archived),
    dailyDate: note.dailyDate || '',
    links: Array.isArray(note.links) ? note.links : [],
    attachments: Array.isArray(note.attachments) ? note.attachments : [],
  }
}

function localDateKey(value) {
  return dateKey(new Date(value))
}

function formatClock(value) {
  return value
    ? new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit', hourCycle: 'h12' }).format(new Date(value))
    : ''
}

function localTimeKey(value) {
  const date = new Date(value)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function localDateTimeValue(value) {
  const date = value ? new Date(value) : new Date(Date.now() + 60 * 60 * 1000)
  return `${dateKey(date)}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function legacyTaskReminder(task) {
  const scheduledAt = new Date(task.reminderAt).toISOString()
  return {
    id: `legacy-${task.id}`,
    title: task.title,
    description: '',
    sourceType: 'task',
    sourceId: task.id,
    sourceTitle: task.title,
    scheduledAt,
    nextAt: scheduledAt,
    nextKind: 'schedule',
    repeat: 'none',
    priority: task.priority || 'Medium',
    sound: 'system',
    escalationMinutes: 0,
    escalationCount: 0,
    maxEscalations: 3,
    status: 'active',
    createdAt: task.createdAt || new Date().toISOString(),
    scheduleRevisionAt: '',
    legacyKey: `task:${task.id}`,
  }
}

function eventStartAt(event) {
  const date = parseDateKey(event.date)
  const [hours, minutes] = (event.startTime || '09:00').split(':').map(Number)
  date.setHours(hours, minutes, 0, 0)
  return date
}

function nextEventStartAt(event, now = new Date()) {
  let eventDate = event.date
  let date = eventStartAt(event)
  while (date <= now && event.repeat !== 'none') {
    eventDate = nextRecurringDate(eventDate, event.repeat)
    date = eventStartAt({ ...event, date: eventDate })
  }
  return date > now ? date : null
}

function eventContextReminderAt(event, rule) {
  const startsAt = nextEventStartAt(event)
  if (!startsAt) return ''
  if (rule === 'previous-evening') {
    const previousEvening = new Date(startsAt)
    previousEvening.setDate(previousEvening.getDate() - 1)
    previousEvening.setHours(19, 0, 0, 0)
    return previousEvening.toISOString()
  }
  const minutesBefore = rule === 'one-hour' ? 60 : 15
  return new Date(startsAt.getTime() - minutesBefore * 60_000).toISOString()
}

function timelineActivities(date, tasks, events, notes, history, reminders, alarmHistory, focusSessions = []) {
  const activities = []
  const completedByDate = task => task.completedAt && localDateKey(task.completedAt) <= date

  tasks.forEach(task => {
    const status = completedByDate(task) ? 'completed' : displayTaskStatus(task, date)
    const dateDetails = task.originalDueDate && task.dueDate && task.originalDueDate !== task.dueDate
      ? `Originally due ${formatDate(parseDateKey(task.originalDueDate))}; now due ${formatDate(parseDateKey(task.dueDate))}`
      : ''
    if (task.startDate === date) {
      activities.push({
        id: `${task.id}-start-${date}`,
        kind: 'task',
        title: task.title,
        time: task.startTime || '',
        sortTime: task.startTime || '09:00',
        status,
        detail: [task.category, task.priority, dateDetails].filter(Boolean).join(' · '),
        taskId: task.id,
      })
    }
    if (task.dueDate === date && task.startDate !== date) {
      activities.push({
        id: `${task.id}-due-${date}`,
        kind: 'task',
        title: task.title,
        time: '',
        sortTime: '23:59',
        status,
        detail: [`Due today`, task.category, task.priority, dateDetails].filter(Boolean).join(' · '),
        taskId: task.id,
      })
    }
    if (task.completedAt && localDateKey(task.completedAt) === date) {
      activities.push({
        id: `${task.id}-completed-${date}`,
        kind: 'task',
        title: task.title,
        time: formatClock(task.completedAt),
        sortTime: localTimeKey(task.completedAt),
        status: 'completed',
        detail: 'Task completed',
        taskId: task.id,
      })
    }
    if (task.originalDueDate === date && task.dueDate && task.dueDate !== date) {
      activities.push({
        id: `${task.id}-original-due-${date}`,
        kind: 'activity',
        title: task.title,
        time: '',
        sortTime: '23:58',
        status: 'changed',
        detail: `Originally due today · moved to ${formatDate(parseDateKey(task.dueDate))}`,
        taskId: task.id,
      })
    }
  })

  events.filter(event => eventOccursOnDate(event, date)).forEach(event => {
    activities.push({
      id: `${event.id}-${date}`,
      kind: 'event',
      title: event.title,
      time: event.startTime || '',
      sortTime: event.startTime || '00:00',
      status: 'scheduled',
      detail: [event.category, event.repeat !== 'none' ? `Repeats ${event.repeat}` : ''].filter(Boolean).join(' · '),
      notes: event.notes,
    })
  })

  notes.filter(note => localDateKey(note.createdAt) === date || note.dailyDate === date).forEach(note => {
    activities.push({
      id: `${note.id}-created-${date}`,
      kind: 'note',
      title: note.title || 'Untitled note',
      time: localDateKey(note.createdAt) === date ? formatClock(note.createdAt) : '',
      sortTime: localDateKey(note.createdAt) === date ? localTimeKey(note.createdAt) : '12:00',
      status: localDateKey(note.createdAt) === date ? 'created' : 'daily note',
      detail: [note.category, note.body].filter(Boolean).join(' · '),
    })
  })

  history.forEach(entry => {
    const changedDate = entry.fromDate && entry.toDate && entry.fromDate !== entry.toDate
      ? `${formatDate(parseDateKey(entry.fromDate))} → ${formatDate(parseDateKey(entry.toDate))}`
      : ''
    const time = formatClock(entry.at)
    activities.push({
      id: `history-${entry.id}`,
      kind: 'activity',
      title: entry.title,
      time,
      sortTime: localTimeKey(entry.at),
      status: entry.action.toLowerCase().includes('complet') ? 'completed' : 'changed',
      detail: [entry.action, changedDate].filter(Boolean).join(' · '),
      taskId: entry.taskId,
    })
  })

  focusSessions.filter(session => localDateKey(session.startedAt) === date && session.status !== 'discarded')
    .forEach(session => {
      const duration = Math.max(0, Math.round((session.durationSeconds || 0) / 60))
      activities.push({
        id: `focus-${session.id}`,
        kind: 'focus',
        title: session.mode === 'break' ? 'Break session' : session.taskTitle || 'Focus session',
        time: formatClock(session.startedAt),
        sortTime: localTimeKey(session.startedAt),
        status: session.status === 'completed'
          ? 'completed'
          : session.status === 'interrupted'
            ? 'interrupted'
            : session.status === 'cancelled'
              ? 'cancelled'
              : 'pending',
        detail: [
          ['completed', 'interrupted'].includes(session.status)
            ? `${duration} min${session.status === 'interrupted' ? ' before interruption' : ''}`
            : session.status === 'cancelled' ? 'Cancelled' : `${session.targetMinutes} min planned`,
          session.category,
        ].filter(Boolean).join(' · '),
      })
    })

  reminders.forEach(reminder => {
    const completedAt = reminder.completedAt || reminder.lastCompletedAt
    const completedOnDate = completedAt && localDateKey(completedAt) === date
    const activityAt = completedOnDate
      ? completedAt
      : reminder.lastNotifiedAt && localDateKey(reminder.lastNotifiedAt) === date
        ? reminder.lastNotifiedAt
        : reminder.nextAt && localDateKey(reminder.nextAt) === date
          ? reminder.nextAt
          : reminder.scheduledAt && localDateKey(reminder.scheduledAt) === date
            ? reminder.scheduledAt
            : ''
    if (!activityAt) return
    activities.push({
      id: `${reminder.id}-${date}`,
      kind: 'reminder',
      title: reminder.title,
      time: formatClock(activityAt),
      sortTime: localTimeKey(activityAt),
      status: reminder.status === 'completed' || completedOnDate
        ? 'completed'
        : reminder.status === 'paused'
          ? 'changed'
          : reminder.lastNotifiedAt && localDateKey(reminder.lastNotifiedAt) === date
            ? 'triggered'
            : 'scheduled',
      detail: [
        reminder.sourceTitle ? `For ${reminder.sourceTitle}` : '',
        reminder.repeat !== 'none' ? `Repeats ${reminder.repeat}` : '',
        reminder.lastDeliveryKind === 'escalation' ? 'Escalated' : '',
      ].filter(Boolean).join(' · '),
      taskId: reminder.sourceType === 'task' ? reminder.sourceId : '',
    })
  })

  alarmHistory.filter(entry => localDateKey(entry.occurredAt) === date).forEach(entry => {
    activities.push({
      id: `alarm-${entry.id}`,
      kind: 'alarm',
      title: entry.label,
      time: formatClock(entry.occurredAt),
      sortTime: localTimeKey(entry.occurredAt),
      status: entry.action === 'triggered' ? 'triggered' : 'changed',
      detail: `Alarm ${entry.action}`,
    })
  })

  return activities.sort((left, right) => left.sortTime.localeCompare(right.sortTime))
}

function displayTaskStatus(task, today = dateKey(new Date())) {
  if (task.status === 'completed' || task.done) return 'completed'
  if (task.status === 'postponed') return 'postponed'
  if (task.dueDate && task.dueDate < today) return 'overdue'
  return 'pending'
}

function addTaskHistory(task, action, fromDate = '', toDate = '') {
  return [...task.history, {
    id: createId(),
    at: new Date().toISOString(),
    action,
    fromDate,
    toDate,
  }]
}

function nextRecurringDate(value, repeat) {
  if (!value) return ''
  const date = parseDateKey(value)
  if (repeat === 'daily') date.setDate(date.getDate() + 1)
  else if (repeat === 'weekly') date.setDate(date.getDate() + 7)
  else if (repeat === 'monthly') {
    const originalDay = date.getDate()
    date.setDate(1)
    date.setMonth(date.getMonth() + 1)
    const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
    date.setDate(Math.min(originalDay, daysInMonth))
  }
  return dateKey(date)
}

function eventOccursOnDate(event, key) {
  if (event.repeat === 'daily') return key >= event.date
  if (event.repeat === 'weekly') {
    return key >= event.date && parseDateKey(key).getDay() === parseDateKey(event.date).getDay()
  }
  if (event.repeat === 'monthly') {
    return key >= event.date && parseDateKey(key).getDate() === parseDateKey(event.date).getDate()
  }
  return event.date === key
}

function timeToMinutes(value) {
  if (!value) return 0
  const [hours, minutes] = value.split(':').map(Number)
  return hours * 60 + minutes
}

function minutesToTime(value) {
  const hours = Math.floor(value / 60) % 24
  const minutes = value % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

function App() {
  const [storedContent] = useState(() => ({
    tasks: readStorage('mydesk-tasks', initialTasks),
    notes: readStorage('mydesk-notes', initialNotes),
    events: readStorage('mydesk-events', []),
    reminders: readStorage('mydesk-reminders', []),
  }))
  const [tasks, setTasks] = useState(() => storedContent.tasks.map(normalizeTask))
  const [notes, setNotes] = useState(() => storedContent.notes.map(normalizeNote))
  const [events, setEvents] = useState(storedContent.events)
  const [reminders, setReminders] = useState(() => {
    if (window.mydesk?.reminders) return storedContent.reminders
    const savedLegacyImports = readStorage('mydesk-reminder-legacy-imports', [])
    const existingLegacyKeys = new Set([
      ...storedContent.reminders.map(reminder => reminder.legacyKey),
      ...(Array.isArray(savedLegacyImports) ? savedLegacyImports : []),
    ])
    const imported = storedContent.tasks
      .filter(task => task.reminderAt
        && Number.isFinite(new Date(task.reminderAt).getTime())
        && !existingLegacyKeys.has(`task:${task.id}`))
      .map(legacyTaskReminder)
    return [...imported, ...storedContent.reminders]
  })
  const [activeView, setActiveView] = useState('Dashboard')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => readStorage('mydesk-sidebar-collapsed', false))
  const [timelineInitialDate, setTimelineInitialDate] = useState('')
  const [theme, setTheme] = useState(() => readStorage('mydesk-theme', 'warm'))
  const [globalShortcuts, setGlobalShortcuts] = useState(defaultGlobalShortcuts)
  const [focusNotificationsEnabled, setFocusNotificationsEnabled] = useState(true)
  const [closeToTray, setCloseToTray] = useState(true)
  const [focusTimerAlwaysOnTop, setFocusTimerAlwaysOnTop] = useState(true)
  const [settingsReady, setSettingsReady] = useState(() => !window.mydesk?.settings)
  const [settingsError, setSettingsError] = useState('')
  const [soundEffectsEnabled, setSoundEffectsEnabled] = useState(() => readStorage('mydesk-sound-effects-enabled', true))
  const [uiSoundVolume, setUiSoundVolume] = useState(() => readStorage('mydesk-ui-sound-volume', 0.25))
  const [alarmTone, setAlarmTone] = useState(() => readStorage('mydesk-alarm-tone', { type: 'built-in', id: 'alarm-default' }))
  const [alarmToneNotice, setAlarmToneNotice] = useState('')
  const [userProfile, setUserProfile] = useState(() => {
    const saved = readStorage('mydesk-user-profile', null)
    return saved && typeof saved.name === 'string' && saved.name.trim() && typeof saved.birthday === 'string' && saved.birthday
      ? saved
      : null
  })
  const [onboardingState, setOnboardingState] = useState(() => {
    const saved = readStorage(ONBOARDING_STORAGE_KEY, null)
    return isValidOnboardingState(saved) ? saved : null
  })
  const [onboardingReplayOpen, setOnboardingReplayOpen] = useState(false)
  const activeAlarmId = useRef(null)
  const [autoBackupEnabled, setAutoBackupEnabled] = useState(false)
  const [backupDirectory, setBackupDirectory] = useState('')
  const [backupError, setBackupError] = useState('')
  const [backupMessage, setBackupMessage] = useState('')
  const [activeFocus, setActiveFocus] = useState(null)
  const [focusError, setFocusError] = useState('')
  const [focusRevision, setFocusRevision] = useState(0)
  const [wellbeingDate, setWellbeingDate] = useState(() => dateKey(new Date()))
  const [wellbeingSummary, setWellbeingSummary] = useState(() => ({
    dateKey: dateKey(new Date()),
    totalSeconds: 0,
    byCategory: [],
    apps: [],
    byHour: [],
    totalSwitches: 0,
  }))
  const [focusSecondsToday, setFocusSecondsToday] = useState(0)
  const [wellbeingError, setWellbeingError] = useState('')
  const [taskFilter, setTaskFilter] = useState('All')
  const [taskSearch, setTaskSearch] = useState('')
  const [taskStoreReady, setTaskStoreReady] = useState(() => !window.mydesk?.tasks)
  const [taskStoreError, setTaskStoreError] = useState('')
  const [reminderStoreReady, setReminderStoreReady] = useState(() => !window.mydesk?.reminders)
  const [reminderStoreError, setReminderStoreError] = useState('')
  const [notesReady, setNotesReady] = useState(() => !window.mydesk?.notes)
  const [notesError, setNotesError] = useState('')
  const [noteSaveState, setNoteSaveState] = useState('saved')
  const [alarms, setAlarms] = useState([])
  const [alarmProfiles, setAlarmProfiles] = useState(['General'])
  const [alarmHistory, setAlarmHistory] = useState([])
  const [alarmsReady, setAlarmsReady] = useState(() => !window.mydesk?.alarms)
  const [alarmError, setAlarmError] = useState('')
  const [activeAlarm, setActiveAlarm] = useState(null)
  const [focusShieldEnabled, setFocusShieldEnabled] = useState(() => readStorage('mydesk-focus-shield-enabled', false))
  const [trackingEnabled, setTrackingEnabled] = useState(() => readStorage('mydesk-tracking-enabled', true))
  const [focusShieldNotice, setFocusShieldNotice] = useState('')
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const [windowMaximized, setWindowMaximized] = useState(false)
  const [pendingTaskDraft, setPendingTaskDraft] = useState(null)
  const [pendingReminderDraft, setPendingReminderDraft] = useState(null)
  const [pendingEventDraft, setPendingEventDraft] = useState(null)
  const [taskActionError, setTaskActionError] = useState('')
  const [noteSearch, setNoteSearch] = useState('')
  const [selectedNoteId, setSelectedNoteId] = useState(storedContent.notes[0]?.id ?? null)
  const [searchResults, setSearchResults] = useState([])
  const [quickCaptureNoteId, setQuickCaptureNoteId] = useState(null)

  useEffect(() => {
    const engine = window.mydeskSyncEngine
    if (!engine) return undefined
    engine.start().catch(error => {
      setTaskStoreError(`Background synchronization failed: ${error.message}`)
    })
    return () => engine.stop()
  }, [])

  useEffect(() => {
    configureSoundEffects(soundEffectsEnabled, uiSoundVolume)
  }, [soundEffectsEnabled, uiSoundVolume])

  useEffect(() => {
    localStorage.setItem('mydesk-sidebar-collapsed', JSON.stringify(sidebarCollapsed))
  }, [sidebarCollapsed])

  useEffect(() => {
    const handleButtonClick = event => {
      const button = event.target.closest?.('button')
      if (!button || button.disabled || button.matches('.task-checkbox, .audio-setting-control')) return
      playSoundEffect('ui-click')
    }
    document.addEventListener('click', handleButtonClick, true)
    return () => document.removeEventListener('click', handleButtonClick, true)
  }, [])

  useEffect(() => {
    const database = window.mydesk?.settings
    if (!database) return undefined
    let active = true
    database.load().then(async saved => {
      if (!active) return
      setTheme(saved.theme)
      setGlobalShortcuts(saved.globalShortcuts || defaultGlobalShortcuts)
      setFocusNotificationsEnabled(saved.focusNotificationsEnabled !== false)
      setCloseToTray(saved.closeToTray !== false)
      setFocusTimerAlwaysOnTop(saved.focusTimerAlwaysOnTop !== false)
      setAutoBackupEnabled(saved.autoBackupEnabled)
      setBackupDirectory(saved.backupDirectory)
      setSoundEffectsEnabled(saved.soundEffectsEnabled !== false)
      setFocusShieldEnabled(saved.focusShieldEnabled === true)
      setTrackingEnabled(saved.trackingEnabled !== false)
      setUiSoundVolume(Number.isFinite(saved.uiSoundVolume) ? saved.uiSoundVolume : 0.25)
      setAlarmTone(saved.alarmTone || { type: 'built-in', id: 'alarm-default' })
      setUserProfile(saved.userProfile || null)
      setOnboardingState(saved.onboardingState || null)
      if (saved.hasCalendarEvents) {
        setEvents(saved.events)
      } else if (storedContent.events.length) {
        await database.save('calendar-events', storedContent.events)
        if (active) setEvents(storedContent.events)
      }
      if (active) setSettingsReady(true)
    }).catch(error => {
      if (active) setSettingsError(`Settings could not be loaded from the local database: ${error.message}`)
    })
    return () => { active = false }
  }, [storedContent.events])

  useEffect(() => {
    const unsubscribe = window.mydesk?.focusShield?.onAlert?.(({ body }) => {
      setFocusShieldNotice(body)
      window.setTimeout(() => setFocusShieldNotice(''), 9000)
    })
    return () => unsubscribe?.()
  }, [])

  useEffect(() => {
    const controls = window.mydesk?.windowControls
    if (!controls) return undefined
    let active = true
    controls.isMaximized?.().then(result => {
      if (active) setWindowMaximized(Boolean(result?.maximized))
    }).catch(() => {})
    const unsubscribe = controls.onMaximizedChanged?.(maximized => {
      if (active) setWindowMaximized(Boolean(maximized))
    })
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])

  useEffect(() => {
    const handleKeyDown = event => {
      const key = event.key.toLowerCase()
      const openSearch = ((event.ctrlKey || event.metaKey) && key === 'k')
        || ((event.ctrlKey || event.metaKey) && event.altKey && key === 'p')
      if (openSearch) {
        event.preventDefault()
        setCommandPaletteOpen(true)
      } else if (event.key === 'Escape') {
        setCommandPaletteOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  useEffect(() => {
    const database = window.mydesk?.focus
    if (!database) return undefined
    let active = true
    database.active().then(session => {
      if (active) setActiveFocus(session)
    }).catch(error => {
      if (active) setFocusError(`The active focus session could not be loaded: ${error.message}`)
    })
    const unsubscribeCompleted = database.onCompleted(session => {
      setActiveFocus(null)
      setFocusRevision(value => value + 1)
      if (session.task) {
        setTasks(current => current.map(task => task.id === session.task.id
          ? { ...task, actualMinutes: session.task.actualMinutes }
          : task))
      }
    })
    const unsubscribeUpdated = database.onUpdated?.(session => setActiveFocus(session))
    const unsubscribeError = database.onError(message => setFocusError(message))
    return () => {
      active = false
      unsubscribeCompleted()
      unsubscribeUpdated?.()
      unsubscribeError()
    }
  }, [])

  useEffect(() => {
    const api = window.mydesk?.focus
    if (!api) return undefined
    const unsubscribeStart = api.onShortcutStart?.(() => {
      setActiveView('Focus')
      void startFocus({
        id: createId(),
        mode: 'focus',
        targetMinutes: 25,
        taskId: '',
        taskTitle: '',
        category: 'Deep Work',
      })
    })
    return () => {
      unsubscribeStart?.()
    }
  }, [])

  const globalSearchExecutorRef = useRef(null)
  useEffect(() => {
    const api = window.mydesk?.globalSearch
    if (!api?.onExecuteRequested) return undefined
    const unsubscribe = api.onExecuteRequested(payload => {
      globalSearchExecutorRef.current?.(payload)
    })
    return () => {
      unsubscribe?.()
    }
  }, [])

  useEffect(() => {
    let timer
    const scheduleMidnightRefresh = () => {
      const now = new Date()
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      timer = window.setTimeout(() => {
        setWellbeingDate(dateKey(new Date()))
        scheduleMidnightRefresh()
      }, nextMidnight.getTime() - now.getTime())
    }
    scheduleMidnightRefresh()
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    let active = true
    const wellbeing = window.mydesk?.wellbeing
    const refreshUsage = () => {
      wellbeing?.getSummary(wellbeingDate).then(summary => {
        if (active) {
          setWellbeingSummary(summary)
          setWellbeingError('')
        }
      }).catch(error => {
        if (active) setWellbeingError(`Digital wellbeing data could not be loaded: ${error.message}`)
      })
    }
    const refreshFocus = () => {
      const start = parseDateKey(wellbeingDate)
      const end = addDays(start, 1)
      window.mydesk?.focus?.summary(start.toISOString(), end.toISOString()).then(summary => {
        if (active) setFocusSecondsToday(summary.totalSeconds || 0)
      }).catch(error => {
        if (active) setWellbeingError(`Today's focus time could not be loaded: ${error.message}`)
      })
    }
    const unsubscribe = wellbeing?.onUpdated(payload => {
      if (payload?.dateKey && payload.dateKey !== wellbeingDate) setWellbeingDate(payload.dateKey)
      else refreshUsage()
    })
    refreshUsage()
    refreshFocus()
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [focusRevision, wellbeingDate])

  useEffect(() => {
    const unsubscribeError = window.mydesk?.backups?.onError?.(message => setBackupError(message))
    return () => unsubscribeError?.()
  }, [])

  useEffect(() => {
    const database = window.mydesk
    const subscribe = database?.sync?.onUpdated
    if (!subscribe) return undefined
    let active = true
    const refreshFromLocalDatabase = async () => {
      const results = await Promise.allSettled([
        database.tasks.load(),
        database.reminders.load(),
        database.notes.load(),
        database.alarms.load(),
        database.settings.load(),
        database.focus.active(),
      ])
      if (!active) return
      const [savedTasks, savedReminders, savedNotes, savedAlarms, savedSettings, activeSession] = results
      if (savedTasks.status === 'fulfilled') {
        setTasks(savedTasks.value.tasks.map(normalizeTask))
        setTaskStoreReady(true)
      } else setTaskStoreError(`Tasks could not be refreshed after synchronization: ${savedTasks.reason.message}`)
      if (savedReminders.status === 'fulfilled') {
        setReminders(savedReminders.value)
        setReminderStoreReady(true)
      } else setReminderStoreError(`Reminders could not be refreshed after synchronization: ${savedReminders.reason.message}`)
      if (savedNotes.status === 'fulfilled') {
        const nextNotes = savedNotes.value.notes.map(normalizeNote)
        setNotes(nextNotes)
        setSelectedNoteId(current => nextNotes.some(note => note.id === current) ? current : nextNotes[0]?.id ?? null)
        setNotesReady(true)
      } else setNotesError(`Notes could not be refreshed after synchronization: ${savedNotes.reason.message}`)
      if (savedAlarms.status === 'fulfilled') {
        setAlarms(savedAlarms.value.alarms)
        setAlarmProfiles(savedAlarms.value.profiles)
        setAlarmHistory(savedAlarms.value.history)
        setAlarmsReady(true)
      } else setAlarmError(`Alarms could not be refreshed after synchronization: ${savedAlarms.reason.message}`)
      if (savedSettings.status === 'fulfilled') {
        setEvents(savedSettings.value.events)
        setFocusShieldEnabled(savedSettings.value.focusShieldEnabled === true)
      }
      if (activeSession.status === 'fulfilled') setActiveFocus(activeSession.value)
      setFocusRevision(value => value + 1)
    }
    const unsubscribe = subscribe(() => {
      refreshFromLocalDatabase().catch(error => {
        if (active) setTaskStoreError(`Local data could not be refreshed after synchronization: ${error.message}`)
      })
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    const taskDatabase = window.mydesk?.tasks
    if (!taskDatabase) return undefined
    let active = true
    taskDatabase.load().then(async saved => {
      if (!active) return
      if (saved.tasks.length) {
        setTasks(saved.tasks.map(normalizeTask))
      } else if (!saved.hasImportedLegacyTasks && storedContent.tasks.length) {
        const migratedTasks = storedContent.tasks.map(normalizeTask)
        const migratedReminders = await taskDatabase.save(migratedTasks)
        if (active) {
          setTasks(migratedTasks)
          if (Array.isArray(migratedReminders)) {
            setReminders(migratedReminders)
            setReminderStoreReady(true)
          }
        }
      } else {
        setTasks([])
      }
      if (active) setTaskStoreReady(true)
    }).catch(error => {
      if (active) setTaskStoreError(`Tasks could not be loaded from the local database: ${error.message}`)
    })
    return () => { active = false }
  }, [storedContent.tasks])

  useEffect(() => {
    const reminderDatabase = window.mydesk?.reminders
    if (!reminderDatabase) return undefined

    let active = true
    reminderDatabase.load().then(saved => {
      if (!active) return
      setReminders(saved)
      setReminderStoreReady(true)
    }).catch(error => {
      if (active) setReminderStoreError(`Reminders could not be loaded from the local database: ${error.message}`)
    })
    return () => { active = false }
  }, [storedContent.reminders, storedContent.tasks])

  useEffect(() => {
    const database = window.mydesk?.notes
    if (!database) return undefined
    let active = true
    database.load().then(async saved => {
      if (!active) return
      if (saved.notes.length) {
        setNotes(saved.notes.map(normalizeNote))
        setSelectedNoteId(current => saved.notes.some(note => note.id === current) ? current : saved.notes[0].id)
      } else if (!saved.hasImportedLegacyNotes) {
        const migratedNotes = storedContent.notes.map(normalizeNote)
        await database.saveAll(migratedNotes)
        if (active) {
          setNotes(migratedNotes)
          setSelectedNoteId(current => migratedNotes.some(note => note.id === current) ? current : migratedNotes[0]?.id ?? null)
        }
      } else {
        setNotes([])
        setSelectedNoteId(null)
      }
      if (active) setNotesReady(true)
    }).catch(error => {
      if (active) setNotesError(`Notes could not be loaded from the local database: ${error.message}`)
    })
    return () => { active = false }
  }, [storedContent.notes])

  useEffect(() => {
    const database = window.mydesk?.alarms
    if (!database) return undefined
    let active = true
    database.load().then(saved => {
      if (!active) return
      setAlarms(saved.alarms)
      setAlarmProfiles(saved.profiles)
      setAlarmHistory(saved.history)
      const ringingAlarm = saved.alarms.find(alarm => alarm.ringingAt)
      if (ringingAlarm) setActiveAlarm(ringingAlarm)
      setAlarmsReady(true)
    }).catch(error => {
      if (active) setAlarmError(`Alarms could not be loaded from the local database: ${error.message}`)
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const taskDatabase = window.mydesk?.tasks
    if (taskDatabase) {
      if (!taskStoreReady) return
      taskDatabase.save(tasks).then(() => setTaskStoreError('')).catch(error => {
        setTaskStoreError(`Tasks could not be saved to the local database: ${error.message}`)
      })
    } else {
      localStorage.setItem('mydesk-tasks', JSON.stringify(tasks))
    }
  }, [tasks, taskStoreReady])

  useEffect(() => {
    if (!notesReady) return
    const database = window.mydesk?.notes
    if (!database) {
      localStorage.setItem('mydesk-notes', JSON.stringify(notes))
      return
    }
    const timeout = window.setTimeout(() => {
      setNoteSaveState('saving')
      database.saveAll(notes).then(() => {
        setNotesError('')
        setNoteSaveState('saved')
      }).catch(error => {
        setNotesError(`Notes could not be saved to the local database: ${error.message}`)
        setNoteSaveState('error')
      })
    }, 350)
    return () => window.clearTimeout(timeout)
  }, [notes, notesReady])

  useEffect(() => {
    const database = window.mydesk?.notes
    if (!database || !notesReady) return undefined
    let active = true
    database.search(noteSearch, true).then(results => {
      if (active) setSearchResults(results)
    }).catch(error => {
      if (active) setNotesError(`Notes could not be searched: ${error.message}`)
    })
    return () => { active = false }
  }, [noteSearch, notes, notesReady])

  useEffect(() => {
    const database = window.mydesk?.alarms
    if (!database || !alarmsReady) return
    database.save(alarms, alarmProfiles).then(saved => {
      setAlarmProfiles(current => (
        current.length === saved.profiles.length
        && current.every((profile, index) => profile === saved.profiles[index])
          ? current
          : saved.profiles
      ))
      setAlarmHistory(saved.history)
      setAlarmError('')
    }).catch(error => {
      setAlarmError(`Alarms could not be saved to the local database: ${error.message}`)
    })
  }, [alarms, alarmProfiles, alarmsReady])

  useEffect(() => {
    const database = window.mydesk?.alarms
    if (!database?.onTriggered) return undefined
    const unsubscribeTriggered = database.onTriggered(async alarm => {
      activeAlarmId.current = alarm.id
      setActiveAlarm(alarm)
      setAlarms(current => current.map(item => item.id === alarm.id ? alarm : item))
      if (alarm.sound === 'silent') {
        stopAlarmTone()
        return
      }
      let selectedTone = alarmTone
      if (alarm.sound && alarm.sound !== 'system') {
        selectedTone = {
          type: 'built-in',
          id: alarm.sound === 'chime' ? 'alarm-soft' : 'alarm-default',
        }
      }
      let source = selectedTone.type === 'built-in'
        ? `./sounds/${selectedTone.id}.wav`
        : selectedTone.dataUrl
      if (!source && selectedTone.type === 'custom' && window.mydesk?.settings?.getAlarmToneData) {
        try {
          const result = await window.mydesk.settings.getAlarmToneData(selectedTone.id, selectedTone.extension)
          source = result.dataUrl
        } catch (error) {
          setAlarmToneNotice(`Your personal alarm ringtone could not be loaded: ${error.message}`)
        }
      }
      if (activeAlarmId.current !== alarm.id) return
      if (!source) {
        setAlarmToneNotice('Your personal alarm ringtone is unavailable. The built-in gentle chime will be used.')
        source = './sounds/alarm-default.wav'
      }
      playAlarmTone(source, uiSoundVolume, true)
    })
    const unsubscribeError = database.onError?.(message => setAlarmError(message))
    return () => {
      unsubscribeTriggered()
      unsubscribeError?.()
    }
  }, [alarmTone, uiSoundVolume])

  useEffect(() => {
    if (!settingsReady || alarmTone.type !== 'custom' || alarmTone.dataUrl || !window.mydesk?.settings?.getAlarmToneData) return undefined
    let active = true
    window.mydesk.settings.getAlarmToneData(alarmTone.id, alarmTone.extension).then(result => {
      if (active && !result.dataUrl) {
        setAlarmToneNotice('Your personal alarm ringtone is missing. The built-in gentle chime will be used instead.')
      } else if (active) {
        setAlarmToneNotice('')
      }
    }).catch(error => {
      if (active) setAlarmToneNotice(`Your personal alarm ringtone could not be checked: ${error.message}`)
    })
    return () => { active = false }
  }, [alarmTone, settingsReady])

  useEffect(() => {
    const database = window.mydesk?.notes
    if (!database?.onQuickCapture) return undefined
    return database.onQuickCapture(() => {
      const now = new Date().toISOString()
      const note = normalizeNote({
        id: createId(),
        title: 'Untitled note',
        body: '',
        createdAt: now,
        updatedAt: now,
      })
      setNoteSaveState(window.mydesk?.notes ? 'saving' : 'saved')
      setNotes(current => [note, ...current])
      setSelectedNoteId(note.id)
      setQuickCaptureNoteId(note.id)
      setActiveView('Notes')
    })
  }, [])

  useEffect(() => {
    const database = window.mydesk?.settings
    if (database) {
      if (!settingsReady) return
      database.save('calendar-events', events).then(() => setSettingsError('')).catch(error => {
        setSettingsError(`Calendar events could not be saved to the local database: ${error.message}`)
      })
    } else {
      localStorage.setItem('mydesk-events', JSON.stringify(events))
    }
  }, [events, settingsReady])

  useEffect(() => {
    const reminderDatabase = window.mydesk?.reminders
    if (reminderDatabase) {
      if (!reminderStoreReady || !taskStoreReady) return
      reminderDatabase.save(reminders).then(() => setReminderStoreError('')).catch(error => {
        setReminderStoreError(`Reminders could not be saved to the local database: ${error.message}`)
      })
    } else {
      localStorage.setItem('mydesk-reminders', JSON.stringify(reminders))
    }
  }, [reminders, reminderStoreReady, taskStoreReady])

  useEffect(() => {
    const reminderDatabase = window.mydesk?.reminders
    if (!reminderDatabase?.onTriggered) return undefined
    const unsubscribeTriggered = reminderDatabase.onTriggered(({ reminder }) => {
      setReminders(current => current.map(item => item.id === reminder.id ? reminder : item))
      if (reminder.sound !== 'silent') playSoundEffect('reminder-set')
    })
    const unsubscribeError = reminderDatabase.onError?.(message => setReminderStoreError(message))
    return () => {
      unsubscribeTriggered()
      unsubscribeError?.()
    }
  }, [])

  async function saveSetting(key, value) {
    try {
      if (window.mydesk?.settings) await window.mydesk.settings.save(key, value)
      else localStorage.setItem(`mydesk-${key}`, JSON.stringify(value))
      setSettingsError('')
      if (key === 'theme') {
        setTheme(value)
      }
      if (key === 'global-shortcuts') setGlobalShortcuts(value)
      if (key === 'focus-notifications-enabled') setFocusNotificationsEnabled(value)
      if (key === 'close-to-tray') setCloseToTray(value)
      if (key === 'focus-timer-always-on-top') setFocusTimerAlwaysOnTop(value)
      if (key === 'auto-backup-enabled') setAutoBackupEnabled(value)
      if (key === 'backup-directory') setBackupDirectory(value)
      if (key === 'sound-effects-enabled') setSoundEffectsEnabled(value)
      if (key === 'focus-shield-enabled') setFocusShieldEnabled(value)
      if (key === 'tracking-enabled') setTrackingEnabled(value)
      if (key === 'ui-sound-volume') setUiSoundVolume(value)
      if (key === 'alarm-tone') {
        setAlarmTone(value)
        if (value.type === 'built-in') setAlarmToneNotice('')
      }
      if (key === 'user-profile') setUserProfile(value)
      if (key === 'onboarding-state') setOnboardingState(value)
      return true
    } catch (error) {
      setSettingsError(`The setting could not be saved: ${error.message}`)
      return false
    }
  }

  async function startFocus(session) {
    if (!window.mydesk?.focus) {
      setFocusError('Live focus timers require the desktop or Android app.')
      return false
    }
    try {
      const started = await window.mydesk.focus.start(session)
      setActiveFocus(started)
      setFocusError('')
      playSoundEffect('focus-start')
      return true
    } catch (error) {
      setFocusError(`The focus session could not be started: ${error.message}`)
      return false
    }
  }

  async function finishFocus(discard = false) {
    if (!activeFocus || !window.mydesk?.focus) return false
    try {
      const finished = await window.mydesk.focus.finish(activeFocus.id, discard)
      setActiveFocus(null)
      setFocusRevision(value => value + 1)
      if (finished?.task) {
        setTasks(current => current.map(task => task.id === finished.task.id
          ? { ...task, actualMinutes: finished.task.actualMinutes }
          : task))
      }
      setFocusError('')
      return true
    } catch (error) {
      setFocusError(`The focus session could not be ended: ${error.message}`)
      return false
    }
  }

  async function showFocusTimer() {
    if (!window.mydesk?.focus) {
      setFocusError('The floating focus timer requires the desktop app.')
      return
    }
    try {
      const shown = await window.mydesk.focus.showTimer()
      if (!shown) setFocusError('There is no active focus timer to show.')
      else setFocusError('')
    } catch (error) {
      setFocusError(`The floating focus timer could not be shown: ${error.message}`)
    }
  }

  async function recordManualFocus(session) {
    if (!window.mydesk?.focus) {
      setFocusError('Manual focus logging requires the desktop or Android app.')
      return false
    }
    try {
      const saved = await window.mydesk.focus.recordManual(session)
      if (saved.task) {
        setTasks(current => current.map(task => task.id === saved.task.id
          ? { ...task, actualMinutes: saved.task.actualMinutes }
          : task))
      }
      setFocusRevision(value => value + 1)
      setFocusError('')
      return true
    } catch (error) {
      setFocusError(`Manual time could not be recorded: ${error.message}`)
      return false
    }
  }

  async function triggerBackup() {
    try {
      const result = await window.mydesk?.backups?.create()
      if (!result || result.canceled) {
        setBackupMessage('Backup canceled.')
        setBackupError('')
        return
      }
      setBackupMessage(`Backup saved to ${result.filePath.split(/[\\/]/).pop()}.`)
      setBackupError('')
    } catch (error) {
      setBackupError(`The backup could not be created: ${error.message}`)
    }
  }

  function markNotesPendingSave() {
    setNoteSaveState(window.mydesk?.notes ? 'saving' : 'saved')
  }

  const completedTasks = tasks.filter(task => displayTaskStatus(task) === 'completed').length
  const activeTasks = tasks.length - completedTasks
  const selectedNote = notes.find(note => note.id === selectedNoteId)
  const filteredTasks = useMemo(() => tasks.filter(task => {
    const status = displayTaskStatus(task)
    if (taskFilter !== 'All' && status !== taskFilter.toLowerCase()) return false
    if (!taskSearch.trim()) return true
    const query = taskSearch.toLowerCase()
    return `${task.title} ${task.category} ${task.project} ${task.goal} ${task.tags.join(' ')}`
      .toLowerCase().includes(query)
  }), [taskFilter, taskSearch, tasks])
  const filteredNotes = useMemo(() => {
    if (window.mydesk?.notes) return noteSearch.trim() ? searchResults : notes
    const query = noteSearch.trim().toLowerCase()
    return notes.filter(note => (
      !query || `${note.title} ${note.body} ${note.category} ${(note.tags || []).join(' ')}`.toLowerCase().includes(query)
    ))
  }, [noteSearch, notes, searchResults])

  function hasDependencyCycle(taskId, dependencies) {
    const tasksById = new Map(tasks.map(task => [task.id, task]))
    const visited = new Set()
    function reachesTask(id) {
      if (id === taskId) return true
      if (visited.has(id)) return false
      visited.add(id)
      return (tasksById.get(id)?.dependencies || []).some(reachesTask)
    }
    return dependencies.some(reachesTask)
  }

  function saveTask(draft) {
    const id = draft.id || createId()
    const dependencies = draft.dependencies.filter(dependency => dependency !== id)
    if (hasDependencyCycle(id, dependencies)) {
      setTaskActionError('That dependency would create a task cycle. Choose a different dependency.')
      return false
    }
    if (draft.status === 'completed') {
      const blockingDependency = tasks.find(task => dependencies.includes(task.id) && displayTaskStatus(task) !== 'completed')
      if (blockingDependency) {
        setTaskActionError(`Complete “${blockingDependency.title}” before completing this task.`)
        return false
      }
      if (draft.subtasks.some(subtask => !subtask.done)) {
        setTaskActionError('Finish or remove the remaining subtasks before completing this task.')
        return false
      }
    }
    const existing = tasks.find(task => task.id === id)
    const nextTask = normalizeTask({
      ...existing,
      ...draft,
      id,
      dependencies,
      status: draft.status || existing?.status || 'pending',
      done: (draft.status || existing?.status) === 'completed',
      originalDueDate: existing
        ? (existing.originalDueDate || existing.dueDate || draft.dueDate || '')
        : (draft.dueDate || ''),
      createdAt: existing?.createdAt || new Date().toISOString(),
      completedAt: (draft.status || existing?.status) === 'completed'
        ? (existing?.completedAt || new Date().toISOString())
        : '',
      history: existing?.history || [],
    })
    let history = nextTask.history
    if (existing && existing.dueDate !== nextTask.dueDate) {
      history = addTaskHistory({ ...nextTask, history }, 'Due date changed', existing.dueDate, nextTask.dueDate)
    }
    if (existing && existing.startDate !== nextTask.startDate) {
      history = addTaskHistory({ ...nextTask, history }, 'Start date changed', existing.startDate, nextTask.startDate)
    }
    if (existing && existing.status !== nextTask.status) {
      history = addTaskHistory({ ...nextTask, history }, `Status changed to ${nextTask.status}`)
    }
    if (!existing) history = addTaskHistory({ ...nextTask, history: [] }, 'Task created', '', nextTask.dueDate)
    setTasks(current => existing
      ? current.map(task => task.id === id ? { ...nextTask, history } : task)
      : [{ ...nextTask, history }, ...current])
    if (existing && existing.title !== nextTask.title) {
      setReminders(current => current.map(reminder => (
        reminder.sourceType === 'task' && reminder.sourceId === id
          ? { ...reminder, sourceTitle: nextTask.title }
          : reminder
      )))
    }
    setTaskActionError('')
    return true
  }

  function toggleMustWin(taskId) {
    const task = tasks.find(item => item.id === taskId)
    if (!task) return
    const today = dateKey(new Date())
    if (!task.mustWin && tasks.filter(item => item.mustWin && displayTaskStatus(item, today) !== 'completed').length >= 3) {
      setTaskActionError('Choose up to three active Must-Win outcomes.')
      return
    }
    saveTask({
      ...task,
      mustWin: !task.mustWin,
      startDate: !task.mustWin ? (task.startDate || today) : task.startDate,
    })
  }

  function createTaskFromPalette(title) {
    const text = title.trim()
    if (!text) return false
    return saveTask({
      title: text,
      status: 'pending',
      startDate: dateKey(new Date()),
      startTime: '',
      dependencies: [],
      subtasks: [],
    })
  }

  function toggleTask(id) {
    const task = tasks.find(item => item.id === id)
    if (!task) return
    if (displayTaskStatus(task) !== 'completed') {
      const blockingDependency = tasks.find(item => task.dependencies.includes(item.id) && displayTaskStatus(item) !== 'completed')
      if (blockingDependency) {
        setTaskActionError(`Complete “${blockingDependency.title}” before completing this task.`)
        return
      }
      if (task.subtasks.some(subtask => !subtask.done)) {
        setTaskActionError('Finish or remove the remaining subtasks before completing this task.')
        return
      }
    }
    const completing = displayTaskStatus(task) !== 'completed'
    playSoundEffect(completing ? 'task-complete' : 'task-undo')
    setTasks(current => current.flatMap(item => {
      if (item.id !== id) return [item]
      const updated = {
        ...item,
        status: completing ? 'completed' : 'pending',
        done: completing,
        completedAt: completing ? new Date().toISOString() : '',
        history: addTaskHistory(item, completing ? 'Task completed' : 'Task reopened'),
      }
      if (!completing || item.repeat === 'none') return [updated]
      const nextDueDate = nextRecurringDate(item.dueDate, item.repeat)
      const nextStartDate = nextRecurringDate(item.startDate, item.repeat)
      return [updated, normalizeTask({
        ...item,
        id: createId(),
        status: 'pending',
        done: false,
        dueDate: nextDueDate,
        originalDueDate: nextDueDate,
        startDate: nextStartDate,
        completedAt: '',
        actualMinutes: 0,
        subtasks: item.subtasks.map(subtask => ({ ...subtask, id: createId(), done: false })),
        dependencies: [],
        attachments: [],
        createdAt: new Date().toISOString(),
        history: [{
          id: createId(),
          at: new Date().toISOString(),
          action: 'Recurring task created',
          fromDate: '',
          toDate: nextDueDate,
        }],
      })]
    }))
    setTaskActionError('')
  }

  function deleteTask(id) {
    setTasks(current => current
      .filter(task => task.id !== id)
      .map(task => ({ ...task, dependencies: task.dependencies.filter(dependency => dependency !== id) })))
    setReminders(current => current.map(reminder => (
      reminder.sourceType === 'task' && reminder.sourceId === id && reminder.status === 'active'
        ? { ...reminder, status: 'paused', nextAt: '', nextKind: '', pausedReason: 'The linked task was deleted.', scheduleRevisionAt: new Date().toISOString() }
        : reminder
    )))
  }

  function updateTask(id, changes, action) {
    setTasks(current => current.map(task => task.id === id ? {
      ...task,
      ...changes,
      history: action ? addTaskHistory(task, action) : task.history,
    } : task))
  }

  function createNote(initialText = '') {
    const now = new Date().toISOString()
    const note = normalizeNote({
      id: createId(),
      title: initialText ? 'Quick note' : 'Untitled note',
      body: initialText,
      createdAt: now,
      updatedAt: now,
    })
    markNotesPendingSave()
    setNotes(current => [note, ...current])
    setSelectedNoteId(note.id)
    setActiveView('Notes')
    return note.id
  }

  const searchCommands = createCommandRegistry({
    navigate: view => setActiveView(view),
    openTasksView: (filter, query) => {
      setTaskFilter(filter || 'All')
      setTaskSearch(query || '')
      setActiveView('Tasks')
    },
    openGoals: () => {
      setTaskFilter('All')
      setTaskSearch('')
      setActiveView('Dashboard')
    },
    openTimeline: date => {
      setTimelineInitialDate(date || dateKey(new Date()))
      setActiveView('Timeline')
    },
    showTodayTasks: () => {
      setActiveView('Dashboard')
    },
    openCreateTask: params => {
      setPendingTaskDraft({
        title: params?.title || '',
        dueDate: params?.dueDate || '',
      })
      setActiveView('Tasks')
    },
    createNote: text => createNote(text || ''),
    openCreateReminder: params => {
      const targetDate = params?.date || dateKey(new Date())
      const targetTime = params?.time || '09:00'
      setPendingReminderDraft({
        title: params?.title || '',
        scheduledAt: `${targetDate}T${targetTime}`,
      })
      setActiveView('Reminders')
    },
    openCreateEvent: params => {
      const startTime = params?.startTime || '09:00'
      const endTime = minutesToTime(Math.min(23 * 60 + 59, timeToMinutes(startTime) + 60))
      setPendingEventDraft({
        title: params?.title || '',
        date: params?.date || dateKey(new Date()),
        startTime,
        endTime,
      })
      setActiveView('Calendar')
    },
    startFocus: minutes => {
      setActiveView('Focus')
      void startFocus({
        id: createId(),
        mode: 'focus',
        targetMinutes: Number(minutes) || 25,
        taskId: '',
        taskTitle: '',
        category: 'Deep Work',
      })
    },
  })

  function executeSearchResult(action) {
    if (!action) return
    if (action.type === 'open-task') {
      setTaskFilter('All')
      setTaskSearch(action.query || '')
      setActiveView('Tasks')
    } else if (action.type === 'open-note' && action.id) {
      setSelectedNoteId(action.id)
      setActiveView('Notes')
    } else if (action.type === 'open-timeline') {
      setTimelineInitialDate(action.date || dateKey(new Date()))
      setActiveView('Timeline')
    } else if (action.type === 'navigate' && action.view) {
      setActiveView(action.view)
    }
  }

  useEffect(() => {
    globalSearchExecutorRef.current = payload => {
      if (!payload || typeof payload !== 'object') return
      setCommandPaletteOpen(false)
      if (payload.kind === 'command') {
        const command = searchCommands.find(item => item.id === payload.commandId)
        command?.execute(payload.params || {})
      } else if (payload.kind === 'result') {
        executeSearchResult(payload.action)
      }
    }
  })

  function updateNote(field, value, noteId = selectedNoteId) {
    markNotesPendingSave()
    setNotes(current => current.map(note => (
      note.id === noteId
        ? { ...note, [field]: value, updatedAt: new Date().toISOString() }
        : note
    )))
  }

  function duplicateNote(note) {
    const now = new Date().toISOString()
    const duplicate = normalizeNote({
      ...note,
      id: createId(),
      title: `${note.title || 'Untitled note'} (copy)`,
      createdAt: now,
      updatedAt: now,
      pinned: false,
      archived: false,
      attachments: [],
      history: undefined,
      historyCount: 0,
      links: (note.links || []).map(link => ({ ...link, id: createId() })),
    })
    markNotesPendingSave()
    setNotes(current => [duplicate, ...current])
    setSelectedNoteId(duplicate.id)
    return duplicate.id
  }

  function deleteNote(id) {
    markNotesPendingSave()
    setNotes(current => current.filter(note => note.id !== id))
    if (selectedNoteId === id) {
      setSelectedNoteId(notes.find(note => note.id !== id)?.id ?? null)
    }
    window.mydesk?.notes?.delete(id).catch(error => {
      setNotesError(`The note could not be deleted: ${error.message}`)
    })
  }

  async function addNoteAttachments(noteId) {
    try {
      const attachments = await window.mydesk?.notes?.addAttachments(noteId)
      if (attachments) {
        markNotesPendingSave()
        setNotes(current => current.map(note => note.id === noteId ? { ...note, attachments } : note))
      }
    } catch (error) {
      setNotesError(`Attachments could not be added: ${error.message}`)
    }
  }

  async function removeNoteAttachment(noteId, attachmentId) {
    try {
      const attachments = await window.mydesk?.notes?.removeAttachment(noteId, attachmentId)
      if (attachments) {
        markNotesPendingSave()
        setNotes(current => current.map(note => note.id === noteId ? { ...note, attachments } : note))
      }
    } catch (error) {
      setNotesError(`The attachment could not be removed: ${error.message}`)
    }
  }

  async function openNoteAttachment(noteId, attachmentId) {
    try {
      await window.mydesk?.notes?.openAttachment(noteId, attachmentId)
    } catch (error) {
      setNotesError(`The attachment could not be opened: ${error.message}`)
    }
  }

  async function loadNoteHistory(noteId) {
    try {
      return await window.mydesk?.notes?.history(noteId) || []
    } catch (error) {
      setNotesError(`Note history could not be loaded: ${error.message}`)
      return []
    }
  }

  function updateAlarm(draft) {
    const existing = alarms.find(alarm => alarm.id === draft.id)
    const alarm = {
      ...draft,
      id: draft.id || createId(),
      createdAt: existing?.createdAt || new Date().toISOString(),
    }
    setAlarms(current => existing
      ? current.map(item => item.id === alarm.id ? alarm : item)
      : [alarm, ...current])
    setAlarmProfiles(current => [...new Set([...current, alarm.profile || 'General'])])
    setAlarmError('')
  }

  async function changeAlarm(id, action, value) {
    const database = window.mydesk?.alarms
    try {
      const updated = database
        ? await database[action](id, value)
        : (() => {
          const alarm = alarms.find(item => item.id === id)
          if (!alarm) return null
          if (action === 'setEnabled') return { ...alarm, enabled: Boolean(value) }
          if (action === 'snooze') return { ...alarm, ringingAt: '', snoozedUntil: new Date(Date.now() + value * 60_000).toISOString() }
          return { ...alarm, enabled: alarm.repeat === 'once' ? false : alarm.enabled, ringingAt: '', snoozedUntil: '' }
        })()
      if (updated) setAlarms(current => current.map(item => item.id === id ? updated : item))
      if (action === 'dismiss' || action === 'snooze') {
        activeAlarmId.current = null
        setActiveAlarm(null)
        stopAlarmTone()
      }
      setAlarmError('')
      if (database) {
        const latest = await database.load()
        setAlarmHistory(latest.history)
      }
    } catch (error) {
      setAlarmError(`The alarm could not be ${action === 'delete' ? 'deleted' : action === 'setEnabled' ? 'updated' : action === 'snooze' ? 'snoozed' : 'dismissed'}: ${error.message}`)
    }
  }

  function deleteAlarm(id) {
    window.mydesk?.alarms?.delete(id).then(() => {
      setAlarms(current => current.filter(alarm => alarm.id !== id))
      setAlarmError('')
    }).catch(error => {
      setAlarmError(`The alarm could not be deleted: ${error.message}`)
    })
    if (!window.mydesk?.alarms) setAlarms(current => current.filter(alarm => alarm.id !== id))
  }

  function saveReminder(draft) {
    const source = draft.sourceType === 'task'
      ? tasks.find(task => task.id === draft.sourceId)
      : draft.sourceType === 'event'
        ? events.find(event => event.id === draft.sourceId)
        : null
    const scheduledAt = new Date(draft.scheduledAt).toISOString()
    const existing = reminders.find(reminder => reminder.id === draft.id)
    const now = new Date().toISOString()
    const reminder = {
      ...existing,
      ...draft,
      id: existing?.id || draft.id || createId(),
      scheduledAt,
      nextAt: scheduledAt,
      nextKind: 'schedule',
      status: 'active',
      sourceTitle: source?.title || '',
      createdAt: existing?.createdAt || now,
      scheduleRevisionAt: now,
      lastNotifiedAt: '',
      lastDeliveryKind: '',
      completedAt: '',
      snoozedUntil: '',
      escalationCount: 0,
      legacyKey: existing?.legacyKey || '',
    }
    setReminders(current => existing
      ? current.map(item => item.id === reminder.id ? reminder : item)
      : [reminder, ...current])
    playSoundEffect('reminder-set')
    return true
  }

  function completeReminder(id) {
    const reminderDatabase = window.mydesk?.reminders
    if (reminderDatabase) {
      reminderDatabase.complete(id).then(updated => {
        if (updated) setReminders(current => current.map(item => item.id === id ? updated : item))
      }).catch(error => setReminderStoreError(`Reminder could not be completed: ${error.message}`))
      return
    }
    const now = new Date()
    setReminders(current => current.map(reminder => {
      if (reminder.id !== id || reminder.status !== 'active') return reminder
      if (reminder.repeat === 'none') {
        return { ...reminder, status: 'completed', completedAt: now.toISOString(), nextAt: '', nextKind: '' }
      }
      const next = new Date(reminder.scheduledAt)
      do {
        if (reminder.repeat === 'daily') next.setDate(next.getDate() + 1)
        else if (reminder.repeat === 'weekly') next.setDate(next.getDate() + 7)
        else if (reminder.repeat === 'monthly') {
          const day = next.getDate()
          next.setDate(1)
          next.setMonth(next.getMonth() + 1)
          next.setDate(Math.min(day, new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()))
        }
      } while (next <= now)
      return {
        ...reminder,
        lastCompletedAt: now.toISOString(),
        scheduledAt: next.toISOString(),
        nextAt: next.toISOString(),
        nextKind: 'schedule',
        escalationCount: 0,
        snoozedUntil: '',
      }
    }))
  }

  function snoozeReminder(id, minutes) {
    const reminderDatabase = window.mydesk?.reminders
    if (reminderDatabase) {
      reminderDatabase.snooze(id, minutes).then(updated => {
        if (updated) setReminders(current => current.map(item => item.id === id ? updated : item))
      }).catch(error => setReminderStoreError(`Reminder could not be snoozed: ${error.message}`))
      return
    }
    const snoozedUntil = new Date(Date.now() + minutes * 60_000).toISOString()
    setReminders(current => current.map(reminder => reminder.id === id
      ? { ...reminder, snoozedUntil, nextAt: snoozedUntil, nextKind: 'snooze', escalationCount: 0 }
      : reminder))
  }

  function deleteReminder(id) {
    const reminderDatabase = window.mydesk?.reminders
    if (reminderDatabase) {
      reminderDatabase.delete(id).then(() => setReminders(current => current.filter(reminder => reminder.id !== id)))
        .catch(error => setReminderStoreError(`Reminder could not be deleted: ${error.message}`))
      return
    }
    const deletedReminder = reminders.find(reminder => reminder.id === id)
    if (deletedReminder?.legacyKey) {
      const savedImports = readStorage('mydesk-reminder-legacy-imports', [])
      const imports = Array.isArray(savedImports) ? savedImports : []
      localStorage.setItem('mydesk-reminder-legacy-imports', JSON.stringify([...new Set([...imports, deletedReminder.legacyKey])]))
    }
    setReminders(current => current.filter(reminder => reminder.id !== id))
  }

  function syncEventReminders(event) {
    setReminders(current => current.map(reminder => {
      if (reminder.sourceType !== 'event' || reminder.sourceId !== event.id) return reminder
      const sourceUpdated = reminder.sourceTitle === event.title
        ? reminder
        : { ...reminder, sourceTitle: event.title }
      if (!reminder.contextRule || !['active', 'paused'].includes(reminder.status)) return sourceUpdated
      const scheduledAt = eventContextReminderAt(event, reminder.contextRule)
      if (!scheduledAt || Date.parse(scheduledAt) <= Date.now()) {
        return {
          ...sourceUpdated,
          scheduledAt: scheduledAt || reminder.scheduledAt,
          nextAt: '',
          nextKind: '',
          status: 'paused',
          pausedReason: 'The updated event no longer has a future reminder time.',
          scheduleRevisionAt: new Date().toISOString(),
        }
      }
      return {
        ...sourceUpdated,
        scheduledAt,
        nextAt: scheduledAt,
        nextKind: 'schedule',
        status: 'active',
        pausedReason: '',
        escalationCount: 0,
        scheduleRevisionAt: new Date().toISOString(),
        lastNotifiedAt: '',
        lastDeliveryKind: '',
      }
    }))
  }

  function saveEvent(event) {
    setEvents(current => {
      const exists = current.some(item => item.id === event.id)
      return exists
        ? current.map(item => item.id === event.id ? event : item)
        : [event, ...current]
    })
    syncEventReminders(event)
  }

  function deleteEvent(id) {
    setEvents(current => current.filter(event => event.id !== id))
    setReminders(current => current.map(reminder => (
      reminder.sourceType === 'event' && reminder.sourceId === id && reminder.status === 'active'
        ? { ...reminder, status: 'paused', nextAt: '', nextKind: '', pausedReason: 'The linked event was deleted.', scheduleRevisionAt: new Date().toISOString() }
        : reminder
    )))
  }

  const [greeting] = useState(() => (
    new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' })
      .format(new Date())
  ))

  const hasWindowControls = Boolean(window.mydesk?.windowControls)
  const themeSwatches = [
    { id: 'warm', label: 'Warm', color: '#e08963' },
    { id: 'calm', label: 'Calm', color: '#5c8a7b' },
    { id: 'dark', label: 'Dark', color: '#2b3436' },
    { id: 'ocean', label: 'Ocean', color: '#4d8da6' },
    { id: 'forest', label: 'Forest', color: '#5a8f62' },
  ]
  const syncLabel = noteSaveState === 'saving'
    ? 'Saving…'
    : noteSaveState === 'error'
      ? 'Save error'
      : 'All changes saved'

  return (
    <div
      className="app-shell"
      data-theme={theme}
      data-sidebar-collapsed={sidebarCollapsed}
      data-maximized={windowMaximized ? 'true' : 'false'}
      data-frameless={hasWindowControls ? 'true' : 'false'}
    >
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Icon name="brand" size={22} /></div>
          <span className="brand-name">mydesk<span className="brand-period">.</span></span>
          <button
            type="button"
            className="sidebar-toggle"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!sidebarCollapsed}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setSidebarCollapsed(collapsed => !collapsed)}
          >
            <Icon name={sidebarCollapsed ? 'sidebarExpand' : 'sidebarCollapse'} size={18} />
          </button>
        </div>
        <div className="workspace-label">YOUR WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navigation.map(item => (
            <button
              key={item.label}
              className={`nav-item ${activeView === item.label ? 'nav-item-active' : ''}`}
              aria-label={item.label}
              title={sidebarCollapsed ? item.label : undefined}
              onClick={() => setActiveView(item.label)}
              type="button"
            >
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
              {item.label === 'Tasks' && activeTasks > 0 && (
                <span className="nav-count">{activeTasks}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <div className="tip-icon"><Icon name="spark" size={17} /></div>
            <p>A little progress each day adds up.</p>
            <span>Keep going, you’re doing great.</span>
          </div>
          <div className="profile-row">
            <div className="avatar">{userProfile?.name?.trim()?.[0]?.toUpperCase() || 'M'}</div>
            <div>
              <strong>{userProfile?.name || 'My workspace'}</strong>
              <span>{userProfile?.birthday ? formatDate(`${userProfile.birthday}T00:00:00`) : 'Personal space'}</span>
            </div>
            <span className="profile-menu">···</span>
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <header
          className="topbar"
          onDoubleClick={event => {
            if (!hasWindowControls) return
            if (event.target.closest('button, input, select, a, [role="button"]')) return
            void window.mydesk.windowControls.toggleMaximize()
          }}
        >
          <div className="breadcrumb">
            <span className="topbar-brand-dot" aria-hidden="true" />
            <span>Workspace</span>
            <span className="crumb-slash">/</span>
            <strong>{activeView}</strong>
          </div>
          <div className="topbar-right">
            <button
              type="button"
              className="topbar-search-pill"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Open Command Palette (Ctrl+Alt+P or Ctrl+K)"
            >
              <Icon name="search" size={14} />
              <span>Search or run command…</span>
              <span className="topbar-kbd-group" aria-hidden="true">
                <kbd>Ctrl</kbd>
                <kbd>Alt</kbd>
                <kbd>P</kbd>
              </span>
            </button>

            <div className="topbar-theme-switcher" role="group" aria-label="Quick theme switcher">
              {themeSwatches.map(swatch => (
                <button
                  key={swatch.id}
                  type="button"
                  className={`topbar-theme-dot${theme === swatch.id ? ' is-active' : ''}`}
                  title={`${swatch.label} theme`}
                  aria-label={`Switch to ${swatch.label} theme`}
                  aria-pressed={theme === swatch.id}
                  style={{ '--swatch-color': swatch.color }}
                  onClick={() => saveSetting('theme', swatch.id)}
                />
              ))}
            </div>

            <span className={`today-label topbar-sync-pill is-${noteSaveState}`} title={syncLabel}>
              <span className="status-dot" aria-hidden="true" />
              <span className="topbar-sync-text">{syncLabel}</span>
            </span>

            {hasWindowControls && (
              <div className="window-controls" role="group" aria-label="Window controls">
                <button
                  type="button"
                  className="window-control-btn"
                  title="Minimize"
                  aria-label="Minimize window"
                  onClick={() => void window.mydesk.windowControls.minimize()}
                >
                  <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
                    <path d="M2 6h8" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="window-control-btn"
                  title={windowMaximized ? 'Restore down' : 'Maximize'}
                  aria-label={windowMaximized ? 'Restore window' : 'Maximize window'}
                  onClick={() => void window.mydesk.windowControls.toggleMaximize()}
                >
                  {windowMaximized ? (
                    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                      <rect x="2" y="4" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.15" />
                      <path d="M4 4V2.8A.8.8 0 0 1 4.8 2H9.2A.8.8 0 0 1 10 2.8V7.2A.8.8 0 0 1 9.2 8H8" stroke="currentColor" strokeWidth="1.15" />
                    </svg>
                  ) : (
                    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                      <rect x="2" y="2" width="8" height="8" rx="1.2" stroke="currentColor" strokeWidth="1.2" />
                    </svg>
                  )}
                </button>
                <button
                  type="button"
                  className="window-control-btn is-close"
                  title={closeToTray ? 'Hide to tray' : 'Close'}
                  aria-label={closeToTray ? 'Hide MyDesk to system tray' : 'Close window'}
                  onClick={() => void window.mydesk.windowControls.hideToTray()}
                >
                  <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
                    <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
            )}
          </div>
        </header>
        <div key={activeView} className={`page-content page-view-enter ${activeView === 'Dashboard' ? 'page-content-dashboard' : ''}`}>
          {taskStoreError && <div className="task-storage-error" role="alert">{taskStoreError}</div>}
          {reminderStoreError && <div className="task-storage-error" role="alert">{reminderStoreError}</div>}
          {notesError && <div className="task-storage-error" role="alert">{notesError}</div>}
          {alarmError && <div className="task-storage-error" role="alert">{alarmError}</div>}
          {settingsError && <div className="task-storage-error" role="alert">{settingsError}</div>}
          {focusError && <div className="task-storage-error" role="alert">{focusError}</div>}
          {backupError && <div className="task-storage-error" role="alert">{backupError}</div>}
          {taskActionError && <div className="task-action-error" role="alert"><span>{taskActionError}</span><button type="button" onClick={() => setTaskActionError('')}>Dismiss</button></div>}
          {activeView === 'Dashboard' && (
            <StudioDashboard
              tasks={tasks}
              notes={notes}
              events={events}
              reminders={reminders}
              alarms={alarms}
              activeFocus={activeFocus}
              focusRevision={focusRevision}
              focusShieldEnabled={focusShieldEnabled}
              wellbeingSummary={wellbeingSummary}
              focusSecondsToday={focusSecondsToday}
              wellbeingError={wellbeingError}
              eventCategories={eventCategories}
              Icon={Icon}
              onNavigate={setActiveView}
              onToggleTask={toggleTask}
              onStartFocus={startFocus}
              onFinishFocus={finishFocus}
              onSaveTask={saveTask}
              onToggleMustWin={toggleMustWin}
              onSetFocusShield={value => saveSetting('focus-shield-enabled', value)}
              onCompleteReminder={completeReminder}
              userProfile={userProfile}
              onSnoozeReminder={snoozeReminder}
              onSaveAlarm={updateAlarm}
              onOpenNote={id => {
                setSelectedNoteId(id)
                setActiveView('Notes')
              }}
              onCreateNote={createNote}
              onOpenTimelineDate={date => {
                setTimelineInitialDate(date)
                setActiveView('Timeline')
              }}
            />
          )}

          {activeView === 'Tasks' && (
            <TasksPage
              tasks={filteredTasks}
              allTasks={tasks}
              events={events}
              taskFilter={taskFilter}
              taskSearch={taskSearch}
              taskActionError={taskActionError}
              setTaskFilter={setTaskFilter}
              setTaskSearch={setTaskSearch}
              onSaveTask={saveTask}
              onUpdateTask={updateTask}
              onToggleTask={toggleTask}
              onDeleteTask={deleteTask}
              prefillDraft={pendingTaskDraft}
              onPrefillConsumed={() => setPendingTaskDraft(null)}
            />
          )}

          {activeView === 'Timeline' && (
            <TimelinePage tasks={tasks} events={events} notes={notes} reminders={reminders} alarmHistory={alarmHistory} focusRevision={focusRevision} initialDate={timelineInitialDate} />
          )}

          {activeView === 'Focus' && (
            <FocusPage
              tasks={tasks}
              activeSession={activeFocus}
              focusShieldEnabled={focusShieldEnabled}
              onSetFocusShield={value => saveSetting('focus-shield-enabled', value)}
              onStart={startFocus}
              onFinish={finishFocus}
              onShowTimer={showFocusTimer}
              onRecordManual={recordManualFocus}
            />
          )}

          {activeView === 'Reminders' && (
            <RemindersPage
              tasks={tasks}
              events={events}
              reminders={reminders}
              onSave={saveReminder}
              onComplete={completeReminder}
              onSnooze={snoozeReminder}
              onDelete={deleteReminder}
              onSetError={setReminderStoreError}
              prefillDraft={pendingReminderDraft}
              onPrefillConsumed={() => setPendingReminderDraft(null)}
            />
          )}

          {activeView === 'Calendar' && (
            <CalendarPage
              events={events}
              tasks={tasks}
              reminders={reminders}
              onSaveEvent={saveEvent}
              onDeleteEvent={deleteEvent}
              prefillDraft={pendingEventDraft}
              onPrefillConsumed={() => setPendingEventDraft(null)}
              onOpenTimeline={date => {
                setTimelineInitialDate(date)
                setActiveView('Timeline')
              }}
              onMoveItem={(item, date) => {
                if (item.type === 'task') {
                  const key = item.calendarKind === 'scheduled' ? 'startDate' : 'dueDate'
                  const prior = tasks.find(task => task.id === item.id)
                  setTasks(current => current.map(task => task.id === item.id ? {
                    ...task,
                    [key]: date,
                    history: addTaskHistory(task, key === 'startDate' ? 'Scheduled date changed' : 'Due date changed', task[key], date),
                  } : task))
                  if (prior) setTaskActionError('')
                } else {
                  const event = events.find(current => current.id === item.id)
                  if (event) {
                    const updatedEvent = { ...event, date }
                    setEvents(current => current.map(item => item.id === event.id ? updatedEvent : item))
                    syncEventReminders(updatedEvent)
                  }
                }
              }}
              onToggleTask={toggleTask}
            />
          )}

          {activeView === 'Notes' && (
            <NotesView
              allNotes={notes}
              notes={filteredNotes}
              selectedNote={selectedNote}
              quickCaptureNoteId={quickCaptureNoteId}
              noteSearch={noteSearch}
              setNoteSearch={setNoteSearch}
              onQuickCaptureEditHandled={() => setQuickCaptureNoteId(null)}
              setSelectedNoteId={setSelectedNoteId}
              onCreateNote={createNote}
              onUpdateNote={updateNote}
              onDeleteNote={deleteNote}
              onDuplicateNote={duplicateNote}
              tasks={tasks}
              events={events}
              onAddAttachments={addNoteAttachments}
              onRemoveAttachment={removeNoteAttachment}
              onOpenAttachment={openNoteAttachment}
              onLoadHistory={loadNoteHistory}
              formatDate={formatDate}
              Icon={Icon}
              saveState={noteSaveState}
              saveError={notesError}
            />
          )}

          {activeView === 'Alarms' && (
            <AlarmsPage
              alarms={alarms}
              profiles={alarmProfiles}
              history={alarmHistory}
              onSave={updateAlarm}
              onToggle={(id, enabled) => changeAlarm(id, 'setEnabled', enabled)}
              onDelete={deleteAlarm}
            />
          )}

          {activeView === 'Digital Wellbeing' && (
            <DigitalWellbeingPage
              Icon={Icon}
              trackingEnabled={trackingEnabled}
              onSetTrackingEnabled={value => saveSetting('tracking-enabled', value)}
              onNavigate={setActiveView}
            />
          )}

          {activeView === 'Settings' && (
            <SettingsPage
              theme={theme}
              onSaveSetting={saveSetting}
              globalShortcuts={globalShortcuts}
              focusNotificationsEnabled={focusNotificationsEnabled}
              closeToTray={closeToTray}
              focusTimerAlwaysOnTop={focusTimerAlwaysOnTop}
              autoBackupEnabled={autoBackupEnabled}
              backupDirectory={backupDirectory}
              soundEffectsEnabled={soundEffectsEnabled}
              uiSoundVolume={uiSoundVolume}
              alarmTone={alarmTone}
              alarmToneNotice={alarmToneNotice}
              onChooseAlarmTone={async () => {
                const result = await window.mydesk?.settings?.chooseAlarmTone?.()
                if (!result || result.canceled) return false
                setAlarmTone(result.tone)
                setAlarmToneNotice('')
                return true
              }}
              onSetError={setBackupError}
              message={backupMessage}
              setMessage={setBackupMessage}
              userProfile={userProfile}
              onOpenOnboarding={() => setOnboardingReplayOpen(true)}
              onOpenSearch={() => setCommandPaletteOpen(true)}
            />
          )}

          {!['Dashboard', 'Tasks', 'Timeline', 'Focus', 'Calendar', 'Reminders', 'Notes', 'Alarms', 'Digital Wellbeing', 'Settings'].includes(activeView) && (
            <ComingSoonPage title={activeView} />
          )}
        </div>
      </main>
      {activeAlarm && (
        <AlarmRingingOverlay
          alarm={activeAlarm}
          onSnooze={minutes => changeAlarm(activeAlarm.id, 'snooze', minutes)}
          onDismiss={() => changeAlarm(activeAlarm.id, 'dismiss')}
        />
      )}
      {focusShieldNotice && <div className="focus-shield-toast" role="status">{focusShieldNotice}</div>}
      {commandPaletteOpen && (
        <GlobalSearchPalette
          Icon={Icon}
          commands={searchCommands}
          localData={{ tasks, notes, reminders, alarms, events, alarmHistory }}
          onExecuteResult={executeSearchResult}
          onClose={() => setCommandPaletteOpen(false)}
          shortcutLabel="Ctrl+Alt+P"
        />
      )}
      {(shouldShowOnboarding({ settingsReady, onboardingState, userProfile }) || onboardingReplayOpen) && (
        <OnboardingModal
          Icon={Icon}
          globalShortcuts={globalShortcuts}
          userProfile={userProfile}
          replayMode={onboardingReplayOpen}
          onSaveProfile={profile => saveSetting('user-profile', profile)}
          onFinish={() => saveSetting('onboarding-state', createOnboardingState({ skipped: false }))}
          onSkip={() => saveSetting('onboarding-state', createOnboardingState({ skipped: true }))}
          onClose={() => setOnboardingReplayOpen(false)}
        />
      )}
    </div>
  )
}

function Dashboard({
  greeting, tasks, notes, events, reminders, alarms, activeFocus, focusRevision,
  wellbeingSummary, focusSecondsToday, wellbeingError, onNavigate, onToggleTask,
  onStartFocus, onFinishFocus, onSaveTask, onCompleteReminder, onSnoozeReminder,
  onOpenNote, onCreateNote,
}) {
  const [now, setNow] = useState(() => new Date())
  const [streamFilter, setStreamFilter] = useState('All')
  const [quickTaskTitle, setQuickTaskTitle] = useState('')
  const [quickTaskTime, setQuickTaskTime] = useState('')
  const [showAllApps, setShowAllApps] = useState(false)
  const [categoryError, setCategoryError] = useState('')
  const today = dateKey(now)
  const currentTime = localTimeKey(now.toISOString())
  const currentMinute = timeToMinutes(currentTime)
  const todayTasks = tasks.filter(task => (
    task.startDate === today || task.dueDate === today
    || (task.completedAt && localDateKey(task.completedAt) === today)
  ))
  const todayEvents = events.filter(event => eventOccursOnDate(event, today))
  const activeReminders = reminders.filter(reminder => (
    reminder.status === 'active'
    && localDateKey(reminder.nextAt || reminder.scheduledAt) === today
  ))
  const todayAlarms = alarms.filter(alarm => alarm.enabled && localDateKey(alarm.nextAt) === today)
  const openTasksLeft = tasks.filter(task => displayTaskStatus(task, today) !== 'completed').length
  const nextEvent = todayEvents
    .filter(event => event.startTime && event.startTime >= currentTime)
    .sort((left, right) => left.startTime.localeCompare(right.startTime))[0]
    || todayEvents.find(event => !event.startTime)
  const nextAlarm = alarms.filter(alarm => alarm.enabled && Date.parse(alarm.nextAt) > now.getTime())
    .sort((left, right) => left.nextAt.localeCompare(right.nextAt))[0]
  const activeGoals = [...new Set(tasks.map(task => task.goal?.trim()).filter(Boolean))]
  const visibleNotes = [...notes].sort((left, right) => (
    Number(right.pinned) - Number(left.pinned)
    || Date.parse(right.updatedAt || right.createdAt) - Date.parse(left.updatedAt || left.createdAt)
  )).slice(0, 2)
  const activities = [
    ...todayEvents.map(event => ({
      id: `event-${event.id}`,
      kind: 'event',
      title: event.title,
      sortTime: event.startTime || '00:00',
      time: event.startTime ? formatTime(event.startTime) : 'All day',
      category: event.category,
    })),
    ...todayTasks.map(task => ({
      id: `task-${task.id}`,
      kind: 'task',
      title: task.title,
      sortTime: task.startDate === today ? task.startTime || '09:00' : '23:59',
      time: task.startDate === today
        ? (task.startTime ? formatTime(task.startTime) : 'Scheduled')
        : task.dueDate === today ? 'Due today' : 'Completed',
      category: task.category,
      done: displayTaskStatus(task, today) === 'completed',
      task,
    })),
    ...activeReminders.map(reminder => {
      const time = localTimeKey(reminder.nextAt || reminder.scheduledAt)
      return {
        id: `reminder-${reminder.id}`,
        kind: 'reminder',
        title: reminder.title,
        sortTime: time,
        time: formatClock(reminder.nextAt || reminder.scheduledAt),
        reminder,
      }
    }),
    ...todayAlarms.map(alarm => ({
      id: `alarm-${alarm.id}`,
      kind: 'alarm',
      title: alarm.label,
      sortTime: localTimeKey(alarm.nextAt),
      time: formatClock(alarm.nextAt),
    })),
  ].sort((left, right) => left.sortTime.localeCompare(right.sortTime))
  const filteredActivities = activities.filter(activity => (
    streamFilter === 'All'
    || (streamFilter === 'Tasks' && activity.kind === 'task')
    || (streamFilter === 'Schedule' && activity.kind !== 'task')
  ))
  const nowIndex = filteredActivities.findIndex(activity => timeToMinutes(activity.sortTime) >= currentMinute)
  const screenSeconds = wellbeingSummary?.totalSeconds || 0
  const focusRatio = screenSeconds ? Math.round((focusSecondsToday / screenSeconds) * 100) : 0
  const categories = ['Productive', 'Browsing', 'Communication', 'Entertainment', 'Other']
  const categoryColors = {
    Productive: '#5e9b76',
    Browsing: '#5f83b8',
    Communication: '#a8749c',
    Entertainment: '#dc825d',
    Other: '#989c94',
  }
  const categorySeconds = category => (wellbeingSummary?.byCategory || [])
    .filter(item => item.category === category || (category === 'Productive' && item.category === 'Deep Work'))
    .reduce((total, item) => total + item.seconds, 0)
  const topApps = [...(wellbeingSummary?.apps || [])].sort((left, right) => right.seconds - left.seconds).slice(0, 3)
  const longestAppSeconds = topApps[0]?.seconds || 0
  const secondsRemaining = activeFocus
    ? activeFocus.pausedAt
      ? activeFocus.pausedRemainingSeconds
      : Math.max(0, Math.ceil((Date.parse(activeFocus.plannedEndAt) - now.getTime()) / 1000))
    : 0
  const greetingText = now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening'
  const formattedDate = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' }).format(now)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  function addQuickTask(event) {
    event.preventDefault()
    const title = quickTaskTitle.trim()
    if (!title) return
    const saved = onSaveTask({
      title,
      status: 'pending',
      startDate: today,
      startTime: quickTaskTime,
      dependencies: [],
      subtasks: [],
    })
    if (saved) {
      setQuickTaskTitle('')
      setQuickTaskTime('')
    }
  }

  async function changeAppCategory(processName, category) {
    setCategoryError('')
    try {
      await window.mydesk?.wellbeing?.setAppCategory(processName, category)
    } catch (error) {
      setCategoryError(`App category could not be updated: ${error.message}`)
    }
  }

  const rowForActivity = activity => {
    const color = eventCategories.find(item => item.name === activity.category)?.color || '#a4a59e'
    return (
      <article
        key={activity.id}
        className={`day-stream-row day-stream-${activity.kind} ${activity.done ? 'day-stream-done' : ''}`}
        style={{ '--activity-accent': color }}
      >
        {activity.kind === 'task'
          ? <button type="button" className="day-stream-checkbox" aria-label={`${activity.done ? 'Reopen' : 'Complete'} ${activity.title}`} aria-pressed={activity.done} onClick={() => onToggleTask(activity.task.id)} />
          : <span className="day-stream-dot" aria-hidden="true" />}
        <time className="tabular-nums">{activity.time}</time>
        <div className="day-stream-copy"><strong>{activity.title}</strong><small>{activity.kind}{activity.category ? ` · ${activity.category}` : ''}</small></div>
        {activity.kind === 'reminder' && (
          <div className="day-stream-actions">
            <button type="button" onClick={() => onSnoozeReminder(activity.reminder.id, 10)}>10m</button>
            <button type="button" onClick={() => onCompleteReminder(activity.reminder.id)}>Done</button>
          </div>
        )}
      </article>
    )
  }

  return (
    <>
      <section className="command-strip">
        <div className="command-greeting">
          <p className="eyebrow">YOUR DAY, AT A GLANCE</p>
          <h1>{greetingText}<span>.</span></h1>
          <div className="command-meta">
            <span className="date-pill"><Icon name="calendar" size={15} />{formattedDate || greeting}</span>
            <span>{openTasksLeft} tasks left · {nextEvent ? <>Next event at <time className="tabular-nums">{nextEvent.startTime ? formatTime(nextEvent.startTime) : 'any time'}</time></> : 'No more events today'}</span>
          </div>
        </div>
        <div className="command-actions">
          <div className={`mini-focus-pill ${activeFocus ? 'mini-focus-active' : ''}`}>
            {activeFocus ? (
              <>
                <strong className="tabular-nums">{String(Math.floor(secondsRemaining / 60)).padStart(2, '0')}:{String(secondsRemaining % 60).padStart(2, '0')}</strong>
                <span>{activeFocus.taskTitle || (activeFocus.mode === 'break' ? 'Break session' : 'Focus session')}</span>
                <button type="button" onClick={() => onFinishFocus(false)}>Finish</button>
              </>
            ) : (
              <button type="button" onClick={() => onStartFocus({
                id: createId(),
                mode: 'focus',
                targetMinutes: 25,
                taskId: '',
                taskTitle: '',
                category: 'Deep Work',
              })}><Icon name="spark" size={16} /> Start 25m Focus</button>
            )}
          </div>
          <div className="next-alarm-chip"><Icon name="clock" size={15} /><span>Next alarm</span><strong className="tabular-nums">{nextAlarm ? formatDateTimeCompact(nextAlarm.nextAt) : 'None set'}</strong></div>
        </div>
      </section>

      <section className="dashboard-bento">
        <article className="surface-card day-stream-card">
          <header className="section-heading day-stream-heading">
            <div><p className="eyebrow">YOUR SCHEDULE</p><h2>Today’s stream</h2></div>
            <div className="day-stream-controls">
              <div className="day-stream-filters" role="group" aria-label="Filter day stream">
                {['All', 'Tasks', 'Schedule'].map(filter => <button type="button" key={filter} className={streamFilter === filter ? 'active' : ''} aria-pressed={streamFilter === filter} onClick={() => setStreamFilter(filter)}>{filter}</button>)}
              </div>
              <button type="button" className="text-link" onClick={() => onNavigate('Timeline')}>Timeline <Icon name="arrow" size={14} /></button>
            </div>
          </header>
          <form className="day-quick-add" onSubmit={addQuickTask}>
            <Icon name="plus" size={17} />
            <input aria-label="Add a task for today" placeholder="+ Add a task for today…" value={quickTaskTitle} onChange={event => setQuickTaskTitle(event.target.value)} />
            <input aria-label="Optional task time" type="time" value={quickTaskTime} onChange={event => setQuickTaskTime(event.target.value)} />
            <button type="submit">Add</button>
          </form>
          <div className="day-stream-list">
            {filteredActivities.length ? filteredActivities.map((activity, index) => (
              <Fragment key={activity.id}>
                {index === nowIndex && <div className="day-stream-now"><span>NOW</span><i /></div>}
                {rowForActivity(activity)}
              </Fragment>
            )) : <><p className="day-stream-empty">No items in this part of your day yet.</p><div className="day-stream-now"><span>NOW</span><i /></div></>}
            {filteredActivities.length > 0 && nowIndex < 0 && <div className="day-stream-now"><span>NOW</span><i /></div>}
          </div>
        </article>

        <div className="dashboard-right-column">
          <article className="surface-card wellbeing-card">
            <header className="section-heading">
              <div><p className="eyebrow">YOUR DIGITAL DAY</p><h2>Digital wellbeing</h2></div>
              <button type="button" className="text-link" onClick={() => setShowAllApps(true)}>All apps <Icon name="arrow" size={14} /></button>
            </header>
            {wellbeingError && <p className="wellbeing-error" role="alert">{wellbeingError}</p>}
            <div className="wellbeing-total">
              <strong className="tabular-nums">{formatDuration(screenSeconds)}</strong>
              <span className="focus-ratio-pill">{focusRatio}% Intentional Focus</span>
            </div>
            <p className="wellbeing-reset">Active screen time today · Resets at 12:00 AM</p>
            <div className="wellbeing-segment-bar" aria-label="Screen time by category">
              {categories.map(category => {
                const seconds = categorySeconds(category)
                return <span key={category} className={`wellbeing-segment wellbeing-segment-${category.toLowerCase().replaceAll(' ', '-')}`} style={{ width: `${screenSeconds ? (seconds / screenSeconds) * 100 : 0}%`, backgroundColor: categoryColors[category] }} title={`${category}: ${formatDuration(seconds)}`} />
              })}
            </div>
            <div className="wellbeing-legend">
              {categories.map(category => <div key={category}><i style={{ backgroundColor: categoryColors[category] }} /><span>{category}</span><strong className="tabular-nums">{formatDuration(categorySeconds(category))}</strong></div>)}
            </div>
            <div className="wellbeing-apps">
              {topApps.length ? topApps.map(app => (
                <div className="wellbeing-app-row" key={app.processName}>
                  <div className="wellbeing-app-label"><strong>{app.appName || app.processName}</strong><span className="tabular-nums">{formatDuration(app.seconds)}</span></div>
                  <div className="wellbeing-app-track"><i style={{ width: `${longestAppSeconds ? (app.seconds / longestAppSeconds) * 100 : 0}%` }} /></div>
                </div>
              )) : <p className="wellbeing-empty">Usage will appear here as you use your apps.</p>}
            </div>
          </article>

          <article className="surface-card goals-notes-card">
            <div className="goals-section">
              <header className="section-heading"><div><p className="eyebrow">SMALL STEPS, BIG PICTURE</p><h2>Active goals</h2></div></header>
              {activeGoals.length ? <div className="goal-chips">{activeGoals.slice(0, 4).map(goal => {
                const goalTasks = tasks.filter(task => task.goal?.trim() === goal)
                const done = goalTasks.filter(task => displayTaskStatus(task, today) === 'completed').length
                return <span className="goal-chip" key={goal}><strong>{goal}</strong><small>{done}/{goalTasks.length}</small></span>
              })}</div> : <p className="wellbeing-empty">Add goals to your tasks to track progress here.</p>}
            </div>
            <div className="quick-notes-section">
              <header className="section-heading">
                <div><p className="eyebrow">THOUGHTS &amp; IDEAS</p><h2>Quick notes</h2></div>
                <button type="button" className="icon-button" aria-label="Create a note" onClick={onCreateNote}><Icon name="plus" size={17} /></button>
              </header>
              {visibleNotes.length ? visibleNotes.map(note => (
                <button type="button" className="quick-note-row" key={note.id} onClick={() => onOpenNote(note.id)}>
                  <Icon name={note.pinned ? 'pin' : 'edit'} size={15} />
                  <span><strong>{note.title || 'Untitled note'}</strong><small>{note.body || 'Nothing written yet'}</small></span>
                  <Icon name="arrow" size={14} />
                </button>
              )) : <p className="wellbeing-empty">No notes yet. Save a thought for later.</p>}
              <button type="button" className="notes-link" onClick={() => onNavigate('Notes')}>Open Notes <Icon name="arrow" size={14} /></button>
            </div>
          </article>
        </div>
      </section>
      <footer className="page-footer">A calm space to get things done <span>·</span> Made for you</footer>

      {showAllApps && (
        <div className="wellbeing-modal-backdrop" role="presentation" onClick={event => {
          if (event.target === event.currentTarget) setShowAllApps(false)
        }}>
          <section className="wellbeing-modal surface-card" role="dialog" aria-modal="true" aria-labelledby="wellbeing-modal-title">
            <header className="section-heading"><div><p className="eyebrow">TODAY’S USAGE</p><h2 id="wellbeing-modal-title">All tracked apps</h2></div><button type="button" className="icon-button" aria-label="Close apps list" onClick={() => setShowAllApps(false)}>×</button></header>
            {categoryError && <p className="wellbeing-error" role="alert">{categoryError}</p>}
            {(wellbeingSummary?.apps || []).length ? wellbeingSummary.apps.map(app => (
              <div className="wellbeing-modal-row" key={app.processName}>
                <span><strong>{app.appName || app.processName}</strong><small>{app.processName} · <span className="tabular-nums">{formatDuration(app.seconds)}</span></small></span>
                <select aria-label={`Category for ${app.appName || app.processName}`} value={app.category} onChange={event => changeAppCategory(app.processName, event.target.value)}>
                  {categories.map(category => <option key={category}>{category}</option>)}
                </select>
              </div>
            )) : <p className="wellbeing-empty">No apps have been tracked today.</p>}
          </section>
        </div>
      )}
    </>
  )
}

function SummaryCard({ icon, label, value, detail, color }) {
  return (
    <div className="summary-card">
      <span className={`summary-icon summary-${color}`}><Icon name={icon} size={18} /></span>
      <div className="summary-number">{value}</div>
      <div className="summary-label">{label}</div>
      <div className="summary-detail">{detail}</div>
    </div>
  )
}

function TaskRow({ task, onToggle, onDelete }) {
  return (
    <div className={`task-row ${task.done ? 'task-row-done' : ''}`}>
      <button
        type="button"
        className={`task-checkbox ${task.done ? 'task-checkbox-checked' : ''}`}
        aria-label={task.done ? `Mark ${task.title} as not done` : `Complete ${task.title}`}
        onClick={() => onToggle(task.id)}
      >
        {task.done && <Icon name="check" size={14} />}
      </button>
      <span className="task-title">{task.title}</span>
      {task.dueDate && <span className="task-due-date">{formatDate(parseDateKey(task.dueDate))}</span>}
      {onDelete && <button type="button" className="row-delete" aria-label={`Delete ${task.title}`} onClick={() => onDelete(task.id)}><Icon name="trash" size={16} /></button>}
    </div>
  )
}

function TasksPage({ tasks, allTasks, events, taskFilter, taskSearch, taskActionError, setTaskFilter, setTaskSearch, onSaveTask, onUpdateTask, onToggleTask, onDeleteTask, prefillDraft, onPrefillConsumed }) {
  const [formOpen, setFormOpen] = useState(false)
  const [editingTask, setEditingTask] = useState(null)

  useEffect(() => {
    if (!prefillDraft) return
    setEditingTask({
      title: prefillDraft.title || '',
      dueDate: prefillDraft.dueDate || '',
    })
    setFormOpen(true)
    onPrefillConsumed?.()
  }, [prefillDraft, onPrefillConsumed])

  function openTaskForm(task = null) {
    setEditingTask(task)
    setFormOpen(true)
  }

  function submitTask(task) {
    if (onSaveTask(task)) setFormOpen(false)
  }

  return (
    <>
      <section className="page-title-row tasks-title-row">
        <div><p className="eyebrow">MAKE IT HAPPEN</p><h1>Your tasks<span>.</span></h1><p className="welcome-subtitle">Small steps make big things feel possible.</p></div>
        <button type="button" className="primary-button" onClick={() => openTaskForm()}><Icon name="plus" size={16} /> New task</button>
      </section>

      <section className="surface-card task-list-card task-manager-card">
        <div className="task-manager-toolbar">
          <div className="list-toolbar">
            <div><h2>All tasks</h2><span>{tasks.length} {tasks.length === 1 ? 'item' : 'items'}</span></div>
            <div className="filter-tabs" role="group" aria-label="Filter tasks">
              {['All', 'Pending', 'Postponed', 'Overdue', 'Completed'].map(filter => (
                <button type="button" key={filter} className={taskFilter === filter ? 'filter-active' : ''} onClick={() => setTaskFilter(filter)}>{filter}</button>
              ))}
            </div>
          </div>
          <label className="task-search-field"><Icon name="search" size={16} /><input aria-label="Search tasks" value={taskSearch} onChange={event => setTaskSearch(event.target.value)} placeholder="Search title, tag, project..." /></label>
        </div>
        {tasks.length ? (
          <div className="task-manager-list">
            {tasks.map(task => (
              <TaskCard
                key={task.id}
                task={task}
                allTasks={allTasks}
                onEdit={() => openTaskForm(task)}
                onToggle={onToggleTask}
                onUpdate={onUpdateTask}
                onDelete={() => {
                  if (window.confirm(`Delete “${task.title}” and its task history?`)) onDeleteTask(task.id)
                }}
              />
            ))}
          </div>
        ) : (
          <div className="empty-state"><span className="empty-state-icon"><Icon name="check" size={23} /></span><h3>Nothing on this list</h3><p>No tasks match this view. Create one when you’re ready.</p></div>
        )}
      </section>
      {formOpen && <TaskEditorModal task={editingTask} allTasks={allTasks} events={events} error={taskActionError} onClose={() => setFormOpen(false)} onSave={submitTask} />}
    </>
  )
}

function TaskCard({ task, allTasks, onEdit, onToggle, onUpdate, onDelete }) {
  const [historyOpen, setHistoryOpen] = useState(false)
  const status = displayTaskStatus(task)
  const blockedBy = task.dependencies
    .map(id => allTasks.find(item => item.id === id))
    .filter(item => item && displayTaskStatus(item) !== 'completed')
  const subtaskProgress = task.subtasks.length
    ? task.subtasks.filter(subtask => subtask.done).length
    : 0

  return (
    <article className={`task-manager-item task-status-${status}`}>
      <div className="task-manager-main">
        <button
          type="button"
          className={`task-checkbox ${status === 'completed' ? 'task-checkbox-checked' : ''}`}
          aria-label={status === 'completed' ? `Reopen ${task.title}` : `Complete ${task.title}`}
          onClick={() => onToggle(task.id)}
        >
          {status === 'completed' && <Icon name="check" size={14} />}
        </button>
        <div className="task-manager-copy">
          <strong className="task-manager-title">{task.title}</strong>
          <div className="task-manager-meta">
            <span className={`task-priority priority-${task.priority.toLowerCase()}`}>{task.priority}</span>
            <span className={`task-status-label task-status-label-${status}`}>{status}</span>
            {task.startDate && <span>Starts {formatDate(parseDateKey(task.startDate))}{task.startTime ? ` · ${formatTime(task.startTime)}` : ''}</span>}
            {task.dueDate && <span>Due {formatDate(parseDateKey(task.dueDate))}</span>}
            <span>{task.category}</span>
          </div>
          {task.tags.length > 0 && <div className="task-tags">{task.tags.map(tag => <span key={tag}>#{tag}</span>)}</div>}
          {blockedBy.length > 0 && <div className="task-blocked-note">Waiting for {blockedBy.map(item => item.title).join(', ')}</div>}
        </div>
        <div className="task-manager-actions">
          <button type="button" className="icon-button" aria-label={`Edit ${task.title}`} onClick={onEdit}><Icon name="edit" size={16} /></button>
          <button type="button" className="row-delete" aria-label={`Delete ${task.title}`} onClick={onDelete}><Icon name="trash" size={16} /></button>
        </div>
      </div>

      {(task.subtasks.length > 0 || task.estimatedMinutes || task.actualMinutes || task.project || task.goal || task.eventId || task.notes || task.attachments.length > 0) && (
        <div className="task-manager-details">
          {task.subtasks.length > 0 && (
            <div className="task-subtasks">
              <span className="task-detail-caption">Checklist {subtaskProgress}/{task.subtasks.length}</span>
              {task.subtasks.map(subtask => (
                <label key={subtask.id} className={`task-subtask ${subtask.done ? 'task-subtask-done' : ''}`}>
                  <input type="checkbox" checked={subtask.done} onChange={event => onUpdate(task.id, {
                    subtasks: task.subtasks.map(item => item.id === subtask.id ? { ...item, done: event.target.checked } : item),
                  })} />
                  <span>{subtask.title}</span>
                </label>
              ))}
            </div>
          )}
          <div className="task-detail-pills">
            {task.estimatedMinutes && <span>Estimate {task.estimatedMinutes} min</span>}
            <label className="task-actual-time">Actual <input type="number" min="0" aria-label={`Actual minutes for ${task.title}`} value={task.actualMinutes} onChange={event => onUpdate(task.id, { actualMinutes: Number(event.target.value) })} /> min</label>
            {task.project && <span>Project: {task.project}</span>}
            {task.goal && <span>Goal: {task.goal}</span>}
            {task.eventId && <span>Linked event: {task.eventId}</span>}
            {task.repeat !== 'none' && <span>Repeats {task.repeat}</span>}
          </div>
          {task.notes && <p className="task-notes-preview">{task.notes}</p>}
          {task.attachments.length > 0 && (
            <div className="task-attachments">
              {task.attachments.map(file => <a key={file.id} download={file.name} href={file.dataUrl}>{file.name}</a>)}
            </div>
          )}
        </div>
      )}

      <div className="task-manager-footer">
        {task.dependencies.length > 0 && <span>{task.dependencies.length} prerequisite{task.dependencies.length === 1 ? '' : 's'}</span>}
        <button type="button" className="task-history-toggle" onClick={() => setHistoryOpen(open => !open)}>{historyOpen ? 'Hide history' : `History (${task.history.length})`}</button>
      </div>
      {historyOpen && (
        <ol className="task-history-list">
          <li><span>Original due date</span><time>{task.originalDueDate ? formatDate(parseDateKey(task.originalDueDate)) : 'Not set'}</time></li>
          {task.history.map(item => (
            <li key={item.id}>
              <span>{item.action}{item.fromDate !== item.toDate && (item.fromDate || item.toDate) ? ` · ${item.fromDate ? formatDate(parseDateKey(item.fromDate)) : 'No date'} → ${item.toDate ? formatDate(parseDateKey(item.toDate)) : 'No date'}` : ''}</span>
              <time>{formatDate(new Date(item.at))}</time>
            </li>
          ))}
        </ol>
      )}
    </article>
  )
}

function TaskEditorModal({ task, allTasks, events, error, onClose, onSave }) {
  const [draft, setDraft] = useState(() => normalizeTask(task || { title: '', status: 'pending' }))
  const [subtaskDraft, setSubtaskDraft] = useState('')
  const [attachmentError, setAttachmentError] = useState('')
  const dateError = (draft.startDate && draft.dueDate && draft.dueDate < draft.startDate)
    || (draft.repeat !== 'none' && !draft.startDate && !draft.dueDate)
  const candidates = allTasks.filter(item => item.id !== task?.id)

  function update(field, value) {
    setDraft(current => ({ ...current, [field]: value }))
  }

  function addSubtask(event) {
    event.preventDefault()
    const title = subtaskDraft.trim()
    if (!title) return
    update('subtasks', [...draft.subtasks, { id: createId(), title, done: false }])
    setSubtaskDraft('')
  }

  async function addAttachments(event) {
    const files = Array.from(event.target.files || [])
    const invalidFile = files.find(file => file.size > 2 * 1024 * 1024)
    if (invalidFile) {
      setAttachmentError(`${invalidFile.name} is larger than the 2 MB per-file limit.`)
      event.target.value = ''
      return
    }
    try {
      const attachments = await Promise.all(files.map(file => new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve({
          id: createId(),
          name: file.name,
          size: file.size,
          type: file.type || 'application/octet-stream',
          dataUrl: reader.result,
        })
        reader.onerror = () => reject(reader.error || new Error(`Unable to read ${file.name}.`))
        reader.readAsDataURL(file)
      })))
      update('attachments', [...draft.attachments, ...attachments])
      setAttachmentError('')
    } catch (error) {
      setAttachmentError(`Attachment could not be added: ${error.message}`)
    }
    event.target.value = ''
  }

  return (
    <div className="task-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
      <form className="task-editor-modal" onSubmit={event => { event.preventDefault(); onSave({ ...draft, title: draft.title.trim() }) }}>
        <div className="task-editor-heading">
          <div><p className="eyebrow">TASK DETAILS</p><h2>{task ? 'Edit task' : 'Create a task'}</h2></div>
          <button type="button" className="icon-button" aria-label="Close task form" onClick={onClose}>×</button>
        </div>
        <label className="task-form-field task-form-title"><span>Task title</span><input autoFocus required maxLength={180} value={draft.title} onChange={event => update('title', event.target.value)} placeholder="What needs to get done?" /></label>
        <div className="task-form-grid">
          <label className="task-form-field"><span>Start date</span><input type="date" value={draft.startDate} onChange={event => update('startDate', event.target.value)} /></label>
          <label className="task-form-field"><span>Start time (AM/PM)</span><input type="time" lang="en-US" step="60" value={draft.startTime} onChange={event => update('startTime', event.target.value)} /></label>
          <label className="task-form-field"><span>Due date</span><input type="date" value={draft.dueDate} onChange={event => update('dueDate', event.target.value)} /></label>
          <label className="task-form-field"><span>Priority</span><select value={draft.priority} onChange={event => update('priority', event.target.value)}>{taskPriorities.map(priority => <option key={priority}>{priority}</option>)}</select></label>
          <label className="task-form-field"><span>Status</span><select value={draft.status} onChange={event => update('status', event.target.value)}>{taskStatuses.map(status => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}</select></label>
          <label className="task-form-field"><span>Category</span><input maxLength={40} value={draft.category} onChange={event => update('category', event.target.value)} /></label>
          <label className="task-form-field"><span>Tags (comma-separated)</span><input value={draft.tags.join(', ')} onChange={event => update('tags', event.target.value.split(',').map(tag => tag.trim()).filter(Boolean))} placeholder="planning, focus" /></label>
          <label className="task-form-field"><span>Repeat</span><select value={draft.repeat} onChange={event => update('repeat', event.target.value)}><option value="none">Does not repeat</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></label>
          <label className="task-form-field"><span>Estimated minutes</span><input type="number" min="0" value={draft.estimatedMinutes} onChange={event => update('estimatedMinutes', event.target.value === '' ? '' : Number(event.target.value))} /></label>
          <label className="task-form-field"><span>Actual minutes</span><input type="number" min="0" value={draft.actualMinutes} onChange={event => update('actualMinutes', Number(event.target.value))} /></label>
          <label className="task-form-field"><span>Project</span><input maxLength={80} value={draft.project} onChange={event => update('project', event.target.value)} placeholder="Optional project" /></label>
          <label className="task-form-field"><span>Goal</span><input maxLength={80} value={draft.goal} onChange={event => update('goal', event.target.value)} placeholder="Optional goal" /></label>
          <label className="task-form-field"><span>Related event</span><select value={draft.eventId} onChange={event => update('eventId', event.target.value)}><option value="">None</option>{events.map(item => <option key={item.id} value={item.id}>{item.title} · {formatDate(parseDateKey(item.date))}</option>)}</select></label>
        </div>
        {dateError && <p className="task-form-error">{draft.startDate && draft.dueDate && draft.dueDate < draft.startDate ? 'The start date must be on or before the due date.' : 'A recurring task needs a start or due date.'}</p>}

        <section className="task-form-section">
          <div className="task-form-section-heading"><strong>Subtasks & checklist</strong><span>{draft.subtasks.filter(item => item.done).length}/{draft.subtasks.length}</span></div>
          <div className="subtask-entry"><input aria-label="New subtask" value={subtaskDraft} onChange={event => setSubtaskDraft(event.target.value)} placeholder="Add a checklist item" /><button type="button" className="calendar-today" onClick={addSubtask}>Add</button></div>
          {draft.subtasks.map(item => (
            <div className="task-form-subtask" key={item.id}>
              <label><input type="checkbox" checked={item.done} onChange={event => update('subtasks', draft.subtasks.map(subtask => subtask.id === item.id ? { ...subtask, done: event.target.checked } : subtask))} /><span>{item.title}</span></label>
              <button type="button" aria-label={`Remove ${item.title}`} onClick={() => update('subtasks', draft.subtasks.filter(subtask => subtask.id !== item.id))}>×</button>
            </div>
          ))}
        </section>

        <section className="task-form-section">
          <div className="task-form-section-heading"><strong>Dependencies</strong><span>Complete these first</span></div>
          <div className="task-dependency-list">
            {candidates.map(item => (
              <label key={item.id}><input type="checkbox" checked={draft.dependencies.includes(item.id)} onChange={event => update('dependencies', event.target.checked ? [...draft.dependencies, item.id] : draft.dependencies.filter(id => id !== item.id))} /><span>{item.title}</span><small>{displayTaskStatus(item)}</small></label>
            ))}
            {!candidates.length && <span className="task-form-hint">Add another task to create a dependency.</span>}
          </div>
        </section>

        <label className="task-form-field task-form-notes"><span>Notes</span><textarea rows="3" maxLength={3000} value={draft.notes} onChange={event => update('notes', event.target.value)} placeholder="Context, details, or links" /></label>
        <section className="task-form-section">
          <div className="task-form-section-heading"><strong>Attachments</strong><span>Up to 2 MB per file</span></div>
          <input type="file" multiple onChange={addAttachments} />
          {attachmentError && <p className="task-form-error">{attachmentError}</p>}
          {draft.attachments.map(file => <div className="task-form-attachment" key={file.id}><span>{file.name} · {(file.size / 1024).toFixed(0)} KB</span><button type="button" onClick={() => update('attachments', draft.attachments.filter(item => item.id !== file.id))}>Remove</button></div>)}
        </section>
        <div className="task-editor-actions">
          <button type="button" className="calendar-today" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary-button" disabled={!draft.title.trim() || Boolean(dateError)}>Save task</button>
        </div>
        {error && <p className="task-form-error" role="alert">{error}</p>}
      </form>
    </div>
  )
}

function getTimelineSummary(activities) {
  const taskIds = new Set(activities
    .filter(activity => activity.kind === 'task' || (activity.kind === 'activity' && activity.status === 'completed'))
    .map(activity => activity.taskId))
  const completedTaskIds = new Set(activities
    .filter(activity => activity.status === 'completed' && activity.taskId)
    .map(activity => activity.taskId))
  return {
    tasks: taskIds.size,
    completed: completedTaskIds.size,
    events: activities.filter(activity => activity.kind === 'event').length,
    reminders: activities.filter(activity => activity.kind === 'reminder').length,
    alarms: activities.filter(activity => activity.kind === 'alarm').length,
    notes: activities.filter(activity => activity.kind === 'note').length,
    focus: activities.filter(activity => activity.kind === 'focus').length,
    changes: activities.filter(activity => activity.kind === 'activity' && activity.status === 'changed').length,
  }
}

function TimelineSummary({ activities, label }) {
  const summary = getTimelineSummary(activities)
  return (
    <section className="timeline-summary surface-card" aria-label={`${label} summary`}>
      <div className="timeline-summary-heading"><span>{label}</span><strong>{summary.completed} of {summary.tasks} tasks complete</strong></div>
      <div className="timeline-progress-track"><span style={{ width: `${summary.tasks ? Math.min(100, Math.round(summary.completed / summary.tasks * 100)) : 0}%` }} /></div>
      <div className="timeline-summary-counts">
        <span><b>{summary.tasks}</b> tasks</span>
        <span><b>{summary.events}</b> events</span>
        <span><b>{summary.reminders}</b> {summary.reminders === 1 ? 'reminder' : 'reminders'}</span>
        <span><b>{summary.alarms}</b> {summary.alarms === 1 ? 'alarm' : 'alarms'}</span>
        <span><b>{summary.notes}</b> notes</span>
        <span><b>{summary.focus}</b> focus sessions</span>
        <span><b>{summary.changes}</b> schedule changes</span>
      </div>
    </section>
  )
}

function formatDuration(seconds) {
  const totalMinutes = Math.max(0, Math.floor(seconds / 60))
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`
}

function FocusPage({ tasks, activeSession, focusShieldEnabled, onSetFocusShield, onStart, onFinish, onShowTimer, onRecordManual }) {
  const [mode, setMode] = useState('focus')
  const [duration, setDuration] = useState(25)
  const [taskId, setTaskId] = useState('')
  const [now, setNow] = useState(() => new Date().getTime())
  const [history, setHistory] = useState([])
  const [dailyTotal, setDailyTotal] = useState(0)
  const [weeklySummary, setWeeklySummary] = useState({ totalSeconds: 0, byCategory: [] })
  const [historyError, setHistoryError] = useState('')
  const [manualStart, setManualStart] = useState(() => localDateTimeValue(new Date(Date.now() - 25 * 60_000)))
  const [manualEnd, setManualEnd] = useState(() => localDateTimeValue(new Date()))
  const [manualTaskId, setManualTaskId] = useState('')
  const [manualCategory, setManualCategory] = useState('Personal')
  const [manualSaving, setManualSaving] = useState(false)
  const [manualFormError, setManualFormError] = useState('')
  const [revision, setRevision] = useState(0)
  const [scheduledBlocks, setScheduledBlocks] = useState(() => {
    const saved = readStorage('mydesk-focus-schedule', [])
    return Array.isArray(saved) ? saved : []
  })
  const [scheduledReady, setScheduledReady] = useState(() => !window.mydesk?.focus?.scheduled)
  const [scheduledError, setScheduledError] = useState('')
  const [scheduledDraft, setScheduledDraft] = useState(null)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const database = window.mydesk?.focus
    if (!database?.scheduled) return undefined
    let active = true
    database.scheduled().then(saved => {
      if (!active) return
      setScheduledBlocks(saved)
      setScheduledReady(true)
      setScheduledError('')
    }).catch(error => {
      if (active) {
        setScheduledReady(true)
        setScheduledError(`Scheduled focus sessions could not be loaded: ${error.message}`)
      }
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const database = window.mydesk?.focus
    if (!database) return undefined
    let active = true
    const today = new Date()
    const todayStart = new Date(today)
    todayStart.setHours(0, 0, 0, 0)
    const tomorrow = new Date(todayStart)
    tomorrow.setDate(tomorrow.getDate() + 1)
    const weekStart = new Date(todayStart)
    weekStart.setDate(weekStart.getDate() - 6)
    Promise.all([
      database.history(weekStart.toISOString(), tomorrow.toISOString()),
      database.summary(todayStart.toISOString(), tomorrow.toISOString()),
      database.summary(weekStart.toISOString(), tomorrow.toISOString()),
    ]).then(([sessions, daily, weekly]) => {
      if (!active) return
      setHistory(sessions)
      setDailyTotal(daily.totalSeconds)
      setWeeklySummary(weekly)
      setHistoryError('')
    }).catch(loadError => {
      if (active) setHistoryError(`Focus history could not be loaded: ${loadError.message}`)
    })
    return () => { active = false }
  }, [revision])

  const selectedTask = tasks.find(task => task.id === taskId)
  const trackedTask = activeSession?.taskId ? tasks.find(task => task.id === activeSession.taskId) : selectedTask
  const remaining = activeSession
    ? activeSession.pausedAt
      ? activeSession.pausedRemainingSeconds
      : Math.max(0, Math.ceil((Date.parse(activeSession.plannedEndAt) - now) / 1000))
    : duration * 60
  const progress = activeSession
    ? Math.min(100, Math.max(0, 100 - remaining / (activeSession.targetMinutes * 60) * 100))
    : 0

  async function beginSession() {
    const task = mode === 'focus' ? selectedTask : null
    const started = await onStart({
      id: createId(),
      mode,
      targetMinutes: duration,
      taskId: task?.id || '',
      taskTitle: task?.title || '',
      category: task?.category || 'Personal',
    })
    if (started) setRevision(value => value + 1)
  }

  async function saveScheduledBlock(event) {
    event.preventDefault()
    const scheduledAt = new Date(scheduledDraft.scheduledAt)
    if (!Number.isFinite(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) {
      setScheduledError('Choose a future date and time for this focus session.')
      return
    }
    const task = tasks.find(item => item.id === scheduledDraft.taskId)
    const block = {
      ...scheduledDraft,
      id: scheduledDraft.id || createId(),
      mode: 'focus',
      targetMinutes: Number(scheduledDraft.targetMinutes),
      taskId: task?.id || '',
      taskTitle: task?.title || '',
      category: task?.category || 'Personal',
      scheduledAt: scheduledAt.toISOString(),
    }
    try {
      const saved = window.mydesk?.focus?.saveScheduled
        ? await window.mydesk.focus.saveScheduled(block)
        : block
      setScheduledBlocks(current => [
        saved,
        ...current.filter(item => item.id !== saved.id),
      ].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)))
      if (!window.mydesk?.focus?.saveScheduled) {
        localStorage.setItem('mydesk-focus-schedule', JSON.stringify([
          saved,
          ...scheduledBlocks.filter(item => item.id !== saved.id),
        ]))
      }
      setScheduledDraft(null)
      setScheduledError('')
    } catch (error) {
      setScheduledError(`The focus session could not be saved: ${error.message}`)
    }
  }

  function editScheduledBlock(block) {
    setScheduledDraft({
      ...block,
      scheduledAt: localDateTimeValue(new Date(block.scheduledAt)),
    })
  }

  async function deleteScheduledBlock(id) {
    try {
      if (window.mydesk?.focus?.deleteScheduled) await window.mydesk.focus.deleteScheduled(id)
      const remaining = scheduledBlocks.filter(item => item.id !== id)
      setScheduledBlocks(remaining)
      if (!window.mydesk?.focus?.deleteScheduled) {
        localStorage.setItem('mydesk-focus-schedule', JSON.stringify(remaining))
      }
      setScheduledError('')
    } catch (error) {
      setScheduledError(`The focus session could not be deleted: ${error.message}`)
    }
  }

  async function startScheduledBlock(block) {
    const task = tasks.find(item => item.id === block.taskId)
    const started = await onStart({
      id: createId(),
      mode: 'focus',
      targetMinutes: block.targetMinutes,
      taskId: task?.id || '',
      taskTitle: task?.title || block.taskTitle || '',
      category: task?.category || block.category || 'Personal',
    })
    if (started) {
      await deleteScheduledBlock(block.id)
      setRevision(value => value + 1)
    }
  }

  async function submitManual(event) {
    event.preventDefault()
    const startedAt = new Date(manualStart)
    const endedAt = new Date(manualEnd)
    const minutes = Math.round((endedAt.getTime() - startedAt.getTime()) / 60_000)
    if (!Number.isFinite(startedAt.getTime()) || !Number.isFinite(endedAt.getTime())
      || endedAt <= startedAt || minutes > 1440 || endedAt.getTime() > Date.now()) {
      setManualFormError('Choose a valid past time range of no more than 24 hours.')
      return
    }
    setManualFormError('')
    setManualSaving(true)
    const saved = await onRecordManual({
      id: createId(),
      startedAt: startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
      targetMinutes: minutes,
      taskId: manualTaskId,
      category: manualCategory,
    })
    setManualSaving(false)
    if (saved) {
      setRevision(value => value + 1)
      setManualEnd(localDateTimeValue(new Date()))
    }
  }

  function finish(discard = false) {
    onFinish(discard).then(saved => {
      if (saved) setRevision(value => value + 1)
    })
  }

  return (
    <>
      <section className="page-title-row">
        <div><p className="eyebrow">FOCUS AND TIME TRACKING</p><h1>Make time count<span>.</span></h1><p className="welcome-subtitle">A focused session, a thoughtful break, and a clear picture of where your time goes.</p></div>
      </section>

      <section className="focus-session-grid">
        <article className="focus-session-card surface-card">
          <div className="focus-session-heading"><span className="focus-session-icon"><Icon name="clock" size={20} /></span><div><p className="eyebrow">{activeSession ? activeSession.pausedAt ? 'SESSION PAUSED' : 'SESSION IN PROGRESS' : 'POMODORO TIMER'}</p><h2>{activeSession ? (activeSession.mode === 'break' ? 'Take a breather' : activeSession.taskTitle || 'Stay with it') : 'Set your next focus'}</h2></div></div>
          <div className={`focus-session-clock ${activeSession ? 'focus-session-clock-active' : ''}`} aria-live="polite">
            {String(Math.floor(remaining / 60)).padStart(2, '0')}:{String(remaining % 60).padStart(2, '0')}
          </div>
          <div className="focus-session-track"><span style={{ width: `${progress}%` }} /></div>
          {activeSession ? (
            <div className="focus-session-controls">
              <button type="button" className="calendar-today" onClick={onShowTimer}>Show floating timer</button>
              <button type="button" className="primary-button" onClick={() => finish(false)}>Finish session</button>
              <button type="button" className="calendar-today" onClick={() => finish(true)}>Discard</button>
            </div>
          ) : (
            <>
              <div className="focus-session-options">
                <label className="task-form-field"><span>Session</span><select value={mode} onChange={event => setMode(event.target.value)}><option value="focus">Focus</option><option value="break">Break</option></select></label>
                <label className="task-form-field"><span>Minutes</span><select value={duration} onChange={event => setDuration(Number(event.target.value))}>{[5, 10, 15, 25, 30, 45, 60, 90, 120, 240].map(value => <option value={value} key={value}>{value} min</option>)}</select></label>
                {mode === 'focus' && <label className="task-form-field"><span>Link a task</span><select value={taskId} onChange={event => setTaskId(event.target.value)}><option value="">No task</option>{tasks.map(task => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label>}
              </div>
              <button type="button" className="primary-button focus-session-start" onClick={beginSession}>Start {mode === 'focus' ? 'focus' : 'break'}</button>
            </>
          )}
          {trackedTask && (
            <div className="focus-planned-actual">
              <span><b>{trackedTask.estimatedMinutes || 0}</b> min planned</span>
              <span><b>{trackedTask.actualMinutes || 0}</b> min tracked</span>
            </div>
          )}
          <label className="studio-shield-toggle focus-shield-page-toggle"><span><strong>Focus Shield</strong><small>Get a gentle nudge during browsing apps</small></span><input type="checkbox" checked={focusShieldEnabled} onChange={event => onSetFocusShield(event.target.checked)} /><i>{focusShieldEnabled ? 'ON' : 'OFF'}</i></label>
        </article>

        <article className="focus-session-stats surface-card">
          <p className="eyebrow">YOUR TIME, RECENTLY</p><h2>Small sessions add up.</h2>
          <div className="focus-time-totals">
            <div><span>Today</span><strong>{formatDuration(dailyTotal)}</strong></div>
            <div><span>Last 7 days</span><strong>{formatDuration(weeklySummary.totalSeconds)}</strong></div>
          </div>
          <div className="focus-category-list">
            {weeklySummary.byCategory.map(category => (
              <div className="focus-category-row" key={category.category}><span>{category.category}</span><div className="focus-category-track"><i style={{ width: `${weeklySummary.totalSeconds ? Math.max(2, category.seconds / weeklySummary.totalSeconds * 100) : 0}%` }} /></div><b>{formatDuration(category.seconds)}</b></div>
            ))}
            {!weeklySummary.byCategory.length && <p className="focus-empty">Completed focus sessions will appear here.</p>}
          </div>
        </article>
      </section>

      <section className="focus-scheduled-card surface-card">
        <div className="section-heading">
          <div><p className="eyebrow">PLAN AHEAD</p><h2>Scheduled focus</h2></div>
          <button type="button" className="calendar-today" onClick={() => setScheduledDraft({
            id: '',
            mode: 'focus',
            targetMinutes: 25,
            taskId: '',
            scheduledAt: localDateTimeValue(new Date(now + 60 * 60_000)),
          })}><Icon name="plus" size={15} /> New session</button>
        </div>
        <p className="focus-scheduled-description">Save a future focus block, then start, edit, or remove it when plans change.</p>
        {scheduledError && <p className="task-form-error" role="alert">{scheduledError}</p>}
        {scheduledDraft && (
          <form className="focus-scheduled-form" onSubmit={saveScheduledBlock}>
            <label className="task-form-field"><span>Start date and time (AM/PM)</span><input type="datetime-local" lang="en-US" step="60" min={localDateTimeValue(new Date(now))} value={scheduledDraft.scheduledAt} onChange={event => setScheduledDraft(current => ({ ...current, scheduledAt: event.target.value }))} required /></label>
            <label className="task-form-field"><span>Duration</span><select value={scheduledDraft.targetMinutes} onChange={event => setScheduledDraft(current => ({ ...current, targetMinutes: Number(event.target.value) }))}>{[5, 10, 15, 25, 30, 45, 60, 90, 120, 240].map(value => <option value={value} key={value}>{value} minutes</option>)}</select></label>
            <label className="task-form-field"><span>Link a task</span><select value={scheduledDraft.taskId} onChange={event => setScheduledDraft(current => ({ ...current, taskId: event.target.value }))}><option value="">No task</option>{tasks.map(task => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label>
            <div className="focus-scheduled-form-actions"><button type="button" className="calendar-today" onClick={() => setScheduledDraft(null)}>Cancel</button><button type="submit" className="primary-button">{scheduledDraft.id ? 'Save changes' : 'Save session'}</button></div>
          </form>
        )}
        {scheduledReady ? scheduledBlocks.length ? (
          <div className="focus-scheduled-list">
            {scheduledBlocks.map(block => {
              const startsAt = new Date(block.scheduledAt)
              const isPast = startsAt.getTime() <= now
              return (
                <article className="focus-scheduled-item" key={block.id}>
                  <span className="focus-scheduled-icon"><Icon name="clock" size={18} /></span>
                  <div className="focus-scheduled-copy">
                    <strong>{block.taskTitle || 'Focus session'}</strong>
                    <span>{new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hourCycle: 'h12' }).format(startsAt)} · {block.targetMinutes} min</span>
                  </div>
                  <div className="focus-scheduled-actions">
                    <button type="button" className="primary-button" disabled={Boolean(activeSession)} onClick={() => startScheduledBlock(block)}>Start</button>
                    <button type="button" className="calendar-today" onClick={() => editScheduledBlock(block)}>Edit</button>
                    <button type="button" className="icon-button" aria-label={`Delete ${block.taskTitle || 'focus session'}`} onClick={() => deleteScheduledBlock(block.id)}><Icon name="trash" size={15} /></button>
                  </div>
                  {isPast && <span className="focus-scheduled-status">Past · start now or update the time</span>}
                </article>
              )
            })}
          </div>
        ) : <p className="focus-empty">Your saved focus blocks will appear here.</p> : <p className="focus-empty">Loading scheduled sessions…</p>}
      </section>

      <section className="focus-manual-card surface-card">
        <div className="section-heading"><div><p className="eyebrow">FILL IN THE GAPS</p><h2>Record time manually</h2></div></div>
        <form className="focus-manual-form" onSubmit={submitManual}>
          <label className="task-form-field"><span>Started (AM/PM)</span><input type="datetime-local" lang="en-US" step="60" value={manualStart} onChange={event => setManualStart(event.target.value)} required /></label>
          <label className="task-form-field"><span>Ended (AM/PM)</span><input type="datetime-local" lang="en-US" step="60" value={manualEnd} onChange={event => setManualEnd(event.target.value)} required /></label>
          <label className="task-form-field"><span>Task</span><select value={manualTaskId} onChange={event => setManualTaskId(event.target.value)}><option value="">No task</option>{tasks.map(task => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label>
          <label className="task-form-field"><span>Category</span><input maxLength="180" value={manualCategory} onChange={event => setManualCategory(event.target.value)} /></label>
          <button type="submit" className="primary-button" disabled={manualSaving}>{manualSaving ? 'Saving…' : 'Save time'}</button>
        </form>
        {manualFormError && <p className="task-form-error" role="alert">{manualFormError}</p>}
      </section>

      <section className="focus-history-card surface-card">
        <div className="section-heading"><div><p className="eyebrow">THE LAST 7 DAYS</p><h2>Session history</h2></div><span>{history.length} sessions</span></div>
        {historyError && <p className="task-form-error" role="alert">{historyError}</p>}
        {history.length ? (
          <div className="focus-history-list">{history.slice(0, 30).map(session => (
            <article key={session.id} className="focus-history-row">
              <span className="focus-history-dot" />
              <div><strong>{session.taskTitle || (session.mode === 'break' ? 'Break' : 'Focus session')}</strong><span>{new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hourCycle: 'h12' }).format(new Date(session.startedAt))} · {session.category}</span></div>
              <b>{session.status === 'completed' ? formatDuration(session.durationSeconds) : session.status}</b>
            </article>
          ))}</div>
        ) : <p className="focus-empty">No sessions recorded this week yet.</p>}
      </section>
    </>
  )
}

function SettingsPage({
  theme,
  onSaveSetting,
  globalShortcuts,
  focusNotificationsEnabled,
  closeToTray,
  focusTimerAlwaysOnTop,
  autoBackupEnabled,
  backupDirectory,
  soundEffectsEnabled,
  uiSoundVolume,
  alarmTone,
  alarmToneNotice,
  onChooseAlarmTone,
  onSetError,
  message,
  setMessage,
  userProfile,
  onOpenOnboarding,
  onOpenSearch,
}) {
  const [busy, setBusy] = useState(false)
  const [exporting, setExporting] = useState('')
  const [tonePreviewing, setTonePreviewing] = useState(false)
  const [toneError, setToneError] = useState('')
  const [launchAtLogin, setLaunchAtLogin] = useState(false)
  const [loginSettingAvailable, setLoginSettingAvailable] = useState(false)
  const [shortcutStatus, setShortcutStatus] = useState({})
  const [recordingShortcut, setRecordingShortcut] = useState('')
  const [shortcutError, setShortcutError] = useState('')
  const [profileName, setProfileName] = useState(userProfile?.name || '')
  const [profileBirthday, setProfileBirthday] = useState(userProfile?.birthday || '')
  const [profileError, setProfileError] = useState('')
  const ringtoneInput = useRef(null)
  useEffect(() => {
    setProfileName(userProfile?.name || '')
    setProfileBirthday(userProfile?.birthday || '')
  }, [userProfile])
  useEffect(() => () => stopTonePreview(), [])
  useEffect(() => {
    const appApi = window.mydesk?.app
    if (!appApi?.getLoginItemSettings) return undefined
    let active = true
    setLoginSettingAvailable(true)
    appApi.getLoginItemSettings().then(result => {
      if (active) setLaunchAtLogin(Boolean(result.openAtLogin))
    }).catch(error => {
      if (active) onSetError(`Launch-at-login settings could not be loaded: ${error.message}`)
    })
    return () => { active = false }
  }, [onSetError])
  useEffect(() => {
    const appApi = window.mydesk?.app
    if (!appApi?.shortcutStatus) return undefined
    let active = true
    const unsubscribe = appApi.onShortcutStatus?.(status => {
      if (active) setShortcutStatus(status)
    })
    appApi.shortcutStatus().then(status => {
      if (active) setShortcutStatus(status)
    }).catch(error => {
      if (active) setShortcutError(`Shortcut status could not be loaded: ${error.message}`)
    })
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])

  function displayShortcut(accelerator) {
    return accelerator.replace('Control', 'Ctrl').replace('Super', 'Win')
  }

  function recordShortcutKey(action, event) {
    event.preventDefault()
    event.stopPropagation()
    if (event.key === 'Escape') {
      setRecordingShortcut('')
      setShortcutError('')
      return
    }
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) return
    if (!event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
      setShortcutError('Include at least one modifier such as Ctrl or Alt.')
      return
    }
    const key = event.code === 'Space'
      ? 'Space'
      : event.key.length === 1
        ? event.key.toUpperCase()
        : ({ ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' }[event.key] || event.key)
    const modifiers = [
      event.ctrlKey && 'Control',
      event.altKey && 'Alt',
      event.shiftKey && 'Shift',
      event.metaKey && 'Super',
    ].filter(Boolean)
    const accelerator = [...modifiers, key].join('+')
    if (Object.entries(globalShortcuts).some(([otherAction, value]) => otherAction !== action && value === accelerator)) {
      setShortcutError('That shortcut is already assigned to another MyDesk action.')
      return
    }
    const updated = { ...globalShortcuts, [action]: accelerator }
    onSaveSetting('global-shortcuts', updated).then(saved => {
      if (saved) {
        setRecordingShortcut('')
        setShortcutError('')
      }
    })
  }

  async function restoreShortcuts() {
    setShortcutError('')
    if (await onSaveSetting('global-shortcuts', defaultGlobalShortcuts)) {
      setRecordingShortcut('')
    }
  }
  const themes = [
    { id: 'warm', label: 'Warm', description: 'Soft, familiar neutrals' },
    { id: 'calm', label: 'Calm', description: 'Soothing ivory, misty sage & clay' },
    { id: 'dark', label: 'Dark', description: 'A quieter low-light palette' },
    { id: 'ocean', label: 'Ocean', description: 'Cool blue accents' },
    { id: 'forest', label: 'Forest', description: 'Calm green accents' },
  ]

  async function chooseBackupDirectory() {
    if (!window.mydesk?.backups) {
      onSetError('Backup folders require the desktop or Android app.')
      return
    }
    onSetError('')
    try {
      const selected = await window.mydesk.backups.chooseDirectory()
      if (selected) {
        const saved = await onSaveSetting('backup-directory', selected)
        if (saved) setMessage('Automatic backup folder updated.')
      }
    } catch (error) {
      onSetError(`The backup folder could not be selected: ${error.message}`)
    }
  }

  async function createBackup() {
    if (!window.mydesk?.backups) {
      onSetError('Backups require the desktop or Android app.')
      return
    }
    setBusy(true)
    setMessage('')
    onSetError('')
    try {
      const result = await window.mydesk.backups.create()
      if (!result.canceled) setMessage(`Backup saved as ${result.filePath.split(/[\\/]/).pop()}.`)
    } catch (error) {
      onSetError(`Backup failed: ${error.message}`)
    } finally {
      setBusy(false)
    }
  }

  async function restoreBackup() {
    if (!window.mydesk?.backups) {
      onSetError('Restore requires the desktop or Android app.')
      return
    }
    if (!window.confirm('Restore replaces your current MyDesk data. A safety backup will be created first. Continue?')) return
    setBusy(true)
    setMessage('')
    onSetError('')
    try {
      const result = await window.mydesk.backups.restore()
      if (!result.canceled) {
        setMessage(`Data restored. Safety copy: ${result.safetyBackup}. Reloading…`)
        window.setTimeout(() => window.location.reload(), 700)
      }
    } catch (error) {
      onSetError(`Restore failed: ${error.message}`)
    } finally {
      setBusy(false)
    }
  }

  async function exportData(kind) {
    if (!window.mydesk?.backups) {
      onSetError('Exports require the desktop or Android app.')
      return
    }
    setExporting(kind)
    setMessage('')
    onSetError('')
    try {
      const result = await window.mydesk.backups.export(kind)
      if (!result.canceled) setMessage(`Export saved as ${result.filePath.split(/[\\/]/).pop()}.`)
    } catch (error) {
      onSetError(`Export failed: ${error.message}`)
    } finally {
      setExporting('')
    }
  }

  async function choosePersonalTone() {
    setToneError('')
    onSetError('')
    try {
      if (window.mydesk?.settings?.chooseAlarmTone) {
        await onChooseAlarmTone()
        return
      }
      ringtoneInput.current?.click()
    } catch (error) {
      setToneError(`The ringtone could not be selected: ${error.message}`)
    }
  }

  async function changeLaunchAtLogin(enabled) {
    if (!window.mydesk?.app?.setLoginItemSettings) {
      onSetError('Launch-at-login requires the desktop app.')
      return
    }
    try {
      const result = await window.mydesk.app.setLoginItemSettings(enabled)
      setLaunchAtLogin(Boolean(result.openAtLogin))
      onSetError('')
    } catch (error) {
      onSetError(`Launch-at-login could not be updated: ${error.message}`)
    }
  }

  async function loadPersonalTone(file) {
    const extension = `.${file.name.split('.').pop().toLowerCase()}`
    if (!allowedAudioExtensions.includes(extension)) {
      setToneError('Choose an MP3, WAV, OGG, or M4A audio file.')
      return
    }
    if (!file.size || file.size > maxCustomToneBytes) {
      setToneError('The alarm ringtone must be smaller than 20 MB.')
      return
    }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (!isValidAudioBytes(extension, bytes)) {
        setToneError('The selected file is not a valid supported audio file.')
        return
      }
      const fileDataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => {
          if (typeof reader.result !== 'string') reject(new Error('The selected ringtone could not be read.'))
          else resolve(reader.result)
        }
        reader.onerror = () => reject(new Error('The selected ringtone could not be read.'))
        reader.readAsDataURL(file)
      })
      const dataUrl = fileDataUrl.replace(/^data:[^;,]*;base64,/, `data:${audioMimeTypes[extension]};base64,`)
      const saved = await onSaveSetting('alarm-tone', {
        type: 'custom',
        name: file.name.slice(0, 120),
        extension,
        dataUrl,
      })
      if (saved) setToneError('')
    } catch (error) {
      setToneError(`The ringtone could not be saved: ${error.message}`)
    }
  }

  async function previewAlarmTone() {
    if (tonePreviewing) {
      stopTonePreview()
      setTonePreviewing(false)
      return
    }
    setToneError('')
    try {
      let source = alarmTone.type === 'built-in' ? `./sounds/${alarmTone.id}.wav` : alarmTone.dataUrl
      if (!source && window.mydesk?.settings?.getAlarmToneData) {
        source = (await window.mydesk.settings.getAlarmToneData(alarmTone.id, alarmTone.extension)).dataUrl
      }
      if (!source) {
        setToneError('Your personal alarm ringtone is missing. Choose it again or select a built-in tone.')
        return
      }
      setTonePreviewing(true)
      playTonePreview(source, uiSoundVolume, () => setTonePreviewing(false))
    } catch (error) {
      setToneError(`The ringtone preview could not be loaded: ${error.message}`)
    }
  }

  return (
    <>
      <section className="page-title-row">
        <div>
          <p className="eyebrow">MAKE MYDESK YOURS</p>
          <h1>Settings<span>.</span></h1>
          <p className="welcome-subtitle">Choose a color palette and keep your local data safe and portable.</p>
        </div>
        <button type="button" className="calendar-today" onClick={onOpenOnboarding}>
          Explore MyDesk
        </button>
      </section>
      {message && <div className="settings-success" role="status">{message}</div>}
      <GettingStartedSection
        globalShortcuts={globalShortcuts}
        onOpenOnboarding={onOpenOnboarding}
        onOpenSearch={onOpenSearch}
      />
      <section className="settings-card surface-card">
        <div className="section-heading"><div><p className="eyebrow">PERSONAL PROFILE</p><h2>About you</h2></div></div>
        <form
          className="sync-auth-form"
          onSubmit={async event => {
            event.preventDefault()
            const trimmedName = profileName.trim()
            const today = dateKey(new Date())
            if (!trimmedName) {
              setProfileError('Please enter your name.')
              return
            }
            if (!profileBirthday || profileBirthday > today) {
              setProfileError('Please choose a valid birthday that is not in the future.')
              return
            }
            setProfileError('')
            const saved = await onSaveSetting('user-profile', {
              name: trimmedName,
              birthday: profileBirthday,
              completedAt: userProfile?.completedAt || new Date().toISOString(),
            })
            if (saved) setMessage('Profile updated.')
          }}
        >
          <label className="sync-field-group">
            <span>Your name</span>
            <input className="sync-field" type="text" maxLength={80} value={profileName} onChange={event => setProfileName(event.target.value)} placeholder="Your name" required />
          </label>
          <label className="sync-field-group">
            <span>Your birthday</span>
            <input className="sync-field" type="date" max={dateKey(new Date())} value={profileBirthday} onChange={event => setProfileBirthday(event.target.value)} required />
          </label>
          {profileError && <p className="task-form-error" role="alert">{profileError}</p>}
          <div className="settings-actions">
            <button type="submit" className="primary-button">Save profile</button>
          </div>
        </form>
      </section>
      <section className="settings-card surface-card">
        <div className="section-heading"><div><p className="eyebrow">APPEARANCE</p><h2>Color mode</h2></div></div>
        <div className="theme-options">
          {themes.map(option => (
            <button type="button" key={option.id} className={`theme-option theme-option-${option.id} ${theme === option.id ? 'theme-option-selected' : ''}`} aria-pressed={theme === option.id} onClick={() => onSaveSetting('theme', option.id)}>
              <span className="theme-swatch"><i /><i /><i /></span><strong>{option.label}</strong><small>{option.description}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="settings-card surface-card">
        <div className="section-heading"><div><p className="eyebrow">SOUNDS &amp; ALARMS</p><h2>Audio preferences</h2></div></div>
        <label className="backup-toggle sound-preference-toggle">
          <input type="checkbox" checked={soundEffectsEnabled} onChange={event => onSaveSetting('sound-effects-enabled', event.target.checked)} />
          <span>Enable subtle interface sounds</span>
        </label>
        <p className="settings-description">Gentle sounds play when setting reminders, completing tasks, starting focus sessions, and interacting with buttons.</p>
        <label className="sound-volume-control">
          <span>Sound volume <strong>{Math.round(uiSoundVolume * 100)}%</strong></span>
          <input type="range" min="0" max="1" step="0.05" value={uiSoundVolume} onChange={event => onSaveSetting('ui-sound-volume', Number(event.target.value))} />
        </label>
        <div className="sound-tone-row">
          <label className="sync-field-group" htmlFor="alarm-tone-choice">Default alarm tone
            <select
              id="alarm-tone-choice"
              className="sync-field"
              value={alarmTone.type === 'built-in' ? alarmTone.id : 'custom'}
              onChange={event => {
                if (event.target.value === 'custom') choosePersonalTone()
                else onSaveSetting('alarm-tone', { type: 'built-in', id: event.target.value })
              }}
            >
              {alarmTones.map(tone => <option value={tone.id} key={tone.id}>{tone.label}</option>)}
              <option value="custom">{alarmTone.type === 'custom' ? `Personal: ${alarmTone.name}` : 'Personal ringtone…'}</option>
            </select>
          </label>
          <div className="sound-tone-actions">
            <button type="button" className="calendar-today audio-setting-control" onClick={choosePersonalTone}>Choose personal tone…</button>
            <button type="button" className="calendar-today audio-setting-control" onClick={previewAlarmTone}>{tonePreviewing ? 'Stop preview' : 'Preview tone'}</button>
          </div>
          <input
            ref={ringtoneInput}
            className="sound-file-input"
            type="file"
            accept=".mp3,.wav,.ogg,.m4a,audio/*"
            onChange={event => {
              const file = event.target.files?.[0]
              if (file) loadPersonalTone(file)
              event.target.value = ''
            }}
          />
        </div>
        {alarmToneNotice && <p className="sound-tone-notice" role="status">{alarmToneNotice}</p>}
        {toneError && <p className="sound-tone-error" role="alert">{toneError}</p>}
      </section>

      <section className="settings-card surface-card">
        <div className="section-heading">
          <div><p className="eyebrow">KEYBOARD</p><h2>Global shortcuts</h2></div>
          <button type="button" className="calendar-today" onClick={restoreShortcuts}>Restore defaults</button>
        </div>
        <p className="settings-description">Shortcuts work while another app is active. Select Record, then press a key combination. Escape cancels recording.</p>
        <div className="shortcut-preference-list">
          {Object.entries(shortcutLabels).map(([action, label]) => {
            const status = shortcutStatus[action]
            return (
              <div className="shortcut-preference-row" key={action}>
                <span><strong>{label}</strong><small>{status?.message || 'Shortcut status unavailable.'}</small></span>
                <button
                  type="button"
                  className={recordingShortcut === action ? 'shortcut-recording' : ''}
                  onClick={() => {
                    setShortcutError('')
                    setRecordingShortcut(action)
                  }}
                  onKeyDown={event => {
                    if (recordingShortcut === action) recordShortcutKey(action, event)
                  }}
                  aria-pressed={recordingShortcut === action}
                >
                  {recordingShortcut === action ? 'Press shortcut…' : displayShortcut(globalShortcuts[action])}
                </button>
              </div>
            )
          })}
        </div>
        {shortcutError && <p className="task-form-error" role="alert">{shortcutError}</p>}
      </section>

      {loginSettingAvailable && (
        <section className="settings-card surface-card">
          <div className="section-heading"><div><p className="eyebrow">BACKGROUND PRODUCTIVITY</p><h2>Startup &amp; tray</h2></div></div>
          <label className="backup-toggle sound-preference-toggle">
            <input type="checkbox" checked={launchAtLogin} onChange={event => changeLaunchAtLogin(event.target.checked)} />
            <span>Launch MyDesk when I sign in</span>
          </label>
          <label className="backup-toggle sound-preference-toggle">
            <input type="checkbox" checked={closeToTray} onChange={event => onSaveSetting('close-to-tray', event.target.checked)} />
            <span>Keep running when the main window closes</span>
          </label>
          <label className="backup-toggle sound-preference-toggle">
            <input type="checkbox" checked={focusNotificationsEnabled} onChange={event => onSaveSetting('focus-notifications-enabled', event.target.checked)} />
            <span>Show focus session notifications</span>
          </label>
          <label className="backup-toggle sound-preference-toggle">
            <input type="checkbox" checked={focusTimerAlwaysOnTop} onChange={event => onSaveSetting('focus-timer-always-on-top', event.target.checked)} />
            <span>Keep the floating Focus Timer on top</span>
          </label>
          <p className="settings-description">With keep-running enabled, closing MyDesk hides it in the tray and active focus sessions continue. Turn it off to quit when the main window closes; an active session is then marked interrupted. Explicitly quitting or shutting down Windows also stops the timer and records work up to the last saved active time. Sign-in launch resumes background tracking after you sign in.</p>
        </section>
      )}

      <SyncAccountPanel />

      <section className="settings-card surface-card">
        <div className="section-heading"><div><p className="eyebrow">LOCAL-FIRST SAFETY</p><h2>Backup and restore</h2></div></div>
        <p className="settings-description">Create a backup to move your data to another device. Transfer the .sqlite file and its matching -attachments folder together, then choose Import backup on the other device. A safety copy is created before restoring.</p>
        <div className="backup-preference-row">
          <label className="backup-toggle"><input type="checkbox" checked={autoBackupEnabled} onChange={event => onSaveSetting('auto-backup-enabled', event.target.checked)} /><span>Automatic daily backup</span></label>
          <button type="button" className="calendar-today" onClick={chooseBackupDirectory} disabled={busy}>Choose folder</button>
        </div>
        <p className="backup-folder">{backupDirectory || 'Default folder: MyDesk application data / backups'} · keeps the latest 30 days</p>
        <div className="settings-actions">
          <button type="button" className="primary-button" onClick={createBackup} disabled={busy}>{busy ? 'Working…' : 'Create backup'}</button>
          <button type="button" className="calendar-today" onClick={restoreBackup} disabled={busy}>Import backup from another device…</button>
        </div>
      </section>

      <section className="settings-card surface-card">
        <div className="section-heading"><div><p className="eyebrow">TAKE YOUR DATA WITH YOU</p><h2>Export data</h2></div></div>
        <p className="settings-description">JSON exports include linked content; note attachments are embedded as Base64 data.</p>
        <div className="settings-export-actions">
          {[['all', 'Everything'], ['notes', 'Notes'], ['tasks', 'Tasks'], ['calendar', 'Calendar']].map(([kind, label]) => (
            <button type="button" className="calendar-today" key={kind} onClick={() => exportData(kind)} disabled={Boolean(exporting) || busy}>{exporting === kind ? 'Exporting…' : `Export ${label}`}</button>
          ))}
        </div>
      </section>
    </>
  )
}

function TimelinePage({ tasks, events, notes, reminders, alarmHistory, focusRevision, initialDate }) {
  const [selectedDate, setSelectedDate] = useState(() => initialDate || dateKey(new Date()))
  const [compareDate, setCompareDate] = useState('')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [historyByDate, setHistoryByDate] = useState({})
  const [historyErrors, setHistoryErrors] = useState({})
  const [focusByDate, setFocusByDate] = useState({})
  const [focusError, setFocusError] = useState('')

  useEffect(() => {
    let active = true
    const dates = [...new Set([selectedDate, compareDate].filter(Boolean))]
    const taskStore = window.mydesk?.tasks
    Promise.all(dates.map(date => {
      if (taskStore?.historyForDate) return taskStore.historyForDate(date)
      return Promise.resolve(tasks.flatMap(task => task.history
        .filter(item => localDateKey(item.at) === date)
        .map(item => ({ ...item, taskId: task.id, title: task.title }))))
    })).then(records => {
      if (!active) return
      setHistoryByDate(current => ({
        ...current,
        ...Object.fromEntries(dates.map((date, index) => [date, records[index]])),
      }))
      setHistoryErrors(current => {
        const next = { ...current }
        dates.forEach(date => delete next[date])
        return next
      })
    }).catch(error => {
      if (!active) return
      setHistoryErrors(current => {
        const next = { ...current }
        dates.forEach(date => {
          next[date] = `Task history could not be loaded: ${error.message}`
        })
        return next
      })
    })
    return () => { active = false }
  }, [compareDate, selectedDate, tasks])

  useEffect(() => {
    const focusDatabase = window.mydesk?.focus
    if (!focusDatabase) return undefined
    let active = true
    const dates = [...new Set([selectedDate, compareDate].filter(Boolean))]
    Promise.all(dates.map(date => {
      const start = parseDateKey(date)
      const end = addDays(start, 1)
      return focusDatabase.history(start.toISOString(), end.toISOString())
    })).then(records => {
      if (!active) return
      setFocusByDate(current => ({
        ...current,
        ...Object.fromEntries(dates.map((date, index) => [date, records[index]])),
      }))
      setFocusError('')
    }).catch(error => {
      if (active) setFocusError(`Focus history could not be loaded: ${error.message}`)
    })
    return () => { active = false }
  }, [compareDate, focusRevision, selectedDate])

  function moveDate(amount) {
    setSelectedDate(dateKey(addDays(parseDateKey(selectedDate), amount)))
  }

  const currentActivities = timelineActivities(
    selectedDate,
    tasks,
    events,
    notes,
    historyByDate[selectedDate] || [],
    reminders,
    alarmHistory,
    focusByDate[selectedDate] || [],
  )
  const formattedDate = new Intl.DateTimeFormat('en', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(parseDateKey(selectedDate))
  const query = search.trim().toLowerCase()
  const visibleActivities = currentActivities.filter(activity => {
    if (typeFilter !== 'all' && activity.kind !== typeFilter) return false
    if (statusFilter !== 'all' && activity.status !== statusFilter) return false
    if (!query) return true
    return `${activity.title} ${activity.kind} ${activity.status} ${activity.detail} ${activity.notes || ''} ${formattedDate}`
      .toLowerCase().includes(query)
  })
  const compareActivities = compareDate
    ? timelineActivities(compareDate, tasks, events, notes, historyByDate[compareDate] || [], reminders, alarmHistory, focusByDate[compareDate] || [])
    : []
  const selectedSummary = getTimelineSummary(currentActivities)
  const compareSummary = getTimelineSummary(compareActivities)
  const historyLoading = (
    !Object.prototype.hasOwnProperty.call(historyByDate, selectedDate) && !historyErrors[selectedDate]
  ) || Boolean(compareDate && !Object.prototype.hasOwnProperty.call(historyByDate, compareDate) && !historyErrors[compareDate])
    || Boolean(window.mydesk?.focus && !Object.prototype.hasOwnProperty.call(focusByDate, selectedDate))
    || Boolean(compareDate && window.mydesk?.focus && !Object.prototype.hasOwnProperty.call(focusByDate, compareDate))
  const historyError = historyErrors[selectedDate] || (compareDate && historyErrors[compareDate])
  const compareDifference = selectedSummary.completed - compareSummary.completed
  const comparisonMessage = compareDate === selectedDate
    ? 'Choose a different date to compare.'
    : compareDifference === 0
      ? 'Both days had the same number of completed tasks.'
      : `${Math.abs(compareDifference)} more task${Math.abs(compareDifference) === 1 ? '' : 's'} completed on ${compareDifference > 0 ? formattedDate : new Intl.DateTimeFormat('en', { month: 'long', day: 'numeric', year: 'numeric' }).format(parseDateKey(compareDate))}.`

  return (
    <>
      <section className="page-title-row timeline-title-row">
        <div>
          <p className="eyebrow">YOUR DAY, IN ONE PLACE</p>
          <h1>Daily timeline<span>.</span></h1>
          <p className="welcome-subtitle">A living record of what you planned, did, and changed.</p>
        </div>
        <div className="timeline-date-picker">
          <button type="button" className="calendar-arrow" aria-label="Previous day" onClick={() => moveDate(-1)}>‹</button>
          <input aria-label="Timeline date" type="date" value={selectedDate} onChange={event => { if (event.target.value) setSelectedDate(event.target.value) }} />
          <button type="button" className="calendar-arrow" aria-label="Next day" onClick={() => moveDate(1)}>›</button>
          <button type="button" className="calendar-today" onClick={() => setSelectedDate(dateKey(new Date()))}>Today</button>
        </div>
      </section>

      <TimelineSummary activities={currentActivities} label={formattedDate} />

      <section className="timeline-controls surface-card">
        <label><Icon name="search" size={17} /><input aria-label="Search timeline" placeholder="Search this day’s activities..." value={search} onChange={event => setSearch(event.target.value)} /></label>
        <label className="timeline-select-label"><span>Type</span><select aria-label="Filter timeline by type" value={typeFilter} onChange={event => setTypeFilter(event.target.value)}>
          <option value="all">All activity</option><option value="task">Tasks</option><option value="event">Events</option><option value="focus">Focus sessions</option><option value="reminder">Reminders</option><option value="alarm">Alarms</option><option value="note">Notes</option><option value="activity">Schedule changes</option>
        </select></label>
        <label className="timeline-select-label"><span>Status</span><select aria-label="Filter timeline by status" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
          <option value="all">Any status</option><option value="scheduled">Scheduled</option><option value="triggered">Triggered</option><option value="pending">Pending</option><option value="completed">Completed</option><option value="interrupted">Interrupted</option><option value="cancelled">Cancelled</option><option value="postponed">Postponed</option><option value="changed">Changed</option><option value="created">Created</option>
        </select></label>
        <button type="button" className="calendar-today timeline-compare-toggle" onClick={() => setCompareDate(value => value || dateKey(addDays(parseDateKey(selectedDate), -1)))}>{compareDate ? 'Comparing days' : 'Compare days'}</button>
      </section>

      {compareDate && (
        <section className="timeline-compare-panel">
          <label className="timeline-select-label"><span>Compare with</span><input aria-label="Compare date" type="date" value={compareDate} onChange={event => { if (event.target.value) setCompareDate(event.target.value) }} /></label>
          <TimelineSummary activities={compareActivities} label={new Intl.DateTimeFormat('en', { month: 'long', day: 'numeric', year: 'numeric' }).format(parseDateKey(compareDate))} />
          <p>{comparisonMessage}</p>
          <button type="button" className="timeline-clear-compare" onClick={() => setCompareDate('')}>Close comparison</button>
        </section>
      )}

      {(historyError || focusError) && <div className="task-storage-error" role="alert">{historyError || focusError}</div>}
      <section className="timeline-list-card surface-card">
        <div className="timeline-list-heading">
          <div><p className="eyebrow">THE DAY, IN ORDER</p><h2>{formattedDate}</h2></div>
          <span>{historyLoading ? 'Loading activity…' : `${visibleActivities.length} ${visibleActivities.length === 1 ? 'activity' : 'activities'}`}</span>
        </div>
        {visibleActivities.length ? (
          <div className="daily-timeline">
            {visibleActivities.map(activity => <TimelineEntry key={activity.id} activity={activity} />)}
          </div>
        ) : (
          <div className="timeline-empty"><span className="coming-soon-icon"><Icon name="clock" size={21} /></span><strong>No matching activity</strong><span>Try another date or clear the current filters.</span></div>
        )}
        <p className="timeline-sources">Timeline combines tasks, reminders, alarms, events, notes, focus sessions, and task schedule history.</p>
      </section>
    </>
  )
}

function TimelineEntry({ activity }) {
  const icon = {
    task: 'check',
    event: 'calendar',
    reminder: 'bell',
    note: 'note',
    activity: 'arrow',
    focus: 'clock',
  }[activity.kind] || 'spark'
  return (
    <article className={`timeline-entry timeline-entry-${activity.kind}`}>
      <time className="timeline-entry-time">{activity.time || 'Any time'}</time>
      <span className="timeline-entry-icon"><Icon name={icon} size={16} /></span>
      <div className="timeline-entry-copy">
        <div className="timeline-entry-heading"><strong>{activity.title}</strong><span className={`timeline-status timeline-status-${activity.status}`}>{activity.status}</span></div>
        {activity.detail && <p>{activity.detail}</p>}
        {activity.notes && <p className="timeline-entry-note">{activity.notes}</p>}
      </div>
    </article>
  )
}

function CalendarPage({ events, tasks, reminders, onSaveEvent, onDeleteEvent, onMoveItem, onToggleTask, onOpenTimeline, prefillDraft, onPrefillConsumed }) {
  const [viewType, setViewType] = useState('Month')
  const [currentDate, setCurrentDate] = useState(() => new Date())
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()))
  const [todayKey] = useState(() => dateKey(new Date()))
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [draggedItem, setDraggedItem] = useState(null)
  const [eventDraft, setEventDraft] = useState({})
  const touchStart = useRef(null)

  useEffect(() => {
    if (!prefillDraft) return
    setEditingId(null)
    setEventDraft({
      title: prefillDraft.title || '',
      date: prefillDraft.date || selectedDate,
      startTime: prefillDraft.startTime || '09:00',
      endTime: prefillDraft.endTime || '10:00',
      category: 'Personal',
      repeat: 'none',
      notes: '',
    })
    setFormOpen(true)
    onPrefillConsumed?.()
  }, [prefillDraft, onPrefillConsumed, selectedDate])

  function openEventForm(date = selectedDate, event = null) {
    setEditingId(event?.id ?? null)
    setEventDraft(event ? { ...event } : {
      title: '',
      date,
      startTime: '09:00',
      endTime: '10:00',
      category: 'Personal',
      repeat: 'none',
      notes: '',
    })
    setFormOpen(true)
  }

  function submitEvent(event) {
    event.preventDefault()
    if (eventDraft.endTime <= eventDraft.startTime) return
    onSaveEvent({
      ...eventDraft,
      id: editingId ?? createId(),
      title: eventDraft.title.trim(),
    })
    setFormOpen(false)
  }

  function changeDate(direction) {
    const next = new Date(currentDate)
    if (viewType === 'Week') next.setDate(next.getDate() + direction * 7)
    else if (viewType === 'Day') next.setDate(next.getDate() + direction)
    else if (viewType === 'Agenda') next.setDate(next.getDate() + direction * 30)
    else next.setMonth(next.getMonth() + direction, 1)
    setCurrentDate(next)
    setSelectedDate(dateKey(next))
  }

  function chooseView(nextView) {
    setViewType(nextView)
    setSelectedDate(dateKey(currentDate))
  }

  function moveItemToDate(date) {
    if (draggedItem) onMoveItem(draggedItem, date)
    setDraggedItem(null)
  }

  function startCalendarSwipe(event) {
    const touch = event.changedTouches[0]
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null
  }

  function finishCalendarSwipe(event) {
    const start = touchStart.current
    const touch = event.changedTouches[0]
    touchStart.current = null
    if (!start || !touch) return
    const deltaX = touch.clientX - start.x
    const deltaY = touch.clientY - start.y
    if (Math.abs(deltaX) < 60 || Math.abs(deltaX) < Math.abs(deltaY)) return
    changeDate(deltaX < 0 ? 1 : -1)
  }

  let visibleDates
  if (viewType === 'Month') {
    const firstOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1)
    const gridStart = startOfWeek(firstOfMonth)
    visibleDates = Array.from({ length: 42 }, (_, index) => addDays(gridStart, index))
  } else if (viewType === 'Week') {
    const weekStart = startOfWeek(currentDate)
    visibleDates = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index))
  } else if (viewType === 'Agenda') {
    const monthStart = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1)
    visibleDates = Array.from(
      { length: new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate() },
      (_, index) => addDays(monthStart, index),
    )
  } else {
    visibleDates = [currentDate]
  }

  function itemsForDate(date) {
    const key = dateKey(date)
    const eventItems = events.filter(event => eventOccursOnDate(event, key))
      .map(event => ({ ...event, type: 'event', occurrenceDate: key }))
    const taskItems = tasks.flatMap(task => {
      const scheduled = task.startDate === key
      const due = task.dueDate === key
      if (!scheduled && !due) return []
      return [{
        ...task,
        type: 'task',
        calendarKind: scheduled ? 'scheduled' : 'due',
        occurrenceDate: key,
        startTime: scheduled ? (task.startTime || '09:00') : '23:59',
        endTime: scheduled
          ? minutesToTime(timeToMinutes(task.startTime || '09:00') + Number(task.estimatedMinutes || 60))
          : '',
      }]
    })
    const reminderItems = reminders.filter(reminder => (
      reminder.status !== 'completed'
      && localDateKey(reminder.nextAt || reminder.scheduledAt) === key
    )).map(reminder => ({
      ...reminder,
      type: 'reminder',
      occurrenceDate: key,
      startTime: localTimeKey(reminder.nextAt || reminder.scheduledAt),
      endTime: '',
    }))
    return [...eventItems, ...taskItems, ...reminderItems].sort((a, b) => (
      (a.startTime || '00:00').localeCompare(b.startTime || '00:00')
    ))
  }

  const monthLabel = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(currentDate)
  const rangeLabel = viewType === 'Week'
    ? `${new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(visibleDates[0])} – ${new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(visibleDates[6])}`
    : viewType === 'Day'
      ? new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(currentDate)
      : viewType === 'Agenda'
        ? monthLabel
        : monthLabel
  const viewDates = viewType === 'Month' ? visibleDates : visibleDates

  function renderItems(date, compact = false) {
    const items = itemsForDate(date)
    const timedEvents = items.filter(item => item.startTime && item.endTime)
    const conflicts = new Set()
    timedEvents.forEach((item, index) => {
      timedEvents.slice(index + 1).forEach(other => {
        if (item.startTime < other.endTime && other.startTime < item.endTime) {
          conflicts.add(item.id)
          conflicts.add(other.id)
        }
      })
    })
    const visibleItems = compact ? items.slice(0, 3) : items
    return (
      <>
        {conflicts.size > 0 && <span className="calendar-conflict" title="Events overlap">Overlap</span>}
        {visibleItems.map(item => (
          <CalendarItem
            key={`${item.type}-${item.id}-${item.occurrenceDate}`}
            item={item}
            compact={compact}
            conflicted={conflicts.has(item.id)}
            onOpenEvent={() => openEventForm(item.occurrenceDate, events.find(event => event.id === item.id))}
            onToggleTask={onToggleTask}
            onDragStart={() => setDraggedItem(item)}
          />
        ))}
        {compact && items.length > 3 && <span className="calendar-more">+{items.length - 3} more</span>}
      </>
    )
  }

  return (
    <>
      <section className="page-title-row calendar-title-row">
        <div>
          <p className="eyebrow">YOUR TIME, IN ONE PLACE</p>
          <h1>Your calendar<span>.</span></h1>
          <p className="welcome-subtitle">Events and task due dates, together.</p>
        </div>
        <div className="calendar-page-actions">
          <button type="button" className="calendar-today" onClick={() => onOpenTimeline(selectedDate)}>View day timeline</button>
          <button type="button" className="primary-button" onClick={() => openEventForm()}><Icon name="plus" size={16} /> New event</button>
        </div>
      </section>

      <section className="surface-card calendar-card" onTouchStart={startCalendarSwipe} onTouchEnd={finishCalendarSwipe}>
        <div className="calendar-toolbar">
          <div className="calendar-navigation">
            <button type="button" className="calendar-arrow" aria-label="Previous date range" onClick={() => changeDate(-1)}>‹</button>
            <button type="button" className="calendar-arrow" aria-label="Next date range" onClick={() => changeDate(1)}>›</button>
            <button type="button" className="calendar-today" onClick={() => {
              const today = new Date()
              setCurrentDate(today)
              setSelectedDate(dateKey(today))
            }}>Today</button>
            <h2>{rangeLabel}</h2>
          </div>
          <div className="calendar-view-tabs" role="group" aria-label="Calendar view">
            {['Month', 'Week', 'Day', 'Agenda'].map(view => (
              <button type="button" key={view} className={viewType === view ? 'calendar-view-active' : ''} onClick={() => chooseView(view)}>{view}</button>
            ))}
          </div>
        </div>

        {formOpen && (
          <form className="calendar-event-form" onSubmit={submitEvent}>
            <div className="event-form-heading">
              <h3>{editingId ? 'Edit event' : 'New event'}</h3>
              <button type="button" className="icon-button" aria-label="Close event form" onClick={() => setFormOpen(false)}>×</button>
            </div>
            <label className="event-field event-title-field">
              <span>Title</span>
              <input autoFocus required maxLength={100} value={eventDraft.title || ''} onChange={event => setEventDraft(current => ({ ...current, title: event.target.value }))} placeholder="What’s happening?" />
            </label>
            <div className="event-form-fields">
              <label className="event-field"><span>Date</span><input type="date" required value={eventDraft.date || ''} onChange={event => setEventDraft(current => ({ ...current, date: event.target.value }))} /></label>
              <label className="event-field"><span>Starts (AM/PM)</span><input type="time" lang="en-US" step="60" required value={eventDraft.startTime || ''} onChange={event => setEventDraft(current => ({ ...current, startTime: event.target.value }))} /></label>
              <label className="event-field"><span>Ends (AM/PM)</span><input type="time" lang="en-US" step="60" required value={eventDraft.endTime || ''} onChange={event => setEventDraft(current => ({ ...current, endTime: event.target.value }))} /></label>
              <label className="event-field"><span>Category</span><select value={eventDraft.category || 'Personal'} onChange={event => setEventDraft(current => ({ ...current, category: event.target.value }))}>{eventCategories.map(category => <option key={category.name}>{category.name}</option>)}</select></label>
              <label className="event-field"><span>Repeat</span><select value={eventDraft.repeat || 'none'} onChange={event => setEventDraft(current => ({ ...current, repeat: event.target.value }))}><option value="none">Does not repeat</option><option value="daily">Every day</option><option value="weekly">Every week</option><option value="monthly">Every month</option></select></label>
            </div>
            {eventDraft.endTime && eventDraft.startTime && eventDraft.endTime <= eventDraft.startTime && <p className="event-form-error">End time must be after start time.</p>}
            <label className="event-field event-notes-field"><span>Notes</span><textarea rows="2" maxLength={1000} value={eventDraft.notes || ''} onChange={event => setEventDraft(current => ({ ...current, notes: event.target.value }))} placeholder="Add a note to this event" /></label>
            <div className="event-form-actions">
              {editingId && <button type="button" className="event-delete-button" onClick={() => { onDeleteEvent(editingId); setFormOpen(false) }}>Delete event</button>}
              <button type="button" className="calendar-today" onClick={() => setFormOpen(false)}>Cancel</button>
              <button type="submit" className="primary-button" disabled={!eventDraft.title?.trim() || eventDraft.endTime <= eventDraft.startTime}>Save event</button>
            </div>
          </form>
        )}

        {viewType === 'Month' ? (
          <div className="calendar-month">
            <div className="calendar-weekdays">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <span key={day}>{day}</span>)}</div>
            <div className="calendar-month-grid">
              {viewDates.map(date => {
                const key = dateKey(date)
                return (
                  <div
                    key={key}
                    className={`calendar-month-day ${date.getMonth() !== currentDate.getMonth() ? 'calendar-outside-month' : ''} ${key === todayKey ? 'calendar-today-cell' : ''} ${selectedDate === key ? 'calendar-selected-cell' : ''}`}
                    onDragOver={event => event.preventDefault()}
                    onDrop={() => moveItemToDate(key)}
                    onClick={() => setSelectedDate(key)}
                  >
                    <button type="button" className="calendar-day-number" aria-label={`Open timeline for ${key}`} onClick={event => { event.stopPropagation(); onOpenTimeline(key) }}>{date.getDate()}</button>
                    <div className="calendar-day-items">{renderItems(date, true)}</div>
                    <button type="button" className="calendar-add-day" aria-label={`Add event on ${key}`} onClick={event => { event.stopPropagation(); setSelectedDate(key); openEventForm(key) }}>+</button>
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          <div className={`calendar-list-view calendar-list-${viewType.toLowerCase()}`}>
            {visibleDates.map(date => {
              const key = dateKey(date)
              const dateItems = itemsForDate(date)
              return (
                <section key={key} className={`calendar-list-day ${key === todayKey ? 'calendar-list-today' : ''}`} onDragOver={event => event.preventDefault()} onDrop={() => moveItemToDate(key)}>
                  <button type="button" className="calendar-list-date" aria-label={`Open timeline for ${key}`} onClick={() => onOpenTimeline(key)}>
                    <span>{new Intl.DateTimeFormat('en', { weekday: 'short' }).format(date)}</span>
                    <strong>{date.getDate()}</strong>
                    <small>{new Intl.DateTimeFormat('en', { month: 'short' }).format(date)}</small>
                  </button>
                  <div className="calendar-list-items">
                    {dateItems.length ? renderItems(date) : <span className="calendar-no-events">Nothing scheduled</span>}
                    <button type="button" className="calendar-add-list-event" onClick={() => { setSelectedDate(key); openEventForm(key) }}>+ Add event</button>
                  </div>
                </section>
              )
            })}
          </div>
        )}

        <div className="calendar-legend">
          {eventCategories.map(category => <span key={category.name}><i style={{ backgroundColor: category.color }} />{category.name}</span>)}
          <span><i className="task-legend-dot" />Task due</span>
          <span><i className="reminder-legend-dot" />Reminder</span>
        </div>
      </section>
    </>
  )
}

function CalendarItem({ item, compact, conflicted, onOpenEvent, onToggleTask, onDragStart }) {
  if (item.type === 'task') {
    return (
      <div className={`calendar-item calendar-task-item ${item.calendarKind === 'scheduled' ? 'calendar-task-scheduled' : ''} ${item.done ? 'calendar-item-done' : ''}`} draggable onDragStart={onDragStart} title={`${item.calendarKind === 'scheduled' ? 'Scheduled' : 'Due'} ${item.occurrenceDate}: ${item.title}`}>
        <button type="button" className="calendar-task-check" aria-label={item.done ? `Mark ${item.title} as not done` : `Complete ${item.title}`} onClick={() => onToggleTask(item.id)}>{item.done ? '✓' : ''}</button>
        <span className="calendar-item-title">{item.title}</span>
        {!compact && <><span className="calendar-event-time">{formatTime(item.startTime)}</span><small>{item.calendarKind === 'scheduled' ? 'Scheduled' : 'Due'}</small></>}
      </div>
    )
  }
  if (item.type === 'reminder') {
    return (
      <div className="calendar-item calendar-reminder-item" title={`Reminder: ${item.title}`}>
        <Icon name="bell" size={12} />
        <span className="calendar-item-title">{item.title}</span>
        {!compact && <><span className="calendar-event-time">{formatTime(item.startTime)}</span><small>Reminder</small></>}
      </div>
    )
  }
  const category = eventCategories.find(option => option.name === item.category) || eventCategories[0]
  return (
    <div
      className={`calendar-item calendar-event-item ${conflicted ? 'calendar-item-conflict' : ''}`}
      draggable
      onDragStart={onDragStart}
      style={{ '--event-color': category.color }}
      title={`${item.title}${item.notes ? ` — ${item.notes}` : ''}${item.repeat !== 'none' ? ` · Repeats ${item.repeat}` : ''}`}
    >
      <button type="button" className="calendar-event-open" onClick={onOpenEvent}>
        {!compact && <span className="calendar-event-time">{formatTime(item.startTime)}</span>}
        <span className="calendar-item-title">{item.title}</span>
        {item.repeat !== 'none' && <span className="calendar-repeat-mark" aria-label={`Repeats ${item.repeat}`}>↻</span>}
      </button>
    </div>
  )
}

function AlarmsPage({ alarms, profiles, history, onSave, onToggle, onDelete }) {
  const [draft, setDraft] = useState(null)
  const [profileDraft, setProfileDraft] = useState('')
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

  function createAlarm() {
    const defaultAt = new Date(Date.now() + 60 * 60_000)
    setDraft({
      id: '',
      label: '',
      time: `${String(defaultAt.getHours()).padStart(2, '0')}:${String(defaultAt.getMinutes()).padStart(2, '0')}`,
      onceDate: dateKey(defaultAt),
      repeat: 'once',
      days: [1, 2, 3, 4, 5],
      profile: profiles[0] || 'General',
      sound: 'system',
      enabled: true,
    })
  }

  function saveDraft(event) {
    event.preventDefault()
    onSave({ ...draft, label: draft.label.trim() || 'Alarm' })
    setDraft(null)
  }

  function setField(field, value) {
    setDraft(current => ({ ...current, [field]: value }))
  }

  const sortedAlarms = [...alarms].sort((a, b) => (a.nextAt || '').localeCompare(b.nextAt || ''))

  return (
    <>
      <section className="page-title-row alarm-title-row">
        <div><p className="eyebrow">A GENTLER WAY TO WAKE</p><h1>Your alarms<span>.</span></h1><p className="welcome-subtitle">Set the moments that help shape your day.</p></div>
        <button type="button" className="primary-button" onClick={createAlarm}><Icon name="plus" size={17} /> New alarm</button>
      </section>
      <p className="alarm-platform-notice">Alarms use desktop notifications and cannot ring while this computer is asleep or powered off.</p>
      <section className="alarm-layout">
        <div className="alarm-list">
          {!sortedAlarms.length && <div className="surface-card alarm-empty"><Icon name="clock" size={26} /><h2>No alarms yet</h2><p>Create one for a single date, daily, or selected weekdays.</p></div>}
          {sortedAlarms.map(alarm => (
            <article className={`surface-card alarm-card ${!alarm.enabled ? 'alarm-disabled' : ''}`} key={alarm.id}>
              <div className="alarm-card-main">
                <div className="alarm-clock-time">{formatTime(alarm.time)}</div>
                <div className="alarm-card-copy"><strong>{alarm.label}</strong><span>{alarm.repeat === 'once' ? `Once · ${formatDate(parseDateKey(alarm.onceDate))}` : alarm.repeat === 'daily' ? 'Every day' : weekdays.filter((_, day) => alarm.days.includes(day)).join(', ')}</span><small>{alarm.profile} · {alarm.sound || 'system'} sound</small></div>
              </div>
              <button type="button" className={`calendar-today alarm-set-button ${alarm.enabled ? 'alarm-is-set' : ''}`} aria-pressed={alarm.enabled} onClick={() => onToggle(alarm.id, !alarm.enabled)}>{alarm.enabled ? 'Turn off' : 'Set alarm'}</button>
              <div className="alarm-card-actions"><button type="button" className="calendar-today" onClick={() => setDraft({ ...alarm, days: [...alarm.days] })}>Edit</button><button type="button" className="icon-button" aria-label={`Delete ${alarm.label}`} onClick={() => onDelete(alarm.id)}><Icon name="trash" size={16} /></button></div>
            </article>
          ))}
        </div>
        <aside className="surface-card alarm-history">
          <p className="eyebrow">RECENT ACTIVITY</p><h2>Alarm history</h2>
          {history.length ? (
            <div className="alarm-history-list">
              {history.map(item => (
                <div className="alarm-history-item" key={item.id}><strong>{item.label}</strong><span>{item.action}</span><time>{formatDate(item.occurredAt)} · {formatClock(item.occurredAt)}</time></div>
              ))}
            </div>
          ) : <p className="note-empty-hint">Triggered, snoozed, and dismissed alarms will appear here.</p>}
        </aside>
      </section>
      {draft && (
        <div className="task-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setDraft(null) }}>
          <form className="task-editor-modal alarm-editor-modal" onSubmit={saveDraft}>
            <div className="task-editor-heading"><div><p className="eyebrow">ALARM DETAILS</p><h2>{draft.id ? 'Edit alarm' : 'Create an alarm'}</h2></div><button type="button" className="icon-button" aria-label="Close alarm form" onClick={() => setDraft(null)}>×</button></div>
            <div className="task-form-grid">
              <label className="task-form-field task-form-title"><span>Label</span><input autoFocus required maxLength={120} value={draft.label} onChange={event => setField('label', event.target.value)} placeholder="Daily alarm" /></label>
              <label className="task-form-field"><span>Time (AM/PM)</span><input required type="time" lang="en-US" step="60" value={draft.time} onChange={event => setField('time', event.target.value)} /></label>
              <label className="task-form-field"><span>Repeat</span><select value={draft.repeat} onChange={event => setField('repeat', event.target.value)}><option value="once">One time</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="custom">Custom days</option></select></label>
              {draft.repeat === 'once' && <label className="task-form-field"><span>Date</span><input required type="date" value={draft.onceDate} onChange={event => setField('onceDate', event.target.value)} /></label>}
              {['weekly', 'custom'].includes(draft.repeat) && <fieldset className="alarm-days-field"><legend>Repeat on</legend>{weekdays.map((day, index) => <label key={day}><input type="checkbox" checked={draft.days.includes(index)} onChange={event => setField('days', event.target.checked ? [...draft.days, index].sort() : draft.days.filter(item => item !== index))} />{day}</label>)}</fieldset>}
              <label className="task-form-field"><span>Profile</span><select value={draft.profile} onChange={event => setField('profile', event.target.value)}>{[...new Set([...profiles, draft.profile])].map(profile => <option key={profile}>{profile}</option>)}</select></label>
              <label className="task-form-field"><span>Sound</span><select value={draft.sound || 'system'} onChange={event => setField('sound', event.target.value)}><option value="system">System default</option><option value="gentle">Gentle tone</option><option value="chime">Chime</option><option value="silent">Silent notification</option></select></label>
            </div>
            <label className="alarm-new-profile">Add a profile<input maxLength={60} value={profileDraft} onChange={event => setProfileDraft(event.target.value)} placeholder="e.g. Workdays" /><button type="button" className="calendar-today" onClick={() => { const name = profileDraft.trim(); if (name) { setField('profile', name); setProfileDraft('') } }}>Use profile</button></label>
            <label className="alarm-form-enabled"><input type="checkbox" checked={draft.enabled} onChange={event => setField('enabled', event.target.checked)} /> Enable this alarm</label>
            <div className="task-editor-actions"><button type="button" className="calendar-today" onClick={() => setDraft(null)}>Cancel</button><button type="submit" className="primary-button">Save alarm</button></div>
          </form>
        </div>
      )}
    </>
  )
}

function AlarmRingingOverlay({ alarm, onSnooze, onDismiss }) {
  return (
    <div className="alarm-ringing-backdrop" role="dialog" aria-modal="true" aria-labelledby="ringing-alarm-title">
      <section className="alarm-ringing-card">
        <span className="alarm-ringing-icon"><Icon name="clock" size={32} /></span>
        <p className="eyebrow">ALARM</p><h2 id="ringing-alarm-title">{alarm.label}</h2><p>{formatClock(alarm.ringingAt)}</p>
        <div className="alarm-ringing-actions"><button type="button" className="calendar-today" onClick={() => onSnooze(5)}>Snooze 5 min</button><button type="button" className="primary-button" onClick={onDismiss}>Dismiss</button></div>
      </section>
    </div>
  )
}

function RemindersPage({ tasks, events, reminders, onSave, onComplete, onSnooze, onDelete, prefillDraft, onPrefillConsumed }) {
  const [formOpen, setFormOpen] = useState(false)
  const [editingReminder, setEditingReminder] = useState(null)
  const [eventId, setEventId] = useState('')
  const [filter, setFilter] = useState('Upcoming')
  const [contextMessage, setContextMessage] = useState('')

  useEffect(() => {
    if (!prefillDraft) return
    setEditingReminder({
      title: prefillDraft.title || '',
      scheduledAt: prefillDraft.scheduledAt || '',
      sourceType: 'manual',
      repeat: 'none',
      status: 'active',
    })
    setFormOpen(true)
    onPrefillConsumed?.()
  }, [prefillDraft, onPrefillConsumed])

  const filteredReminders = reminders.filter(reminder => (
    filter === 'All'
      || (filter === 'Upcoming' && reminder.status !== 'completed')
      || (filter === 'Completed' && reminder.status === 'completed')
  )).sort((left, right) => (
    (Date.parse(left.nextAt || left.scheduledAt) || Infinity)
    - (Date.parse(right.nextAt || right.scheduledAt) || Infinity)
  ))

  function openForm(reminder = null) {
    setEditingReminder(reminder)
    setFormOpen(true)
  }

  function addContextualSet() {
    const event = events.find(item => item.id === eventId)
    if (!event) {
      setContextMessage('Choose an event before creating preparation reminders.')
      return
    }
    const rules = [
      { key: 'previous-evening', label: 'Previous evening prep' },
      { key: 'one-hour', label: 'Event in one hour' },
      { key: 'fifteen-minutes', label: 'Event in fifteen minutes' },
    ]
    const created = rules.map(rule => {
      const scheduledAt = eventContextReminderAt(event, rule.key)
      if (!scheduledAt || Date.parse(scheduledAt) <= Date.now()) return null
      return {
        id: createId(),
        title: `${event.title} · ${rule.label}`,
        description: `Upcoming event: ${event.title}`,
        sourceType: 'event',
        sourceId: event.id,
        sourceTitle: event.title,
        scheduledAt,
        nextAt: scheduledAt,
        nextKind: 'schedule',
        repeat: 'none',
        priority: 'High',
        sound: 'system',
        escalationMinutes: 0,
        escalationCount: 0,
        maxEscalations: 3,
        status: 'active',
        createdAt: new Date().toISOString(),
        scheduleRevisionAt: new Date().toISOString(),
        contextRule: rule.key,
      }
    }).filter(Boolean)

    if (!created.length) {
      setContextMessage('This event has no preparation reminders left in the future.')
      return
    }
    created.forEach(onSave)
    setContextMessage(`${created.length} contextual reminder${created.length === 1 ? '' : 's'} added for ${event.title}.`)
  }

  function sourceName(reminder) {
    if (reminder.sourceType === 'task') {
      return tasks.find(task => task.id === reminder.sourceId)?.title || reminder.sourceTitle || 'Task no longer available'
    }
    if (reminder.sourceType === 'event') {
      return events.find(event => event.id === reminder.sourceId)?.title || reminder.sourceTitle || 'Event no longer available'
    }
    return ''
  }

  return (
    <>
      <section className="page-title-row reminders-title-row">
        <div><p className="eyebrow">KEEP THE IMPORTANT THINGS CLOSE</p><h1>Smart reminders<span>.</span></h1><p className="welcome-subtitle">A gentle nudge, connected to the things already on your schedule.</p></div>
        <button type="button" className="primary-button" onClick={() => openForm()}><Icon name="plus" size={16} /> New reminder</button>
      </section>

      <section className="surface-card contextual-reminder-card">
        <div>
          <p className="eyebrow">CONTEXTUAL PREPARATION</p>
          <h2>Get ready for an event.</h2>
          <p>Add a reminder the evening before, one hour before, and fifteen minutes before an event.</p>
        </div>
        <div className="contextual-reminder-actions">
          <label className="task-form-field"><span>Choose an event</span><select aria-label="Event for contextual reminders" value={eventId} onChange={event => { setEventId(event.target.value); setContextMessage('') }}><option value="">Select an event</option>{events.map(event => <option key={event.id} value={event.id}>{event.title} · {formatDate(parseDateKey(event.date))}</option>)}</select></label>
          <button type="button" className="calendar-today" onClick={addContextualSet} disabled={!eventId}>Create preparation set</button>
        </div>
        {contextMessage && <p className="contextual-reminder-message" role="status">{contextMessage}</p>}
      </section>

      <section className="surface-card reminder-list-card">
        <div className="reminder-list-heading">
          <div><h2>Your reminders</h2><span>{filteredReminders.length} {filteredReminders.length === 1 ? 'reminder' : 'reminders'}</span></div>
          <div className="filter-tabs" role="group" aria-label="Filter reminders">
            {['Upcoming', 'All', 'Completed'].map(option => <button type="button" key={option} className={filter === option ? 'filter-active' : ''} onClick={() => setFilter(option)}>{option}</button>)}
          </div>
        </div>
        {filteredReminders.length ? (
          <div className="reminder-list">
            {filteredReminders.map(reminder => {
              const when = reminder.status === 'active'
                ? reminder.nextAt
                : reminder.completedAt || reminder.scheduledAt
              const linkedSource = sourceName(reminder)
              return (
                <article className={`reminder-card reminder-card-${reminder.status}`} key={reminder.id}>
                  <div className="reminder-card-content">
                    <span className={`reminder-priority reminder-priority-${(reminder.priority || 'Medium').toLowerCase()}`}>{reminder.priority || 'Medium'}</span>
                    <div className="reminder-card-copy">
                      <div className="reminder-card-title"><strong>{reminder.title}</strong><span className={`reminder-status reminder-status-${reminder.status}`}>{reminder.status}</span></div>
                      <p>{when ? new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(when)) : 'No further alerts scheduled'}</p>
                      {linkedSource && <span className="reminder-linked-source">Linked {reminder.sourceType}: {linkedSource}</span>}
                      {reminder.repeat !== 'none' && <span className="reminder-linked-source">Repeats {reminder.repeat}</span>}
                      {reminder.escalationMinutes > 0 && <span className="reminder-linked-source">Escalates every {reminder.escalationMinutes} min · up to {reminder.maxEscalations} times</span>}
                      {reminder.pausedReason && <span className="reminder-paused-reason">{reminder.pausedReason}</span>}
                      {reminder.description && <span className="reminder-linked-source">{reminder.description}</span>}
                    </div>
                  </div>
                  <div className="reminder-card-actions">
                    {reminder.status === 'active' && <>
                      <button type="button" className="calendar-today" onClick={() => onSnooze(reminder.id, 10)}>Snooze 10 min</button>
                      <button type="button" className="calendar-today" onClick={() => onSnooze(reminder.id, 60)}>Snooze 1 hour</button>
                      <button type="button" className="calendar-today" onClick={() => onComplete(reminder.id)}>{reminder.repeat === 'none' ? 'Mark complete' : 'Done for now'}</button>
                    </>}
                    <button type="button" className="icon-button" aria-label={`Edit ${reminder.title}`} onClick={() => openForm(reminder)}><Icon name="edit" size={16} /></button>
                    <button type="button" className="row-delete" aria-label={`Delete ${reminder.title}`} onClick={() => onDelete(reminder.id)}><Icon name="trash" size={16} /></button>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <div className="empty-state"><span className="empty-state-icon"><Icon name="bell" size={22} /></span><h3>No reminders here</h3><p>Create a reminder or connect one to an existing task or event.</p><button type="button" className="primary-button" onClick={() => openForm()}><Icon name="plus" size={16} /> New reminder</button></div>
        )}
      </section>

      {formOpen && <ReminderEditor
        reminder={editingReminder}
        tasks={tasks}
        events={events}
        onClose={() => setFormOpen(false)}
        onSave={draft => {
          if (onSave(draft)) setFormOpen(false)
        }}
      />}
    </>
  )
}

function ReminderEditor({ reminder, tasks, events, onClose, onSave }) {
  const [draft, setDraft] = useState(() => ({
    id: reminder?.id,
    title: reminder?.title || '',
    description: reminder?.description || '',
    sourceType: reminder?.sourceType || 'none',
    sourceId: reminder?.sourceId || '',
    scheduledAt: localDateTimeValue(
      reminder?.nextAt || (Date.parse(reminder?.scheduledAt) > Date.now() ? reminder.scheduledAt : ''),
    ),
    repeat: reminder?.repeat || 'none',
    priority: reminder?.priority || 'Medium',
    sound: reminder?.sound || 'system',
    escalationMinutes: reminder?.escalationMinutes || 0,
    maxEscalations: reminder?.maxEscalations || 3,
    legacyKey: reminder?.legacyKey || '',
  }))
  const [error, setError] = useState('')
  const sourceValue = draft.sourceType === 'none' ? '' : `${draft.sourceType}:${draft.sourceId}`

  function update(field, value) {
    setDraft(current => ({ ...current, [field]: value }))
  }

  function submit(event) {
    event.preventDefault()
    const scheduledAt = new Date(draft.scheduledAt)
    if (!draft.title.trim()) {
      setError('Enter a title for this reminder.')
      return
    }
    if (!Number.isFinite(scheduledAt.getTime())) {
      setError('Choose a valid date and time.')
      return
    }
    if (scheduledAt.getTime() <= Date.now()) {
      setError('Choose a date and time in the future.')
      return
    }
    if (draft.repeat !== 'none' && Number(draft.escalationMinutes)) {
      setError('Escalation is available for one-time reminders. Choose no repeat or turn escalation off.')
      return
    }
    const [sourceType = 'none', sourceId = ''] = (sourceValue || 'none:').split(':')
    onSave({
      ...draft,
      id: draft.id || createId(),
      title: draft.title.trim(),
      description: draft.description.trim(),
      sourceType,
      sourceId,
      scheduledAt: scheduledAt.toISOString(),
      escalationMinutes: Number(draft.escalationMinutes),
      contextRule: '',
    })
  }

  return (
    <div className="task-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
      <form className="task-editor-modal reminder-editor-modal" onSubmit={submit}>
        <div className="task-editor-heading">
          <div><p className="eyebrow">REMINDER DETAILS</p><h2>{reminder ? 'Edit reminder' : 'Create a reminder'}</h2></div>
          <button type="button" className="icon-button" aria-label="Close reminder form" onClick={onClose}>×</button>
        </div>
        <div className="task-form-grid">
          <label className="task-form-field task-form-title"><span>Reminder title</span><input autoFocus required maxLength={180} value={draft.title} onChange={event => update('title', event.target.value)} placeholder="What should you remember?" /></label>
          <label className="task-form-field"><span>Date and time (AM/PM)</span><input required type="datetime-local" lang="en-US" step="60" value={draft.scheduledAt} onChange={event => update('scheduledAt', event.target.value)} /></label>
          <label className="task-form-field"><span>Link to task or event</span><select value={sourceValue} onChange={event => {
            const [sourceType = 'none', sourceId = ''] = (event.target.value || 'none:').split(':')
            const source = sourceType === 'task' ? tasks.find(item => item.id === sourceId) : events.find(item => item.id === sourceId)
            setDraft(current => ({ ...current, sourceType, sourceId, title: current.title || source?.title || '' }))
          }}><option value="">Not linked</option><optgroup label="Tasks">{tasks.map(task => <option key={task.id} value={`task:${task.id}`}>{task.title}</option>)}</optgroup><optgroup label="Events">{events.map(event => <option key={event.id} value={`event:${event.id}`}>{event.title} · {formatDate(parseDateKey(event.date))}</option>)}</optgroup></select></label>
          <label className="task-form-field"><span>Repeat</span><select value={draft.repeat} onChange={event => update('repeat', event.target.value)}>{reminderRepeats.map(repeat => <option key={repeat} value={repeat}>{repeat === 'none' ? 'One time' : repeat[0].toUpperCase() + repeat.slice(1)}</option>)}</select></label>
          <label className="task-form-field"><span>Priority</span><select value={draft.priority} onChange={event => update('priority', event.target.value)}>{taskPriorities.map(priority => <option key={priority}>{priority}</option>)}</select></label>
          <label className="task-form-field"><span>Notification sound</span><select value={draft.sound} onChange={event => update('sound', event.target.value)}><option value="system">System default</option><option value="gentle">Gentle tone</option><option value="chime">Chime</option><option value="silent">Silent</option></select></label>
          <label className="task-form-field"><span>Escalate if incomplete</span><select value={draft.escalationMinutes} disabled={draft.repeat !== 'none'} onChange={event => update('escalationMinutes', Number(event.target.value))}><option value={0}>No escalation</option><option value={15}>Every 15 minutes</option><option value={30}>Every 30 minutes</option><option value={60}>Every hour</option></select></label>
          <label className="task-form-field"><span>Reminder note</span><input maxLength={240} value={draft.description} onChange={event => update('description', event.target.value)} placeholder="Optional detail" /></label>
        </div>
        <p className="reminder-editor-hint">Snooze or complete this reminder from your reminder list. One-time reminders can escalate up to three times.</p>
        {error && <p className="task-form-error" role="alert">{error}</p>}
        <div className="task-editor-actions"><button type="button" className="calendar-today" onClick={onClose}>Cancel</button><button type="submit" className="primary-button">{reminder ? 'Save changes' : 'Create reminder'}</button></div>
      </form>
    </div>
  )
}

function ComingSoonPage({ title }) {
  return (
    <section className="coming-soon surface-card">
      <span className="coming-soon-icon"><Icon name="spark" size={24} /></span>
      <p className="eyebrow">A LITTLE MORE SPACE TO GROW</p>
      <h1>{title}<span>.</span></h1>
      <p>This part of your workspace is coming soon. Your tasks and notes are ready to use today.</p>
    </section>
  )
}

export default App
