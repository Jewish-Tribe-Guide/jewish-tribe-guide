'use client'

import { isEruv } from '@/lib/eruv'
import type { DirectoryResource } from '@/types'
import type { CategoryConfig } from '@/lib/categories'
import { usePinned } from '@/lib/pinnedContext'
import { useCommunitySlug } from '@/lib/communityContext'
import { useEruvStatuses } from '@/lib/useEruvStatuses'
import { eruvView, type Eruv, type EruvView } from '@/lib/eruv'
import { useAllListings } from '@/lib/useAllListings'
import { useCategories } from '@/lib/useCategories'
import { haversineMiles, type LatLng } from '@/lib/geo'
import { initialsOf, type RowFact } from '@/lib/listingRow'
import { listingSlug } from '@/lib/listingSlug'
import { routes } from '@/lib/routes'
import CategoryIcon from '@/components/CategoryIcon'
import { NextMinyans } from '@/components/resources/nextMinyans'
import { isMinyanim } from '@/lib/davening'

// ── Pinned places, on You (step 6) ──────────────────────────────────────────
// A visitor's pins (pinned.ts: saved on this device, no account), listed on
// You (the Pinned page was replaced by it, Oct 14; the Today home's block
// went with Today, Nov 28). A pin whose listing is gone
// is skipped. An eruv can be saved too (Oct 15): it isn't a listing but a
// row of its own table, so its pin is found among the eruvim (/api/eruv),
// with its status this week.

export type PinnedPlace =
  | { kind: 'listing'; id: string; item: DirectoryResource; category: CategoryConfig }
  | { kind: 'eruv'; id: string; eruv: Eruv; category: CategoryConfig; timezone: string; candles: number | null }

/** The pinned places that still exist, the most recently pinned first. Null
 *  until the listings are here, and the eruvim if one is saved. */
export function usePinnedPlaces(): PinnedPlace[] | null {
  const { pinned } = usePinned()
  const listings = useAllListings()
  const categories = useCategories()
  const slug = useCommunitySlug()
  const eruvPage = categories?.find((c) => c.kind === 'eruv') ?? null
  const eruvStatuses = useEruvStatuses(slug, !!eruvPage && pinned.some((p) => p.categoryId === eruvPage.id))
  if (!listings || !categories) return null
  const byId = new Map(listings.map((l) => [l.id, l]))
  const byCategory = new Map(categories.map((c) => [c.id, c]))
  const eruvPins = eruvPage ? pinned.filter((p) => p.categoryId === eruvPage.id && !byId.has(p.id)) : []
  if (eruvPins.length > 0 && !eruvStatuses) return null
  const eruvim = eruvStatuses?.available ? eruvStatuses : null
  return [...pinned].reverse().flatMap((p): PinnedPlace[] => {
    const item = byId.get(p.id)
    const category = item && byCategory.get(item.category)
    if (item && category) return [{ kind: 'listing', id: item.id, item, category }]
    const eruv = eruvPage && p.categoryId === eruvPage.id ? eruvim?.eruvim.find((e) => isEruv(e, p.id)) : undefined
    return eruv && eruvPage && eruvim ? [{ kind: 'eruv', id: eruv.id, eruv, category: eruvPage, timezone: eruvim.timezone, candles: eruvim.candles }] : []
  })
}

/** Where a saved place opens: a listing's page, or the eruv open on the
 *  Eruv page. */
export const placeHref = (communitySlug: string, p: PinnedPlace) =>
  p.kind === 'eruv' ? routes.eruv(communitySlug, p.eruv.id) : routes.listing(communitySlug, p.category.id, listingSlug(p.item))

export const placeName = (p: PinnedPlace) => (p.kind === 'eruv' ? p.eruv.name : p.item.name)

/** A saved eruv's status now: "Up for this Shabbos", and when it was checked. */
export const eruvPlaceView = (p: Extract<PinnedPlace, { kind: 'eruv' }>, now: number | null): EruvView | null =>
  now === null ? null : eruvView(p.eruv, new Date(now), p.timezone, p.candles)

/** A saved place's picture: a listing's photo or its category's icon; an
 *  eruv's initials, as on its listing. */
export function PlaceIcon({ place, color, className = 'h-11 w-11 text-lg', sizePx = 44 }: { place: PinnedPlace; color: string; className?: string; sizePx?: number }) {
  const { category } = place
  return place.kind === 'eruv' ? (
    <CategoryIcon icon="" initials={initialsOf(place.eruv.name)} shape="square" color={color} className={className} sizePx={sizePx} />
  ) : (
    <CategoryIcon icon={category.icon} categoryId={category.id} iconImageUrl={photoOf(place.item)} initials={initialsOf(place.item.name)} shape="square" color={color} className={className} sizePx={sizePx} />
  )
}


export const TONE: Record<RowFact['tone'], string> = {
  open: 'font-semibold text-green-700',
  caution: 'font-semibold text-amber-700',
  opens: 'font-semibold text-amber-700',
  closed: 'font-semibold text-red-700',
  minyan: 'font-semibold text-ink',
  quiet: 'text-slate-500',
  plain: '',
}

/** Whether this place has davening times of its own. Its category having a
 *  minyanim field isn't enough: Food has one for the restaurants that host a
 *  minyan, and a saved restaurant without one said "No davening times
 *  listed" instead of whether it's open (Nov 15). GenericDirectory decides
 *  the same way, place by place. */
export const davensHere = (c: CategoryConfig, item: DirectoryResource) =>
  c.detailFields.some((f) => {
    const v = item[f.key]
    return f.type === 'minyanim' && isMinyanim(v) && v.length > 0
  })
export const milesFrom = (from: LatLng, item: DirectoryResource) => (item.geo ? haversineMiles(from, item.geo) : null)
export const photoOf = (item: DirectoryResource) => (typeof item.photo === 'string' && item.photo.trim() ? item.photo : undefined)

/** The rows' shuls, so each can say its next minyan. */
export function WithMinyans({ places, children }: { places: PinnedPlace[]; children: React.ReactNode }) {
  const shuls = places.flatMap((p) => (p.kind === 'listing' && davensHere(p.category, p.item) ? [p.item] : []))
  return (
    <NextMinyans enabled={shuls.length > 0} items={shuls}>
      {children}
    </NextMinyans>
  )
}
