import { DAY_FULL, isShabbosDay, parseTimeToMinutes, type Minyan, type Tefillah } from './davening'
import { addDays } from './isoDay'
import { mergeMinyanimBox, minyanimForBox } from './minyanimBox'
import { seasonFromNotes } from './scheduleUpdate'
import { scheduleProposal, usualProposal } from './timesProposal'
import { regularMinyanim, readSchedules, schedulesKey, type SpecialSchedule } from './schedules'

// ── The three things a reading of a shul's website can change (Oct 21) ──────
// The user: "There are three possible shul times it's changing. Usual
// shabbos, usual weekday, this week. Readings should very clearly fall into
// one of those." So a page's reading is filed as up to three findings, one
// per part, each changing only its part and leaving the rest of the
// listing as it is. Sons of Israel's three pages (its calendar, its home
// page and its Tefillot page) were three overlapping proposals of the
// whole schedule; now its Shabbos is one proposal, its weekdays another,
// and this week a third.
//
// A part is applied to the listing as it is when it's approved
// (rebasePart), not as it was when it was read: using the Shabbos times
// never undoes weekday times approved a moment before.

export type TimesPart = 'weekday' | 'shabbos' | 'week'
export const TIMES_PARTS: readonly TimesPart[] = ['weekday', 'shabbos', 'week']
export const TIMES_PART_LABELS: Record<TimesPart, string> = {
  weekday: 'Usual weekday times',
  shabbos: 'Usual Shabbos times',
  week: 'This week’s schedule',
}

export const isTimesPart = (v: unknown): v is TimesPart => v === 'weekday' || v === 'shabbos' || v === 'week'

/** What a part finding carries in its source: which part, of which
 *  field, and for this week, the schedules it adds, changes or takes off
 *  (by id). */
export type PartSource = { part: TimesPart; field: string; schedules?: string[] }

/** A filer's statement of its part, if it made a well-formed one. */
export function readPartSource(v: unknown): PartSource | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const r = v as Record<string, unknown>
  if (!isTimesPart(r.part) || typeof r.field !== 'string' || !r.field) return null
  const schedules = Array.isArray(r.schedules) ? r.schedules.filter((x): x is string => typeof x === 'string') : undefined
  return { part: r.part, field: r.field, ...(r.part === 'week' ? { schedules: schedules ?? [] } : {}) }
}

type Times = { minyanim: Minyan[]; schedules: SpecialSchedule[] }

/** The listing with one part as read, and the rest as it is. `ids`: for
 *  this week, the schedules the part is about. */
export function withPart(part: TimesPart, listing: Times, read: Times, ids?: readonly string[]): Times {
  if (part !== 'week') return { minyanim: mergeMinyanimBox(listing.minyanim, part, minyanimForBox(read.minyanim, part)), schedules: listing.schedules }
  const about = new Set(ids ?? weekIds(listing.schedules, read.schedules))
  return { minyanim: listing.minyanim, schedules: [...listing.schedules.filter((s) => !about.has(s.id)), ...read.schedules.filter((s) => about.has(s.id))] }
}

const timesOf = (details: Record<string, unknown>, key: string): Times => ({ minyanim: regularMinyanim(details[key]), schedules: readSchedules(details[schedulesKey(key)]) })
/** The same times whatever their ids and order, as filedBefore compares
 *  them (listingPageWatch.ts, which the admin page can't import). */
function canon(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canon).map((x) => JSON.stringify(x)).sort()
  if (v && typeof v === 'object') {
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .filter(([k, x]) => k !== 'id' && k !== 'postedAt' && x !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, x]) => [k, canon(x)]),
    )
  }
  return v ?? null
}
const same = (a: unknown, b: unknown) => JSON.stringify(canon(a)) === JSON.stringify(canon(b))

/** Each of the box's minyanim a day at a time, its "Winter only" note
 *  read as its season: Sun–Thu read as Sun and Mon–Thu is the same. */
const byDay = (rows: readonly Minyan[], box: 'weekday' | 'shabbos') => minyanimForBox(rows, box).flatMap((m) => m.days.map((d) => ({ ...seasonFromNotes(m), days: [d] })))

/** The schedules a reading adds, changes or takes off: by what they say,
 *  so the same week read again under a new id is no change. */
