// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import { mockRouter } from '@/test/nextNavigationMock'
import { ListingsProvider } from '@/lib/listingsContext'
import { LocationProvider } from '@/lib/locationContext'
import { ChangesProvider } from '@/lib/changesContext'
import { makeSavedSearch } from '@/lib/savedSearches'
import type { ChangeLogRow } from '@/lib/whatChanged'
import type { Eruv } from '@/lib/eruv'
import { clearEruvStatuses } from '@/lib/useEruvStatuses'
import { ForcedViewport } from '@/lib/useIsMobile'
import { ScreenHeaderProvider, useScreenHeader } from '@/lib/headerVisibility'
import YouScreen from './YouScreen'
import { resetYourUpdatesForTests } from '@/lib/useYourUpdates'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community/you',
  useSearchParams: () => new URLSearchParams(),
}))

// The time, for a test that needs one (a saved eruv's "this Shabbos").
const clock = vi.hoisted(() => ({ at: null as number | null }))
vi.mock('@/lib/useNow', async (actual) => {
  const real = await actual<typeof import('@/lib/useNow')>()
  return { ...real, useNow: () => clock.at ?? real.useNow() }
})

const grocery = makeCategory({ id: 'grocery', label: 'Grocery', pluralLabel: 'Grocery', detailFields: [{ key: 'm', label: 'Kosher items', type: 'tags' }] })
const listings = [
  makeListing({ id: 'tj', name: 'Trader Joe’s', category: 'grocery', m: ['Challah'] }),
  makeListing({ id: 'ac', name: 'ACME', category: 'grocery', m: ['Challah'] }),
]
const save = (...ids: string[]) => localStorage.setItem('jpc:pinned-listings', JSON.stringify(ids.map((id) => ({ id, categoryId: 'grocery' }))))
const eruvPage = makeCategory({ id: 'eruv-information', label: 'Eruv Information', pluralLabel: 'Eruvim', hasAddress: false, detailFields: [{ key: 'eruvStatus', label: 'Status', type: 'eruvStatus' }] })
// Its listing, as every eruv is one (tracker 110).
const centerCityListing = makeListing({ id: 'center-city', name: 'Center City Eruv', category: 'eruv-information' })
const centerCity: Eruv = {
  id: 'center-city', name: 'Center City Eruv', category: 'eruv-information', hotline: null, statusUrl: 'https://example.org', statusDated: false,
  status: 'up', statusWords: 'The Eruv is Up!', statusPostedOn: null, statusCheckedAt: '2026-10-09T18:55:00Z', statusErrorAt: null, statusError: null,
}
// /api/eruv, answered; anything else as it was.
function eruvim(list: Eruv[]) {
  const real = globalThis.fetch
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
    String(url).startsWith('/api/eruv') ? Promise.resolve(new Response(JSON.stringify({ ok: true, available: true, timezone: 'America/New_York', candles: 18 * 60 + 12, eruvim: list }))) : real(url, init),
  )
}
// A finger's swipe left across a row.
function swipe(el: HTMLElement) {
  fireEvent.pointerDown(el, { pointerType: 'touch', clientX: 300, clientY: 100 })
  fireEvent.pointerMove(el, { pointerType: 'touch', clientX: 150, clientY: 100 })
  fireEvent.pointerUp(el, { pointerType: 'touch', clientX: 150, clientY: 100 })
}
const challah = makeSavedSearch({ words: 'challah', kind: 'category', categoryId: 'grocery', href: '/test-community/grocery?q=challah' })

function show(changes: ChangeLogRow[] | null = null, { mobile = false, items = listings } = {}) {
  return renderWithProviders(
    <ForcedViewport isMobile={mobile}>
      <LocationProvider>
        <ListingsProvider listings={items}>
          <ChangesProvider rows={changes}>
            <YouScreen />
          </ChangesProvider>
        </ListingsProvider>
      </LocationProvider>
    </ForcedViewport>,
    { content: { categories: [grocery, eruvPage] } },
  )
}

beforeEach(() => {
  localStorage.clear()
  resetYourUpdatesForTests()
})
afterEach(() => {
  cleanup()
  clock.at = null
  clearEruvStatuses()
  vi.unstubAllGlobals()
})

