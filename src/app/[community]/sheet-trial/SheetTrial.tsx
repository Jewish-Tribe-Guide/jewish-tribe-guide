'use client'

import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Drawer } from '@base-ui/react/drawer'
import NearbyList from '@/components/map/NearbyList'
import MapPlaceDetail from '@/components/map/MapPlaceDetail'
import { useAllListings } from '@/lib/listingsContext'
import { useCategories } from '@/lib/contentContext'
import type { MapPoint } from '@/components/map/ResourceMap'

// A TRIAL (docs/one-sheet-plan.md, step 1). See page.tsx.

type Point = MapPoint & { filterId: string }

/** The list's three rests: its handle alone, half, and full. */
const LIST_RESTS: Drawer.Root.SnapPoint[] = ['64px', 0.45, 1]
/** A place opens to its buttons, then pulls to full (`openTo` today). */
const PLACE_RESTS: Drawer.Root.SnapPoint[] = ['340px', 1]

const MOVED = '[transform:translateY(calc(var(--drawer-snap-point-offset)+var(--drawer-swipe-movement-y)))]'
const POPUP = `relative flex w-full min-h-0 flex-col rounded-t-2xl bg-white outline-none touch-none shadow-[0_-4px_24px_rgba(0,0,0,0.18)] max-h-[calc(100%-var(--top-margin))] [padding-bottom:max(0px,calc(var(--drawer-snap-point-offset)+var(--drawer-swipe-movement-y)))] ${MOVED} transition-transform duration-[280ms] ease-[cubic-bezier(0.32,0.72,0,1)] data-swiping:duration-0 data-starting-style:[transform:translateY(100%)] data-ending-style:[transform:translateY(100%)]`
const HANDLE = 'flex shrink-0 touch-none cursor-grab flex-col items-center gap-1.5 py-2.5 select-none'
const CONTENT = 'min-h-0 flex-1 overflow-y-auto overscroll-contain touch-auto'

