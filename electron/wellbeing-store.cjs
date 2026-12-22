const fs = require('node:fs')
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')

const HEARTBEAT_SECONDS = 10

const categoryRules = {
  Productive: [
    'Code.exe',
    'devenv.exe',
    'idea64.exe',
    'pycharm64.exe',
    'Obsidian.exe',
    'Figma.exe',
    'WindowsTerminal.exe',
    'mydesk.exe',
    'WINWORD.EXE',
    'EXCEL.EXE',
    'POWERPNT.EXE',
    'Notion.exe',
  ],
  Browsing: ['chrome.exe', 'msedge.exe', 'firefox.exe', 'brave.exe', 'opera.exe'],
  Communication: ['Discord.exe', 'Teams.exe', 'Slack.exe', 'Zoom.exe', 'WhatsApp.exe', 'Telegram.exe'],
  Entertainment: ['vlc.exe', 'spotify.exe', 'steam.exe', 'epicgameslauncher.exe', 'netflix.exe', 'Music.UI.exe'],
}

const allowedCategories = [...Object.keys(categoryRules), 'Other']
const legacyCategoryMap = {
  'Deep Work': 'Productive',
}

function normalizeCategory(category) {
  if (typeof category !== 'string') return 'Other'
  const mapped = legacyCategoryMap[category] || category
  return allowedCategories.includes(mapped) ? mapped : 'Other'
}

function isDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

function parseDateKey(value) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function formatDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function addDaysToKey(value, amount) {
  const next = parseDateKey(value)
  next.setDate(next.getDate() + amount)
  return formatDateKey(next)
}

function daysInclusive(startKey, endKey) {
  const start = parseDateKey(startKey)
  const end = parseDateKey(endKey)
  return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1)
}

function isValidProcessName(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 180
    && /^[a-z0-9._ -]+\.exe$/i.test(value.trim())
}

function computePeakHours(byHour) {
  const hourTotals = new Map()
  for (const row of byHour) {
    if (!Number.isInteger(row.hour) || row.hour < 0 || row.hour > 23) continue
    hourTotals.set(row.hour, (hourTotals.get(row.hour) || 0) + (row.seconds || 0))
  }
  const ranked = [...hourTotals.entries()]
    .filter(([, seconds]) => seconds > 0)
    .sort((left, right) => right[1] - left[1] || left[0] - right[0])
    .slice(0, 3)
    .map(([hour, seconds]) => ({ hour, seconds }))
  return ranked
}

function formatHourShort(hour) {
  const suffix = hour >= 12 ? 'PM' : 'AM'
  const normalized = hour % 12 || 12
  return `${normalized} ${suffix}`
}

function formatPeakHourLabel(peakHours) {
  if (!peakHours.length) return ''
  const topHour = peakHours[0].hour
  return `${formatHourShort(topHour)}–${formatHourShort((topHour + 1) % 24)}`
}

function percentDelta(current, previous) {
  if (!previous) return current > 0 ? null : 0
  return Math.round(((current - previous) / previous) * 100)
}

function createEmptyCategoryMap() {
  return Object.fromEntries(allowedCategories.map(category => [category, 0]))
}

