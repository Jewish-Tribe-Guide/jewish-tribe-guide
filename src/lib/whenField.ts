import { addDays } from './isoDay'
import { clockMinutes, clockText } from './minyanText'

// ── When and Hosted by, two field types (Dec 5, boards N1–N8) ───────────────
// An event is its own listing, on a page an admin made (Events, hidden until
// shown). Two kinds of field make a page's listings dated things:
//
//   when   { date: "2026-12-09", start?: "19:30", end?: "21:00" }
//          A page with a When field lists its listings by day, soonest
//          first, and leaves out the ones gone by.
//   host   { id, name }: the place putting it on, a listing on any page.
//          Optional. The host's listing says "Events here · N coming up".
//
// Stored as given and read through readWhen / readHost, so an odd shape
// still reads and nothing that isn't one is ever shown.

export type When = { date: string; start?: string; end?: string }
export type Host = { id: string; name: string }

const DAY = /^\d{4}-\d{2}-\d{2}$/

function day(v: unknown): string | undefined {
  if (typeof v !== 'string' || !DAY.test(v.trim())) return undefined
  const d = v.trim()
  return new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d ? d : undefined
}

/** A time as "19:30": from "19:30", "7:30 PM" or "7pm". */
function time(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined
  const m = clockMinutes(v)
  return m === null ? undefined : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** A When in its checked shape, or null: it has a real date at least. */
export function readWhen(v: unknown): When | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const o = v as Record<string, unknown>
  const date = day(o.date)
  if (!date) return null
  const when: When = { date }
  const start = time(o.start)
  const end = time(o.end)
  if (start) when.start = start
  if (end && (!start || end > start)) when.end = end
  return when
}

/** A Hosted by in its checked shape, or null for none. */
export function readHost(v: unknown): Host | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const o = v as Record<string, unknown>
  const id = typeof o.id === 'string' ? o.id.trim().slice(0, 64) : ''
  const name = typeof o.name === 'string' ? o.name.replace(/\s+/g, ' ').trim().slice(0, 160) : ''
  return id && name ? { id, name } : null
}

export const sameWhen = (a: unknown, b: unknown) => JSON.stringify(readWhen(a)) === JSON.stringify(readWhen(b))
export const sameHost = (a: unknown, b: unknown) => (readHost(a)?.id ?? null) === (readHost(b)?.id ?? null)

const DAY_TEXT = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

/** "Wed, Dec 9". */
export function whenDayText(date: string): string {
  return DAY_TEXT.format(new Date(`${date}T12:00:00Z`))
}

const clock = (t: string) => clockText(clockMinutes(t) ?? 0)

/** "7:30 PM–9 PM", "7:30 PM", or empty when it gives no time. */
export function whenTimeText(w: Pick<When, 'start' | 'end'>): string {
  if (!w.start) return w.end ? `until ${clock(w.end)}` : ''
  return w.end ? `${clock(w.start)}–${clock(w.end)}` : clock(w.start)
}

/** "Wed, Dec 9, 7:30 PM–9 PM", every part, for the queue and the diff. */
export function whenText(v: unknown): string {
  const w = readWhen(v)
  return w ? [whenDayText(w.date), whenTimeText(w)].filter(Boolean).join(', ') : ''
}

/** Whether it's still to come on `today` ("2026-12-05"): today's count
 *  all day. One with no When is never gone by. */
export function comingUp(v: unknown, today: string): boolean {
  const w = readWhen(v)
  return !w || w.date >= today
}

/** Soonest first; one with no When last. */
export function byWhen(a: unknown, b: unknown): number {
  const x = readWhen(a)
  const y = readWhen(b)
  if (!x || !y) return x ? -1 : y ? 1 : 0
  return x.date.localeCompare(y.date) || (x.start ?? '').localeCompare(y.start ?? '')
}

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Shabbos'] as const
const MONTH_DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

/** A day's heading: "Today · Dec 5", "Tomorrow · Dec 6", "Friday · Dec 11"
 *  within the week, then the date itself ("Wed, Dec 16"). */
export function dayHeading(date: string, today: string): string {
  const noon = new Date(`${date}T12:00:00Z`)
  if (date === today) return `Today · ${MONTH_DAY.format(noon)}`
  if (date === addDays(today, 1)) return `Tomorrow · ${MONTH_DAY.format(noon)}`
  if (date > today && date < addDays(today, 7)) return `${WEEKDAY[noon.getUTCDay()]} · ${MONTH_DAY.format(noon)}`
  return whenDayText(date)
}

type Fields = { detailFields: { key: string; type: string }[] }

/** The page's When field, if it has one: what makes it a page of dated
 *  things, listed by day. */
export const whenFieldOf = (category: Fields): string | null => category.detailFields.find((f) => f.type === 'when')?.key ?? null

/** The page's one link field, which an event's own page goes in (board E1,
 *  Dec 8). None when it has no link field, or two: which one the event's
 *  page belongs in can't be told, so nothing is filled. */
export function eventLinkFieldOf(category: Fields): string | null {
  const links = category.detailFields.filter((f) => f.type === 'url')
  return links.length === 1 ? links[0].key : null
}

/** Its Hosted by fields' keys. */
export const hostFieldsOf = (category: Fields): string[] => category.detailFields.filter((f) => f.type === 'host').map((f) => f.key)

/** Whether a listing is hosted by the place `hostId`. */
export const hostedBy = (item: Record<string, unknown>, keys: string[], hostId: string) => keys.some((k) => readHost(item[k])?.id === hostId)
