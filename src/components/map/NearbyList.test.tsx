// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { ROW_HOVER } from '@/components/resources/rowHover'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { PinnedProvider } from '@/lib/pinnedContext'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import { mockRouter } from '@/test/nextNavigationMock'
import type { MapPoint } from './ResourceMap'
import NearbyList from './NearbyList'
import { categoryCircleStyle } from '@/lib/categoryCircle'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community',
  useSearchParams: () => new URLSearchParams(),
}))

// hoverCapable's `(hover: hover) and (pointer: fine)` query — the global
// vitest.setup.ts stub always reports `matches: false` (its own default is
// tuned for useIsMobile's SSR-safe fallback), which would put these rows on
// the touch drag path instead of the desktop wheel path this file tests.
window.matchMedia = ((query: string) => ({
  matches: true,
  media: query,
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => false,
})) as typeof window.matchMedia

afterEach(() => {
  cleanup()
  localStorage.clear()
})

function makePoint(overrides: Partial<MapPoint & { filterId: string }> = {}) {
  return {
    id: 'listing-1',
    filterId: 'grocery',
    lat: 0,
    lng: 0,
    name: 'Test Grocery',
    color: '#000',
    ...overrides,
  }
}

function renderRow(point = makePoint()) {
  renderWithProviders(
    <PinnedProvider>
      <NearbyList points={[point]} userLocation={null} onViewListing={vi.fn()} />
    </PinnedProvider>,
  )
  // The row's sliding content, found through the row's own name: the
  // Save/Share strip is only mounted while a row is swiped open (see
  // SwipeRow), so there's no Save button to find it by at rest.
  const content = screen.getByText('Test Grocery').closest('div.px-4') as HTMLElement
  // The wrapper spans the content and the revealed strip both, and is where
  // the wheel listener lives — see the closing-swipe test below.
  const wrapper = content.parentElement as HTMLElement
  return { wrapper, content }
}

const pinButton = () => screen.getByRole('button', { name: /^Save Test Grocery/ })

// A trackpad swipe has no discrete "end" the way a touch release does — the
// row treats a 150ms gap since the last wheel tick as the gesture finishing
// (see NearbyList's own wheelSettleTimer comment).
async function settle() {
  await new Promise((r) => setTimeout(r, 200))
}

