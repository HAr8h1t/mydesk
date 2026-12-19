const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const { DatabaseSync } = require('node:sqlite')
const { SearchService, parseDateQuery, escapeLike } = require('./search-service.cjs')

function seedDatabase(databasePath) {
  const db = new DatabaseSync(databasePath)
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE tasks (id TEXT PRIMARY KEY, title TEXT NOT NULL, payload TEXT NOT NULL);
    CREATE TABLE task_subtasks (id TEXT PRIMARY KEY, task_id TEXT NOT NULL, title TEXT NOT NULL, done INTEGER NOT NULL, position INTEGER NOT NULL);
    CREATE TABLE task_activity_index (history_id TEXT PRIMARY KEY, task_id TEXT NOT NULL, activity_date TEXT NOT NULL, occurred_at TEXT NOT NULL, payload TEXT NOT NULL);
    CREATE TABLE notes (id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, category TEXT NOT NULL DEFAULT '', tags TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, pinned INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0, daily_date TEXT NOT NULL DEFAULT '', payload TEXT NOT NULL);
    CREATE TABLE reminders (id TEXT PRIMARY KEY, status TEXT NOT NULL, next_at TEXT NOT NULL DEFAULT '', legacy_key TEXT UNIQUE, payload TEXT NOT NULL);
    CREATE TABLE alarms (id TEXT PRIMARY KEY, enabled INTEGER NOT NULL, next_at TEXT NOT NULL DEFAULT '', payload TEXT NOT NULL);
    CREATE TABLE alarm_history (id TEXT PRIMARY KEY, alarm_id TEXT NOT NULL, label TEXT NOT NULL, action TEXT NOT NULL, occurred_at TEXT NOT NULL);
    CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE focus_sessions (id TEXT PRIMARY KEY, mode TEXT NOT NULL, task_id TEXT NOT NULL DEFAULT '', task_title TEXT NOT NULL DEFAULT '', project TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT 'Other', started_at TEXT NOT NULL, planned_end_at TEXT NOT NULL DEFAULT '', ended_at TEXT NOT NULL DEFAULT '', target_minutes INTEGER NOT NULL, duration_seconds INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL, source TEXT NOT NULL);
    CREATE TABLE app_usage_daily (date_key TEXT NOT NULL, process_name TEXT NOT NULL, app_name TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'Other', seconds INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL, PRIMARY KEY (date_key, process_name));
  `)

  db.prepare('INSERT INTO tasks VALUES (?, ?, ?)').run(
    't-1',
    'Study Networking Protocols',
    JSON.stringify({
      id: 't-1',
      title: 'Study Networking Protocols',
      notes: 'Review TCP/IP handshake and DNS',
      category: 'Work',
      project: 'Infra',
      goal: 'Pass Network Cert',
      tags: ['networking', 'exam'],
      dueDate: '2026-12-15',
      status: 'pending',
      done: false,
    }),
  )
  db.prepare('INSERT INTO tasks VALUES (?, ?, ?)').run(
    't-2',
    'Write Release Notes',
    JSON.stringify({
      id: 't-2',
      title: 'Write Release Notes',
      category: 'Work',
      goal: 'Pass Network Cert',
      status: 'completed',
      done: true,
    }),
  )
  db.prepare('INSERT INTO task_subtasks VALUES (?, ?, ?, ?, ?)').run('s-1', 't-1', 'Read subnetting chapter', 0, 0)
  db.prepare('INSERT INTO task_activity_index VALUES (?, ?, ?, ?, ?)').run(
    'h-1', 't-1', '2026-12-15', '2026-12-15T09:30:00.000Z',
    JSON.stringify({ action: 'Created networking task', from: '', to: 'pending' }),
  )

  db.prepare('INSERT INTO notes VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    'n-1', 'Networking Summary', 'OSI model layers explained simply', 'Study',
    JSON.stringify(['networking', 'study']),
    '2026-12-14T10:00:00.000Z', '2026-12-15T11:00:00.000Z', 1, 0, '2026-12-15', '{}',
  )

  db.prepare('INSERT INTO reminders VALUES (?, ?, ?, ?, ?)').run(
    'r-1', 'active', '2026-12-15T15:00:00.000Z', null,
    JSON.stringify({ id: 'r-1', title: 'Networking quiz reminder', notes: 'Bring notes', scheduledAt: '2026-12-15T15:00:00.000Z', status: 'active' }),
  )
  db.prepare('INSERT INTO alarms VALUES (?, ?, ?, ?)').run(
    'a-1', 1, '2026-12-15T07:00:00.000Z',
    JSON.stringify({ id: 'a-1', label: 'Morning Study Alarm', time: '07:00', repeat: 'daily', profile: 'Study', enabled: true }),
  )
  db.prepare('INSERT INTO alarm_history VALUES (?, ?, ?, ?, ?)').run(
    'ah-1', 'a-1', 'Morning Study Alarm', 'dismissed', '2026-12-15T07:02:00.000Z',
  )

  db.prepare('INSERT INTO app_settings VALUES (?, ?)').run(
    'calendar-events',
    JSON.stringify([
      { id: 'e-1', title: 'Networking Lab Session', date: '2026-12-15', startTime: '14:00', endTime: '15:30', category: 'Work', notes: 'Room 204' },
    ]),
  )

  db.prepare('INSERT INTO focus_sessions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    'f-1', 'focus', 't-1', 'Study Networking Protocols', 'Infra', 'Deep Work',
    '2026-12-15T10:00:00.000Z', '2026-12-15T10:25:00.000Z', '2026-12-15T10:25:00.000Z',
    25, 1500, 'completed', 'timer',
  )

  db.prepare('INSERT INTO app_usage_daily VALUES (?, ?, ?, ?, ?, ?)').run(
    '2026-12-15', 'Code.exe', 'Visual Studio Code', 'Deep Work', 3600, '2026-12-15T12:00:00.000Z',
  )

  db.close()
}

test('searches across all SQLite categories with partial and case-insensitive matching', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mydesk-search-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const dbPath = path.join(dir, 'mydesk.sqlite')
  seedDatabase(dbPath)

  const service = new SearchService(dbPath)
  t.after(() => service.close())

  const result = service.search('NETWORK')
  const categories = result.groups.map(group => group.category)
  assert.ok(categories.includes('tasks'))
  assert.ok(categories.includes('notes'))
  assert.ok(categories.includes('reminders'))
  assert.ok(categories.includes('events'))
  assert.ok(categories.includes('goals'))
  assert.ok(categories.includes('focus'))
  assert.ok(categories.includes('activity'))

  const goalsGroup = result.groups.find(g => g.category === 'goals')
  assert.equal(goalsGroup.items[0].title, 'Pass Network Cert')
  assert.equal(goalsGroup.items[0].subtitle, '1/2 tasks completed')
})

test('matches subtasks, alarms, and digital wellbeing records', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mydesk-search-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const dbPath = path.join(dir, 'mydesk.sqlite')
  seedDatabase(dbPath)

  const service = new SearchService(dbPath)
  t.after(() => service.close())

  assert.equal(service.search('subnetting').groups[0].category, 'subtasks')
  assert.equal(service.search('Morning Study').groups.find(g => g.category === 'reminders').items[0].title, 'Morning Study Alarm')
  assert.equal(service.search('Visual Studio').groups[0].category, 'wellbeing')
})

test('supports natural date queries like December 15 and empty/no-result states', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mydesk-search-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const dbPath = path.join(dir, 'mydesk.sqlite')
  seedDatabase(dbPath)

  const service = new SearchService(dbPath)
  t.after(() => service.close())

  assert.deepEqual(parseDateQuery('December 15'), { full: '', monthDay: '12-15' })
  assert.equal(escapeLike('100%_test\\'), '100\\%\\_test\\\\')

  const dec15 = service.search('December 15')
  assert.equal(dec15.dateQuery, '12-15')
  assert.ok(dec15.totalCount >= 5)

  const empty = service.search('   ')
  assert.equal(empty.totalCount, 0)
  assert.ok(empty.recentItems.length >= 2)

  const none = service.search('zzzz-no-such-record-xyz')
  assert.equal(none.totalCount, 0)
  assert.deepEqual(none.groups, [])
})

test('persists across closing and reopening database and isolates category errors', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mydesk-search-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const dbPath = path.join(dir, 'mydesk.sqlite')
  seedDatabase(dbPath)

  const first = new SearchService(dbPath)
  assert.ok(first.search('networking').totalCount > 0)
  first.close()

  const second = new SearchService(dbPath, { warn() {}, error() {} })
  t.after(() => second.close())
  second.searchNotes = () => { throw new Error('Simulated FTS failure') }
  const partial = second.search('networking')
  assert.equal(partial.categoryErrors.notes, 'Unable to search notes.')
  assert.ok(partial.groups.some(group => group.category === 'tasks'))
})
