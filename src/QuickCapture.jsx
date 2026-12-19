import { useEffect, useRef, useState } from 'react'
import './App.css'

export default function QuickCapture() {
  const [text, setText] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => {
    inputRef.current?.focus()
    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        window.mydesk?.quickCapture?.hide()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  async function submit(event) {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setMessage('')
    try {
      const result = await window.mydesk?.quickCapture?.submit(text)
      if (!result?.ok) {
        setMessage(result?.message || 'Quick capture is unavailable.')
        setSubmitting(false)
        return
      }
      setMessage(result.message)
      window.setTimeout(() => window.mydesk?.quickCapture?.hide(), 120)
    } catch (error) {
      setMessage(`Quick capture failed: ${error.message}`)
      setSubmitting(false)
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
          <span><strong>Quick capture</strong><small>Save a thought and get back to it.</small></span>
          <kbd>ALT SPACE</kbd>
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
          <span role={message.startsWith('Quick capture failed:') ? 'alert' : 'status'}>{message || '↵ to save · Esc to close'}</span>
          <button type="submit" disabled={!text.trim() || submitting}>{submitting ? 'Saving…' : 'Capture'}</button>
        </div>
      </form>
      <button className="quick-capture-dismiss" type="button" onClick={dismiss} aria-label="Close quick capture">×</button>
    </main>
  )
}