describe('NearbyList row swipe (desktop trackpad)', () => {
  // Oct 16: one gesture is one thing. A scroll drifting sideways stays a
  // scroll (rows opened while scrolling); a swipe takes its up-and-down
  // ticks too (it pulled the whole list with it).
  it('keeps a scroll a scroll, however it drifts sideways', async () => {
    const { content } = renderRow()
    expect(fireEvent.wheel(content, { deltaX: 5, deltaY: 40 }), 'the list scrolls').toBe(true)
    // Its sideways drift goes nowhere: not into the row, and not to the
    // browser, which would take it as the start of a swipe Back.
    expect(fireEvent.wheel(content, { deltaX: 60, deltaY: 0 }), 'kept from the browser').toBe(false)
    expect(content.style.transform).toBe('')
    await settle()
    expect(content.style.transform).toBe('')
  })

  // The user, Oct 16: a swipe sometimes slid the whole page sideways. Its
  // first tick, a little more up-and-down than sideways as fingers land,
  // made the whole gesture a scroll, and the browser got the rest.
  it('opens on a swipe whose first tick is a little up-and-down', async () => {
    const { content } = renderRow()
    expect(fireEvent.wheel(content, { deltaX: 1, deltaY: 3 }), 'the list may have its up-and-down').toBe(true)
    expect(fireEvent.wheel(content, { deltaX: 20, deltaY: 1 }), 'kept from the browser').toBe(false)
    expect(fireEvent.wheel(content, { deltaX: 40, deltaY: 0 }), 'kept from the browser').toBe(false)
    await settle()
    expect(content.style.transform).toBe('translateX(-132px)')
  })

  it('keeps every sideways tick from the browser while a gesture is undecided', async () => {
    const { content } = renderRow()
    expect(fireEvent.wheel(content, { deltaX: 1.5, deltaY: 0.5 }), 'too small to decide, still kept').toBe(false)
    expect(content.style.transform, 'nor does it move the row yet').toBe('')
    expect(fireEvent.wheel(content, { deltaX: 0, deltaY: 4 }), 'up-and-down is the list’s').toBe(true)
    await settle()
    expect(content.style.transform).toBe('')
  })

  it('a swipe takes its up-and-down ticks too, so the list stays put', () => {
    const { content } = renderRow()
    fireEvent.wheel(content, { deltaX: 30, deltaY: 0 })
    expect(fireEvent.wheel(content, { deltaX: 0, deltaY: 12 }), 'kept from the list').toBe(false)
    expect(fireEvent.wheel(content, { deltaX: 1, deltaY: 3 }), 'kept from the list').toBe(false)
  })

  it('opens on a leftward swipe, revealing the Save/Share strip', async () => {
    const { content } = renderRow()
    expect(content.style.transform).toBe('')
    expect(screen.queryByRole('button', { name: /^Save Test Grocery/ })).not.toBeInTheDocument()

    fireEvent.wheel(content, { deltaX: 100, deltaY: 0 })
    await settle()

    expect(content.style.transform).toBe('translateX(-132px)')
    expect(pinButton()).toBeInTheDocument()
  })

  // The bug this guards: the wheel listener used to live on the content row
  // only, which had already slid REVEAL_WIDTH out from under the cursor once
  // open — a closing swipe starting with the pointer over the now-revealed
  // Save button landed on that button (no wheel listener of its own) and did
  // nothing at all. Moving the listener to the row's outer wrapper (which
  // spans the revealed strip too, regardless of the content's own transform)
  // is what makes this pass.
  it('closes on a rightward swipe even when it starts over the revealed Save button', async () => {
    const { content } = renderRow()

    fireEvent.wheel(content, { deltaX: 100, deltaY: 0 })
    await settle()
    expect(content.style.transform).toBe('translateX(-132px)')

    fireEvent.wheel(pinButton(), { deltaX: -100, deltaY: 0 })
    await settle()

    expect(content.style.transform).toBe('')
  })

  // Regression guard for the "requires too big a swipe" complaint: a swipe
  // short of half the reveal width (56 of 132px, vs. a 50%/66px line; 40%
  // since Oct 16, when 30% was "too aggressive")
  // should still commit the row open, matching iMessage/Mail's own lower
  // reveal threshold. Fails against a half-width threshold, which would
  // leave this swipe short and snap the row back closed.
  it('opens on a swipe short of half the reveal width', async () => {
    const { content } = renderRow()

    fireEvent.wheel(content, { deltaX: 56, deltaY: 0 })
    await settle()

    expect(content.style.transform).toBe('translateX(-132px)')
  })

  // A rubber-band give past the limit (drag past -168px, spring back on
  // release) was tried and reverted — reported live as an unwanted "snap
  // back" once the finger let go. Dragging well past the reveal width
  // should just hard-stop exactly at it, mid-drag, with no overshoot to
  // correct back from afterward.
  it('hard-stops at the reveal width instead of overshooting past it', async () => {
    const { content } = renderRow()

    fireEvent.wheel(content, { deltaX: 300, deltaY: 0 })

    expect(content.style.transform).toBe('translateX(-132px)')

    await settle()
    expect(content.style.transform).toBe('translateX(-132px)')
  })

  // A row's own `pinned` badge is driven by the `points` prop its parent
  // passes in (ResourceMapView recomputes that from PinnedContext) — not
  // something NearbyList re-derives for itself mid-render — so this checks
  // the actual persisted effect of the click (localStorage, via
  // PinnedProvider) rather than an aria-label this component doesn't own.
  it('still lets a plain click on the Save button save the place', async () => {
    const { content } = renderRow()
    fireEvent.wheel(content, { deltaX: 100, deltaY: 0 })
    await settle()

    fireEvent.click(pinButton())

    expect(localStorage.getItem('jpc:pinned-listings')).toContain('listing-1')
  })

  // The left avatar's own SavedBadge (see GenericListingCard's identical
  // treatment) — the row's right-side category badge used to draw its own
  // separate overlay too, which repeated the same fact twice on one row;
  // that overlay is gone now, so a saved row shows the badge exactly once.
  it('shows the saved badge on the left avatar only when the point is saved', () => {
    renderWithProviders(
      <PinnedProvider>
        <NearbyList points={[makePoint({ pinned: false })]} userLocation={null} onViewListing={vi.fn()} />
      </PinnedProvider>,
    )
    expect(screen.queryByTestId('saved-badge')).not.toBeInTheDocument()

    cleanup()
    renderWithProviders(
      <PinnedProvider>
        <NearbyList points={[makePoint({ pinned: true })]} userLocation={null} onViewListing={vi.fn()} />
      </PinnedProvider>,
    )
    expect(screen.getAllByTestId('saved-badge')).toHaveLength(1)
  })

  // The Eruv chip from everything (Oct 15): with the lines alone on the map,
  // the list has the eruvim, not "nothing to show"; a row opens its eruv.
  it('lists the eruvim, each with its status, when they are all the map shows', () => {
    const onSelectEruv = vi.fn()
    renderWithProviders(
      <PinnedProvider>
        <NearbyList
          points={[]}
          userLocation={null}
          onViewListing={vi.fn()}
          eruvim={[
            { id: 'center-city', name: 'Center City Eruv', tone: 'green', label: 'Up', checked: null },
            { id: 'university-city', name: 'University City Eruv', tone: 'red', label: 'Down', checked: null },
          ]}
          onSelectEruv={onSelectEruv}
        />
      </PinnedProvider>,
    )
    const list = screen.getByTestId('nearby-eruvim')
    expect(list).toHaveTextContent('Center City EruvUp')
    expect(list).toHaveTextContent('University City EruvDown')
    fireEvent.click(screen.getByText('University City Eruv'))
    expect(onSelectEruv).toHaveBeenCalledWith('university-city')
  })

  // With no location set, the list starts in the middle of town rather than
  // at whatever sorts first by name or upvotes (Nov 18, item 18 of the
  // public review). It said no distance until Dec 24, when the user had
  // the rule removed: it says how far from the centre, as a category
  // page's rows do, and never "You are here".
  it('with no location, starts from the community’s centre, and says how far from it', () => {
    renderWithProviders(
      <PinnedProvider>
        <NearbyList
          points={[
            makePoint({ id: 'far', name: 'Aardvark Deli', lat: 40.4, lng: -75 }),
            makePoint({ id: 'near', name: 'Zayde’s Market', lat: 40.01, lng: -75 }),
          ]}
          userLocation={null}
          onViewListing={vi.fn()}
        />
      </PinnedProvider>,
      { community: { mapCenter: { lat: 40, lng: -75 } } },
    )
    const near = screen.getByText('Zayde’s Market')
    const far = screen.getByText('Aardvark Deli')
    expect(near.compareDocumentPosition(far) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getAllByTestId('row-distance').map((d) => d.textContent)).toEqual(['0.7 mi', '27.6 mi'])
  })

  it('a place at the very centre says feet, not “You are here”, with no location set', () => {
    renderWithProviders(
      <PinnedProvider>
        <NearbyList points={[makePoint({ id: 'mid', name: 'Made-up Market', lat: 40, lng: -75 })]} userLocation={null} onViewListing={vi.fn()} />
      </PinnedProvider>,
      { community: { mapCenter: { lat: 40, lng: -75 } } },
    )
    expect(screen.getByTestId('row-distance')).toHaveTextContent('under 100 ft')
    expect(screen.queryByText('You are here')).toBeNull()
  })

  // Every status says where it came from and when, as the Eruv page does
  // (Nov 18, item 16 of the public review): the map's rows said "Up" alone.
  it('says where each eruv’s status was read, and when', () => {
    renderWithProviders(
      <PinnedProvider>
        <NearbyList
          points={[]}
          userLocation={null}
          onViewListing={vi.fn()}
          eruvim={[
            { id: 'center-city', name: 'Center City Eruv', tone: 'green', label: 'Up', checked: 'From centercityeruv.com, 2:55 PM' },
            { id: 'elkins-park', name: 'Elkins Park Eruv', tone: 'grey', label: 'No status online', checked: null },
          ]}
        />
      </PinnedProvider>,
    )
    const [center, elkins] = screen.getAllByRole('button', { name: /Eruv/ })
    expect(center).toHaveTextContent('Center City EruvUpFrom centercityeruv.com, 2:55 PM')
    expect(elkins).toHaveTextContent(/^Elkins Park EruvNo status online$/)
  })

  // The user, Oct 15: picking a category with the lines on made the eruvim
  // "disappear". They stay, first, with the places under them.
  it('keeps the eruvim first when there are places too, the places under them', () => {
    renderWithProviders(
      <PinnedProvider>
        <NearbyList points={[makePoint()]} userLocation={null} onViewListing={vi.fn()} eruvim={[{ id: 'center-city', name: 'Center City Eruv', tone: 'green', label: 'Up', checked: null }]} />
      </PinnedProvider>,
    )
    const eruvim = screen.getByTestId('nearby-eruvim')
    expect(eruvim).toHaveTextContent('Center City EruvUp')
    const place = screen.getByText('Test Grocery')
    expect(eruvim.compareDocumentPosition(place) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

// The user, Oct 15: the map's rows felt small beside a category page's
// ("hospital listings feel pristine"). They say what a category page's row
// says: where it is beside the name, then whether it's open and its
// hechsher, not its category and a street address cut off halfway.
describe('NearbyList — what a row says', () => {
  const hours = { key: 'hours', label: 'Hours', type: 'hours' as const, renderAs: 'row' as const }
  const cert = { key: 'kosherCert', label: 'Kosher Certification', type: 'select' as const, renderAs: 'badge' as const, filterable: true }
  const food = makeCategory({ id: 'restaurant', label: 'Food', pluralLabel: 'Food', detailFields: [hours, cert] })
  const everyDay = Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, { open: '00:00', close: '23:59' }]))

  it('a listing: its name and where, then its facts line, in a category page’s sizes; no street address', () => {
    const raw = makeListing({ id: 'judah', category: 'restaurant', name: 'Judah', address: '1 Main St, Philadelphia, PA 19103, USA', hours: everyDay, kosherCert: 'Keystone-K' })
    renderWithProviders(
      <PinnedProvider>
        <NearbyList points={[makePoint({ id: 'judah', filterId: 'restaurant', name: 'Judah', categoryLabel: 'Food', address: raw.address, raw } as Partial<MapPoint & { filterId: string }>)]} userLocation={null} onViewListing={vi.fn()} />
      </PinnedProvider>,
      { content: { categories: [food] } },
    )
    const name = screen.getByTestId('nearby-name')
    expect(name).toHaveTextContent(/^Judah/)
    // The page's name size, not the old 14px.
    expect(name.className).not.toMatch(/\btext-sm\b/)
    const facts = screen.getByTestId('nearby-facts')
    expect(facts).toHaveTextContent(/^Open( until [^·]+)?·Keystone-K$/)
    expect(facts.className).toMatch(/text-\[0\.84375rem\]/)
    expect(screen.queryByText(/1 Main St/)).not.toBeInTheDocument()
  })

  // The user, Dec 24: the Map's rows "look slightly different from
  // others. Like distance". As a category page's row: the distance beside
  // the name, in its size, and "Checked <date>" under the facts.
  it('says how far beside the name, and when it was checked, as a category page’s row does', () => {
    const raw = makeListing({ id: 'judah', category: 'restaurant', name: 'Judah', address: '1 Main St, Philadelphia, PA 19103, USA', hours: everyDay, confirmedAt: '2026-12-12T15:00:00Z' })
    const point = makePoint({ id: 'judah', filterId: 'restaurant', name: 'Judah', categoryLabel: 'Food', address: raw.address, raw } as Partial<MapPoint & { filterId: string }>)
    renderWithProviders(
      <PinnedProvider>
        <NearbyList points={[point]} userLocation={{ lat: point.lat + 0.01, lng: point.lng }} onViewListing={vi.fn()} />
      </PinnedProvider>,
      { content: { categories: [food] } },
    )
    const far = screen.getByTestId('row-distance')
    expect(far).toHaveTextContent(/^0\.7 mi$/)
    expect(far.className).toMatch(/text-\[0\.875rem\] text-slate-500/)
    // On the name's own line, not under a badge at the row's end.
    expect(far.parentElement).toBe(screen.getByTestId('nearby-name').parentElement)
    expect(screen.getByTestId('nearby-name').className).toMatch(/text-\[1\.0625rem\]/)
    expect(screen.getByTestId('row-checked')).toHaveTextContent('Checked Dec 12')
    expect(screen.getByTestId('row-checked').className).toMatch(/text-checked/)
  })

  it('a place nothing dates has no Checked line', () => {
    const raw = makeListing({ id: 'judah', category: 'restaurant', name: 'Judah', hours: everyDay })
    renderWithProviders(
      <PinnedProvider>
        <NearbyList points={[makePoint({ id: 'judah', filterId: 'restaurant', name: 'Judah', categoryLabel: 'Food', raw } as Partial<MapPoint & { filterId: string }>)]} userLocation={null} onViewListing={vi.fn()} />
      </PinnedProvider>,
      { content: { categories: [food] } },
    )
    expect(screen.queryByTestId('row-checked')).toBeNull()
  })

  it('a hospital, with no listing behind it, still says what and where', () => {
    renderWithProviders(
      <PinnedProvider>
        <NearbyList points={[makePoint({ id: 'h1', filterId: '__hospitals__', name: 'Jefferson', categoryLabel: 'Hospital', address: '111 S 11th St' } as Partial<MapPoint & { filterId: string }>)]} userLocation={null} />
      </PinnedProvider>,
    )
    expect(screen.getByTestId('nearby-facts')).toHaveTextContent('Hospital · 111 S 11th St')
  })
})

// The user, Oct 16: with several kinds of place in the list, people want to
// know which each is. Said first on the second line, in its pins' colour;
// not in a list of one kind, where it would say the same thing every row.
// The user, Dec 28: "the map sheet seems to do a different hover than the
// category landing pages". A page's row tints whole and leaves its name
// alone; the Map's left the row white and turned the name blue.
describe('NearbyList — how a row answers the mouse', () => {
  const rowOf = (name: HTMLElement) => name.closest('[class*="touch-pan-y"]') as HTMLElement

  it('tints the whole row and leaves the name as it is, as a category page’s row does', () => {
    renderWithProviders(
      <PinnedProvider>
        <NearbyList points={[makePoint()]} userLocation={null} onSelectPlace={() => {}} />
      </PinnedProvider>,
    )
    const name = screen.getByTestId('nearby-name')
    for (const cls of ROW_HOVER.split(' ')) expect(rowOf(name).className.split(' ')).toContain(cls)
    expect(name.className).not.toMatch(/hover/)
    expect(name.closest('button')!.className).not.toMatch(/\bgroup\b/)
  })

  it('doesn’t answer at all where a row opens nothing', () => {
    renderWithProviders(
      <PinnedProvider>
        <NearbyList points={[makePoint()]} userLocation={null} />
      </PinnedProvider>,
    )
    expect(rowOf(screen.getByTestId('nearby-name')).className).not.toMatch(/hover/)
  })

  it('is the one a category page’s row has', () => {
    const page = readFileSync('src/components/resources/GenericListingCard.tsx', 'utf8')
    expect(page).toContain('${ROW_HOVER}')
    expect(page).not.toMatch(/hover:bg-slate-50 data-pressed/)
    expect(ROW_HOVER).toMatch(/\bhover:bg-slate-50\b/)
  })
})

describe('NearbyList — which kind of place', () => {
  const hours = { key: 'hours', label: 'Hours', type: 'hours' as const, renderAs: 'row' as const }
  const food = makeCategory({ id: 'restaurant', label: 'Food', detailFields: [hours] })
  const grocery = makeCategory({ id: 'grocery', label: 'Grocery', detailFields: [hours] })
  const everyDay = Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, { open: '00:00', close: '23:59' }]))
  const point = (id: string, filterId: string, categoryLabel: string, color: string) =>
    makePoint({ id, filterId, name: id, categoryLabel, color, raw: makeListing({ id, category: filterId, name: id, hours: everyDay }) } as Partial<MapPoint & { filterId: string }>)
  const list = (points: ReturnType<typeof point>[]) =>
    renderWithProviders(
      <PinnedProvider>
        <NearbyList points={points} userLocation={null} onViewListing={vi.fn()} />
      </PinnedProvider>,
      { content: { categories: [food, grocery] } },
    )

  it('says each row’s category first, in grey, with its colour on the icon, when the list mixes kinds', () => {
    list([point('Judah', 'restaurant', 'Food', '#0f766e'), point('Acme', 'grocery', 'Grocery', '#be185d')])
    const words = screen.getAllByTestId('nearby-category')
    expect(words.map((w) => w.textContent)).toEqual(expect.arrayContaining(['Food', 'Grocery']))
    const food = words.find((w) => w.textContent === 'Food')!
    // Dec 12: the word is plain grey; the pin's colour is the icon's.
    expect(food).toHaveClass('text-slate-500')
    expect(food.getAttribute('style')).toBeNull()
    // The home's circle, in the category's shades (board
    // category-colour-dec13, 1): globals.css draws .category-circle from them.
    const icon = screen.getAllByTestId('nearby-icon')[0]
    expect(icon).toHaveClass('category-circle')
    expect(screen.getAllByTestId('nearby-icon').map((i) => i.style.getPropertyValue('--circle-deep'))).toContain((categoryCircleStyle('#0f766e') as Record<string, string>)['--circle-deep'])
    expect(food.closest('[data-testid="nearby-facts"]')).toHaveTextContent(/^Food·Open/)
  })

  // Oct 16: a hotel with no hours fell to the plain grey line, so only some
  // hotels had their colour.
  it('says it the same way on a row with nothing else to say too', () => {
    const hotel = makePoint({ id: 'Loews', filterId: 'hotel', name: 'Loews', categoryLabel: 'Hotel', color: '#4338ca', address: '1200 Market St' } as Partial<MapPoint & { filterId: string }>)
    list([point('Judah', 'restaurant', 'Food', '#0f766e'), hotel])
    const word = screen.getAllByTestId('nearby-category').find((w) => w.textContent === 'Hotel')
    expect(word).toHaveClass('text-slate-500')
    expect(word!.getAttribute('style')).toBeNull()
    expect(word!.closest('[data-testid="nearby-facts"]')).toHaveTextContent('Hotel · 1200 Market St')
  })

  it('says nothing of it when every row is the same kind', () => {
    list([point('Judah', 'restaurant', 'Food', '#0f766e'), point('Goldie', 'restaurant', 'Food', '#0f766e')])
    expect(screen.queryByTestId('nearby-category')).not.toBeInTheDocument()
  })
})
