'use client'

import { isEruv } from '@/lib/eruv'
import type { DirectoryResource } from '@/types'
import { statusPages, type CategoryConfig } from '@/lib/categories'
import { usePinned } from '@/lib/pinnedContext'
import { useCommunitySlug } from '@/lib/communityContext'
import { useEruvStatuses } from '@/lib/useEruvStatuses'
import { eruvView, type Eruv, type EruvView } from '@/lib/eruv'
import { useAllListings } from '@/lib/useAllListings'
import { useCategories } from '@/lib/useCategories'
import { haversineMiles, type LatLng } from '@/lib/geo'
import { TONE_WORDS } from '@/lib/eruvTone'
import type { ShulRowStatus } from '@/lib/upcomingDavening'
import { initialsOf, listingRowFacts, type RowFact } from '@/lib/listingRow'
import { listingSlug } from '@/lib/listingSlug'
import { routes } from '@/lib/routes'
import CategoryIcon from '@/components/CategoryIcon'
import { NextMinyans } from '@/components/resources/nextMinyans'
import { isMinyanim } from '@/lib/davening'

// ── Pinned places, on You (step 6) ──────────────────────────────────────────
// A visitor's pins (pinned.ts: saved on this device, no account), listed on
// You (the Pinned page was replaced by it, Oct 14; the Today home's block
// went with Today, Nov 28). A pin whose listing is gone
// is skipped. A listing on a page with a Status field (an eruv) shows its
// status this week too (/api/eruv). A pin saved before Nov 29 under an
// eruv's old id (`center-city`) still finds its listing.

export type PinnedPlace = {
  id: string
  item: DirectoryResource
  category: CategoryConfig
  /** Its Status field's reading this week, on a page with one. */
  status?: { eruv: Eruv; timezone: string; candles: number | null }
}

/** The pinned places that still exist, the most recently pinned first. Null
 *  until the listings are here, and the statuses if a pin needs one. */
export function usePinnedPlaces(): PinnedPlace[] | null {
  const { pinned } = usePinned()
  const listings = useAllListings()
  const categories = useCategories()
  const slug = useCommunitySlug()
  const withStatus = new Set(statusPages(categories).map((c) => c.id))
  const statuses = useEruvStatuses(slug, pinned.some((p) => withStatus.has(p.categoryId)))
  if (!listings || !categories) return null
  if (pinned.some((p) => withStatus.has(p.categoryId)) && !statuses) return null
  const byId = new Map(listings.map((l) => [l.id, l]))
  const byCategory = new Map(categories.map((c) => [c.id, c]))
  const live = statuses?.available ? statuses : null
  return [...pinned].reverse().flatMap((p): PinnedPlace[] => {
    const read = withStatus.has(p.categoryId) ? live?.eruvim.find((e) => isEruv(e, p.id)) : undefined
    const item = byId.get(p.id) ?? (read ? byId.get(read.id) : undefined)
    const category = item && byCategory.get(item.category)
    if (!item || !category) return []
    return [{ id: item.id, item, category, ...(read && live && { status: { eruv: read, timezone: live.timezone, candles: live.candles } }) }]
  })
}

/** Where a saved place opens: its listing's page. */
export const placeHref = (communitySlug: string, p: PinnedPlace) => routes.listing(communitySlug, p.category.id, listingSlug(p.item))

export const placeName = (p: PinnedPlace) => p.item.name

/** A saved place's status this week, where its page has a Status field:
 *  "Up for this Shabbos", and when it was checked. */
export const statusView = (p: PinnedPlace, now: number | null): EruvView | null =>
  now === null || !p.status ? null : eruvView(p.status.eruv, new Date(now), p.status.timezone, p.status.candles)

/** A saved place's picture: a listing's photo or its category's icon. */
export function PlaceIcon({ place, color, className = 'h-11 w-11 text-lg', sizePx = 44 }: { place: PinnedPlace; color: string; className?: string; sizePx?: number }) {
  const { category } = place
  return <CategoryIcon icon={category.icon} categoryId={category.id} iconImageUrl={photoOf(place.item)} initials={initialsOf(place.item.name)} shape="square" color={color} className={className} sizePx={sizePx} />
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
/** A saved place's one line, as You and the computer home's rail say it:
 *  an eruv's status and who says so; a shul's next minyan; anything else's
 *  first fact about what it's doing now (open until, closed). */
export function placeStatus(place: PinnedPlace, now: number | null, shul: ShulRowStatus | null): { text: string; className: string; tone?: string }[] {
  const { category } = place
  if (place.status) {
    const eruv = statusView(place, now)
    return eruv ? [{ text: eruv.label, className: `font-semibold ${TONE_WORDS[eruv.tone]}`, tone: eruv.tone }, ...(eruv.from ? [{ text: eruv.from, className: '' }] : [])] : []
  }
  if (davensHere(category, place.item)) return shul ? [{ text: shul.text, className: TONE[shul.tone] }] : []
  return listingRowFacts(place.item, category, now === null ? null : new Date(now), { shul })
    .filter((f) => !f.ownLine && ['open', 'caution', 'closed', 'opens'].includes(f.tone))
    .slice(0, 1)
    .map((f) => ({ text: f.text, className: TONE[f.tone] }))
}

/** Where "Pick your shul" goes (job 20): the page whose places most often
 *  list minyanim, by field type, never by name. Null when none do. */
export function shulPage(categories: CategoryConfig[], listings: DirectoryResource[]): CategoryConfig | null {
  let best: CategoryConfig | null = null
  let most = 0
  for (const c of categories) {
    if (!c.detailFields.some((f) => f.type === 'minyanim')) continue
    const n = listings.filter((l) => l.category === c.id && davensHere(c, l)).length
    if (n > most) [best, most] = [c, n]
  }
  return best
}
/** Your shul first (job 20, ESPN's "my teams"): saved places that daven,
 *  newest first, then the rest as they were. */
export const shulsFirst = (places: PinnedPlace[]) => [
  ...places.filter((p) => davensHere(p.category, p.item)),
  ...places.filter((p) => !davensHere(p.category, p.item)),
]
export const milesFrom = (from: LatLng, item: DirectoryResource) => (item.geo ? haversineMiles(from, item.geo) : null)
export const photoOf = (item: DirectoryResource) => (typeof item.photo === 'string' && item.photo.trim() ? item.photo : undefined)

/** The rows' shuls, so each can say its next minyan. */
export function WithMinyans({ places, children }: { places: PinnedPlace[]; children: React.ReactNode }) {
  const shuls = places.flatMap((p) => (davensHere(p.category, p.item) ? [p.item] : []))
  return (
    <NextMinyans enabled={shuls.length > 0} items={shuls}>
      {children}
    </NextMinyans>
  )
}
