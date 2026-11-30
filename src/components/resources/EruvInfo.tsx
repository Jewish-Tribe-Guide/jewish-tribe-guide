'use client'

import { isEruv } from '@/lib/eruv'
import { useEffect, useRef, useState } from 'react'
import type { ParamsOpts } from './GenericDirectory'
import { ListingBar } from './ListingColumn'
import { mapQueryString, routes } from '@/lib/routes'
import DirectoryHeader from './DirectoryHeader'
import { CategoryBandFrame, HeroTitle } from './CategoryBandFrame'
import { ChevronRightIcon } from '@/components/icons'
import { useSetScreenHeader } from '@/lib/headerVisibility'
import { useIsMobile } from '@/lib/useIsMobile'
import { useCommunityPlace, useCommunitySlug, useContributions } from '@/lib/communityContext'
import { useNow } from '@/lib/useNow'
import { eruvView, localParts, type Eruv } from '@/lib/eruv'
import { useCategories } from '@/lib/useCategories'
import MobileSheet from './MobileSheet'
import ListHeading from './ListHeading'
import { useWide } from './CategoryMap'
import { useListMapSplit } from './useListMapSplit'
import { useSharedPreference } from '@/lib/useSharedPreference'
import { EruvStatusLine } from './EruvStatus'
import MapPlaceDetail from '@/components/map/MapPlaceDetail'
import { useEruvMaps, useEruvStatuses } from '@/lib/useEruvStatuses'
import { takeCategoryListings } from '@/lib/categoryListings'
import type { DirectoryResource } from '@/types'
import EruvMap from './EruvMap'
import { useOptionalLocation } from '@/lib/locationContext'

import CategoryIcon from '@/components/CategoryIcon'
import SavedBadge from '@/components/SavedBadge'
import { initialsOf } from '@/lib/listingRow'
import { usePinned } from '@/lib/pinnedContext'
import { pointerHover } from '@/lib/pointerHover'
import { AddButton } from '@/components/AddButton'
import { useAddHere } from '@/lib/addHere'
import { resolveCapabilities } from '@/lib/categories'
import dynamic from 'next/dynamic'

// Loaded on the first tap of "+ Add", as every category page loads it.
const TellUsSheet = dynamic(() => import('@/components/TellUsSheet'), { loading: () => null })

// ── The Eruv page (Oct 7, canvas page "eruv") ───────────────────────────────
// The eruvim's own maps, as each eruv draws them, with the visitor's dot;
// then each eruv, whether it's up, and when the guide checked: nothing
// else on the page. A row, or an eruv on the map, opens its listing (where
// it goes, its site, hotline, alerts) as any listing opens (Oct 13): on
// desktop in the list's column, ‹ Back and ‹ 2 of 5 › over it, the map
// beside it come to that eruv; on a phone in a sheet, the map above it on
// that eruv. The address names it (?item=), so Back closes it and a link
// opens it. Each eruv's name is on the map; on
// desktop, pointing at a row picks out its eruv on the map, and pointing
// at an eruv picks out its row. The guide doesn't say whether someone is
// inside an eruv (Oct 12): they see their dot on the eruv's own map. The
// statuses come from /api/eruv, which reads each eruv's own page, and the
// maps from /api/eruv/maps. Until migration 074 is run there are none, and
// it says so: the old list with its links (Oct 15) was Philadelphia's,
// written into the code, and showed in every community.
//
// Its "+ Add" (Nov 9, the user: "why can't a user add an eruv?") is every
// category page's: the + Add box, whose "Fill it in yourself" here is Add
// an eruv (TellUsSheet). What they send goes to the moderation queue, and
// the eruv is listed when an admin approves it.

