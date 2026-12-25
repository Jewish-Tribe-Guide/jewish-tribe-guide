'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import AddressInput, { PinGlyph } from '@/components/intake/AddressInput'
import LocationPinButton from '@/components/LocationPinButton'
import MobileSheet from '@/components/resources/MobileSheet'
import ActionDialog from '@/components/resources/ActionDialog'
import { useOptionalCommunityRegion } from '@/lib/communityContext'
import { useOptionalLocation } from '@/lib/locationContext'
import { useIsMobile } from '@/lib/useIsMobile'
import { loadUsed, storeUsed, usedParts, withUsed, type UsedLocation } from '@/lib/usedLocations'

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

// The location button and what it opens (boards T1 to T3, Dec 24, drawn
// from DoorDash's address sheet, which the user sent): one list. A search
// box first; "Nearby", with Use current location and the community's
// centre; then the places used before. What's typed swaps the list for
// the addresses found, as rows. The one in use is on grey and ticked.
//
// A sheet from the bottom on a phone and a window on a computer, as Add
// to You is. A sheet was tried on Dec 11 and taken back ("still janky…
// put it back to how it was before where it came from up top"): an
// iPhone's keyboard came up over it. This one opens at full height
// (MobileSheet's `tall`), so the box is at the top of the screen, above
// any keyboard, and the keyboard waits for a tap in the box. Not yet seen
// on a real iPhone.
export default function LocationControl({ controls }: Props) {
  const [open, setOpen] = useState(false)
  const wasTracking = useRef(controls.tracking)
  const mobile = useIsMobile()

  // Any component (DistanceNote) can open it without prop drilling; the
  // Map's own pin toggles it.
  useEffect(() => {
    const onOpen = () => setOpen(true)
    const onToggle = () => setOpen((o) => !o)
    document.addEventListener('jpc:open-location', onOpen)
    document.addEventListener('jpc:toggle-location', onToggle)
    return () => {
      document.removeEventListener('jpc:open-location', onOpen)
      document.removeEventListener('jpc:toggle-location', onToggle)
    }
  }, [])

  // Closes once live tracking starts, as picking an address closes it.
  // useWatchPosition's start() sets `tracking` true the instant it's
  // called, before the browser has asked for permission, and reverts it if
  // that's refused: so this is "tracking was just requested", and the
  // block below reopens it when an error follows.
  useEffect(() => {
    if (controls.tracking && !wasTracking.current) setOpen(false)
    wasTracking.current = controls.tracking
  }, [controls.tracking])

  // Reopens if starting tracking just failed, so the reason is seen and
  // the address box is there as the fallback. Not for a silent failure
  // (a mount-time auto-resume): nobody pressed anything. Done while
  // rendering, as a prop changing (React's "adjust state when a prop
  // changes").
  const [errorSeen, setErrorSeen] = useState<{ error: unknown; silent: unknown }>({ error: null, silent: false })
  if (controls.geoError !== errorSeen.error || controls.geoErrorSilent !== errorSeen.silent) {
    setErrorSeen({ error: controls.geoError, silent: controls.geoErrorSilent })
    if (controls.geoError && !controls.geoErrorSilent) setOpen(true)
  }

  // Only a resolved address counts as "set": typed text with no
  // coordinate behind it measures nothing.
  const resolvedAddress = controls.coords ? controls.address : ''

  // useOptionalLocation and the optional region: this also renders in the
  // admin's category preview, with a hand-built `controls` and no
  // providers. There, no centre row and no listing to clear.
  const location = useOptionalLocation()
  const region = useOptionalCommunityRegion()
  const centre = region ? `Central ${region}` : ''
  // With nothing set, a computer's pill says where distances count from,
  // the community's centre, not "Set location" (the user, Dec 24: "we do
  // have a location set"). Its pin stays an outline, filled only for a
  // place the visitor chose. The button is still named for what it does,
  // with the words it shows inside that name.
  const shown = controls.tracking ? 'Live' : resolvedAddress || centre || 'Set location'
  const label = !controls.tracking && !resolvedAddress && centre ? `Set location: ${centre}` : shown

  // What's typed is the box's own until a row is picked: typing changes
  // nothing that's set (it used to clear the place in use at the first
  // letter). Emptied each time it opens.
  const [query, setQuery] = useState('')
  const picked = useRef('')
  const [used, setUsed] = useState<UsedLocation[]>([])
  const [wasOpen, setWasOpen] = useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setQuery('')
      setUsed(loadUsed())
    }
  }

  /** Distances count from here: a fixed point, so live tracking stops
   *  first, or its next tick would overwrite it. */
  const setPlace = (place: UsedLocation) => {
    if (controls.tracking) controls.onStopTracking()
    controls.onAddressChange(place.label)
    controls.onCoords({ lat: place.lat, lng: place.lng })
    storeUsed(withUsed(loadUsed(), place))
    setOpen(false)
  }
  /** Back to nothing set: the community's centre. */
  const clear = () => {
    if (controls.tracking) controls.onStopTracking()
    if (location) location.clearAnchor()
    else {
      controls.onAddressChange('')
      controls.onCoords(null)
    }
    setOpen(false)
  }

  // A computer's window starts in the box. Asked for once it has drawn:
  // the window takes the focus for itself as it opens (useDialogFocus).
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open || mobile) return
    const frame = requestAnimationFrame(() => listRef.current?.querySelector('input')?.focus())
    return () => cancelAnimationFrame(frame)
  }, [open, mobile])

  const fixed = !controls.tracking && !!controls.coords
  // The place in use, when it isn't one of the used ones (a listing's
  // "I'm here", or one set before these were kept).
  const inUse = fixed && !used.some((u) => u.label === controls.address) ? [{ label: controls.address, lat: controls.coords!.lat, lng: controls.coords!.lng }] : []
  const places = [...inUse, ...used]

  const list = (
    <div ref={listRef} data-testid="location-list">
      <AddressInput
        value={query}
        onChange={(v) => {
          picked.current = v
          setQuery(v)
        }}
        // Null as letters are typed (nothing resolved yet): nothing set
        // changes. A row picked gives its coordinates, after its name.
        onCoords={(coords) => coords && setPlace({ label: picked.current, ...coords })}
        placeholder="Search for an address"
        ariaLabel="Search for an address"
        preferPlaceName
        inlineSuggestions
        searchRows
      />
      {!query.trim() && (
        <>
          <Section title="Nearby">
            <Row
              testId="location-current"
              icon={<ArrowGlyph />}
              name="Use current location"
              sub={controls.tracking ? 'Live, updating as you move' : 'Where you are now'}
              on={controls.tracking}
              onClick={controls.tracking ? undefined : controls.onStartTracking}
              right={
                controls.tracking ? (
                  <button type="button" onClick={controls.onStopTracking} className="shrink-0 cursor-pointer rounded-full border border-slate-300 bg-white px-3 py-1.5 text-[0.8125rem] font-semibold text-slate-700 hover:bg-slate-50">
                    Stop
                  </button>
                ) : undefined
              }
            />
            {controls.geoError && <p className="m-0 py-2 pl-[59px] pr-4 text-[0.8125rem] text-red-700">{controls.geoError}</p>}
            {centre && <Row testId="location-centre" icon={<PinGlyph />} name={centre} sub={!fixed && !controls.tracking ? 'Distances count from here' : 'The middle of the community'} on={!fixed && !controls.tracking} tick onClick={!fixed && !controls.tracking ? () => setOpen(false) : clear} />}
          </Section>
          {places.length > 0 && (
            <Section title="Used before">
              {places.map((u) => {
                const on = fixed && u.label === controls.address
                const { name, sub } = usedParts(u.label)
                return <Row key={u.label} testId="location-used" icon={<PinGlyph />} name={name} sub={on ? 'Distances count from here' : sub} on={on} tick onClick={() => setPlace(u)} />
              })}
            </Section>
          )}
        </>
      )}
    </div>
  )

  const done = (
    <button type="button" onClick={() => setOpen(false)} className="-my-2 -mr-2 cursor-pointer rounded-full px-3 py-2 text-[0.9375rem] font-bold text-ink hover:bg-slate-100">
      Done
    </button>
  )

  return (
    <div className="relative">
      {/* The one location button, the Map's pin too (LocationPinButton). */}
      <LocationPinButton
        tracking={controls.tracking}
        set={!!resolvedAddress}
        onClick={() => setOpen((o) => !o)}
        ariaExpanded={open}
        // The words below are display: none on a phone, which drops them
        // from the accessibility tree, so the name comes from here (axe's
        // button-name rule caught it once).
        ariaLabel={label}
        // A computer keeps the pill with its words, under 44px tall, so
        // tap-44 widens where a tap lands. Narrower than 1024 its words
        // are cut sooner: "Central Philadelphia" is longer than "Set
        // location" was, and at 820 it took the search under the 220 it
        // needs to type in (desktop-home-widths.spec.ts).
        className="desktop:h-auto desktop:w-auto desktop:max-w-[150px] desktop:min-[1024px]:max-w-[220px] desktop:justify-start desktop:gap-1.5 desktop:border desktop:border-slate-200 desktop:bg-white desktop:px-4 desktop:py-2 desktop:text-sm desktop:font-medium desktop:shadow-sm desktop:hover:border-slate-300 desktop:hover:shadow-md"
      >
        <span className="hidden truncate desktop:block">{shown}</span>
      </LocationPinButton>
      {mobile ? (
        <MobileSheet isOpen={open} onClose={() => setOpen(false)} title="Set location" action={done} draggable fit tall>
          {list}
        </MobileSheet>
      ) : (
        // At the page's top level, not inside whatever holds the button:
        // the home's side column restyles every button within it (its
        // pills' border and fill), and gave the rows boxes and took the
        // tint off the one in use. Only ever open in a browser.
        open &&
        createPortal(
          <ActionDialog isOpen onClose={() => setOpen(false)} title="Set location" action={done}>
            {/* The window pads 24 and the rows reach out 20: 4 more takes
                them to its edges. (It was 8, which pushed them 4 past and
                gave the window a sideways scroll; set-location.spec.ts.) */}
            <div className="-mx-1">{list}</div>
          </ActionDialog>,
          document.body,
        )
      )}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="-mx-5 mt-4">
      <h3 className="m-0 px-5 pb-1 text-[1.0625rem] font-extrabold text-ink">{title}</h3>
      {children}
    </section>
  )
}

