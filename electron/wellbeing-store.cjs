const { DatabaseSync } = require('node:sqlite')

const categoryRules = {
  'Deep Work': ['Code.exe', 'devenv.exe', 'idea64.exe', 'pycharm64.exe', 'Obsidian.exe', 'Figma.exe', 'WindowsTerminal.exe', 'mydesk.exe'],
  Browsing: ['chrome.exe', 'msedge.exe', 'firefox.exe', 'brave.exe', 'opera.exe'],
  Communication: ['Discord.exe', 'Teams.exe', 'Slack.exe', 'Zoom.exe', 'WhatsApp.exe', 'Telegram.exe'],
}
const allowedCategories = [...Object.keys(categoryRules), 'Other']

function isDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

class WellbeingStore {
  constructor(databasePath) {
    this.database = new DatabaseSync(databasePath)
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS app_usage_daily (
        date_key TEXT NOT NULL,
        process_name TEXT NOT NULL,
        app_name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Other',
        seconds INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (date_key, process_name)
      );
      CREATE TABLE IF NOT EXISTS app_category_rules (
        process_name TEXT PRIMARY KEY,
        category TEXT NOT NULL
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
    `)
    const seedRule = this.database.prepare(`
      INSERT OR IGNORE INTO app_category_rules (process_name, category) VALUES (?, ?)
    `)
    for (const [category, processNames] of Object.entries(categoryRules)) {
      for (const processName of processNames) seedRule.run(processName.toLowerCase(), category)
    }
  }

  categoryFor(processName) {
    return this.database.prepare(`
      SELECT category FROM app_category_rules WHERE lower(process_name) = lower(?)
    `).get(processName)?.category || 'Other'
  }

  recordUsage(dateKey, processName, appName, updatedAt, hour = new Date(updatedAt).getHours(), switched = false) {
    if (!isDateKey(dateKey)) throw new TypeError('A valid wellbeing date is required.')
    if (typeof processName !== 'string' || !/^[a-z0-9._ -]+\.exe$/i.test(processName)
      || typeof appName !== 'string' || !appName.trim() || appName.length > 180
      || typeof updatedAt !== 'string' || !Number.isFinite(Date.parse(updatedAt))
      || !Number.isInteger(hour) || hour < 0 || hour > 23 || typeof switched !== 'boolean') {
      throw new TypeError('Valid foreground app usage details are required.')
    }
    const category = this.categoryFor(processName)
    this.database.exec('BEGIN IMMEDIATE')
    try {
      this.database.prepare(`
        INSERT INTO app_usage_daily (date_key, process_name, app_name, category, seconds, updated_at)
        VALUES (?, ?, ?, ?, 5, ?)
        ON CONFLICT(date_key, process_name) DO UPDATE SET
          app_name = excluded.app_name,
          category = excluded.category,
          seconds = app_usage_daily.seconds + 5,
          updated_at = excluded.updated_at
      `).run(dateKey, processName, appName.trim(), category, updatedAt)
      this.database.prepare(`
        INSERT INTO app_usage_hourly (date_key, hour, process_name, category, seconds, switches)
        VALUES (?, ?, ?, ?, 5, ?)
        ON CONFLICT(date_key, hour, process_name) DO UPDATE SET
          category = excluded.category,
          seconds = app_usage_hourly.seconds + 5,
          switches = app_usage_hourly.switches + excluded.switches
      `).run(dateKey, hour, processName, category, switched ? 1 : 0)
      this.database.exec('COMMIT')
    } catch (error) {
      this.database.exec('ROLLBACK')
      throw error
    }
  }

  summary(dateKey) {
    if (!isDateKey(dateKey)) throw new TypeError('A valid wellbeing date is required.')
    const apps = this.database.prepare(`
      SELECT process_name AS processName, app_name AS appName, category, seconds
      FROM app_usage_daily WHERE date_key = ? ORDER BY seconds DESC, app_name COLLATE NOCASE
    `).all(dateKey).map(row => ({
      processName: row.processName,
      appName: row.appName,
      category: row.category,
      seconds: row.seconds,
    }))
    const byCategory = this.database.prepare(`
      SELECT category, SUM(seconds) AS seconds
      FROM app_usage_daily WHERE date_key = ? GROUP BY category ORDER BY seconds DESC
    `).all(dateKey).map(row => ({ category: row.category, seconds: row.seconds }))
    const byHour = this.database.prepare(`
      SELECT hour, category, SUM(seconds) AS seconds, SUM(switches) AS switches
      FROM app_usage_hourly WHERE date_key = ?
      GROUP BY hour, category ORDER BY hour, category
    `).all(dateKey).map(row => ({
      hour: row.hour,
      category: row.category,
      seconds: row.seconds,
      switches: row.switches,
    }))
    return {
      dateKey,
      totalSeconds: apps.reduce((total, item) => total + item.seconds, 0),
      byCategory,
      apps,
      byHour,
      totalSwitches: byHour.reduce((total, item) => total + item.switches, 0),
    }
  }

  setAppCategory(processName, category) {
    if (typeof processName !== 'string' || !/^[a-z0-9._ -]+\.exe$/i.test(processName.trim())
      || processName.trim().length > 180 || !allowedCategories.includes(category)) {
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

  close() {
    this.database.close()
  }
}

module.exports = { WellbeingStore, allowedCategories }
