'use client'

import { startTransition, Suspense, useEffect, useOptimistic, useRef, ViewTransition } from 'react'
import { useRouter, useSearchParams, useSelectedLayoutSegment } from 'next/navigation'
import type { DirectoryResource } from '@/types'
import type { HospitalChoice } from '@/lib/forms'
import FindResources from '@/components/FindResources'
import FindResourcesConnected from '@/components/FindResourcesConnected'
import { useLocation } from '@/lib/locationContext'
import { useSiteNavigation } from '@/lib/useSiteNavigation'
import { useForwardSlide, useNavTransitionProps } from '@/lib/navTransitions'
import { markHomeReveal } from '@/lib/homeRevealSignal'
import { useIsMobile } from '@/lib/useIsMobile'
import { TAB_BAR_CLEARANCE } from '@/lib/tabBarClearance'
import dynamic from 'next/dynamic'
import { EventLinksProvider } from '@/lib/eventLinksContext'
import { NO_EVENT_LINKS, type EventLinks } from '@/lib/eventLinks'
import { backOr, entryBehindIs } from '@/lib/backOnSite'
import { resolveListing, listingSlug } from '@/lib/listingSlug'
import { routes } from '@/lib/routes'
import { useCommunitySlug } from '@/lib/communityContext'
import type { OpenHow } from '@/components/resources/GenericDirectory'

// A form's page shares this route with every category, so its wizard is
// loaded only on a form's own page (it still renders on the server there).
// It was in every category page's first download (Nov 22).
const SupportWizard = dynamic(() => import('@/components/wizard/SupportWizard'), { loading: () => null })
const VolunteerWizard = dynamic(() => import('@/components/wizard/VolunteerWizard'), { loading: () => null })
const GenericFormWizard = dynamic(() => import('@/components/wizard/GenericFormWizard'), { loading: () => null })

// The client half of the [slug] route. The server has already decided whether
// this slug is a category or a form (and 404'd if it was neither), so this only
// has to render the right one.

/** The page's top padding: 16px under a phone's header, 32 on a computer. */
export const SLUG_MAIN_TOP = 'pt-4 desktop:pt-8'

