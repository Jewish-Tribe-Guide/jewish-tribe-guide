// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRef } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import type { MapPoint } from './ResourceMap'
import type { DirectoryResource } from '@/types'
import MobileNearbySheet, { type MobileNearbySheetHandle } from './MobileNearbySheet'

type Point = MapPoint & { filterId: string; raw?: DirectoryResource }

// NearbyList/MapPlaceDetail are covered by their own tests. Stubbed here so
// this file exercises only what's actually MobileNearbySheet's own job: the
// selected-place state machine and the history push/pop wired around it —
// see selectPlace/clearSelection's own comments for why that exists (a
// swipe-back on the real place detail used to leave the map screen
// entirely, for lack of any history entry to pop instead).
vi.mock('./NearbyList', () => ({
  default: ({ points, onSelectPlace }: { points: Point[]; onSelectPlace?: (p: Point) => void }) => (
    <div>
      {points.map((p) => (
        <button key={p.id} onClick={() => onSelectPlace?.(p)}>
          select {p.name}
        </button>
      ))}
    </div>
  ),
}))
// A phone: the sheet is a phone's alone (a computer has the sidebar).
const screenIs = vi.hoisted(() => ({ phone: true }))
vi.mock('@/lib/useIsMobile', () => ({ useIsMobile: () => screenIs.phone }))
vi.mock('./MapPlaceDetail', () => ({
  default: ({ item, onBack, found, onEditor }: { item: Point; onBack: () => void; found?: { items: { tag: string }[] } | null; onEditor?: (e: { back: () => void; label: string; changed: boolean; title: string } | null) => void }) => (
    <div>
      <p>detail for {item.name}</p>
      {found && <p>marked {found.items.map((m) => m.tag).join(', ')}</p>}
      <button onClick={onBack}>Back to list</button>
      {/* Its Edit listing: the editor it then hosts in whatever holds it. */}
      <button onClick={() => onEditor?.({ back: () => onEditor(null), label: 'Back', changed: false, title: 'Edit listing' })}>open the editor</button>
    </div>
  ),
}))

const category = makeCategory({ id: 'grocery' })
// What still opens inside the map's own sheet: anything not a listing (an
// eruv), drawn by renderOther.
const renderOther = (p: { name: string }) => <p>other for {p.name}</p>
const point: Point = {
  id: 'p1',
  lat: 0,
  lng: 0,
  name: 'Goldi Market',
  color: '#000',
  filterId: 'grocery',
  raw: makeListing({ id: 'p1', name: 'Goldi Market' }),
}

const eruvPoint: Point = { id: 'e1', lat: 0, lng: 0, name: 'North Eruv', color: '#000', filterId: 'eruv' }

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  // jsdom's History is a live, module-level object — reset so one test's
  // pushed entries can't leak into the next one's assertions.
  window.history.replaceState(null, '')
})

// A place put away fades out over the list before it goes. jsdom runs no
// animation, so its end is said here, under both names: jsdom has no
// AnimationEvent, and React then listens for the old prefixed one.
const faded = () => {
  const layer = screen.getByTestId('place-scroll')
  fireEvent.animationEnd(layer)
  if (layer.isConnected) fireEvent(layer, new Event('webkitAnimationEnd', { bubbles: true }))
}

