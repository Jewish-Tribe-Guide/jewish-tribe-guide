// @vitest-environment jsdom
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, screen, within, type RenderResult } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { track } from '@vercel/analytics'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import { SITE_SETTINGS_DEFAULTS } from '@/lib/siteSettings'
import { LocationProvider } from '@/lib/locationContext'
import { HeaderCollapseProvider } from '@/lib/headerVisibility'
import { ListingsProvider } from '@/lib/listingsContext'
import type { DirectoryResource } from '@/types'
import { resetMockIntersectionObserver, setAllIntersecting, triggerAllIntersections } from '@/test/intersectionObserverMock'
import { mockRouter } from '@/test/nextNavigationMock'
import { markHomeReveal } from '@/lib/homeRevealSignal'
import { ForcedViewport } from '@/lib/useIsMobile'
import Landing from './Landing'
import { useLogSearchMiss } from '@/lib/useLogSearchMiss'
import { STATUS_AND_MAP } from '@/test/eruvPageFixture'

// Card tiles now render as real <Link>s (see sections.tsx's CardDef.href),
// which is what makes cmd/ctrl-click "open in new tab" work — that pulled
// useCommunitySlug() into Landing's own render for the first time, and that
// hook calls next/navigation's useRouter() unconditionally. See
// nextNavigationMock's own doc comment.
vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community',
  useSearchParams: () => new URLSearchParams(),
}))

vi.mock('@vercel/analytics', () => ({ track: vi.fn() }))
// Recorded, not run: the tests read what the search-miss log was told.
vi.mock('@/lib/useLogSearchMiss', () => ({ useLogSearchMiss: vi.fn() }))
// Zmanim come from a network request; each test says what it has. Loading
// by default, as on a page that's just opened.
const zmanimMock = vi.hoisted(() => ({ result: { data: null as unknown, status: 'loading' as string } }))
vi.mock('@/lib/useZmanim', () => ({ useZmanim: () => zmanimMock.result }))
// The question reader (an AI, over the network): off unless a test reads.
const readerMock = vi.hoisted(() => ({ answer: { ok: false, reason: 'off' } as unknown }))
vi.mock('@/lib/askReader', () => ({ askReader: vi.fn(async () => readerMock.answer), learnFrom: vi.fn(), forgetReaderAnswers: vi.fn() }))

/** The lines under the home box (SearchLines), each as its text. jsdom
 *  applies no CSS, so the phone's and the desktop's copies are both there:
 *  the first is enough. */
/** The computer's box. Tapping the phone's opens the search screen, whose
 *  search key puts the keyboard away rather than going (board T3). */
function heroBox(): HTMLElement {
  return within(screen.getByTestId('desktop-hero')).getByLabelText('Search resources')
}
function lineTexts(): string[] {
  const lists = screen.queryAllByTestId('search-lines')
  return lists.length ? within(lists[0]!).getAllByRole('option').map((o) => o.textContent ?? '') : []
}
// Stubbed: its own
// admin-set-date-range gating (activeCampaignBanner) is that component's own
// concern, not Landing's. What's under test here is Landing's own decision
// to hide it on mobile while actively searching — see the tests below.
vi.mock('@/components/home/CampaignBannerCard', () => ({
  default: () => <div data-testid="campaign-banner-stub" />,
}))

afterEach(() => {
  cleanup()
  resetMockIntersectionObserver()
})

const handlers = {
  onNavigate: vi.fn(),
  onOpenFlow: vi.fn(),
  coords: null,
}

// Landing now reads useLocation() directly (for the zmanim location label —
// see zmanimLocationLabel), which throws outside a LocationProvider. Wraps
// renderWithProviders' own element instead of duplicating its provider
// stack/options handling.
// useIsMobile() reads this — see the "back-navigation reveal" tests below,
// which only apply on mobile (see navTransitions.ts's own doc).
function mockViewport(isMobile: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: isMobile,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia
}

function renderLanding(
  props: Partial<ComponentProps<typeof Landing>> = {},
  options?: Parameters<typeof renderWithProviders>[1],
  // Defaults to null (the same as no provider at all — see useAllListings'
  // own doc) so every existing call site is unaffected; only tests that need
  // real per-category listing counts (the browse grid's sort order, place
  // search) supply this.
  listings: DirectoryResource[] | null = null,
): RenderResult {
  return renderWithProviders(
    // HeaderCollapseProvider: what SiteChrome always wraps Landing in.
    <HeaderCollapseProvider>
      <LocationProvider>
        <ListingsProvider listings={listings}>
          <Landing {...handlers} {...props} />
        </ListingsProvider>
      </LocationProvider>
    </HeaderCollapseProvider>,
    options,
  )
}

