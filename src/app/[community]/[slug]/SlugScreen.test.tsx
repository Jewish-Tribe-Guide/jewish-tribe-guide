// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/renderWithProviders'
import { LocationProvider } from '@/lib/locationContext'
import { mockRouter, resetMockRouter } from '@/test/nextNavigationMock'
import SlugScreen from './SlugScreen'
import type { DirectoryResource } from '@/types'
import { makeListing } from '@/test/providerFixtures'

// SlugScreen calls useLocation() directly (for `anchor`), which throws
// outside a LocationProvider — same reasoning as Landing.test.tsx's own
// wrapper.
// The part of the address under this screen's layout: a place's, or none.
const route = vi.hoisted(() => ({ segment: null as string | null }))
vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/philly/grocery',
  useSearchParams: () => new URLSearchParams(),
  useSelectedLayoutSegment: () => route.segment,
}))

// The content FindResourcesConnected/FindResources would render (listings,
// filters, ResourceLoader, ...) isn't this test's concern — only whether
// SlugScreen's own <main> remounts per slug is. Stubbed to keep this test
// from also having to satisfy their own dependencies. The stub does call the
// real onUp prop it's handed, though — that's how the "back arrow" test below
// exercises SlugScreen's own wiring of it without needing GenericDirectory's
// real header-back-button machinery (useSetScreenHeader/SiteHeader) in
// scope, matching FindResourcesConnected.test.tsx's own reasoning for
// keeping this narrowly about what SlugScreen itself does with its props.
vi.mock('@/components/FindResourcesConnected', () => ({
  default: ({
    onUp,
    listings,
    openItemId,
    onOpenItem,
    onCloseItem,
  }: {
    onUp: () => void
    listings: DirectoryResource[]
    openItemId: string | null
    onOpenItem: (item: DirectoryResource, how: 'push' | 'replace') => void
    onCloseItem: () => void
  }) => (
    <div>
      FindResourcesConnected stub
      <p>open: {openItemId ?? 'none'}</p>
      <button onClick={onUp}>Up</button>
      {listings.map((l) => (
        <span key={l.id}>
          <button onClick={() => onOpenItem(l, 'push')}>Open {l.name}</button>
          <button onClick={() => onOpenItem(l, 'replace')}>Step to {l.name}</button>
        </span>
      ))}
      <button onClick={onCloseItem}>To the list</button>
    </div>
  ),
}))
vi.mock('@/components/FindResources', () => ({
  default: () => <div>FindResources stub</div>,
}))

// useIsMobile() reads this to decide whether the back arrow's nav-back tag
// is worth sending — see navTransitions.ts's own doc. Defaults to "mobile"
// here since that's the case most of this file's tests care about; the one
// test that needs the opposite overrides it for just that test.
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

