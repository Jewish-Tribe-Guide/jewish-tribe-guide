'use client'

import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type KeyboardEvent as KeyEvent, type ReactNode } from 'react'
import { Drawer } from '@base-ui/react/drawer'
import NearbyList, { type NearbyEruv } from './NearbyList'
import MapPlaceDetail from './MapPlaceDetail'
import { namesPlace } from '@/lib/mapPlace'
import BackIconButton from '@/components/BackIconButton'
import type { HostedEditor } from '@/components/resources/ListingEditor'
import type { MapPoint } from './ResourceMap'
import type { CategoryConfig } from '@/lib/categories'
import type { SearchFound } from '@/lib/askSearch'
import type { DirectoryResource } from '@/types'
import { useIsMobile } from '@/lib/useIsMobile'

type Point = MapPoint & { filterId: string; raw?: DirectoryResource }

// ─────────────────────────────────────────────────────────────────────────
// The phone Map's sheet: one sheet, as the map apps have it (the owner,
// Dec 29: "let's make the map one sheet").
//
// It never closes. It rests at three heights: its handle alone, part way,
// and the whole screen under the search. The list is always in it; a place
// (or an eruv) takes the list's spot, with an ✕ that puts the list back
// where it was. Pulling it down only lowers it, so the ✕ is the place's
// way out: the other sheets have none, because pulling them down closes
// them.
//
// Until Dec 29 a place opened in a second sheet over this one (Dec 13),
// which slid out of sight under it. A place opened from the list had no
// way back that could be seen, and pushing the place down needed a stopgap
// to leave the list lowered without a bounce (Dec 28). Both went with the
// second sheet.
//
// It is Base UI's Drawer (docs/one-sheet-plan.md): the library moves it by
// a CSS variable on a transform, and React hears only where it landed. The
// hand-written one changed its height from React state on every finger
// movement: 32 frames a second with the processor slowed 4 times.
// ─────────────────────────────────────────────────────────────────────────

const PEEK_PX = 64
/** Room left over the sheet at its tallest, for the Map's search row. */
const TOP_INSET_PX = 76
/** Part way: the list leaves most of the map; a place needs more, for its
 *  buttons to show (Dec 12: at less, a shorter phone cut them off). */
const LIST_PART = 0.45
const PLACE_PART = 0.62
type Level = 0 | 1 | 2
const restsFor = (place: boolean): Drawer.Root.SnapPoint[] => [`${PEEK_PX}px`, place ? PLACE_PART : LIST_PART, 1]

/** Held still until the sheet is all the way up, so a swipe on it lifts
 *  the sheet before it scrolls (Sheet.tsx's rule, and the old sheet's). */
const SCROLLS_WHEN_UP = 'touch-none overflow-y-hidden group-data-expanded/sheet:touch-auto group-data-expanded/sheet:overflow-y-auto overscroll-contain'

type Props = {
  points: Point[]
  userLocation: { lat: number; lng: number } | null
  onViewListing?: (categoryId: string, listingId: string) => void
  /** Looked up by a selected point's filterId to render its full detail panel
   *  — same category config the directory pages use, so fields/hours/tags
   *  render identically. */
  categories: CategoryConfig[]
  /** What the map's search matched on a listing, by id, for its detail
   *  panel to mark (see PlaceDetailBody's `found`). */
  foundOn?: (listingId: string | undefined) => SearchFound | null
  /** Measured px height of the map box this sheet overlays: what the
   *  heights reported upward are worked out from. */
  containerHeight: number
  /** Reports the currently-selected place (or null) upward — ResourceMapView
   *  forwards this to ResourceMap so it can highlight the matching marker,
   *  making it clear which listing on the map the sheet is showing. `frame`
   *  says whether this selection should also reframe the map's camera (a
   *  list row tap) or leave it where it was (a pin tapped on the map). */
  onSelectionChange?: (point: Point | null, frame?: boolean) => void
  /** Reports the sheet's settled px height upward — ResourceMapView
   *  forwards this to ResourceMap so it can center a newly selected pin
   *  within the visible strip of map ABOVE the sheet. */
  onHeightChange?: (px: number) => void
  /** What a selected point that isn't a listing shows (an eruv opened from
   *  the Eruvim layer), given the way back. Null for anything else. */
  renderOther?: (point: Point, back: () => void) => ReactNode
  /** The eruvim on the map, listed first, before any places (NearbyList). */
  eruvim?: NearbyEruv[]
  onSelectEruv?: (id: string) => void
  /** What the list says when it's empty (NearbyList's own `empty`). */
  empty?: ReactNode
}