export default function SheetTrial() {
  const listings = useAllListings()
  const categories = useCategories()
  const points = useMemo<Point[]>(
    () =>
      (listings ?? []).flatMap((raw) => {
        const at = raw.geo
        return typeof at?.lat === 'number' && typeof at?.lng === 'number' ? [{ id: raw.id, lat: at.lat, lng: at.lng, name: raw.name, color: '#0f766e', filterId: raw.category, raw }] : []
      }),
    [listings],
  )
  const [rest, setRest] = useState<Drawer.Root.SnapPoint | null>(() => (typeof window !== 'undefined' && window.location.search.includes('start=half') ? LIST_RESTS[1] : LIST_RESTS[0]))
  // A place open is an entry in the browser's history, written through
  // Next's router (AGENTS.md): `?place=<id>`. The sheet opens and closes
  // at once, from state; the address follows, and a Back, a Forward or a
  // reload that changes the address moves the state.
  const router = useRouter()
  const inAddress = useSearchParams().get('place')
  const [placeId, setPlaceId] = useState<string | null>(inAddress)
  const [lastId, setLastId] = useState<string | null>(inAddress)
  const [seenAddress, setSeenAddress] = useState(inAddress)
  if (inAddress !== seenAddress) {
    setSeenAddress(inAddress)
    setPlaceId(inAddress)
    if (inAddress) setLastId(inAddress)
  }
  const place = points.find((p) => p.id === placeId) ?? null
  const last = points.find((p) => p.id === lastId) ?? null
  const openPlace = (id: string) => {
    setLastId(id)
    setPlaceId(id)
    router.push(`?place=${encodeURIComponent(id)}`, { scroll: false })
  }
  const closePlace = () => {
    setPlaceId(null)
    // Opened here: step back over its entry. Opened by a link or a reload,
    // there is none of ours to step over: the address is rewritten.
    if (openedHere) router.back()
    else router.replace('?', { scroll: false })
    setOpenedHere(false)
  }
  const [openedHere, setOpenedHere] = useState(false)
  const [editing, setEditing] = useState(false)
  const [typed, setTyped] = useState('')
  const [mounted, setMounted] = useState(false)
  // eslint-disable-next-line react-hooks/set-state-in-effect -- a trial: the switches below read the address, which the server doesn't have
  useEffect(() => setMounted(true), [])
  const [closedBy, setClosedBy] = useState('not yet')
  const [taps, setTaps] = useState(0)
  const [renders, setRenders] = useState(0)
  const category = last ? (categories ?? []).find((c) => c.id === last.filterId) : undefined
  const top = { '--top-margin': '48px' } as CSSProperties
  // Trial switches, from the address: ?modal=1, ?through=0, ?free=1.
  const q = mounted ? new URLSearchParams(window.location.search) : new URLSearchParams()
  const listModal = q.get('modal') === '1'
  const through = q.get('through') !== '0'
  const free = q.get('free') === '1'

  return (
    <main className="fixed inset-0 bg-emerald-50" data-testid="trial">
      {/* Where the map would be: live behind the list, as the Map is. */}
      <div className="p-4 text-sm text-slate-700">
        <p data-testid="trial-rows">{points.length} places</p>
        <p data-testid="trial-closed-by">A place last closed by: {closedBy}</p>
        <p data-testid="trial-rest">The list rests at: {String(rest)}</p>
        <p data-testid="trial-typed">Typed: {typed || '(nothing)'}</p>
        <button type="button" data-testid="trial-behind" className="mt-2 rounded-full bg-white px-4 py-2 shadow" onClick={() => setTaps((n) => n + 1)}>
          Behind the list: tapped {taps}
        </button>
        <button type="button" className="ml-2 rounded-full bg-white px-4 py-2 shadow" onClick={() => setRenders((n) => n + 1)}>
          Render {renders}
        </button>
      </div>

      {/* The Map's list: never closes, the page live behind it, three rests. */}
      <Drawer.Root
        open
        modal={listModal}
        disablePointerDismissal
        snapPoints={LIST_RESTS}
        {...(free ? { defaultSnapPoint: LIST_RESTS[0] } : { snapPoint: rest })}
        onSnapPointChange={(to) => {
          setRest(to)
        }}
        onOpenChange={(open, details) => {
          // It never closes: pushed past its lowest rest, it stays there.
          if (open) return
          details.cancel()
          setRest(LIST_RESTS[0])
        }}
      >
        <Drawer.Portal>
          <Drawer.Viewport className={`${through ? 'pointer-events-none' : ''} fixed inset-x-0 top-0 bottom-[var(--tab-bar-top)] z-20 flex items-end justify-center`}>
            <Drawer.Popup data-testid="trial-list" className={`pointer-events-auto ${POPUP}`} style={top} aria-label="Nearby places">
              <div className={HANDLE} data-testid="trial-list-handle">
                <span className="h-1 w-9 rounded-full bg-slate-300" aria-hidden="true" />
                <span className="text-xs font-medium text-slate-500">{points.length} places</span>
              </div>
              <Drawer.Content className={`${CONTENT} px-3 pb-6`} data-testid="trial-list-scroll">
                <NearbyList
                  points={points}
                  userLocation={null}
                  onSelectPlace={(p) => {
                    setOpenedHere(true)
                    openPlace(p.id)
                  }}
                />
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>

      {/* A place: over everything, opens to its buttons, pulls to full,
          and says how it was closed. */}
      <Drawer.Root
        open={!!place}
        snapPoints={PLACE_RESTS}
        defaultSnapPoint={PLACE_RESTS[0]}
        onOpenChange={(open, details) => {
          if (open) return
          setClosedBy(details.reason)
          closePlace()
          // Pushed down asks for the map: the list comes back lowered.
          if (details.reason === 'swipe') setRest(LIST_RESTS[0])
        }}
      >
        <Drawer.Portal>
          <Drawer.Backdrop className="fixed inset-0 z-40 bg-slate-900/40 opacity-[calc(1-var(--drawer-swipe-progress))] transition-opacity duration-[280ms] data-swiping:duration-0 data-starting-style:opacity-0 data-ending-style:opacity-0" />
          <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center">
            <Drawer.Popup data-testid="trial-place" className={POPUP} style={top} aria-label={last?.name ?? 'A place'}>
              <div className={HANDLE} data-testid="trial-place-handle">
                <span className="h-1 w-9 rounded-full bg-slate-300" aria-hidden="true" />
              </div>
              <Drawer.Content className={`${CONTENT} bg-surface`} data-testid="trial-place-scroll">
                {/* An editor over the place: a sheet inside a sheet, as tall
                    as what it holds, with a field (the keyboard). */}
                <Drawer.Root open={editing} onOpenChange={setEditing}>
                  <Drawer.Trigger data-testid="trial-edit" className="m-3 rounded-full bg-white px-4 py-2 text-sm font-semibold shadow">
                    Tell us about this place
                  </Drawer.Trigger>
                  <Drawer.Portal>
                    <Drawer.Backdrop className="fixed inset-0 z-[60] bg-slate-900/40 opacity-[calc(1-var(--drawer-swipe-progress))] transition-opacity duration-[280ms] data-swiping:duration-0 data-starting-style:opacity-0 data-ending-style:opacity-0" />
                    <Drawer.VirtualKeyboardProvider>
                      <Drawer.Viewport className="fixed inset-0 z-[70] flex items-end justify-center">
                        <Drawer.Popup data-testid="trial-editor" className="relative flex w-full flex-col rounded-t-2xl bg-white outline-none touch-none shadow-[0_-4px_24px_rgba(0,0,0,0.18)] max-h-[calc(100%-48px)] [transform:translateY(var(--drawer-swipe-movement-y))] transition-transform duration-[280ms] ease-[cubic-bezier(0.32,0.72,0,1)] data-swiping:duration-0 data-starting-style:[transform:translateY(100%)] data-ending-style:[transform:translateY(100%)]">
                          <div className={HANDLE}>
                            <span className="h-1 w-9 rounded-full bg-slate-300" aria-hidden="true" />
                          </div>
                          <Drawer.Content className="touch-auto px-4 pb-[calc(1rem+var(--drawer-keyboard-inset,0px))]">
                            <Drawer.Title className="text-base font-semibold">Tell us</Drawer.Title>
                            <label className="mt-3 block text-sm text-slate-600">
                              What changed?
                              <textarea data-testid="trial-field" value={typed} onChange={(e) => setTyped(e.target.value)} rows={3} className="mt-1 block w-full rounded-xl border border-slate-300 p-3 text-base" />
                            </label>
                            <Drawer.Close data-testid="trial-editor-done" className="mt-3 rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white">
                              Done
                            </Drawer.Close>
                          </Drawer.Content>
                        </Drawer.Popup>
                      </Drawer.Viewport>
                    </Drawer.VirtualKeyboardProvider>
                  </Drawer.Portal>
                </Drawer.Root>
                {last?.raw && category && <MapPlaceDetail key={last.id} item={last.raw} category={category} color={last.color} />}
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
    </main>
  )
}
