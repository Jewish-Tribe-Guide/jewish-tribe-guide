// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import { requestTellUs } from '@/lib/addHere'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/renderWithProviders'
import { ForcedViewport } from '@/lib/useIsMobile'
import type { Eruv } from '@/lib/eruv'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseLineFile } from '@/lib/eruvLine'
import { clearEruvStatuses } from '@/lib/useEruvStatuses'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import { ERUV_PAGE_START } from '@/test/eruvPageFixture'
import type { CategoryConfig } from '@/lib/categories'
import type { DirectoryResource } from '@/types'
import GenericDirectory from './GenericDirectory'

// ── The Eruv page on the shared category screen (boards P1 and P3, Nov 30) ──
// No screen of its own: GenericDirectory draws it, as it draws Synagogues.
// What's its own comes from its fields: a Status field gives each row its
// answer, and a Map field gives the page's map each eruv's line, above the
// list on a phone.

vi.mock('next/navigation', async () => {
  const { mockRouter } = await import('@/test/nextNavigationMock')
  return { useRouter: () => mockRouter, usePathname: () => '/test-community/eruv-information', useSearchParams: () => new URLSearchParams() }
})
// Fri Oct 9 2026, 3 PM in Philadelphia; candle lighting 6:12 PM.
vi.mock('@/lib/useNow', async (actual) => ({ ...(await actual<typeof import('@/lib/useNow')>()), useNow: () => Date.parse('2026-10-09T19:00:00Z'), useToday: () => '2026-10-09' }))
vi.mock('@/lib/askReader', () => ({ askReader: vi.fn(async () => ({ ok: false, reason: 'off' })), learnFrom: vi.fn(), forgetReaderAnswers: vi.fn() }))
// Google's map isn't in jsdom: a stand-in naming what it draws, which eruv
// it picks out, and a way to point at one on it or tap it.
vi.mock('./EruvMap', () => ({
  default: ({ eruvim, highlightId, onHover, onSelect, onHide, fullMapHref }: { eruvim: { id: string; name: string; tone: string }[]; highlightId?: string | null; onHover?: (id: string | null) => void; onSelect: (id: string) => void; onHide?: () => void; fullMapHref?: string }) => (
    <div>
      {onHide && (
        <button type="button" onClick={onHide}>
          Hide map
        </button>
      )}
      <p data-testid="eruv-map" data-highlight={highlightId ?? ''} data-full-map={fullMapHref ?? ''}>
        {eruvim.map((e) => `${e.name}:${e.tone}`).join(', ')}
      </p>
      {eruvim.map((e) => (
        <button key={e.id} type="button" data-testid={`map-eruv-${e.id}`} onMouseEnter={() => onHover?.(e.id)} onMouseLeave={() => onHover?.(null)} onClick={() => onSelect(e.id)}>
          {e.name} on the map
        </button>
      ))}
    </div>
  ),
}))
// Whether the screen is wide enough for the map beside the list (jsdom has
// no layout to measure).
const screenSize = vi.hoisted(() => ({ wide: false }))
vi.mock('./CategoryMap', async (actual) => ({ ...(await actual<typeof import('./CategoryMap')>()), useWide: () => screenSize.wide }))

const base: Omit<Eruv, 'id' | 'name'> = {
  category: 'eruv-information', hotline: null, statusUrl: 'https://example.org', statusDated: false,
  status: 'up', statusWords: 'The Eruv is Up!', statusPostedOn: null, statusCheckedAt: '2026-10-09T18:55:00Z', statusErrorAt: null, statusError: null,
}
const CC_LINE = parseLineFile(readFileSync(join(__dirname, '../../lib/__fixtures__/eruv/center-city.geojson'), 'utf8'))
const ERUVIM: (Eruv & { covers?: string; website?: string })[] = [
  { ...base, id: 'center-city', name: 'Center City Eruv', covers: 'Center City and South Philadelphia, including Jefferson.', website: 'https://www.centercityeruv.com/' },
  { ...base, id: 'lower-merion', name: 'Lower Merion Eruv', statusDated: true, statusPostedOn: '2026-10-02', covers: 'Lower Merion and Bala Cynwyd.', statusCheckedAt: '2026-10-07T14:00:00Z' },
  { ...base, id: 'elkins-park', name: 'Elkins Park Eruv', statusUrl: null, status: null, statusCheckedAt: null },
  { ...base, id: 'northeast', name: 'Northeast Eruv', statusSaid: { status: 'down', at: '2026-10-08T15:00:00Z' } },
]
const PAGE: CategoryConfig = makeCategory({ id: 'eruv-information', label: 'Eruv', pluralLabel: 'Eruvim', ...ERUV_PAGE_START })
const LISTINGS: DirectoryResource[] = ERUVIM.map((e) =>
  makeListing({
    id: e.id,
    category: 'eruv-information',
    name: e.name,
    address: undefined,
    ...(e.covers && { covers: e.covers }),
    ...(e.website && { website: e.website }),
    ...(e.statusUrl && { eruvStatus: { page: e.statusUrl } }),
  }),
)

