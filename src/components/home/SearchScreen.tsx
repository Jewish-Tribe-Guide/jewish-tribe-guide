'use client'

import { useRouter } from 'next/navigation'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useDialogFocus } from '@/lib/useDialogFocus'
import { track } from '@vercel/analytics'
import type { DirectoryResource, ZmanimData } from '@/types'
import type { CategoryConfig } from '@/lib/categories'
import type { MinyanSchedule } from '@/lib/useMinyanSchedule'
import type { LatLng } from '@/lib/geo'
import { haversineMiles, milesText } from '@/lib/geo'
import { routes } from '@/lib/routes'
import { listingSlug } from '@/lib/listingSlug'
import { listingKind } from '@/lib/listingView'
import { neighborhoodsFor, placeName, townsFrom } from '@/lib/places'
import { withMilesFromAddress, withMilesFromCenter } from '@/lib/listingTravel'
import { shabbosMoment } from '@/lib/todayHome'
import { rightNowChosen } from '@/lib/phoneHome'
import { countEvent } from '@/lib/countEvent'
import { useCommunitySlug } from '@/lib/communityContext'
import { askStillToday, minyanimLeftRows, openNearest, ROWS_EACH, type ScreenListing, type ScreenMinyanim, type ScreenRows } from '@/lib/searchScreen'
import { GenericListingCard } from '@/components/resources/GenericListingCard'
import { MinyanRow } from '@/components/resources/MinyanimView'
import { tappedMinyanParam } from '@/components/resources/TappedMinyan'
import SearchBox from './SearchBox'
import { HOME_LABEL } from './CategoryTiles'
import { PlaceIcon, photoOf, placeHref, usePinnedPlaces } from './PinnedPlaces'
import { useSavedSearches } from '@/lib/savedSearchesContext'
import { useCategories } from '@/lib/useCategories'
import { CategoryGlyph } from '@/lib/categoryIcons'
import { getCategoryColor } from '@/lib/categoryColor'
import RightNow from './RightNow'
import SearchNothing from './SearchNothing'

// ── Search, on a phone, takes the screen (boards S4–S7, Dec 14) ─────────────
// As WhatsApp's: tapping home's search box opens a screen of its own, in the
// address (?sheet=search), so Back closes it. A back chevron and the box on
// the top section.
//
// Shaded as Google Maps' (board S8c, Dec 14: "see the shading/coloring
// difference"): the box, a round grey pill, and Saved share one section,
// white (a card's grey in dark), with a thick strip under it.
//
// Before anything is typed: Saved under the box when something is saved,
// nothing there when not (board S8b: "most people are searching for a
// thing, not a category"; the categories stay on home). Then Right now's rows in Right now's order (the user: "it's just something to
// show while someone is deciding what to search"). On Friday and Shabbos,
// Right now itself, as the home shows it.
//
// Typed: Saved goes, and the rows of the page the search goes to start
// right under the box, drawn as that page draws them. No answer card (the
// user: "The results below are the answer"). Nothing found: the guide says
// so in the middle of the screen, with the way to ask and the way to add.

type Props = {
  /** Where home's box was when it was tapped, for the box to glide from. */
  from?: DOMRect | null
  query: string
  onQueryChange: (query: string) => void
  /** The search key. Left out on home's screen: there it puts the keyboard
   *  away, the words staying in the box (board T3, Dec 15), as dragging the
   *  rows does. The map's pins every match. */
  onSubmit?: () => void
  /** Home's search key, before the keyboard goes away: the search is read
   *  in the background, as Enter reads it everywhere (search-reader). */
  onSearchKey?: () => void
  onClose: () => void
  placeholder: string
  /** Every listing, null while loading. */
  listings: readonly DirectoryResource[] | null
  /** Every category, in the home's order. */
  categories: readonly CategoryConfig[]
  schedule: MinyanSchedule | null
  zmanim: ZmanimData | null
  zmanimLoading: boolean
  timezone: string
  /** The visitor's location, or null. */
  coords: LatLng | null
  center: LatLng
  /** Right now's choice of categories (site settings). */
  choice: readonly string[] | null
  beforeCandleItems: readonly string[]
  onOpenListing: (item: DirectoryResource) => void
  /** What the typed search found, as rows; null before anything is typed
   *  or before the listings load. */
  rows: ScreenRows | null
  /** The search's own lines, for a search the screen has no rows for. */
  lines: ReactNode
  /** Nothing found: the guide's words and its two pills. */
  nothing: ReactNode
  /** What it found, for a screen reader: in the dialog, since a modal
   *  dialog hides the page under it from one. */
  announcer: ReactNode
  /** A place's row tapped, in place of opening its page: the map shows it
   *  where it is, with today's card (board S8, map). */
  onPickListing?: (item: DirectoryResource, category: CategoryConfig) => void
}

