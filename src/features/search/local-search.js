import { extractDateInfo } from './intent-parser.js'

const DEFAULT_LIMIT = 6

function scoreMatch(queryLower, title = '', secondary = '', isDateMatch = false) {
  const normTitle = String(title || '').toLowerCase()
  const normSec = String(secondary || '').toLowerCase()
  if (normTitle === queryLower) return 100
  if (normTitle.startsWith(queryLower)) return 85
  if (normTitle.includes(queryLower)) return 70
  if (isDateMatch) return 62
  if (normSec.includes(queryLower)) return 45
  return 0
}

function snippet(text, queryLower, maxLength = 96) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim()
  if (!clean) return ''
  if (clean.length <= maxLength) return clean
  const idx = clean.toLowerCase().indexOf(queryLower)
  if (idx === -1) return `${clean.slice(0, maxLength - 1)}…`
  const start = Math.max(0, idx - 28)
  const end = Math.min(clean.length, start + maxLength)
  return `${start > 0 ? '…' : ''}${clean.slice(start, end).trim()}${end < clean.length ? '…' : ''}`
}

function matchesDate(value, dateInfo) {
  if (!dateInfo || typeof value !== 'string' || !value) return false
  if (dateInfo.date && value.startsWith(dateInfo.date)) return true
  if (dateInfo.monthDay && value.length >= 10 && value.slice(5, 10) === dateInfo.monthDay) return true
  return false
}