function weekIds(listing: readonly SpecialSchedule[], read: readonly SpecialSchedule[]): string[] {
  const has = (list: readonly SpecialSchedule[], s: SpecialSchedule) => list.some((o) => same(o, s))
  return [...new Set([...read.filter((s) => !has(listing, s)), ...listing.filter((s) => !has(read, s))].map((s) => s.id))]
}

export type PartReading = { part: TimesPart; details: Record<string, unknown>; source: PartSource; size: number }

/** A whole reading's details (the listing's, with the times as read), as
 *  the parts that change the listing: each with the listing's details, its
 *  part as read. `size`: how much of its part the website gives, so the
 *  page that gives more of it is the one proposed. */
export function splitParts(listingDetails: Record<string, unknown>, readDetails: Record<string, unknown>, key: string): PartReading[] {
  const listing = timesOf(listingDetails, key)
  const read = timesOf(readDetails, key)
  return TIMES_PARTS.flatMap((part): PartReading[] => {
    const ids = part === 'week' ? weekIds(listing.schedules, read.schedules) : undefined
    if (part === 'week' ? ids!.length === 0 : same(byDay(listing.minyanim, part), byDay(read.minyanim, part))) return []
    const t = withPart(part, listing, read, ids)
    const source: PartSource = { part, field: key, ...(ids ? { schedules: ids } : {}) }
    const details = { ...listingDetails, [key]: t.minyanim, [schedulesKey(key)]: t.schedules }
    return [{ part, details, source, size: partSize(source, details) }]
  })
}

/** Whether a week part changes a time someone could still go to: on a day
 *  from `today` on, a minyan added, taken off or moved, or the week's own
 *  terms (whole, replace or add, which parts) changed. A note alone isn't
 *  filed, nor a day already past (the user, Nov 28): the AI words a
 *  calendar's event text a little differently each night, so Sons of
 *  Israel's Teen Minyan note came back after it was turned down, and a
 *  read on Shabbos morning "took off" Friday's Mincha. A note still goes
 *  along with a change that is filed. What it can't read a day at a time
 *  (a Yom Tov schedule, a minyan on a weekday rather than a date) counts
 *  as a change, as before. */
export function weekChangesTimes(source: PartSource, listingDetails: Record<string, unknown>, details: Record<string, unknown>, today: string): boolean {
  if (source.part !== 'week') return true
  const about = new Set(source.schedules)
  const was = timesOf(listingDetails, source.field).schedules.filter((s) => about.has(s.id))
  const now = timesOf(details, source.field).schedules.filter((s) => about.has(s.id))
  const all = [...was, ...now]
  if (all.some((s) => s.kind !== 'week' || s.to < s.from || s.minyanim.some((m) => !m.on.length || !m.on.every((d) => DATED.test(d))))) return true
  const days = new Set<string>()
  for (const s of all) for (let d = s.from < today ? today : s.from; d <= s.to; d = addDays(d, 1)) days.add(d)
  const onDay = (list: readonly SpecialSchedule[], day: string) => {
    const covering = list.filter((s) => s.from <= day && day <= s.to)
    const terms = covering.map((s) => JSON.stringify([s.mode, !!s.whole, [...(s.parts ?? [])].sort()])).sort()
    const times = covering.flatMap((s) => s.minyanim.filter((m) => m.on.includes(day)).map(({ notes: _notes, on: _on, ...m }) => JSON.stringify(canon(m))))
    return JSON.stringify([terms, [...new Set(times)].sort()])
  }
  return [...days].some((d) => onDay(was, d) !== onDay(now, d))
}

/** A part finding's details, put on the listing as it is now: its part as
 *  it says (or as the admin edited it), everything else as the listing
 *  has it. */
export function rebasePart(source: PartSource, listingDetails: Record<string, unknown>, sentDetails: Record<string, unknown>): Record<string, unknown> {
  const key = source.field
  const sent = timesOf(sentDetails, key)
  // An admin's edit may add a schedule of its own: it's the part's too.
  const listed = new Set(readSchedules(listingDetails[schedulesKey(key)]).map((s) => s.id))
  const ids = source.part === 'week' ? [...(source.schedules ?? []), ...sent.schedules.filter((s) => !listed.has(s.id)).map((s) => s.id)] : undefined
  const t = withPart(source.part, timesOf(listingDetails, key), sent, ids)
  return { ...listingDetails, [key]: t.minyanim, [schedulesKey(key)]: t.schedules }
}

