// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

// The rail of a page that isn't the home (Dec 24): what the home's rail
// has, with the page's own menu over it. The real one here, not the
// page tests' stand-in.
vi.unmock('@/components/home/PageRail')

const m = vi.hoisted(() => ({ location: null as null | { controls: unknown; coords: null }, listings: null as null | unknown[], add: true, loadAll: vi.fn(async () => [] as unknown[]), zmanim: null as unknown }))
vi.mock('@/lib/loadPlaces', () => ({ loadAllPlaces: m.loadAll }))
vi.mock('@/lib/locationContext', () => ({ useOptionalLocation: () => m.location }))
vi.mock('@/lib/listingsContext', () => ({ useAllListings: () => m.listings }))
vi.mock('@/lib/contentContext', () => ({ useCategories: () => [], useSiteSettings: () => ({ beforeCandleItems: [], rightNowCategories: null }) }))
vi.mock('@/lib/communityContext', () => ({
  useOptionalCommunitySlug: () => 'philly',
  useCommunityTimezone: () => 'America/New_York',
  useContributions: () => ({ add: m.add }),
  useCommunityPlace: () => ({ center: { lat: 40, lng: -75 }, region: 'Philadelphia' }),
}))
vi.mock('@/lib/useMinyanSchedule', () => ({ useMinyanSchedule: () => null }))
vi.mock('@/lib/useZmanim', () => ({ useZmanim: () => ({ data: m.zmanim, status: 'ready' }) }))
vi.mock('@/lib/homeRail', () => ({ comingUpRows: () => [{ key: 'c', over: 'Tomorrow', title: 'Candle lighting 4:23 PM', under: '' }] }))
vi.mock('@/lib/useNow', () => ({ useNow: () => 1 }))
vi.mock('@/lib/useSiteNavigation', () => ({ useSiteNavigation: () => ({ navigate: vi.fn() }) }))
vi.mock('@/components/home/LocationControl', () => ({ default: () => <button>Set location</button> }))
vi.mock('@/components/SiteHeader', () => ({ HeaderAddButton: () => <button>Tell us</button> }))
vi.mock('@/components/home/RightNow', () => ({ default: () => <h2>Right now</h2> }))
vi.mock('@/components/home/PinnedPlaces', () => ({ usePinnedPlaces: () => [], WithMinyans: ({ children }: { children: React.ReactNode }) => children }))

const { default: PageRail } = await import('./PageRail')
afterEach(() => {
  cleanup()
  m.location = null
  m.listings = null
  m.add = true
  m.zmanim = null
  m.loadAll.mockReset()
  m.loadAll.mockResolvedValue([])
})

describe('a page’s rail', () => {
  it('has Set location and Tell us, then the page’s own menu', () => {
    m.location = { controls: {}, coords: null }
    render(<PageRail menu={<nav aria-label="On this page">On this page</nav>} />)
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Set location', 'Tell us'])
    expect(screen.getByTestId('rail-menu')).toHaveTextContent('On this page')
  })

  // The user, Dec 24: "right now and coming up shouldn't show for privacy
  // and about if we have the scroll thing there… feels like a weird mix of
  // this page and all pages".
  it('with a menu of its own, has nothing of the whole site’s: no Right now, no Coming up, and loads no places', () => {
    m.location = { controls: {}, coords: null }
    m.listings = []
    m.zmanim = {}
    render(<PageRail menu={<nav aria-label="On this page">On this page</nav>} />)
    expect(screen.getByTestId('rail-menu')).toBeInTheDocument()
    expect(screen.queryByTestId('rail-right-now')).toBeNull()
    expect(screen.queryByTestId('rail-coming-up')).toBeNull()
    expect(m.loadAll).not.toHaveBeenCalled()
  })

  // The user, of About without it: "we lost right now on the right side".
  it('shows Right now on a page with the community’s places, and loads them itself on one without', async () => {
    m.location = { controls: {}, coords: null }
    m.listings = []
    render(<PageRail />)
    expect(screen.getByTestId('rail-right-now')).toHaveTextContent('Right now')
    expect(m.loadAll).not.toHaveBeenCalled()
    cleanup()
    m.listings = null
    render(<PageRail />)
    expect(await screen.findByTestId('rail-right-now')).toHaveTextContent('Right now')
    expect(m.loadAll).toHaveBeenCalledWith('philly')
  })

  // The user, of the Zmanim page: "looks funny that we have zmanim on the
  // right when we're already there".
  it('has Coming up, but not on the page that is the zmanim', () => {
    m.location = { controls: {}, coords: null }
    m.zmanim = {}
    render(<PageRail />)
    expect(screen.getByTestId('rail-coming-up')).toHaveTextContent('Candle lighting')
    cleanup()
    render(<PageRail comingUp={false} />)
    expect(screen.queryByTestId('rail-coming-up')).toBeNull()
  })

  it('has no Tell us where the community takes no additions', () => {
    m.location = { controls: {}, coords: null }
    m.add = false
    render(<PageRail />)
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Set location'])
  })

  it('draws nothing where there is no visitor: the admin’s preview of a page', () => {
    const { container } = render(<PageRail menu={<nav>On this page</nav>} />)
    expect(container).toBeEmptyDOMElement()
  })
})
