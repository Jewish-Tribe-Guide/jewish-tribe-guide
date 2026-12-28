// What the computer home's middle shows (board K3, Dec 24). The user:
// "the whole website is lists. this is the one place to not have that",
// and "just a mixture of what's happening now". So the middle is posts,
// each one thing true today: an event this week, a place that's open, a
// minyan still to come, a place new to the guide. Several of each kind,
// each its own post, mixed so no two of a kind sit together when another
// kind can go between. The rail's Right now counts ("12 open"); a post is
// the thing itself.
//
// Nothing here is a pick: there is no place of the day (the user: "corny
// and clearly not based on anything"). Which places show rests on what is
// true of them: open now and nearest, soonest, newest. Rules, not a
// ranking; every post is a listing the site already holds.
import type { DirectoryResource } from '@/types'
import type { CategoryConfig } from '@/lib/categories'
import { holdsListings } from '@/lib/categories'
import { byWhen, readWhen, whenFieldOf, type When } from '@/lib/whenField'
import { addDays } from '@/lib/isoDay'
import { haversineMiles, type LatLng } from '@/lib/geo'
import { getOpenStatus } from '@/lib/hours'
import { isNewPlace } from '@/lib/newPlace'
import type { MinyanSlot } from '@/lib/upcomingDavening'

export type FeedEvent = { item: DirectoryResource; category: CategoryConfig; when: When }
export type FeedPost =
  | ({ kind: 'event' } & FeedEvent)
  | { kind: 'open'; item: DirectoryResource; category: CategoryConfig }
  | { kind: 'minyan'; slot: MinyanSlot; shul: DirectoryResource | null; category: CategoryConfig | null }
  | { kind: 'new'; item: DirectoryResource; category: CategoryConfig }

/** How many of each kind a feed holds at most: about a dozen posts and
 *  more, enough to scroll (the user, Dec 24, on seeing five: "should it
 *  be everything?"; not everything, since 74 open places would be a list
 *  of open places, but "Yes, raise them"). What a kind leaves out is
 *  kept for "Show more" at the feed's foot (feedRest). Open places stay the
 *  fewest for their number, so the other kinds don't run out first. */
export const FEED_LIMITS = { event: 5, open: 6, minyan: 4, new: 2 } as const
/** With no event this week and no minyan left today, the open places have
 *  the feed to themselves and more of them show: six rows and "That's it
 *  for now" under "53 open" read as a city gone to bed (the user, Dec 24:
 *  "it feels like the city is dead because we're only showing 6 things but
 *  there's 53 things open still"). */
export const OPEN_ALONE = 12
export function openLimit(events: number, minyanim: number): number {
  return events === 0 && minyanim === 0 ? OPEN_ALONE : FEED_LIMITS.open
}

/** What's on from today through the next `days - 1` days, soonest first. */
export function eventsThisWeek(listings: readonly DirectoryResource[], categories: readonly CategoryConfig[], today: string, days = 7): FeedEvent[] {
  const last = addDays(today, days - 1)
  const pages = new Map(categories.flatMap((c) => {
    const key = whenFieldOf(c)
    return key ? [[c.id, { category: c, key }] as const] : []
  }))
  return listings
    .flatMap((item) => {
      const page = pages.get(item.category)
      const when = page ? readWhen((item as Record<string, unknown>)[page.key]) : null
      return page && when && when.date >= today && when.date <= last ? [{ item, category: page.category, when }] : []
    })
    .sort((a, b) => byWhen(a.when, b.when))
}

const miles = (from: LatLng | null, item: DirectoryResource) => (from && item.geo ? haversineMiles(from, item.geo) : Infinity)
/** Pages of places: not a page of dated things. */
const placePages = (categories: readonly CategoryConfig[]) => new Map(categories.filter((c) => holdsListings(c) && !whenFieldOf(c)).map((c) => [c.id, c]))

/** Places open now, the nearest first, from the pages whose places say
 *  their hours; with `only`, from those pages alone. The feed gives it
 *  the pages Right now counts as open (the admin's picks, or the
 *  ready-made two), so a hospital or a school, open all day, is never an
 *  "Open now" post (the user, Dec 24: "Yes, only those"). */
export function openNow(listings: readonly DirectoryResource[], categories: readonly CategoryConfig[], now: Date, from: LatLng | null, only?: readonly string[]): { item: DirectoryResource; category: CategoryConfig }[] {
  const all = placePages(categories)
  const pages = only ? new Map([...all].filter(([id]) => only.includes(id))) : all
  return listings
    .flatMap((item) => {
      const category = pages.get(item.category)
      const hoursKeys = category?.detailFields.filter((f) => f.type === 'hours').map((f) => f.key) ?? []
      return category && hoursKeys.length > 0 && getOpenStatus(item as Record<string, unknown>, hoursKeys, now).isOpen ? [{ item, category }] : []
    })
    .sort((a, b) => miles(from, a.item) - miles(from, b.item) || a.item.name.localeCompare(b.item.name))
}

