'use client'

import Link from 'next/link'
import { lazy, Suspense, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import MapBoundary from '@/components/map/MapBoundary'
import type { DirectoryResource } from '@/types'
import type { CategoryConfig } from '@/lib/categories'
import { areasPageOf, DEFAULT_CATEGORY_ICON, mapFieldOf } from '@/lib/categories'
import { getCategoryColor } from '@/lib/categoryColor'
import { useCategories } from '@/lib/useCategories'
import { useSiteSettings } from '@/lib/useSiteSettings'
import { usePinned } from '@/lib/pinnedContext'
import { useOptionalLocation } from '@/lib/locationContext'
import { useIsMobile } from '@/lib/useIsMobile'
import type { MapPoint } from '@/components/map/ResourceMap'
import { useRouter } from 'next/navigation'
import { useCommunitySlug } from '@/lib/communityContext'
import { routes } from '@/lib/routes'
import { listingSlug } from '@/lib/listingSlug'
import type { WalkShown } from './walkOnMap'
import { useAreaLines } from './useAreaLines'

// ── The map beside a category's list, on a wide screen ───────────────────────
// List and map as equals: the map shows exactly the places the list holds
// (the search's results, the filters'), a row and its pin light up
// together, and a click on a pin finds its row. "Hide map" gives the list the
// whole width (remembered, see GenericDirectory); the expand button opens
// the full Map page on the same places.
//
// The list never waits for it. The map's code and Google's script load only
// on a screen wide enough to show it, after the page, so a phone downloads
// neither (e2e/budgets.spec.ts).

// React's lazy, not next/dynamic: next/dynamic fetched the map's code on a
// phone too, where it's never drawn (seen in the browser). lazy fetches it
// the first time it renders, which is only on a wide screen.
const ResourceMap = lazy(() => import('@/components/map/ResourceMap'))
// The same for a page of areas' map: only that page loads it.
export const AreaMap = lazy(() => import('./AreaMap'))

/** Wide enough for list and map side by side: Tailwind's lg, and tall
 *  enough to be a desktop rather than a phone on its side. */
const WIDE = '(min-width: 1024px) and (min-height: 640px)'

/** Whether the screen is that wide. False until known, so nothing loads
 *  before it's measured, and false wherever the page is shown as a phone
 *  (useIsMobile honours the admin preview's forced viewport). */
export function useWide(): boolean {
  const mobile = useIsMobile()
  const [wide, setWide] = useState(false)
  useEffect(() => {
    const mql = window.matchMedia(WIDE)
    const update = () => setWide(mql.matches)
    update()
    mql.addEventListener('change', update)
    return () => mql.removeEventListener('change', update)
  }, [])
  return wide && !mobile
}

import type { Highlight } from '@/components/map/highlight'
export { createHighlight, type Highlight } from '@/components/map/highlight'

type Props = {
  category: CategoryConfig
  /** The places the list shows now, filters and search applied. */
  items: readonly DirectoryResource[]
  /** Whether a search or filter is narrowing them: the map then frames the
   *  results, as the Map page does. */
  searchActive: boolean
  /** The row the pointer is on, whose pin is drawn larger. */
  highlight: Highlight
  /** The listing open beside the map (desktop's listing column). */
  selectedId?: string | null
  /** A pin was clicked: find its row. */
  onSelect: (id: string) => void
  onHide: () => void
  /** The full Map page, on the same places. */
  fullMapHref: string
  /** The open listing's "Within a walk" list, opened (walkOnMap.ts): the
   *  map shows that listing and those places, the page's own set aside. */
  walk?: WalkShown | null
}

export default function CategoryMap(props: Props) {
  // A page of areas (a Map field, no addresses): their lines, not pins.
  if (areasPageOf(props.category)) {
    return (
      <MapBoundary>
        <Suspense fallback={<div className="h-full w-full animate-pulse rounded-2xl bg-slate-100" />}>
          <AreaMap items={props.items} highlight={props.highlight} selectedId={props.selectedId} onSelect={props.onSelect} onHide={props.onHide} fullMapHref={props.fullMapHref} />
        </Suspense>
      </MapBoundary>
    )
  }
  return <PinMap {...props} />
}

function PinMap({ category, items, searchActive, highlight, selectedId = null, onSelect, onHide, fullMapHref, walk = null }: Props) {
  const router = useRouter()
  const community = useCommunitySlug()
  const highlightedId = useSyncExternalStore(highlight.subscribe, highlight.get, () => null)
  // Asks the map to come to each listing opened beside it: a new number
  // each time one opens (worked out during render, React's way of
  // following a prop, rather than an effect a frame late).
  const [framed, setFramed] = useState<{ id: string | null; n: number }>({ id: null, n: 0 })
  if ((selectedId ?? null) !== framed.id) setFramed({ id: selectedId ?? null, n: framed.n + 1 })
  const frame = framed.n
  const wide = useWide()
  const categories = useCategories()
  const { pinned } = usePinned()
  const coords = useOptionalLocation()?.coords ?? null
  const color = getCategoryColor(categories ?? [category], category.id)
  const zoomRadiusMiles = useSiteSettings().mapZoomRadiusMiles ?? null
  // A page of places with a Map field: the lines of the listings that have
  // one, under their pins (board F8). None asked for on a page without one.
  const lines = useAreaLines(walk ? [] : items, wide && !!mapFieldOf(category))

  // Rebuilt only when the places or the pins change, not on every render of
  // the list (a hover re-renders it): the map redraws its markers for each
  // new array.
  const pinnedKey = pinned.map((p) => p.id).join('|')
  // With a walk list shown: just the open listing, then its places.
  const shown = walk ? items.filter((i) => i.id === selectedId) : items
  const itemsKey = shown.map((i) => i.id).join('|')
  const walkKey = walk ? `${walk.categoryId}:${walk.places.map((p) => p.id).join('|')}` : ''
  const walkCategory = walk ? categories?.find((c) => c.id === walk.categoryId) : undefined
  const points = useMemo(() => {
    const pinnedIds = new Set(pinnedKey.split('|'))
    const out: MapPoint[] = []
    for (const item of shown) {
      const lat = item.geo?.lat
      const lng = item.geo?.lng
      if (typeof lat !== 'number' || typeof lng !== 'number') continue
      out.push({
        id: item.id,
        lat,
        lng,
        name: item.name,
        address: item.address || undefined,
        phone: item.phone,
        color,
        glyph: category.icon ?? DEFAULT_CATEGORY_ICON,
        categoryLabel: category.label,
        filterId: category.id,
        raw: item,
        pinned: pinnedIds.has(item.id),
      })
    }
    if (walk && walkCategory) {
      const walkColor = getCategoryColor(categories ?? [walkCategory], walkCategory.id)
      for (const item of walk.places) {
        if (typeof item.geo?.lat !== 'number' || typeof item.geo?.lng !== 'number') continue
        out.push({
          id: item.id,
          lat: item.geo.lat,
          lng: item.geo.lng,
          name: item.name,
          address: item.address || undefined,
          phone: item.phone,
          color: walkColor,
          glyph: walkCategory.icon ?? DEFAULT_CATEGORY_ICON,
          categoryLabel: walkCategory.label,
          filterId: walkCategory.id,
          raw: item,
          pinned: pinnedIds.has(item.id),
        })
      }
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on which places and pins, not the array's identity
  }, [itemsKey, walkKey, pinnedKey, color, category.icon, category.label, category.id, walkCategory])

  const button =
    'flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-white px-3 text-[0.84375rem] font-semibold text-slate-700 shadow-md ring-1 ring-slate-900/10 transition-colors hover:bg-slate-50'

  return (
    <div data-testid="category-map" className="relative h-full w-full">
      {wide && (
        <MapBoundary>
        <Suspense fallback={<div className="h-full w-full animate-pulse rounded-2xl bg-slate-100" />}>
        <ResourceMap
          points={points}
          // Not with a walk list shown: the map frames the listing and its
          // places, not them and wherever the visitor is.
          userLocation={walk ? null : coords}
          noDot={!!walk}
          searchActive={searchActive}
          // The listing open beside the map: its pin lit, the map on it.
          // Otherwise the row under the pointer; with a walk list shown, the
          // walk row under the pointer first.
          selectedId={(walk ? (highlightedId ?? selectedId) : (selectedId ?? highlightedId)) ?? undefined}
          // A listing opened beside the map brings the map to it; a row
          // under the pointer only lights its pin.
          frameToken={selectedId ? frame : undefined}
          // A walk list's place opens on its own page; the page's own pin
          // finds its row, as ever.
          onSelectPoint={(p) => (p.filterId && p.filterId !== category.id && p.raw ? router.push(routes.listing(community, p.filterId, listingSlug(p.raw))) : onSelect(p.id))}
          onDeselectPoint={() => undefined}
          zoomRadiusMiles={zoomRadiusMiles}
          eruvim={lines.length > 0 ? lines : undefined}
          onSelectEruv={onSelect}
          selectedEruvId={selectedId}
        />
        </Suspense>
        </MapBoundary>
      )}
      <div className="pointer-events-none absolute inset-x-3 top-3 flex justify-between">
        <button type="button" onClick={onHide} className={`pointer-events-auto ${button}`}>
          Hide map
        </button>
        <Link href={fullMapHref} aria-label="Open the full map" className={`pointer-events-auto ${button} px-2.5`}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
            <path d="M15 3h6v6" />
            <path d="M9 21H3v-6" />
            <path d="M21 3l-7 7" />
            <path d="M3 21l7-7" />
          </svg>
          Full map
        </Link>
      </div>
    </div>
  )
}
