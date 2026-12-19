const { DatabaseSync } = require('node:sqlite')

const MAX_QUERY_LENGTH = 200
const DEFAULT_LIMIT_PER_CATEGORY = 6
const MAX_LIMIT_PER_CATEGORY = 20

const MONTHS = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
}

function escapeLike(value) {
  return value.replace(/[\\%_]/g, char => `\\${char}`)
}

function parseDateQuery(rawQuery, now = new Date()) {
  const lower = rawQuery.trim().toLowerCase()
  if (!lower) return null

  const formatLocal = date => [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')

  if (lower === 'today') return { full: formatLocal(now), monthDay: formatLocal(now).slice(5) }
  if (lower === 'yesterday') {
    const d = new Date(now)
    d.setDate(d.getDate() - 1)
    return { full: formatLocal(d), monthDay: formatLocal(d).slice(5) }
  }
  if (lower === 'tomorrow') {
    const d = new Date(now)
    d.setDate(d.getDate() + 1)
    return { full: formatLocal(d), monthDay: formatLocal(d).slice(5) }
  }

  const iso = lower.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (iso) {
    return { full: `${iso[1]}-${iso[2]}-${iso[3]}`, monthDay: `${iso[2]}-${iso[3]}` }
  }

  const monthDayMatch = lower.match(/^([a-z]+)\s+(\d{1,2})(?:,?\s+(\d{4}))?$/)
  if (monthDayMatch && MONTHS[monthDayMatch[1]]) {
    const month = String(MONTHS[monthDayMatch[1]]).padStart(2, '0')
    const dayNum = Number(monthDayMatch[2])
    if (dayNum >= 1 && dayNum <= 31) {
      const day = String(dayNum).padStart(2, '0')
      return {
        full: monthDayMatch[3] ? `${monthDayMatch[3]}-${month}-${day}` : '',
        monthDay: `${month}-${day}`,
      }
    }
  }

  const dayMonthMatch = lower.match(/^(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?$/)
  if (dayMonthMatch && MONTHS[dayMonthMatch[2]]) {
    const month = String(MONTHS[dayMonthMatch[2]]).padStart(2, '0')
    const dayNum = Number(dayMonthMatch[1])
    if (dayNum >= 1 && dayNum <= 31) {
      const day = String(dayNum).padStart(2, '0')
      return {
        full: dayMonthMatch[3] ? `${dayMonthMatch[3]}-${month}-${day}` : '',
        monthDay: `${month}-${day}`,
      }
    }
  }

  return null
}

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

function formatSnippet(text, queryLower, maxLength = 96) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim()
  if (!clean) return ''
  if (clean.length <= maxLength) return clean
  const idx = clean.toLowerCase().indexOf(queryLower)
  if (idx === -1) return `${clean.slice(0, maxLength - 1)}…`
  const start = Math.max(0, idx - 28)
  const end = Math.min(clean.length, start + maxLength)
  return `${start > 0 ? '…' : ''}${clean.slice(start, end).trim()}${end < clean.length ? '…' : ''}`
}

function formatDurationSeconds(seconds) {
  const safe = Math.max(0, Number(seconds) || 0)
  const minutes = Math.round(safe / 60)
  if (minutes < 1) return `${Math.round(safe)}s`
  const hours = Math.floor(minutes / 60)
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`
}

function safeJsonParse(raw, fallback = null) {
  try {
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

function matchesDateValue(value, dateQuery) {
  if (!dateQuery || typeof value !== 'string' || !value) return false
  if (dateQuery.full && value.startsWith(dateQuery.full)) return true
  if (dateQuery.monthDay && value.length >= 10 && value.slice(5, 10) === dateQuery.monthDay) return true
  return false
}

class SearchService {
  constructor(databasePath, logger = console) {
    this.databasePath = databasePath
    this.logger = logger
    this.database = new DatabaseSync(databasePath)
    this.database.exec('PRAGMA busy_timeout = 5000')
    this.ensureIndexes()
  }

  hasTable(name) {
    const row = this.database.prepare(
      "SELECT 1 FROM sqlite_master WHERE type IN ('table', 'view') AND name = ?"
    ).get(name)
    return Boolean(row)
  }

  ensureIndexes() {
    const safeExec = sql => {
      try {
        this.database.exec(sql)
      } catch (error) {
        this.logger.warn?.(`Search index setup skipped: ${error.message}`)
      }
    }
    if (this.hasTable('tasks')) {
      safeExec('CREATE INDEX IF NOT EXISTS idx_tasks_title_lower ON tasks (lower(title))')
    }
    if (this.hasTable('task_subtasks')) {
      safeExec('CREATE INDEX IF NOT EXISTS idx_task_subtasks_title_lower ON task_subtasks (lower(title))')
    }
    if (this.hasTable('notes')) {
      safeExec('CREATE INDEX IF NOT EXISTS idx_notes_updated_at ON notes (updated_at DESC)')
    }
    if (this.hasTable('focus_sessions')) {
      safeExec('CREATE INDEX IF NOT EXISTS idx_focus_sessions_started_at ON focus_sessions (started_at DESC)')
    }
  }

  search(rawQuery, options = {}) {
    if (typeof rawQuery !== 'string') {
      throw new TypeError('Search query must be a string.')
    }
    const query = rawQuery.trim().slice(0, MAX_QUERY_LENGTH)
    const rawLimit = Number(options?.limitPerCategory)
    const limit = Number.isInteger(rawLimit) && rawLimit >= 1
      ? Math.min(MAX_LIMIT_PER_CATEGORY, rawLimit)
      : DEFAULT_LIMIT_PER_CATEGORY

    const emptyResult = {
      query,
      groups: [],
      totalCount: 0,
      categoryErrors: {},
      recentItems: [],
      dateQuery: null,
    }

    if (!query) {
      const recent = this.getRecentItems(emptyResult.categoryErrors)
      return { ...emptyResult, recentItems: recent }
    }

    const queryLower = query.toLowerCase()
    const likePattern = `%${escapeLike(queryLower)}%`
    const dateQuery = parseDateQuery(query)
    const categoryErrors = {}
    const groups = []

    const runCategory = (key, label, fn) => {
      try {
        const items = fn()
        if (items.length > 0) {
          groups.push({
            category: key,
            label,
            items: items
              .sort((a, b) => b.score - a.score)
              .slice(0, limit),
            totalMatches: items.length,
          })
        }
      } catch (error) {
        this.logger.error?.(`Global search failed for category "${key}":`, error)
        categoryErrors[key] = `Unable to search ${label.toLowerCase()}.`
      }
    }

    runCategory('tasks', 'Tasks', () => this.searchTasks(queryLower, likePattern, dateQuery, limit))
    runCategory('subtasks', 'Subtasks', () => this.searchSubtasks(queryLower, likePattern, limit))
    runCategory('notes', 'Notes', () => this.searchNotes(queryLower, likePattern, dateQuery, limit))
    runCategory('reminders', 'Reminders & Alarms', () => this.searchRemindersAndAlarms(queryLower, likePattern, dateQuery, limit))
    runCategory('events', 'Events', () => this.searchEvents(queryLower, dateQuery, limit))
    runCategory('goals', 'Goals', () => this.searchGoals(queryLower, limit))
    runCategory('focus', 'Focus History', () => this.searchFocusSessions(queryLower, likePattern, dateQuery, limit))
    runCategory('wellbeing', 'Digital Wellbeing', () => this.searchWellbeing(queryLower, likePattern, dateQuery, limit))
    runCategory('activity', 'Timeline & Activity', () => this.searchActivityHistory(queryLower, likePattern, dateQuery, limit))

    const totalCount = groups.reduce((sum, group) => sum + group.items.length, 0)
    return {
      query,
      groups,
      totalCount,
      categoryErrors,
      recentItems: [],
      dateQuery: dateQuery ? (dateQuery.full || dateQuery.monthDay) : null,
    }
  }

  getRecentItems(categoryErrors = {}) {
    const items = []
    try {
      if (this.hasTable('tasks')) {
        const rows = this.database.prepare('SELECT id, title, payload FROM tasks ORDER BY rowid DESC LIMIT 3').all()
        for (const row of rows) {
          const payload = safeJsonParse(row.payload, {})
          items.push({
            key: `recent-task-${row.id}`,
            category: 'tasks',
            title: row.title || payload.title || 'Untitled task',
            subtitle: payload.dueDate ? `Due ${payload.dueDate}` : (payload.category || 'Task'),
            badge: payload.status === 'completed' || payload.done ? 'Completed' : (payload.priority || ''),
            action: { type: 'open-task', query: row.title || payload.title || '' },
          })
        }
      }
    } catch (error) {
      this.logger.error?.('Unable to load recent tasks for search:', error)
      categoryErrors.tasks = 'Unable to load recent tasks.'
    }

    try {
      if (this.hasTable('notes')) {
        const rows = this.database.prepare(
          'SELECT id, title, category, updated_at FROM notes WHERE archived = 0 ORDER BY updated_at DESC LIMIT 3'
        ).all()
        for (const row of rows) {
          items.push({
            key: `recent-note-${row.id}`,
            category: 'notes',
            title: row.title || 'Untitled note',
            subtitle: row.category || `Updated ${String(row.updated_at || '').slice(0, 10)}`,
            badge: 'Note',
            action: { type: 'open-note', id: row.id },
          })
        }
      }
    } catch (error) {
      this.logger.error?.('Unable to load recent notes for search:', error)
      categoryErrors.notes = 'Unable to load recent notes.'
    }

    return items
  }

  searchTasks(queryLower, likePattern, dateQuery, limit) {
    if (!this.hasTable('tasks')) return []
    const dateLike = dateQuery?.full ? `%${escapeLike(dateQuery.full)}%` : (dateQuery?.monthDay ? `%-${escapeLike(dateQuery.monthDay)}%` : null)
    const rows = dateLike
      ? this.database.prepare(`
          SELECT id, title, payload FROM tasks
          WHERE lower(title) LIKE ? ESCAPE '\\'
             OR lower(payload) LIKE ? ESCAPE '\\'
             OR payload LIKE ? ESCAPE '\\'
          LIMIT ?
        `).all(likePattern, likePattern, dateLike, limit * 8)
      : this.database.prepare(`
          SELECT id, title, payload FROM tasks
          WHERE lower(title) LIKE ? ESCAPE '\\'
             OR lower(payload) LIKE ? ESCAPE '\\'
          LIMIT ?
        `).all(likePattern, likePattern, limit * 8)

    const results = []
    for (const row of rows) {
      const task = safeJsonParse(row.payload, {})
      const title = row.title || task.title || 'Untitled task'
      const tags = Array.isArray(task.tags) ? task.tags.join(' ') : ''
      const secondary = [task.description, task.notes, task.category, task.project, task.goal, tags].filter(Boolean).join(' ')
      const isDateMatch = matchesDateValue(task.dueDate, dateQuery)
        || matchesDateValue(task.startDate, dateQuery)
        || matchesDateValue(task.completedAt, dateQuery)
      const score = scoreMatch(queryLower, title, secondary, isDateMatch)
      if (score <= 0) continue

      const statusLabel = task.done || task.status === 'completed'
        ? 'Completed'
        : task.status === 'postponed' ? 'Postponed' : 'Pending'
      const meta = [
        task.dueDate ? `Due ${task.dueDate}` : (task.startDate ? `Scheduled ${task.startDate}` : ''),
        task.category || '',
        task.goal ? `Goal: ${task.goal}` : '',
      ].filter(Boolean).join(' · ')

      results.push({
        key: `task-${row.id}`,
        category: 'tasks',
        title,
        subtitle: meta || formatSnippet(task.description || task.notes || '', queryLower) || 'Task',
        badge: statusLabel,
        score,
        action: { type: 'open-task', query: title, status: statusLabel },
      })
    }
    return results
  }

  searchSubtasks(queryLower, likePattern, limit) {
    if (!this.hasTable('task_subtasks') || !this.hasTable('tasks')) return []
    const rows = this.database.prepare(`
      SELECT s.id, s.title AS subtask_title, s.done, t.title AS task_title
      FROM task_subtasks s
      JOIN tasks t ON t.id = s.task_id
      WHERE lower(s.title) LIKE ? ESCAPE '\\'
      LIMIT ?
    `).all(likePattern, limit * 4)

    return rows.map(row => ({
      key: `subtask-${row.id}`,
      category: 'subtasks',
      title: row.subtask_title,
      subtitle: `In task: ${row.task_title}`,
      badge: row.done ? 'Completed' : 'Pending',
      score: scoreMatch(queryLower, row.subtask_title, row.task_title),
      action: { type: 'open-task', query: row.task_title },
    })).filter(item => item.score > 0)
  }

  searchNotes(queryLower, likePattern, dateQuery, limit) {
    if (!this.hasTable('notes')) return []
    const dateLike = dateQuery?.full ? `${escapeLike(dateQuery.full)}%` : (dateQuery?.monthDay ? `%-${escapeLike(dateQuery.monthDay)}%` : null)
    const rows = dateLike
      ? this.database.prepare(`
          SELECT id, title, body, category, tags, updated_at, daily_date, pinned, archived
          FROM notes
          WHERE lower(title) LIKE ? ESCAPE '\\'
             OR lower(body) LIKE ? ESCAPE '\\'
             OR lower(category) LIKE ? ESCAPE '\\'
             OR lower(tags) LIKE ? ESCAPE '\\'
             OR daily_date LIKE ? ESCAPE '\\'
             OR updated_at LIKE ? ESCAPE '\\'
          ORDER BY pinned DESC, updated_at DESC
          LIMIT ?
        `).all(likePattern, likePattern, likePattern, likePattern, dateLike, dateLike, limit * 6)
      : this.database.prepare(`
          SELECT id, title, body, category, tags, updated_at, daily_date, pinned, archived
          FROM notes
          WHERE lower(title) LIKE ? ESCAPE '\\'
             OR lower(body) LIKE ? ESCAPE '\\'
             OR lower(category) LIKE ? ESCAPE '\\'
             OR lower(tags) LIKE ? ESCAPE '\\'
          ORDER BY pinned DESC, updated_at DESC
          LIMIT ?
        `).all(likePattern, likePattern, likePattern, likePattern, limit * 6)

    const results = []
    for (const row of rows) {
      const tagsList = safeJsonParse(row.tags, [])
      const tagsText = Array.isArray(tagsList) ? tagsList.join(' ') : ''
      const secondary = [row.body, row.category, tagsText].filter(Boolean).join(' ')
      const isDateMatch = matchesDateValue(row.daily_date, dateQuery) || matchesDateValue(row.updated_at, dateQuery)
      const score = scoreMatch(queryLower, row.title, secondary, isDateMatch)
      if (score <= 0) continue

      results.push({
        key: `note-${row.id}`,
        category: 'notes',
        title: row.title || 'Untitled note',
        subtitle: formatSnippet(row.body, queryLower) || row.category || String(row.updated_at || '').slice(0, 10),
        badge: row.archived ? 'Archived' : (row.pinned ? 'Pinned' : (row.category || 'Note')),
        score,
        action: { type: 'open-note', id: row.id },
      })
    }
    return results
  }

  searchRemindersAndAlarms(queryLower, likePattern, dateQuery, limit) {
    const results = []
    const dateLike = dateQuery?.full ? `%${escapeLike(dateQuery.full)}%` : (dateQuery?.monthDay ? `%-${escapeLike(dateQuery.monthDay)}%` : null)

    if (this.hasTable('reminders')) {
      const rows = dateLike
        ? this.database.prepare(`
            SELECT id, status, next_at, payload FROM reminders
            WHERE lower(payload) LIKE ? ESCAPE '\\'
               OR next_at LIKE ? ESCAPE '\\'
            LIMIT ?
          `).all(likePattern, dateLike, limit * 4)
        : this.database.prepare(`
            SELECT id, status, next_at, payload FROM reminders
            WHERE lower(payload) LIKE ? ESCAPE '\\'
            LIMIT ?
          `).all(likePattern, limit * 4)

      for (const row of rows) {
        const reminder = safeJsonParse(row.payload, {})
        const title = reminder.title || 'Untitled reminder'
        const secondary = [reminder.notes, reminder.sourceTitle, reminder.repeat].filter(Boolean).join(' ')
        const isDateMatch = matchesDateValue(reminder.scheduledAt, dateQuery) || matchesDateValue(row.next_at, dateQuery)
        const score = scoreMatch(queryLower, title, secondary, isDateMatch)
        if (score <= 0) continue

        const dateText = (row.next_at || reminder.scheduledAt || '').slice(0, 16).replace('T', ' ')
        results.push({
          key: `reminder-${row.id}`,
          category: 'reminders',
          title,
          subtitle: [dateText, reminder.notes ? formatSnippet(reminder.notes, queryLower, 52) : ''].filter(Boolean).join(' · ') || 'Reminder',
          badge: row.status === 'completed' ? 'Completed' : (row.status === 'paused' ? 'Paused' : 'Reminder'),
          score,
          action: { type: 'navigate', view: 'Reminders' },
        })
      }
    }

    if (this.hasTable('alarms')) {
      const rows = dateLike
        ? this.database.prepare(`
            SELECT id, enabled, next_at, payload FROM alarms
            WHERE lower(payload) LIKE ? ESCAPE '\\'
               OR next_at LIKE ? ESCAPE '\\'
            LIMIT ?
          `).all(likePattern, dateLike, limit * 4)
        : this.database.prepare(`
            SELECT id, enabled, next_at, payload FROM alarms
            WHERE lower(payload) LIKE ? ESCAPE '\\'
            LIMIT ?
          `).all(likePattern, limit * 4)

      for (const row of rows) {
        const alarm = safeJsonParse(row.payload, {})
        const title = alarm.label || `Alarm ${alarm.time || ''}`.trim()
        const secondary = [alarm.profile, alarm.time, alarm.repeat].filter(Boolean).join(' ')
        const isDateMatch = matchesDateValue(alarm.onceDate, dateQuery) || matchesDateValue(row.next_at, dateQuery)
        const score = scoreMatch(queryLower, title, secondary, isDateMatch)
        if (score <= 0) continue

        results.push({
          key: `alarm-${row.id}`,
          category: 'reminders',
          title,
          subtitle: [alarm.time, alarm.profile || 'General', alarm.repeat].filter(Boolean).join(' · '),
          badge: row.enabled ? 'Alarm On' : 'Alarm Off',
          score,
          action: { type: 'navigate', view: 'Alarms' },
        })
      }
    }

    return results
  }

  searchEvents(queryLower, dateQuery) {
    if (!this.hasTable('app_settings')) return []
    const row = this.database.prepare("SELECT value FROM app_settings WHERE key = 'calendar-events'").get()
    if (!row) return []
    const events = safeJsonParse(row.value, [])
    if (!Array.isArray(events)) return []

    const results = []
    for (const event of events) {
      if (!event || typeof event !== 'object') continue
      const title = event.title || 'Untitled event'
      const secondary = [event.category, event.notes, event.date, event.repeat].filter(Boolean).join(' ')
      const isDateMatch = matchesDateValue(event.date, dateQuery)
      const score = scoreMatch(queryLower, title, secondary, isDateMatch)
      if (score <= 0) continue

      results.push({
        key: `event-${event.id}`,
        category: 'events',
        title,
        subtitle: [event.date, event.startTime && event.endTime ? `${event.startTime}–${event.endTime}` : '', event.category].filter(Boolean).join(' · '),
        badge: event.category || 'Event',
        score,
        action: { type: 'open-timeline', date: event.date || '' },
      })
    }
    return results
  }

  searchGoals(queryLower) {
    if (!this.hasTable('tasks')) return []
    const rows = this.database.prepare('SELECT payload FROM tasks').all()
    const goalsMap = new Map()
    for (const row of rows) {
      const task = safeJsonParse(row.payload, {})
      const goal = typeof task.goal === 'string' ? task.goal.trim() : ''
      if (!goal) continue
      const key = goal.toLowerCase()
      const current = goalsMap.get(key) || { name: goal, total: 0, completed: 0 }
      current.total += 1
      if (task.done || task.status === 'completed') current.completed += 1
      goalsMap.set(key, current)
    }

    const results = []
    for (const goal of goalsMap.values()) {
      const score = scoreMatch(queryLower, goal.name)
      if (score <= 0) continue
      results.push({
        key: `goal-${goal.name.toLowerCase()}`,
        category: 'goals',
        title: goal.name,
        subtitle: `${goal.completed}/${goal.total} tasks completed`,
        badge: 'Goal',
        score,
        action: { type: 'open-task', query: goal.name },
      })
    }
    return results
  }

  searchFocusSessions(queryLower, likePattern, dateQuery, limit) {
    if (!this.hasTable('focus_sessions')) return []
    const dateLike = dateQuery?.full ? `${escapeLike(dateQuery.full)}%` : (dateQuery?.monthDay ? `%-${escapeLike(dateQuery.monthDay)}%` : null)
    const rows = dateLike
      ? this.database.prepare(`
          SELECT id, mode, task_title, project, category, started_at, duration_seconds, target_minutes, status
          FROM focus_sessions
          WHERE lower(task_title) LIKE ? ESCAPE '\\'
             OR lower(project) LIKE ? ESCAPE '\\'
             OR lower(category) LIKE ? ESCAPE '\\'
             OR lower(mode) LIKE ? ESCAPE '\\'
             OR started_at LIKE ? ESCAPE '\\'
          ORDER BY started_at DESC
          LIMIT ?
        `).all(likePattern, likePattern, likePattern, likePattern, dateLike, limit * 4)
      : this.database.prepare(`
          SELECT id, mode, task_title, project, category, started_at, duration_seconds, target_minutes, status
          FROM focus_sessions
          WHERE lower(task_title) LIKE ? ESCAPE '\\'
             OR lower(project) LIKE ? ESCAPE '\\'
             OR lower(category) LIKE ? ESCAPE '\\'
             OR lower(mode) LIKE ? ESCAPE '\\'
          ORDER BY started_at DESC
          LIMIT ?
        `).all(likePattern, likePattern, likePattern, likePattern, limit * 4)

    return rows.map(row => {
      const title = row.task_title || (row.mode === 'break' ? 'Break session' : 'Focus session')
      const secondary = [row.project, row.category, row.mode, row.status].filter(Boolean).join(' ')
      const isDateMatch = matchesDateValue(row.started_at, dateQuery)
      const score = scoreMatch(queryLower, title, secondary, isDateMatch)
      const dateStr = String(row.started_at || '').slice(0, 10)
      return {
        key: `focus-${row.id}`,
        category: 'focus',
        title,
        subtitle: [dateStr, formatDurationSeconds(row.duration_seconds || row.target_minutes * 60), row.category].filter(Boolean).join(' · '),
        badge: row.status ? row.status.charAt(0).toUpperCase() + row.status.slice(1) : 'Session',
        score,
        action: { type: 'open-timeline', date: dateStr },
      }
    }).filter(item => item.score > 0)
  }

  searchWellbeing(queryLower, likePattern, dateQuery, limit) {
    if (!this.hasTable('app_usage_daily')) return []
    const dateLike = dateQuery?.full ? `${escapeLike(dateQuery.full)}%` : (dateQuery?.monthDay ? `%-${escapeLike(dateQuery.monthDay)}%` : null)
    const rows = dateLike
      ? this.database.prepare(`
          SELECT date_key, process_name, app_name, category, seconds
          FROM app_usage_daily
          WHERE lower(app_name) LIKE ? ESCAPE '\\'
             OR lower(process_name) LIKE ? ESCAPE '\\'
             OR lower(category) LIKE ? ESCAPE '\\'
             OR date_key LIKE ? ESCAPE '\\'
          ORDER BY date_key DESC, seconds DESC
          LIMIT ?
        `).all(likePattern, likePattern, likePattern, dateLike, limit * 4)
      : this.database.prepare(`
          SELECT date_key, process_name, app_name, category, seconds
          FROM app_usage_daily
          WHERE lower(app_name) LIKE ? ESCAPE '\\'
             OR lower(process_name) LIKE ? ESCAPE '\\'
             OR lower(category) LIKE ? ESCAPE '\\'
          ORDER BY date_key DESC, seconds DESC
          LIMIT ?
        `).all(likePattern, likePattern, likePattern, limit * 4)

    return rows.map(row => {
      const title = row.app_name || row.process_name
      const isDateMatch = matchesDateValue(row.date_key, dateQuery)
      const score = scoreMatch(queryLower, title, `${row.process_name} ${row.category}`, isDateMatch)
      return {
        key: `wellbeing-${row.date_key}-${row.process_name}`,
        category: 'wellbeing',
        title,
        subtitle: `${row.date_key} · ${formatDurationSeconds(row.seconds)} · ${row.category}`,
        badge: row.category,
        score,
        action: { type: 'navigate', view: 'Digital Wellbeing' },
      }
    }).filter(item => item.score > 0)
  }

  searchActivityHistory(queryLower, likePattern, dateQuery, limit) {
    const results = []
    const dateLike = dateQuery?.full ? `${escapeLike(dateQuery.full)}%` : (dateQuery?.monthDay ? `%-${escapeLike(dateQuery.monthDay)}%` : null)

    if (this.hasTable('task_activity_index') && this.hasTable('tasks')) {
      const rows = dateLike
        ? this.database.prepare(`
            SELECT a.history_id, a.activity_date, a.occurred_at, a.payload, t.title
            FROM task_activity_index a
            JOIN tasks t ON t.id = a.task_id
            WHERE lower(t.title) LIKE ? ESCAPE '\\'
               OR lower(a.payload) LIKE ? ESCAPE '\\'
               OR a.activity_date LIKE ? ESCAPE '\\'
            ORDER BY a.occurred_at DESC
            LIMIT ?
          `).all(likePattern, likePattern, dateLike, limit * 4)
        : this.database.prepare(`
            SELECT a.history_id, a.activity_date, a.occurred_at, a.payload, t.title
            FROM task_activity_index a
            JOIN tasks t ON t.id = a.task_id
            WHERE lower(t.title) LIKE ? ESCAPE '\\'
               OR lower(a.payload) LIKE ? ESCAPE '\\'
            ORDER BY a.occurred_at DESC
            LIMIT ?
          `).all(likePattern, likePattern, limit * 4)

      for (const row of rows) {
        const entry = safeJsonParse(row.payload, {})
        const actionText = entry.action || entry.type || 'Task activity'
        const isDateMatch = matchesDateValue(row.activity_date, dateQuery)
        const score = scoreMatch(queryLower, row.title, `${actionText} ${entry.from || ''} ${entry.to || ''}`, isDateMatch)
        if (score <= 0) continue

        results.push({
          key: `task-activity-${row.history_id}`,
          category: 'activity',
          title: row.title,
          subtitle: `${row.activity_date} · ${actionText}`,
          badge: 'Activity',
          score,
          action: { type: 'open-timeline', date: row.activity_date },
        })
      }
    }

    if (this.hasTable('alarm_history')) {
      const rows = dateLike
        ? this.database.prepare(`
            SELECT id, label, action, occurred_at FROM alarm_history
            WHERE lower(label) LIKE ? ESCAPE '\\'
               OR lower(action) LIKE ? ESCAPE '\\'
               OR occurred_at LIKE ? ESCAPE '\\'
            ORDER BY occurred_at DESC
            LIMIT ?
          `).all(likePattern, likePattern, dateLike, limit * 3)
        : this.database.prepare(`
            SELECT id, label, action, occurred_at FROM alarm_history
            WHERE lower(label) LIKE ? ESCAPE '\\'
               OR lower(action) LIKE ? ESCAPE '\\'
            ORDER BY occurred_at DESC
            LIMIT ?
          `).all(likePattern, likePattern, limit * 3)

      for (const row of rows) {
        const dateStr = String(row.occurred_at || '').slice(0, 10)
        const isDateMatch = matchesDateValue(row.occurred_at, dateQuery)
        const score = scoreMatch(queryLower, row.label || 'Alarm', row.action, isDateMatch)
        if (score <= 0) continue
        results.push({
          key: `alarm-activity-${row.id}`,
          category: 'activity',
          title: row.label || 'Alarm',
          subtitle: `${dateStr} · Alarm ${row.action}`,
          badge: 'History',
          score,
          action: { type: 'open-timeline', date: dateStr },
        })
      }
    }

    return results
  }

  close() {
    this.database.close()
  }
}

module.exports = {
  SearchService,
  parseDateQuery,
  escapeLike,
  MAX_QUERY_LENGTH,
}