/** A part finding's part, as a fingerprint: the same times filed again,
 *  from this page or another, whatever their ids and order. */
export function partKey(source: PartSource, details: Record<string, unknown>): string {
  const t = timesOf(details, source.field)
  if (source.part !== 'week') return JSON.stringify(canon(byDay(t.minyanim, source.part)))
  const about = new Set(source.schedules)
  return JSON.stringify(canon(t.schedules.filter((s) => about.has(s.id))))
}

/** How much of its part a finding gives: its box's minyanim, or the
 *  week's. */
export function partSize(source: PartSource, details: Record<string, unknown>): number {
  const t = timesOf(details, source.field)
  if (source.part !== 'week') return minyanimForBox(t.minyanim, source.part).length
  const about = new Set(source.schedules)
  return t.schedules.filter((s) => about.has(s.id)).reduce((n, s) => n + s.minyanim.length, 0)
}

const SAY = { new: 'New', changed: 'Changed', gone: 'No longer there' } as const

/** What a part would change, a line each, for its note and the email:
 *  "Changed: Shacharis · Sat, 8:30 AM, was 9 AM". */
export function partLines(source: PartSource, listingDetails: Record<string, unknown>, details: Record<string, unknown>): string[] {
  const was = timesOf(listingDetails, source.field)
  const now = timesOf(details, source.field)
  if (source.part === 'week') {
    const { weeks, gone } = scheduleProposal(was.schedules, now.schedules, now.minyanim)
    return [...weeks.map((w) => `Posted: ${w.title}`), ...gone.map((g) => `Taken off: ${g}`)]
  }
  return usualProposal(was.minyanim, now.minyanim)
    .filter((b) => b.box === source.part)
    .flatMap((b) => b.rows)
    .flatMap((r) => (r.status === 'same' ? [] : [`${SAY[r.status]}: ${r.what}, ${r.when}${r.season ? ` in ${r.season.toLowerCase()}` : ''}${r.was?.when ? `, was ${r.was.when}` : ''}`]))
}

// ── Which parts a page gives (Reads, Oct 21) ────────────────────────────────
// Shul times' Reads names each page by the parts it gives ("Usual weekday
// times · Usual Shabbos times", "This week’s schedule"), and when two pages
// give the same part, the one that gives more is the one named, as
// fileParts files it. A page with times on it that gives no part another
// page doesn't give more of says "Nothing from it".

/** A part a page gave, and how many of its times. */
export type PartGiven = { part: TimesPart; size: number }

const DATED = /^\d{4}-\d{2}-\d{2}$/
/** One time's part: a dated one is this week's; Friday night and Saturday
 *  Shabbos's (fridayIsShabbos); Yom Tov neither's. */
function rowPart(day: string, t: { tefillah?: Tefillah; time?: string }, week: boolean): TimesPart | null {
  if (week || DATED.test(day)) return 'week'
  if (isShabbosDay(day, t)) return 'shabbos'
  return day === 'yom_tov' ? null : 'weekday'
}

const tally = (found: Iterable<TimesPart | null>): PartGiven[] => {
  const size = new Map<TimesPart, number>()
  for (const p of found) if (p) size.set(p, (size.get(p) ?? 0) + 1)
  return TIMES_PARTS.flatMap((part) => (size.has(part) ? [{ part, size: size.get(part)! }] : []))
}

/** The parts a reading's times give: every time the page gave, not one the
 *  listing has that it didn't mention. */
export function partsGiven(updates: readonly { kind: string; rows: readonly { day: string; tefillah: string; time?: string; status: string }[] }[]): PartGiven[] {
  return tally(updates.flatMap((u) => u.rows.filter((r) => r.status !== 'gone' && r.status !== 'kept').map((r) => rowPart(r.day, { tefillah: r.tefillah as Tefillah, time: r.time }, u.kind === 'week'))))
}

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
const SPECIAL_DAYS = ['rosh_chodesh', 'fast_day', 'holiday'] as const
const MONTH_DAY = /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w* \d{1,2}\b/

/** A read line for one date ("Shacharis Thu Oct 22 8:10 AM"): this week's,
 *  not a usual time. */
export const isDatedLine = (line: string): boolean => MONTH_DAY.test(line)

/** The same from a check's read lines ("Shacharis Mon–Fri 6:45 AM",
 *  "Shacharis Wed Oct 21 6:45 AM"), for a page last read before checks
 *  kept their parts. A line counts once for each part its days touch. */
