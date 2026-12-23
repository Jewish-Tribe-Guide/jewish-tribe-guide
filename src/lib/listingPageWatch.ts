import type { CategoryConfig } from './categories'
import type { FieldRead } from './fieldChanges'
import type { Proposal } from './messageReader'
import type { SubmissionSource } from './submissionSource'
import type { CheckFound, Watch } from './watches'
import type { MenuSource } from './menuReader'
import { seasonFromNotes, seasonOf, type UpdateRow } from './scheduleUpdate'
import { CALENDAR_HEADING } from './calendarFeed'
import { formatDays, isUsualDayKey, parseTimeToMinutes, TEFILLAH_LABELS, TEFILLAH_ORDER, type MinyanDayKey } from './davening'
import { DAY_KEYS, fmt12, formatHoursSummary } from './hours'
import { dateText } from './schedules'
import { hoursSections } from './hoursSections'
import { CONTACT_SECTION, googleKeeps } from './contactRead'
import { THIS_WEEK_SECTION } from './boxDates'
import { THEIR_WEBSITE } from './sourceNames'

// ── Watching a listing's own web page (the user, Oct 19) ────────────────────
// A shul's page of its usual minyan times, or a mikvah's page of its hours,
// tied by an admin to the listing it keeps current, the way a Refuah page is
// tied to its hospital. Read every morning, as a menu is (menuWatch.ts): the
// page's words are fingerprinted, which costs nothing, and only when they
// change does the AI read it, with the cheapest model. What it read that
// differs from the listing goes to the moderation queue for an admin.
//
// Rules (Oct 19):
//   - Filed only when the page changes. A website is often behind the
//     shul's newsletter, so a standing difference is the newsletter being
//     newer, not news; the note says "From their website, changed <date>"
//     so the admin can weigh it.
//   - A page that agrees with the listing dates it by name, as Keystone-K,
//     Mekor and Refuah do (sourceConfirm.ts): "If the website shows it then
//     the website shows it" (the user, Oct 23; it was "the AI reads but
//     never confirms", Oct 19, and the dates sat at the last approval).
//     An unchanged page that agreed dates it again each morning without
//     the AI, while the listing stays as it was when read (listedAs).
//   - The same suggestion is never filed twice, approved or rejected, and
//     a listing with a suggestion already in the queue is left until it's
//     settled.
//
// Pure: no database, no network. listingPageRun.ts reads and files.

/** The `created_by` of a listing-page watch, so the daily run reads it for
 *  the listing's times or hours, and the Watches tab groups it. */
export const LISTING_PAGE_WATCH_CREATOR = 'listing pages'

/** Who files its suggestions, as the queue says it. */
export const LISTING_PAGE_WATCH_NAME = 'Their website (automated)'

/** The longest page text the readers are given: the events reader's
 *  (eventsPageReader.ts). 8,000 cut a month calendar, whose text runs from
 *  the 1st, before this week (New Rochelle's and Plainview's, Dec 19). */
export const MAX_PAGE_TEXT = 40_000

/** The `created_by` of a page found from the listing's website by the
 *  morning's search (hoursJob.ts), not given by an admin. Read the same. */
export const LISTING_PAGE_FOUND_CREATOR = 'listing pages (found)'

export function isListingPageWatch(w: Pick<Watch, 'createdBy'>): boolean {
  return w.createdBy === LISTING_PAGE_WATCH_CREATOR || w.createdBy === LISTING_PAGE_FOUND_CREATOR
}

/** What a listing's page is read for: a shul's usual minyan times, or the
 *  weekly hours fields (a mikvah's hours, women's hours, men's, keilim).
 *  Null when its category has neither, and the page has nothing to give. */
export type PageReads = { kind: 'times'; key: string } | { kind: 'hours'; keys: string[]; notes: string[] }

/** Every category's plain "Hours" field, the one Google keeps. */
const PLAIN_HOURS_KEY = 'hours'

export function pageReadsFor(category: Pick<CategoryConfig, 'detailFields'>): PageReads | null {
  const minyanim = category.detailFields.find((f) => f.type === 'minyanim')
  if (minyanim) return { kind: 'times', key: minyanim.key }
  const hours = category.detailFields.filter((f) => f.type === 'hours').map((f) => f.key)
  // A mikvah's page gives women's, men's or keilim hours, never the plain
  // "Hours" beside them: offered that, the AI put Lower Merion's women's
  // hours there and missed that they had changed (the user, Oct 20).
  const named = hours.filter((k) => k !== PLAIN_HOURS_KEY)
  const keys = named.length ? named : hours
  // And each section's notes (the user, Oct 22): "by appointment, 48 hours
  // ahead" can be all a mikvah's page says of its hours.
  const notes = hoursSections(category, keys).flatMap((s) => (s.notes ? [s.notes] : []))
  return hours.length ? { kind: 'hours', keys, notes } : null
}

