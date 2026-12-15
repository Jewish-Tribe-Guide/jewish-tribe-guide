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
import { minyanFace, rightNowChosen } from '@/lib/phoneHome'
import { usualCheckedAt } from '@/lib/usualChecked'
import { countEvent } from '@/lib/countEvent'
import { useCommunitySlug } from '@/lib/communityContext'
import { minyanimLeftRows, openNearest, ROWS_EACH, type ScreenListing, type ScreenMinyanim, type ScreenRows } from '@/lib/searchScreen'
import { GenericListingCard } from '@/components/resources/GenericListingCard'
import { MinyanRow } from '@/components/resources/MinyanimView'
import { dateText, type DateFacts } from '@/lib/schedules'
import type { MinyanSlot } from '@/lib/upcomingDavening'
import { tappedMinyanParam } from '@/components/resources/TappedMinyan'
import SearchBox from './SearchBox'
import { HOME_LABEL } from './CategoryTiles'
import { PlaceIcon, photoOf, placeHref, usePinnedPlaces } from './PinnedPlaces'
import { useSavedSearches } from '@/lib/savedSearchesContext'
import { useCategories } from '@/lib/useCategories'
import { CategoryGlyph } from '@/lib/categoryIcons'
import { getCategoryColor } from '@/lib/categoryColor'
import RightNow from './RightNow'
import Link from 'next/link'
import CategoryIcon from '@/components/CategoryIcon'
import { minyanimLeft, nextMinyan, nextMinyanHref } from '@/lib/nextMinyan'
import { TEFILLAH_LABELS } from '@/lib/davening'
import { clockTime } from '@/lib/upcomingDavening'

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
  /** A place's row tapped, in place of opening its page: the map shows it
   *  where it is, with today's card (board S8, map). */
  onPickListing?: (item: DirectoryResource, category: CategoryConfig) => void
}

