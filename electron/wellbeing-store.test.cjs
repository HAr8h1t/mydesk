const assert = require('node:assert/strict')
const test = require('node:test')
const { WellbeingStore } = require('./wellbeing-store.cjs')

test('records daily foreground usage with default categories and summarizes totals', t => {
  const store = new WellbeingStore(':memory:')
  t.after(() => store.close())

  assert.equal(store.categoryFor('Code.exe'), 'Deep Work')
  assert.equal(store.categoryFor('chrome.exe'), 'Browsing')
  assert.equal(store.categoryFor('unknown.exe'), 'Other')
  store.recordUsage('2026-12-05', 'Code.exe', 'Work project - Code', '2026-12-05T10:00:00.000Z')
  store.recordUsage('2026-12-05', 'Code.exe', 'Another project - Code', '2026-12-05T10:00:05.000Z')
  store.recordUsage('2026-12-06', 'Code.exe', 'Next day - Code', '2026-12-06T00:00:00.000Z')
  const summary = store.summary('2026-12-05')

  assert.equal(summary.totalSeconds, 10)
  assert.deepEqual(summary.byCategory, [
    { category: 'Deep Work', seconds: 10 },
  ])
  assert.deepEqual(summary.apps, [{
    processName: 'Code.exe',
    appName: 'Another project - Code',
    category: 'Deep Work',
    seconds: 10,
  }])
})

test('recategorizes existing and future rows and rejects invalid input', t => {
  const store = new WellbeingStore(':memory:')
  t.after(() => store.close())
  store.recordUsage('2026-12-05', 'example.exe', 'Example', '2026-12-05T10:00:00.000Z')

  store.setAppCategory('EXAMPLE.EXE', 'Communication')
  store.recordUsage('2026-12-05', 'example.exe', 'Example', '2026-12-05T10:00:05.000Z')
  assert.deepEqual(store.summary('2026-12-05').byCategory, [{ category: 'Communication', seconds: 10 }])
  assert.throws(() => store.setAppCategory('../example.exe', 'Other'), /valid app process/)
  assert.throws(() => store.setAppCategory('example.exe', 'Invalid'), /valid app process/)
  assert.throws(() => store.summary('2026-02-30'), /valid wellbeing date/)
})

test('aggregates hourly rhythm and context switches and recategorizes hourly usage', t => {
  const store = new WellbeingStore(':memory:')
  t.after(() => store.close())
  store.recordUsage('2026-12-05', 'Code.exe', 'Code', '2026-12-05T10:00:00.000Z', 10)
  store.recordUsage('2026-12-05', 'chrome.exe', 'Chrome', '2026-12-05T10:00:05.000Z', 10, true)
  store.recordUsage('2026-12-05', 'chrome.exe', 'Chrome', '2026-12-05T11:00:00.000Z', 11, true)

  const summary = store.summary('2026-12-05')
  assert.equal(summary.totalSwitches, 2)
  assert.deepEqual(summary.byHour, [
    { hour: 10, category: 'Browsing', seconds: 5, switches: 1 },
    { hour: 10, category: 'Deep Work', seconds: 5, switches: 0 },
    { hour: 11, category: 'Browsing', seconds: 5, switches: 1 },
  ])
  store.setAppCategory('chrome.exe', 'Communication')
  assert.deepEqual(store.summary('2026-12-05').byHour.map(row => row.category), [
    'Communication',
    'Deep Work',
    'Communication',
  ])
  assert.throws(() => store.recordUsage('2026-12-05', 'Code.exe', 'Code', '2026-12-05T12:00:00.000Z', 24), /Valid foreground app usage/)
})

test('preserves and queries historical ranges without losing other dates', t => {
  const store = new WellbeingStore(':memory:')
  t.after(() => store.close())
  store.recordUsage('2026-12-04', 'chrome.exe', 'Chrome', '2026-12-04T10:00:00.000Z', 10, true)
  store.recordUsage('2026-12-05', 'Code.exe', 'Code', '2026-12-05T10:00:00.000Z', 10)
  store.recordUsage('2026-12-05', 'chrome.exe', 'Chrome', '2026-12-05T11:00:00.000Z', 11, true)

  assert.deepEqual(store.history('2026-12-04', '2026-12-05').map(row => row.dateKey), [
    '2026-12-05',
    '2026-12-04',
  ])
  const range = store.range('2026-12-04', '2026-12-05')
  assert.equal(range.totalSeconds, 15)
  assert.equal(range.totalSwitches, 2)
  assert.equal(store.summary('2026-12-04').totalSeconds, 5)
  assert.equal(store.summary('2026-12-05').totalSeconds, 10)

  store.deleteDate('2026-12-04')
  assert.equal(store.summary('2026-12-04').totalSeconds, 0)
  assert.equal(store.summary('2026-12-05').totalSeconds, 10)
  store.deleteRange('2026-12-05', '2026-12-05')
  assert.equal(store.summary('2026-12-05').totalSeconds, 0)
})
