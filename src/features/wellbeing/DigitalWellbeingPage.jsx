import { useCallback, useEffect, useMemo, useState } from 'react'

const categories = ['Productive', 'Browsing', 'Communication', 'Entertainment', 'Other']
const categoryColors = {
  Productive: '#5e9b76',
  Browsing: '#5f83b8',
  Communication: '#a8749c',
  Entertainment: '#dc825d',
  Other: '#989c94',
}

const limitPresets = [
  { label: '30m', minutes: 30 },
  { label: '1h', minutes: 60 },
  { label: '2h', minutes: 120 },
  { label: '4h', minutes: 240 },
]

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
  if (!safe) return '0m'
  const minutes = Math.floor(safe / 60)
  if (!minutes) return `${Math.round(safe)}s`
  const hours = Math.floor(minutes / 60)
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`
}

function formatLimitMinutes(minutes) {
  if (!minutes) return 'No limit'
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours && rest) return `${hours}h ${rest}m`
  return hours ? `${hours}h` : `${rest}m`
}

function formatHourShort(hour) {
  const suffix = hour >= 12 ? 'PM' : 'AM'
  const normalized = hour % 12 || 12
  return `${normalized} ${suffix}`
}

function formatTrend(deltaPercent, previousSeconds) {
  if (deltaPercent === null || deltaPercent === undefined) {
    return previousSeconds === 0 ? { text: 'New vs prior', tone: 'flat' } : null
  }
  if (deltaPercent === 0) return { text: 'Same as prior', tone: 'flat' }
  const arrow = deltaPercent > 0 ? '▲' : '▼'
  return {
    text: `${arrow} ${deltaPercent > 0 ? '+' : ''}${deltaPercent}% vs prior`,
    tone: deltaPercent > 0 ? 'up' : 'down',
  }
}

export default function DigitalWellbeingPage({
  trackingEnabled,
  onSetTrackingEnabled,
}) {
  const [view, setView] = useState('Today')
  const [selectedKey, setSelectedKey] = useState(() => dateKey(new Date()))
  const [summary, setSummary] = useState(null)
  const [todaySummary, setTodaySummary] = useState(null)
  const [range, setRange] = useState(null)
  const [history, setHistory] = useState([])
  const [focusSeconds, setFocusSeconds] = useState(0)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [editingProcess, setEditingProcess] = useState(null)
  const [limitDraft, setLimitDraft] = useState('')
  const [savingApp, setSavingApp] = useState(false)
  const [saveFeedback, setSaveFeedback] = useState('')

  const isDesktop = Boolean(window.mydesk?.wellbeing)
  const [today] = useState(() => dateKey(new Date()))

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

  const loadData = useCallback(async () => {
    const wellbeing = window.mydesk?.wellbeing
    if (!wellbeing) return
    try {
      const needsSeparateToday = selectedKey !== today
      const [selectedSummary, rangeSummary, historyRows, currentTodaySummary] = await Promise.all([
        wellbeing.getSummary(selectedKey),
        wellbeing.getRange(period[0], period[1]),
        wellbeing.getHistory(period[0], period[1]),
        needsSeparateToday ? wellbeing.getSummary(today) : Promise.resolve(null),
      ])
      const start = parseDateKey(period[0])
      const end = addDays(parseDateKey(period[1]), 1)
      const focus = await window.mydesk?.focus?.summary(start.toISOString(), end.toISOString())
      setSummary(selectedSummary)
      setTodaySummary(needsSeparateToday ? currentTodaySummary : selectedSummary)
      setRange(rangeSummary)
      setHistory(historyRows)
      setFocusSeconds(focus?.totalSeconds || 0)
      setError('')
    } catch (loadError) {
      setError(`Digital wellbeing data could not be loaded: ${loadError.message}`)
    }
  }, [selectedKey, period, today])

  useEffect(() => {
    let active = true
    const wellbeing = window.mydesk?.wellbeing
    if (!wellbeing) return undefined
    void loadData()
    const unsubscribe = wellbeing.onUpdated(updated => {
      if (!active) return
      if (!updated?.dateKey || updated.dateKey === selectedKey || updated.dateKey === today
        || (updated.dateKey >= period[0] && updated.dateKey <= period[1])) {
        loadData()
      }
    })
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [loadData, period, selectedKey, today])

  const dateOptions = useMemo(() => {
    return Array.from({ length: 14 }, (_, index) => dateKey(addDays(new Date(), -index)))
  }, [])

  const activeData = view === 'Today' ? summary : range
  const appsList = useMemo(() => {
    const source = view === 'Today' ? summary?.apps : range?.apps
    return [...(source || [])].sort((left, right) => right.seconds - left.seconds)
  }, [range?.apps, summary?.apps, view])

  const topApp = appsList[0]
  const categoryBreakdown = activeData?.byCategory || []
  const totalSeconds = activeData?.totalSeconds || 0
  const productiveSeconds = activeData?.productiveSeconds || 0
  const productivityScore = activeData?.productivityScore || 0
  const peakHours = activeData?.peakHours || []
  const peakHourLabel = activeData?.peakHourLabel || ''
  const dailyAverageSeconds = range?.dailyAverageSeconds || 0
  const activeDays = range?.activeDays || 0
  const previousPeriod = range?.previousPeriod || null
  const totalTrend = previousPeriod ? formatTrend(previousPeriod.deltaPercent, previousPeriod.totalSeconds) : null
  const avgTrend = previousPeriod ? formatTrend(previousPeriod.averageDeltaPercent, previousPeriod.dailyAverageSeconds) : null
  const scoreDelta = previousPeriod && previousPeriod.totalSeconds > 0 && totalSeconds > 0
    ? productivityScore - previousPeriod.productivityScore
    : null

  const dailyUsageByProcess = useMemo(() => {
    const source = view === 'Today' ? summary?.apps : todaySummary?.apps
    const map = new Map()
    for (const app of source || []) {
      map.set(app.processName.toLowerCase(), app.seconds)
    }
    return map
  }, [summary?.apps, todaySummary?.apps, view])

  const activeHours = new Set((range?.byHour || []).filter(row => row.seconds > 0).map(row => row.hour)).size
  const switchesPerHour = activeHours ? Math.round((range?.totalSwitches || 0) / activeHours) : 0

  const hourlyStacked = useMemo(() => {
    const buckets = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      total: 0,
      segments: {},
    }))
    for (const row of summary?.byHour || []) {
      if (row.hour < 0 || row.hour > 23) continue
      const bucket = buckets[row.hour]
      const cat = categories.includes(row.category) ? row.category : 'Other'
      bucket.segments[cat] = (bucket.segments[cat] || 0) + (row.seconds || 0)
      bucket.total += row.seconds || 0
    }
    const maxTotal = Math.max(1, ...buckets.map(item => item.total))
    return { buckets, maxTotal }
  }, [summary?.byHour])

  const rangeDates = useMemo(() => {
    if (!range) return []
    const start = parseDateKey(period[0])
    const end = parseDateKey(period[1])
    const dates = []
    for (let cursor = start; cursor <= end; cursor = addDays(cursor, 1)) {
      const key = dateKey(cursor)
      const dayEntry = range.byDayMap?.[key]
      const historyEntry = range.dateMap?.[key]
      dates.push({
        key,
        totalSeconds: dayEntry?.totalSeconds ?? historyEntry?.totalSeconds ?? null,
        byCategory: dayEntry?.byCategory || null,
        productivityScore: dayEntry?.productivityScore ?? historyEntry?.productivityScore ?? 0,
      })
    }
    return dates
  }, [range, period])

  const maxRangeDaySeconds = useMemo(
    () => Math.max(1, ...rangeDates.map(item => item.totalSeconds || 0)),
    [rangeDates],
  )

  const busiestDay = useMemo(() => {
    if (!range?.dates?.length) return null
    return range.dates.slice().sort((left, right) => right.totalSeconds - left.totalSeconds)[0]
  }, [range])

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
      await loadData()
    } catch (deleteError) {
      setError(`Tracked history could not be deleted: ${deleteError.message}`)
    } finally {
      setDeleting(false)
    }
  }

  function toggleEditApp(app) {
    const key = app.processName.toLowerCase()
    if (editingProcess === key) {
      setEditingProcess(null)
      setSaveFeedback('')
      return
    }
    setEditingProcess(key)
    setLimitDraft(app.limitMinutes ? String(app.limitMinutes) : '')
    setSaveFeedback('')
  }

  async function handleCategoryChange(app, nextCategory) {
    if (!window.mydesk?.wellbeing) return
    setSavingApp(true)
    setSaveFeedback('')
    try {
      await window.mydesk.wellbeing.setAppCategory(app.processName, nextCategory)
      await loadData()
      setSaveFeedback(`Moved to ${nextCategory}.`)
    } catch (updateError) {
      setError(`Category could not be updated: ${updateError.message}`)
    } finally {
      setSavingApp(false)
    }
  }

  async function handleLimitSave(app, rawMinutes) {
    if (!window.mydesk?.wellbeing) return
    const trimmed = String(rawMinutes ?? '').trim()
    let parsed = null
    if (trimmed !== '' && trimmed !== '0') {
      const numeric = Number(trimmed)
      if (!Number.isInteger(numeric) || numeric < 1 || numeric > 1440) {
        setError('Daily limit must be a whole number between 1 and 1440 minutes.')
        return
      }
      parsed = numeric
    }
    setSavingApp(true)
    setSaveFeedback('')
    setError('')
    try {
      await window.mydesk.wellbeing.setAppLimit(app.processName, parsed)
      setLimitDraft(parsed ? String(parsed) : '')
      await loadData()
      setSaveFeedback(parsed ? `Daily limit set to ${formatLimitMinutes(parsed)}.` : 'Daily limit cleared.')
    } catch (limitError) {
      setError(`Daily limit could not be updated: ${limitError.message}`)
    } finally {
      setSavingApp(false)
    }
  }

  const recordStatus = history.find(row => row.dateKey === selectedKey)?.status
  const priorPeriodLabel = view === 'Today' ? 'previous day' : view === 'This Week' ? 'prior week' : 'prior month'
  const secondaryPeakLabel = peakHours.length > 1
    ? `2nd: ${formatHourShort(peakHours[1].hour)}`
    : peakHours.length === 1
      ? `${formatDuration(peakHours[0].seconds)} tracked`
      : 'Waiting for hourly data'

  return (
    <div className="wellbeing-page">
      <header className="wellbeing-page-header">
        <div>
          <p className="premium-eyebrow">BACKGROUND SERVICE · LOCAL SQLITE</p>
          <h1>Digital Wellbeing</h1>
          <p>Persistent 10-second active-window tracking stored locally in wellbeing.db, paused automatically when idle or locked.</p>
        </div>
        <label className="wellbeing-tracking-toggle">
          <span>
            <strong>Background tracking</strong>
            <small>{trackingEnabled ? 'Runs in system tray · 60s idle pause' : 'Paused'}</small>
          </span>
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

      {!isDesktop && (
        <p className="wellbeing-preview-banner" role="status">
          Browser preview mode: live background window tracking and SQLite analytics (wellbeing.db) are active in the MyDesk Windows desktop app.
        </p>
      )}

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
        <button type="button" className="wellbeing-delete-button" disabled={deleting || !isDesktop} onClick={deleteSelected}>
          {deleting ? 'Deleting…' : 'Delete records'}
        </button>
      </section>

      <div className="wellbeing-kpi-grid" aria-label="Wellbeing metrics">
        <article className="wellbeing-kpi-card">
          <span>Total screen time</span>
          <strong>{totalSeconds ? formatDuration(totalSeconds) : 'No data'}</strong>
          <small className={totalTrend ? `wellbeing-trend ${totalTrend.tone}` : ''}>
            {totalTrend ? totalTrend.text : `No data for ${priorPeriodLabel}`}
          </small>
        </article>

        <article className="wellbeing-kpi-card">
          <span>Daily average</span>
          <strong>{dailyAverageSeconds ? formatDuration(dailyAverageSeconds) : 'No data'}</strong>
          <small className={avgTrend ? `wellbeing-trend ${avgTrend.tone}` : ''}>
            {activeDays ? `${activeDays} active ${activeDays === 1 ? 'day' : 'days'}${avgTrend ? ` · ${avgTrend.text}` : ''}` : `vs ${priorPeriodLabel}`}
          </small>
        </article>

        <article className="wellbeing-kpi-card">
          <span>Total focus time</span>
          <strong>{focusSeconds ? formatDuration(focusSeconds) : 'No sessions'}</strong>
          <small>{focusSeconds ? 'Completed focus sessions' : 'Start a focus session to log'}</small>
        </article>

        <article className="wellbeing-kpi-card">
          <span>Productivity score</span>
          <strong>{totalSeconds ? `${productivityScore}%` : '—'}</strong>
          <small className={scoreDelta !== null && scoreDelta !== 0 ? `wellbeing-trend ${scoreDelta > 0 ? 'good' : 'down'}` : ''}>
            {totalSeconds
              ? `${formatDuration(productiveSeconds)} productive${scoreDelta !== null ? ` · ${scoreDelta > 0 ? '+' : ''}${scoreDelta} pts` : ''}`
              : 'Share of Productive usage'}
          </small>
        </article>

        <article className="wellbeing-kpi-card">
          <span>Peak usage hours</span>
          <strong>{peakHourLabel || 'No data'}</strong>
          <small>{secondaryPeakLabel}</small>
        </article>
      </div>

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

          <div className="wellbeing-chart-legend" aria-label="Category colors">
            {categories.map(category => (
              <span key={category}>
                <i style={{ backgroundColor: categoryColors[category] }} />
                {category}
              </span>
            ))}
          </div>

          {view === 'Today' ? (
            <>
              <div className="wellbeing-hour-chart wellbeing-stacked-chart" aria-label="Hourly measured activity by category">
                {hourlyStacked.buckets.map(bucket => {
                  const totalHeight = bucket.total ? Math.max(6, (bucket.total / hourlyStacked.maxTotal) * 100) : 0
                  const details = categories
                    .filter(category => bucket.segments[category] > 0)
                    .map(category => `${category}: ${formatDuration(bucket.segments[category])}`)
                    .join(', ')
                  const tooltip = bucket.total
                    ? `${String(bucket.hour).padStart(2, '0')}:00 · ${formatDuration(bucket.total)} (${details})`
                    : `${String(bucket.hour).padStart(2, '0')}:00 · No activity`
                  return (
                    <div key={bucket.hour} className="wellbeing-stacked-col" title={tooltip}>
                      {bucket.total > 0 ? (
                        <div className="wellbeing-stacked-bar" style={{ height: `${totalHeight}%` }}>
                          {categories.map(category => {
                            const segSeconds = bucket.segments[category] || 0
                            if (!segSeconds) return null
                            return (
                              <i
                                key={category}
                                style={{
                                  flexGrow: segSeconds,
                                  backgroundColor: categoryColors[category],
                                }}
                              />
                            )
                          })}
                        </div>
                      ) : (
                        <div className="wellbeing-stacked-empty" />
                      )}
                    </div>
                  )
                })}
              </div>
              <div className="wellbeing-hour-labels"><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>12 AM</span></div>
            </>
          ) : (
            <div className={`wellbeing-trend-chart wellbeing-stacked-trend ${view === 'This Month' ? 'is-monthly' : ''}`} aria-label="Daily screen time stacked by category">
              {rangeDates.map(row => {
                const daySeconds = row.totalSeconds || 0
                const totalHeight = daySeconds ? Math.max(5, (daySeconds / maxRangeDaySeconds) * 100) : 0
                const details = row.byCategory
                  ? categories
                    .filter(category => row.byCategory[category] > 0)
                    .map(category => `${category}: ${formatDuration(row.byCategory[category])}`)
                    .join(', ')
                  : ''
                const tooltip = daySeconds
                  ? `${row.key} · ${formatDuration(daySeconds)} · ${row.productivityScore}% productive${details ? ` (${details})` : ''}`
                  : `${row.key} · No recorded data`
                const isSelected = row.key === selectedKey
                return (
                  <button
                    type="button"
                    key={row.key}
                    className={`wellbeing-trend-col${isSelected ? ' is-selected' : ''}`}
                    title={tooltip}
                    aria-label={tooltip}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedKey(row.key)}
                  >
                    {daySeconds > 0 ? (
                      <div className="wellbeing-stacked-bar" style={{ height: `${totalHeight}%` }}>
                        {categories.map(category => {
                          const segSeconds = row.byCategory?.[category] || 0
                          if (!segSeconds) return null
                          return (
                            <i
                              key={category}
                              style={{
                                flexGrow: segSeconds,
                                backgroundColor: categoryColors[category],
                              }}
                            />
                          )
                        })}
                      </div>
                    ) : (
                      <div className="wellbeing-stacked-empty missing" />
                    )}
                    <span>{view === 'This Month'
                      ? parseDateKey(row.key).getDate()
                      : new Intl.DateTimeFormat('en', { weekday: 'short' }).format(parseDateKey(row.key))}</span>
                  </button>
                )
              })}
            </div>
          )}

          <div className="wellbeing-period-summary">
            <div>
              <span>{view === 'Today' ? 'Most used app' : 'Most screen-intensive day'}</span>
              <strong>{view === 'Today'
                ? (topApp?.appName || topApp?.processName || 'No app')
                : (busiestDay ? `${busiestDay.dateKey} (${formatDuration(busiestDay.totalSeconds)})` : 'No data')}</strong>
            </div>
            <div>
              <span>App switches</span>
              <strong>{activeData?.totalSwitches || 0}</strong>
            </div>
            <div>
              <span>Switches / active hour</span>
              <strong>{switchesPerHour}</strong>
            </div>
          </div>

          <section className="wellbeing-apps-section" aria-label="Most-used applications">
            <header className="wellbeing-apps-header">
              <div>
                <h3>Most-used applications</h3>
                <p>Click any app to change its category or configure a daily time limit.</p>
              </div>
              {appsList.length > 0 && <span>{appsList.length} tracked</span>}
            </header>

            <div className="wellbeing-app-ranking">
              {appsList.slice(0, 12).map(app => {
                const normalizedProcess = app.processName.toLowerCase()
                const isExpanded = editingProcess === normalizedProcess
                const catColor = categoryColors[app.category] || categoryColors.Other
                const limitSeconds = app.limitMinutes ? app.limitMinutes * 60 : 0
                const dailySeconds = dailyUsageByProcess.get(normalizedProcess) || 0
                const limitPercent = limitSeconds ? Math.min(100, Math.round((dailySeconds / limitSeconds) * 100)) : 0
                const rawLimitPercent = limitSeconds ? Math.round((dailySeconds / limitSeconds) * 100) : 0
                const limitState = rawLimitPercent >= 100 ? 'over' : rawLimitPercent >= 80 ? 'warn' : 'ok'
                const sharePercent = topApp?.seconds ? Math.max(2, (app.seconds / topApp.seconds) * 100) : 0

                return (
                  <div key={`${app.processName}-${app.category}`} className={`wellbeing-app-item${isExpanded ? ' is-expanded' : ''}`}>
                    <button
                      type="button"
                      className="wellbeing-app-row-btn"
                      aria-expanded={isExpanded}
                      onClick={() => toggleEditApp(app)}
                      title={app.windowTitle && app.windowTitle !== app.appName ? `${app.appName} — ${app.windowTitle}` : (app.appName || app.processName)}
                    >
                      <span className="wellbeing-app-row-head">
                        <span className="wellbeing-app-identity">
                          <em className="wellbeing-app-dot" style={{ backgroundColor: catColor }} />
                          <strong>{app.appName || app.processName}</strong>
                          <small className="wellbeing-app-category-tag">{app.category}</small>
                        </span>
                        <small className="wellbeing-app-duration">{formatDuration(app.seconds)}</small>
                      </span>
                      <i className="wellbeing-app-share-track">
                        <b style={{ width: `${sharePercent}%`, backgroundColor: catColor }} />
                      </i>
                      {limitSeconds > 0 && (
                        <div className={`wellbeing-limit-bar ${limitState}`}>
                          <span className="wellbeing-limit-label">
                            {view === 'Today' ? 'Daily limit' : 'Today vs limit'}: {formatDuration(dailySeconds)} / {formatLimitMinutes(app.limitMinutes)}
                            {limitState === 'over' && ' · Over limit'}
                            {limitState === 'warn' && ' · Near limit'}
                          </span>
                          <i className="wellbeing-limit-track">
                            <b style={{ width: `${limitPercent}%` }} />
                          </i>
                        </div>
                      )}
                    </button>

                    {isExpanded && (
                      <div className="wellbeing-app-editor">
                        <div className="wellbeing-app-editor-meta">
                          <span>Process: <code>{app.processName}</code></span>
                          {app.windowTitle && app.windowTitle !== app.appName && (
                            <span title={app.windowTitle}>Last title: {app.windowTitle}</span>
                          )}
                        </div>
                        <div className="wellbeing-editor-group">
                          <label>Category</label>
                          <div className="wellbeing-category-pills">
                            {categories.map(category => (
                              <button
                                type="button"
                                key={category}
                                disabled={savingApp}
                                className={app.category === category ? 'active' : ''}
                                style={app.category === category ? { borderColor: categoryColors[category], color: categoryColors[category] } : undefined}
                                onClick={() => handleCategoryChange(app, category)}
                              >
                                <i style={{ backgroundColor: categoryColors[category] }} />
                                {category}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="wellbeing-editor-group">
                          <label htmlFor={`limit-${normalizedProcess}`}>Daily time limit (minutes)</label>
                          <div className="wellbeing-limit-controls">
                            <input
                              id={`limit-${normalizedProcess}`}
                              type="number"
                              min="1"
                              max="1440"
                              placeholder="No limit"
                              value={limitDraft}
                              onChange={event => setLimitDraft(event.target.value)}
                            />
                            <button type="button" className="wellbeing-save-limit-btn" disabled={savingApp} onClick={() => handleLimitSave(app, limitDraft)}>
                              Save
                            </button>
                            <div className="wellbeing-limit-presets">
                              {limitPresets.map(preset => (
                                <button type="button" key={preset.minutes} disabled={savingApp} onClick={() => handleLimitSave(app, preset.minutes)}>
                                  {preset.label}
                                </button>
                              ))}
                              {app.limitMinutes && (
                                <button type="button" className="is-clear" disabled={savingApp} onClick={() => handleLimitSave(app, null)}>
                                  Clear
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                        {saveFeedback && <p className="wellbeing-editor-feedback">{saveFeedback}</p>}
                      </div>
                    )}
                  </div>
                )
              })}
              {!appsList.length && <p className="premium-empty-text">No application activity recorded for this period.</p>}
            </div>
          </section>
        </section>

        <aside className="wellbeing-side-panel">
          <section>
            <header><span>Usage breakdown</span></header>
            <div className="wellbeing-category-list">
              {categories.map(category => {
                const seconds = categoryBreakdown.find(row => row.category === category)?.seconds || 0
                const share = totalSeconds ? Math.round((seconds / totalSeconds) * 100) : 0
                return (
                  <div key={category}>
                    <i style={{ backgroundColor: categoryColors[category] }} />
                    <span>{category}</span>
                    <strong>{totalSeconds ? `${formatDuration(seconds)} (${share}%)` : 'No data'}</strong>
                  </div>
                )
              })}
            </div>
          </section>

          <section>
            <header><span>History</span></header>
            <div className="wellbeing-history-dates">
              {history.map(row => (
                <button type="button" key={row.dateKey} className={row.dateKey === selectedKey ? 'active' : ''} onClick={() => setSelectedKey(row.dateKey)}>
                  <span>{row.dateKey}</span>
                  <strong>{formatDuration(row.totalSeconds)}</strong>
                  <small className={row.status}>
                    {row.productivityScore ?? 0}% productive · {row.status}
                  </small>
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
