import type { DirectoryResource, ResourceSubmission } from '@/types'
import type { CategoryConfig } from './categories'
import { addDays } from './isoDay'
import { EVENTS_AHEAD_DAYS, isCommunityEvent, maySameEventAs, titleKey, type EventFiled, type PageEvent, type PendingEvent } from './eventsWatch'
import { hostFieldsOf, readWhen, whenFieldOf, type When } from './whenField'

// ── A new event, read from a post or a newsletter (Dec 7) ───────────────────
// The user, Dec 7: newsletters and forwarded posts only updated listings;
// an event in them went nowhere. Now the message reader proposes one
// (`new_event`), and it's filed here as a new listing on the events page
// (the first shown page with a When field), waiting in To do as the events
// watch's are (eventsTodo.ts): "New event · Sun Dec 14 · from Mekor’s
// newsletter".
//
// The AI reads; it never supplies a fact. It gives the day as the message
// writes it ("Sunday, December 14", "this Motzei Shabbos", "12/14"), and
// the date is worked out here, from the day the message was sent. A day
// this can't read, or one whose weekday and date disagree, is left for the
// admin with the words, never guessed. The events watch's rules hold:
// no services or minyanim, nothing weekly, nothing members-only.
// Pure: messageFiling.ts and newsletterRun.ts read and file.

/** An event as the reader gives it: everything as the message writes it. */
export type EventRead = {
  name: string
  /** The day, as written. */
  date: string
  start: string | null
  end: string | null
  /** Where, as written. */
  address: string | null
  about: string | null
  /** The listing in the guide putting it on, when the message says. */
  hostId: string | null
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
// A weekday's name or its short form, never a word it starts ("monthly").
const WEEKDAY = /\b(sun|mon|tue|wed|thu|fri|sat)(?:day|s?day|nesday|rsday|rs|r|s|urday)?\b/
// The days a shul newsletter names by Shabbos.
const SHABBOS_DAYS: [RegExp, string][] = [
  [/\b(?:motzei|motzaei|motzoei|motz[eo]i)\s+(?:shabbos|shabbat|shabbes)\b|\bmotzash\b/, 'sat'],
  [/\berev\s+(?:shabbos|shabbat|shabbes)\b/, 'fri'],
  [/\b(?:shabbos|shabbat|shabbes)\b/, 'sat'],
]

const weekdayOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay()
const realDay = (y: number, m: number, d: number) => {
  const day = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  return m >= 1 && m <= 12 && d >= 1 && new Date(`${day}T12:00:00Z`).toISOString().slice(0, 10) === day ? day : null
}

/** Why a day as written isn't an event's date, or its date. */
export type DayRead = { date: string } | { why: 'weekly' | 'unread' | 'mismatch' }

/**
 * The date of a day as a message writes it, sent on `sentOn`
 * ("2026-12-07"). Reads a month and day ("Dec 14", "December 14th, 2026",
 * "12/14", "12/14/26"), a weekday ("Sunday", "this Sunday", "next
 * Sunday", "Motzei Shabbos"), and "today", "tonight", "tomorrow". With no
 * year, the next one on or after a week before it was sent: a newsletter
 * a few days late still means this week's. A weekday beside a date must be
 * that date's. "Every Sunday" and "weekly" are a weekly thing.
 */
export function readEventDay(written: string, sentOn: string): DayRead {
  const s = written.toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/[,.]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!s) return { why: 'unread' }
  if (/\b(every|each|weekly|nightly|daily)\b|\b(sun|mon|tues?|wednes|thurs|fri|satur)days\b/.test(s)) return { why: 'weekly' }

  // The first that fits: "Motzei Shabbos" is Motzei Shabbos, not Shabbos.
  const weekday = WEEKDAY.exec(s)?.[1] ?? SHABBOS_DAYS.find(([re]) => re.test(s))?.[1] ?? null

  const [sy] = sentOn.split('-').map(Number)
  const earliest = addDays(sentOn, -7)
  const withYear = (m: number, d: number, y: number | null): string | null => {
    if (y !== null) return realDay(y < 100 ? 2000 + y : y, m, d)
    for (const year of [sy - 1, sy, sy + 1]) {
      const day = realDay(year, m, d)
      if (day && day >= earliest) return day
    }
    return null
  }

  let date: string | null = null
  const named = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:\s+(\d{4}))?\b/.exec(s)
  const dayFirst = /\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+(\d{4}))?\b/.exec(s)
  const slashed = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?\b/.exec(s)
  if (named) date = withYear(MONTHS.indexOf(named[1]) + 1, Number(named[2]), named[3] ? Number(named[3]) : null)
  else if (dayFirst) date = withYear(MONTHS.indexOf(dayFirst[2]) + 1, Number(dayFirst[1]), dayFirst[3] ? Number(dayFirst[3]) : null)
  else if (slashed) date = withYear(Number(slashed[1]), Number(slashed[2]), slashed[3] ? Number(slashed[3]) : null)
  else if (/\b(today|tonight|this evening)\b/.test(s)) date = sentOn
  else if (/\btomorrow\b/.test(s)) date = addDays(sentOn, 1)
  else if (weekday) {
    // The next one: on the day it was sent counts, unless it says "next".
    const want = WEEKDAYS.indexOf(weekday)
    const from = /\bnext\b/.test(s) ? addDays(sentOn, 1) : sentOn
    date = addDays(from, (want - weekdayOf(from) + 7) % 7)
    return { date }
  }
  if (!date) return { why: named || dayFirst || slashed ? 'mismatch' : 'unread' }
  if (weekday && WEEKDAYS[weekdayOf(date)] !== weekday) return { why: 'mismatch' }
  return { date }
}

