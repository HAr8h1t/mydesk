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

function toLocalDateKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

export function extractDateInfo(text, now = new Date()) {
  const lower = String(text || '').toLowerCase()
  if (/\btoday\b/.test(lower)) {
    return { date: toLocalDateKey(now), monthDay: toLocalDateKey(now).slice(5), matched: 'today' }
  }
  if (/\byesterday\b/.test(lower)) {
    const d = new Date(now)
    d.setDate(d.getDate() - 1)
    return { date: toLocalDateKey(d), monthDay: toLocalDateKey(d).slice(5), matched: 'yesterday' }
  }
  if (/\btomorrow\b/.test(lower)) {
    const d = new Date(now)
    d.setDate(d.getDate() + 1)
    return { date: toLocalDateKey(d), monthDay: toLocalDateKey(d).slice(5), matched: 'tomorrow' }
  }

  const iso = lower.match(/\b(\d{4}-\d{2}-\d{2})\b/)
  if (iso) {
    return { date: iso[1], monthDay: iso[1].slice(5), matched: iso[1] }
  }

  const md = lower.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:,?\s+(\d{4}))?\b/)
  if (md && MONTHS[md[1]]) {
    const month = String(MONTHS[md[1]]).padStart(2, '0')
    const dayNum = Number(md[2])
    if (dayNum >= 1 && dayNum <= 31) {
      const day = String(dayNum).padStart(2, '0')
      const year = md[3] ? Number(md[3]) : now.getFullYear()
      return { date: `${year}-${month}-${day}`, monthDay: `${month}-${day}`, matched: md[0] }
    }
  }

  const dm = lower.match(/\b(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+(\d{4}))?\b/)
  if (dm && MONTHS[dm[2]]) {
    const month = String(MONTHS[dm[2]]).padStart(2, '0')
    const dayNum = Number(dm[1])
    if (dayNum >= 1 && dayNum <= 31) {
      const day = String(dayNum).padStart(2, '0')
      const year = dm[3] ? Number(dm[3]) : now.getFullYear()
      return { date: `${year}-${month}-${day}`, monthDay: `${month}-${day}`, matched: dm[0] }
    }
  }

  return null
}

export function extractTimeInfo(text) {
  const lower = String(text || '').toLowerCase()
  const ampm = lower.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/)
  if (ampm) {
    let hours = Number(ampm[1])
    const minutes = Number(ampm[2] || 0)
    if (hours >= 1 && hours <= 12 && minutes >= 0 && minutes <= 59) {
      if (ampm[3] === 'pm' && hours < 12) hours += 12
      if (ampm[3] === 'am' && hours === 12) hours = 0
      return { time: `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`, matched: ampm[0] }
    }
  }
  const twentyFour = lower.match(/\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/)
  if (twentyFour) {
    return { time: `${String(Number(twentyFour[1])).padStart(2, '0')}:${twentyFour[2]}`, matched: twentyFour[0] }
  }
  return null
}

function stripMatchedPhrase(text, ...phrases) {
  let result = String(text || '')
  for (const phrase of phrases) {
    if (!phrase) continue
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    result = result.replace(new RegExp(`\\b${escaped}\\b`, 'i'), ' ')
  }
  return result.replace(/\s+/g, ' ').replace(/^\s*(on|for|at|by|titled|called)\s+/i, '').trim()
}

