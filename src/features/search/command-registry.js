export function createCommandRegistry(handlers) {
  return [
    // Navigation
    {
      id: 'nav-dashboard',
      name: 'Open Dashboard',
      description: 'Overview of today’s tasks, notes, and activity',
      category: 'Navigation',
      keywords: ['home', 'overview', 'studio', 'summary'],
      aliases: ['go home', 'open home'],
      execute: () => handlers.navigate('Dashboard'),
    },
    {
      id: 'nav-tasks',
      name: 'Open Tasks',
      description: 'Manage tasks, subtasks, and priorities',
      category: 'Navigation',
      keywords: ['todo', 'checklist', 'work', 'items'],
      aliases: ['show tasks', 'view tasks'],
      execute: () => handlers.openTasksView('All', ''),
    },
    {
      id: 'nav-calendar',
      name: 'Open Calendar',
      description: 'View events, schedules, and monthly agenda',
      category: 'Navigation',
      keywords: ['schedule', 'dates', 'month', 'week', 'events'],
      aliases: ['show calendar', 'go to calendar'],
      execute: () => handlers.navigate('Calendar'),
    },
    {
      id: 'nav-notes',
      name: 'Open Notes',
      description: 'Browse, write, and organize Markdown notes',
      category: 'Navigation',
      keywords: ['docs', 'writing', 'journal', 'markdown'],
      aliases: ['show notes', 'view notes'],
      execute: () => handlers.navigate('Notes'),
    },
    {
      id: 'nav-reminders',
      name: 'Open Reminders',
      description: 'Manage scheduled reminders and repeats',
      category: 'Navigation',
      keywords: ['alerts', 'notify', 'follow up', 'alarms'],
      aliases: ['show reminders', 'view reminders'],
      execute: () => handlers.navigate('Reminders'),
    },
    {
      id: 'nav-goals',
      name: 'Open Goals',
      description: 'View and filter tasks linked to your goals',
      category: 'Navigation',
      keywords: ['targets', 'objectives', 'milestones', 'progress'],
      aliases: ['show goals', 'my goals'],
      execute: () => handlers.openGoals(),
    },
    {
      id: 'nav-timeline',
      name: 'Open Timeline',
      description: 'Review daily schedule and activity history',
      category: 'Navigation',
      keywords: ['history', 'log', 'day', 'activity'],
      aliases: ['show timeline', 'daily timeline'],
      execute: () => handlers.openTimeline(''),
    },
    {
      id: 'nav-digital-wellbeing',
      name: 'Open Digital Wellbeing',
      description: 'Inspect screen time and app usage categories',
      category: 'Navigation',
      keywords: ['screen time', 'apps', 'usage', 'focus'],
      aliases: ['wellbeing', 'show wellbeing'],
      execute: () => handlers.navigate('Digital Wellbeing'),
    },
    {
      id: 'nav-settings',
      name: 'Open Settings',
      description: 'Themes, profile, audio, shortcuts, and backups',
      category: 'Navigation',
      keywords: ['preferences', 'theme', 'profile', 'backup', 'shortcuts'],
      aliases: ['preferences', 'open preferences'],
      execute: () => handlers.navigate('Settings'),
    },

    // Creation
    {
      id: 'create-task',
      name: 'Create Task',
      description: 'Open the task editor to add a new task',
      category: 'Create',
      keywords: ['add task', 'new task', 'todo', 'make task'],
      aliases: ['add a task', 'new todo'],
      execute: params => handlers.openCreateTask(params),
    },
    {
      id: 'create-note',
      name: 'Create Note',
      description: 'Create and open a new note',
      category: 'Create',
      shortcut: 'Ctrl+Alt+Space',
      keywords: ['add note', 'new note', 'write note', 'jot'],
      aliases: ['add a note', 'new note'],
      execute: params => handlers.createNote(params?.text || ''),
    },
    {
      id: 'create-reminder',
      name: 'Create Reminder',
      description: 'Open the reminder editor with optional date and time',
      category: 'Create',
      keywords: ['add reminder', 'new reminder', 'remind me', 'alert'],
      aliases: ['set reminder', 'add a reminder'],
      execute: params => handlers.openCreateReminder(params),
    },
    {
      id: 'create-event',
      name: 'Create Event',
      description: 'Open the calendar event editor',
      category: 'Create',
      keywords: ['add event', 'new event', 'schedule', 'meeting', 'appointment'],
      aliases: ['add calendar event', 'schedule event'],
      execute: params => handlers.openCreateEvent(params),
    },

    // Productivity
    {
      id: 'prod-start-focus',
      name: 'Start Focus Session',
      description: 'Start a 25-minute deep work focus timer',
      category: 'Productivity',
      shortcut: 'Ctrl+Alt+F',
      keywords: ['pomodoro', 'timer', 'deep work', 'concentrate', 'start focus'],
      aliases: ['begin focus', 'focus timer'],
      execute: params => handlers.startFocus(params?.minutes || 25),
    },
    {
      id: 'prod-today-tasks',
      name: "Show Today's Tasks",
      description: 'Jump to the Dashboard view of tasks due today',
      category: 'Productivity',
      keywords: ['today', 'daily', 'due today', 'agenda'],
      aliases: ['todays tasks', 'tasks today'],
      execute: params => handlers.showTodayTasks(params?.date),
    },
    {
      id: 'prod-overdue-tasks',
      name: 'Show Overdue Tasks',
      description: 'Filter tasks past their due date',
      category: 'Productivity',
      keywords: ['late', 'past due', 'missed', 'urgent'],
      aliases: ['overdue', 'late tasks'],
      execute: () => handlers.openTasksView('Overdue', ''),
    },
    {
      id: 'prod-completed-tasks',
      name: 'Show Completed Tasks',
      description: 'Review finished tasks',
      category: 'Productivity',
      keywords: ['done', 'finished', 'completed'],
      aliases: ['completed', 'done tasks'],
      execute: () => handlers.openTasksView('Completed', ''),
    },
    {
      id: 'prod-recent-activity',
      name: 'Show Recent Activity',
      description: "Open today's Timeline and activity history",
      category: 'Productivity',
      keywords: ['history', 'log', 'recent', 'timeline', 'today'],
      aliases: ['recent activity', 'activity log'],
      execute: params => handlers.openTimeline(params?.date || ''),
    },
  ]
}

export function matchCommands(commands, rawQuery) {
  const query = String(rawQuery || '').trim().toLowerCase()
  if (!query) return commands

  const scored = []
  for (const command of commands) {
    const name = command.name.toLowerCase()
    const desc = command.description.toLowerCase()
    const keywords = (command.keywords || []).map(k => k.toLowerCase())
    const aliases = (command.aliases || []).map(a => a.toLowerCase())

    let score = 0
    if (name === query || aliases.includes(query)) score = 100
    else if (name.startsWith(query) || aliases.some(a => a.startsWith(query))) score = 88
    else if (name.includes(query)) score = 74
    else if (keywords.some(k => k === query)) score = 68
    else if (keywords.some(k => k.includes(query)) || aliases.some(a => a.includes(query))) score = 58
    else if (desc.includes(query) || command.category.toLowerCase().includes(query)) score = 40

    if (score > 0) scored.push({ command, score })
  }

  return scored.sort((a, b) => b.score - a.score).map(entry => entry.command)
}
