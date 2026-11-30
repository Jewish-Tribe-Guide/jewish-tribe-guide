'use client'

import { useSyncExternalStore } from 'react'
import type { DirectoryResource } from '@/types'
import type { Highlight } from '@/components/map/highlight'
import { useCommunityPlace, useCommunitySlug } from '@/lib/communityContext'
import { useOptionalLocation } from '@/lib/locationContext'
import { useNow } from '@/lib/useNow'
import { useEruvMaps, useEruvStatuses } from '@/lib/useEruvStatuses'
import { eruvView, isEruv } from '@/lib/eruv'
import EruvMap from './EruvMap'

// ── The map of a page whose listings are areas (board P1, Nov 30) ────────────
// A page with a Map field (the Eruv page) draws each listing's line on its
// category map, where a page of places draws pins. Each area is in its
// status's colour where the page has a Status field too, and a row and its
// area light up together, as a row and its pin do (CategoryMap). On a
// phone it sits above the list (board P3): the areas are what people come
// for, and a page of pins keeps its Map button instead.

type Props = {
  /** The listings the list shows now, search applied. */
  items: readonly DirectoryResource[]
  /** The row the pointer is on (and the area under it, back the other way). */
  highlight: Highlight
  /** The listing open: the map comes to its area. */
  selectedId?: string | null
  /** An area tapped: open its listing. */
  onSelect: (id: string) => void
  onHide?: () => void
  fullMapHref: string
  className?: string
}

export default function AreaMap({ items, highlight, selectedId = null, onSelect, onHide, fullMapHref, className = 'h-full' }: Props) {
  const community = useCommunitySlug()
  const { center } = useCommunityPlace()
  const you = useOptionalLocation()?.coords ?? null
  const live = useEruvStatuses(community)
  const maps = useEruvMaps(community, !!live?.available, live?.available ? live.mapsVersion : null)
  const clock = useNow()
  const pointed = useSyncExternalStore(highlight.subscribe, highlight.get, () => null)
  const now = clock === null ? null : new Date(clock)
  const areas =
    live?.available && maps && now
      ? items.flatMap((item) => {
          const eruv = live.eruvim.find((e) => isEruv(e, item.id))
          const map = eruv ? maps.get(eruv.id) : undefined
          return eruv && map ? [{ id: item.id, name: item.name, tone: eruvView(eruv, now, live.timezone, live.candles).tone, map }] : []
        })
      : []
  if (areas.length === 0) return null
  return (
    <div data-testid="category-map" className={className}>
      <EruvMap
        eruvim={areas}
        you={you}
        fallbackCenter={center}
        onSelect={onSelect}
        highlightId={selectedId ?? pointed}
        onHover={highlight.set}
        focusId={selectedId}
        fullMapHref={fullMapHref}
        onHide={onHide}
        className="h-full"
      />
    </div>
  )
}
