// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory } from '@/test/providerFixtures'
import {
  mockRouter,
  pushSyncingSearchParams,
  resetMockRouter,
  setMockSearchParams,
  useMockSearchParams,
} from '@/test/nextNavigationMock'
import type { DirectoryResource } from '@/types'
import FindResourcesConnected from './FindResourcesConnected'

// The wiring FindResources.test.tsx used to cover directly, before
// FindResources itself stopped calling useSearchParams()/useRouter() (see
// its own doc comment on searchItem etc.) — this is what actually reads the
// URL and turns FindResources' onParamsChange calls into router.push, so a
// plain FindResources render can stay Dynamic-API-free and prerender.
//
// useMockSearchParams, not the plain mockSearchParams() reader: this
// component's only job is reading search params and handing them to
// FindResources as props, so nothing here independently re-renders on a
// param change the way FindResources' own local state used to piggyback on
// — it needs the real subscription.
vi.mock('next/navigation', () => ({
  useRouter: () => ({ ...mockRouter, push: pushSyncingSearchParams }),
  usePathname: () => '/philly/grocery',
  useSearchParams: () => useMockSearchParams(),
}))

vi.mock('@/components/resources/ResourceLoader', () => ({ default: () => <p>ResourceLoader</p> }))

afterEach(() => {
  cleanup()
  resetMockRouter()
  setMockSearchParams({})
})

const anchor = { coords: null, label: '' }

function listing(overrides: Partial<DirectoryResource> = {}): DirectoryResource {
  return { id: 'l1', category: 'grocery', name: 'Acme Grocery', anchorId: 'community', distance: 1, address: '1 Main St', ...overrides }
}

describe('FindResourcesConnected', () => {
  // A place has one address, its own (Dec 30). `?item=<id>` on its
  // category's is what a tapped row wrote until then, so what was shared
  // and saved. A document load is sent on by the proxy; this is one met
  // inside the site.
  describe('an old ?item= link', () => {
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    const show = (listings: DirectoryResource[]) =>
      renderWithProviders(<FindResourcesConnected view="grocery" listings={listings} anchor={anchor} onUp={vi.fn()} />, {
        community: { slug: 'philly' },
        content: { categories: [grocery] },
      })

    it('goes to the place’s own address, the rest of its search along', () => {
      window.history.replaceState(null, '', '/philly/grocery?item=l1abc234&match=wine')
      setMockSearchParams({ item: 'l1abc234', match: 'wine' })
      show([listing({ id: 'l1abc234' })])
      expect(mockRouter.replace).toHaveBeenCalledWith('/philly/grocery/acme-grocery-l1abc2?match=wine')
    })

    it('by the id a place had before it was a listing, too', () => {
      window.history.replaceState(null, '', '/philly/grocery?item=center-city')
      setMockSearchParams({ item: 'center-city' })
      show([listing({ id: 'cc-uuid-1', name: 'Center City Eruv', legacyId: 'center-city' })])
      expect(mockRouter.replace).toHaveBeenCalledWith('/philly/grocery/center-city-eruv-ccuuid')
    })

    it('naming no place of this page: the list, without it', () => {
      window.history.replaceState(null, '', '/philly/grocery?item=gone')
      setMockSearchParams({ item: 'gone' })
      show([listing()])
      expect(mockRouter.replace).toHaveBeenCalledWith('/philly/grocery')
    })
  })
})
