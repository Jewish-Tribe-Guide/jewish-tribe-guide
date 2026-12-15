'use client'

import { Suspense, ViewTransition } from 'react'
import { useSearchParams } from 'next/navigation'
import type { DirectoryResource } from '@/types'
import type { HospitalChoice } from '@/lib/forms'
import FindResources from '@/components/FindResources'
import FindResourcesConnected from '@/components/FindResourcesConnected'
import { useLocation } from '@/lib/locationContext'
import { useSiteNavigation } from '@/lib/useSiteNavigation'
import { isIOSWebKit, useNavTransitionProps } from '@/lib/navTransitions'
import { useIsMobile } from '@/lib/useIsMobile'
import { TAB_BAR_CLEARANCE } from '@/lib/tabBarClearance'
import dynamic from 'next/dynamic'
import { EventLinksProvider } from '@/lib/eventLinksContext'
import { NO_EVENT_LINKS, type EventLinks } from '@/lib/eventLinks'
import { backOr } from '@/lib/backOnSite'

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
  initialItemId,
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
  /** Mount with this listing already expanded — set by the [id] route (a
   *  single listing's own canonical URL), which has no `?item=` in its own
   *  address bar to read this from. A plain `/community/slug` visit has no
   *  such id, and falls back to the `?item=` query param inside
   *  FindResources, same as before this existed. */
  initialItemId?: string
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
  // is what actually supplies ?item=/?q=/?hospital=/?form= once hydrated.
  // Building the shared props once, rather than inline in both JSX spots
  // below, is what makes the fallback and the live render provably the same
  // component call with the same props (modulo the query-string ones).
  const findResourcesProps = {
    view: slug,
    listings,
    anchor,
    initialItemId,
    // 'nav-back': this is specifically "return to the home grid," the exact
    // reverse of a category card's own 'nav-forward' (see sections.tsx) —
    // not the tab bar's Home button or the header logo, which stay
    // untagged (see goHome's own doc for why). Mobile-only, same reasoning
    // as Card's own tag — see navTransitions.ts. Also excludes iOS: unlike
    // forward (whose only animation hook is the <ViewTransition> above,
    // already iOS-safe), this transitionTypes value ALSO drives Landing's
    // own hand-rolled .reveal-slide-back class via markHomeReveal() — a
    // second, separate mechanism that isn't gated by useNavTransitionProps
    // at all. Passing 'nav-back' here on iOS doesn't risk the crash (that
    // needs the <ViewTransition>'s own enter+exit props, already stripped),
    // but it did produce a visible inconsistency: forward correctly fading
    // like everything else, back still sliding. See isIOSWebKit's own doc.
    // Back when the screen behind is ours (search, Browse, home), up to
    // home when it isn't (backOnSite.ts, Dec 14).
    onUp: backOr(() => goHome({ transitionTypes: isMobile && !isIOSWebKit() ? ['nav-back'] : undefined })),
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
            /community/slug visit (no ?item=/?q=/etc.) looks like. That's what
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
