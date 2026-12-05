'use client'
// ResourceMapView's points (split out Nov 21, no behaviour change): each
// category's colour, every place the map can plot, how many saved places it
// can show, and the chip row's categories. A hospital is a listing like any
// other (Nov 29: the old hospital table that drew a second pin for HUP, CHOP
// and Jefferson is gone). Memos only, so where it's called doesn't change when
// any effect runs.
import { useMemo } from 'react'
import type { FilterOption } from './CategoryFilter'
import type { MapPoint } from './ResourceMap'
import { DEFAULT_CATEGORY_ICON, resolveCapabilities } from '@/lib/categories'
import { getCategoryColor } from '@/lib/categoryColor'
import { listingSearchText } from '@/lib/searchListing'
import type { useAllListings } from '@/lib/useAllListings'
import type { useCategories } from '@/lib/useCategories'
import type { DirectoryResource } from '@/types'
import { EVENTS_KEY, type ListingEvent } from '@/lib/events'
import { EVENTS_CHIP_COLOR, EVENTS_CHIP_ID, nextEvent } from '@/lib/mapEvents'

/** A place on the map, as the view filters and lists it. */
export type ViewPoint = MapPoint & {
  filterId: string
  searchText: string
  raw?: DirectoryResource
  /** Its next event, while Events is on (mapEvents.ts). */
  nextEvent?: ListingEvent
  /** What its row says in place of its facts: its next event, on the
   *  Events chip. */
  eventNote?: string
}

export function useMapPoints({
  categories,
  listings,
  pinnedIds,
  eventsToday = null,
}: {
  categories: ReturnType<typeof useCategories>
  listings: ReturnType<typeof useAllListings>
  pinnedIds: Set<string>
  /** Today, while Events is on; null while it's off, so no place has an
   *  event and there's no Events chip. */
  eventsToday?: string | null
}) {
  const colorById = useMemo(() => {
    const map = new Map<string, string>()
    ;(categories ?? []).forEach((c) => map.set(c.id, getCategoryColor(categories, c.id)))
    return map
  }, [categories])

  const allPoints = useMemo(() => {
    // `raw` carries the underlying listing so field filters (open-now / kosher /
    // type) can be applied.
    const out: ViewPoint[] = []

    const catById = new Map((categories ?? []).map((c) => [c.id, c]))
    for (const r of listings ?? []) {
      const lat = r.geo?.lat
      const lng = r.geo?.lng
      if (typeof lat !== 'number' || typeof lng !== 'number') continue
      const cat = catById.get(r.category)
      // A category whose Map button capability is off (or that no longer
      // resolves — e.g. a stale/deleted category) never gets pins here, same
      // as it not showing up as a filter chip.
      if (!cat || !resolveCapabilities(cat.capabilities).map) continue
      out.push({
        filterId: r.category,
        id: r.id,
        lat,
        lng,
        name: r.name,
        address: r.address || undefined,
        phone: r.phone,
        color: colorById.get(r.category) ?? '#64748b',
        glyph: cat?.icon ?? DEFAULT_CATEGORY_ICON,
        // The map's pins always show the category's own icon, even for a
        // listing that's uploaded its own photo — a pin is too small and too
        // dense on-screen (often dozens at once) for a real photo to read as
        // anything but noise. NearbyList reads the listing's own photo off
        // `raw` directly (see PHOTO_FIELD_KEY) — a scrollable list of a few
        // rows is where a real logo actually helps recognition.
        categoryLabel: cat?.label ?? r.category,
        // Same haystack the category directory searches against (name, address,
        // tags, detail fields) — so a query that matches in the directory
        // matches here too.
        searchText: listingSearchText(r, cat),
        raw: r,
        pinned: pinnedIds.has(r.id),
        ...(eventsToday && nextEvent(r[EVENTS_KEY], eventsToday) ? { nextEvent: nextEvent(r[EVENTS_KEY], eventsToday)! } : {}),
      })
    }
    return out
  }, [listings, categories, colorById, pinnedIds, eventsToday])

  // `pinned` (from usePinned) is every pinned listing regardless of category —
  // it has no idea a category can be non-mappable (WhatsApp Groups, Networking:
  // `hasAddress: false`, so `capabilities.map` is forced off — see categories.ts).
  // `allPoints` above already excludes those (no geo, no map capability), so an
  // entry that made it in and is still marked `pinned` is guaranteed mappable.
  // The Pinned chip's visibility/count must be driven by THIS, not by
  // `pinned.length` directly — otherwise pinning a WhatsApp group flips the
  // chip on and counts a pin that can never actually appear as a marker, the
  // same "chip with nothing behind it" bug categories.ts's own doc describes
  // for a stale/deleted category.
  const mappablePinnedCount = useMemo(() => allPoints.filter((p) => p.pinned).length, [allPoints])

  const options = useMemo<FilterOption[]>(() => {
    const counts = new Map<string, number>()
    for (const p of allPoints) counts.set(p.filterId, (counts.get(p.filterId) ?? 0) + 1)

    const opts: FilterOption[] = []
    for (const c of categories ?? []) {
      const count = counts.get(c.id) ?? 0
      if (count === 0) continue
      opts.push({ id: c.id, label: c.pluralLabel, icon: c.icon, color: colorById.get(c.id) ?? '#64748b', count })
    }
    // Highest listing count first — the assumption being a category with more
    // listings is more likely to be the one a visitor's actually looking for.
    opts.sort((a, b) => b.count - a.count)
    // Events, first of the chips while there's one coming up: what's on is
    // the news on the map, and a count of places would sort it last.
    const withEvents = allPoints.filter((p) => p.nextEvent).length
    if (withEvents > 0 && !(categories ?? []).some((c) => c.id === EVENTS_CHIP_ID)) {
      opts.unshift({ id: EVENTS_CHIP_ID, label: 'Events', icon: EVENTS_CHIP_ID, color: EVENTS_CHIP_COLOR, count: withEvents })
    }
    return opts
  }, [allPoints, categories, colorById])

  return { colorById, allPoints, mappablePinnedCount, options }
}
