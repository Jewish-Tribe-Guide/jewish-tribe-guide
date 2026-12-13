import type { DirectoryResource } from '@/types'
import { holdsListings, selectValues, statusFieldOf, type CategoryConfig } from '@/lib/categories'
import { businessClosure, getOpenStatus, hasAnyHours, hoursNextOpeningAt } from '@/lib/hours'
import { minyanimPage } from '@/lib/davening'
import { eruvView, type Eruv, type EruvTone } from '@/lib/eruv'
import { KOSHER_SECTION } from '@/lib/boxDates'
import type { CheckRan } from '@/lib/checksRun'

// ── The phone home (the user, Oct 17) ───────────────────────────────────────
// No headline and no mission: a greeting, the
// search, then "Right now" (what's open, or Shabbos), then the categories as
// tiles. What those say is worked out here, so it can be tested with a fixed
// clock.

/** A check counts as recent for a week. */
const WEEK_MS = 7 * 24 * 60 * 60 * 1000
/** How far ahead of the device's clock a check may seem to be. */
const SKEW_MS = 10 * 60 * 1000

/** What the guide's own checks read (sourceConfirm.ts, the menu watch),
 *  in the order the sheet names them. */
export type CheckKind = 'times' | 'mikvah' | 'kosher' | 'menus' | 'hospitals' | 'eruv'

const CHECK_WORDS: Record<CheckKind, string> = {
  times: 'minyan times',
  mikvah: 'mikvah hours',
  kosher: 'kosher certifications',
  menus: 'menus',
  hospitals: 'hospitals',
  eruv: 'eruv status',
}
const CHECK_ORDER = Object.keys(CHECK_WORDS) as CheckKind[]

/** When each of the guide's checks last left a date on a place, read off
 *  the places (boxDates.ts) with no clock, so About's server render can
 *  work it out and hand the page a few dates instead of every listing.
 *  Only places in a category the guide shows count. */
export type LastChecks = {
  /** The newest Google check on any place; null where none is (the
   *  community doesn't sync). */
  google: string | null
  /** The newest date each of the guide's own checks left. */
  checks: Partial<Record<CheckKind, string>>
}

export function lastChecks(listings: readonly DirectoryResource[], categories: readonly CategoryConfig[]): LastChecks {
  const byId = new Map(categories.map((c) => [c.id, c]))
  let google: string | null = null
  const checks: Partial<Record<CheckKind, string>> = {}
  const newer = (a: string | null | undefined, b: string) => (a && Date.parse(a) >= Date.parse(b) ? a : b)
  for (const l of listings) {
    const category = byId.get(l.category)
    if (!category) continue
    if (l.googleSyncedAt && !Number.isNaN(Date.parse(l.googleSyncedAt))) google = newer(google, l.googleSyncedAt)
    for (const [kind, at] of checkDates(l, category)) checks[kind] = newer(checks[kind], at)
  }
  return { google, checks }
}

// A phone's clock can run a few minutes behind the server's, so a check
// made just now can look like it's still to come.
const recent = (iso: unknown, now: number) => {
  const t = typeof iso === 'string' ? Date.parse(iso) : NaN
  return !Number.isNaN(t) && t <= now + SKEW_MS && now - t < WEEK_MS
}

/** Every date a check left on one place, by the kind of check. */
function checkDates(l: DirectoryResource, category: CategoryConfig): [CheckKind, string][] {
  const out: [CheckKind, string][] = []
  const valid = (at: unknown): at is string => typeof at === 'string' && !Number.isNaN(Date.parse(at))
  for (const [key, from] of Object.entries(l.sectionFrom ?? {})) {
    if (!valid(from?.at)) continue
    if (key === 'weekday' || key === 'shabbos') out.push(['times', from.at])
    else if (key === KOSHER_SECTION) out.push(['kosher', from.at])
    else {
      const type = category.detailFields.find((f) => f.key === key)?.type
      if (type === 'boolean') out.push(['mikvah', from.at])
      else if (type === 'contacts') out.push(['hospitals', from.at])
    }
  }
  const menu = l.itemMenu && typeof l.itemMenu === 'object' ? Object.values(l.itemMenu as Record<string, Record<string, unknown>>) : []
  for (const m of menu) if (m && typeof m === 'object') for (const at of Object.values(m)) if (valid(at)) out.push(['menus', at])
  return out
}

// ── How this guide stays right (About) ─────────────────────────────────────