export function parseIntent(rawQuery, now = new Date()) {
  const query = String(rawQuery || '').trim()
  if (!query) return null
  const lower = query.toLowerCase()
  const dateInfo = extractDateInfo(query, now)
  const timeInfo = extractTimeInfo(query)

  const navPatterns = [
    { view: 'Dashboard', pattern: /^(?:open|go to|show|view)\s+(?:the\s+)?(?:dashboard|home)$/ },
    { view: 'Tasks', pattern: /^(?:open|go to|show|view)\s+(?:the\s+)?(?:all\s+)?tasks$/ },
    { view: 'Calendar', pattern: /^(?:open|go to|show|view)\s+(?:the\s+)?calendar$/ },
    { view: 'Notes', pattern: /^(?:open|go to|show|view)\s+(?:the\s+)?notes$/ },
    { view: 'Reminders', pattern: /^(?:open|go to|show|view)\s+(?:the\s+)?reminders$/ },
    { view: 'Alarms', pattern: /^(?:open|go to|show|view)\s+(?:the\s+)?alarms$/ },
    { view: 'Timeline', pattern: /^(?:open|go to|show|view)\s+(?:the\s+)?timeline$/ },
    { view: 'Digital Wellbeing', pattern: /^(?:open|go to|show|view)\s+(?:the\s+)?(?:digital\s+)?wellbeing$/ },
    { view: 'Settings', pattern: /^(?:open|go to|show|view)\s+(?:the\s+)?(?:settings|preferences)$/ },
    { view: 'Goals', pattern: /^(?:open|go to|show|view)\s+(?:my\s+)?goals$/ },
  ]
  for (const nav of navPatterns) {
    if (nav.pattern.test(lower)) {
      return {
        commandId: nav.view === 'Goals' ? 'nav-goals' : `nav-${nav.view.toLowerCase().replace(/\s+/g, '-')}`,
        label: `Open ${nav.view}`,
        description: nav.view === 'Goals' ? 'View tasks linked to goals' : `Navigate to ${nav.view}`,
        params: { view: nav.view },
      }
    }
  }

  if (/^(?:show|list|view|open)\s+(?:today'?s|my\s+today'?s)\s+tasks$/.test(lower)) {
    return { commandId: 'prod-today-tasks', label: "Show Today's Tasks", description: "Filter tasks scheduled or due today", params: { date: toLocalDateKey(now) } }
  }
  if (/^(?:show|list|view|open)\s+overdue\s+tasks$/.test(lower)) {
    return { commandId: 'prod-overdue-tasks', label: 'Show Overdue Tasks', description: 'Filter overdue tasks', params: {} }
  }
  if (/^(?:show|list|view|open)\s+(?:completed|done|finished)\s+tasks$/.test(lower)) {
    return { commandId: 'prod-completed-tasks', label: 'Show Completed Tasks', description: 'Filter completed tasks', params: {} }
  }
  if (/^(?:show|list|view|open)\s+(?:recent\s+activity|activity\s+history|history)$/.test(lower)) {
    return { commandId: 'prod-recent-activity', label: 'Show Recent Activity', description: "Open today's timeline and history", params: { date: toLocalDateKey(now) } }
  }

  const focusMatch = lower.match(/^(?:start|begin|run)\s+(?:a\s+)?(?:(\d{1,3})\s*(?:m|min|mins|minutes?)\s+)?focus(?:\s+session|\s+timer)?(?:\s+for\s+(\d{1,3})\s*(?:m|min|mins|minutes?))?$/)
  if (focusMatch) {
    const minutes = Number(focusMatch[1] || focusMatch[2] || 25)
    return {
      commandId: 'prod-start-focus',
      label: `Start ${minutes}-minute Focus Session`,
      description: 'Begin a focus timer session',
      params: { minutes: Math.min(240, Math.max(1, minutes)) },
    }
  }

  const taskCreate = query.match(/^(?:add|create|new)\s+(?:a\s+)?task(?:\s*[:\-]?\s*(.*))?$/i)
  if (taskCreate) {
    const rest = (taskCreate[1] || '').trim()
    const title = stripMatchedPhrase(rest, dateInfo?.matched, timeInfo?.matched)
    return {
      commandId: 'create-task',
      label: title ? `Create Task: “${title}”` : 'Create Task',
      description: dateInfo ? `Opens task editor prefilled for ${dateInfo.date}` : 'Opens the task editor',
      params: { title, dueDate: dateInfo?.date || '' },
    }
  }

  const noteCreate = query.match(/^(?:add|create|new|write)\s+(?:a\s+)?note(?:\s*[:\-]?\s*(.*))?$/i)
  if (noteCreate) {
    const title = (noteCreate[1] || '').trim()
    return {
      commandId: 'create-note',
      label: title ? `Create Note: “${title}”` : 'Create Note',
      description: 'Creates and opens a new note in the editor',
      params: { text: title },
    }
  }

  const reminderCreate = query.match(/^(?:(?:add|create|new|set)\s+(?:a\s+)?reminder|remind\s+me(?:\s+to)?)(?:\s*[:\-]?\s*(.*))?$/i)
  if (reminderCreate) {
    const rest = (reminderCreate[1] || '').trim()
    const title = stripMatchedPhrase(rest, dateInfo?.matched, timeInfo?.matched)
    return {
      commandId: 'create-reminder',
      label: title ? `Create Reminder: “${title}”` : 'Create Reminder',
      description: dateInfo || timeInfo
        ? `Opens reminder editor prefilled for ${[dateInfo?.date, timeInfo?.time].filter(Boolean).join(' ')}`
        : 'Opens the reminder editor',
      params: { title, date: dateInfo?.date || '', time: timeInfo?.time || '' },
    }
  }

  const eventCreate = query.match(/^(?:add|create|new|schedule)\s+(?:an?\s+)?(?:calendar\s+)?event(?:\s*[:\-]?\s*(.*))?$/i)
  if (eventCreate) {
    const rest = (eventCreate[1] || '').trim()
    const title = stripMatchedPhrase(rest, dateInfo?.matched, timeInfo?.matched)
    return {
      commandId: 'create-event',
      label: title ? `Create Event: “${title}”` : 'Create Event',
      description: dateInfo || timeInfo
        ? `Opens event editor prefilled for ${[dateInfo?.date, timeInfo?.time].filter(Boolean).join(' ')}`
        : 'Opens the calendar event editor',
      params: { title, date: dateInfo?.date || '', startTime: timeInfo?.time || '' },
    }
  }

  return null
}
