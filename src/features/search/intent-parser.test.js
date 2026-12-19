import assert from 'node:assert/strict'
import test from 'node:test'
import { extractDateInfo, extractTimeInfo, parseIntent } from './intent-parser.js'
import { createCommandRegistry, matchCommands } from './command-registry.js'

const fixedNow = new Date(2026, 11, 19, 10, 0, 0)

test('recognizes natural-language navigation, productivity, and creation intents', () => {
  assert.equal(parseIntent('Open calendar', fixedNow).commandId, 'nav-calendar')
  assert.equal(parseIntent('Show completed tasks', fixedNow).commandId, 'prod-completed-tasks')
  assert.equal(parseIntent("Show today's tasks", fixedNow).commandId, 'prod-today-tasks')
  assert.equal(parseIntent('Start a focus session', fixedNow).params.minutes, 25)
  assert.equal(parseIntent('Start 45m focus', fixedNow).params.minutes, 45)

  const task = parseIntent('Add a task Study networking tomorrow', fixedNow)
  assert.equal(task.commandId, 'create-task')
  assert.equal(task.params.title, 'Study networking')
  assert.equal(task.params.dueDate, '2026-12-20')

  const note = parseIntent('Create a note Sprint retro', fixedNow)
  assert.equal(note.commandId, 'create-note')
  assert.equal(note.params.text, 'Sprint retro')

  const event = parseIntent('Schedule event Team sync December 15 at 3pm', fixedNow)
  assert.equal(event.commandId, 'create-event')
  assert.equal(event.params.title, 'Team sync')
  assert.equal(event.params.date, '2026-12-15')
  assert.equal(event.params.startTime, '15:00')
})

test('extracts dates and times accurately', () => {
  assert.equal(extractDateInfo('December 15', fixedNow).monthDay, '12-15')
  assert.equal(extractDateInfo('2026-12-25', fixedNow).date, '2026-12-25')
  assert.equal(extractTimeInfo('at 9:30am').time, '09:30')
  assert.equal(extractTimeInfo('14:45').time, '14:45')
})

test('matches and executes real command registry handlers', () => {
  const calls = []
  const commands = createCommandRegistry({
    navigate: view => calls.push(['navigate', view]),
    openTasksView: (filter, q) => calls.push(['tasks', filter, q]),
    openGoals: () => calls.push(['goals']),
    openTimeline: date => calls.push(['timeline', date]),
    showTodayTasks: () => calls.push(['today']),
    openCreateTask: params => calls.push(['create-task', params]),
    createNote: text => calls.push(['create-note', text]),
    openCreateReminder: params => calls.push(['create-reminder', params]),
    openCreateEvent: params => calls.push(['create-event', params]),
    startFocus: minutes => calls.push(['focus', minutes]),
  })

  const focusMatches = matchCommands(commands, 'Start focus')
  assert.equal(focusMatches[0].id, 'prod-start-focus')
  focusMatches[0].execute({ minutes: 30 })

  const createMatches = matchCommands(commands, 'Create task')
  assert.equal(createMatches[0].id, 'create-task')
  createMatches[0].execute({ title: 'Test' })

  assert.deepEqual(calls, [
    ['focus', 30],
    ['create-task', { title: 'Test' }],
  ])
})
