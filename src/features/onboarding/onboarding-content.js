export const APP_VERSION = '1.1.5'
export const ONBOARDING_VERSION = 1
export const PROJECT_ATTRIBUTION = 'Made by Harshit Dandhare'

export const ONBOARDING_STORAGE_KEY = 'mydesk-onboarding-state'

export function isValidOnboardingState(value) {
  return Boolean(
    value
    && typeof value === 'object'
    && !Array.isArray(value)
    && typeof value.completed === 'boolean'
    && Number.isInteger(value.version)
    && value.version >= 1
    && (value.skipped === undefined || typeof value.skipped === 'boolean')
    && (value.completedAt === undefined || (typeof value.completedAt === 'string' && (!value.completedAt || Number.isFinite(Date.parse(value.completedAt)))))
  )
}

export function createOnboardingState({ skipped = false, version = ONBOARDING_VERSION, completedAt = new Date().toISOString() } = {}) {
  return {
    completed: true,
    skipped: Boolean(skipped),
    completedAt,
    version,
  }
}

export function shouldShowOnboarding({ settingsReady, onboardingState, userProfile }) {
  if (!settingsReady) return false
  if (onboardingState?.completed === true) return false
  // Existing installations upgraded from earlier versions already saved a personal profile.
  if (userProfile) return false
  return true
}

export const GLOBAL_SEARCH_EXAMPLES = [
  { query: 'Create task', action: 'Opens the task editor to add a new task' },
  { query: 'Create note', action: 'Creates and opens a new Markdown note' },
  { query: 'Set reminder', action: 'Opens the reminder editor with date and time' },
  { query: 'Start focus', action: 'Starts a 25-minute focus timer session' },
  { query: 'Open calendar', action: 'Jumps straight to your Calendar view' },
]

export const SHORTCUT_GUIDE_ITEMS = [
  { id: 'in-app-search', label: 'In-app Search & Commands', fallback: 'Ctrl + K', note: 'Works inside MyDesk' },
  { id: 'globalSearch', label: 'Global Search (anywhere)', fallback: 'Ctrl + Alt + K', note: 'Desktop global shortcut' },
  { id: 'quickCapture', label: 'Quick Capture', fallback: 'Ctrl + Alt + Space', note: 'Desktop global shortcut' },
  { id: 'startFocus', label: 'Start Focus Session', fallback: 'Ctrl + Alt + F', note: 'Desktop global shortcut' },
  { id: 'toggleMainWindow', label: 'Show / Hide MyDesk', fallback: 'Ctrl + Alt + M', note: 'Desktop global shortcut' },
]

export const BACKUP_EXPORT_SUMMARY = {
  backup: {
    title: 'Backup & Restore (.sqlite)',
    description: 'On Windows desktop, Create backup saves a SQLite snapshot of your database alongside a matching -attachments folder. Automatic daily backups retain the latest 30 days. Import backup restores that .sqlite snapshot and its attachments, and creates a safety copy first.',
  },
  export: {
    title: 'JSON Data Export',
    description: 'Export Everything as JSON (tasks, reminders, alarms and alarm history, notes with Base64-embedded attachments, calendar events, focus sessions, scheduled focus blocks, and settings), or export Notes, Tasks, or Calendar separately. Digital Wellbeing app-usage history is kept device-local and is not included in JSON export.',
  },
}

export const WHATS_NEW_RELEASE = {
  version: APP_VERSION,
  title: 'Guided onboarding & Getting Started',
  items: [
    'Interactive 6-step first-launch walkthrough with Back, Next, Skip, and Get Started controls.',
    'Explore MyDesk and Getting Started guide in Settings for shortcuts, search commands, custom quotes, and backup help.',
    'Onboarding completion is stored independently from your tasks and preserved across future app updates.',
  ],
}

export const SAMPLE_PREVIEW_QUOTES = [
  'Work in silence. Let success make the noise.',
  'Small steps. Big results.',
  'Your future is created by what you do today.',
]