/** What the filing needs to know about the guide. */
export type EventsContext = {
  /** The events page: the first shown page with a When field. */
  page: CategoryConfig
  byId: Map<string, DirectoryResource>
  /** The day the message was sent, and today, on the community's clock. */
  sentOn: string
  today: string
  /** Events listed now, and new ones waiting in To do. */
  onPage: readonly PageEvent[]
  pending: readonly PendingEvent[]
  /** Who puts it on when the message doesn't say: the shul whose
   *  newsletter it is, or the listing a post was sent from. */
  hostId: string | null
  /** What the filed event is marked as coming from (EventFiled.source). */
  source: string
}

export type EventFiling =
  | { filed: { submission: ResourceSubmission; note: string } }
  /** For the admin, with what it came from. */
  | { left: string }
  /** Not an event for the guide, or one already waiting: nothing to say. */
  | { skip: true }

const quoted = (s: string) => `“${s.trim().slice(0, 120)}”`
const WHY = { weekly: 'every week', unread: 'its day not read', mismatch: 'its day and date don’t agree' } as const

/** One event the reader proposes, as the new listing for To do. */
export function eventFiling(e: EventRead, ctx: EventsContext): EventFiling {
  const whenKey = whenFieldOf(ctx.page)
  if (!whenKey) return { left: `An event, not filed: ${quoted(e.name)}` }
  if (!isCommunityEvent(e.name)) return { skip: true }
  const day = readEventDay(e.date, ctx.sentOn)
  if ('why' in day) return day.why === 'weekly' ? { skip: true } : { left: `An event, ${WHY[day.why]}: ${quoted(`${e.name}, ${e.date}`)}` }
  // Gone by, or further ahead than the events watch reads.
  if (day.date < ctx.today || day.date > addDays(ctx.today, EVENTS_AHEAD_DAYS)) return { skip: true }
  const when: When = readWhen({ date: day.date, start: e.start ?? undefined, end: e.end ?? undefined }) ?? { date: day.date }
  if (ctx.pending.some((p) => titleKey(p.name) === titleKey(e.name) && p.when?.date === when.date)) return { skip: true }
  if (ctx.onPage.some((p) => titleKey(p.name) === titleKey(e.name) && p.when?.date === when.date)) return { skip: true }

  const hostListing = [e.hostId, ctx.hostId].map((id) => (id ? ctx.byId.get(id) : undefined)).find((l) => l && l.category !== ctx.page.id)
  const hostKey = hostFieldsOf(ctx.page)[0]
  const aboutKey = ctx.page.detailFields.find((f) => f.type === 'textarea')?.key
  const details: Record<string, unknown> = { [whenKey]: when }
  if (hostKey && hostListing) details[hostKey] = { id: hostListing.id, name: hostListing.name }
  if (aboutKey && e.about) details[aboutKey] = e.about
  const it = { name: e.name, when, hostId: hostListing?.id ?? null }
  const same = ctx.onPage.find((p) => maySameEventAs(p, it))
  const waiting = same ? undefined : ctx.pending.find((p) => maySameEventAs(p, it))
  const event: EventFiled = { source: ctx.source, title: e.name, when }
  const submission = {
    category: ctx.page.id,
    name: e.name,
    anchorId: ctx.page.hasAddress === false ? 'community' : 'all',
    distance: null,
    // Where the message says when it's a street address, else its host's:
    // "in the social hall" or "at Kesher Israel" is no address, and stays
    // in the note for the admin (Dec 7).
    address: ctx.page.hasAddress === false ? '' : (e.address && /\d/.test(e.address) ? e.address : (hostListing?.address ?? '')),
    phone: '',
    details,
    geo: null,
    event,
    ...(same ? { alreadyListed: { id: same.id, name: same.name, date: when.date } } : {}),
    ...(waiting ? { alsoWaiting: { name: waiting.name, date: when.date } } : {}),
  } as ResourceSubmission
  const note = [
    `Read as: ${quoted(e.date)}${e.start ? `, ${e.start}` : ''}${e.end ? ` to ${e.end}` : ''}.`,
    e.address && !e.address.includes(submission.address) ? `Where: ${e.address}` : null,
  ]
    .filter(Boolean)
    .join('\n')
  return { filed: { submission, note } }
}

/** Each event a message announces, in order: one named twice on the same
 *  day ("Chanukah party, Sunday Dec 14" in a box and again in a list) is
 *  filed once. */
export function eventFilings(reads: readonly EventRead[], ctx: EventsContext): EventFiling[] {
  let pending = ctx.pending
  return reads.map((e) => {
    const f = eventFiling(e, { ...ctx, pending })
    if ('filed' in f) pending = [...pending, { name: e.name, when: f.filed.submission.details?.[whenFieldOf(ctx.page)!] as When, hostId: (f.filed.submission.details?.[hostFieldsOf(ctx.page)[0] ?? ''] as { id?: string } | undefined)?.id ?? null }]
    return f
  })
}
