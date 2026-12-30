import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { consumeBackReveal, markBackReveal } from './backReveal'

// A screen's own ‹ says a slide is coming just before it goes back, and
// the screen shown next plays it, once.
describe('the slide a ‹ asks for', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    consumeBackReveal()
  })
  afterEach(() => vi.useRealTimers())

  it('is there for the next screen shown, once', () => {
    expect(consumeBackReveal()).toBe(false)
    markBackReveal()
    expect(consumeBackReveal()).toBe(true)
    expect(consumeBackReveal()).toBe(false)
  })

  // A place opened from a search: its ‹ goes back to the search, which
  // plays nothing. The list shown a minute later mustn't slide for it.
  it('goes stale: a ‹ that led somewhere else doesn’t slide whatever is shown later', () => {
    markBackReveal()
    vi.advanceTimersByTime(1500)
    expect(consumeBackReveal()).toBe(false)
  })
})