export default function SearchScreen(props: Props) {
  const { query, rows } = props
  const typed = query.trim().length > 0
  // The box takes the focus first (autoFocus), so the dialog keeps it there.
  const dialogRef = useDialogFocus()
  const boxRef = useRef<HTMLDivElement>(null)
  useGlideFrom(props.from ?? null, boxRef)
  const lettingGo = useLetGoOnDrag()
  const putAway = () => {
    props.onSearchKey?.()
    const active = document.activeElement
    if (active instanceof HTMLElement) letGo(active)
  }
  // On the page's body: the home's <main> animates in, and a fixed screen
  // inside a transformed box is placed in that box, under the header.
  return createPortal(
    <div ref={dialogRef} data-testid="search-screen" role="dialog" aria-modal="true" aria-label="Search" className="fixed inset-0 z-50 flex flex-col bg-surface desktop:hidden dark:[--color-surface:#131313]">
      <div data-testid="search-screen-band" className="flex shrink-0 flex-wrap items-center gap-x-2 border-b-8 border-slate-100 bg-white pb-2.5 pl-2 pr-4 pt-[max(0.625rem,env(safe-area-inset-top))] dark:border-black dark:bg-[#131313]">
        <button type="button" onClick={props.onClose} aria-label="Back" data-testid="search-screen-back" className="flex h-11 w-9 shrink-0 cursor-pointer items-center justify-center text-ink">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <div ref={boxRef} data-testid="search-screen-box" className="min-w-0 flex-1">
          <SearchBox query={query} onQueryChange={props.onQueryChange} onSubmit={props.onSubmit ?? putAway} placeholder={props.placeholder} look="box" onBand autoFocus />
        </div>
        {!typed && <Saved />}
      </div>
      {props.announcer}
      <div data-testid="search-screen-body" {...lettingGo} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-10">
        {!typed ? (
          <BeforeTyping {...props} />
        ) : rows === null ? null : props.nothing ? (
          props.nothing
        ) : rows.kind === 'listings' ? (
          <ListingRows rows={rows.rows} coords={props.coords} center={props.center} listings={props.listings ?? []} typed={query} onPick={props.onPickListing} />
        ) : rows.kind === 'minyanim' ? (
          <MinyanRows minyanim={rows.minyanim} schedule={props.schedule} listings={props.listings ?? []} categories={props.categories} coords={props.coords} center={props.center} typed={{ query, onSearch: props.onQueryChange }} />
        ) : (
          <div className="pt-3">{props.lines}</div>
        )}
      </div>
    </div>,
    document.body,
  )
}

/** How far a finger moves on the rows before it's a drag, not a tap. */
export const DRAG_PX = 10

/** As an iPhone app's search does: a finger dragging the rows lets go of
 *  the box, so the keyboard goes down and more rows show (the user, Dec
 *  15). The words, the rows and the screen stay; a tap on the box types
 *  again. A tap on a row isn't a drag, so it still opens the row. */
function useLetGoOnDrag() {
  const startY = useRef<number | null>(null)
  return {
    onTouchStart: (e: React.TouchEvent) => {
      startY.current = e.touches[0]?.clientY ?? null
    },
    onTouchMove: (e: React.TouchEvent) => {
      const y = e.touches[0]?.clientY
      if (startY.current === null || y === undefined || Math.abs(y - startY.current) < DRAG_PX) return
      startY.current = null
      const active = document.activeElement
      if (active instanceof HTMLInputElement) letGo(active)
    },
  }
}

