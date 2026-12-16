// What the computer home's middle shows under Right now (board T5, Dec 16;
// the user: "Yes, build both"). Rules, not a ranking: a place of the day,
// this week's events when there are any, and yesterday's place. Every pick
// is a listing the site already holds; nothing here supplies a fact.
import type { DirectoryResource } from '@/types'
import type { CategoryConfig } from '@/lib/categories'
import { holdsListings } from '@/lib/categories'
import { byWhen, readWhen, whenFieldOf, type When } from '@/lib/whenField'
import { addDays } from '@/lib/isoDay'

export type FeedPlace = { item: DirectoryResource; category: CategoryConfig; description: string }
export type FeedEvent = { item: DirectoryResource; category: CategoryConfig; when: When }

/** The place's own description from Google, when it has one. */
export function descriptionOf(item: DirectoryResource): string | null {
  const v = (item as Record<string, unknown>).googleDescription
  return typeof v === 'string' && v.trim() ? v.trim() : null
}

/** A stable shuffle key, so the order isn't alphabetical and doesn't move
 *  when a place is added (FNV-1a). */
function hash(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

const dayNumber = (day: string) => Math.round(Date.parse(`${day}T12:00:00Z`) / 86_400_000)

/** The places a day can pick from: on a page of places (not a page of
 *  dated things), with a description to show. In a fixed order. */
function candidates(listings: readonly DirectoryResource[], categories: readonly CategoryConfig[]): FeedPlace[] {
  const pages = new Map(categories.filter((c) => holdsListings(c) && !whenFieldOf(c)).map((c) => [c.id, c]))
  return listings
    .flatMap((item) => {
      const category = pages.get(item.category)
      const description = descriptionOf(item)
      return category && description ? [{ item, category, description }] : []
    })
    .sort((a, b) => hash(a.item.id) - hash(b.item.id) || a.item.id.localeCompare(b.item.id))
}

/** Today's place and yesterday's: walking the fixed order a day at a time,
 *  so a place comes round again only after every other one has had its
 *  day, and yesterday's is never today's. */
export function placesOfTheDay(listings: readonly DirectoryResource[], categories: readonly CategoryConfig[], today: string): { today: FeedPlace | null; yesterday: FeedPlace | null } {
  const all = candidates(listings, categories)
  if (all.length === 0) return { today: null, yesterday: null }
  const n = dayNumber(today)
  const at = (d: number) => all[((d % all.length) + all.length) % all.length]!
  return { today: at(n), yesterday: all.length > 1 ? at(n - 1) : null }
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