const TIME_IN_LINE = /\b\d{1,2}:\d{2}\s*[AP]M\b/i

/** The days a read usual-times line ("Mincha Sun–Thu 4:30 PM") is held,
 *  read before its time, never in its notes. */
function lineDays(line: string): Set<string> {
  const time = line.match(TIME_IN_LINE)?.[0]
  const daysText = time ? line.slice(0, line.indexOf(time)) : line
  const days = new Set<string>()
  for (const m of daysText.matchAll(/\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat)(?:–(Sun|Mon|Tue|Wed|Thu|Fri|Sat))?\b/g)) {
    const from = SHORT_DAYS.indexOf(m[1] as (typeof SHORT_DAYS)[number])
    const to = m[2] ? SHORT_DAYS.indexOf(m[2] as (typeof SHORT_DAYS)[number]) : from
    for (let i = from; i <= to; i++) days.add(KEYS[i])
  }
  // "Shacharis Rosh Chodesh, Fast days 6:30 AM" names no weekday, and
  // was never kept (West Hempstead, Dec 19): its days stand in for
  // weekdays, so it is the weekdays' part. "Daily" is all seven
  // (Riverdale's "Shacharis Daily, Holiday 7:30 AM", dropped the same way).
  for (const key of SPECIAL_DAYS) if (daysText.includes(DAY_FULL[key])) days.add(key)
  if (/\bDaily\b/.test(daysText)) for (const key of KEYS) days.add(key)
  return days
}

export function partsFromRead(lines: readonly string[]): PartGiven[] {
  return tally(
    lines.flatMap((line) => {
      if (isDatedLine(line)) return ['week' as const]
      // "Mincha Fri 1:30 PM": its tefillah and clock time, for Friday.
      const tefillah: Tefillah | undefined = /^Shacharis\b/.test(line) ? 'shacharis' : /^Mincha\b/.test(line) ? 'mincha' : undefined
      const time = line.match(TIME_IN_LINE)?.[0]
      return [...new Set([...lineDays(line)].map((d) => rowPart(d, { tefillah, time }, false)))]
    }),
  )
}

/** Usual times with a weekday Mincha and none on Friday. A shul's
 *  Friday Mincha is often not its weekdays' ("Daily Weekday Mincha"
 *  may or may not mean Friday; Woodmere, Dec 19), so it is never
 *  assumed: the watch says it didn't find one. Kabbalas Shabbos counts,
 *  since a shul that gives only that davens Mincha before it. */
const FRIDAY_MINCHA: readonly Tefillah[] = ['mincha', 'mincha_maariv', 'mincha_kabbalas_shabbos', 'mincha_kabbalas_shabbos_maariv', 'kabbalas_shabbos', 'kabbalas_shabbos_maariv']

export function fridayMinchaMissing(minyanim: readonly { tefillah: Tefillah; days: readonly string[] }[]): boolean {
  const days = new Set(minyanim.filter((m) => FRIDAY_MINCHA.includes(m.tefillah)).flatMap((m) => m.days))
  return !days.has('fri') && ['sun', 'mon', 'tue', 'wed', 'thu'].some((d) => days.has(d))
}

/** fridayMinchaMissing, for read lines ("Mincha Sun–Thu 4:30 PM"). */
export function fridayMinchaMissingFromRead(lines: readonly string[]): boolean {
  return fridayMinchaMissing(
    lines.flatMap((line) => {
      if (isDatedLine(line)) return []
      const tefillah: Tefillah | null = /^Mincha & Kabbalas Shabbos\b/.test(line) ? 'mincha_kabbalas_shabbos' : /^Mincha\b/.test(line) ? 'mincha' : /^Kabbalas Shabbos\b/.test(line) ? 'kabbalas_shabbos' : null
      return tefillah ? [{ tefillah, days: [...lineDays(line)] }] : []
    }),
  )
}

/** A Shabbos Shacharis at the weekdays' time, beside another that day at
 *  a different time, on one page: for a person to look at. Chabad of Penn
 *  Wynne's site lists "Morning Services 6:45am" on Tuesday to Friday and on
 *  Saturday too, beside "Shabbat Services 10:00 AM" (Dec 22). The page says
 *  it, so the reader gives it, and nothing here drops or changes it: the
 *  site repeating its weekday event on Shabbos is its mistake to make, and
 *  ours to notice (the user, Dec 22: "I agree with claude on both. not
 *  sure what to do about that", then "build the flag").
 *
 *  Only among one page's own dated times, so a date is still never held up
 *  against the usual times (Nov 19). The time must be the one the page
 *  gives on two or more of that week's weekdays, with another Shacharis
 *  that Shabbos an hour or more away: a shul with a real Hashkama at its
 *  weekday hour and no other minyan isn't flagged. */
