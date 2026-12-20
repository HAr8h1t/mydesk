import { useState } from 'react'
import {
  APP_VERSION,
  BACKUP_EXPORT_SUMMARY,
  GLOBAL_SEARCH_EXAMPLES,
  PROJECT_ATTRIBUTION,
  SHORTCUT_GUIDE_ITEMS,
  WHATS_NEW_RELEASE,
} from '../features/onboarding/onboarding-content.js'

function formatShortcut(accelerator, fallback) {
  if (!accelerator || typeof accelerator !== 'string') return fallback
  return accelerator.replaceAll('Control', 'Ctrl').replaceAll('Super', 'Win').replaceAll('+', ' + ')
}

export default function GettingStartedSection({
  globalShortcuts,
  onOpenOnboarding,
  onOpenSearch,
}) {
  const [showWhatsNew, setShowWhatsNew] = useState(false)

  return (
    <section className="settings-card surface-card getting-started-card" id="getting-started">
      <div className="section-heading">
        <div>
          <p className="eyebrow">HELP &amp; GUIDE</p>
          <h2>What&apos;s New &amp; Getting Started</h2>
        </div>
        <div className="getting-started-header-actions">
          <button
            type="button"
            className="calendar-today"
            onClick={() => setShowWhatsNew(value => !value)}
            aria-expanded={showWhatsNew}
          >
            {showWhatsNew ? 'Hide What’s New' : `What’s New (v${APP_VERSION})`}
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={onOpenOnboarding}
          >
            Explore MyDesk
          </button>
        </div>
      </div>

      <p className="settings-description">
        Reopen the 6-step introduction whenever you want a quick refresher on shortcuts, Global Search, personal quotes, or backups.
      </p>

      {showWhatsNew && (
        <div className="getting-started-whats-new" role="region" aria-label="What's New release summary">
          <div className="getting-started-whats-new-header">
            <strong>v{WHATS_NEW_RELEASE.version} — {WHATS_NEW_RELEASE.title}</strong>
          </div>
          <ul>
            {WHATS_NEW_RELEASE.items.map(item => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="getting-started-grid">
        <article className="getting-started-panel">
          <h3>Keyboard shortcuts</h3>
          <ul className="getting-started-shortcut-list">
            {SHORTCUT_GUIDE_ITEMS.map(item => (
              <li key={item.id}>
                <div>
                  <strong>{item.label}</strong>
                  <small>{item.note}</small>
                </div>
                <kbd>{item.id === 'in-app-search' ? item.fallback : formatShortcut(globalShortcuts?.[item.id], item.fallback)}</kbd>
              </li>
            ))}
          </ul>
        </article>

        <article className="getting-started-panel">
          <div className="getting-started-panel-heading">
            <h3>Global Search &amp; commands</h3>
            {onOpenSearch && (
              <button type="button" className="calendar-today getting-started-mini-btn" onClick={onOpenSearch}>
                Open Search
              </button>
            )}
          </div>
          <p className="getting-started-panel-note">
            Search finds existing tasks, notes, reminders, events, goals, and activity. Try typing commands such as:
          </p>
          <ul className="getting-started-example-list">
            {GLOBAL_SEARCH_EXAMPLES.map(example => (
              <li key={example.query}>
                <code>&ldquo;{example.query}&rdquo;</code>
                <span>{example.action}</span>
              </li>
            ))}
          </ul>
        </article>

        <article className="getting-started-panel">
          <h3>{BACKUP_EXPORT_SUMMARY.backup.title}</h3>
          <p className="getting-started-panel-note">{BACKUP_EXPORT_SUMMARY.backup.description}</p>
          <h3 className="getting-started-subhead">{BACKUP_EXPORT_SUMMARY.export.title}</h3>
          <p className="getting-started-panel-note">{BACKUP_EXPORT_SUMMARY.export.description}</p>
        </article>

        <article className="getting-started-panel">
          <h3>Custom motivational quotes</h3>
          <p className="getting-started-panel-note">
            On the Dashboard quote card, select the <strong>+</strong> button to add your own quote (up to 240 characters, saved locally on this device). Use the <strong>→</strong> button to cycle through built-in and personal quotes.
          </p>
          <p className="getting-started-credit">
            MyDesk v{APP_VERSION} · {PROJECT_ATTRIBUTION}
          </p>
        </article>
      </div>
    </section>
  )
}
