import { useEffect, useMemo, useRef, useState } from 'react'
import { matchCommands } from '../features/search/command-registry.js'
import { parseIntent } from '../features/search/intent-parser.js'
import { runLocalSearch } from '../features/search/local-search.js'

const RECENT_SEARCHES_KEY = 'mydesk-recent-searches'
const MAX_RECENT_SEARCHES = 5

const CATEGORY_ICONS = {
  intent: 'spark',
  command: 'arrow',
  tasks: 'check',
  subtasks: 'check',
  notes: 'note',
  reminders: 'bell',
  events: 'calendar',
  goals: 'spark',
  focus: 'clock',
  wellbeing: 'spark',
  activity: 'clock',
}

function readRecentSearches() {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) || '[]')
    return Array.isArray(saved) ? saved.filter(item => typeof item === 'string' && item.trim()).slice(0, MAX_RECENT_SEARCHES) : []
  } catch {
    return []
  }
}

function saveRecentSearch(query) {
  const trimmed = String(query || '').trim()
  if (!trimmed) return
  try {
    const next = [trimmed, ...readRecentSearches().filter(item => item.toLowerCase() !== trimmed.toLowerCase())]
      .slice(0, MAX_RECENT_SEARCHES)
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage quota errors for recent search history.
  }
}

function splitShortcutKeys(shortcut) {
  return String(shortcut || '')
    .replaceAll('Control', 'Ctrl')
    .replaceAll('Super', 'Win')
    .split(/\s*\+\s*/)
    .filter(Boolean)
}

function Keycaps({ shortcut, className = '' }) {
  const keys = splitShortcutKeys(shortcut)
  if (!keys.length) return null
  return (
    <span className={`palette-keycaps ${className}`}>
      {keys.map((key, idx) => (
        <kbd key={`${key}-${idx}`}>{key}</kbd>
      ))}
    </span>
  )
}