/** Places new to the guide (newPlace.ts), the newest first. */
export function newPlaces(listings: readonly DirectoryResource[], categories: readonly CategoryConfig[], now: number): { item: DirectoryResource; category: CategoryConfig }[] {
  const pages = placePages(categories)
  return listings
    .flatMap((item) => {
      const category = pages.get(item.category)
      return category && isNewPlace(item.addedAt, now) ? [{ item, category }] : []
    })
    .sort((a, b) => Date.parse(b.item.addedAt ?? '') - Date.parse(a.item.addedAt ?? '') || a.item.name.localeCompare(b.item.name))
}

const ORDER = ['event', 'open', 'minyan', 'new'] as const
type Kind = (typeof ORDER)[number]

/** The posts mixed: the kind with the most left goes next, never the kind
 *  just shown while another has any, ties in the order above. Within a
 *  kind the order given stands (soonest, nearest, newest). */
export function mixed(by: Record<Kind, FeedPost[]>): FeedPost[] {
  const left: Record<Kind, FeedPost[]> = { event: [...by.event], open: [...by.open], minyan: [...by.minyan], new: [...by.new] }
  const out: FeedPost[] = []
  let last: Kind | null = null
  for (;;) {
    const have = ORDER.filter((k) => left[k].length > 0)
    if (have.length === 0) return out
    const others = have.filter((k) => k !== last)
    const from = others.length > 0 ? others : have
    const next = from.reduce((a, b) => (left[b].length > left[a].length ? b : a))
    out.push(left[next].shift()!)
    last = next
  }
}

/** How many more rows one "Show more" brings. */
export const FEED_MORE_STEP = 10

/** What the feed holds past its first rows, mixed the same way, for "Show
 *  more" at its foot to bring in ten at a time (the owner, Dec 28: "it
 *  just opens more on this page. No thinking page"). Until then the foot
 *  was a button for each page with places still open ("All 41 open in
 *  Food"), each going to another page and each already a row of Right now
 *  beside it. The first rows stay as they are and in their order: these
 *  come after. Every open place, minyan left today and event this week
 *  the first rows left out; places new to the guide stay the first two. */
export function feedRest({ listings, categories, today, now, from, minyanim = [], openPages }: Parameters<typeof feedPosts>[0]): FeedPost[] {
  const events = eventsThisWeek(listings, categories, today)
  const byId = new Map(listings.map((l) => [l.id, l]))
  const pages = new Map(categories.map((c) => [c.id, c]))
  return mixed({
    event: events.slice(FEED_LIMITS.event).map((e) => ({ kind: 'event' as const, ...e })),
    open: openNow(listings, categories, now, from, openPages).slice(openLimit(events.length, minyanim.length)).map((o) => ({ kind: 'open' as const, ...o })),
    minyan: minyanim.slice(FEED_LIMITS.minyan).map((slot) => {
      const shul = (slot.shulId && byId.get(slot.shulId)) || null
      return { kind: 'minyan' as const, slot, shul, category: shul ? (pages.get(shul.category) ?? null) : null }
    }),
    new: [],
  })
}

/** The feed: what's happening now, mixed. `minyanim` are the ones still
 *  to come today, soonest first (searchScreen's minyanimLeftRows). */
export function feedPosts({ listings, categories, today, now, from, minyanim = [], openPages }: { listings: readonly DirectoryResource[]; categories: readonly CategoryConfig[]; today: string; now: Date; from: LatLng | null; minyanim?: readonly MinyanSlot[]; /** The pages whose open places may be posts: Right now's. All of them when not given. */ openPages?: readonly string[] }): FeedPost[] {
  const open = openNow(listings, categories, now, from, openPages).slice(0, openLimit(eventsThisWeek(listings, categories, today).length, minyanim.length))
  const shown = new Set(open.map((o) => o.item.id))
  const byId = new Map(listings.map((l) => [l.id, l]))
  const pages = new Map(categories.map((c) => [c.id, c]))
  return mixed({
    event: eventsThisWeek(listings, categories, today).slice(0, FEED_LIMITS.event).map((e) => ({ kind: 'event' as const, ...e })),
    open: open.map((o) => ({ kind: 'open' as const, ...o })),
    minyan: minyanim.slice(0, FEED_LIMITS.minyan).map((slot) => {
      const shul = (slot.shulId && byId.get(slot.shulId)) || null
      return { kind: 'minyan' as const, slot, shul, category: shul ? (pages.get(shul.category) ?? null) : null }
    }),
    // A place already shown as open isn't shown again as new.
    new: newPlaces(listings, categories, now.getTime()).filter((n) => !shown.has(n.item.id)).slice(0, FEED_LIMITS.new).map((n) => ({ kind: 'new' as const, ...n })),
  })
}
