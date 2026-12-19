import { useEffect, useMemo, useState } from 'react'

const categories = ['Deep Work', 'Browsing', 'Communication', 'Other']
const categoryColors = {
  'Deep Work': '#78a589',
  Browsing: '#7b91bd',
  Communication: '#b47fa7',
  Other: '#9ea39b',
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function parseDateKey(value) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function addDays(date, amount) {
  const next = new Date(date)
  next.setDate(next.getDate() + amount)
  return next
}

function startOfWeek(date) {
  const start = new Date(date)
  const offset = (start.getDay() + 6) % 7
  start.setDate(start.getDate() - offset)
  return start
}

function formatDuration(seconds) {
  const safe = Math.max(0, Number(seconds) || 0)
  const minutes = Math.floor(safe / 60)
  if (!minutes) return '0m'
  const hours = Math.floor(minutes / 60)
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`
}

export default function DigitalWellbeingPage({
  Icon,
  trackingEnabled,
  onSetTrackingEnabled,
}) {
  const [view, setView] = useState('Today')
  const [selectedKey, setSelectedKey] = useState(() => dateKey(new Date()))
  const [summary, setSummary] = useState(null)
  const [range, setRange] = useState(null)
  const [history, setHistory] = useState([])
  const [focusSeconds, setFocusSeconds] = useState(0)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)

  const period = useMemo(() => {
    const selected = parseDateKey(selectedKey)
    if (view === 'Today') return [selectedKey, selectedKey]
    if (view === 'This Week') {
      const start = startOfWeek(selected)
      return [dateKey(start), dateKey(addDays(start, 6))]
    }
    const start = new Date(selected.getFullYear(), selected.getMonth(), 1)
    const end = new Date(selected.getFullYear(), selected.getMonth() + 1, 0)
    return [dateKey(start), dateKey(end)]
  }, [selectedKey, view])

  useEffect(() => {
    let active = true
    const wellbeing = window.mydesk?.wellbeing
    if (!wellbeing) return undefined
    setError('')

    const refresh = async () => {
      try {
        const [todaySummary, rangeSummary, historyRows] = await Promise.all([
          wellbeing.getSummary(selectedKey),
          wellbeing.getRange(period[0], period[1]),
          wellbeing.getHistory(period[0], period[1]),
        ])
        const start = parseDateKey(period[0])
        const end = addDays(parseDateKey(period[1]), 1)
        const focus = await window.mydesk?.focus?.summary(start.toISOString(), end.toISOString())
        if (!active) return
        setSummary(todaySummary)
        setRange(rangeSummary)
        setHistory(historyRows)
        setFocusSeconds(focus?.totalSeconds || 0)
      } catch (loadError) {
        if (active) setError(`Digital wellbeing data could not be loaded: ${loadError.message}`)
      }
    }
    refresh()
    const unsubscribe = wellbeing.onUpdated(updated => {
      if (!updated?.dateKey || updated.dateKey === selectedKey) refresh()
    })
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [selectedKey, period])

  const today = dateKey(new Date())
  const dateOptions = useMemo(() => {
    return Array.from({ length: 14 }, (_, index) => dateKey(addDays(new Date(), -index)))
  }, [])
  const topApp = [...(range?.apps || [])].sort((left, right) => right.seconds - left.seconds)[0]
  const categoryBreakdown = view === 'Today' ? summary?.byCategory : range?.byCategory
  const activeHours = new Set((range?.byHour || []).filter(row => row.seconds > 0).map(row => row.hour)).size
  const switchesPerHour = activeHours ? Math.round((range?.totalSwitches || 0) / activeHours) : 0
  const rangeDates = useMemo(() => {
    if (!range) return []
    const start = parseDateKey(period[0])
    const end = parseDateKey(period[1])
    const dates = []
    for (let cursor = start; cursor <= end; cursor = addDays(cursor, 1)) {
      const key = dateKey(cursor)
      const row = range.dateMap?.[key]
      dates.push(row ? { ...row, key } : { key, dateKey: key, totalSeconds: null })
    }
    return dates
  }, [range, period])

  async function deleteSelected() {
    if (!window.mydesk?.wellbeing) {
      setError('Digital Wellbeing tracking requires the desktop app.')
      return
    }
    if (!window.confirm(selectedKey === period[0] && selectedKey === period[1]
      ? `Delete Digital Wellbeing records for ${selectedKey}?`
      : `Delete Digital Wellbeing records from ${period[0]} through ${period[1]}?`)) return
    setDeleting(true)
    try {
      if (view === 'Today') await window.mydesk.wellbeing.deleteDate(selectedKey)
      else await window.mydesk.wellbeing.deleteRange(period[0], period[1])
      setSummary(view === 'Today' ? null : summary)
    } catch (deleteError) {
      setError(`Tracked history could not be deleted: ${deleteError.message}`)
    } finally {
      setDeleting(false)
    }
  }

  const recordStatus = history.find(row => row.dateKey === selectedKey)?.status

  return (
    <div className="wellbeing-page">
      <header className="wellbeing-page-header">
        <div>
          <p className="premium-eyebrow">PRIVACY-FIRST · LOCAL DEVICE</p>
          <h1>Digital Wellbeing</h1>
          <p>Measured application usage and MyDesk focus sessions, kept on this device.</p>
        </div>
        <label className="wellbeing-tracking-toggle">
          <span><strong>Tracking</strong><small>{trackingEnabled ? 'Active while MyDesk is running' : 'Paused'}</small></span>
          <input type="checkbox" checked={trackingEnabled} onChange={event => onSetTrackingEnabled(event.target.checked)} />
          <i>{trackingEnabled ? 'ON' : 'OFF'}</i>
        </label>
      </header>

      <nav className="wellbeing-view-tabs" aria-label="Digital Wellbeing period">
        {['Today', 'This Week', 'This Month'].map(option => (
          <button type="button" key={option} className={view === option ? 'active' : ''} aria-pressed={view === option} onClick={() => setView(option)}>
            {option}
          </button>
        ))}
      </nav>

      {error && <p className="wellbeing-page-error" role="alert">{error}</p>}

      <section className="wellbeing-history-bar" aria-label="Historical date selector">
        <label>
          <span>Select date</span>
          <input type="date" value={selectedKey} max={today} onChange={event => setSelectedKey(event.target.value)} />
        </label>
        <div className="wellbeing-date-shortcuts">
          {dateOptions.slice(0, 7).map(key => (
            <button type="button" key={key} className={key === selectedKey ? 'active' : ''} onClick={() => setSelectedKey(key)}>
              {key === today ? 'Today' : new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric' }).format(parseDateKey(key))}
            </button>
          ))}
        </div>
        <button type="button" className="wellbeing-delete-button" disabled={deleting} onClick={deleteSelected}>
          {deleting ? 'Deleting…' : 'Delete records'}
        </button>
      </section>

      <div className="wellbeing-page-grid">
        <section className="wellbeing-main-panel">
          <header className="premium-section-heading">
            <div>
              <p className="premium-eyebrow">{view.toUpperCase()}</p>
              <h2>{view === 'Today'
                ? new Intl.DateTimeFormat('en', { month: 'long', day: 'numeric', year: 'numeric' }).format(parseDateKey(selectedKey))
                : `${period[0]} — ${period[1]}`}</h2>
            </div>
            {view === 'Today' && (
              <span className={`wellbeing-record-status ${recordStatus || 'none'}`}>
                {recordStatus === 'complete' ? 'Recorded' : recordStatus === 'partial' ? 'Partial tracking' : 'No recorded data'}
              </span>
            )}
          </header>

          <div className="wellbeing-stat-grid">
            <div><span>Tracked screen time</span><strong>{range?.totalSeconds ? formatDuration(range.totalSeconds) : 'No data'}</strong></div>
            <div><span>Focus time</span><strong>{focusSeconds ? formatDuration(focusSeconds) : 'No sessions'}</strong></div>
            <div><span>Most used</span><strong>{topApp?.appName || topApp?.processName || 'No app'}</strong></div>
            <div><span>App switches</span><strong>{range?.totalSwitches ? `${range.totalSwitches}` : '0'}</strong></div>
          </div>

          {view === 'Today' ? (
            <>
              <div className="wellbeing-hour-chart" aria-label="Hourly measured activity">
                {Array.from({ length: 24 }, (_, hour) => {
                  const rows = (range?.byHour || []).filter(row => row.hour === hour)
                  const seconds = rows.reduce((total, row) => total + row.seconds, 0)
                  const max = Math.max(1, ...Array.from({ length: 24 }, (_, candidate) => (
                    (range?.byHour || []).filter(row => row.hour === candidate).reduce((total, row) => total + row.seconds, 0)
                  )))
                  return (
                    <i key={hour} title={`${String(hour).padStart(2, '0')}:00 · ${formatDuration(seconds)}`} style={{ height: `${seconds ? Math.max(8, seconds / max * 100) : 3}%` }} />
                  )
                })}
              </div>
              <div className="wellbeing-hour-labels"><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>12 AM</span></div>
            </>
          ) : (
            <div className="wellbeing-trend-chart" aria-label="Daily screen time trend">
              {rangeDates.map(row => {
                const max = Math.max(1, ...rangeDates.map(item => item.totalSeconds || 0))
                return (
                  <div key={row.key} title={`${row.key}: ${row.totalSeconds === null ? 'No data' : formatDuration(row.totalSeconds)}`}>
                    <i className={row.totalSeconds === null ? 'missing' : ''} style={{ height: `${row.totalSeconds ? Math.max(5, row.totalSeconds / max * 100) : 2}%` }} />
                    <span>{view === 'This Month'
                      ? parseDateKey(row.key).getDate()
                      : new Intl.DateTimeFormat('en', { weekday: 'narrow' }).format(parseDateKey(row.key))}</span>
                  </div>
                )
              })}
            </div>
          )}

          {view !== 'Today' && (
            <div className="wellbeing-period-summary">
              <div><span>Average / recorded day</span><strong>{range?.dates?.length
                ? formatDuration(range.totalSeconds / range.dates.length)
                : 'No data'}</strong></div>
              <div><span>Most screen-intensive day</span><strong>{range?.dates?.length
                ? `${range.dates.slice().sort((left, right) => right.totalSeconds - left.totalSeconds)[0].dateKey}`
                : 'No data'}</strong></div>
              <div><span>Switches / active hour</span><strong>{switchesPerHour}</strong></div>
            </div>
          )}
        </section>

        <aside className="wellbeing-side-panel">
          <section>
            <header><span>Usage breakdown</span></header>
            <div className="wellbeing-category-list">
              {categories.map(category => {
                const seconds = categoryBreakdown?.find(row => row.category === category)?.seconds || 0
                return (
                  <div key={category}>
                    <i style={{ backgroundColor: categoryColors[category] }} />
                    <span>{category}</span>
                    <strong>{range?.totalSeconds ? formatDuration(seconds) : 'No data'}</strong>
                  </div>
                )
              })}
            </div>
          </section>

          <section>
            <header><span>Most-used applications</span></header>
            <div className="wellbeing-app-ranking">
              {(range?.apps || []).slice(0, 6).map(app => (
                <div key={app.processName}>
                  <span title={`${app.appName || app.processName} · ${formatDuration(app.seconds)}`}>
                    <strong>{app.appName || app.processName}</strong>
                    <small>{formatDuration(app.seconds)}</small>
                  </span>
                  <i><b style={{ width: `${topApp?.seconds ? app.seconds / topApp.seconds * 100 : 0}%` }} /></i>
                </div>
              ))}
              {!range?.apps?.length && <p className="premium-empty-text">No application activity recorded.</p>}
            </div>
          </section>

          <section>
            <header><span>Available history</span></header>
            <div className="wellbeing-history-dates">
              {history.slice(0, 8).map(row => (
                <button type="button" key={row.dateKey} className={row.dateKey === selectedKey ? 'active' : ''} onClick={() => setSelectedKey(row.dateKey)}>
                  <span>{row.dateKey}</span>
                  <strong>{formatDuration(row.totalSeconds)}</strong>
                  <small className={row.status}>{row.status}</small>
                </button>
              ))}
              {!history.length && <p className="premium-empty-text">No saved dates in this period.</p>}
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
