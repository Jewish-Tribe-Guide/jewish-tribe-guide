'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import AddressInput from '@/components/intake/AddressInput'
import { CrosshairIcon, PinIcon } from '@/components/icons'
import { useHeaderCollapsed } from '@/lib/headerVisibility'
import { useOptionalCommunityRegion } from '@/lib/communityContext'
import { useOptionalLocation } from '@/lib/locationContext'
import { useScrollLock } from '@/lib/useScrollLock'
import { useIsMobile } from '@/lib/useIsMobile'
import MobileSheet from '@/components/resources/MobileSheet'

export type LocationControls = {
  address: string
  /** Null until `address` resolves to a real place — either the visitor
   *  picked an autocomplete suggestion or a listing anchor supplied it.
   *  Free-typed text with no coords is not a location: see the pill
   *  fill/label below, which deliberately don't treat it as "set". */
  coords: { lat: number; lng: number } | null
  onAddressChange: (address: string) => void
  onCoords: (coords: { lat: number; lng: number } | null) => void
  /** Whether the site-wide live GPS watch is currently running (see
   *  useLiveLocation) — updating `address`/coords continuously as the visitor
   *  moves, the same watch the map page's "live tracking" uses. */
  tracking: boolean
  geoError: string | null
  /** True when `geoError` came from a silent, mount-time auto-resume rather
   *  than the visitor pressing "Use my location" just now — see
   *  useWatchPosition's `start`. Keeps that failure out of the reopen effect
   *  below: the message still shows once the visitor opens this popover on
   *  their own, it just doesn't pop it open for them. */
  geoErrorSilent: boolean
  onStartTracking: () => void
  onStopTracking: () => void
}

type Props = {
  controls: LocationControls
}