const posted: unknown[] = []
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url)
      if (u.startsWith('/api/submissions')) {
        posted.push(JSON.parse(String(init?.body)))
        return new Response(JSON.stringify({ ok: true, id: 's1' }))
      }
      if (u.startsWith('/api/eruv/maps')) return new Response(JSON.stringify({ ok: true, maps: [{ id: 'center-city', map: CC_LINE }, { id: 'northeast', map: CC_LINE }] }))
      if (u.startsWith('/api/eruv')) return new Response(JSON.stringify({ ok: true, available: true, timezone: 'America/New_York', candles: 18 * 60 + 12, eruvim: ERUVIM }))
      return new Response(JSON.stringify({ ok: true }))
    }),
  )
})
afterEach(() => {
  posted.length = 0
  screenSize.wide = false
  localStorage.clear()
  clearEruvStatuses()
  cleanup()
  vi.unstubAllGlobals()
})

function show({ isMobile = false, page = PAGE } = {}) {
  return renderWithProviders(
    <ForcedViewport isMobile={isMobile}>
      <GenericDirectory category={page} items={LISTINGS} onUp={vi.fn()} onAdd={vi.fn()} onEdit={vi.fn()} onParamsChange={vi.fn()} />
    </ForcedViewport>,
    { content: { categories: [page] } },
  )
}
const row = (name: string) => screen.getAllByTestId('directory-row').find((r) => within(r).queryByTestId('row-name')?.textContent === name)!