describe('You', () => {
  // Board W11 (the user, Nov 15): the same words on a phone and a computer,
  // and on a computer three dashed outlines where the cards will go.
  it('nothing saved: says how to save, and a computer draws where the cards will go', () => {
    show()
    expect(screen.getByTestId('you-empty')).toHaveTextContent('Nothing saved yet')
    expect(screen.getByTestId('you-empty')).toHaveTextContent('Tap the bookmark on any place.')
    // Two across since Dec 24: the page is the home's middle column, with the rail beside it.
    expect(screen.getByTestId('you-empty-cards').children).toHaveLength(2)
    expect(screen.getByTestId('category-hero-count')).toBeEmptyDOMElement()
  })

  // Job 20 (the user, Dec 16): like ESPN's "my teams", an empty You invites
  // "Pick your shul", which opens the page whose places list minyanim (by
  // field type), and saved shuls come first.
  describe('your shul', () => {
    const shul = makeCategory({ id: 'shuls', label: 'Shul', pluralLabel: 'Shuls', detailFields: [{ key: 'minyanim', label: 'Minyanim', type: 'minyanim' }] })
    const minyan = [{ id: 'm1', tefillah: 'shacharis', days: ['mon'], time: '7:00am' }]
    const bethEl = makeListing({ id: 'be', name: 'Beth El', category: 'shuls', minyanim: minyan })
    // Two more, for Add to You's picks: one nearer the centre, one further.
    let more: ReturnType<typeof makeListing>[] = []
    afterEach(() => {
      more = []
    })

    // Board Y1 (Dec 24): Add to You opens on the nearest shuls not saved
    // yet, nearest first; a saved one isn't offered. Board Y2: what's
    // typed replaces them, as plain rows. Board Y3: saving fills the
    // bookmark and the row and the sheet stay.
    it('Add to You opens on the nearest shuls you haven’t saved, and saving one keeps its row', async () => {
      const user = userEvent.setup()
      const at = (lat: number) => ({ lat, lng: -75.16 })
      more = [
        makeListing({ id: 'near', name: 'Made-up Near Shul', category: 'shuls', minyanim: minyan, geo: at(39.951) }),
        makeListing({ id: 'far', name: 'Made-up Far Shul', category: 'shuls', minyanim: minyan, geo: at(40.15) }),
        // On the shuls' page with no times of its own: not a shul to pick.
        makeListing({ id: 'hall', name: 'Made-up Hall', category: 'shuls', geo: at(39.95) }),
      ]
      withShuls([{ id: 'be', categoryId: 'shuls' }], true)
      await user.click(await screen.findByTestId('you-add'))
      const picks = await screen.findByTestId('you-picks')
      expect(within(picks).getAllByRole('option').map((o) => o.textContent?.replace(/^MU/, '').replace(/Shul · .*/, ''))).toEqual(['Made-up Near Shul', 'Made-up Far Shul'])
      expect(within(picks).getByTestId('search-lines').dataset.flat).toBe('true')
      await user.click(within(picks).getByRole('button', { name: 'Save Made-up Near Shul' }))
      expect(JSON.parse(localStorage.getItem('jpc:pinned-listings')!).map((x: { id: string }) => x.id)).toContain('near')
      expect(within(screen.getByTestId('you-picks')).getAllByRole('option')).toHaveLength(2)
      expect(screen.getByRole('dialog', { name: 'Add to You' })).toBeInTheDocument()
      // Typing swaps the picks for what was found, as rows in the sheet.
      await user.type(screen.getByRole('textbox', { name: 'Find a place to save' }), 'far shul')
      expect(screen.queryByTestId('you-picks')).toBeNull()
      expect(screen.getByTestId('search-lines').dataset.flat).toBe('true')
    })
    function withShuls(pins: { id: string; categoryId: string }[], mobile = false) {
      localStorage.setItem('jpc:pinned-listings', JSON.stringify(pins))
      return renderWithProviders(
        <ForcedViewport isMobile={mobile}>
          <LocationProvider>
            <ListingsProvider listings={[...listings, bethEl, ...more]}>
              <ChangesProvider rows={null}>
                <YouScreen />
              </ChangesProvider>
            </ListingsProvider>
          </LocationProvider>
        </ForcedViewport>,
        { content: { categories: [grocery, shul] } },
      )
    }

    it('nothing saved: “Pick your shul”, to the shuls, on a phone and a computer', () => {
      withShuls([], true)
      const empty = screen.getByTestId('you-empty')
      expect(within(empty).getByRole('link', { name: 'Pick your shul' })).toHaveAttribute('href', '/test-community/shuls')
      expect(empty).not.toHaveTextContent('Nothing saved yet')
      const card = within(screen.getByTestId('you-empty-cards')).getByRole('button', { name: /Pick your shul/ })
      fireEvent.click(card)
      expect(mockRouter.push).toHaveBeenCalledWith('/test-community/shuls')
    })

    it('a saved shul comes first, though saved before the rest', () => {
      withShuls([{ id: 'be', categoryId: 'shuls' }, { id: 'tj', categoryId: 'grocery' }])
      const names = [...screen.getByTestId('you-places').querySelectorAll('a')].map((a) => a.textContent)
      expect(names.findIndex((t) => t?.includes('Beth El'))).toBeLessThan(names.findIndex((t) => t?.includes('Trader Joe')))
    })
  })

  it('saved places, newest first, and saved searches with what they find now, in the home line’s words', async () => {
    save('ac', 'tj')
    localStorage.setItem('jpc:saved-searches', JSON.stringify([challah]))
    show()
    const places = within(screen.getByTestId('you-places')).getAllByRole('link').map((a) => a.textContent)
    expect(places[0]).toMatch(/^TJTrader Joe’s|Trader Joe’s/)
    expect(places[1]).toMatch(/ACME/)
    const searches = screen.getByTestId('you-searches')
    expect(within(searches).getByRole('link')).toHaveAttribute('href', '/test-community/grocery?q=challah')
    expect(await within(searches).findByText('Grocery · 2 with Challah')).toBeInTheDocument()
    expect(screen.getByText('Saved on this phone')).toBeInTheDocument()
    // Board W11: what's kept here, on the computer's photo.
    expect(screen.getByTestId('category-hero-count')).toHaveTextContent('2 places · 1 search')
  })

  it('removing a place says so, with Undo, which puts it back where it was', async () => {
    const user = userEvent.setup()
    save('ac', 'tj')
    show()
    await user.click(screen.getByRole('button', { name: 'Save ACME' }))
    expect(within(screen.getByTestId('you-places')).queryByText('ACME')).not.toBeInTheDocument()
    expect(screen.getByTestId('undo-toast')).toHaveTextContent('Removed from You')
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(JSON.parse(localStorage.getItem('jpc:pinned-listings')!).map((p: { id: string }) => p.id)).toEqual(['ac', 'tj'])
  })

  it('removing a search takes it off', async () => {
    const user = userEvent.setup()
    save('tj')
    localStorage.setItem('jpc:saved-searches', JSON.stringify([challah]))
    show()
    await user.click(screen.getByRole('button', { name: 'Save “challah”' }))
    expect(screen.queryByTestId('you-searches')).not.toBeInTheDocument()
    expect(localStorage.getItem('jpc:saved-searches')).toBeNull()
  })

  // Oct 15: the bookmark used to appear only on hover, flashing past every
  // row the mouse crossed, with a chevron it replaced. Now desktop's bookmark
  // is always there (a phone swipes, so it's desktop-only), and no row has a
  // chevron. Later the same day: "why wouldn't you use the same symbol that
  // we have on the listings and searches themselves?" So it's SaveButton,
  // filled, not a look of its own.
  it('desktop’s remove is the same bookmark as everywhere, always there, not on hover, and no row has a chevron', () => {
    save('tj')
    localStorage.setItem('jpc:saved-searches', JSON.stringify([challah]))
    show()
    const marks = screen.getAllByTestId('you-row-bookmark')
    expect(marks.map((m) => within(m).getByTestId('save-button').getAttribute('aria-label'))).toEqual(['Save Trader Joe’s', 'Save “challah”'])
    for (const m of marks) {
      expect(within(m).getByTestId('save-button')).toHaveAttribute('aria-pressed', 'true')
      for (const el of [m, ...m.querySelectorAll('*')]) expect(el.getAttribute('class') ?? '').not.toMatch(/opacity-0|group-hover:/)
      expect(m.className).toMatch(/\bdesktop:flex\b/)
    }
    // ChevronRightIcon's path.
    expect(document.querySelector('path[d="M9 18l6-6-6-6"]')).toBeNull()
  })

  // Oct 15: "Desktop You page shouldn't have swipe." A phone swipes a row
  // to Remove; desktop has its bookmark instead, as a listing row has no
  // swipe there either.
  it('a phone swipes a row to Remove; desktop doesn’t swipe at all', () => {
    save('tj')
    localStorage.setItem('jpc:saved-searches', JSON.stringify([challah]))
    show(null, { mobile: true })
    swipe(screen.getByText('Trader Joe’s'))
    expect(screen.getByRole('button', { name: 'Remove Trader Joe’s' })).toBeInTheDocument()
    swipe(screen.getByText('“challah”'))
    expect(screen.getByRole('button', { name: 'Remove “challah”' })).toBeInTheDocument()
    cleanup()

    show()
    swipe(screen.getByText('Trader Joe’s'))
    swipe(screen.getByText('“challah”'))
    expect(screen.queryByRole('button', { name: /^Remove / })).not.toBeInTheDocument()
  })

  it('a dot and two words on a place that changed since the last look; none the first time', async () => {
    save('tj', 'ac')
    const changes: ChangeLogRow[] = [
      {
        id: 7,
        createdAt: new Date(Date.now() - 60_000).toISOString(),
        kind: 'listing_edited',
        source: 'submission',
        item: null,
        submissionId: 's1',
        hidden: false,
        changes: [{ key: 'hours', label: 'Hours', value: 'Sunday 9 AM – 9 PM' }],
        listing: { id: 'tj', name: 'Trader Joe’s', category: 'grocery', status: 'approved' },
      },
    ]
    show(changes)
    expect(screen.queryByTestId('you-changed-dot')).not.toBeInTheDocument()
    cleanup()

    localStorage.setItem('jpc:you-seen-at', String(Date.now() - 3_600_000))
    show(changes)
    expect(await screen.findAllByTestId('you-changed-dot')).toHaveLength(1)
    expect(screen.getByText('New hours')).toBeInTheDocument()
  })

  // Nov 27, board S4c: what this phone sent, with where each stands. Live
  // opens the listing, with a dot when it's news; a rejection is only
  // "Not changed".
  it('Your updates: each one sent, named after its listing once read, with where it stands', async () => {
    const id = (n: number) => `00000000-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`
    const at = Date.parse('2026-11-26T15:00:00Z')
    localStorage.setItem(
      'jpc:your-updates:test-community',
      JSON.stringify([
        { kind: 'message', id: id(1), name: 'Bagel Factory now closes at 6 on…', what: 'Post', at, sent: { text: 'Bagel Factory now closes at 6 on Fridays.' } },
        { kind: 'submission', id: id(2), name: 'Sweet Box Bakery', what: 'Changes', at },
        { kind: 'submission', id: id(3), name: 'Kosher Corner', what: 'New place', at },
        { kind: 'message', id: id(4), name: 'Sababa is open Chol Hamoed this year,…', what: 'Post', at, sent: { text: 'Sababa is open Chol Hamoed this year, 11 to 9.' } },
      ]),
    )
    localStorage.setItem('jpc:you-seen-at', String(Date.parse('2026-11-27T10:00:00Z')))
    const asked: unknown[] = []
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      asked.push(JSON.parse(String(init?.body)))
      return new Response(
        JSON.stringify({
          ok: true,
          statuses: {
            [id(1)]: { state: 'live', href: '/test-community/grocery/bagel-factory', at: '2026-11-27T12:00:00Z', names: ['Bagel Factory', 'ACME'] },
            [id(2)]: { state: 'waiting' },
            [id(3)]: { state: 'not_changed' },
            [id(4)]: { state: 'waiting' },
          },
        }),
      )
    })
    show()
    expect(screen.queryByTestId('you-empty')).not.toBeInTheDocument()
    const section = await screen.findByTestId('you-updates')
    expect(within(section).getByRole('heading')).toHaveTextContent('Your updates')
    await within(section).findByText('Live')
    const rows = within(section).getAllByTestId('you-update')
    expect(rows.map((r) => r.textContent)).toEqual([
      'Bagel Factory and 1 morePost · Nov 26Live',
      'Sweet Box BakeryChanges · Nov 26Waiting',
      'Kosher CornerNew place · Nov 26Not used',
      'Your post“Sababa is open Chol…” · Nov 26Waiting',
    ])
    expect(within(section).getAllByTestId('you-update-dot')).toHaveLength(1)
    // Only a finished one comes off: Live and Not used, never Waiting.
    expect(rows.map((r) => within(r).queryByTestId('you-update-remove') !== null)).toEqual([true, false, true, false])
    expect(asked[0]).toEqual({ submissions: [id(2), id(3)], messages: [id(1), id(4)] })
  })

  it('a tap opens what was sent, by address: what went on the site, and the listing when it’s Live or Not used', async () => {
    const id = (n: number) => `00000000-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`
    const at = Date.parse('2026-11-26T15:00:00Z')
    localStorage.setItem(
      'jpc:your-updates:test-community',
      JSON.stringify([
        { kind: 'message', id: id(1), name: 'Bagel Factory closes at 6', what: 'Post', at, sent: { text: 'Bagel Factory closes at 6' } },
        { kind: 'submission', id: id(2), name: 'Sweet Box Bakery', what: 'Changes', at, sent: { rows: [{ label: 'Hours', value: 'Sunday 9 AM – 5 PM' }] } },
        { kind: 'submission', id: id(3), name: 'Kosher Corner', what: 'Changes', at, sent: { rows: [{ label: 'Phone', value: '215-555-0100' }] } },
      ]),
    )
    vi.stubGlobal('fetch', async () =>
      new Response(
        JSON.stringify({
          ok: true,
          statuses: {
            [id(1)]: { state: 'live', href: '/test-community/grocery/bagel-factory', at: '2026-11-27T12:00:00Z', names: ['Bagel Factory'], onSite: [{ label: 'Hours', value: 'Friday 7 AM – 6 PM' }] },
            [id(2)]: { state: 'not_changed', href: '/test-community/grocery/sweet-box', at: '2026-11-28T12:00:00Z', names: ['Sweet Box Bakery'] },
            [id(3)]: { state: 'waiting' },
          },
        }),
      ),
    )
    show()
    const section = await screen.findByTestId('you-updates')
    await within(section).findByText('Live')
    const open = within(section).getAllByTestId('you-update-open')

    mockRouter.push.mockClear()
    fireEvent.click(open[0])
    let sheet = await screen.findByTestId('you-update-sheet')
    expect(screen.getByText(/Your post, sent Nov 26/)).toBeInTheDocument()
    expect(sheet).toHaveTextContent('Bagel Factory closes at 6')
    expect(sheet).toHaveTextContent('Friday 7 AM – 6 PM')
    expect(within(sheet).getByTestId('you-update-see')).toHaveAttribute('href', '/test-community/grocery/bagel-factory')
    expect(within(sheet).getByTestId('you-update-sheet-remove')).toBeInTheDocument()
    // Its own entry in the browser's history (AGENTS.md).
    await vi.waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith(expect.stringContaining(`sheet=update%2F${id(1)}`), expect.anything()))
    fireEvent.keyDown(document, { key: 'Escape' })
    await vi.waitFor(() => expect(screen.queryByTestId('you-update-sheet')).not.toBeInTheDocument())

    fireEvent.click(open[1])
    sheet = await screen.findByTestId('you-update-sheet')
    expect(sheet).toHaveTextContent('Sunday 9 AM – 5 PM')
    expect(sheet).toHaveTextContent('A person looked at this on Nov 28 and left the listing as it was.')
    expect(within(sheet).getByTestId('you-update-see')).toHaveAttribute('href', '/test-community/grocery/sweet-box')
    fireEvent.keyDown(document, { key: 'Escape' })
    await vi.waitFor(() => expect(screen.queryByTestId('you-update-sheet')).not.toBeInTheDocument())

    fireEvent.click(open[2])
    sheet = await screen.findByTestId('you-update-sheet')
    expect(sheet).toHaveTextContent('A person checks it before it shows.')
    expect(within(sheet).queryByTestId('you-update-see')).not.toBeInTheDocument()
    expect(within(sheet).queryByTestId('you-update-sheet-remove')).not.toBeInTheDocument()
  })

  // Dec 12, board take-back: a post read into several parts that ended
  // differently says so, and its sheet shows each part.
  it('a post partly on the site says “Partly live”, and its sheet shows each part and where it stands', async () => {
    const id = (n: number) => `00000000-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`
    const at = Date.parse('2026-12-10T15:00:00Z')
    const text = 'Shalom Bakery now closes at 6 on Friday. Also Mekor Habracha moved Mincha to 4:15'
    localStorage.setItem('jpc:your-updates:test-community', JSON.stringify([{ kind: 'message', id: id(1), name: 'Shalom Bakery now closes at 6', what: 'Post', at, sent: { text } }]))
    vi.stubGlobal('fetch', async () =>
      new Response(
        JSON.stringify({
          ok: true,
          statuses: {
            [id(1)]: {
              state: 'live', href: '/test-community/bakery/shalom-bakery', at: '2026-12-11T12:00:00Z', names: ['Shalom Bakery'], onSite: [{ label: 'Hours', value: 'Friday 7 AM – 6 PM' }],
              parts: [
                { state: 'live', name: 'Shalom Bakery', change: 'Hours: Friday 7 AM – 6 PM', href: '/test-community/bakery/shalom-bakery' },
                { state: 'waiting', name: 'Mekor Habracha', change: 'Mincha: 4:15 PM' },
                { state: 'not_changed', name: 'Mekor Habracha', change: 'Phone: 215-555-0148', href: '/test-community/shuls/mekor-habracha' },
              ],
            },
          },
        }),
      ),
    )
    show()
    const section = await screen.findByTestId('you-updates')
    expect(await within(section).findByTestId('you-update-state')).toHaveTextContent('Partly live')
    fireEvent.click(within(section).getByTestId('you-update-open'))
    const sheet = await screen.findByTestId('you-update-sheet')
    expect(screen.getByTestId('you-update-lead')).toHaveTextContent('Your post, sent Dec 10 · Partly live')
    expect(sheet).toHaveTextContent(text)
    const parts = within(sheet).getAllByTestId('you-update-part')
    expect(parts.map((p) => p.textContent)).toEqual(['Shalom BakeryHours: Friday 7 AM – 6 PMLive', 'Mekor HabrachaMincha: 4:15 PMWaiting', 'Mekor HabrachaPhone: 215-555-0148Not used'])
    expect(parts.map((p) => p.querySelector('a')?.getAttribute('href') ?? null)).toEqual(['/test-community/bakery/shalom-bakery', null, '/test-community/shuls/mekor-habracha'])
    // The parts say it all: no second "On the site", no one listing's button.
    expect(within(sheet).queryByTestId('you-update-onsite')).not.toBeInTheDocument()
    expect(within(sheet).queryByTestId('you-update-see')).not.toBeInTheDocument()
    // A part still waits, so it stays on the list until every part is decided.
    expect(within(sheet).queryByTestId('you-update-sheet-remove')).not.toBeInTheDocument()
    expect(within(section).queryByTestId('you-update-remove')).not.toBeInTheDocument()
  })

  it('removing an update takes it off this phone only, with Undo putting it back where it was', async () => {
    const id = (n: number) => `00000000-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`
    const at = Date.parse('2026-11-26T15:00:00Z')
    localStorage.setItem(
      'jpc:your-updates:test-community',
      JSON.stringify([
        { kind: 'submission', id: id(1), name: 'Sweet Box Bakery', what: 'Changes', at },
        { kind: 'submission', id: id(2), name: 'Kosher Corner', what: 'Changes', at: at - 60_000 },
      ]),
    )
    const asked: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(String(url))
      return new Response(JSON.stringify({ ok: true, statuses: { [id(1)]: { state: 'live', href: '/x', at: '2026-11-27T12:00:00Z' }, [id(2)]: { state: 'not_changed' } } }))
    })
    show()
    const section = await screen.findByTestId('you-updates')
    await within(section).findByText('Live')
    fireEvent.click(within(section).getAllByTestId('you-update-remove')[0])
    await vi.waitFor(() => expect(within(section).getAllByTestId('you-update')).toHaveLength(1))
    // Nothing is sent: the admin isn't told.
    expect(asked.filter((u) => /remove|delete|inbox|submission/i.test(u))).toEqual([])
    await userEvent.click(await screen.findByRole('button', { name: /undo/i }))
    await vi.waitFor(() => expect(within(section).getAllByTestId('you-update').map((r) => r.textContent?.split('Changes')[0])).toEqual(['Sweet Box Bakery', 'Kosher Corner']))
  })

  // Dec 12, board take-back: a part still waiting can be taken back, at
  // once, with Undo; it then reads "Taken back".
  it('takes back a waiting part of a post, says so with Undo, and the part reads Taken back', async () => {
    const id = (n: number) => `00000000-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`
    localStorage.setItem('jpc:your-updates:test-community', JSON.stringify([{ kind: 'message', id: id(1), name: 'Shalom Bakery now closes at 6', what: 'Post', at: Date.parse('2026-12-10T15:00:00Z'), sent: { text: 'x' } }]))
    let taken = false
    const asked: unknown[] = []
    const part = (state: string) => ({ id: id(3), state, name: 'Mekor Habracha', change: 'Mincha: 4:15 PM' })
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (String(url).includes('/api/updates/take-back')) {
        const body = JSON.parse(String(init?.body))
        asked.push(body)
        taken = !body.undo
        return new Response(JSON.stringify({ ok: true }))
      }
      const parts = [{ id: id(2), state: 'live', name: 'Shalom Bakery', change: 'Hours: Friday 7 AM – 6 PM', href: '/b' }, part(taken ? 'taken_back' : 'waiting')]
      return new Response(JSON.stringify({ ok: true, statuses: { [id(1)]: { state: 'live', href: '/b', at: '2026-12-11T12:00:00Z', names: ['Shalom Bakery'], parts } } }))
    })
    show()
    const section = await screen.findByTestId('you-updates')
    await within(section).findByText('Partly live')
    fireEvent.click(within(section).getByTestId('you-update-open'))
    const sheet = await screen.findByTestId('you-update-sheet')
    // Only the waiting part has it.
    expect(within(sheet).getAllByTestId('you-update-part-take-back')).toHaveLength(1)
    await userEvent.click(within(sheet).getByTestId('you-update-part-take-back'))
    expect(asked).toEqual([{ message: id(1), part: id(3) }])
    const toast = await screen.findByTestId('undo-toast')
    expect(toast).toHaveTextContent('Taken back')
    expect(toast.querySelector('svg')).toBeNull()
    await vi.waitFor(() => expect(within(sheet).getAllByTestId('you-update-part')[1]).toHaveTextContent('Taken back'))
    expect(within(sheet).queryByTestId('you-update-part-take-back')).not.toBeInTheDocument()
    // Still partly live, and nothing waits now: it can come off the list.
    expect(screen.getByTestId('you-update-lead')).toHaveTextContent('Partly live')
    expect(within(sheet).getByTestId('you-update-sheet-remove')).toBeInTheDocument()
    await userEvent.click(within(toast).getByRole('button', { name: /undo/i }))
    expect(asked[1]).toEqual({ message: id(1), part: id(3), undo: true })
    await vi.waitFor(() => expect(within(sheet).getAllByTestId('you-update-part')[1]).toHaveTextContent('Waiting'))
  })

  it('a suggestion an admin decided first says it was already looked at, and shows how', async () => {
    const id = (n: number) => `00000000-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`
    localStorage.setItem('jpc:your-updates:test-community', JSON.stringify([{ kind: 'submission', id: id(1), name: 'Sweet Box Bakery', what: 'Changes', at: Date.parse('2026-12-10T15:00:00Z') }]))
    let decided = false
    vi.stubGlobal('fetch', async (url: string) => {
      if (String(url).includes('/api/updates/take-back')) {
        decided = true
        return new Response(JSON.stringify({ ok: false, decided: true }), { status: 409 })
      }
      return new Response(JSON.stringify({ ok: true, statuses: { [id(1)]: decided ? { state: 'live', href: '/x', at: '2026-12-11T12:00:00Z' } : { state: 'waiting' } } }))
    })
    show()
    const section = await screen.findByTestId('you-updates')
    await within(section).findByText('Waiting')
    fireEvent.click(within(section).getByTestId('you-update-open'))
    const sheet = await screen.findByTestId('you-update-sheet')
    await userEvent.click(within(sheet).getByTestId('you-update-take-back'))
    const toast = await screen.findByTestId('undo-toast')
    expect(toast).toHaveTextContent('Already looked at')
    expect(within(toast).queryByRole('button', { name: /undo/i })).not.toBeInTheDocument()
    await vi.waitFor(() => expect(screen.getByTestId('you-update-lead')).toHaveTextContent('Live'))
    expect(within(sheet).queryByTestId('you-update-take-back')).not.toBeInTheDocument()
  })

  it('no Your updates, and nothing asked, when nothing was sent', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    show()
    expect(screen.queryByTestId('you-updates')).not.toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining('/api/updates'), expect.anything())
  })

  // Oct 15: an eruv couldn't be saved; now it's saved from its listing as
  // the Eruv page's, and You says whether it's up.
  it('a saved restaurant in a category that can list minyanim says whether it’s open, not “No davening times”', () => {
    // Food has a minyanim field for the few restaurants that host one; a
    // place without any is a restaurant, and its row is its hours (Nov 15).
    const food = makeCategory({
      id: 'food',
      label: 'Food',
      pluralLabel: 'Food',
      detailFields: [
        { key: 'hours', label: 'Hours', type: 'hours', renderAs: 'row' },
        { key: 'minyanim', label: 'Minyanim', type: 'minyanim' },
      ],
    })
    const allDay = { open: '00:00', close: '23:59' }
    const hours = Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, allDay]))
    const cafe = makeListing({ id: 'cafe', name: 'HipCityVeg', category: 'food', hours })
    localStorage.setItem('jpc:pinned-listings', JSON.stringify([{ id: 'cafe', categoryId: 'food' }]))
    clock.at = new Date(2026, 9, 7, 14, 0).getTime()
    renderWithProviders(
      <ForcedViewport isMobile={false}>
        <LocationProvider>
          <ListingsProvider listings={[cafe]}>
            <ChangesProvider rows={null}>
              <YouScreen />
            </ChangesProvider>
          </ListingsProvider>
        </LocationProvider>
      </ForcedViewport>,
      { content: { categories: [food] } },
    )
    const row = screen.getByText('HipCityVeg').closest('.group') as HTMLElement
    expect(within(row).getByText(/^Open/)).toBeTruthy()
    expect(within(row).queryByText(/davening/i)).toBeNull()
  })

  it('a saved eruv: whether it’s up and who says so, opening its listing; removing it says so', async () => {
    const user = userEvent.setup()
    clock.at = Date.parse('2026-10-09T19:00:00Z') // Fri 3 PM in Philadelphia
    eruvim([centerCity])
    localStorage.setItem('jpc:pinned-listings', JSON.stringify([{ id: 'tj', categoryId: 'grocery' }, { id: 'center-city', categoryId: 'eruv-information' }]))
    show(null, { items: [...listings, centerCityListing] })
    const places = await screen.findByTestId('you-places')
    const links = within(places).getAllByRole('link')
    expect(links.map((a) => a.textContent)).toEqual([expect.stringContaining('Center City EruvUp for this Shabbos · From the eruv’s website'), expect.stringContaining('Trader Joe’s')])
    expect(links[0]).toHaveAttribute('href', '/test-community/eruv-information/center-city-eruv-center')
    expect(within(links[0]).getByText('Up for this Shabbos')).toHaveClass('text-green-700')
    await user.click(screen.getByRole('button', { name: 'Save Center City Eruv' }))
    expect(within(screen.getByTestId('you-places')).queryByText('Center City Eruv')).not.toBeInTheDocument()
    expect(screen.getByTestId('undo-toast')).toHaveTextContent('Removed from You')
  })

  it('a saved eruv that’s gone is skipped', async () => {
    eruvim([])
    localStorage.setItem('jpc:pinned-listings', JSON.stringify([{ id: 'tj', categoryId: 'grocery' }, { id: 'center-city', categoryId: 'eruv-information' }]))
    show()
    const places = await screen.findByTestId('you-places')
    expect(within(places).getAllByRole('link').map((a) => a.textContent)).toEqual([expect.stringContaining('Trader Joe’s')])
  })

  // Nov 16 (canvas "Search on You", boards 1-4 and 2b): a place or a search
  // can be saved without leaving You. The home's lines, under a box of You's
  // own, each with a bigger round bookmark.
  // Boards you-add-3 and you-add-6 (Dec 11): no search box on You. A phone
  // adds from "+ Add a place" under the title, or the + above "Nothing
  // saved yet"; a computer from an add card. Each opens "Add to You".
  describe('adding', () => {
    const box = () => screen.queryByRole('textbox', { name: 'Find a place to save' })
    const openFromPhone = async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(screen.getByTestId('you-add'))
      return screen.getByRole('dialog', { name: 'Add to You' })
    }

    it('no search box on the page until Add is pressed', () => {
      show(null, { mobile: true })
      expect(box()).not.toBeInTheDocument()
      cleanup()
      save('tj')
      show()
      expect(box()).not.toBeInTheDocument()
    })

    it('a phone with nothing saved: a + named Add a place, above “Nothing saved yet”, and the bookmark is a glyph in the sentence, not a button', () => {
      show(null, { mobile: true })
      const empty = screen.getByTestId('you-empty')
      const plus = within(empty).getByRole('button', { name: 'Add a place' })
      expect(plus.className).toMatch(/\bh-14\b/)
      expect(plus.className).toMatch(/bg-slate-100 text-ink/)
      expect(plus.compareDocumentPosition(within(empty).getByText('Nothing saved yet')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      const how = within(empty).getByText(/on any place\./)
      expect(how).toHaveTextContent('Tap the bookmark on any place.')
      expect(how.querySelector('svg')).not.toBeNull()
      expect(within(how).queryByRole('button')).not.toBeInTheDocument()
    })

    it('a phone with saves: “+ Add a place” across the top, 44px, grey with ink, before Places', () => {
      save('tj')
      show(null, { mobile: true })
      const add = screen.getByTestId('you-add')
      expect(add).toHaveTextContent('Add a place')
      expect(add.className).toMatch(/\bh-11\b/)
      expect(add.className).toMatch(/\bw-full\b/)
      expect(add.className).toMatch(/bg-slate-100 text-ink/)
      expect(add.compareDocumentPosition(screen.getByTestId('you-places')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('a computer: the first empty outline is the add card; with saves, an add card ends Places, or Searches when no place is saved', () => {
      show()
      const cards = screen.getByTestId('you-empty-cards')
      expect(cards.children[0]).toBe(within(cards).getByRole('button', { name: /Find a place to save/ }))
      cleanup()
      save('tj')
      show()
      const places = screen.getByTestId('you-places')
      expect([...places.querySelectorAll('[data-testid="you-add-card"]')]).toHaveLength(1)
      expect(places.lastElementChild!.lastElementChild).toHaveTextContent('Add a place')
      cleanup()
      localStorage.clear()
      localStorage.setItem('jpc:saved-searches', JSON.stringify([challah]))
      show()
      expect(within(screen.getByTestId('you-searches')).getByTestId('you-add-card')).toHaveTextContent('Add a place')
    })

    // Board Y1 (Dec 24): a phone opens on things to pick, so the keyboard
    // waits for a tap in the box.
    it('Add opens “Add to You” with the box waiting, not focused; Done closes it, and it opens empty again', async () => {
      const user = userEvent.setup()
      save('tj')
      show(null, { mobile: true })
      const sheet = await openFromPhone(user)
      expect(box()).toBeInTheDocument()
      expect(box()).not.toHaveFocus()
      await user.type(box()!, 'trader')
      await user.click(within(sheet).getByRole('button', { name: 'Done' }))
      await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add to You' })).not.toBeInTheDocument())
      await openFromPhone(user)
      expect(box()).toHaveValue('')
    })

    it('a computer’s add card opens it as a window; Escape closes it', async () => {
      const user = userEvent.setup()
      save('tj')
      show()
      await user.click(screen.getByTestId('you-add-card'))
      expect(screen.getByRole('dialog', { name: 'Add to You' })).toBeInTheDocument()
      expect(box()).toHaveFocus()
      await user.keyboard('{Escape}')
      expect(screen.queryByRole('dialog', { name: 'Add to You' })).not.toBeInTheDocument()
    })

    it('typing a name shows its place with the round bookmark, which saves it into Places right there', async () => {
      const user = userEvent.setup()
      mockRouter.push.mockClear()
      save('ac')
      show(null, { mobile: true })
      await openFromPhone(user)
      await user.type(box()!, 'trader')
      const lines = await screen.findByTestId('search-lines')
      const bookmark = within(lines).getByRole('button', { name: 'Save Trader Joe’s' })
      expect(bookmark).toHaveAttribute('aria-pressed', 'false')
      // Board 2b: a tinted 44px circle even before it's saved.
      expect(bookmark.className).toMatch(/\bh-11\b/)
      expect(bookmark.className).toMatch(/bg-slate-100/)
      await user.click(bookmark)
      expect(within(screen.getByTestId('search-lines')).getByRole('button', { name: 'Save Trader Joe’s' })).toHaveAttribute('aria-pressed', 'true')
      expect(within(screen.getByTestId('you-places')).getByText('Trader Joe’s')).toBeInTheDocument()
      expect(mockRouter.push).not.toHaveBeenCalled()
    })

    it('a kind of place’s line saves nothing (Dec 12); Enter still opens it, and closes the sheet', async () => {
      const user = userEvent.setup()
      mockRouter.push.mockClear()
      show(null, { mobile: true })
      await openFromPhone(user)
      await user.type(box()!, 'challah')
      const lines = await screen.findByTestId('search-lines')
      expect(within(lines).queryByRole('button', { name: /^Save “challah” in / })).not.toBeInTheDocument()
      await user.type(box()!, '{Enter}')
      expect(mockRouter.push).toHaveBeenCalledWith(expect.stringContaining('/test-community/grocery'))
      await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add to You' })).not.toBeInTheDocument())
    })

    it('nothing found says so', async () => {
      const user = userEvent.setup()
      show(null, { mobile: true })
      await openFromPhone(user)
      await user.type(box()!, 'zzzqqq')
      expect(await screen.findByTestId('you-search-nothing')).toHaveTextContent('Nothing in the guide for “zzzqqq”')
    })
  })
})

// The user, Nov 16: You names itself in the phone header, so a phone's page
// starts with its search.
describe('You — the header', () => {
  function HeaderTitle() {
    const h = useScreenHeader()
    return <p data-testid="header-state">{h ? `${h.title}${h.onBack ? ' ‹' : ''}` : 'none'}</p>
  }
  it('says You there, with no Back, and the page’s own title is for a screen reader', () => {
    renderWithProviders(
      <ScreenHeaderProvider>
        <ForcedViewport isMobile>
          <LocationProvider>
            <ListingsProvider listings={listings}>
              <ChangesProvider rows={null}>
                <YouScreen />
                <HeaderTitle />
              </ChangesProvider>
            </ListingsProvider>
          </LocationProvider>
        </ForcedViewport>
      </ScreenHeaderProvider>,
      { content: { categories: [grocery, eruvPage] } },
    )
    expect(screen.getByTestId('header-state')).toHaveTextContent(/^You$/)
    expect(screen.getByRole('heading', { level: 1, name: 'You' })).toHaveClass('sr-only')
  })
})

