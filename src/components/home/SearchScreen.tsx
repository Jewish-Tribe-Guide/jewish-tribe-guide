'use client'

import { useRouter } from 'next/navigation'
import type { ReactNode } from 'react'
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
import { usualCheckedAt } from '@/lib/usualChecked'
import { countEvent } from '@/lib/countEvent'
import { useCommunitySlug } from '@/lib/communityContext'
import { minyanimLeftRows, openNearest, ROWS_EACH, type ScreenListing, type ScreenMinyanim, type ScreenRows } from '@/lib/searchScreen'
import { GenericListingCard } from '@/components/resources/GenericListingCard'
import { MinyanRow } from '@/components/resources/MinyanimView'
import { tappedMinyanParam } from '@/components/resources/TappedMinyan'
import SearchBox from './SearchBox'
import { CategoryTile, HOME_LABEL, mostListedFirst } from './CategoryTiles'
import { useBrowseCards } from './BrowseAll'
import RightNow from './RightNow'

// ── Search, on a phone, takes the screen (boards S4–S7, Dec 14) ─────────────
// As WhatsApp's: tapping home's search box opens a screen of its own, in the
// address (?sheet=search), so Back closes it. A back chevron and the box on
// a grey band at the top.
//
// Before anything is typed: the categories in one row that slides, then
// Right now's rows in Right now's order (the user: "it's just something to
// show while someone is deciding what to search"). On Friday and Shabbos,
// Right now itself, as the home shows it.
//
// Typed: the tiles go, and the rows of the page the search goes to start
// right under the box, drawn as that page draws them. No answer card (the
// user: "The results below are the answer"). Nothing found: the guide says
// so in the middle of the screen, with the way to ask and the way to add.

type Props = {
  query: string
  onQueryChange: (query: string) => void
  onSubmit: () => void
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
}

export default function SearchScreen(props: Props) {
  const { query, rows } = props
  const typed = query.trim().length > 0
  // The box takes the focus first (autoFocus), so the dialog keeps it there.
  const dialogRef = useDialogFocus()
  // On the page's body: the home's <main> animates in, and a fixed screen
  // inside a transformed box is placed in that box, under the header.
  return createPortal(
    <div ref={dialogRef} data-testid="search-screen" role="dialog" aria-modal="true" aria-label="Search" className="fixed inset-0 z-50 flex flex-col bg-surface desktop:hidden">
      <div data-testid="search-screen-band" className="flex bg-[#f6f6f7] dark:bg-[#1f1f1f] shrink-0 items-center gap-2 pb-2.5 pl-2 pr-4 pt-[max(0.625rem,env(safe-area-inset-top))]">
        <button type="button" onClick={props.onClose} aria-label="Back" data-testid="search-screen-back" className="flex h-11 w-9 shrink-0 cursor-pointer items-center justify-center text-ink">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <div className="min-w-0 flex-1">
          <SearchBox query={query} onQueryChange={props.onQueryChange} onSubmit={props.onSubmit} placeholder={props.placeholder} look="box" onBand autoFocus />
        </div>
      </div>
      {props.announcer}
      <div data-testid="search-screen-body" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-10">
        {!typed ? (
          <BeforeTyping {...props} />
        ) : rows === null ? null : props.nothing ? (
          props.nothing
        ) : rows.kind === 'listings' ? (
          <ListingRows rows={rows.rows} coords={props.coords} center={props.center} listings={props.listings ?? []} />
        ) : rows.kind === 'minyanim' ? (
          <MinyanRows minyanim={rows.minyanim} schedule={props.schedule} listings={props.listings ?? []} categories={props.categories} coords={props.coords} center={props.center} />
        ) : (
          <div className="pt-3">{props.lines}</div>
        )}
      </div>
    </div>,
    document.body,
  )
}