export default function SlugScreen({
  slug,
  kind,
  listings,
  hospitals,
  eventLinks = NO_EVENT_LINKS,
}: {
  slug: string
  // 'view' is a fixed screen (hospitals/eruv/zmanim — see FIXED_VIEW_KINDS in
  // routes.ts). It renders through the same branch as 'category' below:
  // FindResources already dispatches those three slugs to their own screen
  // before falling through to a database-backed category.
  kind: 'category' | 'form' | 'view'
  /** The category's listings from the route; null means the read failed. */
  listings: DirectoryResource[] | null
  /** The community's hospitals, for a form that asks which (the volunteer
   *  form's "Where can you help?"). */
  hospitals?: HospitalChoice[]
  /** Which places host events, and each event's host's listing, for the
   *  "Events here" and "Hosted by" links (eventLinks.ts). */
  eventLinks?: EventLinks
}) {
  const { anchor } = useLocation()
  const { goHome } = useSiteNavigation()
  const navTransition = useNavTransitionProps()
  // See navTransitions.ts's own doc — this has to be checked here, at the
  // already-mounted source of the "up" click, not baked into the
  // ViewTransition config above (which is read at this same screen's own,
  // possibly-still-correcting, mount).
  const isMobile = useIsMobile()

  // ── The place that is open: the address says ──
  // This screen is drawn by the layout a category's address and its
  // places' addresses share (layout.tsx), so it stays as it is between
  // them, and the segment under it is the place's: none on the category's
  // own address. A place is opened by going to its address and closed by
  // leaving it, through Next's router, so Back, Forward and a reload need
  // nothing of their own. (Until Dec 30 a tapped row wrote `?item=<id>`
  // onto the category's address by hand, with no navigation.)
  const router = useRouter()
  const community = useCommunitySlug()
  const segment = useSelectedLayoutSegment()
  const openItem = kind === 'category' && segment && listings ? (resolveListing(listings, segment) ?? null) : null
  const [openItemId, setSteppedTo] = useOptimistic(openItem?.id ?? null)
  const listPath = routes.slug(community, slug)
  // Whether the place was opened from this list, for where the browser
  // can't say what the entry behind is (entryBehindIs): this screen showed
  // its list, and then a place.
  const fromList = useRef(false)
  const segmentBefore = useRef(segment)
  useEffect(() => {
    if (!segment) fromList.current = false
    else if (segmentBefore.current === null) fromList.current = true
    segmentBefore.current = segment
  }, [segment])
  // A phone's place slides in from its list and out to it (usePlaceSlide).
  const forward = useForwardSlide()
  const placeHref = (item: DirectoryResource) => routes.listing(community, slug, listingSlug(item))
  const openPlace = (item: DirectoryResource, how: OpenHow) => {
    const href = placeHref(item)
    // scroll: false. The screen puts itself where it should be (a phone's
    // place at its top, the list back where it was): this page under the
    // layout draws nothing for Next to scroll to.
    // One place stepped to from another (‹ ›, an arrow key, the places
    // near it): shown at once, ahead of the address, so a second step
    // taken before the first has landed starts from where the first went
    // (five quick presses of › went one place on, Dec 30). React's own way
    // to show a change while its navigation is pending.
    if (how === 'replace') {
      startTransition(() => {
        setSteppedTo(item.id)
        router.replace(href, { scroll: false })
      })
    } else router.push(href, { scroll: false, transitionTypes: forward })
  }
  // To the list: back, when the list is the entry behind (it was opened
  // from there), so Forward opens the place again and the list's own
  // address, with its search and filters, is the one returned to.
  // Otherwise (a place come to by its link) the list takes its entry.
  const closePlace = () => {
    if (entryBehindIs(listPath, fromList.current)) window.history.back()
    else router.replace(listPath, { scroll: false })
  }

  // The form's own boundary, for its useSearchParams. Only the form: an
  // empty fallback above a whole directory or listing was painted first on
  // a big page (React sends a large finished boundary after the shell), and
  // the content arriving under it pushed the footer off a computer's
  // screen, a 0.18-0.41 layout shift (Nov 24, e2e/layout-shift.spec.ts).
  if (kind === 'form') {
    return (
      <Suspense fallback={<main className="flex flex-1 flex-col" />}>
        <FormScreen slug={slug} goHome={goHome} hospitals={hospitals ?? []} />
      </Suspense>
    )
  }

  // Not read directly by this component — see FindResourcesConnected, which
  // is what actually supplies ?q=/?form= once hydrated.
  // Building the shared props once, rather than inline in both JSX spots
  // below, is what makes the fallback and the live render provably the same
  // component call with the same props (modulo the query-string ones).
  const findResourcesProps = {
    view: slug,
    listings,
    anchor,
    openItemId,
    onOpenItem: openPlace,
    placeHref,
    onCloseItem: closePlace,
    // Back to the home slides it back in on a phone, the reverse of a
    // tile's way in (navTransitions.ts). The header's ‹ is the browser's
    // own Back whenever the screen behind is ours (backOnSite.ts, Dec 14),
    // and that carries no name for a transition, so the home is told a
    // slide is coming just before it (markHomeReveal; Landing's
    // `.reveal-slide-back`). Until Dec 29 only the fallback below said so,
    // which is the rare case, so Back never slid.
    onUp: backOr(
      () => goHome({ transitionTypes: isMobile ? ['nav-back'] : undefined }),
      () => {
        if (isMobile) markHomeReveal()
      },
    ),
  }

  return (
    // max-w-6xl, not max-w-4xl: matches the header and home screen — this
    // was the one screen still narrower than the rest of the site for no
    // reason tied to its own content, and the desktop card grid (see
    // GenericDirectory) was being squeezed into that narrower box along
    // with everything else.
    //
    // ViewTransition, outside the keyed <main>: it only reacts to a real
    // route change (Home <-> this screen) carrying a tagged transitionType —
    // see useNavTransitionProps' own doc for why that's mobile-only and why
    // it's a no-op everywhere else. It does NOT react to <main>'s own
    // key={slug} changing underneath it (a lateral category-to-category
    // move, still this same SlugScreen instance) — that keeps using the
    // plain fadeIn below, untouched, exactly as before.
    <ViewTransition {...navTransition}>
      {/* key={slug}: this same component instance serves every category/
          form — switching from one to another is a prop change, not a
          fresh mount, so without a key the fadeIn animation below
          (mount-triggered) would only ever fire once, on this screen's
          very first visit. Keying on the one thing that actually changes
          between "different pages" here forces a remount (and re-fade) on
          every switch, the same way visiting a genuinely different route
          already does elsewhere. */}
      {/* pt-4 on a phone: the 32px above the search held the "Distances
          from…" line, which went to the location sheet (Dec 11). */}
      <main key={slug} className={`flex flex-1 flex-col w-full max-w-6xl mx-auto px-4 ${SLUG_MAIN_TOP} ${TAB_BAR_CLEARANCE} sm:pt-8 sm:pb-8 animate-[fadeIn_180ms_ease-out]`}>
        {/* The fallback IS FindResources — a full, real render of this category
            with no query-string state, which is exactly what a plain
            /community/slug visit (no ?q=/etc.) looks like. That's what
            lets this prerender for real: nothing in this fallback's own tree
            calls useSearchParams, so it isn't deferred behind the boundary the
            way the whole thing used to be — only FindResourcesConnected,
            which supplies the query-string-driven refinements (an expanded
            card, an open form, …) once the page has hydrated, is. */}
        <EventLinksProvider links={eventLinks}>
          <Suspense fallback={<FindResources {...findResourcesProps} />}>
            <FindResourcesConnected {...findResourcesProps} />
          </Suspense>
        </EventLinksProvider>
      </main>
    </ViewTransition>
  )
}

// Reads ?need=/?from= — kept in its own component, rendered only for
// kind === 'form', rather than at SlugScreen's own top level: calling
// useSearchParams() there would poison the category/view branch's render
// too (see useSearchParams' own "Prerendering" docs — it defers the whole
// Client Component tree from the nearest Suspense boundary down, not just
// the part that reads it), even though a form and a category never share a
// request. Its boundary is SlugScreen's form branch.
function FormScreen({
  slug,
  goHome,
  hospitals,
}: {
  slug: string
  goHome: () => void
  hospitals: HospitalChoice[]
}) {
  const params = useSearchParams()
  // Pre-checked needs arrive in the query string rather than history state,
  // so a link that opens the form with a need already selected is shareable.
  const preselect = params.get('need')?.split(',').filter(Boolean)

  // The two built-in forms have bespoke wizards; everything else is an
  // admin-created form rendered by the generic one.
  if (slug === 'support') return <SupportWizard preselect={preselect} onClose={goHome} />
  if (slug === 'volunteer') return <VolunteerWizard preselect={preselect} hospitals={hospitals} onClose={goHome} />
  return <GenericFormWizard formId={slug} onClose={goHome} />
}
