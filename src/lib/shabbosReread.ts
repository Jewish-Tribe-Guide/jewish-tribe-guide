import { localParts } from './eruv'
import { readSchedules, type SpecialSchedule } from './schedules'

// ── Friday afternoon: a shul's Shabbos times, read again (Dec 4) ────────────
// The morning run reads a shul's page at 7:00. Lower Merion put its Shabbos
// times up later that Friday, and last week its Shabbos part was filed only
// on Saturday's read, after Shabbos had started. So on a Friday, from noon
// until an hour before candle lighting, the shuls still without this
// Shabbos are read again every hour (/api/cron/shabbos-times), as the eruv's
// page is read again on a Friday (eruv.ts). The AI reads a page only when it
// changed (listingPageRun.ts), and what it files is emailed to the admins
// at once, so they can approve it the same day. Pure: the rules alone.

/** When /api/cron/shabbos-times runs, UTC: vercel.json's schedule, kept the
 *  same by a test. Every hour of Friday and Saturday UTC, so a community's
 *  Friday afternoon falls inside it wherever it is in the Americas. */
export const SHABBOS_REREAD_CRON = '0 * * * 5,6'

/** No re-read starts in the last hour before candle lighting: an admin
 *  needs time to approve what one files. */
export const STOP_BEFORE_CANDLES_MIN = 60

/** Re-reads start at noon, local. */
export const START_AT_MIN = 12 * 60

/** Whether `now` is in a Friday's re-read hours where the community is:
 *  a Friday, from noon until an hour before candle lighting. Without
 *  today's candle lighting (Hebcal unreachable) it isn't: no read is better
 *  than one past the time anyone could use it. */
export function inRereadHours(now: Date, tz: string, candlesToday: number | null): boolean {
  const { minutes, weekday } = localParts(now, tz)
  if (weekday !== 5 || candlesToday === null) return false
  return minutes >= START_AT_MIN && minutes < candlesToday - STOP_BEFORE_CANDLES_MIN
}

/** The Shabbos coming (Saturday's date), from a date: that day on a Saturday. */
export function comingSaturday(date: string): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7))
  return d.toISOString().slice(0, 10)
}

const speaksForShabbos = (s: SpecialSchedule) => s.kind === 'week' && (!s.parts || s.parts.includes('shabbos'))

/** Whether these schedules give the Shabbos on `saturday`: a week covering
 *  it that speaks for Shabbos (all of it, or its Shabbos part), from any
 *  source. */
export function givesShabbos(raw: unknown, saturday: string): boolean {
  return readSchedules(raw).some((s) => speaksForShabbos(s) && s.from <= saturday && s.to >= saturday)
}

/** Whether the shul's own pages gave a Shabbos before this one: a week read
 *  off its website (postedBy 'website') that covered an earlier Saturday and
 *  spoke for it. A shul whose pages never have isn't read again: its page
 *  has nothing to wait for (the user, Dec 4). */
export function gaveShabbosBefore(raw: unknown, saturday: string): boolean {
  return readSchedules(raw).some((s) => s.postedBy === 'website' && speaksForShabbos(s) && s.from < saturday && earlierSaturdayIn(s, saturday))
}

function earlierSaturdayIn(s: Pick<SpecialSchedule, 'from' | 'to'>, saturday: string): boolean {
  const first = comingSaturday(s.from)
  return first <= s.to && first < saturday
}

/** Whether a shul's page is read again this Friday: its listing has no
 *  Shabbos for this week, none waits in To do, and its pages have given
 *  one before. `waiting`: the schedules of each suggestion pending for it. */
export function needsShabbosReread({ schedules, waiting, saturday }: { schedules: unknown; waiting: readonly unknown[]; saturday: string }): boolean {
  if (givesShabbos(schedules, saturday)) return false
  if (waiting.some((w) => givesShabbos(w, saturday))) return false
  return gaveShabbosBefore(schedules, saturday)
}
