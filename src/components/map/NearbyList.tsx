'use client'

import { ROW_HOVER } from '@/components/resources/rowHover'
import { NewLabel } from '@/components/NewLabel'
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { haversineMiles, milesText } from '@/lib/geo'
import CategoryIcon from '@/components/CategoryIcon'
import SavedBadge from '@/components/SavedBadge'
import SwipeRow, { SwipeRowGroup, type SwipeAction } from '@/components/SwipeRow'
import { CategoryGlyph } from '@/lib/categoryIcons'
import { categoryCircleStyle } from '@/lib/categoryCircle'
import { PHOTO_FIELD_KEY, statusFieldOf, type CategoryConfig } from '@/lib/categories'
import { usePinned } from '@/lib/pinnedContext'
import { useCategories } from '@/lib/useCategories'
import { useNow } from '@/lib/useNow'
import { listingRowFacts, type RowFact } from '@/lib/listingRow'
import { neighborhoodsFor, placeName, townsFrom } from '@/lib/places'
import { FACT_TONE } from '@/components/resources/rowFactTone'
import { useCommunityCenter, useCommunitySlug, useCommunityTimezone } from '@/lib/communityContext'
import { rowChecked } from '@/lib/rowChecked'
import { whenFieldOf } from '@/lib/whenField'
import { useShareLink } from '@/lib/useShareLink'
import { routes } from '@/lib/routes'
import { listingSlug } from '@/lib/listingSlug'
import { TONE_DOT, TONE_WORDS } from '@/lib/eruvTone'
import type { EruvTone } from '@/lib/eruv'
import type { MapPoint } from './ResourceMap'
import type { DirectoryResource } from '@/types'
import { pointerHover } from '@/lib/pointerHover'

// Rows swipe to reveal Save/Share through SwipeRow, the one swipe
// implementation both lists share — the gesture's tuning (thresholds, flick
// velocity, the trackpad path) and the reveal's look live there now.

type LatLng = { lat: number; lng: number }
type InputPoint = MapPoint & { filterId: string; raw?: DirectoryResource }
/** `fromCentre`: `miles` counts from the community's centre, no location
 *  being set. */
export type ScoredPoint = InputPoint & { miles: number | null; fromCentre?: boolean }
/** An eruv whose lines are on the map, with its status now and where and
 *  when that was read ("From centercityeruv.com, 2:55 PM"), or null. */
export type NearbyEruv = { id: string; name: string; tone: EruvTone; label: string; checked: string | null }

type Props = {
  points: InputPoint[]
  userLocation: LatLng | null
  /** Called when the user taps a listing row — opens that listing's detail card
   *  in the category directory.
   *  Ignored when `onSelectPlace` is provided. */
  onViewListing?: (categoryId: string, listingId: string) => void
  /** When provided, tapping a row calls this instead of onViewListing — the
   *  mobile map's bottom sheet uses it to show details inline over the map
   *  instead of navigating away to the category directory. Desktop's Nearby
   *  tab leaves this unset and keeps the normal navigate-away behavior. */
  onSelectPlace?: (point: ScoredPoint) => void
  /** The eruvim drawn on the map, listed when they're all it shows (the
   *  Eruv chip from everything): the lines alone are a view, so the list
   *  has what's on the map rather than "nothing to show". */
  eruvim?: NearbyEruv[]
  onSelectEruv?: (id: string) => void
  /** The row under the pointer, or null once it leaves: its pin lifts on
   *  the map beside the list, as a category page's does (the user, Oct
   *  16). The computer's sidebar only; a phone has no pointer to follow. */
  onHover?: (id: string | null) => void
  /** What an empty list says instead of "Turn on a category": a search that
   *  found nothing anywhere says so, with where to ask. */
  empty?: ReactNode
}

function distanceLabel(miles: number): string {
  if (miles < 0.05) return 'You are here'
  if (miles < 0.1) return `${Math.round(miles * 5280)} ft`
  return `${(Math.round(miles * 10) / 10).toFixed(1)} mi`
}