type Props = {
  onUp: () => void
  /** The category's own (admin-editable) name — falls back to the historical
   *  copy while categories are still loading. */
  title?: string
  /** This pseudo-category's own icon/color/photo — see CategoryConfig. Falls
   *  back to a neutral slate (matching getCategoryColor's own fallback) and
   *  no icon while categories are still loading, same as `title` above. */
  icon?: string
  color?: string
  bandImageUrl?: string | null
  /** `?item=`: the eruv open. */
  itemId?: string | null
  /** The Eruv page's listings, as the route loads any page's: an opened
   *  eruv is one of them, on the shared listing (Nov 30). Not given (the
   *  admin's preview), they're asked for. */
  listings?: DirectoryResource[] | null
  /** The eruv its own address names (/philly/eruv-information/center-city-…,
   *  the [id] route): open on arrival, and closed, the address becomes the
   *  Eruv page's, as a category's listing does (GenericDirectory). */
  linkedItemId?: string | null
  onParamsChange?: (changes: Record<string, string | null>, opts?: ParamsOpts) => void
  /** `?form=create`: the home page's Suggest a listing picked Eruv, so
   *  the + Add box opens on arrival, as a listing page's Add form does. */
  addOnArrival?: boolean
}

const ERUV_STEP = 'eruv'

