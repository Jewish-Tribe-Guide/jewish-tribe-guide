import { holdsListings, type CategoryConfig, type CategoryField } from './categories'
import { clockMinutes, clockText } from './minyanText'

// ── Events, hung off places (Dec 5) ─────────────────────────────────────────
// An event is a shul's Chanukah party, a lecture, a kiddush for a simcha: a
// dated thing at a place. It isn't a page of its own (the user, Dec 5: "it's
// starting off not as a category"); it lives on the place it's at, in one
// built-in field every listing page has while Events is on, with a fixed set
// of parts, as a minyan has:
//
//   name     "Chanukah party"
//   date     "2026-12-09"
//   start    "19:30", end "21:00": either may be missing
//   where    "Social hall", when it's somewhere particular in the place
//   forWhom  "Families", "Women", "Everyone"
//   link     a sign-up or the shul's own page about it
//   note     a line or two ("Bring a menorah.")
//   source   where we read it: "its newsletter", "its website"
//   read     the day we read it, "2026-12-07"
//
// Events are off until an admin puts Events on a phone tab or header link
// (eventsLinked, siteSettings.ts). While they're off no page has the field,
// so nothing reads, shows or takes one.
//
// Stored as given and read through readEvents, so an odd shape still reads
// and nothing that isn't an event is ever shown.

export type ListingEvent = {
  id: string
  name: string
  date: string
  start?: string
  end?: string
  where?: string
  forWhom?: string
  link?: string
  note?: string
  source?: string
  read?: string
}

/** The one events field's key, on every listing page while Events is on. */
export const EVENTS_KEY = 'events'

/** The built-in field: never on a page's stored fields, added to every
 *  listing page while Events is on (withEventsField). */
export const EVENTS_FIELD: CategoryField = { key: EVENTS_KEY, label: 'Events', type: 'events' }

/** A busy shul's season of events, with room for the ones gone by. */
export const MAX_EVENTS = 40

type TextPart = Exclude<keyof ListingEvent, 'date' | 'start' | 'end' | 'read'>
const LIMIT: Record<TextPart, number> = { id: 64, name: 120, where: 120, forWhom: 60, link: 300, note: 500, source: 60 }

function text(v: unknown, max: number): string | undefined {
  if (typeof v !== 'string') return undefined
  const t = v.replace(/\s+/g, ' ').trim().slice(0, max)
  return t || undefined
}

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

const looseName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')

/** An event with no id is given one from its date and name, so the same
 *  event read twice is the same event. */
function idFor(name: string, date: string): string {
  return `${date}-${looseName(name).slice(0, 40)}`
}

/** One event in its checked shape, or null for something that isn't one: an
 *  event has a name and a real date at least. */
export function readEvent(v: unknown): ListingEvent | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const o = v as Record<string, unknown>
  const name = text(o.name, LIMIT.name)
  const date = day(o.date)
  if (!name || !date) return null
  const event: ListingEvent = { id: text(o.id, LIMIT.id) ?? idFor(name, date), name, date }
  const start = time(o.start)
  const end = time(o.end)
  if (start) event.start = start
  if (end && (!start || end > start)) event.end = end
  for (const k of ['where', 'forWhom', 'link', 'note', 'source'] as const) {
    const t = text(o[k], LIMIT[k])
    if (t) event[k] = t
  }
  const read = day(o.read)
  if (read) event.read = read
  return event
}

const order = (a: ListingEvent, b: ListingEvent) => a.date.localeCompare(b.date) || (a.start ?? '').localeCompare(b.start ?? '') || a.name.localeCompare(b.name)

/** A field's events, soonest first. Empty for anything that isn't a list. */
export function readEvents(v: unknown): ListingEvent[] {
  if (!Array.isArray(v)) return []
  const seen = new Set<string>()
  const out: ListingEvent[] = []
  for (const e of v.map(readEvent)) {
    if (!e || seen.has(e.id)) continue
    seen.add(e.id)
    out.push(e)
  }
  return out.sort(order).slice(0, MAX_EVENTS)
}

/** The events on or after `today` ("2026-12-05"), soonest first. */
export function upcomingEvents(v: unknown, today: string): ListingEvent[] {
  return readEvents(v).filter((e) => e.date >= today)
}