export default function SearchScreen(props: Props) {
  const { query, rows } = props
  const typed = query.trim().length > 0
  // The box takes the focus first (autoFocus), so the dialog keeps it there.
  const dialogRef = useDialogFocus()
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
        <div className="min-w-0 flex-1">
          <SearchBox query={query} onQueryChange={props.onQueryChange} onSubmit={props.onSubmit} placeholder={props.placeholder} look="box" onBand autoFocus />
        </div>
        {!typed && <Saved />}
      </div>
      {props.announcer}
      <div data-testid="search-screen-body" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-10">
        {!typed ? (
          <BeforeTyping {...props} />
        ) : rows === null ? null : props.nothing ? (
          props.nothing
        ) : rows.kind === 'listings' ? (
          <ListingRows rows={rows.rows} coords={props.coords} center={props.center} listings={props.listings ?? []} typed={query} onPick={props.onPickListing} />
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
        const minyanim = minyanimLeftRows(schedule)
        // Today's are over: one row, as home's card has it, opening
        // Minyanim by time on tomorrow (board M5, C; the user, Dec 14:
        // "I agree with the right now idea").
        if (minyanim && !minyanim.slots.length)
          return [
            <MinyanTomorrowRow key={category.id} category={category} categories={categories} schedule={schedule} listings={listings} from={from} timezone={props.timezone} />,
          ]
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

/** Right now at night, once today's minyanim are over: one row for
 *  tomorrow's first tefillah, drawn as a place row is, with the first
 *  minyan's shul's picture (board M5, C; the user, Dec 14: "I agree with
 *  the right now idea"). It opens Minyanim by time on tomorrow, as home's
 *  card does. */
function MinyanTomorrowRow({ category, categories, schedule, listings, from, timezone }: { category: CategoryConfig; categories: readonly CategoryConfig[]; schedule: MinyanSchedule; listings: readonly DirectoryResource[]; from: LatLng; timezone: string }) {
  const community = useCommunitySlug()
  const next = nextMinyan(schedule)
  if (!next) return null
  const left = minyanimLeft(schedule, next.isTomorrow)
  const face = minyanFace(next.shulIds, listings, from)
  const when = [left && `${left.count} tomorrow`, `first ${clockTime(next.minutes)}`].filter(Boolean).join(' · ')
  return (
    <ul className="-mx-4">
      <li>
        <Link href={nextMinyanHref(community, category.id, next, schedule, timezone)} prefetch={false} data-testid="search-screen-minyan-tomorrow" className="flex items-center gap-3 px-4 py-[9px] hover:bg-slate-50">
          <CategoryIcon icon={category.icon} categoryId={category.id} iconImageUrl={face?.photo} shape="square" color={getCategoryColor(categories as Parameters<typeof getCategoryColor>[0], category.id)} className="h-13 w-13 shrink-0 text-xl" />
          <span className="min-w-0 flex-1">
            <span className="block text-[1.0625rem] font-semibold text-slate-900">{left ? TEFILLAH_LABELS[left.tefillah] : next.label}</span>
            <span className="block text-[0.9375rem] text-slate-500">{when}</span>
          </span>
        </Link>
      </li>
    </ul>
  )
}

/** Minyanim, as Minyanim by time lists them; each opens its shul on it. */
function MinyanRows({ minyanim, schedule, listings, categories, coords, center }: { minyanim: ScreenMinyanim; schedule: MinyanSchedule | null; listings: readonly DirectoryResource[]; categories: readonly CategoryConfig[]; coords: LatLng | null; center: LatLng }) {
  const community = useCommunitySlug()
  if (!schedule) return null
  const { slots, day, tomorrow } = minyanim
  const byId = new Map(listings.map((l) => [l.id, l]))
  const shulRows = new Map(schedule.shuls.map((s) => [s.id, s.minyanim]))
  const from = coords ?? center
  if (!slots.length && !tomorrow?.slots.length && minyanim.none) return <p data-testid="search-screen-minyanim-none" className="pt-16 text-center text-[0.9375rem] leading-snug text-muted">{minyanim.none}</p>
  const list = (slots: MinyanSlot[], day: DateFacts, testId: string) => (
    <ul data-testid={testId} className="space-y-1 py-1">
      {slots.map((s, i) => {
        const shul = byId.get(s.shulId ?? '')
        const category = shul && categories.find((c) => c.id === shul.category)
        const page = shul && category ? routes.listing(community, category.id, listingSlug(shul)) : null
        const href = page && s.minyanId ? `${page}?minyan=${encodeURIComponent(tappedMinyanParam(s.minyanId, day.date, s.minutes))}` : page
        const far = shul?.geo ? milesText(haversineMiles(from, shul.geo)) : null
        const checkedAt = shul ? usualCheckedAt(shul, shulRows.get(shul.id)?.find((m) => m.id === s.minyanId)) : undefined
        return (
          <MinyanRow key={`${s.shulId}:${s.tefillah}:${s.minutes}:${i}`} slot={s} far={far} kind={shul && category ? listingKind(shul, category) : ''} posting={schedule.posting[s.shulId ?? '']?.[day.date] || { kind: 'regular' }} checkedAt={checkedAt} href={href} minutesAway={day.date === schedule.week[0]?.date ? s.minutes - schedule.nowMinutes : null} />
        )
      })}
    </ul>
  )
  // Today's left, then tomorrow's under a date line, with no "No more
  // today" between them (board M4, Dec 14).
  return (
    <>
      {slots.length > 0 && list(slots, day, 'search-screen-minyanim')}
      {tomorrow && tomorrow.slots.length > 0 && (
        <>
          <h3 data-testid="search-screen-minyanim-tomorrow" className="mb-1 mt-3 text-[0.9375rem] font-bold text-slate-900">
            Tomorrow · {dateText(tomorrow.day.date)}
            {tomorrow.day.name ? ` · ${tomorrow.day.name}` : ''}
          </h3>
          {list(tomorrow.slots, tomorrow.day, 'search-screen-minyanim-tomorrow-rows')}
        </>
      )}
    </>
  )
}