export default function EruvInfo({ onUp, title = 'Eruv', color = '#64748b', bandImageUrl, itemId = null, linkedItemId = null, listings: routeListings, onParamsChange, addOnArrival = false }: Props) {
  // Puts "‹ {title}" in SiteHeader on mobile — see GenericDirectory's
  // identical call, which this mirrors now that this screen has the same gap
  // it used to (its own mobile UpButton, no header title).
  useSetScreenHeader(true, title, onUp)
  const isMobile = useIsMobile()
  const slug = useCommunitySlug()
  const { center } = useCommunityPlace()
  const clock = useNow()
  const loaded = useEruvStatuses(slug)
  const [pointedId, setPointedId] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(itemId ?? linkedItemId)
  // Its Suggest an edit open: the editor's own ‹ is the way back, so the
  // column's bar goes, as a listing's does (ListingColumn).
  const [editing, setEditing] = useState(false)
  // The address is the open eruv: a link to one, Back, Forward (which
  // write to the address before this hears of it).
  const [seenItemId, setSeenItemId] = useState(itemId)
  if (itemId !== seenItemId) {
    setSeenItemId(itemId)
    setOpenId(itemId)
  }
  // Back and Forward over a step this page pushed: Next doesn't always hand
  // the address back as a new ?item=, so it's read here (as GenericDirectory
  // does).
  // Only where the address carries it: the admin's preview has none, and
  // Back out of an eruv's edit there would read as no eruv open.
  const addressed = !!onParamsChange
  useEffect(() => {
    if (!addressed) return
    const onPop = () => setOpenId(new URLSearchParams(window.location.search).get('item'))
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [addressed])

  const now = clock === null ? null : new Date(clock)
  const ready = loaded?.available && now ? loaded : null
  const eruvPage = useCategories()?.find((c) => c.kind === 'eruv')
  const open: Eruv | null = ready?.eruvim.find((e) => isEruv(e, openId)) ?? null
  // Its listing, drawn by the shared screen as any place's is.
  const [askedListings, setAskedListings] = useState<DirectoryResource[] | null>(null)
  const pageId = eruvPage?.id ?? null
  useEffect(() => {
    if (routeListings !== undefined || !pageId) return
    let on = true
    takeCategoryListings(slug, pageId)
      .then(({ resources }) => on && setAskedListings(resources))
      .catch(() => on && setAskedListings([]))
    return () => {
      on = false
    }
  }, [routeListings, pageId, slug])
  const listings = routeListings ?? askedListings
  const openItem = open ? (listings?.find((l) => l.id === open.id) ?? null) : null
  const contributions = useContributions()
  const canAdd = !!ready && contributions.add && !!eruvPage && resolveCapabilities(eruvPage.capabilities).add
  // The + Add box, kept on the page once opened so it slides away when
  // closed (SiteAddButton's note).
  const [tellOpen, setTellOpen] = useState(false)
  const [tellMounted, setTellMounted] = useState(false)
  if (tellOpen && !tellMounted) setTellMounted(true)
  // The computer's header "+ Add or update" (board D1b) adds an eruv here.
  useAddHere(canAdd, () => setTellOpen(true))
  // Opened once, and the address forgets it, so Back or a reload doesn't
  // open it again.
  const [arrivedAdding, setArrivedAdding] = useState(false)
  if (addOnArrival && canAdd && !arrivedAdding) {
    setArrivedAdding(true)
    setTellOpen(true)
  }
  useEffect(() => {
    if (arrivedAdding) onParamsChange?.({ form: null }, { replace: true, router: true })
  }, [arrivedAdding, onParamsChange])
  const shabbosSide = ready && now ? [5, 6].includes(localParts(now, ready.timezone).weekday) : false
  const openIndex = ready && open ? ready.eruvim.indexOf(open) : -1

  // Opened from the list: a step Back undoes, on a computer, as a listing's
  // is (GenericDirectory). Another one in its place, or on a phone, replaces.
  const openEruv = (id: string) => {
    const stepping = !isMobile && !openId
    setOpenId(id)
    onParamsChange?.({ item: id }, stepping ? { step: ERUV_STEP } : { replace: true })
  }
  const closeEruv = () => {
    if ((window.history.state as { step?: string } | null)?.step === ERUV_STEP) {
      window.history.back()
      return
    }
    setOpenId(null)
    onParamsChange?.({ item: null }, { replace: true })
    // Opened at its own address: the address becomes the Eruv page's.
    // Without Next's `__NA` mark, so its router moves too (AGENTS.md).
    if (linkedItemId && window.location.pathname !== routes.eruv(slug)) {
      const state: Record<string, unknown> = { ...window.history.state }
      delete state.__NA
      window.history.replaceState(state, '', routes.eruv(slug) + window.location.search)
    }
  }
  const stepEruv = (direction: 1 | -1) => {
    const next = ready?.eruvim[openIndex + direction]
    if (next) openEruv(next.id)
  }
  // Escape goes back, and ← → step, as on any opened listing; never from
  // inside a text field.
  // On a computer, an open eruv takes the list's place beside the map; on a
  // phone it's a sheet, except in the admin preview's tabs, where it is the
  // screen (as a listing page's preview shows its opened place).
  const column = !isMobile && !!open
  // What's opened in the list's column is at its top: brought back into
  // view if the page was scrolled past it, as a category's opened listing
  // is (GenericDirectory's scrollItemIntoView). An eruv tapped low in the
  // list otherwise opened out of sight.
  const columnRef = useRef<HTMLElement | null>(null)
  const columnShows = column ? `eruv:${open?.id}` : null
  useEffect(() => {
    const el = columnRef.current
    if (!columnShows || !el) return
    const headerH = (document.querySelector('header')?.getBoundingClientRect().height ?? 64) + 12
    const top = el.getBoundingClientRect().top
    if (top < headerH) window.scrollTo({ top: Math.max(0, window.scrollY + top - headerH) })
  }, [columnShows])
  useEffect(() => {
    if (!column) return
    const onKey = (e: KeyboardEvent) => {
      // While editing, Escape steps back out of the edit, an entry of its
      // own (useEditorInAddress); the arrows are the form's. Opened on the
      // editor (the admin preview's), there's no entry to step back over.
      if (editing) {
        if (e.key === 'Escape') window.history.back()
        return
      }
      const target = e.target as HTMLElement | null
      if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)) return
      if (e.key === 'Escape') closeEruv()
      else if (e.key === 'ArrowLeft') stepEruv(-1)
      else if (e.key === 'ArrowRight') stepEruv(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // The visitor's dot, on the eruvim's own maps.
  const you = useOptionalLocation()?.coords ?? null
  const maps = useEruvMaps(slug, !!loaded?.available, loaded?.available ? loaded.mapsVersion : null)
  const { isPinned } = usePinned()
  // Desktop only: a phone has nothing to point with.
  const pointAt = (id: string) => (isMobile ? {} : { ...pointerHover(() => setPointedId(id), () => setPointedId(null)), onFocus: () => setPointedId(id), onBlur: () => setPointedId(null) })
  // Beside the list where it's wide enough and not hidden, as on every
  // category page (the same remembered Hide map).
  const wide = useWide()
  const [mapHidden, storeMapHidden] = useSharedPreference('jpc:map-hidden', (raw) => raw === '1')
  const setMapHidden = (hidden: boolean) => storeMapHidden(hidden ? '1' : null)
  const { gridRef: splitRef, gridStyle: splitStyle, handleProps: splitHandle } = useListMapSplit({ onHideMap: () => setMapHidden(true) })
  const mapped = ready && now && maps ? ready.eruvim.flatMap((e) => (maps.get(e.id) ? [{ id: e.id, name: e.name, tone: eruvView(e, now, ready.timezone, ready.candles).tone, map: maps.get(e.id)! }] : [])) : []
  const mapBeside = wide && !mapHidden && mapped.length > 0
  // The Map tab with the eruv lines alone (Oct 15: under every pin they
  // were hard to see), the open one open there too.
  const fullMapHref = `${routes.map(slug)}${mapQueryString({ eruvim: 'only', place: open ? `eruv:${open.id}` : null })}`
  const eruvMap = (className: string, onHide?: () => void) => (
    <EruvMap
      eruvim={mapped}
      you={you}
      fallbackCenter={center}
      onSelect={openEruv}
      highlightId={open?.id ?? pointedId}
      onHover={isMobile ? undefined : setPointedId}
      focusId={open?.id ?? null}
      fullMapHref={fullMapHref}
      onHide={onHide}
      className={className}
    />
  )

  return (
    // A computer's top is the category pages' photo with the title on it
    // (board H4; the user, Nov 15: this page still had the old band), and
    // it stays while an eruv is open, as over a category's opened listing
    // (board W10 A). A phone's is the site header's ‹ {title}.
    <CategoryBandFrame
      color={color}
      imageUrl={bandImageUrl}
      hero={<HeroTitle eyebrow={loaded?.available ? `${loaded.eruvim.length} ${loaded.eruvim.length === 1 ? 'eruv' : 'eruvim'}` : null} title={title} />}
    >
      {isMobile && <DirectoryHeader title={title} titleInHeader titleOnly={column} />}
      {/* The photo's 44px, then the list, as a category's sits under it. */}
      <div aria-hidden="true" className="hidden h-8 desktop:block" />

      {loaded && (!loaded.available || loaded.eruvim.length === 0) && (
        <p className="text-sm text-muted" data-testid="eruv-none">
          {!loaded.available && loaded.failed ? 'Couldn’t check the eruvim just now. Try again in a moment.' : 'No eruvim are listed here yet.'}
        </p>
      )}

      {!loaded && <p className="text-sm text-muted" role="status">Checking each eruv…</p>}

      {ready && now && (
        // A category page's list and map (GenericDirectory): the map beside
        // the list from a wide screen up, the line between them dragged to
        // share the width, Hide map and Show map remembered with every
        // category's. Narrower, the map above the list: the lines are what
        // people come here for.
        <div ref={splitRef} className={mapBeside ? 'group/split lg:grid lg:items-start' : undefined} style={mapBeside ? splitStyle : undefined}>
          <div className="min-w-0 space-y-3.5">
            {!mapBeside && !(wide && mapHidden) && !(isMobile && column) && mapped.length > 0 && eruvMap('h-[300px]')}
            {column && open && (
              <section ref={columnRef} aria-label={open.name} data-testid="eruv-column">
                {!editing && (
                  <ListingBar
                    // "‹ All 3 eruvim", as a category's opened listing says
                    // it: the title is on the photo right above (Nov 15).
                    backLabel={ready.eruvim.length === 1 ? title : `All ${ready.eruvim.length} eruvim`}
                    onBack={closeEruv}
                    position={{ index: openIndex, total: ready.eruvim.length }}
                    onStep={stepEruv}
                    onShowMap={wide && mapHidden ? () => setMapHidden(false) : undefined}
                  />
                )}
                {openItem && eruvPage && <MapPlaceDetail item={openItem} category={eruvPage} color={color} wide onEditingChange={setEditing} />}
              </section>
            )}
            {ready.eruvim.length > 0 && (
              // Kept while one is open, hidden, as a category's list is.
              <div hidden={column} data-testid="eruv-list">
                <ListHeading
                  label={shabbosSide ? 'This Shabbos' : undefined}
                  noun
                  count={ready.eruvim.length}
                  total={ready.eruvim.length}
                  units={['eruv', 'eruvim']}
                  onShowMap={wide && mapHidden && mapped.length > 0 ? () => setMapHidden(false) : undefined}
                />
                {/* One box, the eruvim as its rows: here the map and
                    whether each is up are the point, not the listings. */}
                <ul className="rounded-2xl border border-slate-200 bg-white px-2 py-1">
                  {ready.eruvim.map((eruv) => (
                    <li key={eruv.id} className="border-t border-slate-100 first:border-t-0">
                      <button
                        type="button"
                        onClick={() => openEruv(eruv.id)}
                        {...pointAt(eruv.id)}
                        className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-3 text-left transition-colors hover:bg-slate-50 active:bg-slate-100 ${pointedId === eruv.id ? 'bg-slate-50' : ''}`}
                        data-pointed={pointedId === eruv.id || undefined}
                        data-testid="eruv-row"
                      >
                        {/* Its picture, as on its listing, and on it the
                            badge a saved place's row wears (Oct 15). */}
                        <span className="relative mr-1 shrink-0">
                          <CategoryIcon icon="" initials={initialsOf(eruv.name)} shape="square" color={color} className="h-10 w-10 text-base" sizePx={40} />
                          {isPinned(eruv.id) && <SavedBadge />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[0.96875rem] font-bold text-slate-900">{eruv.name}</span>
                          <EruvStatusLine eruv={eruv} now={now} timezone={ready.timezone} candles={ready.candles} />
                        </span>
                        <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-400" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          {/* The line between list and map: drag it to share the width
              differently, double-click it for half and half. */}
          {mapBeside && (
            <div
              {...splitHandle}
              className="group hidden cursor-col-resize touch-none items-center justify-center outline-none lg:sticky lg:top-[4.5rem] lg:flex lg:h-[min(calc(100vh-6rem),720px)]"
            >
              <span className="h-12 w-1.5 rounded-full bg-slate-300 transition-colors group-hover:bg-slate-500 group-focus-visible:bg-primary group-focus-visible:ring-2 group-focus-visible:ring-primary/40" />
            </div>
          )}
          {mapBeside && (
            <div className="relative hidden lg:sticky lg:top-[4.5rem] lg:block lg:h-[min(calc(100vh-6rem),720px)]">
              <div className="h-full transition-opacity group-data-[snap=map]/split:opacity-30">{eruvMap('h-full', () => setMapHidden(true))}</div>
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden items-center justify-center group-data-[snap=map]/split:flex">
                <span className="rounded-full bg-slate-900/85 px-4 py-2 text-[0.875rem] font-semibold text-white shadow-lg">Let go to hide the map</span>
              </div>
            </div>
          )}
        </div>
      )}

      {canAdd && (!open || column) && <AddButton phoneOnly onClick={() => setTellOpen(true)} />}
      {tellMounted && eruvPage && <TellUsSheet isOpen={tellOpen} onClose={() => setTellOpen(false)} category={eruvPage} />}

      {ready && now && open && isMobile && !column && (
        <MobileSheet isOpen onClose={closeEruv} title={open.name} titleHidden draggable>
          {openItem && eruvPage && <MapPlaceDetail item={openItem} category={eruvPage} color={color} />}
        </MobileSheet>
      )}
    </CategoryBandFrame>
  )
}
