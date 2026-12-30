'use client'

import { useEffect, useEffectEvent, useMemo, useRef, useState, ViewTransition } from 'react'
import { track } from '@vercel/analytics'
import { groupCardsIntoSections, resourceCards, useEntryCards } from '@/components/home/sections'
import { cardMatches } from '@/lib/cardSearch'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { nearMiss, type AskResult } from '@/lib/askSearch'
import type { Answer } from '@/lib/askAnswer'
import type { SearchLine } from '@/lib/searchLands'
import SearchLines from '@/components/home/SearchLines'
import { routes } from '@/lib/routes'
import { learnFrom } from '@/lib/askReader'
import { useLearnAfterPause } from '@/lib/useLearnAfterPause'
import LocationControl from '@/components/home/LocationControl'
import { HeaderAddButton } from '@/components/SiteHeader'
import { useLocation } from '@/lib/locationContext'
import HeroHeading from '@/components/home/HeroHeading'
import CategoryTiles from '@/components/home/CategoryTiles'
import RightNow from '@/components/home/RightNow'
import HomeRail from '@/components/home/HomeRail'
import HomeFeed from '@/components/home/HomeFeed'
import { useNow } from '@/lib/useNow'
import HomeTitle from '@/components/home/HomeTitle'
import CampaignBannerCard from '@/components/home/CampaignBannerCard'
import { useLogSearchMiss } from '@/lib/useLogSearchMiss'
import { useHomeSearch } from '@/lib/useHomeSearch'
import { mentionsEruv } from '@/lib/ask'
import { useHydrated } from '@/lib/useHydrated'
import { useCategories } from '@/lib/useCategories'
import { useHomeSections } from '@/lib/useHomeSections'
import { useAllListings } from '@/lib/useAllListings'
import { useIsMobile } from '@/lib/useIsMobile'
import { useNavTransitionProps } from '@/lib/navTransitions'
import { consumeHomeReveal } from '@/lib/homeRevealSignal'
import { useCommunityPlace, useCommunitySlug, useContributions } from '@/lib/communityContext'
import { openSiteAdd } from '@/lib/addHere'
import { countEvent } from '@/lib/countEvent'
import type { NavigateFn } from '@/types'
import type { Flow } from '@/types'
import { useSiteSettings } from '@/lib/useSiteSettings'
import { useCommunityTimezone } from '@/lib/communityContext'
import { TAB_BAR_CLEARANCE } from '@/lib/tabBarClearance'
import SearchAnnouncer from '@/components/SearchAnnouncer'
import { useSheetInAddress } from '@/components/resources/useSheetInAddress'
import { screenCount, typedRows } from '@/lib/searchScreen'

// Only after a search finds nothing; it carries the anti-spam check, which
// the home shouldn't load for everyone (see GenericListingCard).
const SearchScreen = dynamic(() => import('@/components/home/SearchScreen'), { loading: () => null })
const SearchNothing = dynamic(() => import('@/components/home/SearchNothing'), { loading: () => null })
const AskTheGroup = dynamic(() => import('@/components/home/AskTheGroup'), { loading: () => null })

export type LandingProps = {
  onNavigate: NavigateFn
  /** Opens a full-screen guided form (Support / Volunteer). */
  onOpenFlow: (kind: Flow['kind'], preselect?: string[]) => void
  /** The visitor's location (from the header pill) — lets "Places" results show
   *  distance, exactly like the category directory does, and feeds the
   *  Davening Times/Shabbat & Holiday Times cards' own nearest-location calc. */
  coords: { lat: number; lng: number } | null
  /** A shared question (/philly/ask/…, see shareAnswer.ts): asked as soon as
   *  the page is running, as if typed. */
  initialQuery?: string
}

