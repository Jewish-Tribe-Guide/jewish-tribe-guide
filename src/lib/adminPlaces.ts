import type { DirectoryResource } from '@/types'
import type { PlaceNewsletter } from './newsletter'
import { shortDay } from './todo'
import { byWhen, comingUp, readHost, readWhen, whenDayText } from './whenField'

// Places, the admin's every listing in one list (the admin redesign's step
// 3, board 5): find one by name, narrow it by category, or by what's
// wrong with it. Archived is one of those, not a tab of its own.

/** One listing as Places lists it, and the listing itself to edit. */
export type AdminPlace = {
  id: string
  name: string
  category: string
  status: 'approved' | 'archived'
  /** Switched off the site by an admin, not archived (hiddenPlaces.ts). */
  hidden?: boolean
  hasAddress: boolean
  /** When it last changed: approved, edited, archived or brought back. */
  changedAt: string
  listing: DirectoryResource
  /** Its newsletters (placeNewsletters): a source on its rows. */
  newsletters?: PlaceNewsletter[]
}

/** The Show menu: on the site, on the site with no address, hidden (off
 *  the site, not archived: board S3), archived. */
export type PlaceShow = 'site' | 'past' | 'no-address' | 'hidden' | 'archived'

export const PLACE_SHOWS: { show: PlaceShow; label: string }[] = [
  { show: 'site', label: 'On the site' },
  { show: 'no-address', label: 'No address' },
  { show: 'hidden', label: 'Hidden' },
  { show: 'archived', label: 'Archived' },
]

/** A page of dated things picked in the Category menu (a When field,
 *  boards N1–N8): its When and Hosted by fields' keys, and the community's
 *  day. Its Show menu is Coming up, Past, No address, Archived (board N7). */
export type DatedPage = { whenKey: string; hostKeys: string[]; today: string }

const DATED_SHOWS: { show: PlaceShow; label: string }[] = [
  { show: 'site', label: 'Coming up' },
  { show: 'past', label: 'Past' },
  { show: 'no-address', label: 'No address' },
  { show: 'hidden', label: 'Hidden' },
  { show: 'archived', label: 'Archived' },
]

/** The Show menu, for a page of dated things or not. */
export const placeShows = (dated: DatedPage | null) => (dated ? DATED_SHOWS : PLACE_SHOWS)

export function isPlaceShow(v: unknown): v is PlaceShow {
  return DATED_SHOWS.some((s) => s.show === v)
}

function shows(p: AdminPlace, show: PlaceShow, dated: DatedPage | null): boolean {
  if (show === 'archived') return p.status === 'archived'
  if (p.status === 'archived') return false
  // Hidden is its own: a hidden place isn't on the site, with an address
  // or without one.
  if (show === 'hidden') return !!p.hidden
  if (p.hidden) return false
  if (show === 'no-address') return !p.hasAddress
  // On the site is what's still to come on a page of dated things, and
  // Past the rest; elsewhere there is no Past.
  if (!dated) return show === 'site'
  return comingUp(p.listing[dated.whenKey], dated.today) === (show === 'site')
}

export function placeCounts(places: AdminPlace[], category?: string, dated: DatedPage | null = null): Record<PlaceShow, number> {
  const inCategory = category ? places.filter((p) => p.category === category) : places
  const count = (show: PlaceShow) => inCategory.filter((p) => shows(p, show, dated)).length
  return { site: count('site'), past: count('past'), 'no-address': count('no-address'), hidden: count('hidden'), archived: count('archived') }
}

/** The places a pill, a category and the name box leave, by name. The name
 *  box matches any part of the name, ignoring case and accents. */
export function filterPlaces(
  places: AdminPlace[],
  { show, category, query, dated = null }: { show: PlaceShow; category?: string; query?: string; dated?: DatedPage | null },
): AdminPlace[] {
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const q = fold(query?.trim() ?? '')
  const out = places
    .filter((p) => shows(p, show, dated) && (!category || p.category === category) && (!q || fold(p.name).includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name))
  // Dated things by day: soonest first, and Past latest first.
  if (dated) out.sort((a, b) => byWhen(a.listing[dated.whenKey], b.listing[dated.whenKey]) * (show === 'past' ? -1 : 1))
  return out
}

/** The line under a place's name, only when there's something to say:
 *  "No address", "Archived Oct 3". */
export function placeLine(p: AdminPlace, sameName = false, dated: DatedPage | null = null): string {
  // A dated thing says its day, where, and who's putting it on (board
  // N7): "Sun, Dec 6 · Rittenhouse Square · Hosted by Chabad".
  if (dated && p.status !== 'archived') {
    const when = readWhen(p.listing[dated.whenKey])
    const host = dated.hostKeys.map((k) => readHost(p.listing[k])).find(Boolean)
    return [when ? whenDayText(when.date) : 'No date', p.hasAddress ? streetOf(p.listing.address) : 'No address', host ? `Hosted by ${host.name}` : '']
      .filter(Boolean)
      .join(' · ')
  }
  // A place another has the name of says its street, so the two aren't
  // the same row twice (ACME ×2, GIANT ×3; Nov 18 review).
  const street = sameName && p.hasAddress ? streetOf(p.listing.address) : ''
  if (p.status === 'archived') return [street, `Archived ${shortDay(p.changedAt)}`].filter(Boolean).join(' · ')
  return p.hasAddress ? street : 'No address'
}

/** A name as two places share it: case and spacing aside. */
export const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()

/** The names more than one place has (nameKey). */
export function sharedNames(places: readonly AdminPlace[]): Set<string> {
  const seen = new Set<string>()
  const twice = new Set<string>()
  for (const p of places) {
    const k = nameKey(p.name)
    if (seen.has(k)) twice.add(k)
    seen.add(k)
  }
  return twice
}

/** An address's street: up to its first comma. */
export const streetOf = (address: string | null | undefined) => (address ?? '').split(',')[0].trim()