/** Before anything is typed: the categories, then Right now's rows. */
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
        const minyanim = minyanimLeftRows(schedule)
        return minyanim ? [<MinyanRows key={category.id} minyanim={minyanim} schedule={schedule} listings={listings} categories={categories} coords={props.coords} center={props.center} />] : []
      }
      if (pick.answer === 'eruv') {
        const eruvim = listings.filter((l) => l.category === category.id).slice(0, ROWS_EACH)
        return eruvim.length ? [<ListingRows key={category.id} rows={eruvim.map((item) => ({ item, category }))} coords={props.coords} center={props.center} listings={listings} />] : []
      }
      const open = openNearest(category, listings, now, from)
      return open.length ? [<ListingRows key={category.id} rows={open.map((item) => ({ item, category }))} coords={props.coords} center={props.center} listings={listings} />] : []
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
  return (
    <>
      <TileRow listings={listings} />
      <div className="mt-5">{rightNow}</div>
    </>
  )
}

/** Home's categories, one row that slides (board S4). */
function TileRow({ listings }: { listings: readonly DirectoryResource[] | null }) {
  const community = useCommunitySlug()
  const { sections, counts } = useBrowseCards(community, listings)
  if (sections === null) return <div aria-hidden="true" className="mt-3 h-[84px]" />
  const cards = mostListedFirst(sections.flatMap((s) => s.cards), counts)
  return (
    <ul data-testid="search-screen-tiles" aria-label="Categories" className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-3 [scrollbar-width:none]">
      {cards.map((card) => (
        <li key={card.id ?? card.title} className="w-[80px] shrink-0">
          <CategoryTile card={card} />
        </li>
      ))}
    </ul>
  )
}

/** Listings, drawn as a category page's rows: its picture, its name and how
 *  far, then whether it's open and what it is. A tap opens its page. */
function ListingRows({ rows, coords, center, listings }: { rows: readonly ScreenListing[]; coords: LatLng | null; center: LatLng; listings: readonly DirectoryResource[] }) {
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
              upvotes={false}
              count={0}
              onVote={() => {}}
              onExpandedChange={(open) => {
                if (!open) return
                track('listing_opened', { listing: item.name, category: category.id, source: 'search' })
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

/** Minyanim, as Minyanim by time lists them; each opens its shul on it. */
function MinyanRows({ minyanim, schedule, listings, categories, coords, center }: { minyanim: ScreenMinyanim; schedule: MinyanSchedule | null; listings: readonly DirectoryResource[]; categories: readonly CategoryConfig[]; coords: LatLng | null; center: LatLng }) {
  const community = useCommunitySlug()
  if (!schedule) return null
  const { slots, day } = minyanim
  const byId = new Map(listings.map((l) => [l.id, l]))
  const shulRows = new Map(schedule.shuls.map((s) => [s.id, s.minyanim]))
  const from = coords ?? center
  if (!slots.length && minyanim.none) return <p data-testid="search-screen-minyanim-none" className="pt-16 text-center text-[0.9375rem] leading-snug text-muted">{minyanim.none}</p>
  return (
    <ul data-testid="search-screen-minyanim" className="space-y-1 py-1">
      {slots.map((s, i) => {
        const shul = byId.get(s.shulId ?? '')
        const category = shul && categories.find((c) => c.id === shul.category)
        const page = shul && category ? routes.listing(community, category.id, listingSlug(shul)) : null
        const href = page && s.minyanId ? `${page}?minyan=${encodeURIComponent(tappedMinyanParam(s.minyanId, day.date, s.minutes))}` : page
        const far = shul?.geo ? milesText(haversineMiles(from, shul.geo)) : null
        const checkedAt = shul ? usualCheckedAt(shul, shulRows.get(shul.id)?.find((m) => m.id === s.minyanId)) : undefined
        return (
          <MinyanRow key={`${s.shulId}:${s.tefillah}:${s.minutes}:${i}`} slot={s} far={far} kind={shul && category ? listingKind(shul, category) : ''} posting={schedule.posting[s.shulId ?? '']?.[day.date] || { kind: 'regular' }} checkedAt={checkedAt} href={href} />
        )
      })}
    </ul>
  )
}