describe('Landing', () => {
  // The phone home (the user, Oct 17): no headline and no mission at the
  // top, but the guide's name, large, and who started it (board
  // home-current-dec13, Dec 13; a greeting before). The headline stays as
  // the page's heading, for screen readers and search engines.
  it('mobile: leads with the guide\'s name and who started it, not the headline and mission', () => {
    const grocery = makeCategory({ id: 'grocery', pluralLabel: 'Grocery Stores' })
    renderLanding(
      undefined,
      { content: { categories: [grocery], settings: { ...SITE_SETTINGS_DEFAULTS, desktopHeroHeadline: 'Welcome to the directory', mission: 'Everything nearby' } } },
      [makeListing({ id: 'g1', category: 'grocery' }), makeListing({ id: 'g2', category: 'grocery' })],
    )
    const hero = screen.getByTestId('phone-hero')
    // Above the phone's search, outside its section, so the computer shows
    // it too, under its search (board D4, Dec 16).
    const top = screen.getByTestId('home-title')
    expect(top.compareDocumentPosition(hero) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(top).toHaveTextContent(SITE_SETTINGS_DEFAULTS.name)
    expect(top).toHaveTextContent('Started by two friends')
    expect(within(top).getByRole('button', { name: 'How it works' })).toBeInTheDocument()
    expect(within(hero).queryByText(/Good (morning|afternoon|evening)/)).not.toBeInTheDocument()
    expect(within(hero).queryByText(/Kept up by the community/)).not.toBeInTheDocument()
    // The page's heading is the big line, as on a computer (heroTitle is no
    // longer edited in the admin, Nov 4); hidden, for screen readers.
    expect(within(hero).getByRole('heading', { level: 1, name: 'Welcome to the directory' })).toHaveClass('sr-only')
    expect(screen.queryByText('Everything nearby')).not.toBeInTheDocument()
    expect(screen.getAllByText('Grocery Stores').length).toBeGreaterThan(0)
  })

  // Tiles (the user, Oct 17): the list read as dull, three screens under six
  // headings. Every category as a tile, in the admin's order, no headings;
  // past twelve, a line of links. Still no photos to download.
  // The user, Oct 17: no group headings (under them, a group of one or two
  // left a tile alone in a row), and this is where a phone browses, so
  // every category is a tile, none in an "Also:" line.
  // Most places first (the user, Oct 17), the rest in the admin's order, and
  // no count under a tile.
  it('mobile: browsing is one list of categories, most places first, every category, no headings, no counts', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n']
    const cats = ids.map((id) => makeCategory({ id, pluralLabel: `Cat ${id}`, cardImageUrl: `https://images.unsplash.com/photo-${id}` }))
    const section = (n: number, cardIds: string[]) => ({
      id: `s${n}`,
      kind: 'section' as const,
      title: `Section ${n}`,
      sortOrder: n,
      cardIds,
      sharesRow: false,
    })
    renderLanding(
      undefined,
      {
        content: {
          categories: cats,
          homeSections: [section(1, ['n', 'a', 'b', 'c', 'd']), section(2, ['e', 'f', 'g', 'h', 'i']), section(3, ['j', 'k', 'l', 'm'])],
        },
      },
      [makeListing({ id: 'p1', category: 'n' }), makeListing({ id: 'p2', category: 'n' }), makeListing({ id: 'p3', category: 'm' })],
    )

    const tiles = within(screen.getByTestId('category-tiles'))
    // Each row: its name, nothing after it.
    const order = ['n', 'm', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l']
    expect(tiles.getAllByRole('listitem').map((li) => li.textContent)).toEqual(order.map((id) => expect.stringMatching(new RegExp(`Cat ${id}$`))))
    expect(tiles.getAllByRole('list')).toHaveLength(1)
    // One heading, the small label over the box (board K1c, Nov 11); no
    // group headings among the tiles.
    expect(tiles.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Explore by category'])
    expect(screen.queryByText('Also:')).not.toBeInTheDocument()
    expect(tiles.getByRole('link', { name: 'Cat m' })).toHaveAttribute('href', '/test-community/m')
    // No pictures (the user, Dec 12): a line icon each.
    expect(screen.getByTestId('home-browse-list').closest('section')!.querySelectorAll('img')).toHaveLength(0)
    expect(screen.getAllByTestId('tile-icon')).toHaveLength(order.length)
  })

  // Search takes you to the page (Oct 13): typing shows where it could go,
  // each line with what you'd find there, and nothing is answered in place.
  it('typing shows where it could go: the kind of place named, with how many there are', async () => {
    const user = userEvent.setup()
    const grocery = makeCategory({ id: 'grocery', label: 'Grocery', pluralLabel: 'Grocery Stores' })
    // A real label, not makeCategory's default "Grocery Store": search now reads
    // a category's label to know what kind of place it is (see ask.ts).
    const synagogue = makeCategory({ id: 'synagogue', label: 'Synagogue', pluralLabel: 'Synagogues' })
    renderLanding(undefined, { content: { categories: [grocery, synagogue] } }, [makeListing({ id: 'g', category: 'grocery', name: 'Corner Store' })])
    await user.type(heroBox(), 'grocery')

    expect(lineTexts()).toEqual(['Grocery Stores1 listing'])
    expect(screen.getAllByTestId('home-browse-list')[0]).toHaveClass('opacity-40')
  })

  // Two people tried the redesign prototype: one typed a question the way
  // they would into Google, and the item is tagged "Chalav", not "Cholov".
  // Word-for-word matching found nothing for either. Enter goes to the
  // page, with the words in its box (less the filler it started with).
  it('reads a question typed like into Google, and Enter goes to that kind of place with the words in its box', async () => {
    const user = userEvent.setup()
    mockRouter.push.mockClear()
    const grocery = makeCategory({
      id: 'grocery',
      label: 'Grocery Store',
      pluralLabel: 'Grocery Stores',
      detailFields: [{ key: 'm', label: 'Kosher items', type: 'tags' }],
    })
    const food = makeCategory({ id: 'restaurant', label: 'Food Establishment', pluralLabel: 'Food Establishments' })
    const listings = [
      makeListing({ id: 'g1', category: 'grocery', name: 'ShopRite', m: ['Chalav Yisroel Milk'] }),
      makeListing({ id: 'g2', category: 'grocery', name: 'Acme Grocery', m: ['Challah'] }),
      makeListing({ id: 'f1', category: 'restaurant', name: 'Some Cafe' }),
    ]
    renderLanding(undefined, { content: { categories: [grocery, food] } }, listings)
    const box = heroBox()

    await user.type(box, 'where can I buy cholov yisroel milk')
    // Chalav Yisroel Milk, an item in three words, is understood: the line
    // says so, and the AI isn't asked (the user, Oct 13).
    expect(lineTexts()[0]).toBe('Grocery Stores1 with Chalav Yisroel Milk')
    await user.keyboard('{Enter}')
    expect(mockRouter.push).toHaveBeenCalledWith('/test-community/grocery?q=cholov+yisroel+milk')

    await user.clear(box)
    await user.type(box, 'kosher food')
    expect(lineTexts()).toEqual(['Food Establishments1 listing'])
  })

  // Reported live: mobile has no HeroSearchDropdown of its own (see
  // HeroHeading's own doc) — typing re-filters the grid further down the
  // page in place instead, with the campaign banner sitting in normal flow
  // between the search box and that grid, pushing the answer further from
  // the box the same way desktop's old "answer in a card near the bottom"
  // problem did. Hidden here specifically while there's an active query, not
  // as a "no promotions during search" rule — it reappears the instant the
  // search is cleared. ForcedViewport, not the mobileSection DOM-scoping
  // trick the test above uses: this is gated on the real `isMobile` value
  // (Landing.tsx's own `!(isMobile && q)`), which starts false regardless of
  // matchMedia in jsdom (see that test's own comment) and so needs forcing
  // to exercise at all.
  it('mobile: hides the campaign banner while actively searching, and brings it back once the search is cleared', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <ForcedViewport isMobile>
        <HeaderCollapseProvider>
          <LocationProvider>
            <ListingsProvider listings={null}>
              <Landing {...handlers} />
            </ListingsProvider>
          </LocationProvider>
        </HeaderCollapseProvider>
      </ForcedViewport>,
      { content: { categories: [makeCategory()] } },
    )
    const search = heroBox()

    expect(screen.getByTestId('campaign-banner-stub')).toBeInTheDocument()

    await user.type(search, 'grocery')
    expect(screen.queryByTestId('campaign-banner-stub')).not.toBeInTheDocument()

    await user.clear(search)
    expect(screen.getByTestId('campaign-banner-stub')).toBeInTheDocument()
  })

  // Desktop's own HeroSearchDropdown already opens right under the search
  // box and paints over whatever's below it (including this banner) while
  // there are results to show — see that component's own doc. No separate
  // hide-while-searching rule is needed (or wanted) on top of that, so the
  // banner stays mounted regardless of `q` here.
  it("desktop: keeps the campaign banner mounted while searching — HeroSearchDropdown's own overlay covers it instead", async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <ForcedViewport isMobile={false}>
        <HeaderCollapseProvider>
          <LocationProvider>
            <ListingsProvider listings={null}>
              <Landing {...handlers} />
            </ListingsProvider>
          </LocationProvider>
        </HeaderCollapseProvider>
      </ForcedViewport>,
      { content: { categories: [makeCategory()] } },
    )

    await user.type(heroBox(), 'grocery')

    expect(screen.getByTestId('campaign-banner-stub')).toBeInTheDocument()
  })

  it('Enter on a search that finds nothing stays here and says so, with where to ask', async () => {
    const user = userEvent.setup()
    mockRouter.push.mockClear()
    renderLanding(undefined, { content: { categories: [makeCategory()] } }, [])

    // The computer's box: a phone's opens the search screen, an address of
    // its own (search-screen.spec.ts).
    await user.type(within(screen.getByTestId('desktop-hero')).getByLabelText('Search resources'), 'xyznotreal{Enter}')

    expect(await screen.findAllByText('Nothing in the guide for “xyznotreal”.')).not.toHaveLength(0)
    expect(screen.getAllByRole('button', { name: 'Ask in a WhatsApp group' }).length).toBeGreaterThan(0)
    expect(mockRouter.push).not.toHaveBeenCalled()
  })

  // Nov 28 (board R2, as a category page's card): Add what was searched
  // for, opening the site's own Add already searching; not where the
  // community takes no additions.
  it('a search that finds nothing offers to add it', async () => {
    const user = userEvent.setup()
    const opened: unknown[] = []
    const take = (e: Event) => opened.push((e as CustomEvent).detail)
    document.addEventListener('jpc:open-add', take)
    try {
      renderLanding(undefined, { content: { categories: [makeCategory()] } }, [])
      await user.type(heroBox(), 'Bagel Factory')
      await user.click(screen.getAllByRole('button', { name: 'Add Bagel Factory' })[0]!)
      expect(opened).toEqual([{ add: true, query: 'Bagel Factory' }])
    } finally {
      document.removeEventListener('jpc:open-add', take)
    }
  })

  it('offers no Add where the community takes no additions', async () => {
    const user = userEvent.setup()
    renderLanding(undefined, { content: { categories: [makeCategory()] }, community: { ui: { contributions: { add: false } } } as never }, [])
    await user.type(heroBox(), 'Bagel Factory')
    expect(screen.getAllByRole('button', { name: 'Ask in a WhatsApp group' }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Add Bagel Factory' })).not.toBeInTheDocument()
  })

  // Not only on Enter: most people never press it (the user, Oct 27).
  it('a search that finds nothing says so as it is typed, without Enter', async () => {
    const user = userEvent.setup()
    const grocery = makeCategory({ id: 'grocery', label: 'Grocery', pluralLabel: 'Grocery Stores' })
    renderLanding(undefined, { content: { categories: [grocery] } }, [makeListing({ id: 'l1', category: 'grocery', name: 'Test Grocery' })])
    const box = heroBox()

    await user.type(box, 'xyznotreal')
    expect(screen.getAllByText('Nothing in the guide for “xyznotreal”.').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: 'Ask in a WhatsApp group' }).length).toBeGreaterThan(0)

    await user.clear(box)
    await user.type(box, 'test gro')
    expect(screen.queryByText(/Nothing in the guide/)).not.toBeInTheDocument()
    expect(lineTexts()[0]).toMatch(/Test Grocery/)
  })

  // A place's name is the first line, and Enter opens its listing (board 2b)
  // — the listing alone, no search carried along to narrow its page.
  it("a place's name is the first line, and Enter opens its listing", async () => {
    const user = userEvent.setup()
    mockRouter.push.mockClear()
    const grocery = makeCategory({ id: 'grocery', label: 'Grocery', pluralLabel: 'Grocery Stores' })
    renderLanding(
      undefined,
      { content: { categories: [grocery] } },
      [makeListing({ id: 'l1', category: 'grocery', name: 'Test Grocery' })],
    )

    await user.type(heroBox(), 'test gro')
    expect(lineTexts()[0]).toMatch(/^TGTest GroceryGrocery/)
    await user.keyboard('{Enter}')

    expect(mockRouter.push).toHaveBeenCalledWith(expect.stringMatching(/^\/test-community\/grocery\/test-grocery/))
    expect(vi.mocked(track)).toHaveBeenCalledWith('listing_opened', { listing: 'Test Grocery', category: 'grocery', source: 'search' })
  })

  // An item is its category's page, the item in its box, where the page
  // ticks Has: Cheddar Cheese and each row says it (see GenericDirectory).
  it('an item goes to the page of the stores that have it, the item in its box', async () => {
    const user = userEvent.setup()
    mockRouter.push.mockClear()
    const grocery = makeCategory({ id: 'grocery', label: 'Grocery', pluralLabel: 'Grocery Stores', detailFields: [{ key: 'm', label: 'Kosher items', type: 'tags' }] })
    renderLanding(
      undefined,
      { content: { categories: [grocery] } },
      [makeListing({ id: 'l1', category: 'grocery', name: 'Test Grocery', m: ['Cheddar Cheese'] })],
    )

    await user.type(heroBox(), 'cheddar')
    expect(lineTexts()).toEqual(['Grocery Stores1 with Cheddar Cheese'])
    await user.keyboard('{Enter}')

    expect(mockRouter.push).toHaveBeenCalledWith('/test-community/grocery?q=cheddar')
  })

  // A question only the reader follows: its reading decides the page, and
  // the page gets the reading as its Filters (read=1: the words aren't
  // searched again there).
  // The user, Oct 13: "kosher wine" from home was "super inconsistent",
  // and Enter waited for the AI though the line already showed the answer.
  // A question our own search understood (its first line says what it
  // found) is never sent to the reader, and Enter goes at once.
  it('a question our own search understood isn’t sent to the reader: Enter goes where its line says, at once', async () => {
    const user = userEvent.setup()
    mockRouter.push.mockClear()
    const { askReader, learnFrom } = await import('@/lib/askReader')
    vi.mocked(askReader).mockClear()
    vi.mocked(learnFrom).mockClear()
    readerMock.answer = { ok: true, reading: { categories: [{ id: 'restaurant' }] } }
    const grocery = makeCategory({ id: 'grocery', label: 'Grocery', pluralLabel: 'Grocery', detailFields: [{ key: 'm', label: 'Kosher items', type: 'tags' }] })
    // A Food place whose type is "Wine Bar": "wine" there isn't an item,
    // so the question would once have gone to the AI.
    const food = makeCategory({ id: 'restaurant', label: 'Food', pluralLabel: 'Food', detailFields: [{ key: 't', label: 'Type', type: 'select', filterable: true, options: [{ value: 'Wine Bar', label: 'Wine Bar' }] }] })
    try {
      renderLanding(undefined, { content: { categories: [grocery, food] } }, [
        makeListing({ id: 'g1', category: 'grocery', name: 'ShopRite', m: ['Wine'] }),
        makeListing({ id: 'g2', category: 'grocery', name: 'Acme', m: ['Wine'] }),
        makeListing({ id: 'f1', category: 'restaurant', name: 'Bistro', t: 'Wine Bar' }),
      ])
      await user.type(heroBox(), 'kosher wine')
      expect(lineTexts()[0]).toBe('Grocery2 with Wine')
      await user.keyboard('{Enter}')
      expect(mockRouter.push).toHaveBeenCalledWith('/test-community/grocery?q=wine')
      await new Promise((r) => setTimeout(r, 1200))
      expect(askReader).not.toHaveBeenCalled()
      expect(learnFrom).not.toHaveBeenCalled()
    } finally {
      readerMock.answer = { ok: false, reason: 'off' }
    }
  })

  // The AI isn't part of the search (the user, Oct 27: "feels weird to
  // search, get an answer, then see reading question, then get a different
  // answer"). A question our own search found nothing for is read in the
  // background on Enter, for the admin's Read questions tab; the page never
  // waits for it or uses it, and typing alone reads nothing.
  // Board T3: a phone's search key puts the keyboard away, and still reads
  // the search in the background, as Enter does on a computer.
  it('the phone screen’s search key reads it in the background, and stays', async () => {
    const user = userEvent.setup()
    mockRouter.push.mockClear()
    const { learnFrom } = await import('@/lib/askReader')
    vi.mocked(learnFrom).mockClear()
    renderLanding(undefined, undefined, [makeListing({ id: 'g1', category: 'grocery', name: 'Grill' })])
    await user.click(within(screen.getByTestId('phone-hero')).getByLabelText('Search resources'))
    const box = within(await screen.findByTestId('search-screen')).getByLabelText('Search resources')
    mockRouter.push.mockClear() // opening the screen writes its own address
    await user.type(box, 'somewhere fleishig{Enter}')
    expect(vi.mocked(learnFrom).mock.calls).toEqual([['somewhere fleishig', 'test-community']])
    expect(box).not.toHaveFocus()
    expect(box).toHaveValue('somewhere fleishig')
    expect(mockRouter.push).not.toHaveBeenCalled()
  })

  it('a question our own search found nothing for is read in the background on Enter, and never answers', async () => {
    const user = userEvent.setup()
    mockRouter.push.mockClear()
    const { askReader, learnFrom } = await import('@/lib/askReader')
    vi.mocked(askReader).mockClear()
    vi.mocked(learnFrom).mockClear()
    readerMock.answer = { ok: true, reading: { categories: [{ id: 'restaurant', select: { t: ['Meat'] } }] } }
    const food = makeCategory({ id: 'restaurant', label: 'Food', pluralLabel: 'Food', detailFields: [{ key: 't', label: 'Type', type: 'select', filterable: true, options: [{ value: 'Meat', label: 'Meat' }, { value: 'Dairy', label: 'Dairy' }] }] })
    try {
      renderLanding(undefined, { content: { categories: [food] } }, [
        makeListing({ id: 'm', category: 'restaurant', name: 'Grill', t: 'Meat' }),
        makeListing({ id: 'd', category: 'restaurant', name: 'Cafe', t: 'Dairy' }),
      ])
      // The computer's box: a phone's opens the search screen (search-screen.spec.ts).
      await user.type(within(screen.getByTestId('desktop-hero')).getByLabelText('Search resources'), 'somewhere fleishig')
      await new Promise((r) => setTimeout(r, 1200))
      expect(askReader).not.toHaveBeenCalled()
      expect(learnFrom).not.toHaveBeenCalled()

      await user.keyboard('{Enter}')
      expect(vi.mocked(learnFrom).mock.calls).toEqual([['somewhere fleishig', 'test-community']])
      expect(await screen.findAllByText('Nothing in the guide for “somewhere fleishig”.')).not.toHaveLength(0)
      await new Promise((r) => setTimeout(r, 50))
      expect(mockRouter.push).not.toHaveBeenCalled()
      expect(screen.queryByText(/Reading your question/)).not.toBeInTheDocument()
    } finally {
      readerMock.answer = { ok: false, reason: 'off' }
    }
  })

  // Dec 12: no trust band on either home. How the guide stays right is a
  // section of About (HowItStaysRight); a listing's own dates carry the
  // rest (the user: "we want listings and the about to be the trust").
  it('no trust band on a computer or a phone', () => {
    const groc = makeCategory({ id: 'grocery', kind: 'listing', pluralLabel: 'Grocery Stores' })
    const place = makeListing({ id: 'g1', name: 'Test Grocery', category: 'grocery' })
    for (const phone of [false, true]) {
      mockViewport(phone)
      renderLanding(undefined, { content: { categories: [groc], homeSections: [] } }, [place])
      expect(screen.queryByText(/Kept up by the community/)).not.toBeInTheDocument()
      cleanup()
    }
    mockViewport(false)
  })

  // Landing never remounts when a category's back arrow returns here — Next
  // keeps this exact instance alive instead of tearing it down (confirmed
  // live; see globals.css's `.reveal-slide-back` doc) — so nothing in
  // React's own lifecycle (a render, an effect re-running) ever fires again
  // on this reveal. An IntersectionObserver is what actually catches it
  // (real layout visibility, independent of React), gated on
  // markHomeReveal()/consumeHomeReveal() so an ordinary scroll-driven
  // intersection change doesn't also trigger it.
  describe('the mobile back-arrow reveal (reveal-slide-back)', () => {
    afterEach(() => mockViewport(false))

    it('applies reveal-slide-back once a pending reveal actually intersects', () => {
      mockViewport(true)
      const grocery = makeCategory({ id: 'grocery', pluralLabel: 'Grocery Stores' })
      renderLanding(undefined, { content: { categories: [grocery] } })
      const main = document.querySelector('main')!
      expect(main.className).toContain('animate-[fadeIn_180ms_ease-out]')

      markHomeReveal()
      // An intersection callback reporting NOT intersecting must be a
      // no-op regardless of a pending reveal — only isIntersecting: true
      // ever applies the slide (see Landing's own doc on why there's no
      // separate "ignore the first callback" special case any more).
      act(() => setAllIntersecting(false))
      expect(main.className).not.toContain('reveal-slide-back')

      act(() => triggerAllIntersections())
      expect(main.className).toContain('reveal-slide-back')
      expect(main.className).not.toContain('animate-[fadeIn_180ms_ease-out]')

      // Deliberately never reverts to animate-[fadeIn_180ms_ease-out] —
      // see this className's own doc on why swapping it back caused a
      // visible flash on a real device (a fresh animation-name value
      // restarts whatever's newly named, including a fade-from-transparent
      // on already-visible content). This assertion is a weak guard, not
      // real regression coverage: it passes against the OLD buggy code
      // too (confirmed directly), since the bug lived in an
      // onAnimationEnd handler that only ever fired from a real
      // 'animationend' event — jsdom has no AnimationEvent/
      // animation-timeline support at all, so nothing here can actually
      // trigger it either way. Kept anyway as a sanity check that a plain
      // intersection update alone (no real animation involved) doesn't
      // touch the class.
      act(() => setAllIntersecting(false))
      expect(main.className).toContain('reveal-slide-back')
    })

    it('ignores an ordinary reveal with no pending back-navigation', () => {
      mockViewport(true)
      const grocery = makeCategory({ id: 'grocery', pluralLabel: 'Grocery Stores' })
      renderLanding(undefined, { content: { categories: [grocery] } })
      const main = document.querySelector('main')!

      // No markHomeReveal() this time — an ordinary scroll-driven
      // intersection change becoming true must never apply the slide on
      // its own.
      act(() => triggerAllIntersections())
      expect(main.className).not.toContain('reveal-slide-back')
    })

    it('applies the slide even when the FIRST-EVER intersection callback is the one reporting true', () => {
      // Regression guard for the actual production bug: a live capture
      // against a real deployment showed the observer's first-ever
      // callback can itself be the "became visible again" event, with no
      // earlier "became hidden" callback ever arriving to be skipped
      // first — the browser can coalesce a fast hide-then-reveal into one
      // notification. An earlier version of this effect specifically
      // ignored the observer's first-ever callback on the assumption it
      // always reports harmless pre-existing state, which silently ate
      // this exact case.
      mockViewport(true)
      const grocery = makeCategory({ id: 'grocery', pluralLabel: 'Grocery Stores' })
      renderLanding(undefined, { content: { categories: [grocery] } })
      const main = document.querySelector('main')!

      markHomeReveal()
      act(() => triggerAllIntersections())
      expect(main.className).toContain('reveal-slide-back')
    })

    it('does nothing on desktop even with a reveal pending', () => {
      mockViewport(false)
      const grocery = makeCategory({ id: 'grocery', pluralLabel: 'Grocery Stores' })
      renderLanding(undefined, { content: { categories: [grocery] } })
      const main = document.querySelector('main')!

      markHomeReveal()
      act(() => triggerAllIntersections())
      expect(main.className).not.toContain('reveal-slide-back')
    })
  })

})

