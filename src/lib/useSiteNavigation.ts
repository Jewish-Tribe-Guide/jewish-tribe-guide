'use client'

import { useCallback, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import type { AppMode, MapFilters, NavigateFn } from '@/types'
import { useCommunitySlug } from './communityContext'
import { mapQueryString, routes } from './routes'
import { markHomeReveal } from './homeRevealSignal'

// ─────────────────────────────────────────────────────────────────────────────
// The navigation functions every screen already takes as props, reimplemented
// on top of the router.
//
// These used to live in src/app/page.tsx as a state machine: a `mode` in
// useState, a hand-built NavState pushed into history.state, a popstate
// listener copying it back into a dozen useStates, and mirror copies of state
// that really belonged to the map. Browser back, a reload, and a resize each
// had to be handled by hand, and the bugs were exactly where you'd expect.
//
// Now the URL is the state. `navigate` maps an AppMode onto a path and pushes
// it; back and forward are the browser's own, and a reload re-reads the URL.
// The prop signatures are unchanged, so the ~24 components that navigate did
// not have to be touched.
// ─────────────────────────────────────────────────────────────────────────────

/** Maps the legacy AppMode onto a path within a community. */
function pathForMode(community: string, mode: AppMode, extra?: Record<string, unknown>): string {
  switch (mode) {
    case 'map':
      return routes.map(community)
    case 'feedback':
      return routes.feedback(community)
    case 'browse':
      return routes.browse(community)
    case 'you':
      return routes.you(community)
    case 'changes':
      return routes.changes(community)
    case 'events':
      return routes.events(community)
    case 'find': {
      // 'find' means "open a category directory"; which one is in `extra`.
      const view = typeof extra?.findView === 'string' ? extra.findView : null
      if (!view) return routes.home(community)
      // findQuery/findItemId (set when navigating from a search result) become
      // the same ?q=/?item= params FindResources reads on mount, so the target
      // category opens pre-filtered with the tapped listing already expanded.
      // findAction ('edit', from a search result's Edit button)
      // becomes ?form=, which FindResources resolves against the loaded listing
      // to open that form directly rather than just expanding the card.
      // findMatch (the search that found it) becomes ?match=, for the
      // opened listing to mark what matched, without filtering the list.
      const query = typeof extra?.findQuery === 'string' ? extra.findQuery : null
      const itemId = typeof extra?.findItemId === 'string' ? extra.findItemId : null
      const action = typeof extra?.findAction === 'string' ? extra.findAction : null
      const match = typeof extra?.findMatch === 'string' ? extra.findMatch : null
      const params = new URLSearchParams()
      if (query) params.set('q', query)
      if (itemId) params.set('item', itemId)
      if (itemId && match) params.set('match', match)
      if (action) params.set('form', action)
      const qs = params.toString()
      return qs ? `${routes.slug(community, view)}?${qs}` : routes.slug(community, view)
    }
    // 'home', 'community-home' and the retired audience modes all land home.
    default:
      return routes.home(community)
  }
}

export type SiteNavigation = {
  /** The shared NavigateFn every screen takes. */
  navigate: NavigateFn
  /** Opens a guided form — a category-or-form slug under the community. */
  openFlow: (kind: string, preselect?: string[]) => void
  goHome: (opts?: { transitionTypes?: string[] }) => void
  viewListing: (categoryId: string, listingId: string) => void
  viewMapForCategory: (categoryId: string, query?: string, filters?: MapFilters) => void
}

export function useSiteNavigation(): SiteNavigation {
  const router = useRouter()
  const community = useCommunitySlug()

  const navigate = useCallback<NavigateFn>(
    (_audience, mode, extra) => {
      router.push(pathForMode(community, mode, extra))
    },
    [router, community],
  )

  const openFlow = useCallback(
    (kind: string, preselect?: string[]) => {
      // A form's pre-checked needs ride in the query string so the link is
      // shareable and survives a reload — they used to live in history.state,
      // which neither did.
      const params = new URLSearchParams()
      if (preselect?.length) params.set('need', preselect.join(','))
      const qs = params.toString()
      router.push(`${routes.slug(community, kind)}${qs ? `?${qs}` : ''}`)
    },
    [router, community],
  )

  const goHome = useCallback(
    (opts?: { transitionTypes?: string[] }) => {
      // transitionTypes: only the category directory's own back arrow passes
      // this ('nav-back' — see GenericDirectory's onUp) — not the tab bar's
      // Home button or the header logo, neither of which has a matching
      // ViewTransition-wrapped exit on their own screen. Tagging those too
      // would trigger the browser's default whole-page crossfade with
      // nothing to actually pair it against.
      router.push(routes.home(community), { transitionTypes: opts?.transitionTypes })
      // Tapping the mobile tab bar's Home button, or the header logo, while
      // already on home pushes the exact URL that's already loaded — Next
      // treats that as a no-op, and (as it turns out) so does a REAL
      // cross-page nav back to home: Next keeps the previously-rendered
      // Landing instance alive rather than tearing it down, so nothing
      // here ever remounts on its own. Landing listens for this event to
      // reset a stale search/scroll position by hand for every case that
      // reaches this function, real navigation or not.
      document.dispatchEvent(new CustomEvent('jpc:go-home'))
      // The mobile back arrow's own directional reveal (see Landing's own
      // `backReveal` doc) can't ride the event above — see
      // homeRevealSignal.ts's own doc for why an event dispatched here
      // isn't reliably caught. transitionTypes is only ever set for that
      // exact case (the category directory's own back arrow — mobile
      // only, see SlugScreen's onUp), so its presence IS the signal.
      if (opts?.transitionTypes) markHomeReveal()
    },
    [router, community],
  )

  const viewListing = useCallback(
    (categoryId: string, listingId: string) => {
      router.push(routes.listing(community, categoryId, listingId))
    },
    [router, community],
  )

  const viewMapForCategory = useCallback(
    (categoryId: string, query?: string, filters?: MapFilters) => {
      // A category page's Open now is that category's, not every one's
      // (the map's Open now is per category; see mapFilters.ts).
      const qs = mapQueryString({
        categories: [categoryId],
        query,
        openIn: filters?.openNow ? [categoryId] : null,
        bool: filters?.bool,
        select: filters?.select,
      })
      router.push(`${routes.map(community)}${qs}`)
    },
    [router, community],
  )

  return useMemo(
    () => ({ navigate, openFlow, goHome, viewListing, viewMapForCategory }),
    [navigate, openFlow, goHome, viewListing, viewMapForCategory],
  )
}
