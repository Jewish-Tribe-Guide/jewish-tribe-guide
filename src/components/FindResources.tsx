'use client'

import { useCommunityPlace } from '@/lib/communityContext'
import { useRef, useState } from 'react'
import ResourceLoader from '@/components/resources/ResourceLoader'
import dynamic from 'next/dynamic'
import type { EditorStep } from '@/components/resources/ListingEditor'
import ActionDialog from '@/components/resources/ActionDialog'
import Sheet from '@/components/SheetWhenOpened'
import ZmanimCard from '@/components/ZmanimCard'
import { pickedTime } from '@/components/ZmanimBody'
import UpButton from '@/components/UpButton'
import TurnstileWidget, { type TurnstileHandle } from '@/components/TurnstileWidget'
import type { DirectoryResource, DirectoryAnchor } from '@/types'
import { useCategories } from '@/lib/useCategories'
import { resolveCapabilities, bandImageFor, holdsListings } from '@/lib/categories'
import { getCategoryColor } from '@/lib/categoryColor'
import { useIsMobile } from '@/lib/useIsMobile'
import type { OpenHow, ParamsOpts } from '@/components/resources/GenericDirectory'

// Loaded when Edit is opened, not with the page: it was ~55 KB of every
// category page's first download (Nov 22), for a screen few visitors open.
const ListingEditor = dynamic(() => import('@/components/resources/ListingEditor'), { loading: () => null })

