import { useEffect, useState } from 'react'
import './App.css'

function remainingSeconds(session, now) {
  if (!session) return 0
  if (session.pausedAt) return Math.max(0, session.pausedRemainingSeconds)
  const endAt = Date.parse(session.plannedEndAt)
  return Number.isFinite(endAt) ? Math.max(0, Math.ceil((endAt - now) / 1000)) : 0
}

export default function FocusTimer() {
  const [session, setSession] = useState(null)
  const [finishedSession, setFinishedSession] = useState(null)
  const [theme, setTheme] = useState('warm')
  const [now, setNow] = useState(Date.now())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = 'MyDesk Focus Timer'
    let active = true
    const api = window.mydesk?.focusTimer
    if (!api) {
      setError('The Focus Timer service is unavailable.')
      return undefined
    }

    let receivedUpdate = false
    const unsubscribeUpdated = api.onUpdated(nextSession => {
      if (!active) return
      receivedUpdate = true
      setSession(nextSession)
      setError('')
      if (nextSession) setFinishedSession(null)
    })
    const unsubscribeCompleted = api.onCompleted(completed => {
      if (!active) return
      setSession(null)
      setFinishedSession(completed)
      setError('')
    })
    const unsubscribeTheme = api.onThemeUpdated(nextTheme => {
      if (active) setTheme(nextTheme)
    })
    api.state().then(state => {
      if (!active || receivedUpdate) return
      setSession(state.session)
      setTheme(state.theme)
      setError('')
    }).catch(loadError => {
      if (active) setError(`The focus session could not be loaded: ${loadError.message}`)
    })

    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        api.hide()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      active = false
      window.removeEventListener('keydown', handleKeyDown)
      unsubscribeUpdated()
      unsubscribeCompleted()
      unsubscribeTheme()
    }
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  async function runAction(action) {
    if (!session || busy) return
    setBusy(true)
    setError('')
    try {
      const result = await action(session.id)
      if (result && 'status' in result && result.status !== 'active') {
        setSession(null)
        setFinishedSession(result)
      } else if (result) {
        setSession(result)
      }
      setError('')
    } catch (actionError) {
      setError(`The focus session could not be updated: ${actionError.message}`)
    } finally {
      setBusy(false)
    }
  }

  function endSession() {
    runAction(id => window.mydesk.focusTimer.finish(id, false))
  }

  function cancelSession() {
    if (!window.confirm('Cancel this focus session? Its time will not be counted as completed work.')) return
    runAction(id => window.mydesk.focusTimer.finish(id, true))
  }

  const remaining = remainingSeconds(session, now)
  const progress = session
    ? Math.min(100, Math.max(0, 100 - remaining / (session.targetMinutes * 60) * 100))
    : finishedSession?.status === 'completed' ? 100 : 0
  const statusText = session
    ? session.pausedAt ? 'Paused' : 'In progress'
    : finishedSession?.status === 'cancelled'
      ? 'Session cancelled'
      : finishedSession?.status === 'interrupted'
        ? 'Session interrupted'
        : finishedSession ? 'Session complete' : 'No active session'

  return (
    <main className="focus-timer-page" data-theme={theme}>
      <section className="focus-timer-panel">
        <header className="focus-timer-header">
          <div className="focus-timer-brand"><span className="focus-timer-mark">M</span><span>MyDesk Focus</span></div>
          <button type="button" className="focus-timer-hide" onClick={() => window.mydesk?.focusTimer?.hide()} aria-label="Hide Focus Timer">×</button>
        </header>

        <div className="focus-timer-session">
          <p className="focus-timer-status">{statusText}</p>
          <h1>{session?.taskTitle || (session?.mode === 'break' ? 'Take a breather' : session ? 'Deep work' : finishedSession?.taskTitle || 'Focus Timer')}</h1>
          <p className="focus-timer-detail">
            {session
              ? `${session.targetMinutes}-minute ${session.mode === 'break' ? 'break' : 'focus'} session${session.category ? ` · ${session.category}` : ''}`
              : finishedSession?.taskTitle || 'Start a session from MyDesk to begin.'}
          </p>
        </div>

        <div className="focus-timer-clock" aria-live="polite">
          {session
            ? `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`
            : finishedSession?.status === 'completed' ? '00:00' : '—:—'}
        </div>
        <div
          className="focus-timer-progress"
          role="progressbar"
          aria-label="Focus session progress"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow={Math.round(progress)}
        >
          <span style={{ width: `${progress}%` }} />
        </div>

        {session && (
          <div className="focus-timer-actions">
            <button
              type="button"
              className="focus-timer-primary"
              disabled={busy}
              onClick={() => runAction(id => session.pausedAt
                ? window.mydesk.focusTimer.resume(id)
                : window.mydesk.focusTimer.pause(id))}
            >
              {session.pausedAt ? 'Resume' : 'Pause'}
            </button>
            <button type="button" className="focus-timer-end" disabled={busy} onClick={endSession}>End</button>
            <button type="button" className="focus-timer-cancel" disabled={busy} onClick={cancelSession}>Cancel</button>
          </div>
        )}

        {error && <p className="focus-timer-error" role="alert">{error}</p>}
      </section>
    </main>
  )
}