function stripMarkdownPreview(value) {
  return String(value || '')
    .replace(/```[\s\S]*?```/g, '[code block]')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/(\*\*|__|\*|_|`)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim()
}

function HighlightedText({ text, query }) {
  const content = String(text || '')
  const needle = String(query || '').trim()
  if (!needle) return content
  const lower = content.toLowerCase()
  const idx = lower.indexOf(needle.toLowerCase())
  if (idx === -1) return content
  return (
    <>
      {content.slice(0, idx)}
      <mark className="palette-mark">
        {content.slice(idx, idx + needle.length)}
      </mark>
      {content.slice(idx + needle.length)}
    </>
  )
}

function resolvePreview(item, localData) {
  if (!item) return null
  if (item.preview) return item.preview

  if (item.category === 'tasks' && Array.isArray(localData?.tasks)) {
    const match = localData.tasks.find(task => task.title === item.title)
    if (match) {
      return {
        type: 'Task',
        title: match.title || item.title,
        status: match.done || match.status === 'completed' ? 'Completed' : (match.status || 'Pending'),
        meta: [
          match.priority ? `${match.priority} priority` : '',
          match.dueDate ? `Due ${match.dueDate}` : '',
          match.category || '',
          match.goal ? `Goal: ${match.goal}` : '',
        ].filter(Boolean),
        body: match.description || match.notes || item.subtitle || '',
        subtasks: Array.isArray(match.subtasks) ? match.subtasks.slice(0, 6) : [],
        tags: Array.isArray(match.tags) ? match.tags : [],
      }
    }
  }

  if (item.category === 'notes' && Array.isArray(localData?.notes)) {
    const match = localData.notes.find(note => note.id === item.action?.id || note.title === item.title)
    if (match) {
      return {
        type: 'Note',
        title: match.title || item.title,
        status: match.archived ? 'Archived' : (match.pinned ? 'Pinned' : ''),
        meta: [
          match.category || '',
          match.updatedAt ? `Updated ${String(match.updatedAt).slice(0, 10)}` : '',
        ].filter(Boolean),
        body: String(match.body || '').slice(0, 560),
        tags: Array.isArray(match.tags) ? match.tags : [],
      }
    }
  }

  if (item.category === 'events' && Array.isArray(localData?.events)) {
    const match = localData.events.find(event => event.title === item.title)
    if (match) {
      return {
        type: 'Event',
        title: match.title || item.title,
        status: match.category || 'Event',
        meta: [
          match.date || '',
          match.startTime && match.endTime ? `${match.startTime}–${match.endTime}` : (match.startTime || 'All day'),
          match.repeat && match.repeat !== 'none' ? `Repeats ${match.repeat}` : '',
        ].filter(Boolean),
        body: match.notes || item.subtitle || '',
      }
    }
  }

  return {
    type: item.badge || item.groupLabel || 'Item',
    title: item.title,
    status: item.category === 'command' || item.category === 'intent' ? 'Command' : '',
    meta: [item.groupLabel].filter(Boolean),
    body: item.subtitle || '',
    shortcut: item.shortcut || '',
  }
}

export default function GlobalSearchPalette({
  Icon,
  commands,
  localData,
  onExecuteResult,
  onClose,
  embedded = false,
  shortcutLabel = 'Ctrl+Alt+P',
  focusSignal = 0,
}) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [searchResult, setSearchResult] = useState({
    query: '',
    groups: [],
    totalCount: 0,
    categoryErrors: {},
    recentItems: [],
    dateQuery: null,
  })
  const [loading, setLoading] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [recentSearches, setRecentSearches] = useState(readRecentSearches)
  const inputRef = useRef(null)
  const activeItemRef = useRef(null)

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [focusSignal])

  useEffect(() => {
    let active = true
    const trimmed = query.trim()

    const executeSearch = async () => {
      try {
        if (window.mydesk?.search?.query) {
          const response = await window.mydesk.search.query(trimmed, { limitPerCategory: 6 })
          if (active) {
            setSearchResult(response)
            setSearchError('')
          }
        } else {
          const response = runLocalSearch(trimmed, localData, 6)
          if (active) {
            setSearchResult(response)
            setSearchError('')
          }
        }
      } catch (error) {
        console.error('Global search failed:', error)
        if (active) setSearchError(`Search failed: ${error.message}`)
      } finally {
        if (active) setLoading(false)
      }
    }

    if (!trimmed) {
      void executeSearch()
      return () => { active = false }
    }

    const timer = window.setTimeout(() => {
      if (active) setLoading(true)
      void executeSearch()
    }, 100)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [query, localData, focusSignal])

  const parsedIntent = useMemo(() => parseIntent(query), [query])
  const matchedCommands = useMemo(() => {
    const trimmed = query.trim()
    if (!trimmed) return commands.slice(0, 6)
    return matchCommands(commands, trimmed).slice(0, 5)
  }, [commands, query])

  const commandById = useMemo(() => new Map(commands.map(cmd => [cmd.id, cmd])), [commands])

  const flatItems = useMemo(() => {
    const items = []
    const trimmed = query.trim()

    if (trimmed && parsedIntent && commandById.has(parsedIntent.commandId)) {
      const cmd = commandById.get(parsedIntent.commandId)
      items.push({
        key: `intent-${cmd.id}`,
        groupLabel: 'Suggested action',
        category: 'intent',
        title: parsedIntent.label,
        subtitle: parsedIntent.description,
        badge: cmd.category,
        shortcut: cmd.shortcut || '',
        preview: {
          type: 'Quick Action',
          title: parsedIntent.label,
          status: cmd.category,
          meta: ['Instant command'],
          body: parsedIntent.description,
          shortcut: cmd.shortcut || '',
        },
        run: () => {
          saveRecentSearch(trimmed)
          cmd.execute(parsedIntent.params)
          onClose()
        },
      })
    }

    for (const cmd of matchedCommands) {
      if (parsedIntent && cmd.id === parsedIntent.commandId && trimmed) continue
      items.push({
        key: `cmd-${cmd.id}`,
        groupLabel: 'Commands',
        category: 'command',
        title: cmd.name,
        subtitle: cmd.description,
        badge: cmd.category,
        shortcut: cmd.shortcut || '',
        preview: {
          type: 'Command',
          title: cmd.name,
          status: cmd.category,
          meta: cmd.aliases?.length ? [`Also: ${cmd.aliases.slice(0, 2).join(', ')}`] : [],
          body: cmd.description,
          shortcut: cmd.shortcut || '',
        },
        run: () => {
          if (trimmed) saveRecentSearch(trimmed)
          cmd.execute({})
          onClose()
        },
      })
    }

    if (!trimmed && recentSearches.length > 0) {
      for (const term of recentSearches) {
        items.push({
          key: `recent-query-${term}`,
          groupLabel: 'Recent searches',
          category: 'activity',
          title: term,
          subtitle: 'Search again',
          badge: 'Recent',
          run: () => setQuery(term),
        })
      }
    }

    if (!trimmed && searchResult.recentItems?.length > 0) {
      for (const item of searchResult.recentItems) {
        items.push({
          key: item.key,
          groupLabel: item.category === 'tasks' ? 'Tasks' : item.category === 'notes' ? 'Notes' : 'Recent items',
          category: item.category,
          title: item.title,
          subtitle: item.subtitle,
          badge: item.badge,
          action: item.action,
          preview: item.preview,
          run: () => {
            onExecuteResult(item.action)
            onClose()
          },
        })
      }
    }

    if (trimmed) {
      for (const group of searchResult.groups) {
        for (const item of group.items) {
          items.push({
            key: item.key,
            groupLabel: group.label,
            category: item.category,
            title: item.title,
            subtitle: item.subtitle,
            badge: item.badge,
            action: item.action,
            preview: item.preview,
            run: () => {
              saveRecentSearch(trimmed)
              onExecuteResult(item.action)
              onClose()
            },
          })
        }
      }
    }

    return items
  }, [query, parsedIntent, commandById, matchedCommands, recentSearches, searchResult, onExecuteResult, onClose])

  const clampedIndex = flatItems.length ? Math.min(activeIndex, flatItems.length - 1) : 0
  const activeItem = flatItems[clampedIndex] || null
  const activePreview = useMemo(() => resolvePreview(activeItem, localData), [activeItem, localData])

  useEffect(() => {
    activeItemRef.current?.scrollIntoView({ block: 'nearest' })
  }, [clampedIndex])

  const groupedSections = useMemo(() => {
    const sections = []
    for (let index = 0; index < flatItems.length; index += 1) {
      const item = flatItems[index]
      let section = sections.find(existing => existing.label === item.groupLabel)
      if (!section) {
        section = { label: item.groupLabel, items: [] }
        sections.push(section)
      }
      section.items.push({ ...item, index })
    }
    return sections
  }, [flatItems])

  function handleQueryChange(nextQuery) {
    setQuery(nextQuery)
    setActiveIndex(0)
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
      return
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
      if (document.activeElement !== inputRef.current) {
        event.preventDefault()
        inputRef.current?.focus()
        inputRef.current?.select()
      }
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (flatItems.length) setActiveIndex(current => (current + 1) % flatItems.length)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (flatItems.length) setActiveIndex(current => (current - 1 + flatItems.length) % flatItems.length)
      return
    }
    if (event.key === 'Home' && flatItems.length && document.activeElement !== inputRef.current) {
      event.preventDefault()
      setActiveIndex(0)
      return
    }
    if (event.key === 'End' && flatItems.length && document.activeElement !== inputRef.current) {
      event.preventDefault()
      setActiveIndex(flatItems.length - 1)
      return
    }
    if (event.key === 'Enter' && activeItem) {
      event.preventDefault()
      activeItem.run()
      setRecentSearches(readRecentSearches())
    }
  }

  const categoryErrors = Object.entries(searchResult.categoryErrors || {})
  const subtasksDone = activePreview?.subtasks?.filter(sub => sub.done).length || 0

  const dialog = (
    <section
      className={`command-palette palette-v2 ${embedded ? 'command-palette-embedded' : ''}`}
      role="dialog"
      aria-modal={embedded ? undefined : 'true'}
      aria-labelledby="global-search-title"
      onKeyDown={handleKeyDown}
    >
      <div className="palette-header">
        <div className="palette-header-left">
          <h2 id="global-search-title">Command Palette</h2>
          {searchResult.dateQuery && (
            <span className="palette-date-hint">Date: {searchResult.dateQuery}</span>
          )}
        </div>
        <div className="palette-header-right">
          {shortcutLabel && <Keycaps shortcut={shortcutLabel} />}
          <button type="button" className="palette-close-btn" onClick={onClose} aria-label="Close command palette">
            <kbd>Esc</kbd>
          </button>
        </div>
      </div>

      <label className="palette-search-bar">
        <Icon name="search" size={16} />
        <input
          ref={inputRef}
          value={query}
          onChange={event => handleQueryChange(event.target.value)}
          placeholder="Search tasks, notes, events, or type a command…"
          aria-label="Global search and commands"
        />
        {query && (
          <button
            type="button"
            className="palette-clear-btn"
            onClick={() => {
              handleQueryChange('')
              inputRef.current?.focus()
            }}
            aria-label="Clear search"
          >
            Clear
          </button>
        )}
      </label>

      {searchError && (
        <p className="palette-error" role="alert">{searchError}</p>
      )}

      {categoryErrors.length > 0 && (
        <div className="palette-warn" role="status">
          {categoryErrors.map(([key, msg]) => (
            <div key={key}>{msg}</div>
          ))}
        </div>
      )}

      <div className="palette-split">
        <div className="command-palette-results palette-list-pane" role="listbox" aria-label="Search results">
          {groupedSections.map(section => (
            <div key={section.label} className="palette-group">
              <div className="palette-group-label">
                <span>{section.label}</span>
                <small>{section.items.length}</small>
              </div>
              {section.items.map(item => {
                const selected = item.index === clampedIndex
                return (
                  <button
                    key={item.key}
                    ref={selected ? activeItemRef : null}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`palette-row${selected ? ' command-palette-first is-selected' : ''}`}
                    onMouseEnter={() => setActiveIndex(item.index)}
                    onClick={() => {
                      item.run()
                      setRecentSearches(readRecentSearches())
                    }}
                  >
                    <span className="palette-row-icon">
                      <Icon name={CATEGORY_ICONS[item.category] || 'search'} size={15} />
                    </span>
                    <span className="palette-row-copy">
                      <strong>
                        <HighlightedText text={item.title} query={query} />
                      </strong>
                      {item.subtitle && (
                        <small>
                          <HighlightedText text={item.subtitle} query={query} />
                        </small>
                      )}
                    </span>
                    {item.shortcut ? (
                      <Keycaps shortcut={item.shortcut} className="palette-row-keys" />
                    ) : item.badge ? (
                      <span className="palette-row-badge">{item.badge}</span>
                    ) : null}
                  </button>
                )
              })}
            </div>
          ))}

          {loading && query.trim() && (
            <div className="palette-skeleton" aria-label="Searching">
              <div className="skeleton-shimmer" />
              <div className="skeleton-shimmer" />
              <div className="skeleton-shimmer" />
            </div>
          )}

          {!loading && query.trim() && flatItems.length === 0 && (
            <div className="palette-empty">
              <p>No matches for “{query.trim()}”</p>
              <span>Try a keyword, a date like “December 15”, or “Start focus”.</span>
            </div>
          )}
        </div>

        <aside className="palette-preview-pane" aria-label="Selected item preview">
          {activePreview ? (
            <div key={activeItem?.key || 'preview'} className="palette-preview-card">
              <div className="palette-preview-kicker">
                <span className="palette-preview-icon">
                  <Icon name={CATEGORY_ICONS[activeItem?.category] || 'spark'} size={14} />
                </span>
                <span>{activePreview.type}</span>
                {activePreview.status && activePreview.status !== activePreview.type && (
                  <>
                    <i aria-hidden="true">·</i>
                    <span>{activePreview.status}</span>
                  </>
                )}
              </div>

              <h3>{activePreview.title}</h3>

              {activePreview.meta?.length > 0 && (
                <div className="palette-preview-meta">
                  {activePreview.meta.map((entry, idx) => (
                    <span key={`${entry}-${idx}`}>{entry}</span>
                  ))}
                </div>
              )}

              {activePreview.body ? (
                <p className="palette-preview-body">
                  {stripMarkdownPreview(activePreview.body)}
                </p>
              ) : (
                <p className="palette-preview-body is-muted">
                  No additional details recorded yet.
                </p>
              )}

              {activePreview.subtasks?.length > 0 && (
                <div className="palette-preview-subtasks">
                  <header>
                    <span>Subtasks</span>
                    <small>{subtasksDone}/{activePreview.subtasks.length}</small>
                  </header>
                  <ul>
                    {activePreview.subtasks.map(sub => (
                      <li key={sub.id || sub.title} className={sub.done ? 'is-done' : undefined}>
                        <i aria-hidden="true">{sub.done ? '✓' : '○'}</i>
                        <span>{sub.title}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {activePreview.tags?.length > 0 && (
                <div className="palette-preview-tags">
                  {activePreview.tags.map(tag => (
                    <span key={tag}>#{tag}</span>
                  ))}
                </div>
              )}

              <div className="palette-preview-cta">
                <button
                  type="button"
                  onClick={() => {
                    activeItem?.run()
                    setRecentSearches(readRecentSearches())
                  }}
                >
                  <span>{activeItem?.category === 'command' || activeItem?.category === 'intent' ? 'Run command' : 'Open item'}</span>
                  <kbd>↵</kbd>
                </button>
                {activePreview.shortcut && <Keycaps shortcut={activePreview.shortcut} />}
              </div>
            </div>
          ) : (
            <div className="palette-preview-empty">
              <Icon name="search" size={20} />
              <p>Select a command or item to preview its details before opening.</p>
            </div>
          )}
        </aside>
      </div>

      <footer className="palette-footer">
        <div className="palette-footer-hints">
          <span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span>
          <span><kbd>↵</kbd> Open</span>
          <span><kbd>Ctrl</kbd><kbd>A</kbd> Select all</span>
        </div>
        <span>Press <kbd>Esc</kbd> to dismiss</span>
      </footer>
    </section>
  )

  if (embedded) return dialog

  return (
    <div
      className="command-palette-backdrop"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      {dialog}
    </div>
  )
}