/** What a job reads a place's page for by itself. Null too for a category with
 *  only the plain "Hours", which Google keeps: no job reads a food place's or
 *  a hospital's hours off its website (hoursJobCategories), so it isn't told
 *  one does, and its website is read as any other's. */
export function jobPageReads(category: Pick<CategoryConfig, 'detailFields'>): PageReads | null {
  const reads = pageReadsFor(category)
  return reads?.kind === 'hours' && reads.keys.includes(PLAIN_HOURS_KEY) ? null : reads
}

/** The boxes a page that agrees with the listing dates (sourceConfirm.ts):
 *  only what it read (the user, Oct 23). A shul's usual weekday and Shabbos
 *  times and this week's (its schedules are read beside them); a mikvah's section for each of its hours and notes read, and the
 *  contact box for plain hours Google doesn't keep; the contact box too
 *  when its phone or email were read and agree (`contactAgrees`). */
export function pageReadBoxes(category: Pick<CategoryConfig, 'detailFields'>, listing: Record<string, unknown>, reads: PageReads, contactAgrees: boolean): string[] {
  const boxes = new Set<string>(contactAgrees ? [CONTACT_SECTION] : [])
  if (reads.kind === 'times') return [...new Set(['weekday', 'shabbos', THIS_WEEK_SECTION, ...boxes])]
  for (const key of [...reads.keys, ...reads.notes]) {
    const audience = category.detailFields.find((f) => f.key === key)?.audienceKey
    if (audience) boxes.add(audience)
    else if (!(key === PLAIN_HOURS_KEY && googleKeeps(listing, 'hours'))) boxes.add(CONTACT_SECTION)
  }
  return [...boxes]
}

/** For the AI reading a page for hours: what each field holds now, so it
 *  can tell which of a mikvah's hours the page gives. Without it, "open
 *  7:30–9:30 PM every weeknight" went nowhere, or to the wrong field
 *  (Oct 20). It proposes only what the page says. Null with one field. */
export function hoursNowIntro(name: string, category: Pick<CategoryConfig, 'detailFields'>, keys: readonly string[], listing: Record<string, unknown>, notes: readonly string[] = []): string | null {
  if (keys.length + notes.length < 2) return null
  const labelOf = (k: string) => category.detailFields.find((f) => f.key === k)?.label ?? k
  const lines = [
    ...keys.map((k) => `${labelOf(k)}: ${listing[k] ? formatHoursSummary(listing[k]) : 'none listed'}`),
    ...notes.map((k) => `${labelOf(k)}: ${typeof listing[k] === 'string' && listing[k].trim() ? listing[k].trim() : 'none listed'}`),
  ]
  // "Every one, the same ones too": told what's listed, the AI otherwise
  // gives only what differs, and a page that agrees reads as giving
  // nothing. A time set by candle lighting can't be weekly hours: offered,
  // LMC's men's Friday crowded out the rest of the week (Oct 20).
  return [
    `What the guide lists for ${name} now, only so you can tell which hours the page gives:`,
    ...lines,
    'Give every weekly hours the page states, the ones that match the guide too, and only what the page says. Leave out a day whose time is set by sunrise, sunset, candle lighting or appointment: weekly hours can’t hold it.',
    // Dec 22: "Weekdays 5:30 am – 10:00 am / Friday: 6:00 am until 1 hour
    // before Shabbat" came back Monday to Friday 5:30 to 10:00 (B'nai
    // Sephardim), and a Shabbos that closes at 10 was given the weekdays'
    // noon (the set-aside mikvahs). The first wording then took Friday
    // off a line that names it ("Monday – Friday mornings", second reading).
    'Each day has only the hours of its own line. A day the page gives a line of its own (Friday, Shabbos, Sunday) never takes the hours of the days beside it: when its own line can’t be weekly hours (it ends at sunset or candle lighting), leave that day out of the hours and put its line in that section’s note, in the page’s words. The word "Weekdays" alone, beside a separate line for Friday, is Monday to Thursday; a line that itself names Friday ("Monday – Friday mornings") keeps Friday, even when another line gives Erev Shabbat more hours.',
    // Mikvahs that say what they don't do (Dec 20): Scarsdale's "We do not
    // allow Toiveling" read as a keilim note, Adat Yeshurun's "exclusively
    // a women's mikvah" as a men's one; either would show the section as
    // offered. Beth Jacob's community mikvah page gave its women's mikvah
    // men's and keilim notes. Dec 22, the user: a place is where it is
    // ("it's not about what the shul names, it's about where it is"), and
    // Beth Jacob's community mikvah is in the same building, 3778 Park
    // Blvd, so its men's and keilim hours are this listing's after all.
    'When the page says the mikvah doesn’t offer a section (no keilim, women only), give nothing for that section, not even a note.',
    `A mikvah is where it is, not what the shul calls it: hours for a mikvah at ${typeof listing.address === 'string' && listing.address.trim() ? `${name}’s address (${listing.address.trim()})` : `${name}’s address`} or in its building are ${name}’s, whatever the page names it. A page about a mikvah at another address gives nothing.`,
    ...(notes.length
      ? [
          'Give each section’s notes too: what its hours can’t hold (by appointment, how far ahead to book, times set by sunrise, sunset or candle lighting, Motzei Shabbos, where the entrance is, a door code), all of them together in one note, in the page’s own words. When the guide’s note already says what the page says, give the guide’s note unchanged.',
        ]
      : []),
  ].join('\n')
}