/** The box lets go and the keyboard goes down; the focus goes to the
 *  screen, not the page under it, so a screen reader stays in it. */
function letGo(box: HTMLElement) {
  const screen = box.closest<HTMLElement>('[data-testid="search-screen"]')
  if (!screen) return
  if (!screen.hasAttribute('tabindex')) screen.setAttribute('tabindex', '-1')
  screen.focus({ preventScroll: true })
}

export const GLIDE_MS = 300

/** As an iPhone search opens (the user, Dec 15): it is the same box. Home's
 *  box glides up to the screen's, from where it was tapped to where it
 *  sits, as wide as it was to as wide as it is, while the screen fades in
 *  around it. A transform, a margin and a fade, run once the screen is
 *  drawn: the box already has the focus (autoFocus), so the keyboard comes
 *  up from the tap as before. No motion when the phone asks for less. */
function useGlideFrom(from: DOMRect | null, boxRef: React.RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const box = boxRef.current
    const screen = box?.closest<HTMLElement>('[data-testid="search-screen"]')
    if (!from || !box || !screen || typeof box.animate !== 'function') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const input = box.querySelector('input')
    if (!input) return
    const to = input.getBoundingClientRect()
    const dx = from.left - to.left
    const dy = from.top - to.top
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return
    const timing: KeyframeAnimationOptions = { duration: GLIDE_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
    const running: Animation[] = []
    const animate = (el: HTMLElement, frames: Keyframe[]) => running.push(el.animate(frames, timing))
    // Wider by a negative margin, not a width: a set width wraps it under
    // the Back button for the whole glide.
    animate(box, [
      { transform: `translate(${dx}px, ${dy}px)`, marginRight: `${to.width - from.width}px` },
      { transform: 'translate(0, 0)', marginRight: '0px' },
    ])
    // Everything but the box fades in, so home shows through as it glides.
    for (const el of [screen, ...Array.from(screen.querySelectorAll<HTMLElement>('[data-testid="search-screen-band"]'))]) {
      animate(el, [{ backgroundColor: 'transparent', borderColor: 'transparent' }, {}])
    }
    for (const el of Array.from(screen.querySelectorAll<HTMLElement>('[data-testid="search-screen-back"], [data-testid="search-screen-saved"], [data-testid="search-screen-body"]'))) {
      animate(el, [{ opacity: 0 }, { opacity: 1 }])
    }
    // Measured untransformed: a second run (React's dev check) starts over.
    return () => running.forEach((a) => a.cancel())
  }, [from, boxRef])
}

/** Before anything is typed: Right now's rows. */
function BeforeTyping(props: Props) {
  const community = useCommunitySlug()
  const { listings, schedule, categories } = props
  const weekday = !!schedule && !props.zmanimLoading && shabbosMoment(props.zmanim, schedule.now, props.timezone).kind === 'weekday'
  const from = props.coords ?? props.center
  let rightNow: ReactNode
  if (!weekday || !listings || !schedule) {
    // Friday, Shabbos, or still loading: Right now as the home has it.
    rightNow = (
      <RightNow
        listings={listings}
        categories={categories}
        communitySlug={community}
        timezone={props.timezone}
        schedule={schedule}
        zmanim={props.zmanim}
        zmanimLoading={props.zmanimLoading}
        from={from}
        items={props.beforeCandleItems}
        onOpenListing={props.onOpenListing}
        choice={props.choice}
      />
    )
  } else {
    const now = new Date(schedule.now)
    const parts = rightNowChosen(categories, listings, props.choice).flatMap((pick) => {
      const { category } = pick
      if (pick.answer === 'minyan') {
        // Today's left only. Once they're over, nothing: a row that
        // changes shape at night loses the simplicity, and home's Right
        // now already says tomorrow's first (the user, Dec 15).
        const minyanim = minyanimLeftRows(schedule)
        return minyanim ? [<MinyanRows key={category.id} minyanim={minyanim} schedule={schedule} listings={listings} categories={categories} coords={props.coords} center={props.center} />] : []
      }
      if (pick.answer === 'eruv') {
        const eruvim = listings.filter((l) => l.category === category.id).slice(0, ROWS_EACH)
        return eruvim.length ? [<ListingRows key={category.id} rows={eruvim.map((item) => ({ item, category }))} coords={props.coords} center={props.center} listings={listings} onPick={props.onPickListing} />] : []
      }
      const open = openNearest(category, listings, now, from)
      return open.length ? [<ListingRows key={category.id} rows={open.map((item) => ({ item, category }))} coords={props.coords} center={props.center} listings={listings} onPick={props.onPickListing} />] : []
    })
    rightNow = parts.length ? (
      <section data-testid="search-screen-right-now" aria-labelledby="search-right-now-title">
        <h2 id="search-right-now-title" className={HOME_LABEL}>
          Right now
        </h2>
        {parts}
      </section>
    ) : null
  }
  return <div className="mt-4">{rightNow}</div>
}