// Header pill that anchors all distance sorting: the visitor shares their live
// location or types an address, which powers the directory's proximity sorting.
export default function LocationControl({ controls }: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const wasTracking = useRef(controls.tracking)
  // True on the mobile map screen (see MapScreen/useCollapseHeader) — the
  // header pill this popover would normally hang from is itself invisible
  // there, and the only way in is the map's own pin button next to its
  // search bar. Used below to anchor the popover under that button instead
  // of the (invisible) header.
  const collapsed = useHeaderCollapsed()
  // The actual on-screen button that opened this while collapsed (the map's
  // own pin button, passed along in the toggle event's detail — see below) —
  // used to anchor the popover directly under IT, since the header's own
  // trigger pill (this component's `ref` below) is invisible on this screen
  // and has no real position to hang a `top-full` popover from.
  const [mapAnchor, setMapAnchor] = useState<HTMLElement | null>(null)
  // Handed to useScrollLock so a touch drag that starts inside the popover
  // still works while the page behind it is locked — its own content can be
  // scrolled and the address field used as normal.
  const popoverRef = useRef<HTMLDivElement>(null)
  // A phone gets a sheet from the bottom, like Filters (board
  // location-sheet, Dec 11: "go ahead, build all three"). Typing is the
  // hard part, and the sheet puts the field right above the keyboard; its
  // dimmed backdrop also swallows the tap that closes it. MobileSheet
  // locks the page and closes on a backdrop tap itself, so the scroll lock
  // and outside-tap handler below are for a computer's box only.
  const mobile = useIsMobile()

  // The popover is anchored (absolute/fixed), not part of normal page flow,
  // so nothing stops the page or map behind it from still scrolling while
  // it's open — it would drift out from under an address the visitor is
  // mid-type into. Locked for as long as it's open, on every screen this
  // renders on, not just the collapsed map case.
  useScrollLock(open && !mobile, popoverRef)

  // Close when tapping/clicking anywhere outside the popover. Listens during
  // the CAPTURE phase, not bubble — the Google Map (mobile's Map tab) runs its
  // own gesture handling on tap that stops the event from ever bubbling up to
  // document, so a normal bubble-phase listener never saw taps on the map and
  // the popover was stuck open. Capture runs on the way down, before the
  // map's own handler gets a chance to swallow it, so this fires regardless.
  //
  // `mapAnchor` counts as "inside" too, not just `ref.current` — collapsed,
  // the button that opens this popover lives outside `ref` entirely (see
  // `mapAnchor` above), so without this a tap on THAT button read as an
  // outside click: this handler closed the popover on pointerdown, and then
  // the click's own 'jpc:toggle-location' handler immediately re-opened it
  // (toggling what it saw as still-open), so a second tap on the button
  // never actually closed anything.
  //
  // `popoverRef` counts too, separately from `ref` — collapsed, the popover
  // is portaled to `document.body` (see the render below), so it's no
  // longer a DOM descendant of `ref.current` for `.contains()` to find. Not
  // collapsed, the popover already sits inside `ref` in the DOM, so this is
  // a harmless no-op there; it's load-bearing only for the portaled case.
  //
  // The tap that closes it does nothing else (the user, Dec 11: tapping a
  // listing to close the box also opened the listing). Its click is
  // swallowed; one that never comes (a drag) frees the next click.
  useEffect(() => {
    if (!open || mobile) return
    function onDown(e: PointerEvent) {
      const target = e.target as Node
      if (ref.current?.contains(target)) return
      if (popoverRef.current?.contains(target)) return
      if (mapAnchor?.contains(target)) return
      setOpen(false)
      const swallow = (c: Event) => { c.preventDefault(); c.stopPropagation(); done() }
      const done = () => {
        document.removeEventListener('click', swallow, true)
        document.removeEventListener('pointercancel', done, true)
        document.removeEventListener('pointerdown', done, true)
      }
      document.addEventListener('click', swallow, true)
      document.addEventListener('pointercancel', done, true)
      // A later press means this one's click never came.
      setTimeout(() => document.addEventListener('pointerdown', done, true), 0)
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [open, mapAnchor, mobile])

  // Allow any component (e.g. DistanceNote) to open the picker without prop drilling.
  useEffect(() => {
    function onOpen() { setOpen(true) }
    document.addEventListener('jpc:open-location', onOpen)
    return () => document.removeEventListener('jpc:open-location', onOpen)
  }, [])

  // A second, TOGGLING variant of the same event — used by the mobile map's
  // pin button, which (unlike DistanceNote's plain "open" link) is a button
  // a visitor can tap again while the popover it opened is still up, and
  // expects that second tap to close it, the same as tapping the header pill
  // itself twice would. Its `detail.anchor` (the button's own DOM node) is
  // what lets the popover drop down under it below, instead of floating
  // detached near the bottom of the screen.
  useEffect(() => {
    function onToggle(e: Event) {
      const anchor = (e as CustomEvent<{ anchor?: HTMLElement }>).detail?.anchor
      if (anchor) setMapAnchor(anchor)
      setOpen((o) => !o)
    }
    document.addEventListener('jpc:toggle-location', onToggle)
    return () => document.removeEventListener('jpc:toggle-location', onToggle)
  }, [])

  // Closes the popover once live tracking starts — mirrors handleCoords
  // closing it once an address is picked, so either answer to "Where should
  // distances be measured from?" ends the popover the same way.
  //
  // useWatchPosition's start() sets `tracking` true optimistically, the
  // instant it's called — before the browser has actually asked the visitor
  // for permission, let alone gotten an answer — and only reverts it to false
  // once (if) the request comes back denied. So this transition alone isn't
  // "tracking actually started," it's "tracking was just requested," and
  // closing on it can close the popover moments before an error arrives with
  // nowhere left to show it. The effect below re-opens if that happens.
  useEffect(() => {
    if (controls.tracking && !wasTracking.current) setOpen(false)
    wasTracking.current = controls.tracking
  }, [controls.tracking])

  // Reopens if starting tracking just failed, so geoError (rendered below,
  // inside the popover) is never silently swallowed by the optimistic close
  // above — the visitor needs to see why, and to still have the address
  // input in front of them as the fallback. Skipped for a silent (mount-time
  // auto-resume) failure — nobody just pressed anything, so there's no
  // optimistic close to rescue and popping the popover open unprompted on
  // page load would be the surprise, not the fix (see geoErrorSilent's doc).
  // Reacting to a transition (error just occurred), so it's done while
  // rendering when either changes (React's "adjust state when a prop
  // changes"); geoErrorSilent is useLiveLocation's.
  const [errorSeen, setErrorSeen] = useState<{ error: unknown; silent: unknown }>({ error: null, silent: false })
  if (controls.geoError !== errorSeen.error || controls.geoErrorSilent !== errorSeen.silent) {
    setErrorSeen({ error: controls.geoError, silent: controls.geoErrorSilent })
    if (controls.geoError && !controls.geoErrorSilent) setOpen(true)
  }

  // Only a resolved address counts as "set" here — typed-but-unpicked text
  // stays in the input (see the AddressInput below) but isn't shown as the
  // pill's own label, which would otherwise claim a location is active when
  // there's no coordinate behind it to actually measure distances from.
  const resolvedAddress = controls.coords ? controls.address : ''
  const label = controls.tracking ? 'Live' : resolvedAddress || 'Set location'

  // When the anchor came from tapping "I'm here" on a listing, `controls.address`
  // holds that listing's NAME, not a street address — so it must not be
  // prefilled into the address box below (a name sitting in an address field
  // reads as a typo waiting to happen). Shown as its own summary row instead.
  //
  // useOptionalLocation, not useLocation: this component also renders inside
  // the admin's category preview, which supplies a hand-built `controls`
  // object and no LocationProvider at all. Null there simply means no listing
  // anchor exists to summarize.
  const location = useOptionalLocation()
  const listingAnchorName = !controls.tracking && location?.anchorListingId ? controls.address : null
  // Until the visitor sets a location, distances are from the community's
  // centre, and the address box says so as real text, not a grey hint (the
  // user, Dec 11: "it should be real since that's the real location"). It
  // replaced the "Distances from central Philadelphia" line above a
  // phone's lists. Tapping selects it, so typing replaces it; once the
  // visitor has typed (even down to nothing), the box is theirs until the
  // sheet closes, or deleting the last letter would bring the centre back.
  const region = useOptionalCommunityRegion()
  const [typed, setTyped] = useState(false)
  if (!open && typed) setTyped(false)
  const centre = region ? `Central ${region}` : ''
  const addressValue = controls.tracking ? '' : typed ? controls.address : controls.address || centre

  // Picking a real address (or typing one) means the visitor wants a fixed
  // point, not a moving one — stop live tracking first, or the very next GPS
  // tick would silently overwrite what they just typed.
  const handleCoords = (coords: { lat: number; lng: number } | null) => {
    if (controls.tracking) controls.onStopTracking()
    controls.onCoords(coords)
    if (coords) setOpen(false)
  }
  const handleAddressChange = (address: string) => {
    setTyped(true)
    if (controls.tracking) controls.onStopTracking()
    controls.onAddressChange(address)
  }

  // Shared between both popover placements below (normal vs. collapsed) —
  // same content either way, only the wrapping div's position differs.
  // A phone's sheet asks the question in its heading, so its body drops
  // the line (board location-sheet).
  const body = (question: boolean) => (
    <>
      {question && (
        <p className="mb-3 text-sm font-semibold text-slate-900">
          Where should distances be measured from?
        </p>
      )}

      {controls.tracking ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2.5">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-primary" />
            </span>
            Live — updating as you move
          </span>
          <button
            onClick={controls.onStopTracking}
            className="shrink-0 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            Stop
          </button>
        </div>
      ) : (
        <button
          onClick={controls.onStartTracking}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-primary/30 bg-primary/5 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-primary/10 active:bg-primary/20 cursor-pointer"
        >
          <PinIcon className="h-4 w-4 shrink-0" />
          Share my live location
        </button>
      )}

      {/* Two slots, each showing either its control or its own active
          state: live tracking above, "a fixed point you picked" here.
          That's why the listing anchor lands in the address input's slot
          rather than above the live button — it IS the fixed point, so
          keeping it here leaves the live option where it always sits
          instead of shuffling the order once something's set. Same
          in-place swap tracking already does with its Stop row.

          The "or enter an address" divider goes with the input: above a
          summary row it would be describing something that isn't there.
          Clearing brings both back. */}
      {listingAnchorName ? (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2.5">
          <span className="inline-flex min-w-0 items-center gap-2 text-sm font-semibold text-primary">
            <CrosshairIcon className="h-4 w-4 shrink-0" />
            <span className="truncate">{listingAnchorName}</span>
          </span>
          <button
            onClick={() => location?.clearAnchor()}
            className="shrink-0 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            Clear
          </button>
        </div>
      ) : (
        <>
          <div className="my-3 flex items-center gap-3 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-100" />
            or enter an address
            <span className="h-px flex-1 bg-slate-100" />
          </div>

          <AddressInput
            value={addressValue}
            onChange={handleAddressChange}
            onCoords={handleCoords}
            placeholder="Enter your address"
            ariaLabel="Your address"
            preferPlaceName
            selectOnFocus
            // In a phone's sheet the suggestions are rows of it, so it
            // grows to fit them; a dropdown spilled off its bottom edge.
            inlineSuggestions={!question}
          />
        </>
      )}

      {controls.geoError && <p className="mt-2 text-xs text-red-600">{controls.geoError}</p>}
    </>
  )

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        // The label span below is `hidden` (display: none, not just visually
        // hidden) once an address is set or `compact` is on, which drops it
        // from the accessibility tree along with the screen — so the button's
        // accessible name has to come from here, not from that text, or a
        // screen reader announces this control as unlabeled. Axe's
        // button-name rule caught exactly this once `compact` made the
        // hidden-label state reachable on every category screen, not only
        // after a visitor had set an address.
        aria-label={label}
        // A phone draws the pin alone in a 44pt white circle, as WhatsApp's
        // header buttons are (board phone-layout-7, Dec 11; the user dropped
        // its words in take 3). A computer keeps the pill with its words,
        // under 44px tall, so tap-44 widens where a tap lands.
        className="tap-44 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-[0_0_0_1px_rgba(15,23,42,0.07),0_2px_6px_rgba(15,23,42,0.10)] transition-all active:bg-slate-50 cursor-pointer desktop:h-auto desktop:w-auto desktop:max-w-[220px] desktop:justify-start desktop:gap-1.5 desktop:border desktop:border-slate-200 desktop:bg-white desktop:px-4 desktop:py-2 desktop:text-sm desktop:font-medium desktop:shadow-sm desktop:hover:border-slate-300 desktop:hover:shadow-md"
      >
        {/* Blue, on a phone too (the user, Dec 11: "we definitely had a blue
            theme before that feels gone"; it was near-black that morning).
            Filled once an address is set — on mobile the label text collapses
            away below (leaving just this icon), so the fill is the only
            confirmation that the address actually stuck. A solid dot takes
            over instead while live tracking — static, not pulsing, since this
            sits in the header at all times and a constant blink there was
            distracting rather than informative. */}
        {controls.tracking ? (
          <span className="flex h-6 w-6 shrink-0 items-center justify-center desktop:h-4 desktop:w-4" aria-hidden="true">
            <span className="inline-flex h-2 w-2 rounded-full bg-primary" />
          </span>
        ) : (
          <PinIcon filled={!!resolvedAddress} className="h-6 w-6 shrink-0 text-primary desktop:h-4 desktop:w-4" />
        )}
        {/* The words on a computer only. A phone's pin is filled once an
            address is set, the only sign there that it stuck. */}
        <span className="hidden truncate desktop:block">{label}</span>
      </button>

      {mobile ? (
        <MobileSheet isOpen={open} onClose={() => setOpen(false)} title="Measure distances from">
          <div className="pb-2">{body(false)}</div>
        </MobileSheet>
      ) : open && (
        // Two different anchors, not one shared position tweaked by a class:
        // the normal case is `absolute`, hanging off the trigger pill inside
        // this component's own `relative` wrapper, which is the right anchor
        // when that pill is the thing the visitor actually tapped. Collapsed,
        // that pill is invisible and the real trigger — the map's own pin
        // button — lives in a completely different part of the tree
        // (ResourceMapView), so anchoring to a wrapper here would put the
        // sheet wherever this component happens to be mounted, not where
        // that button is. `fixed`, positioned from `mapAnchor`'s own
        // measured rect (passed along on the toggle event, see above),
        // drops it directly under that button instead — same "comes down
        // under the button" behavior as the header pill's own popover, just
        // computed rather than relying on shared layout flow. Falls back to
        // a plain centered-under-the-header-strip position if this ever
        // opens collapsed without an anchor (there's currently no such path,
        // but nothing should render off-screen if one appears later).
        collapsed ? (
          // Portal straight to `document.body`, not just a `fixed` div left
          // in place — the map behind it (ResourceMapView's own fullscreen
          // wrapper) runs Google's own heavy internal compositing, and
          // z-index tuning alone proved unreliable against it: raising this
          // above the map's z-50 (even to literal 9999) sometimes still lost
          // the paint order, apparently depending on how Chromium happened
          // to squash layers on a given render — not something a z-index
          // number can force. A portal sidesteps the question entirely by
          // making this the LAST element in the DOM, body-level, so it's
          // guaranteed topmost regardless of any ancestor's stacking
          // context or the map's own layer promotion. `visible` no longer
          // needed here — portaled to `document.body`, this isn't a
          // descendant of the (invisible, while collapsed) header any more
          // for `visibility` to inherit from in the first place.
          createPortal(
            <div
              ref={popoverRef}
              className="animate-[menuIn_140ms_ease-out] fixed inset-x-3 z-50 rounded-2xl border border-slate-100 bg-white p-4 shadow-xl shadow-slate-900/10"
              style={{ top: (mapAnchor?.getBoundingClientRect().bottom ?? 64) + 8, transformOrigin: 'top center' }}
            >
              {body(true)}
            </div>,
            document.body,
          )
        ) : (
          <div
            ref={popoverRef}
            style={{ transformOrigin: 'top right' }}
            className="animate-[menuIn_140ms_ease-out] visible absolute right-0 top-full z-50 mt-2 w-[calc(100vw-2rem)] max-w-sm sm:w-80 rounded-2xl border border-slate-100 bg-white p-4 shadow-xl shadow-slate-900/10"
          >
            {body(true)}
          </div>
        )
      )}
    </div>
  )
}