// A search that finds nothing shows what's close, then where to ask — and
// still counts as a miss, since it is one.
describe('Landing — when nothing matches', () => {
  const grocery = makeCategory({ id: 'grocery', label: 'Grocery', pluralLabel: 'Grocery Stores', detailFields: [{ key: 'm', label: 'Kosher items', type: 'tags' }] })
  const whatsapp = makeCategory({ id: 'whatsapp', label: 'WhatsApp Group', pluralLabel: 'WhatsApp Groups' })
  const store = makeListing({ id: 'l1', category: 'grocery', name: 'Test Grocery', m: ['Pretzel Buns'] })

  // The closest question that finds something, a word left out, as lines
  // that say what was left out: never as if it were what was asked.
  it('offers the closest search as such, and logs the question as a miss', async () => {
    const user = userEvent.setup()
    renderLanding(undefined, { content: { categories: [grocery, whatsapp] } }, [store])
    await user.type(heroBox(), 'packaged pretzels')

    expect(lineTexts()).toEqual(['Grocery Stores1 for “pretzels” · nothing for “packaged”'])
    const lastCall = vi.mocked(useLogSearchMiss).mock.calls.at(-1)![0]
    expect(lastCall).toMatchObject({ query: 'packaged pretzels' })
  })

  it('with nothing close either, Enter says so and offers only to ask (the user, Oct 10)', async () => {
    const user = userEvent.setup()
    renderLanding(undefined, { content: { categories: [grocery] } }, [store])
    await user.type(heroBox(), 'dentist{Enter}')

    expect(await screen.findAllByText('Nothing in the guide for “dentist”.')).not.toHaveLength(0)
    expect(screen.queryByRole('link', { name: /Add it to the guide/ })).not.toBeInTheDocument()
    expect(vi.mocked(useLogSearchMiss).mock.calls.at(-1)![0]).toMatchObject({ query: 'dentist', hasResults: false })
  })
})

