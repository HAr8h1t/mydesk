import { useEffect, useMemo, useRef, useState } from 'react'
import MomentumHeatmap from '../../components/MomentumHeatmap.jsx'

const quotes = [
  'Work in silence. Let success make the noise.',
  'Discipline beats motivation.',
  'Small steps. Big results.',
  'Focus on progress, not perfection.',
  'Your future is created by what you do today.',
  'Stay consistent. Trust the process.',
  'Make yourself proud.',
  'A little progress each day adds up.',
]
const customQuotesKey = 'mydesk-custom-quotes'

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function formatDuration(seconds) {
  const safeSeconds = Math.max(0, Number(seconds) || 0)
  const minutes = Math.floor(safeSeconds / 60)
  if (!minutes) return '0m'
  const hours = Math.floor(minutes / 60)
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`
}

function taskCompleted(task, today) {
  return task.status === 'completed'
    || task.done
    || Boolean(task.completedAt && dateKey(new Date(task.completedAt)) === today)
}

export default function StudioDashboard({
  tasks,
  notes,
  events,
  activeFocus,
  focusRevision = 0,
  wellbeingSummary,
  focusSecondsToday,
  wellbeingError,
  Icon,
  onNavigate,
  onToggleTask,
  onStartFocus,
  onFinishFocus,
  userProfile,
  onOpenTimelineDate,
}) {
  const [now, setNow] = useState(() => new Date())
  const [focusPreset, setFocusPreset] = useState(25)
  const [selectedTaskId, setSelectedTaskId] = useState('')
  const [quoteOffset, setQuoteOffset] = useState(0)
  const [customQuotes, setCustomQuotes] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(customQuotesKey) || '[]')
      return Array.isArray(saved) ? saved.filter(quote => typeof quote === 'string' && quote.trim()) : []
    } catch (error) {
      console.error('Unable to load personal dashboard quotes.', error)
      return []
    }
  })
  const [quoteEditorOpen, setQuoteEditorOpen] = useState(false)
  const [quoteDraft, setQuoteDraft] = useState('')
  const [quoteSaveError, setQuoteSaveError] = useState('')
  const [completingTaskIds, setCompletingTaskIds] = useState([])
  const completeTimersRef = useRef(new Map())

  useEffect(() => {
    const timers = completeTimersRef.current
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer)
      timers.clear()
    }
  }, [])

  function handleAnimatedToggleTask(taskId) {
    if (completeTimersRef.current.has(taskId)) return
    setCompletingTaskIds(current => [...current, taskId])
    const timer = window.setTimeout(() => {
      completeTimersRef.current.delete(taskId)
      onToggleTask(taskId)
      setCompletingTaskIds(current => current.filter(id => id !== taskId))
    }, 260)
    completeTimersRef.current.set(taskId, timer)
  }

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const today = dateKey(now)
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening'
  const dateLabel = new Intl.DateTimeFormat('en', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(now)

  const todayTasks = useMemo(() => tasks.filter(task => (
    task.startDate === today
    || task.dueDate === today
    || (task.completedAt && dateKey(new Date(task.completedAt)) === today)
  )), [tasks, today])
  const completedTasks = todayTasks.filter(task => taskCompleted(task, today)).length
  const completionPercent = todayTasks.length
    ? Math.round(completedTasks / todayTasks.length * 100)
    : 0

  const priorities = tasks
    .filter(task => !taskCompleted(task, today) && (
      task.mustWin
      || task.startDate === today
      || task.dueDate === today
    ))
    .sort((left, right) => {
      const rank = { Urgent: 0, High: 1, Medium: 2, Low: 3 }
      return (rank[left.priority] ?? 2) - (rank[right.priority] ?? 2)
    })
    .slice(0, 5)

  const recentActivities = useMemo(() => {
    const items = []
    for (const task of tasks) {
      const history = Array.isArray(task.history) ? task.history : []
      for (const entry of history) {
        if (!entry?.at || entry.action === 'Task created') continue
        const meaningful = entry.action?.toLowerCase().includes('complete')
          || entry.action?.toLowerCase().includes('reopen')
          || entry.action?.toLowerCase().includes('changed')
        if (meaningful) items.push({
          id: `task-history-${entry.id || entry.at}`,
          at: entry.at,
          title: entry.action === 'Task completed' ? `Completed “${task.title}”` : task.title,
          detail: entry.action || 'Task updated',
          kind: 'task',
        })
      }
      if (task.completedAt) items.push({
        id: `task-completed-${task.id}`,
        at: task.completedAt,
        title: `Completed “${task.title}”`,
        detail: 'Task',
        kind: 'task',
      })
    }
    for (const event of events) {
      if (event.date === today) items.push({
        id: `event-${event.id}`,
        at: `${event.date}T${event.startTime || '09:00'}:00`,
        title: event.title,
        detail: event.startTime ? `Event at ${event.startTime}` : 'All-day event',
        kind: 'event',
      })
    }
    for (const note of notes) {
      if (note.updatedAt || note.createdAt) items.push({
        id: `note-${note.id}`,
        at: note.updatedAt || note.createdAt,
        title: note.title || 'Untitled note',
        detail: 'Note',
        kind: 'note',
      })
    }
    return items
      .sort((left, right) => Date.parse(right.at) - Date.parse(left.at))
      .filter((item, index, collection) => collection.findIndex(candidate => (
        candidate.title === item.title && candidate.detail === item.detail
      )) === index)
      .slice(0, 5)
  }, [tasks, events, notes, today])

  const screenSeconds = wellbeingSummary?.totalSeconds || 0
  const topApp = [...(wellbeingSummary?.apps || [])].sort((left, right) => right.seconds - left.seconds)[0]
  const productiveSeconds = (wellbeingSummary?.byCategory || [])
    .filter(item => item.category === 'Productive' || item.category === 'Deep Work')
    .reduce((total, item) => total + item.seconds, 0)
  const totalSwitches = wellbeingSummary?.totalSwitches
  const remaining = activeFocus
    ? activeFocus.pausedAt
      ? activeFocus.pausedRemainingSeconds
      : Math.max(0, Math.ceil((Date.parse(activeFocus.plannedEndAt) - now.getTime()) / 1000))
    : focusPreset * 60
  const focusProgress = activeFocus
    ? Math.max(0, Math.min(100, (1 - remaining / (activeFocus.targetMinutes * 60)) * 100))
    : 0
  const openTaskCount = tasks.filter(task => !taskCompleted(task, today)).length
  const dayNumber = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const daySeed = dayNumber.split('-').reduce((total, part) => total + Number(part), 0)
  const allQuotes = [...quotes, ...customQuotes]
  const quoteIndex = (daySeed + quoteOffset) % allQuotes.length
  const selectedTask = tasks.find(task => task.id === selectedTaskId)

  function formatActivityTime(value) {
    const date = new Date(value)
    return Number.isFinite(date.getTime())
      ? new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(date)
      : ''
  }

  const firstName = userProfile?.name?.trim()?.split(/\s+/)[0] || ''
  const isBirthday = Boolean(userProfile?.birthday && userProfile.birthday.slice(5) === today.slice(5))

  return (
    <div className="premium-dashboard">
      <header className="premium-dashboard-header">
        <div>
          <p className="premium-eyebrow">MYDESK</p>
          <h1>{isBirthday ? `Happy birthday${firstName ? `, ${firstName}` : ''}` : `${greeting}${firstName ? `, ${firstName}` : ''}`}<span>.</span></h1>
          <p className="premium-subtitle">{dateLabel} · {openTaskCount
            ? `${openTaskCount} ${openTaskCount === 1 ? 'task' : 'tasks'} left today`
            : 'Your day is clear'}</p>
        </div>
        <div className="premium-header-summary" aria-label="Today's summary">
          <span><strong>{completedTasks}/{todayTasks.length}</strong> tasks done</span>
          <i />
          <span><strong>{formatDuration(focusSecondsToday)}</strong> focused</span>
        </div>
      </header>

      <section className="premium-quote" aria-label="Daily inspiration">
        <div className="premium-quote-mark" aria-hidden="true">
          <Icon name="spark" size={18} />
        </div>
        <blockquote>
          <span>DAILY INSPIRATION</span>
          <p>{allQuotes[quoteIndex]}</p>
        </blockquote>
        <div className="premium-quote-actions">
          <button type="button" onClick={() => setQuoteEditorOpen(true)} aria-label="Add your own quote" title="Add your own quote">
            <Icon name="plus" size={16} />
          </button>
          <button type="button" onClick={() => setQuoteOffset(current => (current + 1) % allQuotes.length)} aria-label="Show another quote" title="Next quote">
            <Icon name="arrow" size={16} />
          </button>
        </div>
      </section>

      {quoteEditorOpen && (
        <div className="premium-quote-editor-backdrop" role="presentation" onClick={event => {
          if (event.target === event.currentTarget) setQuoteEditorOpen(false)
        }}>
          <form className="premium-quote-editor" role="dialog" aria-modal="true" aria-labelledby="quote-editor-title" onSubmit={event => {
            event.preventDefault()
            const quote = quoteDraft.trim()
            if (!quote) return
            if (allQuotes.some(existing => existing.trim().toLocaleLowerCase() === quote.toLocaleLowerCase())) {
              setQuoteSaveError('That quote is already in your collection.')
              return
            }
            const nextQuotes = [...customQuotes, quote]
            try {
              localStorage.setItem(customQuotesKey, JSON.stringify(nextQuotes))
            } catch (error) {
              console.error('Personal dashboard quotes could not be saved.', error)
              setQuoteSaveError('Unable to save this quote on this device.')
              return
            }
            const nextQuoteCount = quotes.length + nextQuotes.length
            setCustomQuotes(nextQuotes)
            setQuoteOffset((nextQuoteCount - 1 - (daySeed % nextQuoteCount) + nextQuoteCount) % nextQuoteCount)
            setQuoteSaveError('')
            setQuoteDraft('')
            setQuoteEditorOpen(false)
          }}>
            <header>
              <div><p className="premium-eyebrow">MAKE IT YOURS</p><h2 id="quote-editor-title">Add a personal quote</h2></div>
              <button type="button" aria-label="Close quote editor" onClick={() => setQuoteEditorOpen(false)}>×</button>
            </header>
            <textarea autoFocus maxLength={240} value={quoteDraft} onChange={event => setQuoteDraft(event.target.value)} placeholder="Write something you want to remember…" />
            {quoteSaveError && <p className="premium-quote-error" role="alert">{quoteSaveError}</p>}
            <footer><span>{quoteDraft.length}/240</span><button type="submit" disabled={!quoteDraft.trim()}>Add quote</button></footer>
          </form>
        </div>
      )}

      <div className="premium-dashboard-grid">
        <div className="premium-primary-column">
          <section className="premium-productivity" aria-labelledby="productivity-title">
            <header className="premium-section-heading">
              <div>
                <p className="premium-eyebrow">TODAY</p>
                <h2 id="productivity-title">Your progress</h2>
              </div>
              <strong className="premium-progress-percent">{completionPercent}%</strong>
            </header>
            <div className="premium-progress-track" aria-label={`${completionPercent}% of today's tasks complete`}>
              <i style={{ width: `${completionPercent}%` }} />
            </div>
            <div className="premium-productivity-metrics">
              <div>
                <span>Tasks</span>
                <strong>{completedTasks} <small>/ {todayTasks.length}</small></strong>
              </div>
              <div>
                <span>Focus time</span>
                <strong>{formatDuration(focusSecondsToday)}</strong>
              </div>
            </div>
          </section>

          <section className="premium-priorities" aria-labelledby="priorities-title">
            <header className="premium-section-heading">
              <div>
                <p className="premium-eyebrow">IMPORTANT</p>
                <h2 id="priorities-title">Today’s priorities</h2>
              </div>
              <button type="button" onClick={() => onNavigate('Tasks')}>View all <Icon name="arrow" size={14} /></button>
            </header>
            {priorities.length ? (
              <div className="premium-priority-list">
                {priorities.map(task => {
                  const isCompleting = completingTaskIds.includes(task.id)
                  const isChecked = isCompleting || taskCompleted(task, today)
                  return (
                    <article key={task.id} className={isCompleting ? 'is-completing' : undefined}>
                      <button
                        type="button"
                        className={`premium-task-check ${isChecked ? 'checked' : ''}`}
                        aria-label={`${taskCompleted(task, today) ? 'Reopen' : 'Complete'} ${task.title}`}
                        onClick={() => handleAnimatedToggleTask(task.id)}
                      />
                      <div>
                        <strong>{task.title}</strong>
                        <span>{task.priority || 'Medium'} priority</span>
                      </div>
                      {task.mustWin && <b aria-label="Must-win task">Must-win</b>}
                    </article>
                  )
                })}
              </div>
            ) : (
              <div className="premium-empty">
                <Icon name="check" size={20} />
                <div><strong>No priorities waiting</strong><span>Add a task or pin it to Today.</span></div>
              </div>
            )}
          </section>

          <section className="premium-recent" aria-labelledby="recent-title">
            <header className="premium-section-heading">
              <div>
                <p className="premium-eyebrow">ACTIVITY</p>
                <h2 id="recent-title">Recent activity</h2>
              </div>
            </header>
            {recentActivities.length ? (
              <div className="premium-activity-list">
                {recentActivities.map(item => (
                  <article key={item.id}>
                    <span className={`premium-activity-icon premium-activity-${item.kind}`}>
                      <Icon name={item.kind === 'note' ? 'note' : item.kind === 'event' ? 'calendar' : 'check'} size={15} />
                    </span>
                    <div><strong>{item.title}</strong><span>{item.detail}</span></div>
                    <time>{formatActivityTime(item.at)}</time>
                  </article>
                ))}
              </div>
            ) : (
              <p className="premium-empty-text">Completed tasks, events and edited notes will appear here.</p>
            )}
          </section>
        </div>

        <aside className="premium-secondary-column">
          <section className="premium-wellbeing" aria-labelledby="wellbeing-title">
            <header className="premium-section-heading">
              <div>
                <p className="premium-eyebrow">DIGITAL WELLBEING</p>
                <h2 id="wellbeing-title">Screen time</h2>
              </div>
              <button type="button" onClick={() => onNavigate('Digital Wellbeing')}>View details <Icon name="arrow" size={14} /></button>
            </header>
            {wellbeingError ? (
              <p className="premium-error" role="alert">{wellbeingError}</p>
            ) : !wellbeingSummary && window.mydesk?.wellbeing ? (
              <div className="wellbeing-card-skeleton" aria-label="Loading screen time">
                <div className="skeleton-shimmer skeleton-line-lg" />
                <div className="skeleton-shimmer skeleton-line-bar" />
                <div className="skeleton-shimmer skeleton-line-sm" />
              </div>
            ) : (
              <>
                <div className="premium-screen-total">
                  <strong>{screenSeconds ? formatDuration(screenSeconds) : 'No data yet'}</strong>
                  <span>{screenSeconds ? 'tracked today' : 'Tracking is waiting for activity'}</span>
                </div>
                {screenSeconds > 0 && (
                  <div className="premium-usage-breakdown" aria-label="Screen time breakdown">
                    {[
                      ['Productive', '#5e9b76'],
                      ['Browsing', '#5f83b8'],
                      ['Communication', '#a8749c'],
                      ['Entertainment', '#dc825d'],
                      ['Other', '#989c94'],
                    ].map(([category, color]) => {
                      const seconds = (wellbeingSummary?.byCategory || [])
                        .filter(item => item.category === category || (category === 'Productive' && item.category === 'Deep Work'))
                        .reduce((total, item) => total + item.seconds, 0)
                      return (
                        <i key={category} title={`${category}: ${formatDuration(seconds)}`} style={{
                          width: `${Math.max(0, seconds / screenSeconds * 100)}%`,
                          backgroundColor: color,
                        }} />
                      )
                    })}
                  </div>
                )}
                <div className="premium-wellbeing-metrics">
                  <div className="premium-most-used">
                    <span>Most used</span>
                    <strong title={topApp?.appName || topApp?.processName || ''}>
                      <span>{topApp?.appName || topApp?.processName || 'No app yet'}</span>
                      {topApp && <small>{formatDuration(topApp.seconds)}</small>}
                    </strong>
                  </div>
                  <div><span>Productive</span><strong>{formatDuration(productiveSeconds)}</strong></div>
                  <div><span>Switches</span><strong>{typeof totalSwitches === 'number' ? totalSwitches : 'Unavailable'}</strong></div>
                </div>
              </>
            )}
          </section>

          <section className="premium-focus" aria-labelledby="focus-title">
            <header className="premium-section-heading">
              <div>
                <p className="premium-eyebrow">FOCUS</p>
                <h2 id="focus-title">{activeFocus ? activeFocus.pausedAt ? 'Session paused' : 'Session in progress' : 'Make time for deep work'}</h2>
              </div>
              <button type="button" onClick={() => onNavigate('Focus')}>Open focus <Icon name="arrow" size={14} /></button>
            </header>
            {activeFocus ? (
              <div className="premium-focus-active">
                <div className="premium-focus-ring" style={{ '--focus-progress': `${focusProgress}%` }}>
                  <strong>{String(Math.floor(remaining / 60)).padStart(2, '0')}:{String(remaining % 60).padStart(2, '0')}</strong>
                </div>
                <div>
                  <span>{activeFocus.taskTitle || 'Focus session'}</span>
                  <button type="button" onClick={() => onFinishFocus(false)}>Finish session</button>
                </div>
              </div>
            ) : (
              <>
                <label className="premium-focus-task">
                  <span>Focus on</span>
                  <select value={selectedTaskId} onChange={event => setSelectedTaskId(event.target.value)}>
                    <option value="">Choose a task</option>
                    {tasks.filter(task => !taskCompleted(task, today)).map(task => (
                      <option value={task.id} key={task.id}>{task.title}</option>
                    ))}
                  </select>
                </label>
                <div className="premium-focus-controls">
                  <div className="premium-duration-options" aria-label="Focus duration">
                    {[25, 50, 90].map(duration => (
                      <button type="button" key={duration} className={focusPreset === duration ? 'selected' : ''} onClick={() => setFocusPreset(duration)}>
                        {duration}m
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="premium-focus-start"
                    onClick={() => onStartFocus({
                      id: crypto.randomUUID(),
                      mode: 'focus',
                      targetMinutes: focusPreset,
                      taskId: selectedTask?.id || '',
                      taskTitle: selectedTask?.title || '',
                      category: selectedTask?.category || 'Deep Work',
                    })}
                  >
                    Start focus
                  </button>
                </div>
              </>
            )}
          </section>
        </aside>
      </div>

      <MomentumHeatmap
        tasks={tasks}
        wellbeingSummary={wellbeingSummary}
        focusSecondsToday={focusSecondsToday}
        focusRevision={focusRevision}
        onSelectDate={date => onOpenTimelineDate?.(date)}
      />
    </div>
  )
}