export function listingPageLabel(name: string, reads: PageReads): string {
  return `${name} · ${reads.kind === 'times' ? 'davening times' : 'hours'} on their website`
}

/** The hours changes the message reader read for this listing, and only
 *  hours: a page's phone or address is for another day. A page that names
 *  no other place is about this one, so a proposal for no place counts. */
/** Hours with both ends, or closed. One end only is half of what the
 *  page said: Denver's "Sun-Thu: Sunrise to Noon" read as "closes 12:00
 *  PM" (Dec 20). Its notes carry it in the page's words instead. */
const wholeHours = (h: { open?: string | null; close?: string | null; closed?: boolean }) => h.closed || (!!h.open && !!h.close)

export function hoursReads(proposals: Proposal[], listingId: string, keys: readonly string[], notes: readonly string[] = []): FieldRead[] {
  const wanted = new Set(keys)
  const noted = new Set(notes)
  return proposals.flatMap((p) =>
    p.kind === 'fields' && (p.listingId === listingId || (p.listingId === null && !p.ask))
      ? p.changes.filter((c) => (wanted.has(c.key) && c.hours && wholeHours(c.hours)) || (noted.has(c.key) && typeof c.value === 'string' && c.value.trim() !== ''))
      : [],
  )
}

/** A section's notes come from the page that gives its hours (the user,
 *  Dec 21). Lower Merion's home page gives the women's hours and notes,
 *  and its appointments and FAQ pages each gave the women's notes again
 *  in other words, so every read replaced the last one's. A page that
 *  doesn't give a section's hours drops its notes for that section when
 *  another of the place's pages last gave them; with no such page its
 *  notes stand. `left`: what it dropped, and to which page. */
export function notesFromHoursPage(
  changes: FieldRead[],
  sections: readonly { label: string; hours: string | null; notes: string | null }[],
  elsewhere: readonly { url: string; hours: readonly string[] }[],
): { changes: FieldRead[]; given: string[]; left: { label: string; url: string }[] } {
  const given = sections.flatMap((s) => (s.hours && changes.some((c) => c.key === s.hours) ? [s.hours] : []))
  const left: { label: string; url: string }[] = []
  const drop = new Set<string>()
  for (const s of sections) {
    if (!s.notes || !s.hours || given.includes(s.hours) || !changes.some((c) => c.key === s.notes)) continue
    const owner = elsewhere.find((p) => p.hours.includes(s.hours!))
    if (!owner) continue
    drop.add(s.notes)
    left.push({ label: s.label, url: owner.url })
  }
  return { changes: changes.filter((c) => !drop.has(c.key)), given, left }
}

/** A section's note as read, or the listing's own when the two say the
 *  same in the same words: Lower Merion's page sets its paragraphs a blank
 *  line apart, the listing one line, and that read as a change (Oct 22). */
