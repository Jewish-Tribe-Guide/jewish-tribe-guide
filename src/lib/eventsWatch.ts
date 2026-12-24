import { embeddedEntries, isServiceTitle, type CalendarEntry } from './calendarFeed'
import { addDays } from './isoDay'
import { readWhen, type When } from './whenField'

// ── The events watch's reading, by code (Dec 6, boards V2–V6) ──────────────
// An events source is a page: a calendar (an iCal feed it is or links to, or
// an event list in its scripts, calendarFeed.ts) or an events page (the
// schema.org Event data most event plugins put in it). Its entries are
// read here by code (a page of words only is read by the AI,
// eventsPageReader.ts), and kept only when they are community events
// coming up: services and minyanim, anything every week (weekly classes
// included), members-only events and days the place is closed are left
// out. Each one left becomes a new event waiting in To do; a listed event
// that moved comes back as a change to its When, and one that left the
// calendar as a removal.
//
// Pure: eventsRun.ts fetches and files.

/** How far ahead an event is read. */
export const EVENTS_AHEAD_DAYS = 60

export type EventsKind = 'calendar' | 'events page'

/** A source's name, from its page: the site's own name where it gives one
 *  (og:site_name), else the longest part of its title that doesn't speak
 *  of events or a calendar. The admin can change it (Edit). */
