import { hechsherFieldOf, selectValues, type CategoryConfig } from './categories'
import type { JobCounts } from './watchJobs'
import { draftFieldsOf } from './placeDraft'
import { listStanding, sameListPlace, type KeptListPlace, type ListListing } from './placeListWatch'

// ───────────────────────────────────────────────────────────────────────────
// The Kosher certification page (step 5, Oct 21): every food place in the
// guide, with the certifiers' lists that name it, next to what the listing
// says. "Keystone-K's list is 'Kosher certification', with each food place
// on it or not" (the plan, Oct 21).
//
// Until Dec 30 this compared the guide with three lists by the parsers
// written for their pages (Keystone-K's, Mekor Habracha's, KCL's), read
// again on every visit once those lists moved to the one list reader. Now
// it asks the one reader's own comparison (placeListWatch.ts's
// listStanding) of the places each list's last read kept on its watch
// (WatchCheck.listRead), for any community's lists. What a list would
// change is the card its night's read filed (watchFindings.ts), and
// nothing here guesses at tomorrow's.
//
// Pure: the route reads the watches and the database.
// ───────────────────────────────────────────────────────────────────────────

/** A list, by its watch's id. */
export type KosherList = string

/** A list's name as it's said: "Keystone-K’s list". */
export const kosherListName = (who: string) => `${who}’s list`

/** A list that has the place: its name for it, its page there (or the
 *  list's own), and what it says of it, in few words. */
export type OnList = { list: KosherList; /** Whose list: its certifier, as the watch names it. */ who: string; name: string; url: string; says: string }

export type KosherPlace = {
  id: string
  name: string
  category: string
  /** What the listing says: its hechsherim, and meat, dairy or parve. */
  certs: string[]
  levels: string[]
  on: OnList[]
}

/** Where a place is on the page.
 *   to_check    a list's card for it waits
 *   checked     on a list, and the list agrees
 *   not_listed  on no list: its hechsher is one no list here covers, or
 *               it names none */
export type KosherSection = 'to_check' | 'checked' | 'not_listed'

/** `waiting`: how many of the lists' cards for it wait (watchFindings.ts). */
export function kosherSection(p: Pick<KosherPlace, 'on'> & { waiting?: number }): KosherSection {
  if (p.waiting) return 'to_check'
  return p.on.length ? 'checked' : 'not_listed'
}

/** The places the page checks: those on a page with a Hechsher field, by
 *  the field, not the page's kind or address (tracker 111; item 68). */
export function isKosherJobCategory(category: Pick<CategoryConfig, 'detailFields'>): boolean {
  return !!hechsherFieldOf(category)
}

/** Where a card for a new place went when it named no page: Philly's Food
 *  page, the only one the readers once written by hand filed to. */
export const KOSHER_NEW_PLACE_CATEGORY = 'restaurant'

/** A list as its watch has it: whose it is, and the places its last read
 *  kept (none before its first read with them, Dec 30). */
export type KeptList = { id: KosherList; who: string; url: string; entries: readonly KeptListPlace[] | null }

export type KosherInput = {
  /** The places on pages with a Hechsher field, live ones. */
  listings: readonly ListListing[]
  categories: readonly CategoryConfig[]
  lists: readonly KeptList[]
}

/** Each food place with the lists that name it under their own certifier:
 *  the same places the list's nightly read dates as confirmed. */
export function kosherPlaces({ listings, categories, lists }: KosherInput): KosherPlace[] {
  const food = categories.filter(isKosherJobCategory)
  const live = listings.filter((l) => l.status === 'approved' && food.some((c) => c.id === l.category))
  const on = new Map<string, OnList[]>(live.map((l) => [l.id, []]))
  for (const list of lists) {
    if (!list.entries) continue
    const agree = new Set(listStanding(list.who, list.entries, live, food).agree)
    for (const l of live) {
      if (!agree.has(l.id)) continue
      const row = list.entries.find((p) => sameListPlace(p, l))
      on.get(l.id)!.push({ list: list.id, who: list.who, name: row?.name ?? l.name, url: row?.link ?? list.url, says: row?.food_types?.join(', ') || list.who })
    }
  }
  return live
    .map((l) => {
      const f = draftFieldsOf(food.find((c) => c.id === l.category)!)
      return {
        id: l.id,
        name: l.name,
        category: l.category,
        certs: f.hechsher ? selectValues(l.details[f.hechsher.key]) : [],
        levels: f.foodType ? selectValues(l.details[f.foodType.key]) : [],
        on: on.get(l.id)!,
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** The page's counts, for its row on the Watches tab. To check counts the
 *  places with a list's card waiting; didn't load counts the lists. */
export function kosherCounts(places: readonly (KosherPlace & { waiting?: number })[], listsUnread: number): JobCounts & { notListed: number } {
  const of = (s: KosherSection) => places.filter((p) => kosherSection(p) === s).length
  return { checked: of('checked'), toCheck: of('to_check'), cantRead: 0, didntLoad: listsUnread, notListed: of('not_listed') }
}
