'use client'

import { useCommunityPlace } from '@/lib/communityContext'
import ResourceLoader from '@/components/resources/ResourceLoader'
import ZmanimCard from '@/components/ZmanimCard'
import { pickedTime } from '@/components/ZmanimBody'
import UpButton from '@/components/UpButton'
import type { DirectoryResource, DirectoryAnchor } from '@/types'
import { useCategories } from '@/lib/useCategories'
import { bandImageFor, holdsListings } from '@/lib/categories'
import { getCategoryColor } from '@/lib/categoryColor'
import type { OpenHow, ParamsOpts } from '@/components/resources/GenericDirectory'

export type FindResourcesProps = {
  /** Which resource view is open — a category id, or one of the curated pages
   *  ('eruv', 'zmanim'). This is the URL's slug segment, resolved
   *  and validated by the route before this renders.
   *
   *  It used to be state seeded from history.state and kept in sync by this
   *  component's own popstate listener, running alongside a second one in
   *  page.tsx. Both are gone: the URL says which view is open, so there is
   *  nothing left to keep in sync. */
  view: string
  /** The open category's approved listings, loaded by the route.
   *  `null` means the read failed — not an empty category. */
  listings: DirectoryResource[] | null
  anchor: DirectoryAnchor
  /** The place that is open, which the address says (SlugScreen reads it
   *  from the route): null on the category's own address. */
  openItemId?: string | null
  /** Opens a place, by going to its address; and closes the open one, back
   *  to the list. */
  onOpenItem?: (item: DirectoryResource, how: OpenHow) => void
  placeHref?: (item: DirectoryResource) => string
  onCloseItem?: () => void
  /** Up from any resource view — always home. Both mobile and desktop have a
   *  real, complete category index on the home screen (mobile's own grid;
   *  desktop's "Browse everything" — see Landing.tsx), so there's no longer
   *  a separate "All resources" destination to distinguish from home. */
  onUp: () => void
  // ── Query-string state, read by the caller (see FindResourcesConnected) ────
  // Reading it here directly via useSearchParams() used to force this
  // component's entire render — the whole directory, not just these few
  // refinements — behind a Suspense boundary that never resolves in the
  // static HTML a crawler or a no-JS visitor gets (see useSearchParams'
  // own "Prerendering" docs: it defers everything from the nearest Suspense
  // boundary down, not just the part that reads it). Taking these as props
  // instead means a caller with no query string at all (by far the common
  // case — a plain /community/category visit) can render this component with
  // no dynamic-API call anywhere in its tree, so it prerenders for real.
  // FindResourcesConnected supplies the live values once hydrated; the
  // Suspense fallback around it is this same component called with none of
  // these set, which is exactly the plain-URL render already needed.
  /** `?match=` — the search that found the open place, for its listing
   *  to mark what matched. */
  searchMatch?: string | null
  /** `?q=` */
  searchQuery?: string | null
  /** `?openNow=1` */
  searchOpenNow?: string | null
  /** Every raw query param, for the category's own `?f_<key>=`/`?sel_<key>=`
   *  boolean/select field filters — see GenericDirectory's own doc on
   *  `initialFilters`, which this becomes. A plain object (not the
   *  `URLSearchParams` FindResourcesConnected itself reads) so this file
   *  doesn't need `next/navigation` just to describe its own props. */
  searchFilters?: Record<string, string> | null
  /** `?form=` */
  searchForm?: string | null
  /** `?davening=` — "1" opens "All davening times" on arrival. See
   *  GenericDirectory's own doc on `openMinyanimView`, which this becomes. */
  searchDavening?: string | null
  /** `?day=` — the day the Minyanim view opens on. See
   *  GenericDirectory's own doc on `initialDaveningDay`, which this becomes. */
  searchDaveningDay?: string | null
  searchDaveningTime?: string | null
  /** Pushes a change to these query params, keeping the path — a no-op
   *  default is safe: nothing in the fallback render (no query string yet)
   *  can be interacted with before hydration swaps in the real, connected
   *  version that supplies a real one. `opts.replace` swaps `router.push`
   *  for `router.replace` — used by the directory's own search/"Open now"
   *  sync so every keystroke or toggle flip doesn't become its own history
   *  entry, unlike the item/form navigations below that deliberately push. */
  onParamsChange?: (changes: Record<string, string | null>, opts?: ParamsOpts) => void
}