export default function NearbyList({ points, userLocation, onViewListing, onSelectPlace, eruvim, onSelectEruv, onHover, empty }: Props) {
  // The rows sit straight on what holds them, with no box of their own:
  // the phone Map's sheet and the computer's sidebar are each the
  // container already (the owner, Dec 29, on a box a step lighter than
  // its sheet in dark mode: "it feels weird"; Apple Maps and Google Maps
  // draw their lists this way). Both holders carry `data-raised`, so
  // `bg-surface` is their ground (globals.css).
  //
  // `overflow-hidden` stays, with nothing left to clip: it is what keeps
  // the rows scrolling the moment the phone's sheet is all the way up. The
  // sheet holds its list still until then with `touch-action: none` on the
  // scroller, and a row's own touch setting is read only as far up as the
  // nearest thing that clips. Without this, each row sat directly under
  // that `none`, and on an iPhone the list stayed stuck for about a second
  // after the sheet arrived (the owner, Dec 29, the night the box came
  // off: "it doesn't right away"; "I assume it has something to do with
  // removing that layer"). Not seen in Chromium at any speed, so no test
  // here can show it: it is checked on a real iPhone.
  const box = 'divide-y divide-slate-100 overflow-hidden'
  const { toggle } = usePinned()
  // A row opened with a click unmounts the list before the pointer leaves
  // it, so its mouseleave never comes: let go of the pin as the list goes,
  // or it would stay lifted after Back.
  const onHoverRef = useRef(onHover)
  useEffect(() => {
    onHoverRef.current = onHover
  })
  useEffect(() => () => onHoverRef.current?.(null), [])
  // What each row says, as a category page's row says it (the user, Oct
  // 15: the map's rows felt small beside the category pages'): where it is
  // beside the name, and the facts line, open or when it opens, then its
  // hechsher and the like, instead of its category and a street address cut
  // off halfway.
  const categories = useCategories()
  const community = useCommunitySlug()
  const clock = useNow()
  const timezone = useCommunityTimezone()
  const byId = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories])
  const places = useMemo(() => {
    const listings = points.flatMap((p) => (p.raw ? [p.raw] : []))
    const hoods = neighborhoodsFor(community)
    const towns = townsFrom(listings)
    return new Map(listings.map((l) => [l.id, placeName(l, hoods, towns)]))
  }, [points, community])
  // Which kind of place each row is, said first on its second line, in its
  // pins' colour, wherever the list mixes kinds (the user, Oct 16: "people
  // will want to know which category a given listing is"). Not where it's
  // all one: "Food" on every row of a Food list says nothing.
  const mixed = new Set(points.map((p) => p.filterId)).size > 1

  // With no location, the list starts in the middle of town, the
  // community's centre (Nov 18), and says how far from it, as a category
  // page's rows do. It said no distance until Dec 24 (the user: "Remove
  // the rule"): Set location now says "Central <region> · Distances
  // count from here", and two rules for one row was a difference.
  const center = useCommunityCenter()
  const sorted = useMemo<ScoredPoint[]>(() => {
    const from = userLocation ?? center
    const scored = points.map((p) => {
      const away = from ? haversineMiles(from, { lat: p.lat, lng: p.lng }) : null
      return { p: { ...p, miles: away, fromCentre: !userLocation }, away }
    })
    return scored
      .sort((a, b) => {
        // Saved places keep their place (Oct 14): nearest first means nearest
        // first. Their badge is how they stand out.
        if (a.away === null && b.away === null) {
          return (b.p.raw?.upvotes ?? 0) - (a.p.raw?.upvotes ?? 0) || a.p.name.localeCompare(b.p.name)
        }
        if (a.away === null) return 1
        if (b.away === null) return -1
        return a.away - b.away
      })
      .map((s) => s.p)
  }, [points, userLocation, center])

  // The eruvim drawn on the map, first, each with its status: whether
  // they're up is what turning the lines on asks. They stay at the top when
  // a category is on too, rather than giving way to its places (the user,
  // Oct 15: they "disappear" once something else is selected).
  const eruvRows = eruvim && eruvim.length > 0 && (
    <div className={box} data-testid="nearby-eruvim">
      {eruvim.map((e) => (
        <button key={e.id} type="button" onClick={() => onSelectEruv?.(e.id)} className="flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left hover:bg-slate-50">
          <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${TONE_DOT[e.tone]}`} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-slate-900">{e.name}</span>
            <span className={`block text-[0.84375rem] font-semibold ${TONE_WORDS[e.tone]}`}>{e.label}</span>
            {e.checked && <span className="block truncate text-[0.8125rem] text-muted">{e.checked}</span>}
          </span>
        </button>
      ))}
    </div>
  )

  if (sorted.length === 0 && eruvRows) return eruvRows

  if (sorted.length === 0 && empty) return empty
  if (sorted.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-slate-500">
        No places to show. Turn on a category above.
      </p>
    )
  }

  return (
    // SwipeRowGroup: only one row's actions stay revealed at a time.
    <SwipeRowGroup>
      {eruvRows && <div className="mb-3">{eruvRows}</div>}
      <div className={box} data-testid="nearby-places">
        {sorted.map((p) => {
          const canViewListing = !!(onSelectPlace || onViewListing)

          return (
            <div key={p.id} {...(onHover ? pointerHover(() => onHover(p.id), () => onHover(null)) : {})}>
            <NearbyRow
              point={p}
              category={byId.get(p.filterId) ?? null}
              place={places.get(p.id) ?? null}
              now={clock === null ? null : new Date(clock)}
              checked={checkedOf(p, byId.get(p.filterId) ?? null, clock, timezone)}
              showCategory={mixed}
              canViewListing={canViewListing}
              onSelect={() => (onSelectPlace ? onSelectPlace(p) : onViewListing!(p.filterId, p.id))}
              onTogglePin={() => toggle({ id: p.id, categoryId: p.filterId })}
            />
            </div>
          )
        })}
      </div>
    </SwipeRowGroup>
  )
}

type RowProps = {
  point: ScoredPoint
  /** Its category, for the facts line; null when it no longer resolves. */
  category: CategoryConfig | null
  /** Where it is, in the row's words: "Bella Vista"; said only on a row
   *  with no facts of its own. */
  place: string | null
  now: Date | null
  /** "Checked Dec 12", as a category page's row says it; null for none. */
  checked: string | null
  /** Say its category first on the second line (a list of several kinds). */
  showCategory: boolean
  canViewListing: boolean
  onSelect: () => void
  onTogglePin: () => void
}

/** The row's facts, as a category page's row has them, less its distance:
 *  this list says how far from the visitor, at the row's end. */
function rowFacts(p: ScoredPoint, category: CategoryConfig | null, now: Date | null): RowFact[] {
  if (!p.raw || !category) return []
  const item = { ...p.raw, milesFromAddress: undefined, milesFromCenter: undefined }
  return listingRowFacts(item, category, now).filter((f) => !f.ownLine)
}

/** A row's "Checked <date>", on the same terms as a category page's
 *  (GenericListingCard): not on a page with a Status field, whose row says
 *  when its status was checked, nor on one of dated things. */
function checkedOf(p: ScoredPoint, category: CategoryConfig | null, clock: number | null, timezone: string): string | null {
  if (!p.raw || !category || statusFieldOf(category) || whenFieldOf(category)) return null
  return rowChecked(p.raw, clock, timezone, category)?.text ?? null
}

function NearbyRow({ point: p, category, place, now, checked, showCategory, canViewListing, onSelect, onTogglePin }: RowProps) {
  const community = useCommunitySlug()
  const listingPath = routes.listing(community, p.filterId, p.raw ? listingSlug(p.raw) : p.id)
  const { share, copied } = useShareLink(listingPath, p.name)
  const facts = rowFacts(p, category, now)

  const swipeActions: SwipeAction[] = [
    { id: 'share', label: copied ? 'Copied!' : 'Share', ariaLabel: `Share ${p.name}`, active: copied, onSelect: share },
    {
      id: 'save',
      label: p.pinned ? 'Saved' : 'Save',
      ariaLabel: p.pinned ? `Saved ${p.name}` : `Save ${p.name}`,
      active: !!p.pinned,
      onSelect: onTogglePin,
    },
  ]

  return (
    <SwipeRow
      rowId={p.id}
      actions={swipeActions}
      className="bg-surface"
      contentClassName={`relative flex items-stretch gap-2 bg-surface px-4 py-3.5 touch-pan-y ${canViewListing ? ROW_HOVER : ''}`}
    >
      {/* Name and where, then the facts line: tappable when a directory
          exists. Icon lives inside the button too so the whole left cluster
          is one tap target, Google-Maps-style, not just the text. */}
      <button
        onClick={canViewListing ? onSelect : undefined}
        disabled={!canViewListing}
        className={`flex min-w-0 flex-1 items-center gap-3 text-left ${canViewListing ? 'cursor-pointer' : 'cursor-default'}`}
      >
        {/* Same SavedBadge the category page's card puts on its own
            avatar (see GenericListingCard). The category's icon, not the
            place's initials as on a category page: down a list of every
            kind of place, it says which kind. 40px, as a category page's. */}
        <span className="relative shrink-0">
          <CategoryIcon
            icon={p.glyph ?? '📍'}
            categoryId={p.filterId}
            iconImageUrl={
              typeof p.raw?.[PHOTO_FIELD_KEY] === 'string' && (p.raw[PHOTO_FIELD_KEY] as string).trim()
                ? (p.raw[PHOTO_FIELD_KEY] as string)
                : undefined
            }
            color={p.color}
            className="h-10 w-10 text-xl"
            sizePx={40}
          />
          {p.pinned && <SavedBadge />}
        </span>
        <span className="min-w-0 flex-1">
          {/* The name's size and the distance beside it, as a category
              page's row has them (the user, Dec 24: the Map's rows "look
              slightly different from others. Like distance"). */}
          <span className="flex items-baseline gap-2">
            <span className="block min-w-0 flex-1 truncate text-[1.0625rem] font-semibold text-slate-900 desktop:text-[1.125rem]" data-testid="nearby-name">
              {p.name}
              <NewLabel item={p.raw} className="ml-1.5" />
            </span>
            {p.miles !== null && (
              <span className="shrink-0 whitespace-nowrap text-[0.875rem] text-slate-500 desktop:text-[0.8125rem]" data-testid="row-distance">
                {/* From the visitor: "You are here" when it is. From the
                    centre: the lists' own words, never that. */}
                {p.fromCentre ? milesText(p.miles) : distanceLabel(p.miles)}
              </span>
            )}
          </span>
          {facts.length > 0 ? (
            <span className="block truncate text-[0.84375rem] text-slate-600" data-testid="nearby-facts">
              {showCategory && p.categoryLabel && (
                <>
                  <span className="text-slate-500" data-testid="nearby-category">
                    {p.categoryLabel}
                  </span>
                  <span aria-hidden="true" className="px-1 text-slate-400">·</span>
                </>
              )}
              {facts.map((fact, i) => (
                <span key={`${fact.text}:${i}`}>
                  {i > 0 && <span aria-hidden="true" className="px-1 text-slate-400">·</span>}
                  <span className={FACT_TONE[fact.tone]}>{fact.text}</span>
                </span>
              ))}
            </span>
          ) : (
            // Nothing to say about it (a place with no hours or
            // badges): what kind of place, and where, as before. Its kind
            // reads the same as on a row with facts (the user, Oct 16).
            // Plain grey on both since Dec 12: the icon already carries
            // the pin's colour, and a coloured word beside "Open" read as
            // busy (the user: "is tacky").
            <span className="block truncate text-[0.84375rem] text-slate-500" data-testid="nearby-facts">
              {showCategory && p.categoryLabel ? (
                <span className="text-slate-500" data-testid="nearby-category">
                  {p.categoryLabel}
                </span>
              ) : (
                p.categoryLabel
              )}
              {/* Where it is, for a row with nothing else to say. Beside
                  the name until Dec 24, on every row: at the lists' name
                  size it was cut to "Ritte…", and a list's row says no
                  neighbourhood (the user: the Map's rows "look slightly
                  different… Like distance and neighborhood"). */}
              {place ? ` · ${place}` : p.address ? ` · ${p.address}` : ''}
            </span>
          )}
          {checked && (
            // The same footnote as a category page's row: the tick and its
            // words in the checked blue-grey, a little smaller.
            <span className="flex items-center gap-1 text-[0.8125rem] text-checked desktop:text-[0.78125rem]" data-testid="row-checked">
              <svg aria-hidden="true" data-testid="row-checked-tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 shrink-0">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
              {checked}
            </span>
          )}
        </span>
      </button>

      {/* A small category badge + distance — a quiet color-tinted
          glyph, not a directions shortcut: the row's own tap already
          opens full details (including a real directions link), so a
          second action here just competed with it. The badge repeats
          the left icon's color/glyph in miniature purely so the
          category still reads at a glance once the photo/logo (not
          always present) isn't what's showing on the left. Badge on
          top, distance below — the badge is the more glanceable of the
          two (color/shape read faster than digits), same as the pin
          markers on the map themselves sit above their labels. */}
      <div className="flex shrink-0 flex-col items-center justify-center gap-1 ml-1">
        {/* No pinned sub-badge here any more — the row's own left avatar
            (see the CategoryIcon/SavedBadge pairing above) already shows
            it, and duplicating it on this second, smaller badge too just
            repeated the same fact twice on one row. */}
        <span
          className="category-circle flex h-7 w-7 items-center justify-center rounded-full text-xs"
          style={categoryCircleStyle(p.color)}
          aria-hidden="true"
          data-testid="nearby-icon"
        >
          <CategoryGlyph categoryId={p.filterId} icon={p.glyph ?? '📍'} className="h-4 w-4" />
        </span>
      </div>
    </SwipeRow>
  )
}