class WellbeingStore {
  constructor(databasePath) {
    this.databasePath = databasePath
    this.database = new DatabaseSync(databasePath)
    if (databasePath !== ':memory:') {
      try {
        this.database.exec(`
          PRAGMA journal_mode = WAL;
          PRAGMA synchronous = FULL;
          PRAGMA busy_timeout = 5000;
        `)
      } catch (error) {
        console.warn('Unable to apply SQLite durability pragmas on wellbeing database:', error.message)
      }
    }
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS app_usage_daily (
        date_key TEXT NOT NULL,
        process_name TEXT NOT NULL,
        app_name TEXT NOT NULL,
        window_title TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT 'Other',
        seconds INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (date_key, process_name)
      );
      CREATE TABLE IF NOT EXISTS app_category_rules (
        process_name TEXT PRIMARY KEY,
        category TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS app_daily_limits (
        process_name TEXT PRIMARY KEY,
        limit_minutes INTEGER NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS app_usage_hourly (
        date_key TEXT NOT NULL,
        hour INTEGER NOT NULL,
        process_name TEXT NOT NULL,
        category TEXT NOT NULL,
        seconds INTEGER NOT NULL DEFAULT 0,
        switches INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (date_key, hour, process_name)
      );
      CREATE TABLE IF NOT EXISTS wellbeing_metadata (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_app_usage_daily_date
        ON app_usage_daily (date_key, seconds DESC);
      CREATE INDEX IF NOT EXISTS idx_app_usage_hourly_date
        ON app_usage_hourly (date_key, hour);
      INSERT OR IGNORE INTO wellbeing_metadata (key, value) VALUES ('schema_version', '2');
    `)
    this.migrateSchema()
    const seedRule = this.database.prepare(`
      INSERT OR IGNORE INTO app_category_rules (process_name, category) VALUES (?, ?)
    `)
    for (const [category, processNames] of Object.entries(categoryRules)) {
      for (const processName of processNames) seedRule.run(processName.toLowerCase(), category)
    }
  }

  migrateSchema() {
    const columns = new Set(
      this.database.prepare('PRAGMA table_info(app_usage_daily)').all().map(row => row.name),
    )
    this.database.exec('BEGIN IMMEDIATE')
    try {
      if (!columns.has('window_title')) {
        this.database.exec("ALTER TABLE app_usage_daily ADD COLUMN window_title TEXT NOT NULL DEFAULT ''")
      }
      // Normalize legacy 'Deep Work' category to 'Productive' across all wellbeing tables.
      for (const [legacy, next] of Object.entries(legacyCategoryMap)) {
        this.database.prepare('UPDATE app_category_rules SET category = ? WHERE category = ?').run(next, legacy)
        this.database.prepare('UPDATE app_usage_daily SET category = ? WHERE category = ?').run(next, legacy)
        this.database.prepare('UPDATE app_usage_hourly SET category = ? WHERE category = ?').run(next, legacy)
      }
      this.database.prepare(`
        INSERT INTO wellbeing_metadata (key, value) VALUES ('schema_version', '2')
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `).run()
      this.database.exec('COMMIT')
    } catch (error) {
      this.database.exec('ROLLBACK')
      throw error
    }
  }

  migrateFromLegacyDatabase(legacyDatabasePath) {
    if (!legacyDatabasePath || legacyDatabasePath === ':memory:' || this.databasePath === ':memory:') return false
    if (path.resolve(legacyDatabasePath) === path.resolve(this.databasePath)) return false
    const alreadyMigrated = this.database.prepare(
      "SELECT value FROM wellbeing_metadata WHERE key = 'migrated_from_mydesk_sqlite'",
    ).get()
    if (alreadyMigrated) return false
    if (!fs.existsSync(legacyDatabasePath)) return false

    let legacyDb
    try {
      legacyDb = new DatabaseSync(legacyDatabasePath, { readOnly: true })
      const tables = new Set(
        legacyDb.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(row => row.name),
      )
      if (!tables.has('app_usage_daily') && !tables.has('app_category_rules')) return false

      this.database.exec('BEGIN IMMEDIATE')
      try {
        if (tables.has('app_category_rules')) {
          const rules = legacyDb.prepare('SELECT process_name, category FROM app_category_rules').all()
          const insertRule = this.database.prepare(`
            INSERT INTO app_category_rules (process_name, category) VALUES (?, ?)
            ON CONFLICT(process_name) DO UPDATE SET category = excluded.category
          `)
          for (const rule of rules) {
            if (isValidProcessName(rule.process_name)) {
              insertRule.run(rule.process_name.trim().toLowerCase(), normalizeCategory(rule.category))
            }
          }
        }
        if (tables.has('app_usage_daily')) {
          const dailyRows = legacyDb.prepare(`
            SELECT date_key, process_name, app_name, category, seconds, updated_at FROM app_usage_daily
          `).all()
          const insertDaily = this.database.prepare(`
            INSERT OR IGNORE INTO app_usage_daily
              (date_key, process_name, app_name, window_title, category, seconds, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `)
          for (const row of dailyRows) {
            if (isDateKey(row.date_key) && isValidProcessName(row.process_name)) {
              insertDaily.run(
                row.date_key,
                row.process_name,
                String(row.app_name || row.process_name).slice(0, 180),
                String(row.app_name || '').slice(0, 240),
                normalizeCategory(row.category),
                Math.max(0, Math.round(Number(row.seconds) || 0)),
                row.updated_at || new Date().toISOString(),
              )
            }
          }
        }
        if (tables.has('app_usage_hourly')) {
          const hourlyRows = legacyDb.prepare(`
            SELECT date_key, hour, process_name, category, seconds, switches FROM app_usage_hourly
          `).all()
          const insertHourly = this.database.prepare(`
            INSERT OR IGNORE INTO app_usage_hourly
              (date_key, hour, process_name, category, seconds, switches)
            VALUES (?, ?, ?, ?, ?, ?)
          `)
          for (const row of hourlyRows) {
            if (isDateKey(row.date_key) && isValidProcessName(row.process_name)
              && Number.isInteger(row.hour) && row.hour >= 0 && row.hour <= 23) {
              insertHourly.run(
                row.date_key,
                row.hour,
                row.process_name,
                normalizeCategory(row.category),
                Math.max(0, Math.round(Number(row.seconds) || 0)),
                Math.max(0, Math.round(Number(row.switches) || 0)),
              )
            }
          }
        }
        this.database.prepare(`
          INSERT INTO wellbeing_metadata (key, value) VALUES ('migrated_from_mydesk_sqlite', ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value
        `).run(new Date().toISOString())
        this.database.exec('COMMIT')
        return true
      } catch (error) {
        this.database.exec('ROLLBACK')
        throw error
      }
    } catch (error) {
      console.warn('Could not migrate legacy wellbeing records:', error.message)
      return false
    } finally {
      legacyDb?.close()
    }
  }

  categoryFor(processName) {
    const raw = this.database.prepare(`
      SELECT category FROM app_category_rules WHERE lower(process_name) = lower(?)
    `).get(processName)?.category
    return raw ? normalizeCategory(raw) : 'Other'
  }

  getAppLimits() {
    const rows = this.database.prepare(`
      SELECT process_name AS processName, limit_minutes AS limitMinutes
      FROM app_daily_limits
      ORDER BY process_name
    `).all()
    return Object.fromEntries(rows.map(row => [row.processName.toLowerCase(), row.limitMinutes]))
  }

  setAppLimit(processName, limitMinutes) {
    if (!isValidProcessName(processName)) {
      throw new TypeError('A valid app process name is required.')
    }
    const normalizedName = processName.trim().toLowerCase()
    if (limitMinutes === null || limitMinutes === undefined || limitMinutes === 0 || limitMinutes === '') {
      this.database.prepare('DELETE FROM app_daily_limits WHERE lower(process_name) = ?').run(normalizedName)
      return { processName: normalizedName, limitMinutes: null }
    }
    if (!Number.isInteger(limitMinutes) || limitMinutes < 1 || limitMinutes > 1440) {
      throw new RangeError('Daily time limit must be between 1 and 1440 minutes.')
    }
    this.database.prepare(`
      INSERT INTO app_daily_limits (process_name, limit_minutes, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(process_name) DO UPDATE SET
        limit_minutes = excluded.limit_minutes,
        updated_at = excluded.updated_at
    `).run(normalizedName, limitMinutes, new Date().toISOString())
    return { processName: normalizedName, limitMinutes }
  }

  recordUsage(
    dateKey,
    processName,
    appName,
    updatedAt,
    hour = new Date(updatedAt).getHours(),
    switched = false,
    options = {},
  ) {
    const seconds = options.seconds === undefined ? HEARTBEAT_SECONDS : options.seconds
    const rawWindowTitle = options.windowTitle === undefined ? appName : options.windowTitle
    if (!isDateKey(dateKey)) throw new TypeError('A valid wellbeing date is required.')
    if (!isValidProcessName(processName)
      || typeof appName !== 'string' || !appName.trim() || appName.length > 180
      || typeof rawWindowTitle !== 'string' || rawWindowTitle.length > 240
      || typeof updatedAt !== 'string' || !Number.isFinite(Date.parse(updatedAt))
      || !Number.isInteger(hour) || hour < 0 || hour > 23
      || !Number.isInteger(seconds) || seconds < 1 || seconds > 300
      || typeof switched !== 'boolean') {
      throw new TypeError('Valid foreground app usage details are required.')
    }
    const category = this.categoryFor(processName)
    const cleanAppName = appName.trim()
    const cleanTitle = rawWindowTitle.trim().slice(0, 240)
    this.database.exec('BEGIN IMMEDIATE')
    try {
      this.database.prepare(`
        INSERT INTO app_usage_daily (date_key, process_name, app_name, window_title, category, seconds, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(date_key, process_name) DO UPDATE SET
          app_name = excluded.app_name,
          window_title = excluded.window_title,
          category = excluded.category,
          seconds = app_usage_daily.seconds + excluded.seconds,
          updated_at = excluded.updated_at
      `).run(dateKey, processName, cleanAppName, cleanTitle, category, seconds, updatedAt)
      this.database.prepare(`
        INSERT INTO app_usage_hourly (date_key, hour, process_name, category, seconds, switches)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(date_key, hour, process_name) DO UPDATE SET
          category = excluded.category,
          seconds = app_usage_hourly.seconds + excluded.seconds,
          switches = app_usage_hourly.switches + excluded.switches
      `).run(dateKey, hour, processName, category, seconds, switched ? 1 : 0)
      this.database.exec('COMMIT')
    } catch (error) {
      this.database.exec('ROLLBACK')
      throw error
    }
  }

  summary(dateKey) {
    if (!isDateKey(dateKey)) throw new TypeError('A valid wellbeing date is required.')
    const limits = this.getAppLimits()
    const apps = this.database.prepare(`
      SELECT process_name AS processName, app_name AS appName, window_title AS windowTitle, category, seconds
      FROM app_usage_daily WHERE date_key = ? ORDER BY seconds DESC, app_name COLLATE NOCASE
    `).all(dateKey).map(row => ({
      processName: row.processName,
      appName: row.appName,
      windowTitle: row.windowTitle || row.appName,
      category: normalizeCategory(row.category),
      seconds: row.seconds,
      limitMinutes: limits[row.processName.toLowerCase()] ?? null,
    }))
    const byCategory = this.database.prepare(`
      SELECT category, SUM(seconds) AS seconds
      FROM app_usage_daily WHERE date_key = ? GROUP BY category ORDER BY seconds DESC
    `).all(dateKey).map(row => ({ category: normalizeCategory(row.category), seconds: row.seconds }))
    const byHour = this.database.prepare(`
      SELECT hour, category, SUM(seconds) AS seconds, SUM(switches) AS switches
      FROM app_usage_hourly WHERE date_key = ?
      GROUP BY hour, category ORDER BY hour, category
    `).all(dateKey).map(row => ({
      hour: row.hour,
      category: normalizeCategory(row.category),
      seconds: row.seconds,
      switches: row.switches,
    }))
    const totalSeconds = apps.reduce((total, item) => total + item.seconds, 0)
    const productiveSeconds = byCategory.find(item => item.category === 'Productive')?.seconds || 0
    const peakHours = computePeakHours(byHour)
    return {
      dateKey,
      totalSeconds,
      productiveSeconds,
      productivityScore: totalSeconds ? Math.round((productiveSeconds / totalSeconds) * 100) : 0,
      peakHours,
      peakHourLabel: formatPeakHourLabel(peakHours),
      byCategory,
      apps,
      byHour,
      totalSwitches: byHour.reduce((total, item) => total + item.switches, 0),
    }
  }

  setAppCategory(processName, category) {
    if (!isValidProcessName(processName) || !allowedCategories.includes(category)) {
      throw new TypeError('A valid app process and wellbeing category are required.')
    }
    const normalizedName = processName.trim().toLowerCase()
    this.database.exec('BEGIN IMMEDIATE')
    try {
      this.database.prepare(`
        INSERT INTO app_category_rules (process_name, category) VALUES (?, ?)
        ON CONFLICT(process_name) DO UPDATE SET category = excluded.category
      `).run(normalizedName, category)
      this.database.prepare(`
        UPDATE app_usage_daily SET category = ?
        WHERE lower(process_name) = ?
      `).run(category, normalizedName)
      this.database.prepare(`
        UPDATE app_usage_hourly SET category = ?
        WHERE lower(process_name) = ?
      `).run(category, normalizedName)
      this.database.exec('COMMIT')
    } catch (error) {
      this.database.exec('ROLLBACK')
      throw error
    }
  }

  history(startKey, endKey) {
    if (!isDateKey(startKey) || !isDateKey(endKey)) throw new TypeError('A valid wellbeing history range is required.')
    if (startKey > endKey) throw new TypeError('The wellbeing history start date must precede the end date.')
    const rows = this.database.prepare(`
      SELECT date_key AS dateKey,
        SUM(seconds) AS totalSeconds,
        SUM(CASE WHEN category = 'Productive' THEN seconds ELSE 0 END) AS productiveSeconds,
        COUNT(*) AS appCount,
        MAX(updated_at) AS updatedAt
      FROM app_usage_daily
      WHERE date_key >= ? AND date_key <= ?
      GROUP BY date_key
      ORDER BY date_key DESC
    `).all(startKey, endKey)
    const switches = this.database.prepare(`
      SELECT date_key AS dateKey, SUM(switches) AS totalSwitches
      FROM app_usage_hourly
      WHERE date_key >= ? AND date_key <= ?
      GROUP BY date_key
    `).all(startKey, endKey)
    const switchMap = new Map(switches.map(row => [row.dateKey, row.totalSwitches]))
    return rows.map(row => ({
      dateKey: row.dateKey,
      totalSeconds: row.totalSeconds,
      productiveSeconds: row.productiveSeconds || 0,
      productivityScore: row.totalSeconds ? Math.round(((row.productiveSeconds || 0) / row.totalSeconds) * 100) : 0,
      appCount: row.appCount,
      totalSwitches: switchMap.get(row.dateKey) || 0,
      status: row.totalSeconds >= 15 * 60 && row.appCount >= 2 ? 'complete' : 'partial',
      updatedAt: row.updatedAt,
    }))
  }

  rangeTotals(startKey, endKey) {
    const row = this.database.prepare(`
      SELECT
        COALESCE(SUM(seconds), 0) AS totalSeconds,
        COALESCE(SUM(CASE WHEN category = 'Productive' THEN seconds ELSE 0 END), 0) AS productiveSeconds,
        COUNT(DISTINCT CASE WHEN seconds > 0 THEN date_key END) AS activeDays
      FROM app_usage_daily
      WHERE date_key >= ? AND date_key <= ?
    `).get(startKey, endKey)
    const totalSeconds = row?.totalSeconds || 0
    const productiveSeconds = row?.productiveSeconds || 0
    const activeDays = row?.activeDays || 0
    return {
      startKey,
      endKey,
      totalSeconds,
      productiveSeconds,
      activeDays,
      dailyAverageSeconds: activeDays ? Math.round(totalSeconds / activeDays) : 0,
      productivityScore: totalSeconds ? Math.round((productiveSeconds / totalSeconds) * 100) : 0,
    }
  }

  range(startKey, endKey) {
    if (!isDateKey(startKey) || !isDateKey(endKey)) throw new TypeError('A valid wellbeing date range is required.')
    if (startKey > endKey) throw new TypeError('The wellbeing range start date must precede the end date.')
    const limits = this.getAppLimits()
    const dates = this.history(startKey, endKey)
    const dateMap = new Map(dates.map(row => [row.dateKey, row]))
    const categories = this.database.prepare(`
      SELECT category, SUM(seconds) AS seconds
      FROM app_usage_daily
      WHERE date_key >= ? AND date_key <= ?
      GROUP BY category
      ORDER BY seconds DESC
    `).all(startKey, endKey).map(row => ({ category: normalizeCategory(row.category), seconds: row.seconds }))
    const apps = this.database.prepare(`
      SELECT
        process_name AS processName,
        MAX(app_name) AS appName,
        MAX(window_title) AS windowTitle,
        category,
        SUM(seconds) AS seconds
      FROM app_usage_daily
      WHERE date_key >= ? AND date_key <= ?
      GROUP BY process_name, category
      ORDER BY seconds DESC
      LIMIT 100
    `).all(startKey, endKey).map(row => ({
      processName: row.processName,
      appName: row.appName,
      windowTitle: row.windowTitle || row.appName,
      category: normalizeCategory(row.category),
      seconds: row.seconds,
      limitMinutes: limits[row.processName.toLowerCase()] ?? null,
    }))
    const byHour = this.database.prepare(`
      SELECT hour, category, SUM(seconds) AS seconds, SUM(switches) AS switches
      FROM app_usage_hourly
      WHERE date_key >= ? AND date_key <= ?
      GROUP BY hour, category
      ORDER BY hour, category
    `).all(startKey, endKey).map(row => ({
      hour: row.hour,
      category: normalizeCategory(row.category),
      seconds: row.seconds,
      switches: row.switches,
    }))
    const dailyCategoryRows = this.database.prepare(`
      SELECT date_key AS dateKey, category, SUM(seconds) AS seconds
      FROM app_usage_daily
      WHERE date_key >= ? AND date_key <= ?
      GROUP BY date_key, category
      ORDER BY date_key ASC
    `).all(startKey, endKey)
    const byDayMap = new Map()
    for (const row of dailyCategoryRows) {
      let entry = byDayMap.get(row.dateKey)
      if (!entry) {
        entry = { dateKey: row.dateKey, totalSeconds: 0, byCategory: createEmptyCategoryMap() }
        byDayMap.set(row.dateKey, entry)
      }
      const category = normalizeCategory(row.category)
      entry.byCategory[category] = (entry.byCategory[category] || 0) + row.seconds
      entry.totalSeconds += row.seconds
    }
    const byDay = [...byDayMap.values()].map(entry => ({
      ...entry,
      productiveSeconds: entry.byCategory.Productive || 0,
      productivityScore: entry.totalSeconds ? Math.round(((entry.byCategory.Productive || 0) / entry.totalSeconds) * 100) : 0,
    }))

    const totalSeconds = categories.reduce((total, row) => total + row.seconds, 0)
    const productiveSeconds = categories.find(row => row.category === 'Productive')?.seconds || 0
    const activeDays = dates.filter(row => row.totalSeconds > 0).length
    const dailyAverageSeconds = activeDays ? Math.round(totalSeconds / activeDays) : 0
    const totalSwitches = byHour.reduce((total, row) => total + row.switches, 0)
    const peakHours = computePeakHours(byHour)

    const spanDays = daysInclusive(startKey, endKey)
    const prevEndKey = addDaysToKey(startKey, -1)
    const prevStartKey = addDaysToKey(prevEndKey, -(spanDays - 1))
    const previousTotals = this.rangeTotals(prevStartKey, prevEndKey)

    return {
      startKey,
      endKey,
      dates,
      dateMap: Object.fromEntries(dateMap),
      byDay,
      byDayMap: Object.fromEntries(byDay.map(entry => [entry.dateKey, entry])),
      totalSeconds,
      productiveSeconds,
      activeDays,
      dailyAverageSeconds,
      productivityScore: totalSeconds ? Math.round((productiveSeconds / totalSeconds) * 100) : 0,
      peakHours,
      peakHourLabel: formatPeakHourLabel(peakHours),
      previousPeriod: {
        ...previousTotals,
        deltaPercent: percentDelta(totalSeconds, previousTotals.totalSeconds),
        averageDeltaPercent: percentDelta(dailyAverageSeconds, previousTotals.dailyAverageSeconds),
      },
      limits,
      byCategory: categories,
      apps,
      byHour,
      totalSwitches,
    }
  }

  deleteDate(dateKey) {
    if (!isDateKey(dateKey)) throw new TypeError('A valid wellbeing date is required.')
    this.database.exec('BEGIN IMMEDIATE')
    try {
      this.database.prepare('DELETE FROM app_usage_daily WHERE date_key = ?').run(dateKey)
      this.database.prepare('DELETE FROM app_usage_hourly WHERE date_key = ?').run(dateKey)
      this.database.exec('COMMIT')
    } catch (error) {
      this.database.exec('ROLLBACK')
      throw error
    }
  }

  deleteRange(startKey, endKey) {
    if (!isDateKey(startKey) || !isDateKey(endKey) || startKey > endKey) {
      throw new TypeError('A valid wellbeing deletion range is required.')
    }
    this.database.exec('BEGIN IMMEDIATE')
    try {
      this.database.prepare('DELETE FROM app_usage_daily WHERE date_key >= ? AND date_key <= ?').run(startKey, endKey)
      this.database.prepare('DELETE FROM app_usage_hourly WHERE date_key >= ? AND date_key <= ?').run(startKey, endKey)
      this.database.exec('COMMIT')
    } catch (error) {
      this.database.exec('ROLLBACK')
      throw error
    }
  }

  close() {
    this.database.close()
  }
}

module.exports = {
  WellbeingStore,
  allowedCategories,
  HEARTBEAT_SECONDS,
  normalizeCategory,
}