/** What this phone saved, one row that slides under the box (boards S8b–
 *  S8d): places, the most recently saved first, then searches the same
 *  way. Two lists with no shared clock (pinned.ts keeps no time), so they
 *  can't be merged by when. A place shows its own picture, as its row
 *  does, else its category's line glyph on quiet grey: no category
 *  colours here (the user, Dec 14, on S8c). A search is a grey circle, so
 *  it doesn't read as a place. Nothing saved: nothing. */
function Saved() {
  const router = useRouter()
  const community = useCommunitySlug()
  const places = usePinnedPlaces()
  const searches = useSavedSearches()?.searches ?? []
  const categories = useCategories()
  if (!places?.length && !searches.length) return null
  const items: { key: string; href: string; name: string; sub: string; icon: ReactNode }[] = [
    ...(places ?? []).map((p) => {
      const photo = photoOf(p.item)
      return {
        key: `place:${p.id}`,
        href: placeHref(community, p),
        name: p.item.name,
        sub: p.item.address?.split(',')[0].trim() || p.category.label,
        icon: photo ? (
          <PlaceIcon place={p} color={getCategoryColor(categories ?? [], p.category.id)} className="h-9 w-9 text-sm" />
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-slate-200 text-ink">
            <CategoryGlyph categoryId={p.category.id} icon={p.category.icon} className="h-[18px] w-[18px]" />
          </span>
        ),
      }
    }),
    ...[...searches].reverse().map((s) => {
      const category = categories?.find((c) => c.id === s.categoryId)
      return {
        key: `search:${s.key}`,
        href: s.href,
        name: `“${s.words}”`,
        sub: s.kind === 'category' ? (category?.pluralLabel ?? '') : s.kind === 'minyanim' ? 'Minyanim' : 'Times',
        icon: (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-ink">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} className="h-[18px] w-[18px]">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z" />
            </svg>
          </span>
        ),
      }
    }),
  ]
  return (
    <ul data-testid="search-screen-saved" aria-label="Saved" className="-mr-4 mt-3 flex basis-full gap-6 overflow-x-auto pb-1 pl-2 pr-4 [scrollbar-width:none]">
      {items.map((it) => (
        <li key={it.key} className="shrink-0">
          <button type="button" data-testid="search-screen-saved-item" onClick={() => router.push(it.href)} className="flex cursor-pointer items-center gap-2.5 text-left">
            {it.icon}
            <span className="block whitespace-nowrap">
              <span className="block text-[0.9375rem] leading-snug text-ink">{it.name}</span>
              <span className="block text-[0.8125rem] leading-snug text-muted">{it.sub}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

/** Listings, drawn as a category page's rows: its picture, its name and how
 *  far, then whether it's open and what it is. A tap opens its page. */
function ListingRows({ rows, coords, center, listings, typed, onPick }: { rows: readonly ScreenListing[]; coords: LatLng | null; center: LatLng; listings: readonly DirectoryResource[]; typed?: string; onPick?: Props['onPickListing'] }) {
  const router = useRouter()
  const community = useCommunitySlug()
  const hoods = neighborhoodsFor(community)
  const towns = townsFrom(listings)
  return (
    <ul data-testid="search-screen-rows" className="-mx-4">
      {rows.map(({ item, category, found }) => {
        const stamped = coords ? withMilesFromAddress([item], coords)[0] : withMilesFromCenter([item], center)[0]
        return (
          <li key={item.id} data-testid="search-screen-row">
            <GenericListingCard
              item={stamped}
              category={category}
              showCategoryLabel={false}
              place={category.hasAddress === false ? null : placeName(item, hoods, towns)}
              found={found ?? undefined}
              look="list"
              inColumn
              typed={typed}
              upvotes={false}
              count={0}
              onVote={() => {}}
              onExpandedChange={(open) => {
                if (!open) return
                track('listing_opened', { listing: item.name, category: category.id, source: 'search' })
                if (onPick) return onPick(item, category)
                countEvent(community, 'listing_view', item.id)
                router.push(routes.listing(community, category.id, listingSlug(item)))
              }}
            />
          </li>
        )
      })}
    </ul>
  )
}

/** Minyanim, as Minyanim by time lists them, the time in a tile (board
 *  T); each opens its shul on it. Typed, today's only (board T4): then a
 *  line that searches tomorrow's, or once today's are over, the empty
 *  screen every search has, asking for one still tonight. */
function MinyanRows({ minyanim, schedule, listings, categories, coords, center, typed }: { minyanim: ScreenMinyanim; schedule: MinyanSchedule | null; listings: readonly DirectoryResource[]; categories: readonly CategoryConfig[]; coords: LatLng | null; center: LatLng; typed?: { query: string; onSearch: (query: string) => void } }) {
  const community = useCommunitySlug()
  if (!schedule) return null
  const { slots, day, tomorrow } = minyanim
  const byId = new Map(listings.map((l) => [l.id, l]))
  const from = coords ?? center
  const today = day.date === schedule.week[0]?.date
  const searchTomorrow = tomorrow && typed ? () => typed.onSearch(tomorrow.query) : null
  if (!slots.length && minyanim.none) {
    if (today && typed) {
      return (
        <SearchNothing
          testId="search-screen-minyanim-none"
          query={typed.query.trim()}
          sharePath={routes.ask(community, typed.query.trim())}
          said={minyanim.none}
          askText={askStillToday(typed.query, schedule.nowMinutes)}
          second={tomorrow && searchTomorrow ? { label: tomorrow.label, icon: <Glass className="h-4 w-4 shrink-0" />, onClick: searchTomorrow } : undefined}
        />
      )
    }
    return <p data-testid="search-screen-minyanim-none" className="pt-16 text-center text-[0.9375rem] leading-snug text-muted">{minyanim.none}</p>
  }
  return (
    <>
      <ul data-testid="search-screen-minyanim" className="space-y-1 py-1">
        {slots.map((s, i) => {
          const shul = byId.get(s.shulId ?? '')
          const category = shul && categories.find((c) => c.id === shul.category)
          const page = shul && category ? routes.listing(community, category.id, listingSlug(shul)) : null
          const href = page && s.minyanId ? `${page}?minyan=${encodeURIComponent(tappedMinyanParam(s.minyanId, day.date, s.minutes))}` : page
          const far = shul?.geo ? milesText(haversineMiles(from, shul.geo)) : null
          return (
            <MinyanRow key={`${s.shulId}:${s.tefillah}:${s.minutes}:${i}`} tile slot={s} far={far} kind={shul && category ? listingKind(shul, category) : ''} posting={schedule.posting[s.shulId ?? '']?.[day.date] || { kind: 'regular' }} href={href} minutesAway={today ? s.minutes - schedule.nowMinutes : null} />
          )
        })}
      </ul>
      {tomorrow && searchTomorrow && (
        <button type="button" data-testid="search-screen-minyanim-tomorrow" onClick={searchTomorrow} className="flex min-h-11 cursor-pointer items-center gap-2 text-[0.9375rem] text-ink">
          <Glass className="h-4 w-4 shrink-0 text-slate-500" />
          <span>{tomorrow.label}</span>
          <span className="text-slate-500">({tomorrow.count})</span>
        </button>
      )}
    </>
  )
}

function Glass({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <circle cx="8.5" cy="8.5" r="5.5" />
      <path d="M13 13l4 4" strokeLinecap="round" />
    </svg>
  )
}