export function sameNoteAsListed(changes: FieldRead[], notes: readonly string[], listing: Record<string, unknown>): FieldRead[] {
  const words = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : null)
  return changes.map((c) => (notes.includes(c.key) && words(c.value) !== null && words(c.value) === words(listing[c.key]) ? { ...c, value: listing[c.key] } : c))
}

/** When a mikvah's notes began to be read on the live site (PR #340). A
 *  page last read before then, and unchanged since, is read once more for
 *  them (the user, Oct 22: "not viewing some notes as updates"). */
export const NOTES_READ_FROM = '2026-10-22T17:45:49Z'

/** "Oct 20", the day the page was seen to change. */
export function changedOn(now: number, timeZone = 'America/New_York'): string {
  return new Date(now).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone })
}

/** The suggestion's note: where it's from, when the page changed (or, from
 *  "Check now" on a page that hadn't, when it was read), and what it
 *  changes, a line each. */
export function listingPageNote(url: string, on: string, lines: readonly string[], seen: 'changed' | 'read' = 'changed'): string {
  return [`From their website, ${seen} ${on}: ${url}`, lines.join('\n')].join('\n\n')
}

// ── What a full read found (the user, Oct 20) ───────────────────────────────
// "Check now" has the AI read the page whether or not it changed, and the
// row keeps what it read and whether that agrees with the listing
// (watches.ts, WatchCheck), so an admin can tell a watch that reads the
// right things from one that only opens the page.

/** How many lines of what it read a check keeps. */
export const CHECK_READ_LINES = 8

/** Where a page's words came from: a PDF, its calendar, or the page. */
export function checkFrom(source: Pick<MenuSource, 'text' | 'pdf'>, opts: { pictures?: boolean } = {}): CheckFound['from'] {
  if (opts.pictures || (!source.text && !source.pdf)) return 'pictures'
  if (!source.text) return 'pdf'
  return source.text.startsWith(CALENDAR_HEADING) ? 'calendar' : 'page'
}

/** A clock time as the site writes it ("6:45am" → "6:45 AM"); a time
 *  that isn't a clock ("15 min before sunset") as the page wrote it. */
function clockText(time: string): string {
  if (!/^\d{1,2}:\d{2}\s*(am|pm)?$/i.test(time.trim())) return time
  const m = parseTimeToMinutes(time)
  return fmt12(`${Math.floor(m / 60)}:${m % 60}`)
}

/** Days in their runs: "Sun–Thu, Sat", where formatDays, which the rest
 *  of the site shows minyanim with, says "Sun, Mon, Tue, Wed, Thu, Sat". */
function dayRuns(days: readonly MinyanDayKey[]): string {
  const sorted = DAY_KEYS.filter((d) => days.includes(d))
  if (sorted.length !== days.length || sorted.length === DAY_KEYS.length) return formatDays([...days])
  const runs: (typeof sorted)[] = []
  for (const d of sorted) {
    const last = runs[runs.length - 1]
    if (last && DAY_KEYS.indexOf(d) === DAY_KEYS.indexOf(last[last.length - 1]) + 1) last.push(d)
    else runs.push([d])
  }
  return runs.map((r) => formatDays(r)).join(', ')
}

/** The times the AI read off the page, a line per minyan: "Shacharis
 *  Mon–Fri 7:00 AM", and a dated one "Mincha Sun Oct 25 6:05 PM". Only
 *  what the page gives, never the listing's times it left alone. */