// ── The home screen ───────────────────────────────────────────────────────────
// Desktop and mobile deliberately differ here (see the desktop-redesign notes):
//
//   Desktop — the hero (headline + search over a dimmed photo, see
//   HeroHeading) → the
//   admin-orderable cards (see builtInOrder): Categories & Search (a flat
//   "Browse everything" grid, full weight — every card, always visible, no
//   hover needed), Davening Times, Suggest a Listing, Email Signup (Stay in
//   the Loop), and Jewish Times (Shabbat & Holiday Times) — → footer. The map
//   itself lives at its own full-screen route (the hero's "View Map" button,
//   header nav, or the mobile tab bar), never embedded here — that used to be
//   a sixth card (BUILT_IN_BLOCKS' `'map'` kind); retired, the user's own
//   call. HeaderNav's "Categories" mega-menu (in SiteHeader, on every screen
//   — this page no longer owns any category nav of its own) is a second way
//   to reach a category, on top of the flat grid.
//
//   Mobile — unchanged: hero + search, then the full grouped card grid inline,
//   no map (it has its own tab for that).
//
// Typing filters the grid live against each card's hidden keywords (so "shul"
// surfaces Synagogues). On desktop, where the grid isn't on screen, typing
// reveals it inline as a results list — a search that appeared to do nothing
// would be worse than a slightly longer page.
export default function Landing({ onNavigate, onOpenFlow, coords, initialQuery }: LandingProps) {
  const communitySlug = useCommunitySlug()
  const contributions = useContributions()
  const categories = useCategories()
  const homeSections = useHomeSections()
  const listings = useAllListings()
  // A shared question is asked once the page runs in the browser, not in the
  // server render: its answer can depend on the visitor's clock ("open
  // now"), which a page built ahead of time doesn't know (see useHydrated).
  // Null until the visitor types.
  const [typed, setQuery] = useState<string | null>(null)
  const hydrated = useHydrated()
  const query = typed ?? (hydrated && initialQuery ? initialQuery : '')
  // Once they ask something else, the address stops naming the shared
  // question: a reload or a copied link would otherwise bring it back.
  const changeQuery = (text: string) => {
    setQuery(text)
    if (initialQuery && window.location.pathname !== routes.home(communitySlug)) {
      window.history.replaceState(null, '', routes.home(communitySlug))
    }
  }
  const settings = useSiteSettings()
  const timezone = useCommunityTimezone()
  // The day, for the feed and the rail; null until the page has hydrated.
  const clock = useNow()
  // Right now sits in the rail once there is one (the user, Dec 16: "I want
  // right now on the side"); a narrower computer has no rail, so it stays in
  // the middle. Starts as the wide answer, so the usual screen draws it in
  // place on the first paint.
  const narrow = useIsMobile('(max-width: 1279px)')
  const entryCards = useEntryCards(onOpenFlow)
  const isMobile = useIsMobile()
  const navTransition = useNavTransitionProps()
  const { center } = useCommunityPlace()
  const { controls: location } = useLocation()

  // How many listings sit behind each category, for the browse index's count
  // line. Derived from the listing set this component already holds for its
  // own search rather than a second request — and `useMemo`'d because
  // `listings` is the whole community (several hundred rows) and this runs on
  // every keystroke in the search box otherwise.
  // The Eruv card's count is its page's listings, as any card's (Nov 30).
  const listingCounts = useMemo(() => {
    if (!listings) return null
    const counts: Record<string, number> = {}
    for (const l of listings) counts[l.category] = (counts[l.category] ?? 0) + 1
    return counts
  }, [listings])

  const resources = resourceCards(onNavigate, categories, communitySlug, listingCounts)
  // Order is no longer alphabetical — groupCardsIntoSections (below) sorts these
  // into the admin-configured labeled groups for the grid.
  const allCards = resources ? [...entryCards, ...resources] : null

  const q = query.trim()
  // The results closed with the words still in the box (a tap away, or
  // Escape; HeroHeading): the phone's home comes back as it was.
  const [searchDismissed, setSearchDismissed] = useState(false)
  const searching = !!q && !searchDismissed
  const filtered = q && allCards ? allCards.filter((c) => cardMatches(c, q, categories ?? [])) : allCards

  // The search, read as a question (see askSearch.ts), run once: the places
  // it finds and the answer above them (see askAnswer.ts) both come off this
  // one result. Only computed once the visitor types. Against useMinyanSchedule's
  // clock, not a fresh `new Date()` in render (which Cache Components rejects),
  // so "open now" and the next minyan agree on what now is.
  const { schedule, zmanim, places, ask, linesFor: homeLines } = useHomeSearch(coords, { eruv: !!q && mentionsEruv(q, true) })
  const asked = q && listings && schedule ? ask(q) : null

  // ── Search takes you to the page (Oct 13; see searchLands.ts) ────────────
  // Typing shows where it could go, each line with what you'd find there;
  // Enter goes to the first. Nothing is answered here: the home used to put
  // a sentence, places and categories under the box, out of nowhere, and
  // testers didn't trust it. The search itself is useHomeSearch's, which You
  // asks again for a saved search.
  // The home's own cards the words name that aren't a kind of place with
  // listings (Patient & Family Support, a form): a line that opens them.
  const otherCards = (filtered ?? []).filter((c) => !categories?.some((cat) => cat.id === c.id && cat.kind === 'listing'))
  const linesFor = (text: string, result: AskResult, answer: Answer | null): SearchLine[] =>
    homeLines(text, result, answer, null, categories ? otherCards.map((c) => ({ id: c.id, title: c.title, href: categories.some((cat) => cat.id === c.id) ? c.href : null })) : [])
  // Our own search's lines.
  const ownLines = asked ? linesFor(q, asked.result, asked.answer) : []

  const sharedQuestion = !!initialQuery && q === initialQuery.trim()

  // Nothing as asked: the closest question that does find something, with
  // a word or two left out ("packaged pretzels" → pretzels; see nearMiss),
  // each line saying what was left out.
  const miss = asked && ownLines.length === 0 && listings ? nearMiss(listings, categories ?? [], q, { coords, now: new Date(schedule?.now ?? 0), places }) : null
  const lines = miss
    ? linesFor(miss.kept, miss.result, null).map((line) => ({ ...line, sub: `${line.sub} · nothing for “${miss.dropped}”` }))
    : ownLines

  // Enter (or a "Try asking" tapped): the first line, as shown, at once.
  // Nothing anywhere says so under the box as it's typed, with where to
  // ask: not only on Enter, which most people never press (the user,
  // Oct 27). A question our own search found nothing for is also read by the
  // AI in the background, on Enter or once the typing stops, for the admin's
  // Read questions tab, where its words can be taught to the search
  // (learnFrom, useLearnAfterPause). The page never waits
  // for it or shows it (the user, Oct 27: "feels weird to search, get an
  // answer, then see reading question, then get a different answer").
  const router = useRouter()
  const goTo = (line: SearchLine, text: string) => {
    track('search_landed', { kind: line.kind, query: text })
    if (line.listing) {
      track('listing_opened', { listing: line.listing.name, category: line.listing.category, source: 'search' })
      countEvent(communitySlug, 'listing_view', line.listing.id)
    } else if (line.categoryId) {
      track('category_opened', { category: line.categoryId, source: 'search' })
    }
    if (line.href) return router.push(line.href)
    if (line.kind === 'add') return openSiteAdd(undefined, line.addTo)
    allCards?.find((c) => c.id === line.cardId)?.go()
  }
  const readInBackground = () => {
    if (q && listings && schedule && ownLines.length === 0) learnFrom(q, communitySlug)
  }
  const submit = () => {
    if (!q || !listings || !schedule) return
    readInBackground()
    if (lines[0]) goTo(lines[0], q)
  }
  // A shared question (/philly/ask/…) goes where Enter would, once the page
  // can work out where; the address is replaced, so Back doesn't return to
  // a page that leaves again.
  const sharedLanded = useRef(false)
  const canPlace = !!asked
  const landShared = useEffectEvent(() => {
    const first = lines[0]
    if (first?.href) router.replace(first.href)
    else if (first) goTo(first, q)
  })
  useEffect(() => {
    // Once, when the shared question can first be placed.
    if (sharedLanded.current || !sharedQuestion || !canPlace) return
    sharedLanded.current = true
    landShared()
  }, [sharedQuestion, canPlace])

  const foundNothing = !!asked && lines.length === 0
  // Add what was searched for, as a category page's card has (board R2):
  // the site's own Add, already searching, asks what kind of place.
  const askGroup = foundNothing ? { sharePath: routes.ask(communitySlug, q), onAdd: contributions.add ? () => openSiteAdd(q) : undefined } : null
  // AskTheGroup says "Nothing in the guide for …" itself.
  // The computer's dropdown floats over the hero photo: the same white
  // panel as its lines (SearchLines).
  const nothingNode = askGroup && (
    <div data-testid="search-nothing" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_4px_10px_rgba(15,23,42,0.06),0_20px_40px_rgba(15,23,42,0.12)]">
      <AskTheGroup query={q} {...askGroup} />
    </div>
  )
  const linesNode = q && !foundNothing && <SearchLines lines={lines} categories={categories} onPick={(line) => goTo(line, q)} />

  // Capture searches that come up empty — the most actionable signal for what
  // content to add next. Only counts once data has loaded, so a slow load never
  // looks like a "miss".
  useLogSearchMiss({
    query,
    hasResults: lines.length > 0,
    ready: allCards !== null && listings !== null,
    source: 'Home',
  })
  // And read in the background once the typing stops, as Enter does. Not a
  // shared question, which nobody here asked.
  useLearnAfterPause({ query: q, foundNothing: !!asked && ownLines.length === 0, ready: !sharedQuestion, community: communitySlug })


  // The phone's home under the search (the user, Oct 17): Right now (what's
  // open, or Shabbos), then every category as a tile, most places first
  // (CategoryTiles). Right now in the admin's order. While something is typed, where it could go shows under the box
  // (HeroHeading's searchPanel): Right now steps aside and the tiles dim.
  // Then any category without a card of its own id (the Eruv page's card
  // has its page's), so the candles card still finds the eruv.
  const cardOrder = allCards ? groupCardsIntoSections(allCards, homeSections ?? []).flatMap((s) => s.cards.map((c) => c.id)) : []
  const orderedCategories = [...(categories ?? [])].sort((a, b) => rank(cardOrder, a.id) - rank(cardOrder, b.id))
  // A place opened from the home's answers (Right now).
  const openListing = (item: { id: string; name: string; category: string }) => {
    track('listing_opened', { listing: item.name, category: item.category, source: 'today' })
    countEvent(communitySlug, 'listing_view', item.id)
    onNavigate('patient', 'find', { findView: item.category, findItemId: item.id })
  }
  // On a phone, search takes the screen (boards S4–S7), in the address
  // (?sheet=search), so Back closes it. Closed, the box is empty again.
  const { open: searchOpen, setOpen: setSearchOpen } = useSheetInAddress('search')
  const wasOpen = useRef(searchOpen)
  // Where home's box was when tapped, for the screen's box to glide from;
  // none on a reload. Spent once the glide has run: back to the search from
  // a place, or Forward to it, it's simply there, as WhatsApp's is (the
  // user, Dec 15). It glided again on the way back.
  const [openFrom, setOpenFrom] = useState<DOMRect | null>(null)
  useEffect(() => {
    if (wasOpen.current && !searchOpen) setQuery('')
    wasOpen.current = searchOpen
  }, [searchOpen])
  const screenRows =
    searchOpen && q && listings && asked && !foundNothing
      ? typedRows(lines, miss ? miss.result : asked.result, { listings, categories: categories ?? [], schedule, text: miss ? miss.kept : q, from: coords ?? center })
      : null
  const screenNothing = searchOpen && askGroup ? <SearchNothing query={q} sharePath={askGroup.sharePath} onAdd={askGroup.onAdd} /> : null
  const mobileResultsNode = (
    <>
      {!searching && (
        <RightNow
          listings={listings}
          categories={orderedCategories}
          communitySlug={communitySlug}
          timezone={timezone}
          schedule={schedule}
          zmanim={zmanim.data}
          zmanimLoading={zmanim.status === 'loading'}
          from={coords ?? center}
          items={settings.beforeCandleItems}
          onOpenListing={openListing}
          choice={settings.rightNowCategories}
        />
      )}
      <div data-testid="home-browse-list" className={searching ? 'opacity-40 transition-opacity' : 'transition-opacity'}>
        <CategoryTiles communitySlug={communitySlug} listings={listings} />
      </div>
    </>
  )

  // Tapping the tab bar's Home button, or the header logo, while already on
  // home doesn't remount this component — see goHome's own note — so it fires
  // this event instead to get the same "back to a clean home" result by hand:
  // clear whatever was typed and jump back to the top, the way a fresh mount
  // would if the URL had actually changed.
  useEffect(() => {
    function onGoHome() {
      setQuery('')
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    document.addEventListener('jpc:go-home', onGoHome)
    return () => document.removeEventListener('jpc:go-home', onGoHome)
  }, [])

  // The mobile back arrow's own directional reveal — SUPPOSED to come from
  // the ViewTransition below, but never does, because Next keeps this exact
  // component instance alive across that navigation instead of remounting
  // it, and ::view-transition-new only ever gets created opposite a real
  // unmount/mount pair (confirmed live via document.getAnimations() during
  // an actual nav-back — see `.reveal-slide-back`'s own doc in globals.css).
  // A plain CSS class stands in for it here instead.
  //
  // Watched via IntersectionObserver, not a React effect re-running or the
  // jpc:go-home listener above — confirmed live (an instrumented counter in
  // this exact effect) that NEITHER fires again on this reveal: Next hides
  // this whole screen behind the category page by some means invisible to
  // React (no re-render, no effect teardown/rerun, same effect instance the
  // entire time), so there's no React lifecycle hook for "just became
  // visible again" to attach to at all. IntersectionObserver reports real
  // layout/paint visibility straight from the browser, independent of
  // whether React ever re-renders — reliable exactly where the effect-based
  // attempts weren't. Gated on consumeHomeReveal() so an ordinary
  // scroll-driven intersection change (this element merely leaving and
  // re-entering the viewport) doesn't also trigger it — only a real
  // back-navigation ever sets that flag.
  //
  // An earlier version also skipped the observer's very first-ever
  // callback, on the theory that it always just reports pre-existing state
  // rather than a real transition. Confirmed live (an instrumented
  // callback wrapper against a real deployment) that this assumption is
  // false: this effect's own observer gets created around the FORWARD
  // navigation into a category (this element is already hidden by then,
  // not at true first mount as local testing had suggested), and the
  // browser coalesced the hide-then-reveal into a single callback — the
  // observer's first-ever invocation WAS the real "became visible again"
  // event, with no earlier "became hidden" callback to have been the
  // "harmless baseline" the skip was written for. Skipping it ate the
  // only signal that ever arrived. consumeHomeReveal() is already the
  // correct, sufficient gate on its own — a stray true baseline callback
  // only produces a false positive here if a real back-navigation also
  // happened to be pending at that exact instant, which is what the flag
  // means in the first place.
  const [backReveal, setBackReveal] = useState(false)
  const mainRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = mainRef.current
    if (!el || !isMobile) return
    const io = new IntersectionObserver(([entry]) => {
      if (entry!.isIntersecting && consumeHomeReveal()) setBackReveal(true)
    })
    io.observe(el)
    return () => io.disconnect()
  }, [isMobile])

  // The computer's Right now, in the rail or (narrower) the middle.
  const rightNow = (
    <RightNow
      listings={listings}
      categories={orderedCategories}
      communitySlug={communitySlug}
      timezone={timezone}
      schedule={schedule}
      zmanim={zmanim.data}
      zmanimLoading={zmanim.status === 'loading'}
      from={coords ?? center}
      items={settings.beforeCandleItems}
      onOpenListing={openListing}
      choice={settings.rightNowCategories}
    />
  )

  return (
    <>
      {/* TAB_BAR_CLEARANCE clears mobile's fixed bottom tab bar so the last card isn't
          hidden behind it — desktop has no such bar, so that padding just
          stacked on top of the footer's own mt-16/border-t below, leaving a
          much bigger gap after the last section than the footer intended. */}
      {/* ViewTransition: reacts only to a real navigation carrying a tagged
          transitionType ('nav-back', from a category's own back arrow — see
          SlugScreen/useSiteNavigation) — a no-op on desktop and on every
          other way of landing here (tab bar, logo, a fresh visit). See
          useNavTransitionProps' own doc. */}
      <ViewTransition {...navTransition}>
      <main
        ref={mainRef}
        // The computer home has no header (globals.css; board D4).
        data-home-desktop=""
        // Sticks at reveal-slide-back permanently once a real back-nav
        // triggers it — deliberately never reset back to
        // animate-[fadeIn_180ms_ease-out] afterward. Swapping the class
        // back would change the animation-name property, which restarts
        // WHATEVER animation is newly named regardless of which one it
        // is — confirmed live (a real device) as the cause of a visible
        // flash/reload-looking stutter right after the slide finished:
        // fadeIn's own "from" state is opacity 0, so reapplying it on
        // already-fully-visible content briefly faded it back out and in
        // again. Leaving the class alone avoids that class-change
        // entirely. A later reveal (another back-navigation) still
        // replays the slide correctly with no JS involved: Next hides
        // this screen via display:none (see this effect's own doc), and
        // toggling display:none → visible restarts CSS animations on an
        // element on its own, same mechanism that made the plain fadeIn
        // replay before any of this existed — the className never has to
        // change for that part to keep working.
        className={`max-w-6xl mx-auto px-4 sm:px-6 ${TAB_BAR_CLEARANCE} desktop:mx-0 desktop:flex desktop:max-w-none desktop:items-start desktop:gap-8 desktop:px-0 desktop:pb-0 ${backReveal ? 'reveal-slide-back' : 'animate-[fadeIn_180ms_ease-out]'}`}
      >
        {/* Board T6 (Dec 16): on a computer, a middle column between lines,
            Twitter's, and the rail beside it once the window has room for
            both (1280px, as Twitter drops its own). A phone ignores the
            wrapper. */}
        <div className="desktop:min-h-dvh desktop:min-w-0 desktop:max-w-[640px] desktop:flex-1 desktop:border-r desktop:border-slate-200 desktop:px-5 desktop:pb-16">
        {/* ── Heading + filter ───────────────────────────────────────────────── */}
        <HeroHeading
          settings={settings}
          query={query}
          onQueryChange={changeQuery}
          onSearchSubmit={submit}
          searchPanel={linesNode || nothingNode || null}
          searchDismissed={searchDismissed}
          onSearchDismissedChange={setSearchDismissed}
          greeting={<HomeTitle name={settings.name} communitySlug={communitySlug} listings={listings} categories={categories} />}
          actions={
            <>
              <LocationControl controls={location} />
              {contributions.add && <HeaderAddButton testId="home-tell-us" />}
            </>
          }
          actionsClassName="min-[1280px]:hidden"
          onPhoneOpen={(box) => {
            // Closing gives the focus back to the home box (useDialogFocus):
            // this render still has the screen open, so that focus is the
            // screen closing, not a tap. The box lets it go, as the Map's
            // does, or it sat white and ringed with the keyboard up, as if
            // still searching (the user, Dec 15: "when you go back you're
            // still on search").
            if (wasOpen.current) {
              if (!searchOpen) box.blur()
              return
            }
            setOpenFrom(box.getBoundingClientRect())
            setSearchOpen(true)
          }}
        />
        {searchOpen && (
          <SearchScreen
            from={openFrom}
            onGlided={() => setOpenFrom(null)}
            query={query}
            onQueryChange={changeQuery}
            // No onSubmit: its search key puts the keyboard away (board T3),
            // the search still read in the background.
            onSearchKey={readInBackground}
            onClose={() => setSearchOpen(false)}
            placeholder={settings.searchPlaceholder}
            listings={listings}
            categories={orderedCategories}
            schedule={schedule}
            zmanim={zmanim.data}
            zmanimLoading={zmanim.status === 'loading'}
            timezone={timezone}
            coords={coords}
            center={center}
            choice={settings.rightNowCategories}
            beforeCandleItems={settings.beforeCandleItems}
            onOpenListing={openListing}
            rows={screenRows ?? (q && listings && asked ? { kind: 'lines' } : null)}
            lines={linesNode}
            nothing={screenNothing}
            announcer={<SearchAnnouncer query={q} count={searching && asked ? (screenRows ? screenCount(screenRows, lines.length) : lines.length) : null} />}
          />
        )}
        {/* What the lines under the box found, for a screen reader. */}
        {!searchOpen && <SearchAnnouncer query={q} count={searching && asked ? lines.length : null} />}

        {/* ── Seasonal campaign banner ─────────────────────────────────────────
                Renders nothing outside its own admin-set date range (see the
                component's own doc). Common to both layouts — sits above the
                desktop card stack below AND the mobile `desktop:hidden` grid
                further down — so one element here, no isMobile branch, is a
                banner "near the top" on both. Not part of builtInOrder/
                cardKindContent: it isn't admin-orderable among those cards,
                just a plain "is one active" check, same shape as
                zmanimCategory above.

                Hidden on mobile while actively searching (`isMobile && q`):
                mobile has no HeroSearchDropdown of its own — typing re-filters
                the grouped grid further down the page in place, with this
                banner sitting in normal flow between the box and that grid.
                Desktop never has this problem (HeroSearchDropdown opens right
                under its own search box and overlays this banner visually,
                same as it overlays everything else below it), so it's left
                showing there regardless of `q`. Reappears the instant the
                search is cleared — not a "no promotions during search" rule,
                just removing the one thing putting distance between the box
                and its own answer. ─────────────────────────────────────── */}
        {!(isMobile && q) && (
          <div className="mt-8 empty:hidden">
            <CampaignBannerCard />
          </div>
        )}

        {/* ── The computer home (board D4, Dec 16): Right now and nothing
                else. The categories are in the side column (SideColumn), the
                map is a link there, and the cards that stood here (the
                category tiles, davening times, the map card, Suggest, Stay
                in the loop, Jewish times) went with board D, so the admin's
                home cards draw nothing on a computer. Hidden by CSS too: until the page has measured the
                screen (isMobile starts false) a phone renders it
                (e2e/first-paint.spec.ts). ─────────────────────────────── */}
        {!isMobile && (
          <div data-spot="right-now cards card-rightNow" className="hidden desktop:mt-10 desktop:block">
            {narrow && rightNow}
            <HomeFeed listings={listings} categories={orderedCategories} communitySlug={communitySlug} timezone={timezone} now={clock} from={coords ?? center} schedule={schedule} choice={settings.rightNowCategories} />
          </div>
        )}

        {/* ── The grid (mobile) — grouped into labeled sections; a search
                narrows each section's cards and hides any section left
                empty. Desktop's own copy of this same content (styled
                differently — see desktopResultsNode's own doc) lives inside
                the "Browse everything" card above instead. Plain CSS
                `desktop:hidden`, not an isMobile branch: mobile needs this
                correct on the very first paint, with no prior interaction,
                which only a CSS
                media query (not a value React doesn't know for certain
                until after hydration) can guarantee. ─────────────────────── */}
        <section className="mt-5 space-y-5 desktop:hidden">{mobileResultsNode}</section>
        </div>
        {/* The rail (board T6): Set location and Tell us, Coming up, Your
            places. Sticky, as Twitter's is. */}
        {!isMobile && (
          <div className="sticky top-0 hidden w-[350px] shrink-0 pt-[34px] min-[1280px]:block">
            <HomeRail
              rightNow={narrow ? null : rightNow}
              actions={
                <>
                  <LocationControl controls={location} />
                  {contributions.add && <HeaderAddButton testId="home-tell-us" />}
                </>
              }
              zmanim={zmanim.data}
              categories={orderedCategories}
              communitySlug={communitySlug}
              timezone={timezone}
              now={clock}
              from={coords ?? center}
            />
          </div>
        )}
      </main>
      </ViewTransition>
    </>
  )
}

/** Where `id` sits in the home's card order; last when it has no card. */
function rank(order: readonly (string | undefined)[], id: string): number {
  const i = order.indexOf(id)
  return i === -1 ? order.length : i
}