export type MobileNearbySheetHandle = {
  /** Selects a place, raising the sheet part way only if it's lowered —
   *  called when a marker is tapped directly on the map, so a pin tap and a
   *  list-row tap land in the same spot. `frame` defaults to true; pass
   *  false for a pin tapped on the map, so the camera stays put. */
  selectPoint: (point: Point, frame?: boolean) => void
  /** Puts the place away without moving the sheet — a second tap on the
   *  pin that's already selected. */
  deselectPoint: () => void
  /** Lowers the sheet and puts any place away — clearing the search box,
   *  or a tap on empty map while a place shows. */
  collapse: () => void
  /** Lowers the sheet WITHOUT putting the place away — while the visitor
   *  types in the search box. */
  lower: () => void
  /** Puts any place away and raises a lowered sheet part way — a search
   *  that narrows to several results. */
  raise: () => void
}

const MobileNearbySheet = forwardRef<MobileNearbySheetHandle, Props>(function MobileNearbySheet(
  { points, userLocation, onViewListing, categories, foundOn, containerHeight, onSelectionChange, onHeightChange, renderOther, eruvim, onSelectEruv, empty },
  ref,
) {
  const [level, setLevel] = useState<Level>(0)
  const [selected, setSelected] = useState<Point | null>(null)
  // Edit listing turns the place into its editor, where it stands (the
  // owner, Dec 29: "the behind the scenes of the listing"), as a phone's
  // listing page does: the sheet draws its title, its one Back and its
  // Send.
  const [editor, setEditor] = useState<HostedEditor | null>(null)
  const [sendSlot, setSendSlot] = useState<HTMLElement | null>(null)
  const levelRef = useRef<Level>(0)
  useEffect(() => {
    levelRef.current = level
  }, [level])
  // Where the sheet rested when a place opened, and when its editor did:
  // leaving either puts it back there. The ✕ from a pin tapped over a
  // lowered sheet returns to the map, not to a list nobody asked for, as
  // in Apple Maps (the owner, Dec 29).
  const restBeforePlace = useRef<Level | null>(null)
  const restBeforeEditor = useRef<Level | null>(null)
  const hasPlace = selected !== null
  useEffect(() => {
    if (hasPlace || restBeforePlace.current === null) return
    setLevel(restBeforePlace.current)
    restBeforePlace.current = null
  }, [hasPlace])
  const editing = editor !== null
  useEffect(() => {
    if (editing) {
      if (restBeforeEditor.current !== null) return
      restBeforeEditor.current = levelRef.current
      setLevel(2)
    } else if (restBeforeEditor.current !== null) {
      // The place put away with it: that return (above) is the one kept.
      if (hasPlace) setLevel(restBeforeEditor.current)
      restBeforeEditor.current = null
    }
  }, [editing, hasPlace])
  // Read via a ref, like ResourceMap's own callback props, so this effect
  // only re-fires when the selection itself changes, not on every parent
  // render that happens to pass a new inline function identity.
  const onSelectionChangeRef = useRef(onSelectionChange)
  useEffect(() => {
    onSelectionChangeRef.current = onSelectionChange
  }, [onSelectionChange])
  // Set synchronously by selectPlace, just before setSelected — by the time
  // this effect runs (after the resulting commit), it already holds the
  // frame decision for whichever selection just landed.
  const selectedFrameRef = useRef(true)
  useEffect(() => {
    onSelectionChangeRef.current?.(selected, selectedFrameRef.current)
  }, [selected])

  const selectedCategory = selected ? categories.find((c) => c.id === selected.filterId) : undefined
  const listing = selected && selected.raw && selectedCategory ? { item: selected.raw, category: selectedCategory, color: selected.color } : null
  const other = selected && !selected.raw ? (renderOther?.(selected, clearSelection) ?? null) : null
  const place = !!(listing || other)
  // The place the sheet draws, a moment longer than it is selected: put
  // away, it fades out over the list while everything else (the address,
  // the list's reach, the sheet's rests) has already moved on. Tapped, it
  // fades in over the list. Until Dec 29 the two swapped in one frame (the
  // owner: "it might pop up instead of transition").
  const [shown, setShown] = useState<Point | null>(null)
  if (selected && place && shown?.id !== selected.id) setShown(selected)
  const leaving = !place && shown !== null
  useEffect(() => {
    if (!leaving) return
    // If the fade's end is never heard (a tab in the background).
    const late = setTimeout(() => setShown(null), 600)
    return () => clearTimeout(late)
  }, [leaving])
  const drawn = place && selected ? selected : shown
  const drawnCategory = drawn ? categories.find((c) => c.id === drawn.filterId) : undefined
  const drawnListing = place ? listing : drawn && drawn.raw && drawnCategory ? { item: drawn.raw, category: drawnCategory, color: drawn.color } : null
  const drawnOther = place ? other : drawn && !drawn.raw ? (renderOther?.(drawn, clearSelection) ?? null) : null
  const rests = restsFor(place)

  // Report the settled height upward. Capped at part way even when the
  // sheet is all the way up: a place picked then leaves only a sliver of
  // map above it, and "centred in what's left" would cram the pin into the
  // top of the screen; the visitor lowers the sheet to see it anyway.
  const onHeightChangeRef = useRef(onHeightChange)
  useEffect(() => {
    onHeightChangeRef.current = onHeightChange
  }, [onHeightChange])
  const partPx = Math.max(PEEK_PX, Math.round(containerHeight * (place ? PLACE_PART : LIST_PART)))
  const settledHeight = level === 0 ? PEEK_PX : partPx
  useEffect(() => {
    onHeightChangeRef.current?.(settledHeight)
    // level too: a new rest is reported even at the same height.
  }, [level, containerHeight, settledHeight])

  // Selecting a place gets its own history entry, so a swipe-back/browser-
  // back gesture returns to the list instead of leaving the map screen
  // entirely. Only pushed on the null → selected transition: tapping a
  // DIFFERENT place while one's already open swaps it in place — "back"
  // means "back to the list", one step. MapPlaceDetail's own Edit/Report
  // forms push a second, nested entry the same way.
  useEffect(() => {
    function onPopState(e: PopStateEvent) {
      if ((e.state as { mapSheetOpen?: boolean } | null)?.mapSheetOpen) return
      setSelected(null)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  function selectPlace(point: Point, frame = true) {
    selectedFrameRef.current = frame
    // Not when this entry has it already, or the address names the place
    // (a reload with one open): a second entry made Back need two presses
    // (Nov 18).
    const here = (window.history.state as { mapSheetOpen?: boolean } | null)?.mapSheetOpen || namesPlace(new URLSearchParams(window.location.search).get('place'), point)
    if (selected === null && !here) history.pushState({ ...(window.history.state ?? {}), mapSheetOpen: true }, '')
    if (selected === null) restBeforePlace.current = levelRef.current
    setSelected(point)
    // Only raise a lowered sheet: at part way or up, picking a place
    // doesn't move it, as in the map apps.
    setLevel((prev) => (prev === 0 ? 1 : prev))
  }

  // Leaving the place undoes the history entry selectPlace pushed instead
  // of clearing `selected` directly — history.back() is what fires the
  // popstate listener above, which is the one place that clears it, so a
  // real swipe-back and the ✕ go through the same path.
  function clearSelection() {
    if ((window.history.state as { mapSheetOpen?: boolean } | null)?.mapSheetOpen) return history.back()
    // No entry of its own to step back over (a reload with a place open).
    setSelected(null)
  }

  function collapse() {
    if (restBeforePlace.current !== null) restBeforePlace.current = 0
    clearSelection()
    setLevel(0)
  }

  function raise() {
    // A new search that resolves to several results shows that list, not
    // an old place's card from before it.
    if (restBeforePlace.current !== null) restBeforePlace.current = Math.max(1, restBeforePlace.current) as Level
    clearSelection()
    setLevel((prev) => (prev === 0 ? 1 : prev))
  }

  useImperativeHandle(ref, () => ({ selectPoint: selectPlace, deselectPoint: clearSelection, collapse, lower: () => setLevel(0), raise }))

  // A count, not "nearby" (near nothing with no location set), and no
  // "drag up": the handle says that (Nov 18).
  const peekLine = selected && place
    ? // A place showing, lowered: which, since none of it shows.
      selected.name
    : eruvim && eruvim.length > 0
      ? // The eruvim lead the list, places or none (Oct 15).
        `${eruvim.length} ${eruvim.length === 1 ? 'eruv' : 'eruvim'}${points.length > 0 ? ` · ${points.length} place${points.length !== 1 ? 's' : ''}` : ''}`
      : `${points.length} place${points.length !== 1 ? 's' : ''}`

  // The handle from a keyboard, and a tap on it (item 61, Nov 22): Enter or
  // Space as a tap (lowered, part way, up, then round), the arrows one step.
  function step(to: number) {
    setLevel(Math.max(0, Math.min(2, to)) as Level)
  }
  const pressedAt = useRef<number | null>(null)
  function onHandleKeyDown(e: KeyEvent) {
    const to = e.key === 'ArrowUp' ? level + 1 : e.key === 'ArrowDown' ? level - 1 : e.key === 'Enter' || e.key === ' ' ? (level + 1) % 3 : null
    if (to === null) return
    e.preventDefault()
    step(to)
  }

  // Escape puts a place away, wherever the focus is (the second sheet a
  // place had until Dec 29 did): from a keyboard there is the ✕ too.
  useEffect(() => {
    if (!selected) return
    const onKey = (e: KeyboardEvent) => {
      // Not held back by `defaultPrevented`: the library takes Escape for
      // itself first (to close, which this sheet never does).
      if (e.key !== 'Escape') return
      // A dialog over the place (its editor's, Tell us) has its own Escape.
      if ((e.target as Element | null)?.closest?.('[role="dialog"]:not([data-testid="map-sheet"])')) return
      // In its editor, a step back, as the ‹ is.
      if (editor) return editor.back()
      clearSelection()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected, editor])

  // A phone's alone: a computer has the sidebar. Not drawn at all there
  // (hidden, the library's focus guards were still in the page, which an
  // accessibility check rightly flagged).
  const phone = useIsMobile()
  // Put at its rest without being seen to travel there. Its first frame
  // is at the top of its box, before the library has said how far down
  // its rest is, and with its glide on it was seen sliding down to its
  // handle each time the Map opened (the owner, Dec 29: "when I go to map
  // I see the bottom sheet going down"; the Map's own fade had covered
  // it until that came off the same day). Unseen and without the glide
  // for its first two frames.
  const [placed, setPlaced] = useState(false)
  useEffect(() => {
    if (!phone) return
    let second = 0
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setPlaced(true))
    })
    return () => {
      cancelAnimationFrame(first)
      cancelAnimationFrame(second)
    }
  }, [phone])

  // Drawn inside the map's own box, where it has always been: over the
  // map, under the search row and the tab bar, sized by the box. At the top
  // of the page it sat under the Map's own layer, and a tap on it landed on
  // the map.
  const [box, setBox] = useState<HTMLElement | null>(null)

  return (
    <>
    <span ref={(el) => setBox(el?.parentElement ?? null)} hidden />
    <Drawer.Root
      open={phone}
      // The map behind it stays live: nothing dimmed, nothing out of reach.
      modal={false}
      disablePointerDismissal
      snapPoints={rests}
      snapPoint={rests[level]}
      // A flick moves it one stop and never past the middle one. Left to
      // itself the library lands a let-go sheet on the stop nearest where
      // the finger left it plus 300px for each px/ms of its speed, so a
      // quick flick down from all the way up went to its lowest stop, past
      // part way (measured Dec 30). This is the library's own switch for
      // it: where it lands goes by how far it was dragged. The rule is
      // Material's for a bottom sheet (a slow let-go to the nearest stop,
      // a flick one stop), taken for what Google Maps does: Google's own
      // sheet was not watched.
      snapToSequentialPoints
      onSnapPointChange={(to, details) => {
        // Pulled down past its lowest rest, the library asks to close it
        // by naming no rest. It never closes: that is refused here, which
        // is where the library looks before it starts closing, and it
        // rests lowered instead.
        if (to === null) {
          details.cancel()
          setLevel(0)
          return
        }
        const at = rests.indexOf(to)
        if (at >= 0) setLevel(at as Level)
      }}
      onOpenChange={(open, details) => {
        // It never closes, whatever asks. Escape is the place's (above).
        if (open) return
        details.cancel()
      }}
    >
      <Drawer.Portal container={box}>
        {/* Only the sheet itself takes a touch: the map shows above it. */}
        {/* Clipped, not hidden: the part of the sheet below the screen is
            no room to scroll into. The browser brought a row there into
            view by scrolling the map's box (a keyboard's Tab, a test's
            click), which left the sheet 215px up over a blank band. */}
        <Drawer.Viewport className="pointer-events-none absolute inset-0 z-20 flex items-end justify-center overflow-clip desktop:hidden">
          <Drawer.Popup
            data-testid="map-sheet"
            data-level={level}
            aria-label={place && selected ? selected.name : 'Nearby places'}
            style={{ '--top-margin': `${TOP_INSET_PX}px` } as CSSProperties}
            // One colour, list or place (the owner, Dec 29: "the listing
            // color being different than list"): in dark mode what is in a
            // sheet sits on the sheet's grey, its boxes a step lighter
            // (`data-raised`, globals.css).
            data-raised
            className={`group/sheet pointer-events-auto relative flex h-[calc(100%-var(--top-margin))] w-full min-h-0 flex-col rounded-t-2xl bg-white shadow-[0_-4px_24px_rgba(0,0,0,0.18)] outline-none touch-none [padding-bottom:max(0px,calc(var(--drawer-snap-point-offset)+var(--drawer-swipe-movement-y)))] [transform:translateY(calc(var(--drawer-snap-point-offset)+var(--drawer-swipe-movement-y)))] ${placed ? 'transition-transform duration-[280ms] ease-[cubic-bezier(0.32,0.72,0,1)] data-swiping:duration-0' : 'invisible'}`}
          >
            <Drawer.Title className="sr-only">{place && selected ? selected.name : 'Nearby places'}</Drawer.Title>
            <div
              onKeyDown={onHandleKeyDown}
              // A tap steps it up; the end of a drag is not a tap.
              onPointerDown={(e) => {
                pressedAt.current = e.clientY
              }}
              onClick={(e) => {
                if (pressedAt.current !== null && Math.abs(e.clientY - pressedAt.current) > 8) return
                step((level + 1) % 3)
              }}
              tabIndex={0}
              role="button"
              aria-expanded={level !== 0}
              // Lowered, its name starts with the line it shows, so someone
              // who says what they see (voice control) reaches it (WCAG
              // 2.5.3; axe 4.14 flags it, Nov 20).
              aria-label={level === 0 ? `${peekLine}. Expand nearby list` : 'Drag to resize nearby list'}
              // Lowered, the handle is the whole sheet: its line says
              // what's in it.
              style={level === 0 ? { minHeight: PEEK_PX } : undefined}
              className="flex shrink-0 cursor-grab touch-none flex-col items-center gap-1.5 py-2.5 select-none active:cursor-grabbing"
            >
              <span className="h-1 w-9 rounded-full bg-slate-300" aria-hidden="true" />
              {level === 0 && (
                <span className="max-w-full truncate px-4 text-xs font-medium text-slate-500" data-testid="sheet-peek-line">
                  {peekLine}
                </span>
              )}
            </div>
            {editor && level !== 0 && (
              <div data-testid="map-editor-head" className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 pb-2">
                <span>
                  <BackIconButton onClick={editor.back} />
                </span>
                <span className="min-w-0 truncate text-center text-base font-semibold text-slate-900">{editor.title}</span>
              </div>
            )}
            {/* Clipped: a place rises into it from its foot (below). */}
            <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
              {/* The list stays where it is under a place, scrolled where
                  it was, so the ✕ returns to the same spot. */}
              <Drawer.Content
                data-testid="sheet-scroll"
                aria-hidden={place ? true : undefined}
                inert={place ? true : undefined}
                className={`min-h-0 flex-1 px-3 pb-3 ${SCROLLS_WHEN_UP}`}
              >
                <NearbyList points={points} userLocation={userLocation} onViewListing={onViewListing} onSelectPlace={selectPlace} eruvim={eruvim} onSelectEruv={onSelectEruv} empty={empty} />
              </Drawer.Content>
              {drawn && (drawnListing || drawnOther) && (
                <div
                  key={drawn.id}
                  data-testid="place-scroll"
                  data-leaving={leaving ? '' : undefined}
                  aria-hidden={leaving ? true : undefined}
                  inert={leaving ? true : undefined}
                  onAnimationEnd={(e) => {
                    if (leaving && e.target === e.currentTarget) setShown(null)
                  }}
                  // It rises from the foot of the sheet over the list, from
                  // a row or a pin alike, and goes back down on ✕ (the
                  // owner, Dec 30, of Google Maps: "it slides up when you
                  // click a place within the bottom sheet"): one motion,
                  // on the site's slide timing. It cross-faded until then.
                  // Plain keyframes on this layer: the library moves the
                  // sheet, not what is in it, and a view transition is
                  // drawn over the whole page, unclipped by the sheet, so
                  // the place would rise from under the tab bar.
                  className={`absolute inset-0 px-3 pb-3 bg-surface ${SCROLLS_WHEN_UP} ${leaving ? 'pointer-events-none animate-[sheetDown_var(--slide-time)_var(--slide-ease)_both]' : 'animate-[sheetUp_var(--slide-time)_var(--slide-ease)]'}`}
                >
                  {/* One ✕, however the place was opened: from the list or
                      by its pin (the owner, Dec 29). Away while its editor
                      is open: the ‹ above is the one way out of that. */}
                  <div className={`sticky top-0 z-10 flex h-0 justify-end ${editing || leaving ? 'hidden' : ''}`}>
                    <button
                      type="button"
                      onClick={clearSelection}
                      aria-label="Close"
                      data-testid="place-close"
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/90 text-slate-600 shadow-[0_1px_4px_rgba(15,23,42,0.18)] hover:text-slate-900"
                    >
                      <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                  {drawnListing ? (
                    <div data-testid="map-listing">
                      <MapPlaceDetail item={drawnListing.item} category={drawnListing.category} color={drawnListing.color} found={foundOn?.(drawnListing.item.id) ?? null} onEditor={setEditor} editorTitleByHost editorSendSlot={sendSlot} slides />
                    </div>
                  ) : (
                    drawnOther
                  )}
                </div>
              )}
            </div>
            {/* The editor's Send, pinned to the sheet's foot. */}
            {editing && level !== 0 && <div ref={setSendSlot} data-testid="map-editor-foot" data-sheet-foot className="shrink-0 border-t border-slate-200 px-3 py-3 empty:hidden" />}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
    </>
  )
})

export default MobileNearbySheet
