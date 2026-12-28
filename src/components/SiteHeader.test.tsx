// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCommunity } from '@/test/providerFixtures'
import { mockRouter, resetMockRouter } from '@/test/nextNavigationMock'
import { HeaderCollapseProvider, ScreenHeaderProvider, useCollapseHeader, useHeaderOverlay, useSetScreenHeader, useSetTabHeader } from '@/lib/headerVisibility'
import { ForcedViewport } from '@/lib/useIsMobile'
import { SITE_SETTINGS_DEFAULTS } from '@/lib/siteSettings'
import type { LocationControls } from '@/components/home/LocationControl'
import { OPEN_ADD } from '@/lib/addHere'
import SiteHeader from './SiteHeader'

// The natural next target after GenericListingCard for the provider harness
// (renderWithProviders) — this is the component that actually exercises
// useActiveCommunity's setCommunity/router.push (the community switcher),
// rather than just satisfying the mock the way GenericListingCard does.
// Also needs HeaderCollapseProvider (headerVisibility.tsx), composed
// directly around the element passed to renderWithProviders rather than
// baked into the harness itself, since most of the ~12 components this
// harness unlocks don't touch it.

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community',
  useSearchParams: () => new URLSearchParams(),
}))

const landed = vi.hoisted(() => ({ fromOutside: true }))
vi.mock('@/lib/backOnSite', async (orig) => ({
  ...(await orig<typeof import('@/lib/backOnSite')>()),
  landedFromOutside: () => landed.fromOutside,
}))

afterEach(() => {
  landed.fromOutside = true
  cleanup()
  resetMockRouter()
})

function location(overrides: Partial<LocationControls> = {}): LocationControls {
  return {
    address: '',
    coords: null,
    onAddressChange: vi.fn(),
    onCoords: vi.fn(),
    tracking: false,
    geoError: null,
    geoErrorSilent: false,
    onStartTracking: vi.fn(),
    onStopTracking: vi.fn(),
    ...overrides,
  }
}

// The phone's header. On a computer the name, and the switcher, are the
// side column's (board D4, Dec 16; SideColumn.test.tsx).
describe('SiteHeader — a single community', () => {
  it('renders the site name, with no switcher', () => {
    renderWithProviders(
      <ForcedViewport isMobile>
      <HeaderCollapseProvider>
        <SiteHeader onGoHome={vi.fn()} location={location()} />
      </HeaderCollapseProvider>
      </ForcedViewport>,
      { content: { settings: { ...SITE_SETTINGS_DEFAULTS, name: 'Test Directory' } } },
    )

    expect(screen.getByText('Test Directory')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /switch community/i })).not.toBeInTheDocument()

    // On the phone's home there is nowhere for it to go: plain text.
    expect(screen.getByText('Test Directory').closest('a')).toBeNull()
  })

  // The phone home's large name hides this one while it shows (HomeTitle,
  // Dec 13); globals.css keys that off the class.
  it('marks the site name as the one the home\'s large name tucks away', () => {
    renderWithProviders(
      <ForcedViewport isMobile>
      <HeaderCollapseProvider>
        <SiteHeader onGoHome={vi.fn()} location={location()} />
      </HeaderCollapseProvider>
      </ForcedViewport>,
      { content: { settings: { ...SITE_SETTINGS_DEFAULTS, name: 'Test Directory' } } },
    )
    expect(screen.getByText('Test Directory')).toHaveClass('site-name-tucks')
  })
})

