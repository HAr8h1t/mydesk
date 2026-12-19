import { useState } from 'react'

function getTodayKey() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function isValidBirthday(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return false
  return value <= getTodayKey()
}

export default function OnboardingModal({ Icon, onComplete }) {
  const [name, setName] = useState('')
  const [birthday, setBirthday] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const today = getTodayKey()

  async function handleSubmit(event) {
    event.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Please enter your name.')
      return
    }
    if (trimmedName.length > 80) {
      setError('Please keep your name under 80 characters.')
      return
    }
    if (!birthday) {
      setError('Please select your birthday.')
      return
    }
    if (!isValidBirthday(birthday)) {
      setError('Please choose a valid birthday that is not in the future.')
      return
    }
    setError('')
    setSaving(true)
    const saved = await onComplete({
      name: trimmedName,
      birthday,
      completedAt: new Date().toISOString(),
    })
    setSaving(false)
    if (!saved) {
      setError('Could not save your profile. Please try again.')
    }
  }

  return (
    <div
      className="task-modal-backdrop z-50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <form
        className="surface-card w-full max-w-md rounded-2xl p-7 shadow-2xl flex flex-col gap-5"
        onSubmit={handleSubmit}
        noValidate
      >
        <div className="flex items-center gap-3">
          <div className="brand-mark"><Icon name="brand" size={18} /></div>
          <span className="font-bold text-lg tracking-tight">MyDesk<span className="brand-period">.</span></span>
        </div>

        <div>
          <p className="eyebrow">WELCOME</p>
          <h1 id="onboarding-title" className="text-2xl font-bold tracking-tight mt-1">
            Who are we setting this up for<span className="brand-period">?</span>
          </h1>
          <p className="settings-description mt-2">
            Tell us your name and birthday to personalize your workspace. Everything is saved privately on this device.
          </p>
        </div>

        <label className="sync-field-group">
          <span>Your name</span>
          <input
            className="sync-field"
            type="text"
            autoFocus
            maxLength={80}
            value={name}
            onChange={event => setName(event.target.value)}
            placeholder="e.g., Alex"
            autoComplete="name"
            required
          />
        </label>

        <label className="sync-field-group">
          <span>Your birthday</span>
          <input
            className="sync-field"
            type="date"
            max={today}
            value={birthday}
            onChange={event => setBirthday(event.target.value)}
            autoComplete="bday"
            required
          />
        </label>

        {error && <p className="task-form-error" role="alert">{error}</p>}

        <button type="submit" className="primary-button w-full justify-center" disabled={saving}>
          {saving ? 'Saving…' : 'Get started'}
        </button>
      </form>
    </div>
  )
}