export type SourcesRead = {
  /** Google's check ran this week. */
  google: boolean
  /** What the guide's own checks read this week, in the sheet's order. */
  checks: CheckKind[]
}

/** What the guide actually checked in the last week: what the places'
 *  box dates show (lastChecks), the eruvim's last checks, and the checks
 *  that read their pages properly this week (/api/checks, checksRun.ts).
 *  The last matters most: a check that read a shul's page and found its
 *  times differed dates nothing, so read off the places alone, minyan
 *  times, mikvah hours and hospitals went unnamed (the user, Oct 23).
 *  Only these are named: a check that's set up but hasn't run claims
 *  nothing. */
export function sourcesRead(last: LastChecks, eruvChecks: readonly (string | null)[], now: number, ran: readonly CheckRan[] = []): SourcesRead {
  const eruv = eruvChecks.some((at) => recent(at, now))
  const read = new Set(ran.filter((c) => recent(c.at, now)).map((c) => c.kind))
  return {
    google: recent(last.google, now),
    checks: CHECK_ORDER.filter((k) => read.has(k) || (k === 'eruv' ? eruv : recent(last.checks[k], now))),
  }
}

/** The sheet's first line (the user, Oct 23): everything the guide checks,
 *  with no source named, then Google: "Minyan times, mikvah hours, kosher
 *  certifications, menus, hospitals and eruv status. Places on Google Maps
 *  are checked against Google." Null when nothing was checked, and the
 *  sheet leaves the line out. */
