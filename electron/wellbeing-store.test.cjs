const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')
const test = require('node:test')
const { WellbeingStore, HEARTBEAT_SECONDS, normalizeCategory } = require('./wellbeing-store.cjs')

test('records daily foreground usage with default categories and 10s heartbeat', t => {
  const store = new WellbeingStore(':memory:')
  t.after(() => store.close())

  assert.equal(HEARTBEAT_SECONDS, 10)
  assert.equal(store.categoryFor('Code.exe'), 'Productive')
  assert.equal(store.categoryFor('chrome.exe'), 'Browsing')
  assert.equal(store.categoryFor('spotify.exe'), 'Entertainment')
  assert.equal(store.categoryFor('unknown.exe'), 'Other')
  assert.equal(normalizeCategory('Deep Work'), 'Productive')

  store.recordUsage('2026-12-05', 'Code.exe', 'Work project - Code', '2026-12-05T10:00:00.000Z', 10, false, {
    windowTitle: 'index.js - Work project',
  })
  store.recordUsage('2026-12-05', 'Code.exe', 'Another project - Code', '2026-12-05T10:00:10.000Z', 10, false, {
    windowTitle: 'app.js - Another project',
  })
  store.recordUsage('2026-12-06', 'Code.exe', 'Next day - Code', '2026-12-06T00:00:00.000Z', 0)

  const summary = store.summary('2026-12-05')
  assert.equal(summary.totalSeconds, 20)
  assert.equal(summary.productiveSeconds, 20)
  assert.equal(summary.productivityScore, 100)
  assert.equal(summary.peakHourLabel, '10 AM–11 AM')
  assert.deepEqual(summary.byCategory, [
    { category: 'Productive', seconds: 20 },
  ])
  assert.deepEqual(summary.apps, [{
    processName: 'Code.exe',
    appName: 'Another project - Code',
    windowTitle: 'app.js - Another project',
    category: 'Productive',
    seconds: 20,
    limitMinutes: null,
  }])
})

test('recategorizes existing and future rows, manages daily limits, and rejects invalid input', t => {
  const store = new WellbeingStore(':memory:')
  t.after(() => store.close())
  store.recordUsage('2026-12-05', 'example.exe', 'Example', '2026-12-05T10:00:00.000Z')

  store.setAppCategory('EXAMPLE.EXE', 'Communication')
  store.recordUsage('2026-12-05', 'example.exe', 'Example', '2026-12-05T10:00:10.000Z')
  assert.deepEqual(store.summary('2026-12-05').byCategory, [{ category: 'Communication', seconds: 20 }])

  assert.deepEqual(store.setAppLimit('EXAMPLE.EXE', 60), { processName: 'example.exe', limitMinutes: 60 })
  assert.deepEqual(store.getAppLimits(), { 'example.exe': 60 })
  assert.equal(store.summary('2026-12-05').apps[0].limitMinutes, 60)

  assert.deepEqual(store.setAppLimit('example.exe', null), { processName: 'example.exe', limitMinutes: null })
  assert.deepEqual(store.getAppLimits(), {})

  assert.throws(() => store.setAppLimit('../bad.exe', 30), /valid app process/)
  assert.throws(() => store.setAppLimit('example.exe', 2000), /between 1 and 1440/)
  assert.throws(() => store.setAppCategory('../example.exe', 'Other'), /valid app process/)
  assert.throws(() => store.setAppCategory('example.exe', 'Invalid'), /valid app process/)
  assert.throws(() => store.summary('2026-02-30'), /valid wellbeing date/)
})

test('aggregates hourly rhythm and context switches and recategorizes hourly usage', t => {
  const store = new WellbeingStore(':memory:')
  t.after(() => store.close())
  store.recordUsage('2026-12-05', 'Code.exe', 'Code', '2026-12-05T10:00:00.000Z', 10)
  store.recordUsage('2026-12-05', 'chrome.exe', 'Chrome', '2026-12-05T10:00:10.000Z', 10, true)
  store.recordUsage('2026-12-05', 'chrome.exe', 'Chrome', '2026-12-05T11:00:00.000Z', 11, true)

  const summary = store.summary('2026-12-05')
  assert.equal(summary.totalSwitches, 2)
  assert.deepEqual(summary.byHour, [
    { hour: 10, category: 'Browsing', seconds: 10, switches: 1 },
    { hour: 10, category: 'Productive', seconds: 10, switches: 0 },
    { hour: 11, category: 'Browsing', seconds: 10, switches: 1 },
  ])
  store.setAppCategory('chrome.exe', 'Entertainment')
  assert.deepEqual(store.summary('2026-12-05').byHour.map(row => row.category), [
    'Entertainment',
    'Productive',
    'Entertainment',
  ])
  assert.throws(() => store.recordUsage('2026-12-05', 'Code.exe', 'Code', '2026-12-05T12:00:00.000Z', 24), /Valid foreground app usage/)
})

