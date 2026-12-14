import { dayInTimezone } from './isoDay'
import type { NamedNight } from './validatedNights'
import { CHANGES_PAGE_DAYS, changesWithin, whatChanged, type ChangeLogRow } from './whatChanged'

// ── The phone home's three numbers (board site-alive-dec14, E; the user,
// Dec 14: "our most alive and trust building thing we have that we don't
// really flex much today") ─────────────────────────────────────────────────
// Places, checked today, updates in 30 days ("changes" here). Places is
// what All places lists (allPlaces.ts). Each of the last two is the
// count of what its page on Activity lists, read the same way, so a visitor
// who taps it finds that many there (the user: "people would like to see
// proof of numbers"):
// - checked today: the places tonight's "What was validated" page names,
//   once each however many groups it's in. Before tonight's checks have
//   run, there is no number (the board: hidden, never a low one).
// - changes in 30 days: What changed's own list, before it folds a day's
//   new events into one row (ChangesScreen).
// Pure: /api/counts reads the stores.

export type SiteCounts = {
  places: number
  /** Null until tonight's checks have validated something. */
  checkedToday: { count: number; night: string } | null
  changes: number
}

/** The places a night validated, each once. */
export function placesChecked(night: Pick<NamedNight, 'groups'>): number {
  return new Set(night.groups.flatMap((g) => g.places.map((p) => p.id))).size
}

export function siteCounts(input: {
  places: number
  nights: readonly NamedNight[]
  log: readonly ChangeLogRow[]
  now: number
  timezone: string
}): SiteCounts {
  const today = dayInTimezone(input.timezone, input.now)
  const night = input.nights.find((n) => n.key === today)
  const count = night ? placesChecked(night) : 0
  return {
    places: input.places,
    checkedToday: night && count > 0 ? { count, night: night.key } : null,
    changes: changesWithin(whatChanged(input.log, input.timezone), input.now, CHANGES_PAGE_DAYS).length,
  }
}