afterEach(() => {
  cleanup()
  resetMockRouter()
  route.segment = null
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

beforeEach(() => {
  mockViewport(true)
})

function renderSlug(slug: string) {
  return renderWithProviders(
    <LocationProvider>
      <SlugScreen slug={slug} kind="category" listings={[]} />
    </LocationProvider>,
  )
}

describe('SlugScreen', () => {
  // This <main> carries a mount-triggered fadeIn animation (see its own
  // comment) so switching categories reads as new content appearing, not a
  // static page overwriting itself. A CSS animation only fires on mount, and
  // SlugScreen is the SAME component instance across every category/form —
  // switching slugs is normally just a prop change, not a remount — so this
  // only works because <main> carries `key={slug}`. If that key is ever
  // dropped (e.g. "simplified" away), this regresses silently: the fade
  // would only ever play once, on this screen's very first visit.
  it('remounts <main> when the slug changes, so the fade-in can replay', () => {
    const { rerenderWithProviders } = renderSlug('grocery')
    const firstMain = document.querySelector('main')
    expect(firstMain).not.toBeNull()

    // Same slug, e.g. a listings refresh — must NOT remount (would otherwise
    // drop in-progress state elsewhere in the tree on every render).
    rerenderWithProviders(
      <LocationProvider>
        <SlugScreen slug="grocery" kind="category" listings={[]} />
      </LocationProvider>,
    )
    expect(document.querySelector('main')).toBe(firstMain)

    // A different category — must remount.
    rerenderWithProviders(
      <LocationProvider>
        <SlugScreen slug="restaurant" kind="category" listings={[]} />
      </LocationProvider>,
    )
    expect(document.querySelector('main')).not.toBe(firstMain)
  })

  // The category directory's own back arrow (GenericDirectory's onUp,
  // ultimately this) requests the mobile directional slide specifically —
  // see goHome's own comment on why that's NOT the default for every way of
  // reaching home. This would silently regress to a plain goHome() (no
  // slide ever, on any device) if someone simplified this call site without
  // noticing why the option is there.
  it('tags its back arrow with nav-back when going home', async () => {
    const user = userEvent.setup()
    renderSlug('grocery')

    await user.click(screen.getByRole('button', { name: 'Up' }))

    expect(mockRouter.push).toHaveBeenCalledWith('/test-community', { transitionTypes: ['nav-back'] })
  })

  // The regression this guards: nav-back used to be decided by
  // useNavTransitionProps() reading useIsMobile() at the DESTINATION
  // (Landing)'s own mount, which starts false and only corrects after an
  // effect — wrong at the exact moment a fresh mount needs it. Moved to be
  // checked here instead (SlugScreen is already mounted and stable by the
  // time "Up" is clicked), so this asserts the desktop half directly: no
  // tag at all, not just one that happens not to animate.
  it('does not tag its back arrow on desktop', async () => {
    mockViewport(false)
    const user = userEvent.setup()
    renderSlug('grocery')

    await user.click(screen.getByRole('button', { name: 'Up' }))

    expect(mockRouter.push).toHaveBeenCalledWith('/test-community', { transitionTypes: undefined })
  })

  // From Sep 10 to Dec 29 an iPhone's Back was not tagged, with the slide
  // switched off there (facebook/react#35336, since fixed). It is a phone
  // like any other now.
  it('tags its back arrow on an iPhone, as on any phone', async () => {
    mockViewport(true)
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      platform: '',
      maxTouchPoints: 5,
    })
    const user = userEvent.setup()
    renderSlug('grocery')

    await user.click(screen.getByRole('button', { name: 'Up' }))

    expect(mockRouter.push).toHaveBeenCalledWith('/test-community', { transitionTypes: ['nav-back'] })
    vi.unstubAllGlobals()
  })

  // ── One address for a place (Dec 30) ──
  // The owner: "why do we have different urls I'm confused". A place
  // opened from its category's list was `?item=<id>` on the category's
  // address, written by hand with no navigation; its own link was
  // /philly/grocery/<name>. The screen is drawn by the layout the two
  // addresses share now, reads the place from the address, and opens one
  // by going there.
  describe('the place that is open is the address’s', () => {
    const goldi = makeListing({ id: 'a1b2c3d4-0000', name: 'Goldi Market', category: 'grocery' })
    const acme = makeListing({ id: 'ffee0011-0000', name: 'Acme', category: 'grocery' })
    const show = () =>
      renderWithProviders(
        <LocationProvider>
          <SlugScreen slug="grocery" kind="category" listings={[goldi, acme]} />
        </LocationProvider>,
        { community: { slug: 'philly' } },
      )

    it('none on the category’s own address; the place its address names, by its readable name or its bare id', () => {
      const { rerenderWithProviders } = show()
      expect(screen.getByText('open: none')).toBeInTheDocument()
      const again = () =>
        rerenderWithProviders(
          <LocationProvider>
            <SlugScreen slug="grocery" kind="category" listings={[goldi, acme]} />
          </LocationProvider>,
        )
      route.segment = 'goldi-market-a1b2c3'
      again()
      expect(screen.getByText('open: a1b2c3d4-0000')).toBeInTheDocument()
      route.segment = 'ffee0011-0000'
      again()
      expect(screen.getByText('open: ffee0011-0000')).toBeInTheDocument()
    })

    it('a tapped row goes to the place’s own address through the router, sliding on a phone', async () => {
      const user = userEvent.setup()
      show()
      await user.click(screen.getByRole('button', { name: 'Open Goldi Market' }))
      expect(mockRouter.push).toHaveBeenCalledWith('/philly/grocery/goldi-market-a1b2c3', { scroll: false, transitionTypes: ['nav-forward'] })
    })

    it('on a computer the same address, with no slide', async () => {
      mockViewport(false)
      const user = userEvent.setup()
      show()
      await user.click(screen.getByRole('button', { name: 'Open Goldi Market' }))
      expect(mockRouter.push).toHaveBeenCalledWith('/philly/grocery/goldi-market-a1b2c3', { scroll: false, transitionTypes: undefined })
    })

    it('one place stepped to from another takes its entry, so Back doesn’t walk through each', async () => {
      const user = userEvent.setup()
      route.segment = 'goldi-market-a1b2c3'
      show()
      await user.click(screen.getByRole('button', { name: 'Step to Acme' }))
      expect(mockRouter.replace).toHaveBeenCalledWith('/philly/grocery/acme-ffee00', { scroll: false })
      expect(mockRouter.push).not.toHaveBeenCalled()
    })

    it('back to the list is the browser’s Back when the list is the entry behind', async () => {
      const user = userEvent.setup()
      vi.stubGlobal('navigation', { currentEntry: { index: 3 }, entries: () => [{ url: null }, { url: null }, { url: 'https://x.test/philly/grocery?q=wine' }, { url: 'https://x.test/philly/grocery/goldi-market-a1b2c3' }] })
      const back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
      route.segment = 'goldi-market-a1b2c3'
      show()
      await user.click(screen.getByRole('button', { name: 'To the list' }))
      expect(back).toHaveBeenCalledTimes(1)
      expect(mockRouter.replace).not.toHaveBeenCalled()
    })

    it('and a move to the list when it isn’t (a place come to by its link, or from a search)', async () => {
      const user = userEvent.setup()
      vi.stubGlobal('navigation', { currentEntry: { index: 1 }, entries: () => [{ url: 'https://x.test/philly' }, { url: 'https://x.test/philly/grocery/goldi-market-a1b2c3' }] })
      const back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
      route.segment = 'goldi-market-a1b2c3'
      show()
      await user.click(screen.getByRole('button', { name: 'To the list' }))
      expect(back).not.toHaveBeenCalled()
      expect(mockRouter.replace).toHaveBeenCalledWith('/philly/grocery', { scroll: false })
    })
  })
})