export function weekdayTimeOnShabbos(dated: readonly { date: string; tefillah: Tefillah; time: string }[]): { date: string; time: string; beside: string }[] {
  const minutes = (time: string) => parseTimeToMinutes(time)
  const dayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay()
  // One way of writing a time, however the page wrote each.
  const clock = (m: number) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'AM' : 'PM'}`
  const mornings = dated.filter((t) => t.tefillah === 'shacharis' && Number.isFinite(minutes(t.time)))
  const out: { date: string; time: string; beside: string }[] = []
  for (const sat of mornings.filter((t) => dayOf(t.date) === 6)) {
    const at = minutes(sat.time)
    // The Monday to Friday before it.
    const week = mornings.filter((t) => {
      const day = dayOf(t.date)
      const before = (Date.parse(`${sat.date}T12:00:00Z`) - Date.parse(`${t.date}T12:00:00Z`)) / 86_400_000
      return day >= 1 && day <= 5 && before > 0 && before < 6
    })
    if (new Set(week.filter((t) => minutes(t.time) === at).map((t) => t.date)).size < 2) continue
    const other = mornings.find((t) => t.date === sat.date && Math.abs(minutes(t.time) - at) >= 60)
    if (other && !out.some((o) => o.date === sat.date && o.time === clock(at))) out.push({ date: sat.date, time: clock(at), beside: clock(minutes(other.time)) })
  }
  return out
}

/** weekdayTimeOnShabbos, as the watch's note to an admin. */
export function weekdayTimeOnShabbosNote(dated: readonly { date: string; tefillah: Tefillah; time: string }[]): string {
  return weekdayTimeOnShabbos(dated)
    .map((f) => `Looks off: Shacharis on Shabbos ${new Date(`${f.date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })} at ${f.time}, the weekdays’ time, beside ${f.beside}.`)
    .join(' ')
}

/** A site's home page: its root, with no query. */
export function isHomePage(url: string | null | undefined): boolean {
  if (!url) return false
  try {
    const u = new URL(url)
    return /^\/?(index\.\w+)?$/.test(u.pathname) && !u.search
  } catch {
    return false
  }
}

/** A page of the shul's and the parts it gave on its last read. */
export type PageParts = { url: string; parts: readonly PartGiven[] }

/** The page that speaks for a usual part (Shabbos, the weekdays), when
 *  it isn't this one: of the shul's pages that give the part, a page
 *  other than the home page first (a home page's box of usual times is a
 *  summary, and Sons of Israel's was out of date, Nov 23), then the one
 *  giving the most of it, then the first by address. Only that page files
 *  anything for the part, and it speaks for the whole part (the shul
 *  rules review, step 3, Dec 3). This week's schedule isn't a page's: it
 *  is weighed by source (shulTimes.ts). */
export function speaksFor(url: string, given: PartGiven, others: readonly PageParts[]): string | null {
  if (given.part === 'week') return null
  const rank = (u: string, size: number) => [isHomePage(u) ? 0 : 1, size] as const
  const beats = (a: { url: string; size: number }, b: { url: string; size: number }) => {
    const [ah, as] = rank(a.url, a.size)
    const [bh, bs] = rank(b.url, b.size)
    return ah !== bh ? ah > bh : as !== bs ? as > bs : a.url < b.url
  }
  const mine = { url, size: given.size }
  let best: { url: string; size: number } | null = null
  for (const o of others) {
    if (o.url === url) continue
    const p = o.parts.find((x) => x.part === given.part)
    if (!p || p.size <= 0) continue
    const them = { url: o.url, size: p.size }
    if (beats(them, mine) && (!best || beats(them, best))) best = them
  }
  return best?.url ?? null
}

/** The page a watch's finding was read from, as its source's note ends
 *  ("From their website, changed Oct 19: https://…"). */
export function pageOfNote(note: unknown): string | null {
  return typeof note === 'string' ? (note.match(/(https?:\/\/\S+)\s*$/)?.[1] ?? null) : null
}