// A pending edit of a listing within the current category. Adding one is
// the page's Tell us box (GenericDirectory), `?form=create` included.
type ListingAction = { mode: 'edit'; listing: DirectoryResource }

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

  // Gates Add/Edit's presentation below — a bottom sheet layered over
  // the still-mounted directory on mobile, a centered dialog over it on
  // desktop (see Sheet's and ActionDialog's own docs).
  const isMobile = useIsMobile()
  const categories = useCategories()

  // Started when an Add/Edit form first opens (see `turnstileWanted` below),
  // not when the category page loads. It used to start on load, on the theory
  // that the challenge takes a few seconds and would be solved before Submit —
  // but that meant every visitor to every category page, including the great
  // majority who only browse, loaded Cloudflare's script and ran a challenge
  // (a third-party script plus two or three iframes) for a form they never
  // opened. Send is disabled until the token arrives anyway (useListingSubmit's
  // `verifying`), and the challenge runs while they fill the form in, which takes far longer
  // than it does.
  const [turnstileToken, setTurnstileToken] = useState('')
  const turnstileRef = useRef<TurnstileHandle>(null)
  // Sticky: once wanted it stays mounted, so closing and reopening the form
  // doesn't start a second challenge.
  const [turnstileWanted, setTurnstileWanted] = useState(false)
  // ── Sub-view state, read from the query string ─────────────────────────────
  // These were four useStates seeded from history.state and reset by the
  // popstate handler above. As query params they survive a reload, make each
  // sub-view a real shareable link, and get browser back/forward for free.
  // Supplied by FindResourcesConnected (see searchMatch etc.'s own doc above),
  // not read directly here.
  //
  //   ?q=<text>       pre-fill the category's search box
  //   ?form=<mode>    an add/edit form is open over the list
  //   ?davening=1     the Minyanim view, in place of the list
  //   ?day=<key>      the day it opens on
  const initialSearch = searchQuery
  const initialOpenNow = searchOpenNow === '1'
  const openMinyanimView = searchDavening === '1'
  const initialDaveningDay = searchDaveningDay ?? undefined
  const initialDaveningTime = searchDaveningTime ?? undefined

  const setParams = onParamsChange

  // `formParam`/`deepLinkListing` resolve what a fresh page load or shared
  // link's `?form=` names, about the place the address is — `listings` arrived with this screen as a
  // prop, not fetched after mount, so the listing is already in hand and
  // doesn't need a round trip to look up.
  const formParam = searchForm
  const deepLinkListing =
    (formParam === 'edit' || formParam === 'report') && openItemId
      ? (listings?.find((l) => l.id === openItemId) ?? null)
      : null
  // `?form=report` is what a shared link from before Report was folded into
  // the edit form still says; it opens the edit form, where "This place is
  // closed or shouldn't be listed" now lives.
  //
  // `?form=create` is a link's way of asking for Add (search's answer to
  // "how do I add a restaurant", the admin's Reports, old bookmarks). It
  // opened an add form of this page's own until Dec 29; it opens the
  // page's Tell us box on "Add to <page>" now, as the page's own Add does,
  // and leaves the address once it has.
  const addAsked = formParam === 'create'
  const actionFromUrl: ListingAction | null =
    (formParam === 'edit' || formParam === 'report') && deepLinkListing ? { mode: 'edit', listing: deepLinkListing } : null

  // The listing being edited, AND whether the form is open at
  // all — both live in this one piece of local state now, seeded from the
  // URL once on mount (the deep-link case above) and otherwise set directly
  // by openAction/goToCategoryList below. This used to be re-derived from
  // `?form=` on every render instead (only the listing itself was
  // state), which is what made "browser back closes the form" work with no
  // effect of its own — but it also meant OPENING the form had to go through
  // a real Next.js navigation (router.push) for `?form=` to come back around
  // into this render, and that navigation re-renders everything on this
  // route (FindResources → ResourceLoader → GenericDirectory → the whole
  // listing grid) — confirmed live as the grid visibly reloading behind the
  // dialog the instant Edit/Add opened, unlike tapping the listing
  // itself (GenericDirectory's own onExpandedChange), which only ever
  // touches local state and a `history.replaceState` the URL bar shows but
  // nothing reads back. openAction/goToCategoryList now use that same
  // `replace: true` path, so this needs to stop depending on the URL
  // round-tripping back in to know it's open.
  const [actionSubject, setActionSubject] = useState<ListingAction | null>(actionFromUrl)

  // The one place this still reads the URL back: closing the form on
  // browser back. `openAction`/`goToCategoryList`'s own `replace: true`
  // never changes `formParam` (a raw history.replaceState the router doesn't
  // see — see their own docs), so this effect never fires in response to
  // them; it only fires on a REAL navigation, e.g. back landing on a URL
  // with no `?form=`. A brief extra frame of the form still visible while
  // that navigation resolves is the tradeoff for not re-deriving `actionSubject`
  // from the URL on every render any more (see above) — the same one
  // GenericDirectory's own listing-expand already accepted for "back" on a
  // card. Closing has to positively clear local state rather than just stop
  // rendering it, so it's done while rendering, when `formParam` changes
  // (React's "adjust state when a prop changes"), not in an effect a frame
  // later.
  const [formParamSeen, setFormParamSeen] = useState(formParam)
  if (formParam !== formParamSeen) {
    setFormParamSeen(formParam)
    if (formParam === null) setActionSubject(null)
    // A link back to ?form= on a page Next kept alive between visits: it
    // doesn't mount again, so the form opens here (Nov 25, Suggest a
    // listing's second time).
    else if (actionFromUrl) setActionSubject(actionFromUrl)
  }

  const action = actionSubject

  // Whether ListingEditor is showing its Request removal panel — reported
  // up via onRemovalOpenChange so the Edit Sheet/ActionDialog's own
  // title can become "Request removal of {name}" instead of a static
  // "Suggest an edit". Reset at both openAction (a fresh edit starting) and
  // goToCategoryList (closing back out), the two places a stale `true` from
  // a previous visit could otherwise leak into the next one.
  // A link's ?form=report opens straight onto Request removal.
  const [removalOpen, setRemovalOpen] = useState(formParam === 'report' && !!deepLinkListing)
  // A row of the editor open (or a minyan, a person in one): its title,
  // and Back closes it (Oct 11).
  const [editorStep, setEditorStep] = useState<EditorStep | null>(null)
  // On a phone the editor's Send is in the sheet's foot, under what
  // scrolls (the owner, Dec 29: it showed only on scrolling to it).
  const [sendSlot, setSendSlot] = useState<HTMLElement | null>(null)
  const editTitle = editorStep?.title ?? (removalOpen && action?.mode === 'edit' ? `Ask to remove ${action.listing.name}` : 'Edit listing')
  const editBack = editorStep ? editorStep.back : removalOpen ? () => setRemovalOpen(false) : undefined

  // Adjusting state during render, not in an effect: React re-renders this
  // component immediately with the new value, before anything is painted, so
  // a deep-linked form (?form=create) mounts the widget in its very first
  // committed render.
  if (!turnstileWanted && action?.mode === 'edit') {
    setTurnstileWanted(true)
  }

  // Open a listing action (create/edit form). `replace: true` — see
  // actionSubject's own doc above for why: a plain setParams call goes
  // through router.push, which re-renders this whole route (including the
  // listing grid) behind the dialog that just opened.
  function openAction(act: ListingAction) {
    setActionSubject(act)
    setRemovalOpen(false)
    // On the place's own address: the form is about the place it names.
    setParams({ form: act.mode }, { replace: true })
  }

  // Out of a listing form, to the place it was about. `replace: true` to
  // match openAction opening it — see that function's own doc.
  const goToCategoryList = () => {
    setActionSubject(null)
    setRemovalOpen(false)
    // The router told, so a link back to ?form= is a change (above).
    setParams({ form: null }, { replace: true, router: true })
  }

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
    const caps = resolveCapabilities(category.capabilities)
    // Kept mounted across list ⇄ form transitions within this category (same
    // JSX slot every render, so React never tears it down between them), once
    // an Add/Edit form has opened. Skipped entirely when neither action is
    // available, and until one is opened.
    const sharedTurnstileWidget = (caps.add || caps.edit) && turnstileWanted && (
      <TurnstileWidget ref={turnstileRef} onVerify={setTurnstileToken} />
    )
    const sharedTurnstile = { token: turnstileToken, reset: () => { turnstileRef.current?.reset(); setTurnstileToken('') } }

    // Add/Edit (desktop: a centered dialog; mobile: a bottom sheet — see
    // ActionDialog's and Sheet's own docs) layer over a ResourceLoader
    // that stays mounted the whole time, on both platforms. Requesting a
    // listing's removal is the last part of the edit form (see
    // RemovalRequest), so there is no separate Report overlay.
    return (
      <>
        {sharedTurnstileWidget}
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
          onEdit={(listing) => openAction({ mode: 'edit', listing })}
          onParamsChange={setParams}
        />
        {/* `action` (and therefore which overlay, if either, is actually
            open) already narrows correctly against `isMobile` here —
            re-checked per-branch below only because TypeScript can't carry
            that narrowing through sibling JSX on its own. */}
        {isMobile ? (
          <>
            {/* draggable on both: a consistent grab-anywhere, slide-to-dismiss
                feel across Add and Edit, so they read as one shell rather
                than one having a nicer sheet than the other. */}
            <Sheet
              isOpen={action?.mode === 'edit'}
              onClose={goToCategoryList}
              title={editTitle}
              onBack={editBack}
              size="half"
              footRef={setSendSlot}
            >
              {action?.mode === 'edit' && (
                <ListingEditor
                  item={action.listing}
                  category={category}
                  onClose={goToCategoryList}
                  sharedTurnstile={sharedTurnstile}
                  removalOpen={removalOpen}
                  onRemovalOpenChange={setRemovalOpen}
                  onStep={setEditorStep}
                  sendSlot={sendSlot}
                />
              )}
            </Sheet>
          </>
        ) : (
          <>
            <ActionDialog
              isOpen={action?.mode === 'edit'}
              onClose={goToCategoryList}
              title={editTitle}
              onBack={editBack}
            >
              {action?.mode === 'edit' && (
                <ListingEditor
                  item={action.listing}
                  category={category}
                  onClose={goToCategoryList}
                  sharedTurnstile={sharedTurnstile}
                  removalOpen={removalOpen}
                  onRemovalOpenChange={setRemovalOpen}
                  onStep={setEditorStep}
                />
              )}
            </ActionDialog>
          </>
        )}
      </>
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
