import type { DirectoryResource } from '@/types'
import type { CategoryConfig } from '@/lib/categories'
import { dayLabel, getOpenStatus } from '@/lib/hours'
import { haversineMiles, type LatLng } from '@/lib/geo'
import { foundFor, type AskResult, type SearchFound } from '@/lib/askSearch'
import type { SearchLine } from '@/lib/searchLands'
import { minyanimOn, type MinyanSlot } from '@/lib/upcomingDavening'
import { dayKeysFor, type MinyanSchedule } from '@/lib/useMinyanSchedule'
import { minyanimAhead } from '@/lib/minyanimFilters'
import { asksToday, dayIndexFor, readMinyanimSearch, shulMatches, tefillosLabel } from '@/lib/minyanimSearch'
import type { DateFacts } from '@/lib/schedules'

// ── The phone's search screen (boards S4–S7, Dec 14) ────────────────────────
// What its rows are. Before anything is typed, Right now's rows, in Right
// now's order: a category's open places, nearest first, or the minyanim
// left today. Once typed, the rows of the page home's search would send
// it to (searchLands.ts), drawn here as that page draws them: no answer
// card above them (the user: "The results below are the answer").

/** How many rows each of Right now's picks gets before anything is typed.
 *  Not decided by the user: three looked right on the board. */
export const ROWS_EACH = 3

/** A typed search's rows on a category page: listings drawn as a category
 *  page draws them, nearest first. */
const MOST_ROWS = 50

export type ScreenListing = { item: DirectoryResource; category: CategoryConfig; found?: SearchFound | null }
/** `none` is what the screen says when no slot is left: "No more Mincha
 *  today.", as Minyanim by time says it. `tomorrow`, with no day asked:
 *  how many tomorrow has, and the search that lists them. Search answers
 *  today only; tomorrow is a search of its own, a line under today's rows
 *  or the second button once today's are over (board T4, Dec 15). */
export type ScreenMinyanim = { slots: MinyanSlot[]; day: DateFacts; none?: string; tomorrow?: { count: number; label: string; query: string } }

/** What the WhatsApp ask says once today's are over (board T4): "Anyone
 *  know a Mincha still tonight?". */
export function askStillToday(text: string, nowMinutes: number): string {
  const sought = readMinyanimSearch(text)
  const what = sought?.named ? tefillosLabel(sought.tefillos) : 'minyan'
  return `Anyone know a ${what} still ${nowMinutes >= 17 * 60 ? 'tonight' : 'today'}?`
}

/** What a minyan search says with nothing to list (S6 "mincha tonight" at
 *  5 PM drew an empty screen): today's are over, or that day has none. */
export function noMinyanim(text: string, day: DateFacts, today: boolean): string {
  const sought = readMinyanimSearch(text)
  const what = sought?.named ? tefillosLabel(sought.tefillos) : 'minyanim'
  return today ? `No more ${what} today.` : `No ${what} listed on ${day.name ?? dayLabel(day.weekday)}.`
}

export type ScreenRows =
  | { kind: 'listings'; rows: ScreenListing[] }
  | { kind: 'minyanim'; minyanim: ScreenMinyanim }
  /** Something the screen has no rows of its own for (times, a card, an
   *  About page): the lines themselves. */
  | { kind: 'lines' }

/** How many the screen shows, for a screen reader: its rows, or the lines
 *  when it shows those. */
export function screenCount(rows: ScreenRows, lines: number): number {
  if (rows.kind === 'listings') return rows.rows.length
  if (rows.kind === 'minyanim') return rows.minyanim.slots.length
  return lines
}

const milesFrom = (from: LatLng | null, item: DirectoryResource) => (from && item.geo ? haversineMiles(from, item.geo) : Infinity)

/** A category's places open now, nearest first. */
export function openNearest(category: CategoryConfig, listings: readonly DirectoryResource[], now: Date, from: LatLng | null, limit = ROWS_EACH): DirectoryResource[] {
  const hoursKeys = category.detailFields.filter((f) => f.type === 'hours').map((f) => f.key)
  return listings
    .filter((l) => l.category === category.id && getOpenStatus(l as Record<string, unknown>, hoursKeys, now).isOpen)
    .map((item) => ({ item, miles: milesFrom(from, item) }))
    .sort((a, b) => a.miles - b.miles || a.item.name.localeCompare(b.item.name))
    .slice(0, limit)
    .map((x) => x.item)
}

/** The minyanim left today, as Right now's minyan line counts them; null
 *  once they're over (the user, Dec 15: search's Right now doesn't turn
 *  to tomorrow at night; home's card says tomorrow's first). */
export function minyanimLeftRows(schedule: MinyanSchedule, limit = ROWS_EACH): ScreenMinyanim | null {
  const { today } = minyanimAhead(schedule)
  return today.length && schedule.week[0] ? { slots: today.slice(0, limit), day: schedule.week[0] } : null
}

/** A minyan search's rows, as Minyanim by time lists them for the same
 *  words: its day ("tonight", "friday"), its tefillah, a shul it names,
 *  and on today only what's still ahead. */