describe('the Eruv page, on the shared category screen', () => {
  it('each row answers with its status and, on the same line, when it was checked, never where (the user, Dec 12)', async () => {
    show()
    await screen.findAllByTestId('row-checked')
    expect(within(row('Center City Eruv')).getByTestId('eruv-status')).toHaveTextContent('Up for this Shabbos · Checked 2:55 PM')
    expect(within(row('Center City Eruv')).getByTestId('eruv-status').querySelectorAll('p')).toHaveLength(1)
    // Older than today: the day.
    expect(within(row('Lower Merion Eruv')).getByTestId('eruv-status')).toHaveTextContent('Not posted yet this week · Checked Wed')
    // A visitor's word says so (board P3).
    expect(within(row('Northeast Eruv')).getByTestId('eruv-status')).toHaveTextContent('Down this Shabbos · From a visitor · Thu')
    // Nothing read: nothing under it.
    expect(within(row('Elkins Park Eruv')).getByTestId('eruv-status')).toHaveTextContent(/^No status online$/)
    // Where it goes is the listing's, not a line on the row.
    expect(screen.queryByText(/example\.org/)).not.toBeInTheDocument()
    expect(screen.queryByTestId('row-note')).not.toBeInTheDocument()
  })

  it('has the search box every category page has: a neighborhood finds the eruv that covers it', async () => {
    const user = userEvent.setup()
    show()
    await user.type(screen.getByRole('searchbox'), 'Bala Cynwyd')
    expect(await screen.findAllByTestId('directory-row')).toHaveLength(1)
    expect(screen.getByTestId('row-name')).toHaveTextContent('Lower Merion Eruv')
  })

  it('on a phone, its map is above the list, each eruv in its status’s colour, and no Map button', async () => {
    show({ isMobile: true })
    const map = await screen.findByTestId('eruv-map')
    expect(map).toHaveTextContent('Center City Eruv:green, Northeast Eruv:red')
    expect(map.compareDocumentPosition(screen.getByTestId('list-heading')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Hide map' })).not.toBeInTheDocument()
    expect(within(screen.getByTestId('list-heading')).queryByRole('link', { name: /Map/ })).not.toBeInTheDocument()
    // Full map is the Map tab with the eruv lines alone, and a ‹ back
    // here, as every page's Map has (Dec 7).
    const full = new URLSearchParams(map.getAttribute('data-full-map')!.split('?')[1])
    expect(full.get('eruv')).toBe('only')
    expect(full.get('from')).toBe(PAGE.id)
  })

  it('a page with a Map field has its map even without the Map capability', async () => {
    show({ isMobile: true, page: { ...PAGE, capabilities: { ...PAGE.capabilities, map: false } as CategoryConfig['capabilities'] } })
    expect(await screen.findByTestId('eruv-map')).toBeInTheDocument()
  })

  it('on a wide screen the map is beside the list; Hide map gives the list the width, Show map brings it back', async () => {
    const user = userEvent.setup()
    screenSize.wide = true
    show()
    await user.click(await screen.findByRole('button', { name: 'Hide map' }))
    expect(screen.queryByTestId('eruv-map')).not.toBeInTheDocument()
    await user.click(within(screen.getByTestId('list-heading')).getByRole('button', { name: /Show map/ }))
    expect(await screen.findByTestId('eruv-map')).toBeInTheDocument()
  })

  it('pointing at a row picks out its eruv on the map, and pointing at an eruv picks it out too', async () => {
    const user = userEvent.setup()
    screenSize.wide = true
    show()
    const map = await screen.findByTestId('eruv-map')
    // A move that moved (pointerHover): a list scrolled under a still
    // pointer picks nothing out.
    fireEvent.mouseMove(row('Center City Eruv'), { movementX: 2, movementY: 1 })
    expect(map).toHaveAttribute('data-highlight', 'center-city')
    fireEvent.mouseLeave(row('Center City Eruv'))
    await user.hover(screen.getByTestId('map-eruv-northeast'))
    expect(map).toHaveAttribute('data-highlight', 'northeast')
  })

  it('a row opens the shared listing: its Status first, with an Edit that is Up or Down', async () => {
    const user = userEvent.setup()
    show()
    await screen.findAllByTestId('row-checked')
    await user.click(within(row('Center City Eruv')).getByTestId('row-name'))
    const status = await screen.findByTestId('listing-eruv-status')
    // Where it was read sits at the box's foot beside Edit, without how
    // often, like every box's source (Dec 1).
    expect(within(status).getByTestId('eruv-status-from')).toHaveTextContent(/^From example\.org, 2:55 PM$/)
    expect(within(status).getByTestId('eruv-status')).not.toHaveTextContent('From')
    expect(screen.getByText('Center City and South Philadelphia, including Jefferson.')).toBeInTheDocument()
    await user.click(within(status).getByRole('button', { name: 'Edit' }))
    const sheet = await screen.findByRole('dialog', { name: 'Status' })
    expect(within(sheet).getByRole('button', { name: 'Up' })).toHaveAttribute('aria-pressed', 'true')
  })

  // Board F8 (Nov 30): Status is a regular field. An empty one shows
  // nothing, and one put in a box is drawn there.
  it('a listing with no status shows no Status box', async () => {
    const user = userEvent.setup()
    show()
    await screen.findAllByTestId('row-checked')
    await user.click(within(row('Elkins Park Eruv')).getByTestId('row-name'))
    await vi.waitFor(() => expect(screen.getAllByRole('heading', { name: 'Elkins Park Eruv' }).length).toBeGreaterThan(0))
    expect(screen.queryByTestId('listing-eruv-status')).not.toBeInTheDocument()
    expect(screen.queryByText('Not checked yet.')).not.toBeInTheDocument()
  })

  it('a Status put in Contact is a row of it, under its name, and not a box first', async () => {
    const user = userEvent.setup()
    show({ page: { ...PAGE, listingParts: { ...(ERUV_PAGE_START.listingParts ?? {}), contact: ['eruvStatus', 'website'] } } })
    await screen.findAllByTestId('row-checked')
    await user.click(within(row('Center City Eruv')).getByTestId('row-name'))
    const placed = await screen.findByTestId('placed-big')
    expect(placed).toHaveTextContent('Status')
    expect(within(placed).getByTestId('eruv-status')).toHaveTextContent('Up')
    expect(screen.queryByTestId('listing-eruv-status')).not.toBeInTheDocument()
  })

  it('tapping an eruv on the phone’s map opens its listing', async () => {
    const user = userEvent.setup()
    show({ isMobile: true })
    await user.click(await screen.findByTestId('map-eruv-center-city'))
    expect(await screen.findByTestId('listing-eruv-status')).toBeInTheDocument()
  })

  // Nov 9, the user: "why can't a user add an eruv?". The page's Tell us is
  // every category page's; Add a place yourself is the listing's form.
  it('Tell us opens the box, and Add a place yourself sends a new eruv to the queue', async () => {
    const user = userEvent.setup()
    show()
    // The header's Tell us (board phone-layout-7), outside this page.
    act(() => requestTellUs())
    const box = await screen.findByRole('dialog', { name: 'Tell us' })
    await user.click(within(box).getByRole('button', { name: 'Add a place yourself' }))
    const adding = await screen.findByRole('dialog', { name: 'Add to Eruvim' })
    // A page without addresses has nothing to search: straight to the form.
    await within(adding).findByTestId('editor-list')
    await user.click(within(adding).getByTestId('editor-row-name'))
    await user.type(within(adding).getByLabelText('Name'), 'Overbrook Eruv')
    await user.click(within(adding).getByRole('button', { name: 'Done' }))
    await user.click(screen.getByRole('button', { name: 'Send' }))
    await vi.waitFor(() => expect(posted).toHaveLength(1))
    expect(posted[0]).toMatchObject({ operation: 'create', payload: { name: 'Overbrook Eruv', category: 'eruv-information' } })
  })
})