export function runLocalSearch(rawQuery, data, limit = DEFAULT_LIMIT) {
  const query = String(rawQuery || '').trim().slice(0, 200)
  const tasks = Array.isArray(data?.tasks) ? data.tasks : []
  const notes = Array.isArray(data?.notes) ? data.notes : []
  const reminders = Array.isArray(data?.reminders) ? data.reminders : []
  const alarms = Array.isArray(data?.alarms) ? data.alarms : []
  const events = Array.isArray(data?.events) ? data.events : []
  const alarmHistory = Array.isArray(data?.alarmHistory) ? data.alarmHistory : []

  if (!query) {
    const recentItems = [
      ...tasks.slice(-3).reverse().map(task => ({
        key: `recent-task-${task.id}`,
        category: 'tasks',
        title: task.title || 'Untitled task',
        subtitle: task.dueDate ? `Due ${task.dueDate}` : (task.category || 'Task'),
        badge: task.done || task.status === 'completed' ? 'Completed' : (task.priority || ''),
        action: { type: 'open-task', query: task.title || '' },
        preview: {
          type: 'Task',
          title: task.title || 'Untitled task',
          status: task.done || task.status === 'completed' ? 'Completed' : (task.status || 'Pending'),
          meta: [
            task.priority ? `${task.priority} priority` : '',
            task.dueDate ? `Due ${task.dueDate}` : '',
            task.category || '',
            task.goal ? `Goal: ${task.goal}` : '',
          ].filter(Boolean),
          body: task.description || task.notes || '',
          subtasks: Array.isArray(task.subtasks) ? task.subtasks.slice(0, 6) : [],
        },
      })),
      ...notes.filter(note => !note.archived).slice(0, 3).map(note => ({
        key: `recent-note-${note.id}`,
        category: 'notes',
        title: note.title || 'Untitled note',
        subtitle: note.category || String(note.updatedAt || '').slice(0, 10),
        badge: 'Note',
        action: { type: 'open-note', id: note.id },
        preview: {
          type: 'Note',
          title: note.title || 'Untitled note',
          status: note.pinned ? 'Pinned' : '',
          meta: [note.category || '', note.updatedAt ? `Updated ${String(note.updatedAt).slice(0, 10)}` : ''].filter(Boolean),
          body: String(note.body || '').slice(0, 520),
          tags: Array.isArray(note.tags) ? note.tags : [],
        },
      })),
    ]
    return { query: '', groups: [], totalCount: 0, categoryErrors: {}, recentItems, dateQuery: null }
  }

  const q = query.toLowerCase()
  const dateInfo = extractDateInfo(query)
  const categoryErrors = {}
  const groups = []

  const addGroup = (category, label, items) => {
    const sorted = items.filter(item => item.score > 0).sort((a, b) => b.score - a.score)
    if (sorted.length > 0) {
      groups.push({ category, label, items: sorted.slice(0, limit), totalMatches: sorted.length })
    }
  }

  try {
    addGroup('tasks', 'Tasks', tasks.map(task => {
      const secondary = [task.description, task.notes, task.category, task.project, task.goal, ...(task.tags || [])].filter(Boolean).join(' ')
      const isDateMatch = matchesDate(task.dueDate, dateInfo) || matchesDate(task.startDate, dateInfo) || matchesDate(task.completedAt, dateInfo)
      const status = task.done || task.status === 'completed' ? 'Completed' : task.status === 'postponed' ? 'Postponed' : 'Pending'
      return {
        key: `task-${task.id}`,
        category: 'tasks',
        title: task.title || 'Untitled task',
        subtitle: [task.dueDate ? `Due ${task.dueDate}` : '', task.category || '', task.goal ? `Goal: ${task.goal}` : ''].filter(Boolean).join(' · ') || 'Task',
        badge: status,
        score: scoreMatch(q, task.title, secondary, isDateMatch),
        action: { type: 'open-task', query: task.title || '', status },
        preview: {
          type: 'Task',
          title: task.title || 'Untitled task',
          status,
          meta: [
            task.priority ? `${task.priority} priority` : '',
            task.dueDate ? `Due ${task.dueDate}` : '',
            task.startDate ? `Start ${task.startDate}` : '',
            task.category || '',
            task.goal ? `Goal: ${task.goal}` : '',
          ].filter(Boolean),
          body: task.description || task.notes || '',
          subtasks: Array.isArray(task.subtasks) ? task.subtasks.slice(0, 6) : [],
          tags: Array.isArray(task.tags) ? task.tags : [],
        },
      }
    }))
  } catch (error) {
    console.error('Local search failed for tasks:', error)
    categoryErrors.tasks = 'Unable to search tasks.'
  }

  try {
    const subtasks = []
    for (const task of tasks) {
      for (const sub of task.subtasks || []) {
        subtasks.push({
          key: `subtask-${task.id}-${sub.id}`,
          category: 'subtasks',
          title: sub.title || '',
          subtitle: `In task: ${task.title}`,
          badge: sub.done ? 'Completed' : 'Pending',
          score: scoreMatch(q, sub.title, task.title),
          action: { type: 'open-task', query: task.title || '' },
        })
      }
    }
    addGroup('subtasks', 'Subtasks', subtasks)
  } catch (error) {
    console.error('Local search failed for subtasks:', error)
    categoryErrors.subtasks = 'Unable to search subtasks.'
  }

  try {
    addGroup('notes', 'Notes', notes.map(note => {
      const secondary = [note.body, note.category, ...(note.tags || [])].filter(Boolean).join(' ')
      const isDateMatch = matchesDate(note.dailyDate, dateInfo) || matchesDate(note.updatedAt, dateInfo)
      return {
        key: `note-${note.id}`,
        category: 'notes',
        title: note.title || 'Untitled note',
        subtitle: snippet(note.body, q) || note.category || String(note.updatedAt || '').slice(0, 10),
        badge: note.archived ? 'Archived' : (note.pinned ? 'Pinned' : (note.category || 'Note')),
        score: scoreMatch(q, note.title, secondary, isDateMatch),
        action: { type: 'open-note', id: note.id },
        preview: {
          type: 'Note',
          title: note.title || 'Untitled note',
          status: note.archived ? 'Archived' : (note.pinned ? 'Pinned' : ''),
          meta: [
            note.category || '',
            note.updatedAt ? `Updated ${String(note.updatedAt).slice(0, 10)}` : '',
          ].filter(Boolean),
          body: String(note.body || '').slice(0, 520),
          tags: Array.isArray(note.tags) ? note.tags : [],
        },
      }
    }))
  } catch (error) {
    console.error('Local search failed for notes:', error)
    categoryErrors.notes = 'Unable to search notes.'
  }

  try {
    const reminderItems = [
      ...reminders.map(reminder => {
        const secondary = [reminder.notes, reminder.sourceTitle, reminder.repeat].filter(Boolean).join(' ')
        const isDateMatch = matchesDate(reminder.scheduledAt, dateInfo) || matchesDate(reminder.nextAt, dateInfo)
        return {
          key: `reminder-${reminder.id}`,
          category: 'reminders',
          title: reminder.title || 'Untitled reminder',
          subtitle: [(reminder.nextAt || reminder.scheduledAt || '').slice(0, 16).replace('T', ' '), snippet(reminder.notes, q, 52)].filter(Boolean).join(' · ') || 'Reminder',
          badge: reminder.status === 'completed' ? 'Completed' : (reminder.status === 'paused' ? 'Paused' : 'Reminder'),
          score: scoreMatch(q, reminder.title, secondary, isDateMatch),
          action: { type: 'navigate', view: 'Reminders' },
        }
      }),
      ...alarms.map(alarm => {
        const label = alarm.label || `Alarm ${alarm.time || ''}`.trim()
        const isDateMatch = matchesDate(alarm.onceDate, dateInfo)
        return {
          key: `alarm-${alarm.id}`,
          category: 'reminders',
          title: label,
          subtitle: [alarm.time, alarm.profile || 'General', alarm.repeat].filter(Boolean).join(' · '),
          badge: alarm.enabled ? 'Alarm On' : 'Alarm Off',
          score: scoreMatch(q, label, `${alarm.profile || ''} ${alarm.repeat || ''}`, isDateMatch),
          action: { type: 'navigate', view: 'Alarms' },
        }
      }),
    ]
    addGroup('reminders', 'Reminders & Alarms', reminderItems)
  } catch (error) {
    console.error('Local search failed for reminders:', error)
    categoryErrors.reminders = 'Unable to search reminders & alarms.'
  }

  try {
    addGroup('events', 'Events', events.map(event => {
      const secondary = [event.category, event.notes, event.date, event.repeat].filter(Boolean).join(' ')
      const isDateMatch = matchesDate(event.date, dateInfo)
      return {
        key: `event-${event.id}`,
        category: 'events',
        title: event.title || 'Untitled event',
        subtitle: [event.date, event.startTime && event.endTime ? `${event.startTime}–${event.endTime}` : '', event.category].filter(Boolean).join(' · '),
        badge: event.category || 'Event',
        score: scoreMatch(q, event.title, secondary, isDateMatch),
        action: { type: 'open-timeline', date: event.date || '' },
        preview: {
          type: 'Event',
          title: event.title || 'Untitled event',
          status: event.category || 'Event',
          meta: [
            event.date || '',
            event.startTime && event.endTime ? `${event.startTime}–${event.endTime}` : (event.startTime || 'All day'),
            event.repeat && event.repeat !== 'none' ? `Repeats ${event.repeat}` : '',
          ].filter(Boolean),
          body: event.notes || '',
        },
      }
    }))
  } catch (error) {
    console.error('Local search failed for events:', error)
    categoryErrors.events = 'Unable to search events.'
  }

  try {
    const goalsMap = new Map()
    for (const task of tasks) {
      const goal = typeof task.goal === 'string' ? task.goal.trim() : ''
      if (!goal) continue
      const key = goal.toLowerCase()
      const current = goalsMap.get(key) || { name: goal, total: 0, completed: 0 }
      current.total += 1
      if (task.done || task.status === 'completed') current.completed += 1
      goalsMap.set(key, current)
    }
    addGroup('goals', 'Goals', [...goalsMap.values()].map(goal => ({
      key: `goal-${goal.name.toLowerCase()}`,
      category: 'goals',
      title: goal.name,
      subtitle: `${goal.completed}/${goal.total} tasks completed`,
      badge: 'Goal',
      score: scoreMatch(q, goal.name),
      action: { type: 'open-task', query: goal.name },
    })))
  } catch (error) {
    console.error('Local search failed for goals:', error)
    categoryErrors.goals = 'Unable to search goals.'
  }

  try {
    const activityItems = []
    for (const task of tasks) {
      for (const entry of task.history || []) {
        const entryDate = String(entry.occurredAt || entry.at || '').slice(0, 10)
        const actionText = entry.action || entry.type || 'Activity'
        const isDateMatch = matchesDate(entryDate, dateInfo)
        activityItems.push({
          key: `hist-${task.id}-${entry.id || entryDate + actionText}`,
          category: 'activity',
          title: task.title || 'Task activity',
          subtitle: [entryDate, actionText].filter(Boolean).join(' · '),
          badge: 'Activity',
          score: scoreMatch(q, task.title, `${actionText} ${entry.from || ''} ${entry.to || ''}`, isDateMatch),
          action: { type: 'open-timeline', date: entryDate },
        })
      }
    }
    for (const entry of alarmHistory) {
      const entryDate = String(entry.occurredAt || '').slice(0, 10)
      activityItems.push({
        key: `alarm-hist-${entry.id}`,
        category: 'activity',
        title: entry.label || 'Alarm',
        subtitle: `${entryDate} · Alarm ${entry.action}`,
        badge: 'History',
        score: scoreMatch(q, entry.label || 'Alarm', entry.action, matchesDate(entryDate, dateInfo)),
        action: { type: 'open-timeline', date: entryDate },
      })
    }
    addGroup('activity', 'Timeline & Activity', activityItems)
  } catch (error) {
    console.error('Local search failed for activity:', error)
    categoryErrors.activity = 'Unable to search activity history.'
  }

  const totalCount = groups.reduce((sum, group) => sum + group.items.length, 0)
  return {
    query,
    groups,
    totalCount,
    categoryErrors,
    recentItems: [],
    dateQuery: dateInfo ? (dateInfo.date || dateInfo.monthDay) : null,
  }
}
