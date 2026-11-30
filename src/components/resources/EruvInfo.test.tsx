// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/renderWithProviders'
import { ForcedViewport } from '@/lib/useIsMobile'
import type { Eruv } from '@/lib/eruv'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseLineFile } from '@/lib/eruvLine'
import { mockRouter } from '@/test/nextNavigationMock'
import { clearEruvStatuses } from '@/lib/useEruvStatuses'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import { withEruvFields } from '@/lib/eruvFields'
import type { DirectoryResource } from '@/types'
import EruvInfo from './EruvInfo'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community',
  useSearchParams: () => new URLSearchParams(),
}))

// Fri Oct 9 2026, 3 PM in Philadelphia; candle lighting 6:12 PM.
vi.mock('@/lib/useNow', async (actual) => ({ ...(await actual<typeof import('@/lib/useNow')>()), useNow: () => Date.parse('2026-10-09T19:00:00Z'), useToday: () => '2026-10-09' }))
// Google's map isn't in jsdom: the map is a stand-in naming what it draws,
// which eruv it picks out, and a way to point at one on it.
vi.mock('./EruvMap', () => ({
  default: ({ eruvim, highlightId, onHover, focusId, fullMapHref, onHide }: { eruvim: { id: string; name: string }[]; highlightId?: string | null; onHover?: (id: string | null) => void; focusId?: string | null; fullMapHref?: string; onHide?: () => void }) => (
    <div>
      {onHide && (
        <button type="button" onClick={onHide}>
          Hide map
        </button>
      )}
      <p data-testid="eruv-map" data-highlight={highlightId ?? ''} data-focus={focusId ?? ''} data-full-map={fullMapHref ?? ''}>
        {eruvim.map((e) => e.name).join(', ')}
      </p>
      {onHover && eruvim.map((e) => <span key={e.id} data-testid={`map-eruv-${e.id}`} onMouseEnter={() => onHover(e.id)} onMouseLeave={() => onHover(null)} />)}
    </div>
  ),
}))
// Whether the screen is wide enough for the map beside the list (jsdom has
// no layout to measure).
const screenSize = vi.hoisted(() => ({ wide: false }))
vi.mock('./CategoryMap', () => ({ useWide: () => screenSize.wide }))
const here = vi.hoisted(() => ({ coords: null as { lat: number; lng: number } | null }))
vi.mock('@/lib/locationContext', () => ({ useOptionalLocation: () => here }))

const base: Omit<Eruv, 'id' | 'name'> = {
  covers: null, website: null, hotline: null, alertsUrl: null, statusUrl: 'https://example.org', statusDated: false,
  status: 'up', statusWords: 'The Eruv is Up!', statusPostedOn: null, statusCheckedAt: '2026-10-09T18:55:00Z', statusErrorAt: null, statusError: null,
}
const CC_LINE = parseLineFile(readFileSync(join(__dirname, '../../lib/__fixtures__/eruv/center-city.geojson'), 'utf8'))
const ERUVIM: Eruv[] = [
  { ...base, id: 'center-city', name: 'Center City Eruv', covers: 'Center City and South Philadelphia, including Jefferson.', website: 'https://www.centercityeruv.com/', alertsUrl: 'https://www.centercityeruv.com/' },
  { ...base, id: 'lower-merion', name: 'Lower Merion Eruv', statusDated: true, statusPostedOn: '2026-10-02', hotline: '(610) 664-5626, option 3', covers: 'Lower Merion and Bala Cynwyd.' },
  { ...base, id: 'elkins-park', name: 'Elkins Park Eruv', statusUrl: null, status: null, statusCheckedAt: null, hotline: '(267) 415-6760' },
]
// Since Nov 30 (tracker 110) each eruv is a listing on the Eruv page, and
// opens on the shared listing (ListingView), as any place does.
const PAGE = withEruvFields(makeCategory({ id: 'eruv', kind: 'eruv', label: 'Eruv', pluralLabel: 'Eruvim', detailFields: [], listingParts: null }))
const LISTINGS: DirectoryResource[] = ERUVIM.map((e) =>
  makeListing({
    id: e.id,
    category: 'eruv',
    name: e.name,
    address: undefined,
    ...(e.covers && { covers: e.covers }),
    ...(e.website && { website: e.website }),
    ...(e.hotline && { hotline: e.hotline }),
    ...(e.alertsUrl && { alertsUrl: e.alertsUrl }),
    ...(e.statusUrl && { eruvStatus: { page: e.statusUrl } }),
  }),
)
const withPage = (over = {}) => ({ content: { categories: [{ ...PAGE, ...over }] } })