// The community's neighborhoods reach the home search: "food in Rittenhouse".
describe('Landing — neighborhoods', () => {
  it('counts only what\u2019s in the neighborhood named, and the page gets the words', async () => {
    const user = userEvent.setup()
    mockRouter.push.mockClear()
    const food = makeCategory({ id: 'restaurant', label: 'Food', pluralLabel: 'Food' })
    const near = makeListing({ id: 'n', category: 'restaurant', name: 'Square Cafe', geo: { lat: 39.9497, lng: -75.172 } })
    const far = makeListing({ id: 'f', category: 'restaurant', name: 'Far Cafe', geo: { lat: 40.1, lng: -75.0 } })
    renderLanding(undefined, { content: { categories: [food] }, community: { slug: 'philly' } }, [near, far])
    await user.type(heroBox(), 'food in rittenhouse')
    expect(lineTexts()).toEqual(['Food1 for “in rittenhouse”'])
    await user.keyboard('{Enter}')
    expect(mockRouter.push).toHaveBeenCalledWith('/philly/restaurant?q=in+rittenhouse')
  })
})
// A shared question (/[community]/ask/[question], see shareAnswer.ts) goes
// where Enter would: the address is replaced, so Back doesn't land on a
// page that leaves again.
describe('Landing — a shared question', () => {
  const grocery = makeCategory({ id: 'grocery', label: 'Grocery', pluralLabel: 'Grocery Stores', detailFields: [{ key: 'm', label: 'Kosher items', type: 'tags' }] })
  const store = makeListing({ id: 'l1', category: 'grocery', name: 'Test Grocery', m: ['Challah'] })

  afterEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('goes to the page Enter would', async () => {
    mockRouter.replace.mockClear()
    renderLanding({ initialQuery: 'where can I get challah' }, { content: { categories: [grocery] } }, [store])
    await vi.waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/test-community/grocery?q=challah'))
  })

  // Nobody pressed Enter on a shared link: it's not read, and says at once
  // that it found nothing.
  it('a shared question that finds nothing says so at once, and isn’t read', async () => {
    const { askReader, learnFrom } = await import('@/lib/askReader')
    vi.mocked(askReader).mockClear()
    vi.mocked(learnFrom).mockClear()
    mockRouter.replace.mockClear()
    renderLanding({ initialQuery: 'dentist' }, { content: { categories: [grocery] } }, [store])
    expect(await screen.findAllByText('Nothing in the guide for “dentist”.')).not.toHaveLength(0)
    await new Promise((r) => setTimeout(r, 50))
    expect(askReader).not.toHaveBeenCalled()
    expect(learnFrom).not.toHaveBeenCalled()
    expect(mockRouter.replace).not.toHaveBeenCalled()
  })

  it('stops naming the shared question in the address once another is asked', async () => {
    window.history.replaceState(null, '', '/test-community/ask/dentist')
    const user = userEvent.setup()
    renderLanding({ initialQuery: 'dentist' }, { content: { categories: [grocery] } }, [store])
    await user.clear(within(screen.getByTestId('desktop-hero')).getByLabelText('Search resources'))
    await user.type(within(screen.getByTestId('desktop-hero')).getByLabelText('Search resources'), 'wine')
    expect(window.location.pathname).toBe('/test-community')
  })
})