export function sameEvents(a: unknown, b: unknown): boolean {
  return JSON.stringify(readEvents(a)) === JSON.stringify(readEvents(b))
}

const DAY_TEXT = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

/** "Wed, Dec 9". */
export function eventDayText(date: string): string {
  return DAY_TEXT.format(new Date(`${date}T12:00:00Z`))
}

const clock = (t: string) => clockText(clockMinutes(t) ?? 0)

/** "7:30 PM–9 PM", "7:30 PM", or empty when it gives no time. */
export function eventTimeText(e: Pick<ListingEvent, 'start' | 'end'>): string {
  if (!e.start) return e.end ? `until ${clock(e.end)}` : ''
  return e.end ? `${clock(e.start)}–${clock(e.end)}` : clock(e.start)
}

/** An event on one line, every part of it, for the moderation queue and the
 *  diff: a change to any part changes the line, so the queue never shows an
 *  edit as no change. */
export function eventLine(e: ListingEvent): string {
  const when = [eventDayText(e.date), eventTimeText(e)].filter(Boolean).join(', ')
  const parts = [e.name, e.where, e.forWhom && `For ${e.forWhom}`, e.link, e.note, e.source && `From ${e.source}${e.read ? `, ${eventDayText(e.read)}` : ''}`].filter(Boolean)
  return `${when}: ${parts.join(' · ')}`
}

/** A list, a line an event; empty for none. */
export function eventsSummary(v: unknown): string {
  return readEvents(v).map(eventLine).join('\n')
}

/** Everything a search can match in a list. */
export function eventsText(v: unknown): string {
  return readEvents(v)
    .map((e) => [e.name, e.where, e.forWhom, e.note].filter(Boolean).join(' '))
    .join(' ')
}

/** What an edit did to a list, by name, for the line above Send. */
export function eventsChange(before: unknown, after: unknown): string {
  const b = readEvents(before)
  const a = readEvents(after)
  const line = new Map(b.map((e) => [e.id, eventLine(e)]))
  const ids = new Set(a.map((e) => e.id))
  const added = a.filter((e) => !line.has(e.id)).map((e) => e.name)
  const removed = b.filter((e) => !ids.has(e.id)).map((e) => e.name)
  const changed = a.filter((e) => line.has(e.id) && line.get(e.id) !== eventLine(e)).map((e) => e.name)
  return [added.length ? `+ ${added.join(', ')}` : '', removed.length ? `− ${removed.join(', ')}` : '', changed.length ? `Changed: ${changed.join(', ')}` : '']
    .filter(Boolean)
    .join(' · ') || 'No change'
}

/** A list with what a message or a page gave added to it: an event of the
 *  same name on the same day updates the parts it gives, any other is
 *  added. Nothing is taken off: a newsletter that leaves one out may just
 *  be shorter. */
export function mergeEvents(current: unknown, read: unknown): ListingEvent[] {
  const out = readEvents(current)
  for (const e of readEvents(read)) {
    const i = out.findIndex((x) => x.date === e.date && looseName(x.name) === looseName(e.name))
    if (i >= 0) out[i] = { ...out[i], ...e, id: out[i].id }
    else out.push(e)
  }
  return readEvents(out)
}

/** One page as visitors see it (withEventsField), for a route that read
 *  it alone. */
export function withEventsFieldOn<C extends Pick<CategoryConfig, 'kind' | 'detailFields'>>(category: C | null, on: boolean): C | null {
  return category && withEventsField([category], on)[0]
}

/** Pages as visitors and adders see them: every listing page with the
 *  Events field while Events is on, none while it's off. A page that
 *  somehow stored one has it taken off when off, and isn't given two. */
export function withEventsField<C extends Pick<CategoryConfig, 'kind' | 'detailFields'>>(categories: readonly C[], on: boolean): C[] {
  return categories.map((c) => {
    const fields = (c.detailFields ?? []).filter((f) => f.type !== 'events')
    // A page's own field already called "events" keeps the key.
    const give = on && holdsListings(c) && !fields.some((f) => f.key === EVENTS_KEY)
    if (!give && fields.length === (c.detailFields ?? []).length) return c
    return { ...c, detailFields: give ? [...fields, EVENTS_FIELD] : fields }
  })
}
