'use client'

import { useMemo, useState, type CSSProperties } from 'react'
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
  const [place, setPlace] = useState<Point | null>(null)
  const [last, setLast] = useState<Point | null>(null)
  const [closedBy, setClosedBy] = useState('not yet')
  const [taps, setTaps] = useState(0)
  const [renders, setRenders] = useState(0)
  const category = last ? (categories ?? []).find((c) => c.id === last.filterId) : undefined
  const top = { '--top-margin': '48px' } as CSSProperties
  // Trial switches, from the address: ?modal=1, ?through=0, ?free=1.
  const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search)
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
                    setLast(p as Point)
                    setPlace(p as Point)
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
          setPlace(null)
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
                {last?.raw && category && <MapPlaceDetail key={last.id} item={last.raw} category={category} color={last.color} />}
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
    </main>
  )
}
