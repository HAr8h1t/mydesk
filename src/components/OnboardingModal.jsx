import { useEffect, useState } from 'react'
import {
  APP_VERSION,
  GLOBAL_SEARCH_EXAMPLES,
  ONBOARDING_STEPS,
  PROJECT_ATTRIBUTION,
  SAMPLE_PREVIEW_QUOTES,
} from '../features/onboarding/onboarding-content.js'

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

function formatShortcutLabel(accelerator, fallback) {
  if (!accelerator || typeof accelerator !== 'string') return fallback
  return accelerator.replaceAll('Control', 'Ctrl').replaceAll('Super', 'Win').replaceAll('+', ' + ')
}

function StepPreview({
  stepId,
  Icon,
  searchShortcut,
  selectedCommand,
  onSelectCommand,
  previewPreset,
  onSelectPreset,
  previewQuoteIndex,
  onNextPreviewQuote,
  profileName,
  profileBirthday,
  onChangeProfileName,
  onChangeProfileBirthday,
  profileError,
  showProfileInputs,
}) {
  const today = getTodayKey()

  if (stepId === 'welcome') {
    return (
      <div className="onboarding-preview onboarding-preview-welcome" aria-hidden="true">
        <div className="onboarding-workspace-card">
          <div className="onboarding-workspace-header">
            <span className="onboarding-brand-pill">
              <Icon name="brand" size={14} /> MyDesk
            </span>
            <span className="onboarding-offline-badge">
              <i /> Offline-ready
            </span>
          </div>
          <div className="onboarding-workspace-grid">
            <div className="onboarding-mini-tile">
              <Icon name="check" size={15} />
              <strong>Tasks</strong>
              <span>Plan &amp; track</span>
            </div>
            <div className="onboarding-mini-tile">
              <Icon name="note" size={15} />
              <strong>Notes</strong>
              <span>Markdown</span>
            </div>
            <div className="onboarding-mini-tile">
              <Icon name="calendar" size={15} />
              <strong>Calendar</strong>
              <span>Month to day</span>
            </div>
            <div className="onboarding-mini-tile">
              <Icon name="bell" size={15} />
              <strong>Reminders</strong>
              <span>Repeats &amp; snooze</span>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (stepId === 'organize') {
    return (
      <div className="onboarding-preview" aria-hidden="true">
        <div className="onboarding-mock-card">
          <div className="onboarding-mock-header">
            <span>TODAY&apos;S PLAN</span>
            <strong>3 scheduled</strong>
          </div>
          <ul className="onboarding-mock-list">
            <li className="is-done">
              <span className="onboarding-check"><Icon name="check" size={11} /></span>
              <div>
                <strong>Review weekly priorities</strong>
                <small>Work · High · 2 subtasks</small>
              </div>
            </li>
            <li>
              <span className="onboarding-dot" />
              <div>
                <strong>Project check-in</strong>
                <small>Calendar event · 11:00 AM</small>
              </div>
            </li>
            <li>
              <span className="onboarding-bell"><Icon name="bell" size={12} /></span>
              <div>
                <strong>Submit report draft</strong>
                <small>Reminder · 4:30 PM</small>
              </div>
            </li>
          </ul>
          <div className="onboarding-mock-footer">
            <span><Icon name="clock" size={12} /> Alarms with built-in or custom tones</span>
          </div>
        </div>
      </div>
    )
  }

  if (stepId === 'search') {
    const activeExample = GLOBAL_SEARCH_EXAMPLES[selectedCommand] || GLOBAL_SEARCH_EXAMPLES[0]
    return (
      <div className="onboarding-preview">
        <div className="onboarding-shortcut-hero">
          <span className="onboarding-shortcut-label">Global Desktop Shortcut</span>
          <kbd className="onboarding-kbd-hero">{searchShortcut}</kbd>
          <span className="onboarding-shortcut-hint">In-app: <kbd>Ctrl + K</kbd> · Works anywhere while MyDesk runs</span>
        </div>
        <div className="onboarding-palette-preview" role="region" aria-label="Global Search command preview">
          <div className="onboarding-palette-input">
            <Icon name="search" size={15} />
            <span>{activeExample.query}</span>
          </div>
          <div className="onboarding-palette-list">
            {GLOBAL_SEARCH_EXAMPLES.map((example, index) => (
              <button
                key={example.query}
                type="button"
                className={`onboarding-palette-row ${index === selectedCommand ? 'is-selected' : ''}`}
                onClick={() => onSelectCommand(index)}
                aria-pressed={index === selectedCommand}
              >
                <span className="onboarding-palette-cmd">
                  <Icon name="arrow" size={12} />
                  <strong>{example.query}</strong>
                </span>
                <small>{example.action}</small>
              </button>
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (stepId === 'focus') {
    const presets = [15, 25, 45]
    return (
      <div className="onboarding-preview">
        <div className="onboarding-timer-preview" role="region" aria-label="Focus Timer preview">
          <div className="onboarding-timer-top">
            <span>FOCUS SESSION</span>
            <span className="onboarding-timer-float">Floating window</span>
          </div>
          <div className="onboarding-timer-clock">{String(previewPreset).padStart(2, '0')}:00</div>
          <div className="onboarding-timer-track" aria-hidden="true">
            <i style={{ width: `${previewPreset === 15 ? 36 : previewPreset === 25 ? 58 : 82}%` }} />
          </div>
          <div className="onboarding-timer-presets" role="group" aria-label="Sample focus durations">
            {presets.map(minutes => (
              <button
                key={minutes}
                type="button"
                className={previewPreset === minutes ? 'is-selected' : ''}
                onClick={() => onSelectPreset(minutes)}
                aria-pressed={previewPreset === minutes}
              >
                {minutes} min
              </button>
            ))}
          </div>
          <p className="onboarding-preview-caption">
            Preview only — live timers run in the desktop or Android app.
          </p>
        </div>
      </div>
    )
  }

  if (stepId === 'customize') {
    const quote = SAMPLE_PREVIEW_QUOTES[previewQuoteIndex % SAMPLE_PREVIEW_QUOTES.length]
    return (
      <div className="onboarding-preview onboarding-preview-stack">
        <div className="onboarding-quote-preview">
          <div className="onboarding-quote-mark" aria-hidden="true">
            <Icon name="spark" size={15} />
          </div>
          <div className="onboarding-quote-copy">
            <span>DAILY INSPIRATION</span>
            <p>&ldquo;{quote}&rdquo;</p>
          </div>
          <button
            type="button"
            className="onboarding-quote-next"
            onClick={onNextPreviewQuote}
            aria-label="Preview next motivational quote"
            title="Preview next quote"
          >
            <Icon name="arrow" size={14} />
          </button>
        </div>

        {showProfileInputs && (
          <div className="onboarding-profile-optional">
            <p className="onboarding-optional-label">Optional personalization (for greetings &amp; birthday message)</p>
            <div className="onboarding-profile-fields">
              <label className="sync-field-group">
                <span>Your name</span>
                <input
                  className="sync-field"
                  type="text"
                  maxLength={80}
                  value={profileName}
                  onChange={event => onChangeProfileName(event.target.value)}
                  placeholder="e.g., Alex"
                  autoComplete="name"
                />
              </label>
              <label className="sync-field-group">
                <span>Your birthday</span>
                <input
                  className="sync-field"
                  type="date"
                  max={today}
                  value={profileBirthday}
                  onChange={event => onChangeProfileBirthday(event.target.value)}
                  autoComplete="bday"
                />
              </label>
            </div>
            {profileError && <p className="task-form-error" role="alert">{profileError}</p>}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="onboarding-preview onboarding-preview-stack" aria-hidden="true">
      <div className="onboarding-control-card">
        <div className="onboarding-mock-header">
          <span>TIMELINE PREVIEW</span>
          <strong>Day-by-day history</strong>
        </div>
        <div className="onboarding-timeline-rows">
          <div><time>9:00 AM</time><span>Task completed · Weekly plan</span></div>
          <div><time>11:30 AM</time><span>Focus session · 25 min</span></div>
          <div><time>2:15 PM</time><span>Note updated · Meeting notes</span></div>
        </div>
      </div>
      <div className="onboarding-transfer-grid">
        <div className="onboarding-transfer-box">
          <strong>Backup &amp; Restore</strong>
          <span>.sqlite snapshot + -attachments folder</span>
        </div>
        <div className="onboarding-transfer-box">
          <strong>JSON Export</strong>
          <span>Everything*, Notes, Tasks, or Calendar</span>
        </div>
      </div>
    </div>
  )
}

export default function OnboardingModal({
  Icon,
  globalShortcuts,
  userProfile,
  replayMode = false,
  onFinish,
  onSkip,
  onClose,
  onSaveProfile,
}) {
  const [stepIndex, setStepIndex] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [selectedCommand, setSelectedCommand] = useState(0)
  const [previewPreset, setPreviewPreset] = useState(25)
  const [previewQuoteIndex, setPreviewQuoteIndex] = useState(0)
  const [profileName, setProfileName] = useState(userProfile?.name || '')
  const [profileBirthday, setProfileBirthday] = useState(userProfile?.birthday || '')
  const [profileError, setProfileError] = useState('')

  const totalSteps = ONBOARDING_STEPS.length
  const step = ONBOARDING_STEPS[stepIndex]
  const isFirst = stepIndex === 0
  const isLast = stepIndex === totalSteps - 1
  const searchShortcut = formatShortcutLabel(globalShortcuts?.globalSearch, 'Ctrl + Alt + K')

  useEffect(() => {
    const handleKeyDown = event => {
      if (event.key === 'Escape' && !saving) {
        if (replayMode) onClose?.()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, replayMode, saving])

  async function maybeSaveProfile() {
    if (replayMode || !onSaveProfile) return true
    const trimmedName = profileName.trim()
    if (!trimmedName && !profileBirthday) {
      setProfileError('')
      return true
    }
    if (!trimmedName || !profileBirthday) {
      setProfileError('Enter both your name and birthday, or clear both to skip personalization.')
      return false
    }
    if (trimmedName.length > 80) {
      setProfileError('Please keep your name under 80 characters.')
      return false
    }
    if (!isValidBirthday(profileBirthday)) {
      setProfileError('Please choose a valid birthday that is not in the future.')
      return false
    }
    setProfileError('')
    const saved = await onSaveProfile({
      name: trimmedName,
      birthday: profileBirthday,
      completedAt: new Date().toISOString(),
    })
    if (!saved) {
      setProfileError('Could not save your profile right now.')
      return false
    }
    return true
  }

  async function handleNext() {
    setError('')
    if (step.id === 'customize') {
      setSaving(true)
      const ok = await maybeSaveProfile()
      setSaving(false)
      if (!ok) return
    }
    if (!isLast) {
      setStepIndex(index => Math.min(totalSteps - 1, index + 1))
    }
  }

  function handleBack() {
    setError('')
    setProfileError('')
    setStepIndex(index => Math.max(0, index - 1))
  }

  async function handleSkip() {
    if (replayMode) {
      onClose?.()
      return
    }
    setSaving(true)
    setError('')
    const saved = await onSkip?.()
    setSaving(false)
    if (saved === false) {
      setError('Could not save onboarding status. Please try again.')
    }
  }

  async function handleGetStarted() {
    if (replayMode) {
      onClose?.()
      return
    }
    setSaving(true)
    setError('')
    const profileOk = await maybeSaveProfile()
    if (!profileOk) {
      setSaving(false)
      setStepIndex(ONBOARDING_STEPS.findIndex(item => item.id === 'customize'))
      return
    }
    const saved = await onFinish?.()
    setSaving(false)
    if (saved === false) {
      setError('Could not complete setup. Please try again.')
    }
  }

  return (
    <div
      className="task-modal-backdrop onboarding-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="surface-card onboarding-dialog">
        <header className="onboarding-header">
          <div className="onboarding-brand">
            <div className="brand-mark"><Icon name="brand" size={18} /></div>
            <span className="font-bold text-lg tracking-tight">MyDesk<span className="brand-period">.</span></span>
          </div>
          <div className="onboarding-header-meta">
            <span className="onboarding-step-count" aria-live="polite">
              Step {stepIndex + 1} of {totalSteps}
            </span>
            <button
              type="button"
              className="onboarding-skip-link"
              onClick={handleSkip}
              disabled={saving}
            >
              {replayMode ? 'Close' : 'Skip'}
            </button>
          </div>
        </header>

        <div className="onboarding-progress-track" aria-hidden="true">
          <i style={{ width: `${((stepIndex + 1) / totalSteps) * 100}%` }} />
        </div>

        <div className="onboarding-body">
          <div className="onboarding-copy">
            <p className="eyebrow">{step.eyebrow}</p>
            <h1 id="onboarding-title" className="onboarding-title">
              {step.title}
            </h1>
            <p className="onboarding-summary">{step.summary}</p>
            <ul className="onboarding-highlights">
              {step.highlights.map(item => (
                <li key={item.label}>
                  <strong>{item.label}</strong>
                  <span>{item.detail}</span>
                </li>
              ))}
            </ul>
            {isLast && (
              <p className="onboarding-ready-note">
                Everything is ready. Make MyDesk yours.
              </p>
            )}
          </div>

          <StepPreview
            stepId={step.id}
            Icon={Icon}
            searchShortcut={searchShortcut}
            selectedCommand={selectedCommand}
            onSelectCommand={setSelectedCommand}
            previewPreset={previewPreset}
            onSelectPreset={setPreviewPreset}
            previewQuoteIndex={previewQuoteIndex}
            onNextPreviewQuote={() => setPreviewQuoteIndex(index => (index + 1) % SAMPLE_PREVIEW_QUOTES.length)}
            profileName={profileName}
            profileBirthday={profileBirthday}
            onChangeProfileName={setProfileName}
            onChangeProfileBirthday={setProfileBirthday}
            profileError={profileError}
            showProfileInputs={!replayMode && !userProfile}
          />
        </div>

        {error && <p className="task-form-error onboarding-error" role="alert">{error}</p>}

        <footer className="onboarding-footer">
          <div className="onboarding-footer-left">
            <div className="onboarding-dots" aria-hidden="true">
              {ONBOARDING_STEPS.map((item, index) => (
                <span key={item.id} className={index === stepIndex ? 'is-active' : index < stepIndex ? 'is-complete' : ''} />
              ))}
            </div>
            <span className="onboarding-attribution">
              MyDesk v{APP_VERSION} · {PROJECT_ATTRIBUTION}
            </span>
          </div>
          <div className="onboarding-actions">
            {!isFirst && (
              <button
                type="button"
                className="calendar-today"
                onClick={handleBack}
                disabled={saving}
              >
                Back
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                className="primary-button"
                onClick={handleGetStarted}
                disabled={saving}
              >
                {saving ? 'Finishing…' : replayMode ? 'Done' : 'Get Started'}
              </button>
            ) : (
              <button
                type="button"
                className="primary-button"
                onClick={handleNext}
                disabled={saving}
              >
                Next
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  )
}