export function minyanimFor(schedule: MinyanSchedule, text: string, shuls: readonly DirectoryResource[], from: LatLng | null): ScreenMinyanim | null {
  const sought = readMinyanimSearch(text)
  const days = schedule.week.slice(0, 7)
  const typed = dayIndexFor(sought?.when ?? null, days)
  const index = typed >= 0 ? typed : 0
  const day = days[index]
  if (!day) return null
  const asked = sought?.tefillos ?? null
  const named = sought?.terms.length ? new Set(shuls.filter((s) => shulMatches(s, sought.terms)).map((s) => s.id)) : null
  // A word that names no shul ("mincha near the hospital") narrows nothing.
  const namedIds = named && named.size > 0 ? named : null
  const byId = new Map(shuls.map((s) => [s.id, s]))
  const miles = (s: MinyanSlot) => {
    const shul = byId.get(s.shulId ?? '')
    return shul ? milesFrom(from, shul) : Infinity
  }
  const on = (d: DateFacts) =>
    minyanimOn(schedule.shuls, dayKeysFor(d), schedule.season, schedule.anchors)
      .filter((s) => (!asked || asked.includes(s.tefillah)) && (!namedIds || namedIds.has(s.shulId ?? '')))
      .sort((a, b) => (sought?.nearMe ? miles(a) - miles(b) || a.minutes - b.minutes : a.minutes - b.minutes || miles(a) - miles(b) || a.shulName.localeCompare(b.shulName)))
  const slots = on(day).filter((s) => index > 0 || s.minutes >= schedule.nowMinutes)
  // No day asked: tomorrow's, as a search of their own, so "mincha" at
  // night isn't a dead end.
  const next = typed < 0 && !asksToday(text) ? days[1] : undefined
  const count = next ? on(next).length : 0
  const label = `${sought?.named ? tefillosLabel(sought.tefillos) : 'Minyanim'} tomorrow`
  const tomorrow = count ? { count, label, query: `${text.trim()} tomorrow` } : undefined
  return { slots, day, none: noMinyanim(text, day, index === 0), ...(tomorrow ? { tomorrow } : {}) }
}

/** What a row says it matched (board S5): only the day's hours, when a day
 *  was asked ("dairy open sunday"). The page the search lands on turns its
 *  words into Filters and names no match on its rows, so neither does this
 *  ("Dairy" on every row, and the row lost what kind of place it is). */
export function rowFound(found: SearchFound | null): SearchFound | null {
  return found?.day ? { terms: found.terms, items: [], fields: [], day: found.day } : null
}

/** Nearest first, as a category page lists them. */
export function nearestFirst<T extends { item: DirectoryResource }>(rows: readonly T[], from: LatLng | null): T[] {
  return rows
    .map((row, i) => ({ row, i, miles: milesFrom(from, row.item) }))
    .sort((a, b) => a.miles - b.miles || a.i - b.i)
    .map((x) => x.row)
}

/** A typed search's rows: those of the page its first line goes to. */
export function typedRows(
  lines: readonly SearchLine[],
  result: AskResult | null,
  ctx: { listings: readonly DirectoryResource[]; categories: readonly CategoryConfig[]; schedule: MinyanSchedule | null; text: string; from: LatLng | null },
): ScreenRows {
  const first = lines[0]
  if (!first) return { kind: 'lines' }
  const categoryOf = (id: string) => ctx.categories.find((c) => c.id === id)
  const asListing = (item: DirectoryResource, found?: SearchFound | null): ScreenListing[] => {
    const category = categoryOf(item.category)
    return category ? [{ item, category, found }] : []
  }

  if (first.kind === 'minyanim' && ctx.schedule && first.categoryId) {
    const shuls = ctx.listings.filter((l) => l.category === first.categoryId)
    const minyanim = minyanimFor(ctx.schedule, ctx.text, shuls, ctx.from)
    if (minyanim) return { kind: 'minyanim', minyanim }
  }

  if (first.kind === 'eruv') {
    // Each eruv the question names (they come first, searchLands), or
    // every eruv on the page: the eruv in general starts with its page's
    // line, and the few eruvin under it are a sample, not the answer.
    const named = first.eruvId ? lines.flatMap((l) => (l.eruvId ? ctx.listings.filter((x) => x.id === l.eruvId) : [])) : []
    const items = named.length ? named : ctx.listings.filter((l) => l.category === first.categoryId)
    return { kind: 'listings', rows: items.flatMap((i) => asListing(i)) }
  }

  if (first.kind === 'listing') {
    const hitOf = (id: string) => result?.hits.find((h) => h.item.id === id)
    const rows = lines.flatMap((l) => {
      if (l.kind !== 'listing' || !l.listing) return []
      const hit = hitOf(l.listing.id)
      return asListing(l.listing, hit && result ? rowFound(foundFor(hit, result)) : null)
    })
    return { kind: 'listings', rows: nearestFirst(rows, ctx.from) }
  }

  if (first.kind === 'category' && first.categoryId && result) {
    const hits = result.hits.filter((h) => h.category.id === first.categoryId)
    // What the question found in it, nearest first, as its page lists it.
    if (hits.length) {
      const rows = hits.map((h) => ({ item: h.item, category: h.category, found: rowFound(foundFor(h, result)) }))
      return { kind: 'listings', rows: nearestFirst(rows, ctx.from).slice(0, MOST_ROWS) }
    }
    // The category named alone ("hotels"): its places, nearest first.
    const items = ctx.listings
      .filter((l) => l.category === first.categoryId)
      .map((item) => ({ item, miles: milesFrom(ctx.from, item) }))
      .sort((a, b) => a.miles - b.miles || a.item.name.localeCompare(b.item.name))
      .slice(0, MOST_ROWS)
    return { kind: 'listings', rows: items.flatMap((x) => asListing(x.item)) }
  }

  return { kind: 'lines' }
}