describe('MobileNearbySheet', () => {
  // The owner, Dec 29, on a place tapped in the list: "it might pop up
  // instead of transition". The place and the list swapped in one frame.
  it('a place rises over the list, and put away, goes back down over it before it goes', async () => {
    const user = userEvent.setup()
    render(<MobileNearbySheet points={[point]} userLocation={null} categories={[category]} containerHeight={600} />)
    await user.click(screen.getByRole('button', { name: /Expand nearby list/ }))
    await user.click(screen.getByRole('button', { name: /select Goldi Market/ }))
    const layer = screen.getByTestId('place-scroll')
    expect(layer.className).toContain('animate-[sheetUp_')
    expect(layer).not.toHaveAttribute('data-leaving')

    act(() => {
      window.history.replaceState(null, '')
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
    })
    // Still drawn, going down, and out of the way: the list is in reach at
    // once, the ✕ is gone, and nothing in the place can be tapped or read.
    expect(screen.getByTestId('place-scroll')).toBe(layer)
    expect(layer).toHaveAttribute('data-leaving')
    expect(layer.className).toContain('animate-[sheetDown_')
    expect(layer).toHaveAttribute('inert')
    expect(screen.getByTestId('sheet-scroll')).not.toHaveAttribute('inert')
    expect(screen.getByTestId('place-close').parentElement).toHaveClass('hidden')
    expect(screen.getByText('detail for Goldi Market')).toBeInTheDocument()

    faded()
    expect(screen.queryByTestId('place-scroll')).toBeNull()
  })

  it('a place tapped while another is fading away shows at once, not the one that left', async () => {
    const user = userEvent.setup()
    const second: Point = { ...point, id: 'p2', name: 'Second Place', raw: makeListing({ id: 'p2', name: 'Second Place' }) }
    render(<MobileNearbySheet points={[point, second]} userLocation={null} categories={[category]} containerHeight={600} />)
    await user.click(screen.getByRole('button', { name: /select Goldi Market/ }))
    act(() => {
      window.history.replaceState(null, '')
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
    })
    await user.click(screen.getByRole('button', { name: /select Second Place/ }))
    expect(screen.getByText('detail for Second Place')).toBeInTheDocument()
    expect(screen.queryByText('detail for Goldi Market')).toBeNull()
    expect(screen.getByTestId('place-scroll')).not.toHaveAttribute('data-leaving')
  })

  it('is not drawn at all on a computer, which has the sidebar', () => {
    screenIs.phone = false
    try {
      render(<MobileNearbySheet points={[point]} userLocation={null} categories={[category]} containerHeight={600} />)
      expect(screen.queryByTestId('map-sheet')).toBeNull()
      expect(document.querySelector('[data-base-ui-focus-guard]')).toBeNull()
    } finally {
      screenIs.phone = true
    }
  })

  // ── One sheet (the owner, Dec 29: "let's make the map one sheet") ────
  // A place opened in a second sheet over this one from Dec 13, which went
  // out of sight under it. A place opened from the list had no way back
  // that could be seen, and pushing it down needed a stopgap to leave the
  // list lowered. Now the place takes the list's spot in the one sheet.

  it('a place takes the list’s spot in the same sheet, and the list stays under it where it was', async () => {
    const user = userEvent.setup()
    render(<MobileNearbySheet points={[point]} userLocation={null} categories={[category]} containerHeight={600} />)
    const sheet = screen.getByTestId('map-sheet')
    const list = screen.getByTestId('sheet-scroll')
    expect(list).not.toHaveAttribute('inert')

    await user.click(screen.getByRole('button', { name: /select Goldi Market/ }))

    // One sheet: the place is in it, and there is no other dialog.
    expect(sheet).toContainElement(screen.getByText('detail for Goldi Market'))
    expect(screen.getAllByRole('dialog', { hidden: true })).toHaveLength(1)
    // The list is the same element, out of reach while the place shows:
    // nothing is thrown away, so nothing has to be put back.
    expect(screen.getByTestId('sheet-scroll')).toBe(list)
    expect(list).toHaveAttribute('inert')
    expect(screen.getByTestId('place-scroll')).not.toBe(list)
  })

  it('has one ✕ on a place, which steps back over the place’s entry; none on the list', async () => {
    const user = userEvent.setup()
    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    render(<MobileNearbySheet points={[point]} userLocation={null} categories={[category]} containerHeight={600} />)
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()

    await user.click(screen.getByRole('button', { name: /select Goldi Market/ }))
    await user.click(screen.getByRole('button', { name: 'Close' }))

    expect(backSpy).toHaveBeenCalled()
    // Mocked no-op above, so no popstate fired: the place staying put
    // confirms the ✕ went through the browser, as a swipe-back does, and
    // didn't also clear its own state.
    expect(screen.getByText('detail for Goldi Market')).toBeInTheDocument()
  })

  it('the ✕ is the same however the place was opened: from the list, or by its pin', async () => {
    const handle = createRef<MobileNearbySheetHandle>()
    render(<MobileNearbySheet ref={handle} points={[point]} userLocation={null} categories={[category]} containerHeight={600} />)
    act(() => handle.current!.selectPoint(point, false))
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
  })

  it('Back from a place shows the list again, in reach, at the height the sheet was', async () => {
    const user = userEvent.setup()
    render(<MobileNearbySheet points={[point]} userLocation={null} categories={[category]} containerHeight={600} />)
    // The list is up, as it is for anyone who can tap a row in it.
    await user.click(screen.getByRole('button', { name: /Expand nearby list/ }))
    await user.click(screen.getByRole('button', { name: /select Goldi Market/ }))
    expect(screen.getByTestId('map-sheet')).toHaveAttribute('data-level', '1')
    act(() => {
      window.history.replaceState(null, '')
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
    })
    faded()
    expect(screen.queryByText('detail for Goldi Market')).toBeNull()
    expect(screen.getByTestId('sheet-scroll')).not.toHaveAttribute('inert')
    expect(screen.getByTestId('map-sheet')).toHaveAttribute('data-level', '1')
  })

  // The owner, Dec 29, beside Apple Maps: "if you click on a place from the
  // map and then hitting an x ... it doesn't go to list". Ours left the
  // list standing part way up, which nobody had asked for.
  it('putting away a place opened by its pin over a lowered sheet returns to the map: the sheet lowered again', () => {
    const handle = createRef<MobileNearbySheetHandle>()
    render(<MobileNearbySheet ref={handle} points={[point]} userLocation={null} categories={[category]} containerHeight={600} />)
    const sheet = screen.getByTestId('map-sheet')
    expect(sheet).toHaveAttribute('data-level', '0')
    act(() => handle.current!.selectPoint(point, false))
    expect(sheet).toHaveAttribute('data-level', '1')
    act(() => {
      window.history.replaceState(null, '')
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
    })
    faded()
    expect(screen.queryByText('detail for Goldi Market')).toBeNull()
    expect(sheet).toHaveAttribute('data-level', '0')
  })

  it('a search that narrows to several results still raises the list, whatever the place was opened over', () => {
    const handle = createRef<MobileNearbySheetHandle>()
    render(<MobileNearbySheet ref={handle} points={[point]} userLocation={null} categories={[category]} containerHeight={600} />)
    act(() => handle.current!.selectPoint(point, false))
    act(() => {
      handle.current!.raise()
      window.history.replaceState(null, '')
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
    })
    expect(screen.getByTestId('map-sheet')).toHaveAttribute('data-level', '1')
  })

  // Edit listing turns the place into its editor where it stands (the
  // owner, Dec 29). Until then the editor sat in the part-height sheet
  // with its own ‹ beside the place's ✕, which put the place away and the
  // typing with it, and its Send at the end of the scroll.
  it('Edit listing: the sheet goes all the way up with one Back and the title, the ✕ away, and a foot for Send', async () => {
    const user = userEvent.setup()
    render(<MobileNearbySheet points={[point]} userLocation={null} categories={[category]} containerHeight={600} />)
    const sheet = screen.getByTestId('map-sheet')
    await user.click(screen.getByRole('button', { name: /Expand nearby list/ }))
    await user.click(screen.getByRole('button', { name: /select Goldi Market/ }))
    expect(sheet).toHaveAttribute('data-level', '1')

    await user.click(screen.getByRole('button', { name: 'open the editor' }))
    expect(sheet).toHaveAttribute('data-level', '2')
    const head = screen.getByTestId('map-editor-head')
    expect(head).toHaveTextContent('Edit listing')
    expect(screen.getByTestId('map-editor-foot')).toBeInTheDocument()
    // One way out: the ‹. The place's ✕ is out of reach until then.
    expect(screen.getByTestId('place-close').parentElement).toHaveClass('hidden')

    // Back a step: the place again, the sheet where it was, its ✕ back.
    await user.click(head.querySelector('button')!)
    expect(screen.queryByTestId('map-editor-head')).toBeNull()
    expect(screen.queryByTestId('map-editor-foot')).toBeNull()
    expect(screen.getByText('detail for Goldi Market')).toBeInTheDocument()
    expect(sheet).toHaveAttribute('data-level', '1')
    expect(screen.getByTestId('place-close').parentElement).not.toHaveClass('hidden')
  })

  it('Escape in the editor is a step back, not the place put away', async () => {
    const user = userEvent.setup()
    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    render(<MobileNearbySheet points={[point]} userLocation={null} categories={[category]} containerHeight={600} />)
    await user.click(screen.getByRole('button', { name: /select Goldi Market/ }))
    await user.click(screen.getByRole('button', { name: 'open the editor' }))
    backSpy.mockClear()
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(screen.queryByTestId('map-editor-head')).toBeNull()
    expect(backSpy).not.toHaveBeenCalled()
    expect(screen.getByText('detail for Goldi Market')).toBeInTheDocument()
  })

  it('a place opened from a lowered sheet raises it part way; from higher, it stays', async () => {
    const handle = createRef<MobileNearbySheetHandle>()
    const user = userEvent.setup()
    render(<MobileNearbySheet ref={handle} points={[point]} userLocation={null} categories={[category]} containerHeight={600} />)
    const sheet = screen.getByTestId('map-sheet')
    expect(sheet).toHaveAttribute('data-level', '0')
    await user.click(screen.getByRole('button', { name: /select Goldi Market/ }))
    expect(sheet).toHaveAttribute('data-level', '1')
  })

  it('never closes: lowering it leaves it there, with any place still in it', async () => {
    const handle = createRef<MobileNearbySheetHandle>()
    const user = userEvent.setup()
    render(<MobileNearbySheet ref={handle} points={[point]} userLocation={null} categories={[category]} containerHeight={600} />)
    await user.click(screen.getByRole('button', { name: /select Goldi Market/ }))
    act(() => handle.current!.lower())
    const sheet = screen.getByTestId('map-sheet')
    expect(sheet).toBeInTheDocument()
    expect(sheet).toHaveAttribute('data-level', '0')
    // Lowered with a place in it, its line names the place.
    expect(screen.getByTestId('sheet-peek-line')).toHaveTextContent(/^Goldi Market$/)
    expect(screen.getByText('detail for Goldi Market')).toBeInTheDocument()
  })

  it('shows what isn’t a listing (an eruv) in the same spot, with the same ✕', async () => {
    const user = userEvent.setup()
    render(<MobileNearbySheet points={[eruvPoint]} userLocation={null} categories={[category]} containerHeight={600} renderOther={renderOther} />)
    await user.click(screen.getByRole('button', { name: /select North Eruv/ }))
    expect(screen.getByTestId('place-scroll')).toContainElement(screen.getByText('other for North Eruv'))
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
  })

  it('reports its settled height: its handle lowered, taller for a place than for the list', async () => {
    const onHeightChange = vi.fn()
    const user = userEvent.setup()
    render(<MobileNearbySheet points={[point]} userLocation={null} categories={[category]} containerHeight={600} onHeightChange={onHeightChange} />)
    expect(onHeightChange).toHaveBeenLastCalledWith(64)
    await user.click(screen.getByRole('button', { name: /Expand nearby list/ }))
    expect(onHeightChange).toHaveBeenLastCalledWith(270)
    await user.click(screen.getByRole('button', { name: /select Goldi Market/ }))
    expect(onHeightChange).toHaveBeenLastCalledWith(372)
  })

  it('pushes a history entry the first time a place is selected, so a swipe-back returns to the list', async () => {
    const user = userEvent.setup()
    const pushSpy = vi.spyOn(window.history, 'pushState')

    render(<MobileNearbySheet points={[point]} userLocation={null} categories={[category]} containerHeight={600} />)

    await user.click(screen.getByRole('button', { name: /select Goldi Market/ }))

    expect(screen.getByText('detail for Goldi Market')).toBeInTheDocument()
    expect(pushSpy).toHaveBeenCalledWith(expect.objectContaining({ mapSheetOpen: true }), '')
  })

  it('does not push a second entry when switching to a different place while one is already open', async () => {
    const user = userEvent.setup()
    const point2: Point = { ...point, id: 'p2', name: 'Second Place', raw: makeListing({ id: 'p2', name: 'Second Place' }) }
    const pushSpy = vi.spyOn(window.history, 'pushState')
    // A second selection while one's already open happens via a pin tap on
    // the map, not a list row (the list isn't even on screen once a place's
    // detail has replaced it) — that path is MobileNearbySheetHandle's
    // imperative selectPoint, same one ResourceMapView's onSelectPoint calls.
    const ref = createRef<MobileNearbySheetHandle>()

    render(
      <MobileNearbySheet
        ref={ref}
        points={[point, point2]}
        userLocation={null}
        categories={[category]}
        containerHeight={600}
      />,
    )

    await user.click(screen.getByRole('button', { name: /select Goldi Market/ }))
    expect(pushSpy).toHaveBeenCalledTimes(1)

    // Switching selection isn't "going deeper" — one swipe-back should still
    // land on the list, not need a second swipe per place visited.
    act(() => ref.current!.selectPoint(point2))
    expect(pushSpy).toHaveBeenCalledTimes(1)
    expect(screen.getByText('detail for Second Place')).toBeInTheDocument()
  })

  // collapse() used to carry two independent guards here, needed because a
  // tap dismissing the place detail's popup menu could otherwise ALSO
  // collapse this whole sheet in the same motion (the map's background tap
  // is Google Maps' own 'click' event, not a plain DOM click this
  // component's own outside-click detection could reliably order itself
  // against). Removed along with the callback props that drove them
  // (onOutsideDismiss/onOpenChange) once the popup covered this itself with
  // a full-screen backdrop — and the popup itself is gone now too (Oct 15),
  // so there's nothing left here to guard against.
  it('returns to the list (not the home screen) when a swipe-back fires while a place is selected', async () => {
    const user = userEvent.setup()

    render(<MobileNearbySheet points={[point]} userLocation={null} categories={[category]} containerHeight={600} />)

    await user.click(screen.getByRole('button', { name: /select Goldi Market/ }))
    expect(screen.getByText('detail for Goldi Market')).toBeInTheDocument()

    // Simulates what a real swipe-back/browser-back delivers: a popstate
    // whose state no longer carries mapSheetOpen.
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate', { state: {} }))
    })

    faded()
    expect(screen.queryByText('detail for Goldi Market')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /select Goldi Market/ })).toBeInTheDocument()
  })

  // Item 61 (Nov 22): the handle was a button a keyboard couldn't reach,
  // so the Nearby list couldn't be opened without a drag.
  it('opens and lowers from a keyboard', async () => {
    const user = userEvent.setup()
    render(<MobileNearbySheet points={[point]} userLocation={null} categories={[category]} containerHeight={600} />)
    const handle = screen.getByRole('button', { name: /Expand nearby list$/ })
    await user.tab()
    expect(document.activeElement).toBe(handle)
    await user.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: 'Drag to resize nearby list' }).getAttribute('aria-expanded')).toBe('true')
    await user.keyboard('{ArrowUp}{ArrowDown}{ArrowDown}')
    expect(screen.getByRole('button', { name: /Expand nearby list$/ }).getAttribute('aria-expanded')).toBe('false')
  })

  // ── Where the place detail renders ─────────────────────────────────

  // Inside the same hand-driven scroll region the list uses, so a long
  // listing scrolls, and dragging it at the top resizes the sheet, exactly
  // Opened from the map's search, the place marks what the search matched.
  it("passes the search's matches for the selected place to its detail", async () => {
    const user = userEvent.setup()
    const foundOn = (id: string | undefined) =>
      id === 'p1' ? { terms: ['wine'], items: [{ tag: 'Wine', sometimes: false }], fields: [] } : null
    render(<MobileNearbySheet points={[point]} userLocation={null} categories={[category]} foundOn={foundOn} containerHeight={600} />)
    await user.click(screen.getByRole('button', { name: /select Goldi Market/ }))
    expect(screen.getByText('marked Wine')).toBeInTheDocument()
  })

  // The Eruv chip from everything (Oct 15): the lines alone, no places. The
  // peek says what's there, not "0 places".
  it('peeks with the eruvim when they are all the map shows', () => {
    const eruv = (id: string) => ({ id, name: id, tone: 'green' as const, label: 'Up', checked: null })
    const { rerender } = render(<MobileNearbySheet points={[]} userLocation={null} categories={[category]} containerHeight={600} eruvim={[eruv('a'), eruv('b')]} />)
    expect(screen.getByText('2 eruvim')).toBeInTheDocument()
    rerender(<MobileNearbySheet points={[]} userLocation={null} categories={[category]} containerHeight={600} eruvim={[eruv('a')]} />)
    expect(screen.getByText('1 eruv')).toBeInTheDocument()
    // Places over the lines (Oct 15): the eruvim still lead, both counted.
    rerender(<MobileNearbySheet points={[point]} userLocation={null} categories={[category]} containerHeight={600} eruvim={[eruv('a')]} />)
    expect(screen.getByText('1 eruv · 1 place')).toBeInTheDocument()
    // Lines off: places as ever.
    rerender(<MobileNearbySheet points={[point]} userLocation={null} categories={[category]} containerHeight={600} />)
    expect(screen.getByTestId('sheet-peek-line')).toHaveTextContent(/^1 place$/)
  })

  // Nov 18 (item 18 of the public review): "137 places nearby — drag up"
  // with no location set. Near nothing, so a count; and the handle is the
  // drag, so it doesn't need saying.
  it('peeks with a count of the places, not "nearby", and no instructions', () => {
    render(<MobileNearbySheet points={[point, { ...point, id: 'p2' }]} userLocation={null} categories={[category]} containerHeight={600} />)
    expect(screen.getByTestId('sheet-peek-line')).toHaveTextContent(/^2 places$/)
  })

  // WCAG 2.5.3, axe 4.14 (Nov 20): lowered, the handle shows a line, so its
  // name must hold that line, or someone saying what they see (voice
  // control) can't reach it. It was "Expand nearby list" alone.
  it('lowered, names the handle with the line it shows', () => {
    render(<MobileNearbySheet points={[point, { ...point, id: 'p2' }]} userLocation={null} categories={[category]} containerHeight={600} />)
    const line = screen.getByTestId('sheet-peek-line').textContent!
    expect(screen.getByRole('button', { name: /Expand nearby list$/ })).toHaveAccessibleName(`${line}. Expand nearby list`)
  })
})
