import type { CategoryConfig } from './categories'
import { haversineMiles, milesText, type LatLng } from './geo'
import { listingSlug } from './listingSlug'
import { routes } from './routes'
import type { SearchLine } from './searchLands'
import type { DirectoryResource } from '@/types'

// "Add to You" before anything is typed (board Y1, Dec 24): the shuls
// nearest you that you haven't saved, each with its bookmark, so picking
// your shul needs no typing. Pure.

export const PICKS = 5

/** The nearest unsaved places on the shuls' page, as the lines a search
 *  gives. `page`: the page of shuls (found by its minyan times, never its
 *  name); `davens`: whether a place on it holds minyanim; `saved`: what
 *  was saved when the sheet opened, so a place saved from here keeps its
 *  row, filled. */
export function nearShulLines(
  page: CategoryConfig | null,
  listings: readonly DirectoryResource[],
  where: { from: LatLng; slug: string; saved: ReadonlySet<string>; davens: (item: DirectoryResource) => boolean },
  n = PICKS,
): SearchLine[] {
  if (!page) return []
  return listings
    .filter((l) => l.category === page.id && !where.saved.has(l.id) && !!l.geo && where.davens(l))
    .map((l) => ({ l, miles: haversineMiles(where.from, l.geo!) }))
    .sort((a, b) => a.miles - b.miles || a.l.name.localeCompare(b.l.name))
    .slice(0, n)
    .map(({ l, miles }) => ({
      key: `listing:${l.id}`,
      kind: 'listing' as const,
      title: l.name,
      sub: `${page.label} · ${milesText(miles)}`,
      href: routes.listing(where.slug, page.id, listingSlug(l)),
      categoryId: page.id,
      listing: l,
    }))
}