test('computes multi-day stacked totals, daily averages, productivity scores, and prior-period trends', t => {
  const store = new WellbeingStore(':memory:')
  t.after(() => store.close())

  // Prior period (Dec 2–Dec 3): 1 active day, 10s Productive
  store.recordUsage('2026-12-02', 'Code.exe', 'Code', '2026-12-02T09:00:00.000Z', 9)

  // Current period (Dec 4–Dec 5): 2 active days, 30s total (20s Productive, 10s Entertainment)
  store.recordUsage('2026-12-04', 'vlc.exe', 'VLC', '2026-12-04T14:00:00.000Z', 14, true)
  store.recordUsage('2026-12-05', 'Code.exe', 'Code', '2026-12-05T10:00:00.000Z', 10)
  store.recordUsage('2026-12-05', 'Code.exe', 'Code', '2026-12-05T10:00:10.000Z', 10)

  const range = store.range('2026-12-04', '2026-12-05')
  assert.equal(range.totalSeconds, 30)
  assert.equal(range.productiveSeconds, 20)
  assert.equal(range.activeDays, 2)
  assert.equal(range.dailyAverageSeconds, 15)
  assert.equal(range.productivityScore, 67)
  assert.equal(range.peakHourLabel, '10 AM–11 AM')
  assert.equal(range.byDay.length, 2)
  assert.equal(range.byDayMap['2026-12-04'].byCategory.Entertainment, 10)
  assert.equal(range.byDayMap['2026-12-05'].byCategory.Productive, 20)
  assert.equal(range.byDayMap['2026-12-05'].productivityScore, 100)
  assert.equal(range.previousPeriod.totalSeconds, 10)
  assert.equal(range.previousPeriod.activeDays, 1)
  assert.equal(range.previousPeriod.dailyAverageSeconds, 10)
  assert.equal(range.previousPeriod.deltaPercent, 200)
  assert.equal(range.previousPeriod.averageDeltaPercent, 50)

  store.deleteDate('2026-12-04')
  assert.equal(store.summary('2026-12-04').totalSeconds, 0)
  assert.equal(store.summary('2026-12-05').totalSeconds, 20)
  store.deleteRange('2026-12-05', '2026-12-05')
  assert.equal(store.summary('2026-12-05').totalSeconds, 0)
})

test('migrates legacy Deep Work records from mydesk.sqlite once and stays idempotent', t => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mydesk-wellbeing-'))
  const legacyPath = path.join(tempDir, 'mydesk.sqlite')
  const wellbeingPath = path.join(tempDir, 'wellbeing.db')
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }))

  const legacyDb = new DatabaseSync(legacyPath)
  legacyDb.exec(`
    CREATE TABLE app_category_rules (process_name TEXT PRIMARY KEY, category TEXT NOT NULL);
    CREATE TABLE app_usage_daily (
      date_key TEXT NOT NULL,
      process_name TEXT NOT NULL,
      app_name TEXT NOT NULL,
      category TEXT NOT NULL,
      seconds INTEGER NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (date_key, process_name)
    );
    CREATE TABLE app_usage_hourly (
      date_key TEXT NOT NULL,
      hour INTEGER NOT NULL,
      process_name TEXT NOT NULL,
      category TEXT NOT NULL,
      seconds INTEGER NOT NULL,
      switches INTEGER NOT NULL,
      PRIMARY KEY (date_key, hour, process_name)
    );
    INSERT INTO app_category_rules VALUES ('custom.exe', 'Deep Work');
    INSERT INTO app_usage_daily VALUES ('2026-12-01', 'custom.exe', 'Custom IDE', 'Deep Work', 120, '2026-12-01T10:00:00.000Z');
    INSERT INTO app_usage_hourly VALUES ('2026-12-01', 10, 'custom.exe', 'Deep Work', 120, 3);
  `)
  legacyDb.close()

  const store = new WellbeingStore(wellbeingPath)
  t.after(() => store.close())

  assert.equal(store.migrateFromLegacyDatabase(legacyPath), true)
  assert.equal(store.categoryFor('custom.exe'), 'Productive')
  assert.equal(store.summary('2026-12-01').totalSeconds, 120)
  assert.equal(store.summary('2026-12-01').apps[0].category, 'Productive')
  assert.equal(store.summary('2026-12-01').byHour[0].category, 'Productive')
  // Second run must be a no-op
  assert.equal(store.migrateFromLegacyDatabase(legacyPath), false)
})