/** One row of the list: an icon, a name over a line, and a line under its
 *  words (measured from DoorDash's: 66 high, the words 55 in). `on`: the
 *  one distances count from, on grey, with a tick when `tick`. */
function Row({ icon, name, sub, on = false, tick = false, right, onClick, testId }: { icon: React.ReactNode; name: string; sub?: string; on?: boolean; tick?: boolean; right?: React.ReactNode; onClick?: () => void; testId: string }) {
  const words = (
    <>
      <span className="flex w-[59px] shrink-0 items-center justify-center text-ink">{icon}</span>
      <span className="flex min-w-0 flex-1 items-center gap-3 border-b border-slate-200 py-2 pr-4">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[1rem] font-medium text-ink">{name}</span>
          {sub && <span className="truncate text-[0.875rem] text-slate-500">{sub}</span>}
        </span>
        {right}
        {on && tick && (
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px] shrink-0 text-ink">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        )}
      </span>
    </>
  )
  // Grey, not blue: what's chosen on the public site is never blue (Dec
  // 12, lessBlue.test.ts), though board T3 drew it blue.
  const frame = `flex min-h-[66px] w-full items-stretch text-left ${on ? 'bg-slate-100' : ''}`
  // A row holding its own button (Stop) isn't one itself.
  return onClick && !right ? (
    <button type="button" data-testid={testId} data-on={on || undefined} aria-pressed={on} onClick={onClick} className={`${frame} cursor-pointer ${on ? '' : 'hover:bg-slate-50'}`}>
      {words}
    </button>
  ) : (
    <div data-testid={testId} data-on={on || undefined} className={frame}>
      {words}
    </div>
  )
}

function ArrowGlyph() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" className="h-5 w-5">
      <path d="M20 4 4 11l7 2 2 7z" />
    </svg>
  )
}
