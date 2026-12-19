import { useEffect, useMemo, useRef, useState } from 'react'

const trackedCategories = ['Deep Work', 'Browsing', 'Communication', 'Other']
const wellbeingColors = {
  'Deep Work': '#69a77a',
  Browsing: '#718abf',
  Communication: '#bc83ae',
  Other: '#9a9d97',
}
const firstHour = 6
const lastHour = 23
const hourHeight = 72

function localDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function localTimeKey(value) {
  const date = value instanceof Date ? value : new Date(value)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function timeToMinutes(value) {
  const [hours, minutes] = (value || '00:00').split(':').map(Number)
  return hours * 60 + minutes
}

function minutesToTime(value) {
  const normalized = Math.max(0, Math.min(1439, value))
  return `${String(Math.floor(normalized / 60)).padStart(2, '0')}:${String(normalized % 60).padStart(2, '0')}`
}

function formatTime(value) {
  if (!value) return 'All day'
  const [hours, minutes] = value.split(':').map(Number)
  return new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit', hourCycle: 'h12' })
    .format(new Date(2000, 0, 1, hours, minutes))
}

function formatDuration(seconds) {
  const minutes = Math.floor(Math.max(0, seconds) / 60)
  const hours = Math.floor(minutes / 60)
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`
}

function occursOnDate(event, key) {
  if (event.date === key) return true
  if (!event.repeat || event.repeat === 'none' || event.date > key) return false
  const start = new Date(`${event.date}T00:00:00`)
  const target = new Date(`${key}T00:00:00`)
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(target.getTime())) return false
  if (event.repeat === 'daily') return true
  if (event.repeat === 'weekly') return start.getDay() === target.getDay()
  if (event.repeat === 'monthly') return start.getDate() === target.getDate()
  return false
}

function taskCompleted(task, today) {
  return task.status === 'completed' || task.done || Boolean(task.completedAt && localDateKey(new Date(task.completedAt)) === today)
}

function StudioDashboard({
  tasks, notes, events, reminders, alarms, activeFocus, focusRevision,
  focusShieldEnabled, wellbeingSummary, focusSecondsToday, wellbeingError,
  eventCategories, Icon, onNavigate, onToggleTask, onStartFocus, onFinishFocus,
  onSaveTask, onToggleMustWin, onSetFocusShield, onCompleteReminder,
  onSnoozeReminder, onOpenNote, onCreateNote, onSaveAlarm,
}) {
  const [now, setNow] = useState(() => new Date())
  const [focusPreset, setFocusPreset] = useState(25)
  const [selectedTaskId, setSelectedTaskId] = useState('')
  const [quickTask, setQuickTask] = useState('')
  const [selectedSlot, setSelectedSlot] = useState(null)
  const [slotTitle, setSlotTitle] = useState('')
  const [gridError, setGridError] = useState('')
  const [focusBlocks, setFocusBlocks] = useState([])
  const [showAllApps, setShowAllApps] = useState(false)
  const [categoryError, setCategoryError] = useState('')
  const [ritualMode, setRitualMode] = useState('')
  const [ritualStep, setRitualStep] = useState(0)
  const [ritualSelected, setRitualSelected] = useState([])
  const [ritualTimes, setRitualTimes] = useState({})
  const [wakeTime, setWakeTime] = useState('07:00')
  const [wakeLabel, setWakeLabel] = useState('Wake up')
  const gridScrollRef = useRef(null)
  const today = localDateKey(now)
  const tomorrow = localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))
  const yesterday = localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
  const currentMinute = now.getHours() * 60 + now.getMinutes()
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening'
  const openTasks = tasks.filter(task => !taskCompleted(task, today))
  const scheduledTasks = tasks.filter(task => task.startDate === today && task.startTime && !taskCompleted(task, today))
  const backlog = openTasks.filter(task => !(task.startDate === today && task.startTime))
  const todayOutcomes = tasks.filter(task => task.mustWin && (task.startDate === today || task.dueDate === today))
    .slice(0, 3)
  const nextAlarm = alarms.filter(alarm => alarm.enabled && Date.parse(alarm.nextAt) > now.getTime())
    .sort((left, right) => left.nextAt.localeCompare(right.nextAt))[0]
  const nextEvent = events.filter(event => occursOnDate(event, today) && event.startTime >= localTimeKey(now))
    .sort((left, right) => left.startTime.localeCompare(right.startTime))[0]
  const activeGoals = [...new Set(tasks.map(task => task.goal?.trim()).filter(Boolean))]
  const recentNotes = [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned)
    || Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt)).slice(0, 2)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const database = window.mydesk?.focus
    if (!database?.scheduled) return undefined
    let active = true
    database.scheduled().then(saved => {
      if (active) setFocusBlocks(saved)
    }).catch(error => {
      if (active) setGridError(`Scheduled focus blocks could not be loaded: ${error.message}`)
    })
    return () => { active = false }
  }, [focusRevision])

  useEffect(() => {
    const current = now.getHours() * 60 + now.getMinutes()
    if (current < firstHour * 60 || current > lastHour * 60) return
    if (gridScrollRef.current) {
      gridScrollRef.current.scrollTop = Math.max(0, ((current - firstHour * 60) / 60) * hourHeight - 190)
    }
  }, [])

  const dayItems = useMemo(() => {
    const eventItems = events.filter(event => occursOnDate(event, today)).map(event => ({
      id: `event-${event.id}`,
      kind: 'event',
      title: event.startTime ? event.title : `${event.title} · All day`,
      startTime: event.startTime || '06:00',
      duration: Math.max(15, timeToMinutes(event.endTime) - timeToMinutes(event.startTime) || 60),
      category: event.category,
    }))
    const taskItems = scheduledTasks.map(task => ({
      id: `task-${task.id}`,
      taskId: task.id,
      kind: 'task',
      title: task.title,
      startTime: task.startTime,
      duration: Math.max(15, Number(task.estimatedMinutes) || 30),
      category: task.category,
      task,
    }))
    const reminderItems = reminders.filter(reminder => reminder.status === 'active'
      && localDateKey(new Date(reminder.nextAt || reminder.scheduledAt)) === today).map(reminder => ({
      id: `reminder-${reminder.id}`,
      kind: 'reminder',
      title: reminder.title,
      startTime: localTimeKey(reminder.nextAt || reminder.scheduledAt),
      duration: 20,
      category: reminder.category,
      reminder,
    }))
    const alarmItems = alarms.filter(alarm => alarm.enabled && alarm.nextAt
      && localDateKey(new Date(alarm.nextAt)) === today).map(alarm => ({
      id: `alarm-${alarm.id}`,
      kind: 'alarm',
      title: alarm.label,
      startTime: localTimeKey(alarm.nextAt),
      duration: 20,
      category: 'Other',
    }))
    const blockItems = focusBlocks.filter(block => localDateKey(new Date(block.scheduledAt)) === today).map(block => ({
      id: `focus-${block.id}`,
      kind: 'focus',
      title: block.taskTitle || 'Focus block',
      startTime: localTimeKey(block.scheduledAt),
      duration: block.targetMinutes,
      category: 'Deep Work',
    }))
    return [...eventItems, ...taskItems, ...reminderItems, ...alarmItems, ...blockItems]
      .filter(item => timeToMinutes(item.startTime) >= firstHour * 60 && timeToMinutes(item.startTime) < (lastHour + 1) * 60)
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
  }, [alarms, events, focusBlocks, reminders, scheduledTasks, today])

  const screenSeconds = wellbeingSummary?.totalSeconds || 0
  const focusRatio = screenSeconds ? Math.min(100, Math.round(focusSecondsToday / screenSeconds * 100)) : 0
  const topApps = [...(wellbeingSummary?.apps || [])].sort((a, b) => b.seconds - a.seconds).slice(0, 3)
  const longestAppSeconds = topApps[0]?.seconds || 0
  const remaining = activeFocus
    ? Math.max(0, Math.ceil((Date.parse(activeFocus.plannedEndAt) - now.getTime()) / 1000))
    : focusPreset * 60
  const focusProgress = activeFocus
    ? Math.max(0, Math.min(100, (1 - remaining / (activeFocus.targetMinutes * 60)) * 100))
    : 0
  const activeHours = new Set((wellbeingSummary?.byHour || [])
    .filter(item => item.seconds > 0).map(item => item.hour)).size
  const contextSwitchesPerHour = Math.round((wellbeingSummary?.totalSwitches || 0) / Math.max(1, activeHours))
  const hourBuckets = Array.from({ length: 24 }, (_, hour) => {
    const rows = (wellbeingSummary?.byHour || []).filter(item => item.hour === hour)
    return {
      hour,
      seconds: Object.fromEntries(trackedCategories.map(category => [
        category,
        rows.filter(row => row.category === category).reduce((sum, row) => sum + row.seconds, 0),
      ])),
      switches: rows.reduce((sum, row) => sum + row.switches, 0),
    }
  })
  const chartMax = Math.max(1, ...hourBuckets.map(bucket => (
    bucket.seconds['Deep Work'] + bucket.seconds.Browsing + bucket.seconds.Communication
  )))
  const pendingToday = openTasks.length
  const currentTask = tasks.find(task => task.id === selectedTaskId)
  const yesterdayUnfinished = tasks.filter(task => task.dueDate && task.dueDate <= yesterday && !taskCompleted(task, today))
  const selectablePriorities = [...new Map([...openTasks, ...todayOutcomes].map(task => [task.id, task])).values()].slice(0, 16)

  function addTask(event) {
    event.preventDefault()
    const title = quickTask.trim()
    if (!title) return
    const saved = onSaveTask({
      title,
      status: 'pending',
      startDate: '',
      startTime: '',
      dependencies: [],
      subtasks: [],
    })
    if (saved) setQuickTask('')
  }

  function timeFromCanvas(event) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const minutesFromStart = Math.max(0, Math.min(17 * 60, event.clientY - bounds.top))
    return minutesToTime(firstHour * 60 + Math.floor(minutesFromStart / hourHeight * 2) * 30)
  }

  function chooseSlot(event) {
    if (event.target.closest('.studio-time-block, .studio-slot-popover')) return
    setGridError('')
    setSelectedSlot({ time: timeFromCanvas(event) })
    setSlotTitle('')
  }

  function dropTask(event) {
    event.preventDefault()
    const taskId = event.dataTransfer.getData('text/mydesk-task')
    const task = tasks.find(item => item.id === taskId)
    if (!task) return
    const startTime = timeFromCanvas(event)
    onSaveTask({ ...task, startDate: today, startTime })
    setSelectedSlot(null)
  }

  function addScheduledTask(event) {
    event.preventDefault()
    if (!slotTitle.trim() || !selectedSlot) return
    const saved = onSaveTask({
      title: slotTitle.trim(),
      status: 'pending',
      startDate: today,
      startTime: selectedSlot.time,
      estimatedMinutes: 30,
      dependencies: [],
      subtasks: [],
    })
    if (saved) setSelectedSlot(null)
  }

  async function addFocusBlock() {
    if (!selectedSlot) return
    const scheduledAt = new Date(`${today}T${selectedSlot.time}:00`)
    if (scheduledAt.getTime() <= Date.now()) {
      setGridError('Choose a future time for a focus block.')
      return
    }
    const block = {
      id: crypto.randomUUID(),
      mode: 'focus',
      targetMinutes: 25,
      taskId: currentTask?.id || '',
      taskTitle: currentTask?.title || '',
      category: currentTask?.category || 'Deep Work',
      scheduledAt: scheduledAt.toISOString(),
    }
    try {
      let saved = block
      if (window.mydesk?.focus?.saveScheduled) {
        saved = await window.mydesk.focus.saveScheduled(block)
      } else {
        const stored = JSON.parse(localStorage.getItem('mydesk-focus-schedule') || '[]')
        localStorage.setItem('mydesk-focus-schedule', JSON.stringify([block, ...stored]))
      }
      setFocusBlocks(current => [saved, ...current.filter(item => item.id !== saved.id)])
      setSelectedSlot(null)
      setGridError('')
    } catch (error) {
      setGridError(`The focus block could not be saved: ${error.message}`)
    }
  }

  function autoPlan() {
    const occupied = [
      ...events.filter(event => occursOnDate(event, today) && event.startTime)
        .map(event => [timeToMinutes(event.startTime), timeToMinutes(event.endTime) || timeToMinutes(event.startTime) + 60]),
      ...scheduledTasks.map(task => [
        timeToMinutes(task.startTime),
        timeToMinutes(task.startTime) + Math.max(15, Number(task.estimatedMinutes) || 30),
      ]),
    ]
    const priority = { Urgent: 0, High: 1, Medium: 2, Low: 3 }
    const candidates = backlog.slice().sort((a, b) => (priority[a.priority] ?? 2) - (priority[b.priority] ?? 2))
    let placed = 0
    candidates.forEach(task => {
      const duration = Math.max(30, Math.min(60, Number(task.estimatedMinutes) || 30))
      for (let start = 8 * 60; start + duration <= 18 * 60; start += 30) {
        if (occupied.some(([from, to]) => start < to && from < start + duration)) continue
        if (onSaveTask({ ...task, startDate: today, startTime: minutesToTime(start), estimatedMinutes: duration })) {
          occupied.push([start, start + duration])
          placed += 1
        }
        break
      }
    })
    setGridError(placed ? `Auto-planned ${placed} ${placed === 1 ? 'task' : 'tasks'}.` : 'No priority tasks fit in the available gaps.')
  }

  async function changeAppCategory(processName, category) {
    setCategoryError('')
    try {
      await window.mydesk?.wellbeing?.setAppCategory(processName, category)
    } catch (error) {
      setCategoryError(`App category could not be updated: ${error.message}`)
    }
  }

  function openRitual(mode) {
    setRitualMode(mode)
    setRitualStep(0)
    setRitualSelected(mode === 'morning' ? yesterdayUnfinished.map(task => task.id) : [])
    setRitualTimes({})
  }

  function toggleRitualTask(taskId) {
    setRitualSelected(current => current.includes(taskId)
      ? current.filter(id => id !== taskId)
      : current.length < 3 ? [...current, taskId] : current)
  }

  function saveMorningPlan() {
    const selected = new Set(ritualSelected)
    selectablePriorities.forEach(task => {
      const chosen = selected.has(task.id)
      if (chosen || task.mustWin) onSaveTask({
        ...task,
        mustWin: chosen,
        startDate: chosen ? today : task.startDate,
        startTime: chosen ? (ritualTimes[task.id] || task.startTime) : task.startTime,
      })
    })
    setRitualMode('')
  }

  function saveWakeAlarm(event) {
    event.preventDefault()
    onSaveAlarm({
      id: '',
      label: wakeLabel.trim() || 'Wake up',
      time: wakeTime,
      repeat: 'once',
      onceDate: tomorrow,
      days: [],
      profile: 'General',
      sound: 'system',
      enabled: true,
    })
    setRitualMode('')
  }

  function renderBlock(item) {
    const minute = timeToMinutes(item.startTime)
    const offset = (minute - firstHour * 60) / 60 * hourHeight
    const height = Math.max(34, item.duration / 60 * hourHeight - 3)
    const color = item.kind === 'focus' ? wellbeingColors['Deep Work']
      : eventCategories.find(category => category.name === item.category)?.color || '#989c98'
    return (
      <article
        key={item.id}
        className={`studio-time-block studio-block-${item.kind}`}
        style={{ top: `${offset}px`, height: `${height}px`, '--block-accent': color }}
        draggable={item.kind === 'task'}
        onDragStart={event => {
          if (item.kind !== 'task') return
          event.dataTransfer.setData('text/mydesk-task', item.taskId)
          event.dataTransfer.effectAllowed = 'move'
        }}
        onClick={event => event.stopPropagation()}
      >
        <time className="tabular-nums">{formatTime(item.startTime)}</time>
        <strong>{item.title}</strong>
        {item.kind === 'task' && <>
          <button type="button" className={`studio-time-check ${taskCompleted(item.task, today) ? 'checked' : ''}`} aria-label={`${taskCompleted(item.task, today) ? 'Reopen' : 'Complete'} ${item.title}`} onClick={() => onToggleTask(item.taskId)} />
          <button type="button" aria-label={`${item.task.mustWin ? 'Unpin' : 'Pin'} ${item.title} as a Must-Win`} onClick={() => onToggleMustWin(item.taskId)}>{item.task.mustWin ? '★' : '☆'}</button>
        </>}
        {item.kind === 'reminder' && (
          <span className="studio-reminder-actions">
            <button type="button" onClick={() => onSnoozeReminder(item.reminder.id, 10)}>10m</button>
            <button type="button" onClick={() => onCompleteReminder(item.reminder.id)}>Done</button>
          </span>
        )}
      </article>
    )
  }

  return (
    <>
      <section className="studio-command-strip">
        <div>
          <p className="eyebrow">MYDESK WORKSTUDIO</p>
          <h1>{greeting}<span>.</span></h1>
          <div className="studio-command-meta">
            <span>{new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' }).format(now)}</span>
            <span>{pendingToday} tasks left · {nextEvent ? `Next event at ${formatTime(nextEvent.startTime)}` : 'No more events today'}</span>
          </div>
        </div>
        <div className="studio-command-actions">
          <div className={`studio-mini-focus ${activeFocus ? 'is-active' : ''}`}>
            {activeFocus ? <>
              <strong className="tabular-nums">{String(Math.floor(remaining / 60)).padStart(2, '0')}:{String(remaining % 60).padStart(2, '0')}</strong>
              <span>{activeFocus.taskTitle || 'Focus session'}</span>
              <button type="button" onClick={() => onFinishFocus(false)}>Finish</button>
            </> : <button type="button" onClick={() => onStartFocus({
              id: crypto.randomUUID(), mode: 'focus', targetMinutes: 25,
              taskId: '', taskTitle: '', category: 'Deep Work',
            })}><Icon name="spark" size={15} /> Start 25m focus</button>}
          </div>
          <div className="studio-next-alarm"><Icon name="clock" size={15} /><span>Next alarm</span><strong className="tabular-nums">{nextAlarm ? formatTime(localTimeKey(nextAlarm.nextAt)) : 'None'}</strong></div>
        </div>
      </section>

      <section className="studio-workbench" aria-label="Daily time-blocking workbench">
        <aside className="studio-pane studio-triage-pane">
          <section className="studio-pane-section studio-outcomes">
            <header><span className="studio-kicker">DAILY OUTCOMES</span><strong>Must-win <span>{todayOutcomes.length}/3</span></strong></header>
            {todayOutcomes.length ? todayOutcomes.map(task => {
              const progress = taskCompleted(task, today) ? 100 : Math.min(90, Math.round((Number(task.actualMinutes) || 0) / Math.max(1, Number(task.estimatedMinutes) || 30) * 100))
              return (
                <div className="studio-outcome" key={task.id}>
                  <span className="studio-progress-ring" style={{ '--progress': `${progress}%` }}><i>{progress === 100 ? '✓' : ''}</i></span>
                  <span className="studio-outcome-copy"><strong>{task.title}</strong><small>{task.priority} priority</small></span>
                  <button type="button" aria-label={`Unpin ${task.title} from Must-Win`} onClick={() => onToggleMustWin(task.id)}>×</button>
                </div>
              )
            }) : <p className="studio-empty-copy">Pin up to three tasks below to define a good day.</p>}
          </section>
          <section className="studio-pane-section studio-backlog-section">
            <header><span className="studio-kicker">TRIAGE</span><strong>Unscheduled <span>{backlog.length}</span></strong></header>
            <form className="studio-quick-capture" onSubmit={addTask}>
              <Icon name="plus" size={15} />
              <input aria-label="Quick capture task" value={quickTask} onChange={event => setQuickTask(event.target.value)} placeholder="Quick capture task…" />
              <button type="submit" aria-label="Add task"><Icon name="arrow" size={15} /></button>
            </form>
            <div className="studio-backlog-list">
              {backlog.length ? backlog.map(task => (
                <article key={task.id} className={`studio-backlog-task ${taskCompleted(task, today) ? 'is-done' : ''}`} draggable onDragStart={event => {
                  event.dataTransfer.setData('text/mydesk-task', task.id)
                  event.dataTransfer.effectAllowed = 'move'
                }}>
                  <button type="button" className={`studio-task-check ${taskCompleted(task, today) ? 'checked' : ''}`} aria-label={`${taskCompleted(task, today) ? 'Reopen' : 'Complete'} ${task.title}`} onClick={() => onToggleTask(task.id)} />
                  <span><strong>{task.title}</strong><small>{task.priority}{task.goal ? ` · ${task.goal}` : ''}</small></span>
                  <button type="button" className={`studio-pin-task ${task.mustWin ? 'pinned' : ''}`} aria-label={`${task.mustWin ? 'Unpin' : 'Pin'} ${task.title} as a Must-Win`} onClick={() => onToggleMustWin(task.id)}>{task.mustWin ? '★' : '☆'}</button>
                </article>
              )) : <p className="studio-empty-copy">Your unscheduled list is clear.</p>}
            </div>
            {recentNotes.length > 0 && <div className="studio-note-shortcuts">
              <span className="studio-kicker">RECENT NOTES</span>
              {recentNotes.map(note => <button key={note.id} type="button" onClick={() => onOpenNote(note.id)}><Icon name="note" size={14} />{note.title || 'Untitled note'}</button>)}
            </div>}
            <button type="button" className="studio-new-note" onClick={() => onCreateNote()}>+ New note</button>
          </section>
        </aside>

        <section className="studio-pane studio-calendar-pane">
          <header className="studio-grid-header">
            <div><span className="studio-kicker">TIME BLOCKS</span><h2>Today <span className="studio-grid-date">{new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(now)}</span></h2></div>
            <button type="button" className="studio-auto-plan" onClick={autoPlan}><Icon name="spark" size={15} /> Auto-plan day</button>
          </header>
          {gridError && <p className="studio-grid-message" role="status">{gridError}</p>}
          <div className="studio-grid-scroll" ref={gridScrollRef}>
            <div className="studio-grid-canvas" onClick={chooseSlot} onDragOver={event => event.preventDefault()} onDrop={dropTask}>
              {Array.from({ length: lastHour - firstHour + 1 }, (_, index) => {
                const hour = firstHour + index
                return <div key={hour} className="studio-hour-row"><time className="tabular-nums">{formatTime(`${String(hour).padStart(2, '0')}:00`)}</time><div><i /></div></div>
              })}
              {dayItems.map(renderBlock)}
              {currentMinute >= firstHour * 60 && currentMinute <= (lastHour + 1) * 60 && (
                <div className="studio-now-line" style={{ top: `${(currentMinute - firstHour * 60) / 60 * hourHeight}px` }}><i /><span>NOW</span></div>
              )}
              {selectedSlot && (
                <form className="studio-slot-popover" style={{ top: `${(timeToMinutes(selectedSlot.time) - firstHour * 60) / 60 * hourHeight}px` }} onSubmit={addScheduledTask} onClick={event => event.stopPropagation()}>
                  <header><strong>{formatTime(selectedSlot.time)}</strong><button type="button" onClick={() => setSelectedSlot(null)} aria-label="Close block creator">×</button></header>
                  <input autoFocus aria-label="Scheduled task title" maxLength={240} placeholder="What needs a block?" value={slotTitle} onChange={event => setSlotTitle(event.target.value)} />
                  <footer><button type="submit" disabled={!slotTitle.trim()}>Add task</button><button type="button" onClick={addFocusBlock}>+ 25m focus</button></footer>
                </form>
              )}
            </div>
          </div>
        </section>

        <aside className="studio-pane studio-focus-pane">
          <section className="studio-focus-hero">
            <header><span className="studio-kicker">FOCUS ENGINE</span><span className={`studio-focus-status ${activeFocus ? 'running' : ''}`}>{activeFocus ? 'IN SESSION' : 'READY'}</span></header>
            <div className={`studio-focus-ring ${activeFocus ? 'running' : ''}`} style={{ '--focus-progress': `${focusProgress}%` }}>
              <div><strong className="tabular-nums">{String(Math.floor(remaining / 60)).padStart(2, '0')}:{String(remaining % 60).padStart(2, '0')}</strong><span>{activeFocus ? 'remaining' : 'minutes'}</span></div>
            </div>
            <label className="studio-focus-task"><span>Focus on</span><select value={selectedTaskId} onChange={event => setSelectedTaskId(event.target.value)} disabled={Boolean(activeFocus)}><option value="">Choose a task</option>{openTasks.map(task => <option value={task.id} key={task.id}>{task.title}</option>)}</select></label>
            {!activeFocus && <div className="studio-focus-presets">{[25, 50, 90].map(minutes => <button type="button" key={minutes} className={focusPreset === minutes ? 'selected' : ''} onClick={() => setFocusPreset(minutes)}>{minutes}m</button>)}</div>}
            <button type="button" className="studio-focus-action" disabled={!activeFocus && Boolean(selectedTaskId && !currentTask)} onClick={() => activeFocus
              ? onFinishFocus(false)
              : onStartFocus({
                id: crypto.randomUUID(), mode: 'focus', targetMinutes: focusPreset,
                taskId: currentTask?.id || '', taskTitle: currentTask?.title || '',
                category: currentTask?.category || 'Deep Work',
              })}>{activeFocus ? 'Finish session' : `Start ${focusPreset}m focus`}</button>
            <label className="studio-shield-toggle"><span><strong>Focus Shield</strong><small>Gentle nudge during browsing</small></span><input type="checkbox" checked={focusShieldEnabled} onChange={event => onSetFocusShield(event.target.checked)} /><i>{focusShieldEnabled ? 'ON' : 'OFF'}</i></label>
          </section>

          <section className="studio-telemetry">
            <header><span className="studio-kicker">DIGITAL WELLBEING</span><button type="button" onClick={() => setShowAllApps(true)}>All apps <Icon name="arrow" size={13} /></button></header>
            {wellbeingError && <p className="studio-wellbeing-error" role="alert">{wellbeingError}</p>}
            <div className="studio-telemetry-metrics"><div><strong className="tabular-nums">{formatDuration(screenSeconds)}</strong><span>active screen time</span></div><div><strong className="tabular-nums">{focusRatio}%</strong><span>focus ratio</span></div><div><strong className="tabular-nums">{contextSwitchesPerHour}</strong><span>switches / hr</span></div></div>
            <div className="studio-rhythm-chart" aria-label="24-hour screen-time chart">
              {hourBuckets.map(bucket => {
                const total = bucket.seconds['Deep Work'] + bucket.seconds.Browsing + bucket.seconds.Communication
                return <div className="studio-rhythm-hour" key={bucket.hour} title={`${String(bucket.hour).padStart(2, '0')}:00 · ${formatDuration(total)} · ${bucket.switches} switches`}>
                  <div className="studio-rhythm-stack">
                    {['Deep Work', 'Browsing', 'Communication'].map(category => <i key={category} style={{ height: `${bucket.seconds[category] / chartMax * 100}%`, backgroundColor: wellbeingColors[category] }} />)}
                  </div>
                  {bucket.hour % 4 === 0 && <span>{String(bucket.hour).padStart(2, '0')}</span>}
                </div>
              })}
            </div>
            <div className="studio-rhythm-legend">{['Deep Work', 'Browsing', 'Communication'].map(category => <span key={category}><i style={{ backgroundColor: wellbeingColors[category] }} />{category}</span>)}</div>
            <div className="studio-top-apps">{topApps.length ? topApps.map(app => <div key={app.processName}><span><strong>{app.appName || app.processName}</strong><small className="tabular-nums">{formatDuration(app.seconds)}</small></span><i><b style={{ width: `${app.seconds / longestAppSeconds * 100}%` }} /></i></div>) : <p className="studio-empty-copy">Usage appears as you work.</p>}</div>
          </section>

          <section className="studio-rituals">
            <span className="studio-kicker">DAILY RITUALS</span>
            <div><button type="button" onClick={() => openRitual('morning')}>Morning plan</button><button type="button" onClick={() => openRitual('evening')}>Evening shutdown</button></div>
            {activeGoals.length > 0 && <small>{activeGoals.slice(0, 2).join(' · ')}</small>}
          </section>
        </aside>
      </section>

      {showAllApps && (
        <div className="studio-modal-backdrop" role="presentation" onClick={event => {
          if (event.target === event.currentTarget) setShowAllApps(false)
        }}>
          <section className="studio-modal" role="dialog" aria-modal="true" aria-labelledby="studio-apps-title">
            <header><div><span className="studio-kicker">TODAY’S USAGE</span><h2 id="studio-apps-title">Tracked apps</h2></div><button type="button" onClick={() => setShowAllApps(false)} aria-label="Close tracked apps">×</button></header>
            {categoryError && <p role="alert">{categoryError}</p>}
            {(wellbeingSummary?.apps || []).length ? wellbeingSummary.apps.map(app => <div className="studio-app-row" key={app.processName}>
              <span><strong>{app.appName || app.processName}</strong><small>{app.processName} · <span className="tabular-nums">{formatDuration(app.seconds)}</span></small></span>
              <select aria-label={`Category for ${app.appName || app.processName}`} value={app.category} onChange={event => changeAppCategory(app.processName, event.target.value)}>{trackedCategories.map(category => <option key={category}>{category}</option>)}</select>
            </div>) : <p className="studio-empty-copy">No apps have been tracked today.</p>}
          </section>
        </div>
      )}

      {ritualMode && (
        <div className="studio-modal-backdrop" role="presentation" onClick={event => {
          if (event.target === event.currentTarget) setRitualMode('')
        }}>
          <section className="studio-modal studio-ritual-modal" role="dialog" aria-modal="true" aria-labelledby="studio-ritual-title">
            <header><div><span className="studio-kicker">{ritualMode === 'morning' ? `MORNING PLAN · STEP ${ritualStep + 1} OF 2` : `EVENING SHUTDOWN · STEP ${ritualStep + 1} OF 2`}</span><h2 id="studio-ritual-title">{ritualMode === 'morning' ? 'Set the day up well' : 'Close the day with care'}</h2></div><button type="button" onClick={() => setRitualMode('')} aria-label="Close ritual">×</button></header>
            {ritualMode === 'morning' && ritualStep === 0 && <>
              <p>Review unfinished tasks from yesterday and carry forward only what still matters.</p>
              <div className="studio-ritual-list">{yesterdayUnfinished.length ? yesterdayUnfinished.map(task => <label key={task.id}><input type="checkbox" checked={ritualSelected.includes(task.id)} onChange={() => toggleRitualTask(task.id)} /><span>{task.title}</span></label>) : <p className="studio-empty-copy">Nothing overdue. Start with a clear slate.</p>}</div>
              <footer><button type="button" onClick={() => {
                ritualSelected.forEach(id => {
                  const task = tasks.find(item => item.id === id)
                  if (task) onSaveTask({ ...task, startDate: today })
                })
                setRitualSelected([])
                setRitualStep(1)
              }}>Continue to priorities</button></footer>
            </>}
            {ritualMode === 'morning' && ritualStep === 1 && <>
              <p>Choose up to three outcomes. Add a time to place each one on today’s grid.</p>
              <div className="studio-ritual-list">{selectablePriorities.map(task => <label key={task.id} className="studio-priority-choice">
                <span><input type="checkbox" checked={ritualSelected.includes(task.id)} onChange={() => toggleRitualTask(task.id)} />{task.title}</span>
                {ritualSelected.includes(task.id) && <input type="time" aria-label={`Schedule ${task.title}`} value={ritualTimes[task.id] || task.startTime || ''} onChange={event => setRitualTimes(current => ({ ...current, [task.id]: event.target.value }))} />}
              </label>)}</div>
              <footer><button type="button" onClick={saveMorningPlan}>Save today’s plan</button></footer>
            </>}
            {ritualMode === 'evening' && ritualStep === 0 && <>
              <p>{pendingToday ? `You have ${pendingToday} unfinished task${pendingToday === 1 ? '' : 's'} today. Take a moment to review what can wait.` : 'Today’s tasks are complete. Set tomorrow up gently.'}</p>
              <div className="studio-ritual-list">{tasks.filter(task => task.startDate === today && !taskCompleted(task, today)).slice(0, 8).map(task => <div key={task.id}>{task.title}</div>)}</div>
              <footer><button type="button" onClick={() => setRitualStep(1)}>Set tomorrow’s wake-up</button></footer>
            </>}
            {ritualMode === 'evening' && ritualStep === 1 && <form onSubmit={saveWakeAlarm}>
              <p>Lock in a wake-up alarm for tomorrow. You can change it later in Alarms.</p>
              <label className="studio-wake-field"><span>Alarm label</span><input maxLength={100} value={wakeLabel} onChange={event => setWakeLabel(event.target.value)} /></label>
              <label className="studio-wake-field"><span>Wake-up time</span><input required type="time" value={wakeTime} onChange={event => setWakeTime(event.target.value)} /></label>
              <footer><button type="submit">Save tomorrow’s alarm</button></footer>
            </form>}
          </section>
        </div>
      )}
    </>
  )
}

export default StudioDashboard
