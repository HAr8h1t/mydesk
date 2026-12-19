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
      <mark className="rounded px-0.5 bg-[#ed8c69]/25 text-inherit font-semibold">
        {content.slice(idx, idx + needle.length)}
      </mark>
      {content.slice(idx + needle.length)}
    </>
  )
}

export default function GlobalSearchPalette({
  Icon,
  commands,
  localData,
  onExecuteResult,
  onClose,
  embedded = false,
  shortcutLabel = '',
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
      executeSearch()
      return () => { active = false }
    }

    setLoading(true)
    const timer = window.setTimeout(executeSearch, 120)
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
        groupLabel: trimmed ? 'Commands' : 'Suggested actions',
        category: 'command',
        title: cmd.name,
        subtitle: cmd.description,
        badge: cmd.category,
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
          groupLabel: 'Recent items',
          category: item.category,
          title: item.title,
          subtitle: item.subtitle,
          badge: item.badge,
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

  useEffect(() => {
    setActiveIndex(0)
  }, [query, searchResult.totalCount])

  useEffect(() => {
    activeItemRef.current?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  const groupedSections = useMemo(() => {
    const sections = []
    for (let index = 0; index < flatItems.length; index += 1) {
      const item = flatItems[index]
      let section = sections[sections.length - 1]
      if (!section || section.label !== item.groupLabel) {
        section = { label: item.groupLabel, items: [] }
        sections.push(section)
      }
      section.items.push({ ...item, index })
    }
    return sections
  }, [flatItems])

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
    if (event.key === 'Enter' && flatItems[activeIndex]) {
      event.preventDefault()
      flatItems[activeIndex].run()
      setRecentSearches(readRecentSearches())
    }
  }

  const categoryErrors = Object.entries(searchResult.categoryErrors || {})

  const dialog = (
    <section
      className={`command-palette ${embedded ? 'command-palette-embedded' : ''}`}
      role="dialog"
      aria-modal={embedded ? undefined : 'true'}
      aria-labelledby="global-search-title"
      onKeyDown={handleKeyDown}
    >
      <div className="flex items-center justify-between px-5 pt-4 pb-2.5">
        <h2 id="global-search-title" className="m-0 text-xs font-semibold tracking-wider uppercase opacity-70">
          Global Search &amp; Commands
        </h2>
        <div className="flex items-center gap-2">
          {searchResult.dateQuery && (
            <span className="text-[11px] opacity-70">Date filter: {searchResult.dateQuery}</span>
          )}
          {shortcutLabel && (
            <kbd className="text-[10px] px-1.5 py-0.5 rounded border border-[var(--studio-border)] opacity-75">
              {shortcutLabel}
            </kbd>
          )}
        </div>
      </div>

        <label className="mx-3.5 mb-2 flex items-center gap-2.5 px-3 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-soft)]">
          <Icon name="search" size={17} />
          <input
            ref={inputRef}
            className="w-full h-11 bg-transparent border-0 outline-0 text-sm"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Search tasks, notes, dates, or type a command…"
            aria-label="Global search and commands"
          />
          {query && (
            <button
              type="button"
              className="text-xs opacity-60 hover:opacity-100 px-1.5 py-0.5 rounded"
              onClick={() => {
                setQuery('')
                inputRef.current?.focus()
              }}
              aria-label="Clear search"
            >
              Clear
            </button>
          )}
        </label>

        {searchError && (
          <p className="mx-4 mb-2 text-xs text-red-500" role="alert">{searchError}</p>
        )}

        {categoryErrors.length > 0 && (
          <div className="mx-4 mb-2 text-xs text-amber-600" role="status">
            {categoryErrors.map(([key, msg]) => (
              <div key={key}>{msg}</div>
            ))}
          </div>
        )}

        <div className="command-palette-results" role="listbox" aria-label="Search results">
          {groupedSections.map(section => (
            <div key={section.label} className="mb-2 last:mb-0">
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider opacity-55">
                {section.label}
              </div>
              {section.items.map(item => {
                const selected = item.index === activeIndex
                return (
                  <button
                    key={item.key}
                    ref={selected ? activeItemRef : null}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left transition-colors ${selected ? 'command-palette-first' : ''}`}
                    onMouseEnter={() => setActiveIndex(item.index)}
                    onClick={() => {
                      item.run()
                      setRecentSearches(readRecentSearches())
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="shrink-0 opacity-70">
                        <Icon name={CATEGORY_ICONS[item.category] || 'search'} size={15} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium truncate">
                          <HighlightedText text={item.title} query={query} />
                        </div>
                        {item.subtitle && (
                          <div className="text-[11px] opacity-65 truncate">
                            <HighlightedText text={item.subtitle} query={query} />
                          </div>
                        )}
                      </div>
                    </div>
                    {item.badge && (
                      <span className="shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 opacity-80">
                        {item.badge}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          ))}

          {loading && query.trim() && (
            <p className="px-3 py-4 text-xs opacity-60 text-center">Searching…</p>
          )}

          {!loading && query.trim() && flatItems.length === 0 && (
            <div className="px-4 py-8 text-center">
              <p className="text-sm font-medium">No matches for “{query.trim()}”</p>
              <p className="text-xs opacity-65 mt-1">
                Try a different keyword, a date like “December 15”, or a command like “Create task”.
              </p>
            </div>
          )}
        </div>

        <footer className="flex items-center justify-between px-4 py-2.5 border-t border-[var(--studio-border)] text-[11px] opacity-70">
          <div className="flex items-center gap-3">
            <span><kbd>↑↓</kbd> Navigate</span>
            <span><kbd>↵</kbd> Open</span>
            <span><kbd>Ctrl+A</kbd> Select</span>
          </div>
          <button type="button" onClick={onClose} className="hover:opacity-100">
            <kbd>Esc</kbd>
          </button>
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
