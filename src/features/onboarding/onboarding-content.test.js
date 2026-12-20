import assert from 'node:assert/strict'
import test from 'node:test'
import { createCommandRegistry, matchCommands } from '../search/command-registry.js'
import {
  GLOBAL_SEARCH_EXAMPLES,
  ONBOARDING_STEPS,
  PROJECT_ATTRIBUTION,
  createOnboardingState,
  isValidOnboardingState,
  shouldShowOnboarding,
} from './onboarding-content.js'

test('onboarding displays only on fresh launch and preserves completion across updates', () => {
  assert.equal(shouldShowOnboarding({ settingsReady: false, onboardingState: null, userProfile: null }), false)
  assert.equal(shouldShowOnboarding({ settingsReady: true, onboardingState: null, userProfile: null }), true)

  const completed = createOnboardingState({ skipped: false, completedAt: '2026-12-19T12:00:00.000Z' })
  assert.equal(isValidOnboardingState(completed), true)
  assert.equal(shouldShowOnboarding({ settingsReady: true, onboardingState: completed, userProfile: null }), false)

  const skipped = createOnboardingState({ skipped: true, completedAt: '2026-12-19T12:05:00.000Z' })
  assert.equal(isValidOnboardingState(skipped), true)
  assert.equal(shouldShowOnboarding({ settingsReady: true, onboardingState: skipped, userProfile: null }), false)

  // Existing upgraded users with a saved profile are not forced back through onboarding.
  assert.equal(
    shouldShowOnboarding({
      settingsReady: true,
      onboardingState: null,
      userProfile: { name: 'Alex', birthday: '1995-04-10' },
    }),
    false,
  )
})

test('onboarding step examples match actual Global Search commands and include attribution', () => {
  assert.equal(ONBOARDING_STEPS.length, 6)
  assert.equal(PROJECT_ATTRIBUTION, 'Made by Harshit Dandhare')

  const noop = () => {}
  const commands = createCommandRegistry({
    navigate: noop,
    openTasksView: noop,
    openGoals: noop,
    openTimeline: noop,
    openCreateTask: noop,
    createNote: noop,
    openCreateReminder: noop,
    openCreateEvent: noop,
    startFocus: noop,
    showTodayTasks: noop,
  })

  for (const example of GLOBAL_SEARCH_EXAMPLES) {
    const matches = matchCommands(commands, example.query)
    assert.ok(matches.length > 0, `Expected command match for "${example.query}"`)
  }
})
