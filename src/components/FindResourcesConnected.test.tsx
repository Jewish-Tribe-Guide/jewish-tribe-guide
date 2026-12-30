// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

vi.mock('@/components/resources/ResourceLoader', () => ({
  default: ({ onEdit }: { onEdit: (item: DirectoryResource) => void }) => (
    <div>
      <p>ResourceLoader</p>
      <button onClick={() => onEdit({ id: 'l1', category: 'grocery', name: 'Acme Grocery', anchorId: 'community', distance: 1, address: '1 Main St' })}>Edit l1</button>
    </div>
  ),
}))
vi.mock('@/components/resources/ListingEditor', () => ({
  default: ({ onClose }: { onClose: () => void }) => (
    <div>
      <p>ListingEditor: edit</p>
      <button onClick={onClose}>stub cancel</button>
    </div>
  ),
}))
vi.mock('@/components/TurnstileWidget', () => ({ default: () => null }))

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
  it('reads ?form=/?item= off the real URL and passes them through as props', () => {
    setMockSearchParams({ form: 'edit', item: 'l1' })
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    renderWithProviders(
      <FindResourcesConnected view="grocery" listings={[listing({ id: 'l1' })]} anchor={anchor} onUp={vi.fn()} />,
      { content: { categories: [grocery] } },
    )

    expect(screen.getByText('ListingEditor: edit')).toBeInTheDocument()
  })

  it('opens the form immediately via local state, updating the URL through history.replaceState rather than router.push', async () => {
    // FindResources' own actionSubject doc: opening Add/Edit/Report used to
    // depend on router.push round-tripping back into useSearchParams() for
    // the dialog to even render — that's a real Next.js navigation, and on
    // an already-mounted route it re-renders everything below it (confirmed
    // live as the listing grid visibly reloading behind the dialog). It
    // opens through local state now, with the URL kept in sync via
    // history.replaceState instead — no router.push, no re-render cascade.
    const user = userEvent.setup()
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    renderWithProviders(<FindResourcesConnected view="grocery" listings={[listing()]} anchor={anchor} onUp={vi.fn()} />, {
      content: { categories: [grocery] },
    })

    await user.click(screen.getByText('Edit l1'))

    expect(mockRouter.push).not.toHaveBeenCalled()
    expect(window.location.search).toBe('?form=edit&item=l1')
    expect(screen.getByText('ListingEditor: edit')).toBeInTheDocument()
  })

  // Closing tells Next's router (Nov 25): the state goes without Next's
  // `__NA` mark, which Next would take as its own and leave its router
  // reading ?form=, so a link back to it opened nothing.
  it('closing the form changes the address without Next’s own mark, so the router hears it', async () => {
    const user = userEvent.setup()
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    window.history.replaceState({ __NA: true, keep: 1 }, '', '/philly/grocery?form=edit&item=l1')
    setMockSearchParams({ form: 'edit', item: 'l1' })
    const replace = vi.spyOn(window.history, 'replaceState')
    renderWithProviders(<FindResourcesConnected view="grocery" listings={[listing()]} anchor={anchor} onUp={vi.fn()} />, {
      content: { categories: [grocery] },
    })

    await user.click(screen.getByText('stub cancel'))

    const [state, , url] = replace.mock.calls.at(-1)!
    expect(url).toBe('/philly/grocery')
    expect(state).toEqual({ keep: 1 })
    expect(mockRouter.push).not.toHaveBeenCalled()
    replace.mockRestore()
  })
})