export const ONBOARDING_STEPS = [
  {
    id: 'welcome',
    eyebrow: 'WELCOME TO MYDESK',
    title: 'Your PC. Your Data. Your Productivity.',
    summary: 'MyDesk brings your tasks, reminders, notes, calendar events, alarms, focus sessions, and daily timeline together in one calm workspace.',
    highlights: [
      { label: 'Local-first', detail: 'Core tools run right on your device without needing an internet connection.' },
      { label: 'Works offline', detail: 'Manage tasks, notes, calendar, reminders, and alarms with no mandatory account.' },
      { label: 'Your data stays local', detail: 'Stored on your device by default; cloud sync is strictly optional in Settings.' },
      { label: 'One calm workspace', detail: 'Switch cleanly between planning, writing, focus, and daily history.' },
    ],
  },
  {
    id: 'organize',
    eyebrow: 'ORGANIZE YOUR DAY',
    title: 'Plan tasks, schedules, and reminders',
    summary: 'Keep daily work structured with tasks, subtasks, goals, calendar views, and timely reminders so important things stay visible.',
    highlights: [
      { label: 'Tasks & subtasks', detail: 'Break down work with priorities, categories, due dates, and completion history.' },
      { label: 'Goals & daily planning', detail: 'Link tasks to goals and track today’s priorities right from the Dashboard.' },
      { label: 'Calendar & events', detail: 'Switch between month, week, day, and agenda views with recurring events.' },
      { label: 'Reminders & alarms', detail: 'Set one-time or recurring reminders and alarms with built-in or personal tones.' },
    ],
  },
  {
    id: 'search',
    eyebrow: 'GLOBAL SEARCH & COMMANDS',
    title: 'Jump anywhere in seconds',
    summary: 'Open the command palette inside MyDesk with Ctrl + K, or from anywhere on Windows desktop with Ctrl + Alt + K while MyDesk is running.',
    highlights: [
      { label: 'Run commands fast', detail: 'Create tasks, notes, reminders, or start focus sessions by typing.' },
      { label: 'Find stored items', detail: 'Search existing tasks, notes, reminders, events, goals, and activity.' },
      { label: 'Customizable shortcut', detail: 'Change global shortcuts any time in Settings → Global shortcuts.' },
    ],
  },
  {
    id: 'focus',
    eyebrow: 'FOCUS & DIGITAL WELLBEING',
    title: 'Protect deep work time',
    summary: 'Use timestamp-based focus sessions to stay on track and review how your day went alongside local Digital Wellbeing insights.',
    highlights: [
      { label: 'Focus sessions', detail: 'Start timed sessions, pause or resume, and optionally link work to a task.' },
      { label: 'Floating timer window', detail: 'On desktop, keep the compact Focus Timer visible over other apps.' },
      { label: 'Session history', detail: 'Review completed focus sessions and daily totals on Dashboard and Timeline.' },
      { label: 'Digital Wellbeing', detail: 'Desktop app usage is measured locally, can be paused, and can be deleted anytime.' },
    ],
  },
  {
    id: 'customize',
    eyebrow: 'MAKE MYDESK YOURS',
    title: 'Personal quotes, themes, and feel',
    summary: 'Shape your workspace with built-in themes, gentle sound preferences, and your own daily motivational quotes.',
    highlights: [
      { label: 'Personal quotes', detail: 'Click the + button on the Dashboard quote card to add your own quotes (saved on this device).' },
      { label: 'Daily rotation', detail: 'Cycle through built-in and personal quotes with the arrow button.' },
      { label: 'Themes & audio', detail: 'Choose Warm, Calm, Dark, Ocean, or Forest, plus sound volume and alarm tones.' },
      { label: 'Personal profile', detail: 'Add your name and birthday below if you want personalized greetings (optional).' },
    ],
  },
  {
    id: 'control',
    eyebrow: 'YOUR DATA, YOUR CONTROL',
    title: 'Timeline, backups, and exports',
    summary: 'Review past days in Timeline and keep portable copies of your workspace whenever you need to back up or move devices.',
    highlights: [
      { label: 'Daily Timeline', detail: 'Inspect tasks, events, reminders, alarms, notes, focus sessions, and schedule changes by date.' },
      { label: 'Backup & Restore', detail: 'Desktop Create backup saves a .sqlite snapshot plus its -attachments folder. Import backup restores that .sqlite snapshot with a safety copy first.' },
      { label: 'JSON Export', detail: 'Export Everything (excluding Digital Wellbeing history) or Notes, Tasks, and Calendar as JSON files for portable copies.' },
    ],
  },
]
