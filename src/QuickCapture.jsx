import { useEffect, useRef, useState } from 'react'
import './App.css'

export default function QuickCapture() {
  const [text, setText] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [shortcut, setShortcut] = useState('Control+Alt+Space')
  const inputRef = useRef(null)
  const submittingRef = useRef(false)
  const requestIdRef = useRef('')

  useEffect(() => {
    inputRef.current?.focus()
    window.mydesk?.quickCapture?.shortcut?.().then(setShortcut).catch(error => {
      console.error(`The Quick Capture shortcut could not be loaded: ${error.message}`)
    })
    const unsubscribeFocus = window.mydesk?.quickCapture?.onFocusRequested?.(() => inputRef.current?.focus())
    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        window.mydesk?.quickCapture?.hide()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      unsubscribeFocus?.()
    }
  }, [])

  async function submit(event) {
    event.preventDefault()
    if (submittingRef.current) return
    submittingRef.current = true
    requestIdRef.current ||= crypto.randomUUID()
    setSubmitting(true)
    setMessage('')
    try {
      const result = await window.mydesk?.quickCapture?.submit({
        requestId: requestIdRef.current,
        text,
      })
      if (!result?.ok) {
        setMessage(result?.message || 'Quick capture is unavailable.')
        setSubmitting(false)
        submittingRef.current = false
        return
      }
      setMessage(result.message)
      setText('')
      requestIdRef.current = crypto.randomUUID()
      setSubmitting(false)
      submittingRef.current = false
      window.setTimeout(() => window.mydesk?.quickCapture?.hide(), 120)
    } catch (error) {
      setMessage(`Quick capture failed: ${error.message}`)
      setSubmitting(false)
      submittingRef.current = false
    }
  }

  function dismiss() {
    window.mydesk?.quickCapture?.hide()
  }

  return (
    <main className="quick-capture-page">
      <form className="quick-capture-panel" onSubmit={submit}>
        <div className="quick-capture-heading">
          <span className="quick-capture-mark">M</span>
          <span><strong>Quick capture</strong><small>Task · /note · /reminder · /focus</small></span>
          <kbd>{shortcut.replace('Control', 'CTRL').replace('Alt', 'ALT').replace('Super', 'WIN').toUpperCase()}</kbd>
        </div>
        <input
          ref={inputRef}
          autoComplete="off"
          maxLength={500}
          placeholder="Task, /focus 25, or /note…"
          value={text}
          onChange={event => {
            setText(event.target.value)
            setMessage('')
          }}
          aria-label="Quick capture command"
        />
        <div className="quick-capture-footer">
          <span role={message.startsWith('Quick capture failed:') ? 'alert' : 'status'}>{message || 'Enter to save · /reminder 10m Call back · Esc to close'}</span>
          <button type="submit" disabled={!text.trim() || submitting}>{submitting ? 'Saving…' : 'Capture'}</button>
        </div>
      </form>
      <button className="quick-capture-dismiss" type="button" onClick={dismiss} aria-label="Close quick capture">×</button>
    </main>
  )
}