// /api/eruv, and /api/eruv/maps: Center City's own map only. A suggestion
// posted to /api/submissions is kept, and filed.
const posted: unknown[] = []
function answer(body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).startsWith('/api/submissions')) {
        posted.push(JSON.parse(String(init?.body)))
        return new Response(JSON.stringify({ ok: true, id: 's1' }))
      }
      return new Response(JSON.stringify(String(url).startsWith('/api/eruv/maps') ? { ok: true, maps: [{ id: 'center-city', map: CC_LINE }] } : body))
    }),
  )
}
function show({ isMobile = false, itemId = null as string | null, onParamsChange = undefined as ((c: Record<string, string | null>, o?: { replace?: boolean; step?: string }) => void) | undefined } = {}) {
  return renderWithProviders(
    <ForcedViewport isMobile={isMobile}>
      <EruvInfo onUp={() => {}} title="Eruvim" itemId={itemId} onParamsChange={onParamsChange} listings={LISTINGS} />
    </ForcedViewport>,
    withPage(),
  )
}

beforeEach(() => answer({ ok: true, available: true, timezone: 'America/New_York', candles: 18 * 60 + 12, eruvim: ERUVIM }))
afterEach(() => {
  posted.length = 0
  screenSize.wide = false
  localStorage.clear()
  here.coords = null
  clearEruvStatuses()
  cleanup()
  vi.unstubAllGlobals()
})

