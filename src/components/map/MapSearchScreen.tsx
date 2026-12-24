'use client'
// The map's search, on a phone: the home's search screen (boards S4–S8),
// the same rows, found the same way (board S8, Dec 14: "the map's box opens
// the same full search screen"). Two things differ, both the map's:
// a place's row shows it on the map with today's card, not its page; and
// Enter shows every match as pins.
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import SearchScreen from '@/components/home/SearchScreen'
import SearchLines from '@/components/home/SearchLines'
import SearchAnnouncer from '@/components/SearchAnnouncer'
import { useHomeSearch } from '@/lib/useHomeSearch'
import { useCommunityPlace, useCommunityTimezone, useContributions } from '@/lib/communityContext'
import { useSiteSettings } from '@/lib/useSiteSettings'
import { screenCount, typedRows } from '@/lib/searchScreen'
import { routes } from '@/lib/routes'
import { openSiteAdd } from '@/lib/addHere'
import type { LatLng } from '@/lib/geo'
import type { CategoryConfig } from '@/lib/categories'
import type { DirectoryResource } from '@/types'

const SearchNothing = dynamic(() => import('@/components/home/SearchNothing'), { loading: () => null })

export default function MapSearchScreen({
  query,
  onQueryChange,
  onSubmit,
  onClose,
  onPick,
  coords,
}: {
  query: string
  onQueryChange: (text: string) => void
  /** Enter: every match, as pins. */
  onSubmit: () => void
  onClose: () => void
  /** A place's row: shown on the map. */
  onPick: (item: DirectoryResource, category: CategoryConfig) => void
  coords: LatLng | null
}) {
  const router = useRouter()
  const settings = useSiteSettings()
  const timezone = useCommunityTimezone()
  const contributions = useContributions()
  const { center } = useCommunityPlace()
  const { communitySlug, categories, listings, schedule, zmanim, ask, linesFor } = useHomeSearch(coords)
  const q = query.trim()
  const asked = q && listings && schedule ? ask(q) : null
  const lines = asked ? linesFor(q, asked.result, asked.answer) : []
  const nothing = !!asked && lines.length === 0
  const rows = asked && !nothing && listings ? typedRows(lines, asked.result, { listings, categories: categories ?? [], schedule, text: q, from: coords ?? center }) : null
  return (
    <SearchScreen
      query={query}
      onQueryChange={onQueryChange}
      onSubmit={onSubmit}
      onClose={onClose}
      placeholder={settings.searchPlaceholder}
      listings={listings}
      categories={categories ?? []}
      schedule={schedule}
      zmanim={zmanim.data}
      zmanimLoading={zmanim.status === 'loading'}
      timezone={timezone}
      coords={coords}
      center={center}
      choice={settings.rightNowCategories}
      beforeCandleItems={settings.beforeCandleItems}
      onOpenListing={(item) => {
        const category = categories?.find((c) => c.id === item.category)
        if (category) onPick(item, category)
      }}
      onPickListing={onPick}
      rows={rows ?? (asked ? { kind: 'lines' } : null)}
      lines={q && !nothing ? <SearchLines lines={lines} categories={categories} onPick={(line) => (line.href ? router.push(line.href) : undefined)} /> : null}
      nothing={nothing ? <SearchNothing query={q} sharePath={routes.ask(communitySlug, q)} onAdd={contributions.add ? () => openSiteAdd(q) : undefined} /> : null}
      announcer={<SearchAnnouncer query={q} count={asked ? (rows ? screenCount(rows, lines.length) : lines.length) : null} />}
    />
  )
}