describe('Landing — "is the eruv up"', () => {
  const eruv = makeCategory({ id: 'eruv-information', label: 'Eruv Information', pluralLabel: 'Eruv Information', ...STATUS_AND_MAP })

  it('goes to the eruv page', async () => {
    const user = userEvent.setup()
    mockRouter.push.mockClear()
    renderLanding(undefined, { content: { categories: [makeCategory(), eruv] } }, [])
    await user.type(heroBox(), 'is the eruv up')
    expect(lineTexts()).toEqual(['Eruv InformationEach eruv’s status this week'])
    await user.keyboard('{Enter}')
    expect(mockRouter.push).toHaveBeenCalledWith('/test-community/eruv-information')
  })

  it('doesn’t, for a community with no eruv page', async () => {
    const user = userEvent.setup()
    renderLanding(undefined, { content: { categories: [makeCategory()] } }, [])
    await user.type(heroBox(), 'is the eruv up')
    expect(lineTexts()).not.toContainEqual(expect.stringMatching(/^Eruv/))
  })
})

describe('Landing — Shabbos times', () => {
  const zmanimCat = makeCategory({ id: 'zmanim', kind: 'zmanim', pluralLabel: 'Zmanim' })
  afterEach(() => {
    zmanimMock.result = { data: null, status: 'loading' }
  })

  it('"when is candle lighting": the time is the line, and Enter opens the times page with it picked out', async () => {
    zmanimMock.result = {
      status: 'ready',
      data: {
        hebrewDate: '', dayOfWeek: 3, isFriday: false, isShabbos: false,
        dailyZmanim: [{ label: 'Sunset', time: '6:52 PM' }],
        shabbos: { candleLighting: { label: 'Friday', time: '6:34 PM' }, havdalah: { label: 'Saturday', time: '7:36 PM' } },
      },
    }
    const user = userEvent.setup()
    mockRouter.push.mockClear()
    renderLanding(undefined, { content: { categories: [makeCategory(), zmanimCat] } }, [])
    await user.type(heroBox(), 'when is candle lighting')
    expect(lineTexts()).toEqual(['ZmanimCandles Friday 6:34 PM'])
    await user.keyboard('{Enter}')
    expect(mockRouter.push).toHaveBeenCalledWith('/test-community/zmanim?time=candles')
    await user.clear(heroBox())
    await user.type(heroBox(), 'shkia')
    expect(lineTexts()).toEqual(['ZmanimSunset today 6:52 PM'])
  })

  it('says it’s looking them up while they load, rather than "nothing in the guide"', async () => {
    const user = userEvent.setup()
    renderLanding(undefined, { content: { categories: [makeCategory(), zmanimCat] } }, [])
    await user.type(heroBox(), 'havdalah')
    expect(lineTexts()).toEqual(['ZmanimLooking up the times…'])
    expect(screen.queryByText(/Nothing in the guide/)).toBeNull()
  })
})