describe('SiteHeader — several communities', () => {
  const philly = makeCommunity({ slug: 'philly', name: 'Philadelphia' })
  const baltimore = makeCommunity({ slug: 'baltimore', name: 'Baltimore' })

  it('turns the title into a community switcher', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <ForcedViewport isMobile>
      <HeaderCollapseProvider>
        <SiteHeader onGoHome={vi.fn()} location={location()} />
      </HeaderCollapseProvider>
      </ForcedViewport>,
      { community: philly, communities: [philly, baltimore] },
    )

    const switcher = screen.getByRole('button', { name: /switch community/i })
    await user.click(switcher)

    expect(screen.getByRole('button', { name: /Baltimore/ })).toBeInTheDocument()
  })

  // The switcher is how you get to another community: it stays, large
  // name or not (Dec 13).
  it('never tucks the switcher away', () => {
    renderWithProviders(
      <ForcedViewport isMobile>
      <HeaderCollapseProvider>
        <SiteHeader onGoHome={vi.fn()} location={location()} />
      </HeaderCollapseProvider>
      </ForcedViewport>,
      { community: philly, communities: [philly, baltimore] },
    )
    const switcher = screen.getByRole('button', { name: /switch community/i })
    expect(switcher.querySelector('.site-name-tucks')).toBeNull()
  })

  it('clicking the logo still calls onGoHome, separately from the switcher', async () => {
    const user = userEvent.setup()
    const onGoHome = vi.fn()
    renderWithProviders(
      <ForcedViewport isMobile>
      <HeaderCollapseProvider>
        <SiteHeader onGoHome={onGoHome} location={location()} />
      </HeaderCollapseProvider>
      </ForcedViewport>,
      { community: philly, communities: [philly, baltimore] },
    )

    // A real <Link>, not a <button> — see SiteHeader's own comment on why.
    await user.click(screen.getByRole('link', { name: 'Home' }))

    expect(onGoHome).toHaveBeenCalledTimes(1)
    expect(mockRouter.push).not.toHaveBeenCalled()
  })

  it('suppresses the switcher in the admin preview (previewSettings set), even with several communities', () => {
    renderWithProviders(
      <ForcedViewport isMobile>
      <HeaderCollapseProvider>
        <SiteHeader
          onGoHome={vi.fn()}
          location={location()}
          previewSettings={{ ...SITE_SETTINGS_DEFAULTS, name: 'Preview Name' }}
        />
      </HeaderCollapseProvider>
      </ForcedViewport>,
      { community: philly, communities: [philly, baltimore] },
    )

    expect(screen.getByText('Preview Name')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /switch community/i })).not.toBeInTheDocument()
  })
})

function OverlayOn() {
  useHeaderOverlay(true)
  return null
}

function setScrollY(y: number) {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true })
}

