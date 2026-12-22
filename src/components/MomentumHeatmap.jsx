import { useEffect, useMemo, useRef, useState } from 'react'

const DAYS_COUNT = 90
const LEVEL_LABELS = [
  'No activity',
  'Light momentum',
  'Steady momentum',
  'Strong momentum',
  'Peak momentum',
]

function toDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function parseLocalDate(key) {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function addDays(date, amount) {
  const next = new Date(date)
  next.setDate(next.getDate() + amount)
  return next
}

function formatDurationMinutes(minutes) {
  const safe = Math.max(0, Math.round(Number(minutes) || 0))
  if (!safe) return '0m'
  const hours = Math.floor(safe / 60)
  const rest = safe % 60
  if (!hours) return `${rest}m`
  return rest ? `${hours}h ${rest}m` : `${hours}h`
}

function formatDurationSeconds(seconds) {
  const safe = Math.max(0, Number(seconds) || 0)
  if (!safe) return '0m'
  const minutes = Math.floor(safe / 60)
  if (!minutes) return `${Math.round(safe)}s`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return hours ? `${hours}h ${rest}m` : `${minutes}m`
}

function computeLevel(completedTasks, focusMinutes, screenSeconds, productivityScore) {
  const taskPoints = Math.min(4, completedTasks)
  const focusPoints = Math.min(4, Math.floor(focusMinutes / 25))
  let wellbeingBonus = 0
  if (screenSeconds >= 1800) {
    if (productivityScore >= 75) wellbeingBonus = 2
    else if (productivityScore >= 55) wellbeingBonus = 1
  }
  const score = taskPoints + focusPoints + wellbeingBonus
  if (score <= 0) return { score: 0, level: 0 }
  if (score <= 2) return { score, level: 1 }
  if (score <= 4) return { score, level: 2 }
  if (score <= 6) return { score, level: 3 }
  return { score, level: 4 }
}

export default function MomentumHeatmap({
  tasks = [],
  wellbeingSummary = null,
  focusSecondsToday = 0,
  focusRevision = 0,
  onSelectDate,
}) {
  const [today] = useState(() => toDateKey(new Date()))
  const [focusHistory, setFocusHistory] = useState([])
  const [wellbeingByDay, setWellbeingByDay] = useState({})
  const [loading, setLoading] = useState(() => Boolean(window.mydesk?.focus?.history || window.mydesk?.wellbeing?.getRange))
  const [hovered, setHovered] = useState(null)
  const gridWrapRef = useRef(null)

  const rangeBounds = useMemo(() => {
    const endDate = parseLocalDate(today)
    const startDate = addDays(endDate, -(DAYS_COUNT - 1))
    return {
      startDate,
      endDate,
      startKey: toDateKey(startDate),
      endKey: today,
    }
  }, [today])

  useEffect(() => {
    const focusApi = window.mydesk?.focus
    const wellbeingApi = window.mydesk?.wellbeing
    if (!focusApi?.history && !wellbeingApi?.getRange) {
      return undefined
    }
    let active = true
    const startIso = rangeBounds.startDate.toISOString()
    const endIso = addDays(rangeBounds.endDate, 1).toISOString()

    Promise.all([
      focusApi?.history ? focusApi.history(startIso, endIso).catch(() => []) : Promise.resolve([]),
      wellbeingApi?.getRange ? wellbeingApi.getRange(rangeBounds.startKey, rangeBounds.endKey).catch(() => null) : Promise.resolve(null),
    ]).then(([sessions, range]) => {
      if (!active) return
      setFocusHistory(Array.isArray(sessions) ? sessions : [])
      setWellbeingByDay(range?.byDayMap || {})
      setLoading(false)
    })

    return () => { active = false }
  }, [rangeBounds, focusRevision])

  const { weeks, monthLabels, stats } = useMemo(() => {
    const tasksByDay = new Map()
    for (const task of tasks) {
      if (!task?.completedAt) continue
      const completedDate = new Date(task.completedAt)
      if (!Number.isFinite(completedDate.getTime())) continue
      const key = toDateKey(completedDate)
      tasksByDay.set(key, (tasksByDay.get(key) || 0) + 1)
    }

    const focusByDay = new Map()
    for (const session of focusHistory) {
      const stamp = session?.endedAt || session?.completedAt || session?.startedAt
      if (!stamp) continue
      const sessionDate = new Date(stamp)
      if (!Number.isFinite(sessionDate.getTime())) continue
      const key = toDateKey(sessionDate)
      const seconds = Number(session?.durationSeconds) || 0
      if (seconds > 0) {
        focusByDay.set(key, (focusByDay.get(key) || 0) + seconds / 60)
      }
    }

    const days = []
    for (let index = 0; index < DAYS_COUNT; index += 1) {
      const current = addDays(rangeBounds.startDate, index)
      const key = toDateKey(current)
      const completedTasks = tasksByDay.get(key) || 0
      const historyFocusMinutes = focusByDay.get(key) || 0
      const focusMinutes = key === today
        ? Math.max(historyFocusMinutes, (Number(focusSecondsToday) || 0) / 60)
        : historyFocusMinutes

      const dayWellbeing = wellbeingByDay[key]
      const screenSeconds = key === today
        ? Math.max(dayWellbeing?.totalSeconds || 0, wellbeingSummary?.totalSeconds || 0)
        : (dayWellbeing?.totalSeconds || 0)
      const productivityScore = key === today && wellbeingSummary?.totalSeconds
        ? (wellbeingSummary.productivityScore ?? dayWellbeing?.productivityScore ?? 0)
        : (dayWellbeing?.productivityScore ?? 0)

      const { score, level } = computeLevel(completedTasks, focusMinutes, screenSeconds, productivityScore)
      days.push({
        key,
        date: current,
        dayOfWeek: current.getDay(),
        completedTasks,
        focusMinutes: Math.round(focusMinutes),
        screenSeconds,
        productivityScore,
        score,
        level,
      })
    }

    const leadingPadding = days[0]?.dayOfWeek || 0
    const padded = [
      ...Array.from({ length: leadingPadding }, (_, idx) => ({ empty: true, key: `pad-${idx}` })),
      ...days,
    ]
    const weekColumns = []
    for (let i = 0; i < padded.length; i += 7) {
      weekColumns.push(padded.slice(i, i + 7))
    }

    const labels = []
    let lastMonth = -1
    weekColumns.forEach((col, weekIndex) => {
      const firstReal = col.find(cell => !cell.empty)
      if (!firstReal) return
      const month = firstReal.date.getMonth()
      if (month !== lastMonth) {
        labels.push({
          weekIndex,
          label: new Intl.DateTimeFormat('en', { month: 'short' }).format(firstReal.date),
        })
        lastMonth = month
      }
    })

    let activeDays = 0
    let totalTasks = 0
    let totalFocusMinutes = 0
    for (const day of days) {
      if (day.level > 0) activeDays += 1
      totalTasks += day.completedTasks
      totalFocusMinutes += day.focusMinutes
    }

    let streak = 0
    for (let i = days.length - 1; i >= 0; i -= 1) {
      if (days[i].level > 0) streak += 1
      else if (i === days.length - 1) continue
      else break
    }

    return {
      weeks: weekColumns,
      monthLabels: labels,
      stats: { activeDays, streak, totalTasks, totalFocusMinutes },
    }
  }, [tasks, focusHistory, wellbeingByDay, wellbeingSummary, focusSecondsToday, rangeBounds, today])

  function handleCellHover(event, cell) {
    if (cell.empty) return
    const containerRect = gridWrapRef.current?.getBoundingClientRect()
    const cellRect = event.currentTarget.getBoundingClientRect()
    if (!containerRect) return
    const centerX = cellRect.left - containerRect.left + cellRect.width / 2
    const topY = cellRect.top - containerRect.top
    setHovered({
      cell,
      x: Math.max(96, Math.min(containerRect.width - 96, centerX)),
      y: topY,
    })
  }

  return (
    <section className="momentum-card" aria-labelledby="momentum-title">
      <header className="momentum-header">
        <div>
          <p className="premium-eyebrow">90-DAY MOMENTUM</p>
          <h2 id="momentum-title">Productivity Momentum</h2>
        </div>
        <div className="momentum-stats" aria-label="90-day summary">
          <span><strong>{stats.activeDays}</strong> active days</span>
          <i aria-hidden="true" />
          <span><strong>{stats.streak}</strong> day streak</span>
          <i aria-hidden="true" />
          <span><strong>{stats.totalTasks}</strong> tasks</span>
          <i aria-hidden="true" />
          <span><strong>{formatDurationMinutes(stats.totalFocusMinutes)}</strong> focused</span>
        </div>
      </header>

      {loading ? (
        <div className="momentum-skeleton" aria-label="Loading 90-day momentum">
          <div className="momentum-skeleton-bar" />
          <div className="momentum-skeleton-grid">
            {Array.from({ length: 14 }, (_, idx) => (
              <div key={idx} className="momentum-skeleton-col">
                {Array.from({ length: 7 }, (_, r) => <i key={r} className="skeleton-shimmer" />)}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div
          ref={gridWrapRef}
          className="momentum-grid-wrap"
          onMouseLeave={() => setHovered(null)}
        >
          <div className="momentum-months" style={{ '--momentum-weeks': weeks.length }} aria-hidden="true">
            {weeks.map((_, idx) => {
              const found = monthLabels.find(item => item.weekIndex === idx)
              return <span key={idx}>{found ? found.label : ''}</span>
            })}
          </div>

          <div className="momentum-body">
            <div className="momentum-weekdays" aria-hidden="true">
              <span></span>
              <span>Mon</span>
              <span></span>
              <span>Wed</span>
              <span></span>
              <span>Fri</span>
              <span></span>
            </div>

            <div
              className="momentum-weeks"
              style={{ '--momentum-weeks': weeks.length }}
              role="grid"
              aria-label="90-day productivity heatmap"
            >
              {weeks.map((week, weekIdx) => (
                <div key={weekIdx} className="momentum-week-col" role="row">
                  {week.map(cell => {
                    if (cell.empty) {
                      return <span key={cell.key} className="momentum-cell-spacer" aria-hidden="true" />
                    }
                    const isToday = cell.key === today
                    const labelDate = new Intl.DateTimeFormat('en', {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    }).format(cell.date)
                    const ariaText = `${labelDate}: ${cell.completedTasks} tasks completed, ${formatDurationMinutes(cell.focusMinutes)} focused, ${cell.screenSeconds ? formatDurationSeconds(cell.screenSeconds) : 'no'} screen time`
                    return (
                      <button
                        key={cell.key}
                        type="button"
                        role="gridcell"
                        className={`momentum-cell level-${cell.level}${isToday ? ' is-today' : ''}`}
                        aria-label={ariaText}
                        onMouseEnter={event => handleCellHover(event, cell)}
                        onFocus={event => handleCellHover(event, cell)}
                        onBlur={() => setHovered(null)}
                        onClick={() => onSelectDate?.(cell.key)}
                      />
                    )
                  })}
                </div>
              ))}
            </div>
          </div>

          {hovered && (
            <div
              className="momentum-tooltip"
              role="tooltip"
              style={{ left: `${hovered.x}px`, top: `${hovered.y}px` }}
            >
              <strong>
                {new Intl.DateTimeFormat('en', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                }).format(hovered.cell.date)}
              </strong>
              <span className="momentum-tooltip-level">{LEVEL_LABELS[hovered.cell.level]}</span>
              <dl>
                <div><dt>Tasks</dt><dd>{hovered.cell.completedTasks} completed</dd></div>
                <div><dt>Focus</dt><dd>{formatDurationMinutes(hovered.cell.focusMinutes)}</dd></div>
                <div>
                  <dt>Screen</dt>
                  <dd>
                    {hovered.cell.screenSeconds
                      ? `${formatDurationSeconds(hovered.cell.screenSeconds)} (${hovered.cell.productivityScore}% prod)`
                      : 'No data'}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      )}

      <footer className="momentum-footer">
        <span className="momentum-caption">
          Combines completed tasks, focus minutes, and low-distraction screen time.
        </span>
        <div className="momentum-legend" aria-label="Intensity scale">
          <span>Less</span>
          {[0, 1, 2, 3, 4].map(level => (
            <i key={level} className={`momentum-cell level-${level}`} aria-hidden="true" />
          ))}
          <span>More</span>
        </div>
      </footer>
    </section>
  )
}