export function sourcesSentence(read: SourcesRead): string | null {
  const words = read.checks.map((k) => CHECK_WORDS[k])
  const list = words.length === 0 ? null : words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`
  const sentences = [list && `${list.charAt(0).toUpperCase()}${list.slice(1)}.`, read.google && 'Places on Google Maps are checked against Google.'].filter((x): x is string => !!x)
  return sentences.length ? sentences.join(' ') : null
}

// ── Right now, on a weekday ─────────────────────────────────────────────────

export type OpenNowRow = {
  category: CategoryConfig
  /** Places in it open now. */
  open: number
  /** "44 kosher items tracked" where the category keeps a list of items
   *  (the user, Oct 17: that we know what's in the store is the point, and
   *  a small honest number grows). Otherwise "6 meat · 20 dairy · 33
   *  parve": the open places by the category's first pick-list a visitor
   *  can filter by, in the admin's order, at most three. Empty when it has
   *  neither. */
  parts: string[]
  /** With nothing open (board V3, Nov 15): when the first place opens and
   *  which, so overnight the row says "Opens 7 AM" instead of going. */
  opens?: { at: string; first: string }
}

/** What's open now, in the first `limit` categories (the admin's order)
 *  whose places say their hours: on Philly's home, Food and Grocery. A
 *  category with nothing open says when its first place opens (board V3,
 *  the user, Nov 15: overnight the card used to go). Not on Shabbos or Yom
 *  Tov (the caller's to know). */
export function openNowRows(listings: readonly DirectoryResource[], categories: readonly CategoryConfig[], now: Date, limit = 2): OpenNowRow[] {
  return readyMadeRightNow(categories, listings, limit).flatMap((category) => openNowRow(category, listings, now) ?? [])
}

/** One category's row: how many places are open, or, with none, when the
 *  first opens. Null when nothing in it says its hours. */
export function openNowRow(category: CategoryConfig, listings: readonly DirectoryResource[], now: Date): OpenNowRow | null {
  const hoursKeys = hoursKeysOf(category)
  const places = listings.filter((l) => l.category === category.id)
  const open = places.filter((p) => getOpenStatus(p as Record<string, unknown>, hoursKeys, now).isOpen)
  if (open.length === 0) {
    const opens = firstToOpen(places, hoursKeys, now)
    return opens ? { category, open: 0, parts: [], opens } : null
  }
  const tracked = itemsTracked(category, places)
  return { category, open: open.length, parts: tracked ? [tracked] : openParts(category, open) }
}

const hoursKeysOf = (category: CategoryConfig) => category.detailFields.filter((f) => f.type === 'hours').map((f) => f.key)

// ── What Right now answers (board V1, the user, Nov 15) ─────────────────────
// An admin picks which categories Right now answers on a weekday, from the
// ones that can say something about now. What each says comes from its
// kind and fields, never from which category it is:
//   open    places with hours: "25 open now", overnight "Opens 7 AM".
//   minyan  the community's minyan page (minyanimPage): the next minyan.
//   eruv    a page with a Status field: whether its eruv is up.

export type RightNowAnswer = 'open' | 'minyan' | 'eruv'
export type RightNowPick = { category: CategoryConfig; answer: RightNowAnswer }

/** What a category can answer in Right now, or null when it can't. */
export function rightNowAnswer(category: CategoryConfig, categories: readonly CategoryConfig[], listings: readonly DirectoryResource[]): RightNowAnswer | null {
  if (!holdsListings(category)) return null
  // A page with a Status field answers whether its eruv is up (tracker 110).
  if (statusFieldOf(category)) return 'eruv'
  if (minyanimPage(categories, listings)?.id === category.id) return 'minyan'
  const hoursKeys = hoursKeysOf(category)
  if (hoursKeys.length === 0) return null
  return listings.some((l) => l.category === category.id && hoursKeys.some((k) => hasAnyHours(l[k]))) ? 'open' : null
}

/** Every category that can answer, in the admin's order: the admin's list. */
export function rightNowPicks(categories: readonly CategoryConfig[], listings: readonly DirectoryResource[]): RightNowPick[] {
  return categories.flatMap((category) => {
    const answer = rightNowAnswer(category, categories, listings)
    return answer ? [{ category, answer }] : []
  })
}

/** What Right now shows: the admin's choice, in their order, leaving out
 *  any category that's gone or can't answer any more; with no choice (null),
 *  the ready-made one, the first two categories whose places say their
 *  hours. */
export function rightNowChosen(categories: readonly CategoryConfig[], listings: readonly DirectoryResource[], chosen: readonly string[] | null): RightNowPick[] {
  if (chosen === null) return readyMadeRightNow(categories, listings, 2).map((category) => ({ category, answer: 'open' }))
  return chosen.flatMap((id) => {
    const category = categories.find((c) => c.id === id)
    const answer = category && rightNowAnswer(category, categories, listings)
    return category && answer ? [{ category, answer }] : []
  })
}

/** The first `limit` listing categories whose places say their hours. */
function readyMadeRightNow(categories: readonly CategoryConfig[], listings: readonly DirectoryResource[], limit: number): CategoryConfig[] {
  return categories
    .filter((c) => c.kind === 'listing' && hoursKeysOf(c).length > 0 && listings.some((l) => l.category === c.id && hoursKeysOf(c).some((k) => hasAnyHours(l[k]))))
    .slice(0, limit)
}

/** The place that opens soonest, and when: "7 AM", or "Mon 7 AM" on
 *  another day. A place Google says is closed doesn't count. */
function firstToOpen(places: readonly DirectoryResource[], hoursKeys: string[], now: Date): { at: string; first: string } | null {
  let best: { minutes: number; label: string; name: string } | null = null
  for (const p of places) {
    if (businessClosure(p as Record<string, unknown>)) continue
    for (const k of hoursKeys) {
      const next = hoursNextOpeningAt(p[k], now)
      if (next && (!best || next.minutes < best.minutes)) best = { ...next, name: p.name }
    }
  }
  return best && { at: best.label, first: best.name }
}

/** "44 kosher items tracked": how many different things the category's
 *  counted list (the tags field shown on its rows) holds across all its
 *  places, not just the open ones, in the admin's own word for one
 *  ("kosher item", "dish"). Null without such a list, or while it's empty. */
function itemsTracked(category: CategoryConfig, places: readonly DirectoryResource[]): string | null {
  const field = category.detailFields.find((f) => f.type === 'tags' && f.showCountInHeader)
  if (!field) return null
  const names = new Set<string>()
  for (const p of places) {
    for (const key of [field.key, `${field.key}_sometimes`]) for (const name of selectValues(p[key])) if (name.trim()) names.add(name.trim().toLowerCase())
  }
  if (names.size === 0) return null
  const noun = field.countLabel?.trim().toLowerCase() || 'item'
  return `${names.size} ${names.size === 1 ? noun : plural(noun)} tracked`
}

/** "kosher items", "dishes". */
const plural = (noun: string) => (/(s|sh|ch|x|z)$/.test(noun) ? `${noun}es` : `${noun}s`)

/** "6 meat · 20 dairy", by the first single-choice pick-list a visitor can
 *  filter the category by. The admin's own words, lower-cased and never
 *  made plural: "Meat" can't become "meats", and "Kosher Items" is plural
 *  already. */
function openParts(category: CategoryConfig, open: readonly DirectoryResource[]): string[] {
  const field = category.detailFields.find((f) => f.type === 'select' && f.filterable && !f.multiSelect && (f.options?.length ?? 0) > 0)
  if (!field) return []
  return field
    .options!.map((o) => [o.label, open.filter((p) => selectValues(p[field.key]).includes(o.value)).length] as const)
    .filter(([, n]) => n > 0)
    .slice(0, 3)
    .map(([label, n]) => `${n} ${label.toLowerCase()}`)
}

// ── The label over Right now ────────────────────────────────────────────────

/** "Tuesday"; Saturday is "Shabbos" while it is Shabbos, and "Saturday"
 *  once havdalah has passed (the user, Nov 14: "Shabbos" over what's open
 *  on Saturday night was wrong). No Hebrew date (the user, Oct 18: the
 *  phone home read as too Jewish for everyone it serves). Null before
 *  there's a clock. */
export function rightNowDay(now: number | null, timezone: string, inShabbos: boolean): string | null {
  if (now === null) return null
  const weekday = new Date(now).toLocaleDateString('en-US', { weekday: 'long', timeZone: timezone })
  return weekday === 'Saturday' && inShabbos ? 'Shabbos' : weekday
}

// ── The greeting at the top (board H2b, Dec 12) ─────────────────────────────

export type Greeting = {
  /** "Good evening". Plain, not a Jewish greeting (the user, Dec 12: "maybe
   *  just a hello or something regular"). */
  hello: string
  /** "Saturday night", for "Saturday night in Philadelphia". Before 5am it
   *  is still the night before. */
  when: string
}

export function greeting(now: number | null, timezone: string): Greeting | null {
  if (now === null) return null
  const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: timezone }).format(new Date(now))) % 24
  const day = new Date(hour < 5 ? now - 6 * 60 * 60 * 1000 : now).toLocaleDateString('en-US', { weekday: 'long', timeZone: timezone })
  if (hour >= 5 && hour < 12) return { hello: 'Good morning', when: `${day} morning` }
  if (hour >= 12 && hour < 17) return { hello: 'Good afternoon', when: `${day} afternoon` }
  return { hello: 'Good evening', when: `${day} ${hour >= 17 && hour < 21 ? 'evening' : 'night'}` }
}

// ── The eruvim, on the Friday card ──────────────────────────────────────────

export type EruvSummary = {
  /** "Lower Merion Eruv is down", said first, in red, so it can't hide in
   *  a count. Null when none is. */
  down: string | null
  /** The rest, counted: "3 up", "1 not posted yet", "2 by phone". */
  parts: { tone: EruvTone; text: string }[]
}

/** The Friday card's line for someone who hasn't said where they are (the
 *  user, Oct 17): every eruv counted by what its status honestly is, in the
 *  Eruv page's own terms (eruvView). One with only a hotline is "by phone",
 *  never up or unknown. Null with no eruvim. */
export function eruvSummary(eruvim: readonly Eruv[], now: Date, timezone: string, candles: number | null): EruvSummary | null {
  if (eruvim.length === 0) return null
  const views = eruvim.map((e) => ({ name: e.name, view: eruvView(e, now, timezone, candles) }))
  const count = (test: (v: (typeof views)[number]['view']) => boolean) => views.filter((x) => test(x.view)).length
  const downNames = views.filter((x) => x.view.tone === 'red').map((x) => x.name)
  const notPosted = (v: { label: string }) => v.label === 'Not posted yet this week'
  const parts: EruvSummary['parts'] = []
  const add = (tone: EruvTone, n: number, text: string) => n > 0 && parts.push({ tone, text: `${n} ${text}` })
  add('green', count((v) => v.tone === 'green'), 'up')
  add('amber', count((v) => v.tone === 'amber' && notPosted(v)), 'not posted yet')
  add('amber', count((v) => v.tone === 'amber' && !notPosted(v)), 'couldn’t be read')
  add('grey', count((v) => v.label === 'No status online'), 'by phone')
  const down = downNames.length === 0 ? null : `${joinNames(downNames)} ${downNames.length === 1 ? 'is' : 'are'} down`
  return { down, parts }
}

/** "A", "A and B", "A, B and C". */
function joinNames(names: readonly string[]): string {
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}