// A single resource detail view, opened by tapping a card on the home grid:
// a category's listings (with add/edit), or a curated page (Eruv, Zmanim),
// or the "suggest a category" form.
export default function FindResources({
  view,
  listings,
  anchor,
  openItemId = null,
  onOpenItem,
  placeHref,
  onCloseItem,
  onUp,
  searchMatch = null,
  searchQuery = null,
  searchOpenNow = null,
  searchFilters = null,
  searchForm = null,
  searchDavening = null,
  searchDaveningDay = null,
  searchDaveningTime = null,
  onParamsChange = () => {},
}: FindResourcesProps) {
  // Zmanim is a city-wide resource. It anchors on the visitor's typed address
  // when set, otherwise on the community's configured center + label — so it
  // works for any community.
  const { center, region } = useCommunityPlace()
  const zmanimCoords = anchor.coords ?? center
  const locationLabel = anchor.label || region

  const categories = useCategories()
  // ── Sub-view state, read from the query string ─────────────────────────────
  // These were four useStates seeded from history.state and reset by the
  // popstate handler above. As query params they survive a reload, make each
  // sub-view a real shareable link, and get browser back/forward for free.
  // Supplied by FindResourcesConnected (see searchMatch etc.'s own doc above),
  // not read directly here.
  //
  //   ?q=<text>       pre-fill the category's search box
  //   ?form=create    the page's Tell us box, on "Add to <page>"
  //   ?davening=1     the Minyanim view, in place of the list
  //   ?day=<key>      the day it opens on
  const initialSearch = searchQuery
  const initialOpenNow = searchOpenNow === '1'
  const openMinyanimView = searchDavening === '1'
  const initialDaveningDay = searchDaveningDay ?? undefined
  const initialDaveningTime = searchDaveningTime ?? undefined

  const setParams = onParamsChange

  // `?form=create` is a link's way of asking for Add (search's answer to
  // "how do I add a restaurant", the admin's Reports, old bookmarks). It
  // opens the page's Tell us box on "Add to <page>", as the page's own Add
  // does, and leaves the address once it has.
  //
  // `?form=edit` and `?form=report`, a link's way of asking to edit a place,
  // never get here: the proxy sends them on to the place's own editor
  // (`?editing=<place>~listing`, editLink.ts), the one editor a place has.
  // Until Dec 30 they opened a second one here, a half sheet on a phone and
  // a dialog on a computer, over the place.
  const addAsked = searchForm === 'create'

  // ── Special (non-category) detail views ─────────────────────────────────────
  if (view === 'zmanim') {
    // Pass raw coords (the visitor's address, or the community's center) so the
    // API computes zmanim directly — no hospital lookup.
    const zmanim = categories?.find((c) => c.kind === 'zmanim')
    return (
      <ZmanimCard
        key={locationLabel}
        coords={zmanimCoords}
        locationLabel={locationLabel}
        onUp={onUp}
        title={zmanim?.pluralLabel}
        icon={zmanim?.icon}
        color={zmanim ? getCategoryColor(categories, zmanim.id) : undefined}
        bandImageUrl={zmanim ? bandImageFor(zmanim) : undefined}
        picked={pickedTime(searchFilters?.time)}
      />
    )
  }
  // ── Database-backed categories (with add / edit) ───────────────────
  const category = view ? categories?.find((c) => c.id === view && holdsListings(c)) : undefined
  if (category) {
    return (
        <ResourceLoader
          key={category.id + (openMinyanimView ? `-davening${initialDaveningDay ?? ''}${initialDaveningTime ?? ''}` : '')}
          category={category}
          items={listings}
          anchor={anchor}
          openItemId={openItemId}
          onOpenItem={onOpenItem}
          placeHref={placeHref}
          onCloseItem={onCloseItem}
          reopenMatch={searchMatch}
          initialSearch={initialSearch ?? undefined}
          initialOpenNow={initialOpenNow}
          initialFilters={searchFilters}
          openMinyanimView={openMinyanimView}
          initialDaveningDay={initialDaveningDay}
          initialDaveningTime={initialDaveningTime}
          onUp={onUp}
          upLabel="Home"
          addAsked={addAsked}
          onAddTaken={() => setParams({ form: null }, { replace: true, router: true })}
          onParamsChange={setParams}
        />
    )
  }

  // A category-id view whose data hasn't loaded yet.
  if (view && categories === null) {
    return (
      <div>
        <UpButton label="Home" onClick={onUp} />
        <p className="text-muted text-sm">Loading…</p>
      </div>
    )
  }

  // Unknown / empty view — nothing to show; offer a way back to the grid.
  return (
    <div>
      <UpButton label="Home" onClick={onUp} />
      <p className="text-muted text-sm">This resource isn’t available. Head back to browse everything.</p>
    </div>
  )
}
