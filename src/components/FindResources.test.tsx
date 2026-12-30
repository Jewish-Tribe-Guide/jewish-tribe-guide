// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory } from '@/test/providerFixtures'
import type { DirectoryResource } from '@/types'
import FindResources from './FindResources'

// FindResources is a router — which sub-screen renders for a given `view`,
// and how the searchItem/searchQuery/searchForm props drive
// it — not a renderer of any one of those screens itself. Every real
// sub-screen (ZmanimCard, ResourceLoader, ListingEditor) is its own component with its
// own concerns and gets mocked out to a stub that surfaces just enough props
// to assert the routing decision was right — same approach as Landing.test.tsx.
//
// No next/navigation mock here, deliberately: FindResources doesn't call
// useSearchParams()/useRouter() itself any more — FindResourcesConnected
// does (see its own test file), and hands the resolved values down as
// plain props. That split is what lets a plain URL (no query string at all)
// render this component with zero Dynamic API calls, so it can actually be
// prerendered — see the comment on FindResources' own searchItem prop.

vi.mock('@/components/ZmanimCard', () => ({ default: () => <p>ZmanimCard</p> }))
vi.mock('@/components/resources/ResourceLoader', () => ({
  default: ({
    addAsked,
    onAddTaken,
  }: {
    addAsked?: boolean
    onAddTaken?: () => void
  }) => (
    <div>
      <p>ResourceLoader</p>
      {/* Stands in for the page's own Tell us box, which takes the ask. */}
      {addAsked && <button onClick={onAddTaken}>Add asked: take it</button>}
    </div>
  ),
}))
afterEach(() => cleanup())

const anchor = { coords: null, label: '' }

function listing(overrides: Partial<DirectoryResource> = {}): DirectoryResource {
  return { id: 'l1', category: 'grocery', name: 'Acme Grocery', anchorId: 'community', distance: 1, address: '1 Main St', ...overrides }
}

describe('FindResources — the Eruv page (board P1, Nov 30)', () => {
  const eruvPage = makeCategory({ id: 'eruv-information', kind: 'listing', pluralLabel: 'Eruvim', hasAddress: false })
  const center = listing({ id: 'cc-uuid', category: 'eruv-information', name: 'Center City Eruv', address: undefined, legacyId: 'center-city' })

  it('is the shared category screen, at its own id: a list of places like any', () => {
    renderWithProviders(<FindResources view="eruv-information" listings={[center]} anchor={anchor} onUp={vi.fn()} />, { content: { categories: [eruvPage] } })
    expect(screen.getByText('ResourceLoader')).toBeInTheDocument()
  })
})

describe('FindResources — curated (non-category) views', () => {
  it('shows the Zmanim view for view="zmanim"', () => {
    renderWithProviders(<FindResources view="zmanim" listings={null} anchor={anchor} onUp={vi.fn()} />)
    expect(screen.getByText('ZmanimCard')).toBeInTheDocument()
  })
})

describe('FindResources — a real listing category', () => {
  it('shows the category’s listings by default', () => {
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    renderWithProviders(<FindResources view="grocery" listings={[listing()]} anchor={anchor} onUp={vi.fn()} />, {
      content: { categories: [grocery] },
    })

    expect(screen.getByText('ResourceLoader')).toBeInTheDocument()
  })

  // The bug this session actually fixed: clicking Edit on a collapsed row
  // used to only work through a real router.push, which re-renders the
  // whole route (including the listing grid) behind the dialog the instant
  // it opens (confirmed live: the grid visibly reloading), unlike tapping
  // the listing itself, which never does. Edit now opens the same way that
  // does — local state, no router round trip needed for the dialog itself
  // to appear.
  // Dec 29: `?form=create` (search's "Add a food listing", the admin's
  // Reports, old bookmarks) opened an add form of this page's own, where
  // every other Add on the site opens the Tell us box. It asks the page's
  // box for Add now, opens nothing of its own, and the ask leaves the
  // address once the box has taken it.
  it('?form=create asks the page’s Tell us box for Add, opens no form of its own, and leaves the address once taken', async () => {
    const user = userEvent.setup()
    const onParamsChange = vi.fn()
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    renderWithProviders(<FindResources view="grocery" listings={[]} anchor={anchor} onUp={vi.fn()} searchForm="create" onParamsChange={onParamsChange} />, {
      content: { categories: [grocery] },
    })

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByTestId('turnstile')).not.toBeInTheDocument()
    await user.click(screen.getByText('Add asked: take it'))
    expect(onParamsChange).toHaveBeenCalledWith({ form: null }, { replace: true, router: true })
  })

  // A link that asks to edit a place is sent on to the place's own editor
  // by the proxy (editLink.ts). This screen has no editor of its own: until
  // Dec 30 it opened a second one over the place, a half sheet on a phone
  // and a dialog on a computer.
  it('opens no editor of its own for ?form=edit or ?form=report', () => {
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    for (const form of ['edit', 'report']) {
      renderWithProviders(<FindResources view="grocery" listings={[listing()]} anchor={anchor} onUp={vi.fn()} openItemId="l1" searchForm={form} />, { content: { categories: [grocery] } })
      expect(screen.getByText('ResourceLoader')).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      cleanup()
    }
  })

  it('without ?form=create the page’s box is asked for nothing', () => {
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    renderWithProviders(<FindResources view="grocery" listings={[]} anchor={anchor} onUp={vi.fn()} />, { content: { categories: [grocery] } })
    expect(screen.queryByText('Add asked: take it')).not.toBeInTheDocument()
  })
})

describe('FindResources — unknown/loading views', () => {
  it('shows a "not available" message with a way back, for a view matching nothing', () => {
    renderWithProviders(<FindResources view="not-a-real-view" listings={null} anchor={anchor} onUp={vi.fn()} />, {
      content: { categories: [makeCategory({ id: 'grocery' })] },
    })

    expect(screen.getByText(/isn.t available/)).toBeInTheDocument()
  })

  it('calls onUp from the unknown-view Home button', async () => {
    const user = userEvent.setup()
    const onUp = vi.fn()
    renderWithProviders(<FindResources view="not-a-real-view" listings={null} anchor={anchor} onUp={onUp} />, {
      content: { categories: [makeCategory({ id: 'grocery' })] },
    })

    await user.click(screen.getByRole('button', { name: 'Home' }))

    expect(onUp).toHaveBeenCalledTimes(1)
  })
})
