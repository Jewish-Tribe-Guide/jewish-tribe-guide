'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import FindResources, { type FindResourcesProps } from './FindResources'
import type { ParamsOpts } from './resources/GenericDirectory'
import { replaceAddress } from '@/lib/replaceAddress'
import { routes } from '@/lib/routes'
import { listingSlug } from '@/lib/listingSlug'
import { useCommunitySlug } from '@/lib/communityContext'

type Props = Omit<
  FindResourcesProps,
  'searchMatch' | 'searchQuery' | 'searchOpenNow' | 'searchFilters' | 'searchForm' | 'searchDavening' | 'searchDaveningDay' | 'searchDaveningTime' | 'onParamsChange'
>

// The query-string-aware half of FindResources, split out so the plain-URL
// case (no ?q=/?form= at all — the common one: a fresh
// visit, a crawler, a card tap) never has to call useSearchParams() to
// render. See FindResources' own searchItem/onParamsChange doc comments —
// this is what actually supplies them once the page has hydrated. The
// caller wraps this in <Suspense fallback={<FindResources {...props} />}>,
// so the fallback IS FindResources, just with none of the query-string
// props set — the exact same render this component produces on a plain
// URL, with zero duplicated JSX between the static and live paths.
export default function FindResourcesConnected(props: Props) {
  const params = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  // The path this page has been at, once the address bar has shown it.
  const landedAt = useRef<string | null>(null)
  const community = useCommunitySlug()
  const placeOpen = !!props.openItemId

  // The list's own part of the address (its search, its Filters, the
  // Minyanim view and its day) is what the list's address last said. A
  // place's address carries none of it, and the list under the place is
  // still the list it was: read from the place's address, an empty search
  // would be taken for the visitor clearing it.
  const [listParams, setListParams] = useState(params)
  if (!placeOpen && params !== listParams) setListParams(params)
  const list = placeOpen ? listParams : params

  // An old link to a place, `?item=<id>` on its category's address (what a
  // tapped row wrote until Dec 30, so what was shared and saved), goes to
  // the place's own address. A document load never gets here: the proxy
  // has already sent it on (oldPlaceLink.ts). This is for one met inside
  // the site.
  const oldItem = params.get('item')
  const { listings } = props
  useEffect(() => {
    if (!oldItem) return
    const item = listings?.find((l) => l.id === oldItem || l.legacyId === oldItem)
    const rest = new URLSearchParams(window.location.search)
    rest.delete('item')
    const qs = rest.toString()
    const to = item ? routes.listing(community, props.view, listingSlug(item)) : routes.slug(community, props.view)
    router.replace(qs ? `${to}?${qs}` : to)
  }, [oldItem, listings, community, props.view, router])

  const setParams = (changes: Record<string, string | null>, opts?: ParamsOpts) => {
    // A page that has been left writes nothing. Next keeps the page behind
    // alive for a moment (and, between visits, for longer), and its own
    // upkeep of the address (the list's filters, the Minyanim view) then
    // ran after the visitor had moved on: built from this page's path, it
    // put this page's address over the next one's. Seen leaving the minyan
    // board by a shul's name: 15ms after Next pushed the shul's address, the
    // board wrote "/philly/synagogue" over it four times, so the shul's page
    // sat under the board's address (CI, Dec 24; the stray "?item=" some
    // runs ended with was a second write that happened to cover it).
    // Before the address bar has shown this page's path at all, it's still
    // arriving, and writes as it always has.
    if (window.location.pathname === pathname) landedAt.current = pathname
    else if (landedAt.current === pathname) return

    // window.location.search, not the closure-captured `params` above:
    // `params` is only as fresh as this component's LAST completed render,
    // and a `router.replace` navigation doesn't resolve synchronously — it's
    // still in flight by the time a SECOND, fast-following call can arrive
    // (e.g. clicking three checkbox filters in quick succession, each one
    // calling this via GenericDirectory's own sync effect). Building off the
    // stale `params` there meant the second call's `next` never saw the
    // first call's change, so whichever replace actually committed last
    // silently dropped it — filters that visibly checked in the UI would
    // vanish from the URL a moment later. window.location.search is always
    // the CURRENT address bar, synchronously, regardless of where this
    // component's own re-render happens to be.
    const next = new URLSearchParams(window.location.search)
    let wrote = false
    for (const [key, value] of Object.entries(changes)) {
      // The list's search and Filters are written on the list's address
      // only: a place's address is the place's, the same whatever the
      // list under it was narrowed to.
      if (placeOpen && isListKey(key)) continue
      wrote = true
      if (value === null) next.delete(key)
      else next.set(key, value)
    }
    if (!wrote) return
    const qs = next.toString()
    const url = qs ? `${pathname}?${qs}` : pathname
    // The directory's own search/"Open now"/filter sync (see FindResources'
    // own onParamsChange doc) goes straight through the History API, NOT
    // router.replace. Even with the URLSearchParams themselves debounced
    // and now built off window.location.search directly (see above),
    // router.replace still routes through Next's OWN navigation machinery —
    // which, on a searchParams-only change to an ALREADY-mounted route,
    // still triggers a fresh render pass through this component and
    // everything below it (FindResources → ResourceLoader →
    // GenericDirectory → the whole listing grid), because this component
    // reads those very params via useSearchParams(). That's a real
    // re-render cascade landing on every debounced sync, not a rendering
    // bug in any one component — confirmed live as the reported "pointer
    // glitching" (dropped frames from the re-render) and, separately, the
    // header's own flash reappearing once a listing dialog's scroll-lock
    // reflow (see globals.css's scrollbar-gutter fix) landed on top of an
    // already-busy main thread.
    //
    // A plain history.replaceState changes the address bar with NO React
    // re-render at all: nothing here subscribes to raw window.location, and
    // GenericDirectory already holds search/openNow/filter state locally
    // (this call exists purely so the URL is shareable and survives a
    // reload — see GenericDirectory's own hydration effects for the other
    // half of that). router.push stays for the item/form
    // navigations below — those DO need Next's own history/back-button
    // integration, which this sync deliberately opts out of.
    // Closing a form tells the router (replaceAddress): it otherwise still
    // reads ?form=create, so a link back to it is no change and the page,
    // kept alive between visits, opens nothing (Nov 25).
    if (opts?.replace && opts.router) replaceAddress(url)
    else if (opts?.replace) window.history.replaceState(window.history.state, '', url)
    // A step Back undoes, with no navigation either: the page already shows
    // it. Named in the state so the page's own back can tell it took one.
    else if (opts?.step) window.history.pushState({ ...window.history.state, step: opts.step }, '', url)
    else router.push(url)
  }

  return (
    <FindResources
      {...props}
      searchMatch={params.get('match')}
      searchQuery={list.get('q')}
      searchOpenNow={list.get('openNow')}
      searchFilters={Object.fromEntries(list.entries())}
      searchForm={params.get('form')}
      searchDavening={list.get('davening')}
      searchDaveningDay={list.get('day')}
      searchDaveningTime={list.get('at')}
      onParamsChange={setParams}
    />
  )
}

/** The keys of the address that are the list's own: its search, its
 *  Filters, the Minyanim view and where it stands. */
function isListKey(key: string) {
  return ['q', 'read', 'openNow', 'davening', 'day', 'at', 'host'].includes(key) || /^(f|sel|has)_/.test(key)
}