export function timesReadLines(rows: readonly UpdateRow[]): string[] {
  // Two minyanim at one time on one day are two lines, not one.
  // Its notes too, so two at one time say what tells them apart (Shomrai
  // Emunah's two rooms, Dec 19); a season in them is said as the season.
  const noted = (notes: string | undefined) => {
    const n = seasonFromNotes({ notes }).notes
    if (!n) return ''
    // A mark the page writes in brackets, "(BM)", keeps its own (Teaneck,
    // Dec 20: "((BM))").
    return /^\(/.test(n) ? ` ${n}` : ` (${n})`
  }
  const weekly = new Map<string, { tefillah: UpdateRow['tefillah']; time: string; season: string; note: string; days: MinyanDayKey[] }[]>()
  const dated: UpdateRow[] = []
  for (const r of rows) {
    if (r.status === 'gone' || r.status === 'kept') continue
    if (!isUsualDayKey(r.day)) {
      dated.push(r)
      continue
    }
    const time = clockText(r.time)
    // "· Summer": a page that gives both seasons says which is which.
    const s = r.season ?? seasonOf({ notes: r.notes })
    const season = s ? ` · ${s === 'summer' ? 'Summer' : 'Winter'}` : ''
    const note = noted(r.notes)
    const key = `${r.tefillah} ${time}${season}${note}`
    const groups = weekly.get(key) ?? []
    let g = groups.find((x) => !x.days.includes(r.day as MinyanDayKey))
    if (!g) groups.push((g = { tefillah: r.tefillah, time, season, note, days: [] }))
    g.days.push(r.day as MinyanDayKey)
    weekly.set(key, groups)
  }
  const order = (t: UpdateRow['tefillah'], time: string) => TEFILLAH_ORDER.indexOf(t) * 10_000 + (parseTimeToMinutes(time) || 0)
  const lines = [...weekly.values()]
    .flat()
    .sort((a, b) => order(a.tefillah, a.time) - order(b.tefillah, b.time))
    .map((g) => `${TEFILLAH_LABELS[g.tefillah]} ${dayRuns(g.days)} ${g.time}${g.season}${g.note}`)
  const once = [...dated]
    .sort((a, b) => a.day.localeCompare(b.day) || order(a.tefillah, a.time) - order(b.tefillah, b.time))
    .map((r) => `${TEFILLAH_LABELS[r.tefillah]} ${dateText(r.day, { weekday: true })}${r.occasion ? ` (${r.occasion})` : ''} ${clockText(r.time)}${noted(r.notes)}`)
  return [...lines, ...once]
}

/** The hours the AI read off the page, a line each: "Women’s Hours,
 *  Sun–Thu: 7:00 PM–10:00 PM". */
export function hoursReadLines(reads: readonly FieldRead[], category: Pick<CategoryConfig, 'detailFields'>): string[] {
  return reads.flatMap((r) => {
    const h = r.hours
    const label = category.detailFields.find((f) => f.key === r.key)?.label ?? r.key
    if (!h) {
      if (typeof r.value !== 'string' || !r.value.trim()) return []
      const v = r.value.trim().replace(/\s+/g, ' ')
      return [`${label}: ${v.length > 120 ? `${v.slice(0, 119)}…` : v}`]
    }
    const days = h.days === 'all' ? 'every day' : dayRuns(h.days)
    const said = h.closed ? 'closed' : h.open && h.close ? `${fmt12(h.open)}–${fmt12(h.close)}` : h.open ? `opens ${fmt12(h.open)}` : `closes ${fmt12(h.close!)}`
    return [`${label}, ${days}: ${said}${h.when === 'one_day' ? ' (one day only)' : ''}`]
  })
}

/** What a read found, kept to its first few lines. */
export function pageCheck(
  what: 'times' | 'hours' | 'dishes',
  from: CheckFound['from'],
  read: readonly string[],
  rest: Pick<CheckFound, 'differences' | 'queue' | 'note' | 'unread' | 'parts'>,
): CheckFound {
  // Something read that couldn't be set beside the listing isn't agreement:
  // Lower Merion's women's hours, read with no days, showed as "agrees"
  // when they had changed (Oct 20).
  const unread = rest.unread ?? []
  const result: CheckFound['result'] = rest.differences.length ? 'differs' : unread.length ? 'unsure' : read.length ? 'agrees' : 'nothing'
  return {
    what,
    from,
    result,
    read: read.slice(0, CHECK_READ_LINES),
    ...(read.length > CHECK_READ_LINES ? { more: read.length - CHECK_READ_LINES } : {}),
    differences: rest.differences,
    ...(unread.length ? { unread } : {}),
    queue: rest.differences.length ? rest.queue : null,
    ...(rest.note ? { note: rest.note } : {}),
    ...(rest.parts?.length ? { parts: rest.parts } : {}),
  }
}

/** Where it came from, for the queue's opened card: their own page, read by
 *  the AI, with its words beside the change. The listing is the authority
 *  on itself, as with a shul's newsletter (newsletterRun.ts), so an
 *  admin's approval dates it by name, as the page agreeing does. */
export function listingPageSource(listingName: string, url: string, on: string, text: string | null, seen: 'changed' | 'read' = 'changed'): SubmissionSource {
  return {
    readBy: 'ai',
    from: `${listingName}’s website`,
    named: THEIR_WEBSITE,
    note: `From their website, ${seen} ${on}: ${url}`,
    ...(text ? { original: text.slice(0, MAX_PAGE_TEXT) } : {}),
  }
}