describe('EruvInfo', () => {
  it('each eruv: whether it’s up, and when the guide checked; nothing else', async () => {
    show()
    const rows = await screen.findAllByTestId('eruv-row')
    // One box of rows: its picture (initials), the name, whether it's up.
    expect(rows.map((r) => r.textContent)).toEqual([
      'CCCenter City EruvUp for this ShabbosFrom example.org, 2:55 PM · every 15 minutes until candle lighting',
      'LMLower Merion EruvNot posted yet this weekFrom example.org, 2:55 PM · every 15 minutes until candle lighting',
      'EPElkins Park EruvNo status online',
    ])
    // Headed as a category's list is: what it is, and how many.
    expect(screen.getByTestId('list-heading')).toHaveTextContent('This Shabbos · 3 eruvim')
    expect(screen.queryByText(/Check status/)).not.toBeInTheDocument()
  })

  it('a row opens the eruv’s listing: where it goes, its site and alerts, its hotline', async () => {
    const user = userEvent.setup()
    show()
    await user.click((await screen.findAllByTestId('eruv-row'))[0])
    const listing = screen.getByTestId('listing-view')
    expect(within(listing).getByText('Where it goes')).toBeInTheDocument()
    expect(within(listing).getByText('Center City and South Philadelphia, including Jefferson.')).toBeInTheDocument()
    expect(within(listing).getByRole('link', { name: 'centercityeruv.com' })).toHaveAttribute('href', 'https://www.centercityeruv.com/')
    expect(within(listing).getByRole('link', { name: 'Email alerts from the eruv' })).toBeInTheDocument()
  })

  // Oct 15: "Can't save eruv listings." Saved as the Eruv page's place,
  // so You and Today find it among the eruvim.
  it('Save on an eruv’s listing saves it, marked on its picture as any saved place is', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <ForcedViewport isMobile={false}>
        <EruvInfo onUp={() => {}} title="Eruvim" listings={LISTINGS} />
      </ForcedViewport>,
      withPage(),
    )
    await user.click((await screen.findAllByTestId('eruv-row'))[0])
    const listing = screen.getByTestId('listing-view')
    expect(within(listing).queryByTestId('saved-badge')).not.toBeInTheDocument()
    await user.click(within(listing).getByRole('button', { name: 'Save Center City Eruv' }))
    expect(JSON.parse(localStorage.getItem('jpc:pinned-listings')!)).toEqual([{ id: 'center-city', categoryId: 'eruv' }])
    expect(within(listing).getByTestId('saved-badge')).toBeInTheDocument()
    expect(screen.getByTestId('undo-toast')).toHaveTextContent('Saved to You')
  })

  // Oct 15: "There's nothing on the eruv listing indicating that it's
  // saved." Its row in the list now wears the badge a saved place's row does.
  it('a saved eruv’s row wears the saved badge on its picture; the others don’t', async () => {
    localStorage.setItem('jpc:pinned-listings', JSON.stringify([{ id: 'lower-merion', categoryId: 'eruv' }]))
    renderWithProviders(
      <ForcedViewport isMobile={false}>
        <EruvInfo onUp={() => {}} title="Eruvim" listings={LISTINGS} />
      </ForcedViewport>,
      withPage(),
    )
    const rows = await screen.findAllByTestId('eruv-row')
    expect(rows.map((r) => !!within(r).queryByTestId('saved-badge'))).toEqual([false, true, false])
  })

  // Nov 30 (board S1): opened, an eruv says whether it's up first, then
  // where it goes; a hotline is shown as the eruv writes it.
  it('an opened eruv: its status first, then where it goes; a hotline as written, dialling its digits', async () => {
    const user = userEvent.setup()
    show()
    await user.click((await screen.findAllByTestId('eruv-row'))[1])
    const listing = screen.getByTestId('listing-view')
    const status = await within(listing).findByTestId('listing-eruv-status')
    expect(status).toHaveTextContent('Not posted yet this week')
    expect(status.compareDocumentPosition(within(listing).getByText('Where it goes')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(listing).getByRole('link', { name: '(610) 664-5626, option 3' })).toHaveAttribute('href', 'tel:6106645626')
    expect(within(listing).queryByRole('button', { name: /Directions|Call/ })).not.toBeInTheDocument()
  })

  it('a hotline dials its digits', async () => {
    const user = userEvent.setup()
    show()
    await user.click((await screen.findAllByTestId('eruv-row'))[2])
    expect(within(screen.getByTestId('listing-view')).getByRole('link', { name: '(267) 415-6760' })).toHaveAttribute('href', 'tel:2674156760')
  })

  // Oct 15: it used to fall back to a list written into the code, which
  // was Philadelphia's two eruvim, in every community.
  it('without the eruv table, or with none listed, it says so: no list written into the code', async () => {
    answer({ ok: true, available: false, eruvim: [] })
    show()
    expect(await screen.findByTestId('eruv-none')).toHaveTextContent('No eruvim are listed here yet.')
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/University City|Center City/)
    cleanup()
    answer({ ok: true, available: true, timezone: 'America/New_York', candles: null, eruvim: [] })
    show()
    expect(await screen.findByTestId('eruv-none')).toHaveTextContent('No eruvim are listed here yet.')
  })

  it('when the statuses can’t be fetched, it says so', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    show()
    expect(await screen.findByTestId('eruv-none')).toHaveTextContent('Couldn’t check the eruvim just now.')
  })

  it('on desktop, pointing at a row picks out its eruv on the map, and pointing at an eruv picks out its row', async () => {
    const user = userEvent.setup()
    show()
    const [row] = await screen.findAllByTestId('eruv-row')
    // The map loads lazily, after the rows: on a slow CI runner it is still
    // the grey placeholder here (main, Nov 14), so wait for it.
    await screen.findByTestId('eruv-map')
    fireEvent.mouseMove(row, { movementX: 2, movementY: 1 })
    expect(screen.getByTestId('eruv-map')).toHaveAttribute('data-highlight', 'center-city')
    fireEvent.mouseLeave(row)
    expect(screen.getByTestId('eruv-map')).toHaveAttribute('data-highlight', '')
    await user.hover(screen.getByTestId('map-eruv-center-city'))
    expect(row).toHaveAttribute('data-pointed', 'true')
  })

  it('the eruvim’s own maps, with an eruv that has one', async () => {
    show()
    expect(await screen.findByTestId('eruv-map')).toHaveTextContent('Center City Eruv')
    expect(screen.getByTestId('eruv-map')).not.toHaveTextContent('Lower Merion')
  })

  it('never says whether someone is inside an eruv: they see their dot on its map (Oct 12)', async () => {
    const user = userEvent.setup()
    here.coords = { lat: 39.9496, lng: -75.1718 } // Rittenhouse Square, in Center City
    show()
    const rows = await screen.findAllByTestId('eruv-row')
    expect(rows).toHaveLength(3)
    expect(screen.getByTestId('eruv-list')).toHaveTextContent('This Shabbos')
    expect(screen.queryByText(/inside/i)).not.toBeInTheDocument()
    await user.click(rows[0])
    expect(within(screen.getByTestId('listing-view')).queryByText(/inside|edge/i)).not.toBeInTheDocument()
  })

  describe('an eruv opens as any listing opens (Oct 13)', () => {
    it('on desktop, in the list’s column, the map beside it on that eruv, and the address names it', async () => {
      const user = userEvent.setup()
      const onParamsChange = vi.fn()
      show({ onParamsChange })
      await user.click((await screen.findAllByTestId('eruv-row'))[0])
      const column = screen.getByTestId('eruv-column')
      expect(within(column).getByText('Center City Eruv')).toBeInTheDocument()
      expect(screen.getByTestId('eruv-list')).not.toBeVisible()
      expect(screen.getByTestId('eruv-map')).toHaveAttribute('data-focus', 'center-city')
      expect(screen.getByTestId('eruv-map')).toHaveAttribute('data-highlight', 'center-city')
      // A step Back undoes.
      expect(onParamsChange).toHaveBeenLastCalledWith({ item: 'center-city' }, { step: 'eruv' })
    })

    it('‹ › step through the eruvim in the list’s order, and ‹ Eruvim goes back to the list', async () => {
      const user = userEvent.setup()
      const onParamsChange = vi.fn()
      show({ onParamsChange })
      await user.click((await screen.findAllByTestId('eruv-row'))[0])
      expect(screen.getByTestId('listing-column-bar')).toHaveTextContent('1 of 3')
      await user.click(screen.getByRole('button', { name: 'Next listing' }))
      expect(within(screen.getByTestId('eruv-column')).getByText('Lower Merion Eruv')).toBeInTheDocument()
      expect(screen.getByTestId('eruv-map')).toHaveAttribute('data-focus', 'lower-merion')
      expect(onParamsChange).toHaveBeenLastCalledWith({ item: 'lower-merion' }, { replace: true })
      await user.click(screen.getByRole('button', { name: /^All \d+ eruvim$/ }))
      expect(screen.queryByTestId('eruv-column')).not.toBeInTheDocument()
      expect(screen.getByTestId('eruv-list')).toBeVisible()
      expect(screen.getByTestId('eruv-map')).toHaveAttribute('data-focus', '')
    })

    // Oct 15: "Eruvim" twice, the title over ‹ Eruvim. Nov 15: the page has
    // the category pages' photo with its title on it (board H4), and keeps
    // it while an eruv is open (board W10 A), so the way back says where it
    // goes instead of the title again.
    it('on desktop: the title on the photo, kept while an eruv is open; the way back is All N eruvim', async () => {
      const user = userEvent.setup()
      show()
      const hero = screen.getByTestId('category-hero')
      expect(await within(hero).findByTestId('category-hero-count')).toHaveTextContent(/^\d+ eruvim$/)
      const count = within(hero).getByTestId('category-hero-count').textContent!.split(' ')[0]
      expect(within(hero).getByRole('heading', { level: 1, name: 'Eruvim' })).not.toHaveClass('sr-only')
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
      await user.click((await screen.findAllByTestId('eruv-row'))[0])
      expect(within(hero).getByRole('heading', { level: 1, name: 'Eruvim' })).not.toHaveClass('sr-only')
      const back = within(screen.getByTestId('listing-column-bar')).getByRole('button', { name: `All ${count} eruvim` })
      await user.click(back)
      expect(screen.queryByTestId('eruv-column')).not.toBeInTheDocument()
    })

    it('a link to an eruv (?item=) opens it', async () => {
      show({ itemId: 'lower-merion' })
      expect(within(await screen.findByTestId('eruv-column')).getByText('Lower Merion Eruv')).toBeInTheDocument()
      expect(await screen.findByTestId('eruv-map')).toHaveAttribute('data-focus', 'lower-merion')
    })

    it('on a phone, in a sheet, the map above it on that eruv', async () => {
      const user = userEvent.setup()
      show({ isMobile: true })
      await user.click((await screen.findAllByTestId('eruv-row'))[1])
      expect(screen.queryByTestId('eruv-column')).not.toBeInTheDocument()
      expect(within(screen.getByTestId('listing-view')).getByText('Lower Merion Eruv')).toBeInTheDocument()
      expect(screen.getByTestId('eruv-map')).toHaveAttribute('data-focus', 'lower-merion')
    })

    it('Full map opens the Map tab on the eruvim alone, the open one open there', async () => {
      const user = userEvent.setup()
      show()
      expect(await screen.findByTestId('eruv-map')).toHaveAttribute('data-full-map', '/test-community/map?eruv=only')
      await user.click((await screen.findAllByTestId('eruv-row'))[0])
      expect(screen.getByTestId('eruv-map')).toHaveAttribute('data-full-map', '/test-community/map?eruv=only&place=eruv%3Acenter-city')
    })
  })

  // Nov 30 (board S1): an eruv's Edit listing is the shared editor, as
  // any place's: its rows, Status after Name, Map last, none of them
  // "[object Object]".
  describe('Edit listing: the shared editor', () => {
    it('its rows in the listing’s order; ‹ goes back to the listing, sending nothing', async () => {
      const user = userEvent.setup()
      show()
      await user.click((await screen.findAllByTestId('eruv-row'))[0])
      await user.click(screen.getByRole('button', { name: 'Edit listing' }))
      const list = await screen.findByTestId('editor-list')
      const ids = within(list)
        .getAllByTestId(/^editor-(row|add)-/)
        .map((r) => r.dataset.testid!.replace(/^editor-(row|add)-/, ''))
      expect(ids[0]).toBe('name')
      expect(ids.indexOf('field:eruvStatus')).toBeLessThan(ids.indexOf('field:eruvMap'))
      expect(ids.at(-1)).toBe('field:eruvMap')
      expect(list).not.toHaveTextContent('[object Object]')
      await user.click(screen.getAllByRole('button', { name: /back/i })[0])
      expect(await screen.findByTestId('listing-view')).toBeInTheDocument()
      expect(posted).toEqual([])
    })
  })

  // Board G2 (Nov 30): a visitor says Up or Down; the eruv's own status is
  // picked to start with, and nothing about where it's read from is theirs.
  it('Status in Edit listing: Up or Down, the eruv’s own picked; Down is a change to send', async () => {
    const user = userEvent.setup()
    show()
    await user.click((await screen.findAllByTestId('eruv-row'))[0])
    await user.click(screen.getByRole('button', { name: 'Edit listing' }))
    await user.click(await screen.findByTestId('editor-row-field:eruvStatus'))
    const open = screen.getByTestId('editor-open-field:eruvStatus')
    expect(within(open).getByRole('button', { name: 'Up' })).toHaveAttribute('aria-pressed', 'true')
    expect(open).toHaveTextContent('Now Up for this Shabbos, from example.org, 2:55 PM')
    expect(within(open).queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument()
    expect(within(open).queryByRole('textbox')).not.toBeInTheDocument()
    await user.click(within(open).getByRole('button', { name: 'Down' }))
    expect(within(open).getByRole('button', { name: 'Down' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /^Send 1 change$/ })).toBeInTheDocument()
    // Back to Up, the eruv's own: nothing to send.
    await user.click(within(open).getByRole('button', { name: 'Up' }))
    expect(screen.queryByRole('button', { name: /^Send 1 change$/ })).not.toBeInTheDocument()
  })

  // The user, Nov 30: "Not seeing edit under status". The Status box has
  // its Edit as every box does: Up or Down, alone.
  it('the Status box’s Edit is Up or Down, the eruv’s own picked', async () => {
    const user = userEvent.setup()
    show()
    await user.click((await screen.findAllByTestId('eruv-row'))[0])
    const status = await screen.findByTestId('listing-eruv-status')
    await user.click(within(status).getByRole('button', { name: 'Edit' }))
    const sheet = await screen.findByRole('dialog', { name: 'Status' })
    expect(within(sheet).getByRole('button', { name: 'Up' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(sheet).queryByRole('textbox')).not.toBeInTheDocument()
  })

  describe('laid out as a category page (Oct 13)', () => {
    it('on a wide screen the map is beside the list, and Hide map gives the list the width, Show map brings it back', async () => {
      const user = userEvent.setup()
      screenSize.wide = true
      show()
      await user.click(await screen.findByRole('button', { name: 'Hide map' }))
      expect(screen.queryByTestId('eruv-map')).not.toBeInTheDocument()
      await user.click(within(screen.getByTestId('list-heading')).getByRole('button', { name: /Show map/ }))
      expect(await screen.findByTestId('eruv-map')).toBeInTheDocument()
    })

    it('narrower, the map is above the list, with nothing to hide it', async () => {
      show()
      expect(await screen.findByTestId('eruv-map')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Hide map' })).not.toBeInTheDocument()
    })
  })
})

// Nov 9, the user: "why can't a user add an eruv? like on main site?", and
// then "why didn't you just make an add an eruv as an option within the
// regular add button just like the other categories". The page's "+ Add" is
// every category page's + Add box; its "Fill it in yourself" here is Add an
// eruv, and what's sent goes to the queue.
describe('EruvInfo — Add an eruv', () => {
  const eruvPage = (over = {}) => ({ content: { categories: [makeCategory({ id: 'eruv', kind: 'eruv', pluralLabel: 'Eruvim', hasAddress: false, ...over } as never)] } })
  const showAdding = ({ isMobile = false, over = {} } = {}) =>
    renderWithProviders(
      <ForcedViewport isMobile={isMobile}>
        <EruvInfo onUp={() => {}} title="Eruvim" onParamsChange={vi.fn()} />
      </ForcedViewport>,
      eruvPage(over),
    )

  it('+ Add opens the + Add box; Fill it in yourself goes straight to Add an eruv, and sends a new eruv', async () => {
    const user = userEvent.setup()
    showAdding()
    await screen.findAllByTestId('eruv-row')
    await user.click(screen.getByRole('button', { name: 'Add or update' }))
    const box = await screen.findByRole('dialog', { name: 'Add or update a place' })
    await user.click(within(box).getByRole('button', { name: 'Fill it in yourself' }))
    // A listing's form (tracker 110, Nov 30).
    const adding = screen.getByRole('dialog', { name: 'Add an eruv' })
    await within(adding).findByTestId('editor-list')
    // No place search first: an eruv isn't on Google.
    expect(screen.queryByText('Find the place')).not.toBeInTheDocument()
    await user.click(within(adding).getByTestId('editor-row-name'))
    await user.type(within(adding).getByLabelText('Name'), 'Overbrook Eruv')
    await user.click(within(adding).getByRole('button', { name: 'Done' }))
    await user.click(screen.getByRole('button', { name: 'Send' }))
    await vi.waitFor(() => expect(posted).toHaveLength(1))
    expect(posted[0]).toMatchObject({ operation: 'create', payload: { name: 'Overbrook Eruv', category: 'eruv' } })
    expect((posted[0] as { targetType?: string }).targetType).not.toBe('eruv')
  })

  // The home page's Suggest a listing, Eruv picked (?form=create): the box
  // opens on arrival, once, and the address forgets it.
  it('opens the + Add box on arrival from Suggest a listing, and drops ?form', async () => {
    const onParamsChange = vi.fn()
    renderWithProviders(
      <ForcedViewport isMobile={false}>
        <EruvInfo onUp={() => {}} title="Eruvim" onParamsChange={onParamsChange} addOnArrival />
      </ForcedViewport>,
      eruvPage(),
    )
    expect(await screen.findByRole('dialog', { name: 'Add or update a place' })).toBeInTheDocument()
    expect(onParamsChange).toHaveBeenCalledWith({ form: null }, { replace: true, router: true })
  })

  it('Back from Add an eruv goes back to the box’s first step', async () => {
    const user = userEvent.setup()
    showAdding()
    await screen.findAllByTestId('eruv-row')
    await user.click(screen.getByRole('button', { name: 'Add or update' }))
    await user.click(await screen.findByRole('button', { name: 'Fill it in yourself' }))
    await within(await screen.findByRole('dialog', { name: 'Add an eruv' })).findByTestId('editor-list')
    await user.click(within(screen.getByRole('dialog', { name: 'Add an eruv' })).getByRole('button', { name: 'Back' }))
    expect(await screen.findByRole('dialog', { name: 'Add or update a place' })).toBeInTheDocument()
    expect(screen.queryByTestId('editor-list')).not.toBeInTheDocument()
  })

  it('on a phone, the box is a sheet', async () => {
    const user = userEvent.setup()
    showAdding({ isMobile: true })
    await screen.findAllByTestId('eruv-row')
    await user.click(screen.getByRole('button', { name: 'Add or update' }))
    expect(await screen.findByRole('dialog', { name: 'Add or update a place' })).toBeInTheDocument()
  })

  it('has no + where the Eruv page takes no additions', async () => {
    showAdding({ over: { capabilities: { add: false } } })
    await screen.findAllByTestId('eruv-row')
    expect(screen.queryByRole('button', { name: 'Add or update' })).not.toBeInTheDocument()
  })
})