describe('SiteHeader — desktop overlay (transparent over the home hero)', () => {
  afterEach(() => setScrollY(0))

  it('is transparent (desktop) when overlaid and not yet scrolled', () => {
    setScrollY(0)
    renderWithProviders(
      <HeaderCollapseProvider>
        <OverlayOn />
        <SiteHeader onGoHome={vi.fn()} location={location()} />
      </HeaderCollapseProvider>,
    )

    expect(screen.getByRole('banner')).toHaveClass('desktop:bg-transparent')
  })

  it('goes solid (desktop) once scrolled past the top, even while still overlaid', () => {
    setScrollY(40)
    renderWithProviders(
      <HeaderCollapseProvider>
        <OverlayOn />
        <SiteHeader onGoHome={vi.fn()} location={location()} />
      </HeaderCollapseProvider>,
    )

    expect(screen.getByRole('banner')).not.toHaveClass('desktop:bg-transparent')
    expect(screen.getByRole('banner')).toHaveClass('desktop:bg-white')
  })

  it('stays solid (desktop) on a screen that never opts into the overlay', () => {
    setScrollY(0)
    renderWithProviders(
      <HeaderCollapseProvider>
        <SiteHeader onGoHome={vi.fn()} location={location()} />
      </HeaderCollapseProvider>,
    )

    expect(screen.getByRole('banner')).not.toHaveClass('desktop:bg-transparent')
  })

  // A phone's header is the page's own colour with no line, at the top
  // and once scrolled.
  it('is the page\'s grey at the top on a phone, overlay or not', () => {
    setScrollY(0)
    renderWithProviders(
      <HeaderCollapseProvider>
        <OverlayOn />
        <SiteHeader onGoHome={vi.fn()} location={location()} />
      </HeaderCollapseProvider>,
    )

    const banner = screen.getByRole('banner')
    expect(banner).toHaveClass('bg-surface')
    expect(banner).not.toHaveClass('bg-white/90')
    expect(banner.className).not.toMatch(/(^|\s)shadow-\[/)
  })

  // The user, Dec 11: "that little color change … I think we can lose
  // that". It frosted white with a hairline on the first pixel of scroll.
  it('stays the page\'s white with no line once scrolled on a phone', () => {
    setScrollY(400)
    renderWithProviders(
      <HeaderCollapseProvider>
        <SiteHeader onGoHome={vi.fn()} location={location()} />
      </HeaderCollapseProvider>,
    )

    const banner = screen.getByRole('banner')
    expect(banner).toHaveClass('bg-surface')
    expect(banner.className).not.toMatch(/(^|\s)(bg-white\/90|backdrop-blur-\[|shadow-\[)/)
    expect(banner).toHaveClass('desktop:bg-white')
  })
})

describe('SiteHeader — mobile', () => {
  // The user, Dec 11: the name looked too small between the 44px logo and
  // the two 44px buttons. 20 bold, drawn at 20 from the server on.
  it('draws the site’s name bold, at 20px from the first paint', () => {
    renderWithProviders(
      <HeaderCollapseProvider>
        <ForcedViewport isMobile>
          <SiteHeader onGoHome={vi.fn()} location={location()} />
        </ForcedViewport>
      </HeaderCollapseProvider>,
      { content: { settings: { ...SITE_SETTINGS_DEFAULTS, name: 'Philly Jewish Guide' } } },
    )
    const name = screen.getAllByText('Philly Jewish Guide').find((e) => e.style.getPropertyValue('--title-size'))!
    expect(name.style.getPropertyValue('--title-size')).toBe('20px')
    expect(name).toHaveClass('font-bold')
    expect(name).not.toHaveClass('font-semibold')
  })

  // On mobile this block only ever renders on the home screen itself — every
  // other screen swaps it for the back button (showScreenHeader) or the
  // header collapses entirely (the map) — so a link back to the page you're
  // already on has nowhere useful to go. Plain text there instead.
  it('the site name is plain text, not a link back to the page you’re already on', async () => {
    const user = userEvent.setup()
    const onGoHome = vi.fn()
    renderWithProviders(
      <HeaderCollapseProvider>
        <ForcedViewport isMobile>
          <SiteHeader onGoHome={onGoHome} location={location()} />
        </ForcedViewport>
      </HeaderCollapseProvider>,
      { content: { settings: { ...SITE_SETTINGS_DEFAULTS, name: 'Test Directory' } } },
    )

    expect(screen.getByText('Test Directory')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Test Directory' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Test Directory' })).not.toBeInTheDocument()

    await user.click(screen.getByText('Test Directory'))
    expect(onGoHome).not.toHaveBeenCalled()
  })

  // A phone's Set location is the pin alone in a 44pt circle, on every
  // screen (board phone-layout-7: the user dropped its words in take 3),
  // still named for a screen reader; a computer keeps its words.
  it('is a pin-only circle named Set location on a phone, its words on a computer only', () => {
    function DirectoryScreenStandIn() {
      useSetScreenHeader(true, 'Grocery', vi.fn())
      return null
    }

    renderWithProviders(
      <HeaderCollapseProvider>
        <ScreenHeaderProvider>
          <ForcedViewport isMobile>
            <DirectoryScreenStandIn />
            <SiteHeader onGoHome={vi.fn()} location={location()} />
          </ForcedViewport>
        </ScreenHeaderProvider>
      </HeaderCollapseProvider>,
    )

    const pin = screen.getByRole('button', { name: /^Set location/ })
    expect(pin).toHaveClass('h-11', 'w-11', 'rounded-full')
    // Its words (the community's centre, with nothing set) are a computer's.
    expect(pin.querySelector('span.truncate')).toHaveClass('hidden', 'desktop:block')
  })
})

// Regression coverage for: on the mobile map, tapping the map's own pin
// button — which opens LocationControl's popover while the header is
// collapsed (see that component's own doc) — visibly did nothing. The
// popover really was opening; it just could never paint above the map's own
// fullscreen `z-50` layer (ResourceMapView.tsx), no matter its own z-index
// (confirmed live: not even z-index: 9999 helped). The cause was this
// header's `viewTransitionName` — a *named* one forces Chromium to promote
// the element to its own paint layer that wins against ordinary z-index
// unconditionally, not just during an active transition — and it was set
// unconditionally, including while collapsed, when the header has no
// visible content left for a transition to protect. jsdom can't exercise
// the paint/stacking bug itself; this asserts the one property the real fix
// touches — see SiteHeader.tsx's own doc for how this was diagnosed.
function Collapser() {
  useCollapseHeader(true)
  return null
}

describe('SiteHeader — collapsed (mobile map)', () => {
  it('carries no view-transition-name while collapsed — a named one would win against the map\'s own z-50 layer no matter its own z-index', () => {
    const { container } = renderWithProviders(
      <HeaderCollapseProvider>
        <Collapser />
        <SiteHeader onGoHome={vi.fn()} location={location()} />
      </HeaderCollapseProvider>,
    )

    const header = container.querySelector('header')!
    expect(header.style.viewTransitionName).toBe('none')
  })

  it('still carries the view-transition-name when not collapsed, so the slide transition still has a stable layer to anchor to', () => {
    const { container } = renderWithProviders(
      <HeaderCollapseProvider>
        <SiteHeader onGoHome={vi.fn()} location={location()} />
      </HeaderCollapseProvider>,
    )

    const header = container.querySelector('header')!
    expect(header.style.viewTransitionName).toBe('site-header')
  })
})

// Regression coverage for the old desktop "Add a place" button (a category
// picker opening ?form=create) that used to live here — removed once every
// category page grew its own floating Add button (GenericDirectory.tsx) on
// every viewport, so this header has no Add control of its own any more.
describe('SiteHeader — "Add a place"', () => {
  it('no longer renders its own Add control, on any viewport', () => {
    renderWithProviders(
      <HeaderCollapseProvider>
        <SiteHeader onGoHome={vi.fn()} location={location()} />
      </HeaderCollapseProvider>,
    )
    expect(screen.queryByRole('button', { name: 'Add a place' })).toBeNull()

    cleanup()
    renderWithProviders(
      <HeaderCollapseProvider>
        <ForcedViewport isMobile>
          <SiteHeader onGoHome={vi.fn()} location={location()} />
        </ForcedViewport>
      </HeaderCollapseProvider>,
    )
    expect(screen.queryByRole('button', { name: 'Add a place' })).toBeNull()
  })
})

// The user, Nov 16: a tab's own page (You, Activity, Browse) names itself in
// the phone header, as a page a step down does, so the page itself starts
// with its content. No Back: the chevron is what says a page is a step down.
describe('SiteHeader — a tab’s own page', () => {
  function TabStandIn({ title }: { title: string }) {
    useSetTabHeader(title)
    return null
  }
  const render = ({ mobile = true, communities }: { mobile?: boolean; communities?: ReturnType<typeof makeCommunity>[] } = {}) =>
    renderWithProviders(
      <HeaderCollapseProvider>
        <ScreenHeaderProvider>
          <ForcedViewport isMobile={mobile}>
            <TabStandIn title="You" />
            <SiteHeader onGoHome={vi.fn()} location={location()} />
          </ForcedViewport>
        </ScreenHeaderProvider>
      </HeaderCollapseProvider>,
      { content: { settings: { ...SITE_SETTINGS_DEFAULTS, name: 'Test Directory' } }, ...(communities ? { community: communities[0], communities } : {}) },
    )

  it('a phone: the tab’s name where the site’s was, beside the logo, with no Back', () => {
    render()
    expect(screen.getByTestId('header-tab-title')).toHaveTextContent('You')
    expect(screen.queryByText('Test Directory')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /You/ })).not.toBeInTheDocument()
    expect(document.querySelector('path[d="M15 19l-7-7 7-7"]')).toBeNull()
  })

  // The side column holds the name there (board D4, Dec 16).
  it('a computer leaves the name to the side column', () => {
    render({ mobile: false })
    expect(screen.queryByText('Test Directory')).not.toBeInTheDocument()
    expect(screen.queryByTestId('header-tab-title')).not.toBeInTheDocument()
  })

  it('several communities: the switcher keeps the community’s name', () => {
    render({ communities: [makeCommunity({ slug: 'philly', name: 'Philadelphia' }), makeCommunity({ slug: 'baltimore', name: 'Baltimore' })] })
    expect(screen.getByRole('button', { name: /switch community/i })).toBeInTheDocument()
    expect(screen.queryByTestId('header-tab-title')).not.toBeInTheDocument()
  })
})