export function pageTitle(html: string, url: string): string {
  const meta = /<meta[^>]+property=["']og:site_name["'][^>]*>/i.exec(html)?.[0]
  const site = meta && /content=["']([^"']+)["']/i.exec(meta)?.[1]
  if (site?.trim()) return clean(site)
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]
  const parts = (title ? clean(title) : '')
    .split(/\s+[|–—-]\s+|\s*[|–—]\s*/)
    .map((p) => p.trim())
    .filter((p) => p && !/^(?:upcoming\s+)?(?:events?|calendar|home|welcome)$/i.test(p))
  // A part about the page rather than the place ("Events for December
  // 2026 – Rodeph Shalom", Dec 8) is the name only when nothing else is:
  // each event it files is credited by this name.
  const named = parts.filter((p) => !/\b(?:events?|calendar|schedule)\b/i.test(p))
  const best = (named.length ? named : parts).sort((a, b) => b.length - a.length)[0]
  if (best) return best
  // A page with no title still names its site on its feed links: "BZBI »
  // Feed" (bzbi.org/events, Dec 6).
  for (const link of html.match(/<link[^>]+rel=["']alternate["'][^>]*>/gi) ?? []) {
    const named = /title=["']([^"']+?)\s*(?:&raquo;|»|[|–—-])\s*[^"']*["']/i.exec(link)?.[1]
    if (named?.trim()) return clean(named)
  }
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

const clean = (s: string) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;|&apos;|&#8217;|&rsquo;/g, '’')
    .replace(/&quot;/g, '"')
    .replace(/&#8211;|&ndash;/g, '–')
    .replace(/&#8212;|&mdash;/g, '—')
    .replace(/&nbsp;|&#160;/g, ' ')
    // Any other numeric code (“ is &#8220;), as WordPress writes names.
    .replace(/&#(x?)([0-9a-f]+);/gi, (whole, hex: string, n: string) => {
      const code = parseInt(n, hex ? 16 : 10)
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole
    })
    .replace(/\s+/g, ' ')
    .trim()

/** A source's events, as schema.org Event data in its page (JSON-LD), the
 *  way The Events Calendar and most event plugins publish them. */
export function jsonLdEvents(html: string, timezone: string): CalendarEntry[] {
  const out: CalendarEntry[] = []
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown
    try {
      data = JSON.parse(m[1].trim())
    } catch {
      continue
    }
    for (const o of flatten(data)) {
      const type = o['@type']
      const isEvent = (t: unknown) => typeof t === 'string' && /Event$/.test(t)
      if (!(Array.isArray(type) ? type.some(isEvent) : isEvent(type))) continue
      const name = typeof o.name === 'string' ? clean(o.name) : ''
      const start = typeof o.startDate === 'string' ? at(o.startDate, timezone) : null
      if (!name || !start) continue
      if (typeof o.eventStatus === 'string' && /Cancelled/i.test(o.eventStatus)) continue
      const end = typeof o.endDate === 'string' ? at(o.endDate, timezone) : null
      const entry: CalendarEntry = { date: start.date, time: start.time, title: name }
      if (end && end.date === start.date && end.time && end.time !== start.time) entry.end = end.time
      if (typeof o.url === 'string' && /^https?:/i.test(o.url)) entry.url = o.url
      out.push(entry)
    }
  }
  return out
}

function flatten(v: unknown): Record<string, unknown>[] {
  if (Array.isArray(v)) return v.flatMap(flatten)
  if (!v || typeof v !== 'object') return []
  const o = v as Record<string, unknown>
  return [o, ...(o['@graph'] ? flatten(o['@graph']) : [])]
}

/** "2026-12-09T19:30:00-05:00" as the date and time where the community
 *  is; "2026-12-09" as an all-day date. */
function at(iso: string, timezone: string): { date: string; time: string | null } | null {
  const day = /^(\d{4}-\d{2}-\d{2})$/.exec(iso.trim())
  if (day) return { date: day[1], time: null }
  // A time with no zone is the community's own.
  const local = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(iso.trim())
  if (local) return { date: local[1], time: clock(Number(local[2]), Number(local[3])) }
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return null
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(ms))
      .map((p) => [p.type, p.value]),
  )
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: clock(Number(parts.hour), Number(parts.minute)) }
}

function clock(h: number, m: number): string {
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`
}

/** The page's own events, without its feeds: an event list in its scripts
 *  (a calendar) or Event data (an events page). Null for neither. */
export function pageEvents(html: string, timezone: string): { kind: EventsKind; entries: CalendarEntry[] } | null {
  const embedded = embeddedEntries(html, timezone)
  if (embedded.length) return { kind: 'calendar', entries: embedded }
  const ld = jsonLdEvents(html, timezone)
  if (ld.length) return { kind: 'events page', entries: ld }
  return null
}

// A board's or committee's meeting, with up to two words between ("Board
// of Trustees Meeting", "Reparations Committee General Meeting", Dec 8).
const MEMBERS_ONLY = /\b(?:members?[\s-]+only|for (?:our )?members|(?:board|committee)(?:\s+[\w'’]+){0,2}\s+meeting|staff meeting)\b/i

/** A day the place is shut, as a calendar notes it ("Building Closed -
 *  Christmas", Society Hill, Dec 8): not an event. */
const CLOSED_DAY = /\b(?:building|office|offices|synagogue|shul|temple)\s+(?:is\s+|are\s+)?closed\b|^\s*closed\s*(?:$|[:\-–—(])/i

/** Whether an entry is a community event the watch keeps: not a service or
 *  a minyan, not for members only, and not a day the place is closed. */
export function isCommunityEvent(title: string): boolean {
  return !isServiceTitle(title) && !MEMBERS_ONLY.test(title) && !CLOSED_DAY.test(title) && !CALENDAR_NOTE.test(title.trim()) && !isPersonsOccasion(title)
}

const MITZVAH = "(?:bar|bat|b[’']?nei|b[’']?nai|b[’']?not|brit|b)[\\s-]+mitzvah"
const OCCASION = new RegExp(`\\b${MITZVAH}\\s+of\\b|[’']s?\\s+${MITZVAH}\\b|\\b(?:aufruf|auf\\s+ruf|baby\\s+naming|bris|brit\\s+milah|simchat\\s+bat|shiva|unveiling)\\b`, 'i')
/** A name and then "Haftorah": whose turn it is to read ("Dana Levi Haftorah"). */
const NAMED_READING = /^[A-Z][\w’'.-]+(?:\s+[A-Z][\w’'.-]+){1,2}\s+[Hh]aft[oa]rah?$/

/** A person's or a family's own occasion on a shul's calendar: a named
 *  child's bar or bat mitzvah, an aufruf, a bris, a baby naming, a
 *  shiva, whose haftorah it is. Not a public event, and a person's name
 *  the guide has no business listing (the user, Dec 23: "Yes, leave
 *  off"). A class or a group with no name stays ("Adult B'nei Mitzvah"). */
export function isPersonsOccasion(title: string): boolean {
  return OCCASION.test(title) || NAMED_READING.test(title.trim())
}

/** What a calendar notes about a day, and nobody goes to (a city never
 *  read before, Dec 23): the week's parsha, Rosh Chodesh and Shabbat
 *  Mevarchim on their own, a civil holiday by name, a school's breaks
 *  and the days its classes start again, a day of shorter hours. A name
 *  with more to it stays ("Rosh Chodesh Women's Circle"). */
const MONTHS_HEB = 'nisan|nissan|iyar|iyyar|sivan|tammuz|tamuz|av|elul|tishrei|tishri|cheshvan|marcheshvan|kislev|tevet|teves|shevat|shvat|adar(?:\\s+(?:i|ii|1|2|alef|bet))?'
const CALENDAR_NOTE = new RegExp(
  [
    "^(?:parsha[ts]?|parashat|parshas)\\s+[\\w'’-]+(?:[\\s-]+[\\w'’-]+)?$",
    `^rosh\\s+chodesh(?:\\s+(?:${MONTHS_HEB}))?$`,
    '^shabbat?\\s+mevarchim$|^shabbos\\s+mevarchim$',
    "^(?:christmas(?:\\s+(?:day|eve))?|new\\s+year[’']?s(?:\\s+(?:day|eve))?|thanksgiving(?:\\s+day)?|labor\\s+day|memorial\\s+day|independence\\s+day|presidents[’']?\\s+day|mlk\\s+day|martin\\s+luther\\s+king(?:,?\\s+jr\\.?)?\\s+day|veterans\\s+day|columbus\\s+day|juneteenth)$",
    '\\b(?:winter|spring|summer|fall|mid-?winter)\\s+break\\b',
    '\\b(?:classes|school)\\s+resumes?\\b|\\bno\\s+(?:school|classes|religious\\s+school|hebrew\\s+school)\\b',
    '\\b(?:abridged|holiday|modified|shortened|reduced)\\s+hours\\b',
  ].join('|'),
  'i',
)

/** A title as compared: lower case, letters and digits. */
export const titleKey = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** The events worth a look, from `today` for EVENTS_AHEAD_DAYS days, in
 *  date order, each once: no services, nothing members-only, and nothing
 *  that comes every week (the user, Dec 6: "Let's not count weekly classes
 *  for now"): a title on two dates a week apart is a weekly thing, and
 *  every date of it is left out. */
export function eventsToKeep(entries: readonly CalendarEntry[], today: string, days = EVENTS_AHEAD_DAYS): CalendarEntry[] {
  const last = addDays(today, days)
  const seen = new Set<string>()
  const ahead = entries.filter((e) => {
    if (e.date < today || e.date > last || !e.title.trim()) return false
    const key = `${titleKey(e.title)}|${e.date}|${e.time ?? ''}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const datesOf = new Map<string, Set<string>>()
  // Weekly is told from every date it has, the ones before today too.
  for (const e of entries) {
    const k = titleKey(e.title)
    if (!datesOf.has(k)) datesOf.set(k, new Set())
    datesOf.get(k)!.add(e.date)
  }
  const weekly = (k: string) => [...datesOf.get(k)!].some((d) => datesOf.get(k)!.has(addDays(d, 7)))
  return ahead.filter((e) => isCommunityEvent(e.title) && !weekly(titleKey(e.title))).sort((a, b) => (a.date + clockKey(a.time)).localeCompare(b.date + clockKey(b.time)))
}

const clockKey = (t: string | null) => {
  if (!t) return ''
  const m = /^(\d{1,2}):(\d{2}) ([AP])M$/.exec(t)
  if (!m) return t
  return String(((Number(m[1]) % 12) + (m[3] === 'P' ? 12 : 0)) * 60 + Number(m[2])).padStart(4, '0')
}

/** An entry's When field. */
export function entryWhen(e: Pick<CalendarEntry, 'date' | 'time' | 'end'>): When {
  const { start, end } = saidTimes(e.time ?? null, e.end ?? null)
  return readWhen({ date: e.date, start: start ?? undefined, end: end ?? undefined }) ?? { date: e.date }
}

const HALF = /\b([ap])\.?\s*m?\.?\s*$/i
const bare = (t: string) => /^\s*(\d{1,2})(?::\d{2})?\s*$/.exec(t)

/** An entry's times as far as they were really said (a city never read
 *  before, Dec 23). A start written without its half of the day ("7:30")
 *  takes the end's ("7:30 – 9:00 pm"), and is no time at all without one:
 *  it was being filed as 7:30 in the morning. A start of midnight with no
 *  end, or running the whole day, is how a calendar writes an all-day
 *  entry, not an event at midnight. */
export function saidTimes(start: string | null, end: string | null): { start: string | null; end: string | null } {
  if (start && /^\s*12:00\s*a\.?m\.?\s*$/i.test(start) && (!end || /^\s*(?:12:00\s*a\.?m\.?|11:59\s*p\.?m\.?)\s*$/i.test(end))) return { start: null, end: null }
  const b = start ? bare(start) : null
  if (start && b && Number(b[1]) <= 12) {
    const half = end ? HALF.exec(end)?.[1] : null
    if (!half) return { start: null, end: null }
    return { start: `${start.trim()} ${half.toLowerCase()}m`, end }
  }
  return { start, end: end && bare(end) && Number(bare(end)![1]) <= 12 ? null : end }
}

/** The bare host of a web address, "bzbi.org". */
export function siteOf(url: unknown): string | null {
  if (typeof url !== 'string' || !url.trim()) return null
  try {
    return new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return null
  }
}

/** The place in the guide a source's events are hosted by: the one whose
 *  website is on the source's site. None when no place has it, or more
 *  than one does; the admin checks it in To do either way. Its address is
 *  a new event's, as a calendar gives none (Dec 6). */
export function hostOf(
  sourceUrl: string,
  places: readonly { id: string; name: string; website: string | null; address?: string | null }[],
): { id: string; name: string; address: string } | null {
  const site = siteOf(sourceUrl)
  if (!site) return null
  const found = places.filter((p) => siteOf(p.website) === site)
  return found.length === 1 ? { id: found[0].id, name: found[0].name, address: found[0].address ?? '' } : null
}

const STOP = new Set(['the', 'and', 'with', 'for', 'our', 'your', 'event', 'night', 'from', 'at', 'of', 'in', 'on', 'a', 'an'])
const words = (s: string) => new Set(titleKey(s).split(' ').filter((w) => w.length > 2 && !STOP.has(w)))

/** Whether two event names could be the same event: one in the other, or
 *  a word of weight in common. Said as "may already be listed", never
 *  decided: the admin says Same event or It's a different one. */
export function maySameEvent(a: string, b: string): boolean {
  const ka = titleKey(a)
  const kb = titleKey(b)
  if (!ka || !kb) return false
  if (ka === kb || ka.includes(kb) || kb.includes(ka)) return true
  const wa = words(a)
  return [...words(b)].some((w) => wa.has(w))
}

/** An event as two are compared: its name, its When, and the listing
 *  hosting it when there's one. */
export type ComparedEvent = { name: string; when: When | null; hostId?: string | null }

/** Start times further apart than this are two events. */
export const SAME_EVENT_WITHIN_MINUTES = 60
const minutesOf = (t: string | undefined) => {
  const m = t ? /^(\d{1,2}):(\d{2})/.exec(t) : null
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

/** Whether two events could be one (the user, Dec 7: "based on time and
 *  location instead of name?"): the same day, and the same host or a name
 *  like it, unless both give a start time more than an hour apart. A
 *  host is a listing in the guide, so it matches exactly where an
 *  address as written ("412 Lombard", "Kesher's social hall") wouldn't.
 *  Said as "may be the same", never decided: a person says. */
export function maySameEventAs(a: ComparedEvent, b: ComparedEvent): boolean {
  if (!a.when || !b.when || a.when.date !== b.when.date) return false
  const sa = minutesOf(a.when.start)
  const sb = minutesOf(b.when.start)
  if (sa !== null && sb !== null && Math.abs(sa - sb) > SAME_EVENT_WITHIN_MINUTES) return false
  return (!!a.hostId && a.hostId === b.hostId) || maySameEvent(a.name, b.name)
}

/** What a filed event is, kept on its submission (`payload.event`): the
 *  source it came from, and its title and When as read, and its own page
 *  when the source gave one (E1). How a later run finds it again. */
export type EventFiled = { source: string; title: string; when: When; link?: string }

export function readEventFiled(v: unknown): EventFiled | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const o = v as Record<string, unknown>
  const when = readWhen(o.when)
  if (typeof o.source !== 'string' || typeof o.title !== 'string' || !when) return null
  return { source: o.source, title: o.title, when, ...(typeof o.link === 'string' && o.link ? { link: o.link } : {}) }
}

/** An entry's own page, unless it's only the page read (E1: never the
 *  calendar's own page in its place). */
export function ownLink(link: string | undefined, source: string): string | null {
  if (!link) return null
  const bare = (u: string) => u.trim().replace(/#.*$/, '').replace(/\/+$/, '').replace(/^https?:\/\/(www\.)?/i, '').toLowerCase()
  return bare(link) === bare(source) ? null : link
}

/** One entry as compared with what was filed: its title and day and time. */
export const eventKey = (title: string, when: When) => `${titleKey(title)}|${when.date}|${when.start ?? ''}|${when.end ?? ''}`

/** A listed event that came from this source: its listing and what it was
 *  read as (EventFiled). */
export type ListedEvent = { id: string; name: string; when: When; title: string }

/** A listing an approved suggestion of this source's made, and the
 *  entries now: what moved (same title, another day or time), and what has
 *  gone (its title is on no day left). Events gone by are let be; so is one
 *  whose title is on more than one day now, which can't be told apart. */
export function compareListed(
  listed: readonly ListedEvent[],
  entries: readonly CalendarEntry[],
  today: string,
): { moved: { event: ListedEvent; when: When; link: string | null }[]; gone: ListedEvent[] } {
  const moved: { event: ListedEvent; when: When; link: string | null }[] = []
  const gone: ListedEvent[] = []
  for (const event of listed) {
    if (event.when.date < today) continue
    const same = entries.filter((e) => titleKey(e.title) === titleKey(event.title))
    if (!same.length) {
      gone.push(event)
      continue
    }
    const whens = same.map(entryWhen)
    if (whens.some((w) => eventKey('', w) === eventKey('', event.when))) continue
    if (whens.length === 1) moved.push({ event, when: whens[0], link: same[0].url ?? null })
  }
  return { moved, gone }
}

/** "a time" or "a day": what moved, for To do's "Its time has a change". */
export function whatMoved(before: When, after: When): 'day' | 'time' {
  return before.date === after.date ? 'time' : 'day'
}

/** One of this source's earlier suggestions, as its run reads it back. */
export type EarlierEvent = {
  id: string
  operation: 'create' | 'update' | 'delete'
  status: string
  targetId: string | null
  event: EventFiled
}

/** A listing on the events page, any source's. */
export type PageEvent = { id: string; name: string; when: When | null; hostId?: string | null; link?: string | null }

/** A new event waiting in To do, from anyone. */
export type PendingEvent = { name: string; when: When | null; hostId?: string | null }

/** What a source mustn't file again: every new event waiting in To do but
 *  its own, which are its earlier ones (planEvents). A person's, another
 *  calendar's and a newsletter's or a post's all count (Dec 7: before,
 *  only a person's did, so two sources filed one event twice). */
export const waitingFromOthers = (waiting: readonly (PendingEvent & { source: string | null })[], source: string): PendingEvent[] =>
  waiting.filter((e) => e.source !== source).map(({ name, when, hostId }) => ({ name, when, hostId: hostId ?? null }))

/** One waiting in To do that a new event may be (Dec 7): flagged on the
 *  new one, so the admin sees the two together, never skipped. */
export type AlsoWaiting = { name: string; date: string }

/** What a run of one source files: new events (each with the listing it
 *  may be, V3d), a waiting one of its own whose day or time changed before
 *  anyone looked (said again, not twice), listed events that moved (V5)
 *  and ones that left the calendar (V6). Nothing is filed twice: a
 *  suggestion an admin left out isn't made again until the calendar
 *  changes. A read with no events files no removals: an empty read is
 *  more likely a page that changed shape than every event called off. */
export type EventsPlan = {
  create: { entry: CalendarEntry; when: When; alreadyListed: { id: string; name: string; date: string } | null; alsoWaiting: AlsoWaiting | null }[]
  replace: { id: string; entry: CalendarEntry; when: When }[]
  moved: { event: ListedEvent; when: When; link: string | null }[]
  /** Listed events as the calendar says, whose own page is new or another
   *  now (E1): only while the page has a link field (`links`). */
  relinked: { event: ListedEvent; link: string }[]
  gone: ListedEvent[]
  /** Its events coming up, read now. */
  read: number
  /** Listed events of its that are as the calendar says. */
  matching: number
  differences: string[]
}

export function planEvents({
  entries,
  today,
  earlier,
  onPage,
  pending,
  hostId = null,
  links = false,
}: {
  entries: readonly CalendarEntry[]
  today: string
  earlier: readonly EarlierEvent[]
  onPage: readonly PageEvent[]
  pending: readonly PendingEvent[]
  /** The listing whose calendar it is. */
  hostId?: string | null
  /** Whether the events page has a link field for an event's own page. */
  links?: boolean
}): EventsPlan {
  const kept = eventsToKeep(entries, today)
  const filed = new Set(earlier.filter((r) => r.operation !== 'delete').map((r) => eventKey(r.event.title, r.event.when)))
  const removed = new Set(earlier.filter((r) => r.operation === 'delete').map((r) => r.targetId))
  const pageById = new Map(onPage.map((p) => [p.id, p]))

  // Its events in the guide: approved, still on the page, as they are now.
  const listed: ListedEvent[] = []
  for (const r of earlier) {
    const p = r.operation === 'create' && r.status === 'approved' && r.targetId ? pageById.get(r.targetId) : undefined
    if (p?.when && !listed.some((l) => l.id === p.id)) listed.push({ id: p.id, name: p.name, when: p.when, title: r.event.title })
  }
  const compared = kept.length ? compareListed(listed, kept, today) : { moved: [], gone: [] }
  const moved = compared.moved.filter((m) => !filed.has(eventKey(m.event.title, m.when)))
  const gone = compared.gone.filter((g) => !removed.has(g.id))
  const taken = new Set([
    ...listed.map((l) => eventKey(l.title, l.when)),
    ...compared.moved.map((m) => eventKey(m.event.title, m.when)),
  ])
  const keptKeys = new Set(kept.map((e) => eventKey(e.title, entryWhen(e))))
  // Its own waiting suggestions whose event is no longer where it was read.
  const stale = earlier.filter((r) => r.operation === 'create' && r.status === 'pending' && !keptKeys.has(eventKey(r.event.title, r.event.when)))

  const create: EventsPlan['create'] = []
  const replace: EventsPlan['replace'] = []
  const before: string[] = []
  for (const entry of kept) {
    const when = entryWhen(entry)
    const key = eventKey(entry.title, when)
    if (taken.has(key)) continue
    if (filed.has(key) || pending.some((p) => titleKey(p.name) === titleKey(entry.title) && p.when?.date === when.date)) {
      before.push(entry.title)
      continue
    }
    const mine = stale.findIndex((r) => titleKey(r.event.title) === titleKey(entry.title))
    if (mine >= 0) {
      replace.push({ id: stale[mine].id, entry, when })
      stale.splice(mine, 1)
      continue
    }
    const it = { name: entry.title, when, hostId }
    const same = onPage.find((p) => maySameEventAs(p, it))
    const waiting = same ? undefined : pending.find((p) => maySameEventAs(p, it))
    create.push({ entry, when, alreadyListed: same ? { id: same.id, name: same.name, date: when.date } : null, alsoWaiting: waiting ? { name: waiting.name, date: when.date } : null })
  }

  // An event as the calendar says, whose page there isn't the one listed.
  // One an admin left out isn't suggested again until it changes again.
  const relinked: EventsPlan['relinked'] = []
  if (links) {
    for (const l of listed) {
      if (l.when.date < today) continue
      const entry = kept.find((e) => eventKey(e.title, entryWhen(e)) === eventKey(l.title, l.when))
      const link = entry?.url
      if (!link || link === pageById.get(l.id)?.link) continue
      if (earlier.some((r) => r.operation === 'update' && r.targetId === l.id && r.event.link === link)) continue
      relinked.push({ event: l, link })
    }
  }

  const matching = listed.filter((l) => l.when.date >= today && keptKeys.has(eventKey(l.title, l.when))).length
  const differences = [
    ...create.map((c) => `${c.entry.title}: new event${c.alreadyListed ? ', may already be listed' : c.alsoWaiting ? ', may be one waiting' : ''}`),
    ...replace.map((r) => `${r.entry.title}: new event, read again`),
    ...moved.map((m) => `${m.event.name}: its ${whatMoved(m.event.when, m.when)} has a change`),
    ...relinked.map((r) => `${r.event.name}: its event page has a change`),
    ...gone.map((g) => `${g.name}: no longer on their calendar`),
    ...before.map((t) => `${t}: new event (filed before)`),
  ]
  return { create, replace, moved, relinked, gone, read: kept.length, matching, differences }
}
