'use client'

import { useNow } from '@/lib/useNow'
import { isNewPlace } from '@/lib/newPlace'
import { useCategories } from '@/lib/useCategories'
import { whenFieldOf } from '@/lib/whenField'

/** "New" beside a place's name for its first month on the site, wherever
 *  it shows: its row in a list, a search, the map's list, and its own page
 *  (job 15; Google Maps marks a new business the same way). On useNow's
 *  clock, so HTML served from a cache weeks later doesn't still say New;
 *  before the page has hydrated there's no clock, so no label. Not on a
 *  page of dated things (a When field: events): they're all added just
 *  before they happen, so every one would say New. */
export function NewLabel({ item, className = '' }: { item: { addedAt?: string; category: string } | undefined; className?: string }) {
  const now = useNow()
  const category = useCategories()?.find((c) => c.id === item?.category)
  if (now === null || !item || !category || whenFieldOf(category) || !isNewPlace(item.addedAt, now)) return null
  return (
    <span
      data-testid="new-label"
      className={`inline-block shrink-0 rounded-full bg-primary/10 px-2 py-px align-middle text-[0.75rem] font-bold leading-5 text-primary ${className}`}
    >
      New
    </span>
  )
}
