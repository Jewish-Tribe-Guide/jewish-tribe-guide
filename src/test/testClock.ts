// ─────────────────────────────────────────────────────────────────────────────
// The unit suite's clock: every test file starts at the same moment.
//
// A test that reads the real clock passes until the calendar moves under
// it. Four did on Dec 28, 2026, each found by failing a check on a change
// that had nothing to do with it: a listing's "Checked Sep 29" gained
// "Still right?" at ninety days, and a week view started on a new day.
// Run with the clock moved 100 and 190 days on, ten more failed (You's
// updates, a join link's date, Google's "last updated").
//
// So the suite doesn't run on the machine's clock. Each file begins at
// TEST_NOW and time passes from there as it really does, so a wait or a
// timeout still takes its time. A test about a moment sets its own
// (vi.setSystemTime), which starts from here too. A Monday morning in New
// York, an ordinary weekday: 16:00 UTC.
//
// src/test/testClock.test.ts fails if this stops applying.
// ─────────────────────────────────────────────────────────────────────────────

export const TEST_NOW = '2026-12-28T16:00:00.000Z'

const INSTALLED = Symbol.for('jtg.testClock')

/** Replaces Date with one that began at TEST_NOW when this was called. */
export function installTestClock(): void {
  const Real = (Date as unknown as Record<symbol, DateConstructor | undefined>)[INSTALLED] ?? Date
  const offset = Real.parse(TEST_NOW) - Real.now()
  class TestDate extends Real {
    constructor(...given: unknown[]) {
      if (given.length === 0) super(Real.now() + offset)
      else super(...(given as ConstructorParameters<DateConstructor>))
    }
    static now(): number {
      return Real.now() + offset
    }
  }
  Object.defineProperty(TestDate, INSTALLED, { value: Real })
  Object.defineProperty(TestDate, 'name', { value: 'Date' })
  globalThis.Date = TestDate as unknown as DateConstructor
}