describe('Landing — questions about the guide itself', () => {
  // Dec 29: this line was a link to the Food page and an older form there,
  // where "how do I add a listing" opened the box. Both open the box now,
  // in place; this one on its kind.
  it('"how do I add a restaurant" opens + Add on Food, in place, and lists no restaurants', async () => {
    const food = makeCategory({ id: 'restaurant', label: 'Food', pluralLabel: 'Food' })
    const user = userEvent.setup()
    const opened = vi.fn()
    document.addEventListener('jpc:open-add', opened)
    try {
      renderLanding(undefined, { content: { categories: [food] } }, [makeListing({ id: 'r1', category: 'restaurant', name: 'Some Cafe' })])
      await user.type(heroBox(), 'how do I add a restaurant')
      expect(lineTexts()).toEqual(['Add a food listingAnyone can add one. An admin checks it first.'])
      expect(screen.queryByRole('link', { name: /Add a food listing/ })).toBeNull()
      await user.keyboard('{Enter}')
      expect(opened).toHaveBeenCalledTimes(1)
      expect((opened.mock.calls[0][0] as CustomEvent).detail).toEqual({ add: true, category: 'restaurant' })
    } finally {
      document.removeEventListener('jpc:open-add', opened)
    }
  })

  it('"how do I add a listing" opens + Add', async () => {
    const user = userEvent.setup()
    const opened = vi.fn()
    document.addEventListener('jpc:open-add', opened)
    try {
      renderLanding(undefined, { content: { categories: [makeCategory()] } }, [])
      await user.type(heroBox(), 'how do I add a listing{Enter}')
      expect(opened).toHaveBeenCalled()
    } finally {
      document.removeEventListener('jpc:open-add', opened)
    }
  })
})