describe('SiteHeader — Tell us (tracker 115, D1)', () => {
  it('has a plain ink "Tell us", no blue (Dec 12: too much blue), that asks the screen, then the site, to open the box', async () => {
    const user = userEvent.setup()
    const opened = vi.fn()
    document.addEventListener(OPEN_ADD, opened)
    try {
      renderWithProviders(
        <HeaderCollapseProvider>
          <SiteHeader onGoHome={vi.fn()} location={location()} />
        </HeaderCollapseProvider>,
      )
      const add = screen.getByTestId('header-add')
      expect(add).toHaveTextContent('Tell us')
      expect(add).not.toHaveTextContent('Add')
      // On a phone too, as a 44pt circle with the bubble (phone-layout-7).
      expect(add.className).not.toMatch(/(^|\s)hidden(\s|$)/)
      expect(add.className).toMatch(/(^|\s)h-11 w-11(\s|$)/)
      // Plain ink, not blue (Dec 12: "Too much blue").
      expect(add.className).toMatch(/\btext-ink\b/)
      expect(add.className).not.toMatch(/primary|text-white/)
      // In the same white circle as the location pin beside it (Dec 12:
      // "one has circle around and one doesn't").
      const pin = screen.getByRole('button', { name: /^Set location/ })
      for (const c of ['bg-white/90', 'rounded-full', 'shadow-[0_0_0_1px_rgba(15,23,42,0.07),0_2px_6px_rgba(15,23,42,0.10)]']) {
        expect(add).toHaveClass(c)
        expect(pin).toHaveClass(c)
      }
      await user.click(add)
      expect(opened).toHaveBeenCalledTimes(1)
    } finally {
      document.removeEventListener(OPEN_ADD, opened)
    }
  })

  // The user, Dec 11: "let's swap tell us and location". Tell us is the
  // outside button, the location pin just inside it.
  it('sits on the outside, the location pin just inside it', () => {
    renderWithProviders(
      <HeaderCollapseProvider>
        <SiteHeader onGoHome={vi.fn()} location={location()} />
      </HeaderCollapseProvider>,
    )
    const add = screen.getByTestId('header-add')
    const pin = screen.getByRole('button', { name: /^Set location/ })
    expect(pin.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const row = add.closest('div.ml-auto')!
    const buttons = [...row.querySelectorAll('button, a')].filter((b) => !b.closest('[role="dialog"]'))
    expect(buttons.at(-1)).toBe(add)
  })

  it('is not there when the community takes no additions', () => {
    renderWithProviders(
      <HeaderCollapseProvider>
        <SiteHeader onGoHome={vi.fn()} location={location()} />
      </HeaderCollapseProvider>,
      { community: { ui: { contributions: { add: false } } } as never },
    )
    expect(screen.queryByTestId('header-add')).not.toBeInTheDocument()
  })
})

// A place's own page on a phone names the guide above its title only
// where a link landed the visitor; reached from inside the site, the plain
// title, as every other screen (the user, Dec 15).
describe('SiteHeader — a place’s own page', () => {
  function PlaceStandIn() {
    useSetScreenHeader(true, 'Kesher Israel', vi.fn(), { named: true })
    return null
  }
  const render = () =>
    renderWithProviders(
      <HeaderCollapseProvider>
        <ScreenHeaderProvider>
          <ForcedViewport isMobile>
            <PlaceStandIn />
            <SiteHeader onGoHome={vi.fn()} location={location()} />
          </ForcedViewport>
        </ScreenHeaderProvider>
      </HeaderCollapseProvider>,
      { content: { settings: { ...SITE_SETTINGS_DEFAULTS, name: 'Philly Jewish Guide' } } },
    )

  it('landed on from a link: the guide’s name over the title', () => {
    render()
    expect(screen.getByText('Philly Jewish Guide')).toBeInTheDocument()
    expect(screen.getByText('Kesher Israel')).toBeInTheDocument()
  })

  it('reached from inside the site: the title alone', () => {
    landed.fromOutside = false
    render()
    expect(screen.queryByText('Philly Jewish Guide')).not.toBeInTheDocument()
    expect(screen.getAllByText('Kesher Israel').length).toBeGreaterThan(0)
  })
})
