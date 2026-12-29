// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory } from '@/test/providerFixtures'
import { ForcedViewport } from '@/lib/useIsMobile'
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
    onEdit,
    reopenItemId,
  }: {
    addAsked?: boolean
    onAddTaken?: () => void
    onEdit: (item: DirectoryResource) => void
    reopenItemId?: string | null
  }) => (
    <div>
      <p>ResourceLoader{reopenItemId ? ` (reopenItemId=${reopenItemId})` : ''}</p>
      {/* Stands in for the page's own Tell us box, which takes the ask. */}
      {addAsked && <button onClick={onAddTaken}>Add asked: take it</button>}
      <button onClick={() => onEdit({ id: 'l1', category: 'grocery', name: 'Acme Grocery', anchorId: 'community', distance: 1, address: '1 Main St' })}>
        Edit l1
      </button>
    </div>
  ),
}))
vi.mock('@/components/resources/ListingEditor', () => ({
  default: ({
    onClose,
    onRemovalOpenChange,
    onStep,
  }: {
    onClose: () => void
    onRemovalOpenChange?: (open: boolean) => void
    onStep?: (step: { title: string; back: () => void } | null) => void
  }) => (
    <div>
      <p>ListingEditor: edit</p>
      <button onClick={onClose}>stub cancel</button>
      {/* Stands in for Edit listing's Ask to remove it. */}
      <button onClick={() => onRemovalOpenChange?.(true)}>stub open removal</button>
      {/* Stands in for opening one of the editor's rows. */}
      <button onClick={() => onStep?.({ title: 'Kosher', back: () => onStep(null) })}>stub open row</button>
    </div>
  ),
}))
vi.mock('@/components/TurnstileWidget', () => ({ default: () => <div data-testid="turnstile" /> }))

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

  // A saved eruv, an old suggestion's link: ?item=center-city, the id it
  // had before it was a listing.
  it('a link naming an eruv by its old id opens its listing', () => {
    renderWithProviders(<FindResources view="eruv-information" listings={[center]} anchor={anchor} searchItem="center-city" onUp={vi.fn()} />, {
      content: { categories: [eruvPage] },
    })
    expect(screen.getByText('ResourceLoader (reopenItemId=cc-uuid)')).toBeInTheDocument()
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

  it('without ?form=create the page’s box is asked for nothing', () => {
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    renderWithProviders(<FindResources view="grocery" listings={[]} anchor={anchor} onUp={vi.fn()} />, { content: { categories: [grocery] } })
    expect(screen.queryByText('Add asked: take it')).not.toBeInTheDocument()
  })

  it('opening Edit shows the form immediately and reports ?form=edit&item=l1 via onParamsChange with replace: true', async () => {
    const user = userEvent.setup()
    const onParamsChange = vi.fn()
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    renderWithProviders(<FindResources view="grocery" listings={[]} anchor={anchor} onUp={vi.fn()} onParamsChange={onParamsChange} />, {
      content: { categories: [grocery] },
    })

    await user.click(screen.getByText('Edit l1'))

    expect(onParamsChange).toHaveBeenCalledWith({ form: 'edit', item: 'l1' }, { replace: true })
    expect(screen.getByText('ListingEditor: edit')).toBeInTheDocument()
  })

  // openAction/goToCategoryList's `replace: true` deliberately never updates
  // `searchForm` (see actionSubject's own doc — it's a raw history API call
  // the router doesn't see), so a real navigation is the only thing that can
  // still close the form via the URL — this is what makes browser back do
  // that. Simulated here as a re-render with searchForm switched back to
  // null, exactly what FindResourcesConnected passes down once a genuine
  // back navigation resolves.
  it('closes an open Edit form when searchForm goes back to null via a real navigation (e.g. browser back)', () => {
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    const { rerenderWithProviders } = renderWithProviders(
      <FindResources view="grocery" listings={[listing({ id: 'l1' })]} anchor={anchor} onUp={vi.fn()} searchForm="edit" searchItem="l1" />,
      { content: { categories: [grocery] } },
    )
    expect(screen.getByText('ListingEditor: edit')).toBeInTheDocument()

    rerenderWithProviders(<FindResources view="grocery" listings={[listing({ id: 'l1' })]} anchor={anchor} onUp={vi.fn()} searchForm={null} searchItem={null} />)

    expect(screen.queryByText('ListingEditor: edit')).not.toBeInTheDocument()
  })

  // Mobile: a bottom sheet layered over the still-mounted directory (see
  // MobileSheet's own doc) — used to be a flat full-screen overlay, and
  // before that a route-level replace that took ResourceLoader down with
  // it, same as 'create' still is above. The form renders `embedded`
  // (skips its own mobile-header hijack) since the sheet already supplies
  // a title and close control, same as desktop's dialog.
  it('on mobile, resolves a deep-linked edit to a sheet over the still-mounted directory', () => {
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    renderWithProviders(
      <ForcedViewport isMobile>
        <FindResources view="grocery" listings={[listing({ id: 'l1' })]} anchor={anchor} onUp={vi.fn()} searchForm="edit" searchItem="l1" />
      </ForcedViewport>,
      { content: { categories: [grocery] } },
    )

    expect(screen.getByText('ResourceLoader')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Edit listing' })).toBeInTheDocument()
    expect(screen.getByText('ListingEditor: edit')).toBeInTheDocument()
  })

  // No second, smaller title nested inside the form — the sheet's OWN title
  // becomes "Ask to remove {name}" itself, reported via
  // onRemovalOpenChange, on both platforms.
  // A row of the editor open (Oct 11): its title is the sheet's, and the
  // sheet's Back closes the row, not the editor.
  it('takes the open row’s title, and its Back steps out of the row', async () => {
    const user = userEvent.setup()
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    renderWithProviders(
      <ForcedViewport isMobile>
        <FindResources view="grocery" listings={[listing({ id: 'l1', name: 'Kosher Mart' })]} anchor={anchor} onUp={vi.fn()} searchForm="edit" searchItem="l1" />
      </ForcedViewport>,
      { content: { categories: [grocery] } },
    )
    await user.click(screen.getByRole('button', { name: 'stub open row' }))
    const sheet = screen.getByRole('dialog', { name: 'Kosher' })
    await user.click(within(sheet).getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('dialog', { name: 'Edit listing' })).toBeInTheDocument()
    expect(screen.getByText('ListingEditor: edit')).toBeInTheDocument()
  })

  it('the sheet/dialog title becomes "Ask to remove {name}" once the editor reports the removal screen is open', async () => {
    const user = userEvent.setup()
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    renderWithProviders(
      <ForcedViewport isMobile>
        <FindResources view="grocery" listings={[listing({ id: 'l1', name: 'Kosher Mart' })]} anchor={anchor} onUp={vi.fn()} searchForm="edit" searchItem="l1" />
      </ForcedViewport>,
      { content: { categories: [grocery] } },
    )
    expect(screen.getByRole('dialog', { name: 'Edit listing' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'stub open removal' }))

    expect(screen.getByRole('dialog', { name: 'Ask to remove Kosher Mart' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Edit listing' })).not.toBeInTheDocument()
  })

  // Report was folded into the edit form (RemovalRequest). A link shared before
  // that still says ?form=report, and should land on the edit form.
  it('on mobile, a ?form=report link opens straight onto Ask to remove it, over the still-mounted directory', () => {
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    renderWithProviders(
      <ForcedViewport isMobile>
        <FindResources view="grocery" listings={[listing({ id: 'l1' })]} anchor={anchor} onUp={vi.fn()} searchForm="report" searchItem="l1" />
      </ForcedViewport>,
      { content: { categories: [grocery] } },
    )

    expect(screen.getByText('ResourceLoader')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Ask to remove Acme Grocery' })).toBeInTheDocument()
    expect(screen.getByText('ListingEditor: edit')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Report a problem' })).not.toBeInTheDocument()
  })

  it('on desktop, resolves a deep-linked edit to a dialog over the still-mounted directory', () => {
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    renderWithProviders(
      <FindResources view="grocery" listings={[listing({ id: 'l1' })]} anchor={anchor} onUp={vi.fn()} searchForm="edit" searchItem="l1" />,
      { content: { categories: [grocery] } },
    )

    expect(screen.getByText('ResourceLoader')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Edit listing' })).toBeInTheDocument()
    expect(screen.getByText('ListingEditor: edit')).toBeInTheDocument()
  })

  it('on desktop, a ?form=report link opens straight onto Ask to remove it, over the still-mounted directory', () => {
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    renderWithProviders(
      <FindResources view="grocery" listings={[listing({ id: 'l1' })]} anchor={anchor} onUp={vi.fn()} searchForm="report" searchItem="l1" />,
      { content: { categories: [grocery] } },
    )

    expect(screen.getByText('ResourceLoader')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Ask to remove Acme Grocery' })).toBeInTheDocument()
    expect(screen.getByText('ListingEditor: edit')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Report a problem' })).not.toBeInTheDocument()
  })

  // Same round-trip caveat as "opening Add reports ?form=create" above —
  // a bare onParamsChange spy doesn't feed an updated searchForm back in,
  // so this only proves the dialog's onUp/onClose reports the right params,
  // not that the dialog visually closes (that's FindResourcesConnected's
  // own round-trip to verify).
  // `item` also clears on cancel, not just `form` — leaving it behind used
  // to silently re-expand the listing's own detail dialog once this one
  // closed (GenericDirectory's reopenItemId effect can't tell "resolve
  // which listing to edit" apart from "expand this card", so a lingering
  // `item` after the reason it was there is gone reads as the latter).
  // Confirmed live: a collapsed row's Edit, cancelled, silently opened the
  // full detail dialog anyway — both dialogs open the whole time behind
  // the one actually visible. See openAction/goToCategoryList's own docs.
  it("on desktop, the Edit dialog's cancel reports ?form=null AND ?item=null via onParamsChange — not just form, or the listing's detail dialog silently reopens", async () => {
    const user = userEvent.setup()
    const onParamsChange = vi.fn()
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    renderWithProviders(
      <FindResources
        view="grocery"
        listings={[listing({ id: 'l1' })]}
        anchor={anchor}
        onUp={vi.fn()}
        onParamsChange={onParamsChange}
        searchForm="edit"
        searchItem="l1"
      />,
      { content: { categories: [grocery] } },
    )

    await user.click(screen.getByRole('button', { name: 'stub cancel' }))

    expect(onParamsChange).toHaveBeenCalledWith({ form: null, item: null }, { replace: true, router: true })
  })

  // Root cause of the bug the previous test's own doc describes: while a
  // deep-linked edit/report is open, `?item=` still names the SAME listing
  // (see deepLinkListing above) — passed straight through to
  // ResourceLoader/GenericDirectory's own reopenItemId, its auto-open
  // effect can't tell that apart from "navigated here to view this
  // listing" and opens its detail dialog too. Confirmed live as two
  // overlapping dialogs, the second only becoming visible once the first
  // (the one actually meant to be on screen) closed.
  it('on desktop, an Edit dialog for the SAME listing named by ?item= does not also tell ResourceLoader to auto-open its detail dialog', () => {
    const grocery = makeCategory({ id: 'grocery', kind: 'listing' })
    renderWithProviders(
      <FindResources view="grocery" listings={[listing({ id: 'l1' })]} anchor={anchor} onUp={vi.fn()} searchForm="edit" searchItem="l1" />,
      { content: { categories: [grocery] } },
    )

    expect(screen.getByText('ResourceLoader')).toBeInTheDocument()
    expect(screen.queryByText(/reopenItemId=/)).not.toBeInTheDocument()
  })

})

// The shared Turnstile widget loads Cloudflare's script and runs a challenge
// (a third-party script plus two or three iframes). It used to mount on every
// category page whether or not the visitor ever opened a form — measured on a
// plain category browse — so it now waits for the first Add/Edit form.
describe('FindResources — the shared Turnstile widget', () => {
  const grocery = makeCategory({ id: 'grocery', kind: 'listing' })

  it('is not mounted while only browsing a category', () => {
    renderWithProviders(<FindResources view="grocery" listings={[listing()]} anchor={anchor} onUp={vi.fn()} />, {
      content: { categories: [grocery] },
    })
    expect(screen.queryByTestId('turnstile')).not.toBeInTheDocument()
  })

  it('mounts when Edit opens', async () => {
    const user = userEvent.setup()
    renderWithProviders(<FindResources view="grocery" listings={[listing()]} anchor={anchor} onUp={vi.fn()} />, {
      content: { categories: [grocery] },
    })

    await user.click(screen.getByText('Edit l1'))

    expect(screen.getByTestId('turnstile')).toBeInTheDocument()
  })

  it('is there from the first render of a deep-linked form', () => {
    renderWithProviders(
      <FindResources view="grocery" listings={[listing()]} anchor={anchor} onUp={vi.fn()} searchForm="edit" searchItem="l1" />,
      { content: { categories: [grocery] } },
    )
    expect(screen.getByTestId('turnstile')).toBeInTheDocument()
  })

  it('stays mounted after the form closes, so reopening it does not start another challenge', async () => {
    const user = userEvent.setup()
    renderWithProviders(<FindResources view="grocery" listings={[listing()]} anchor={anchor} onUp={vi.fn()} />, {
      content: { categories: [grocery] },
    })

    await user.click(screen.getByText('Edit l1'))
    await user.click(screen.getByText('stub cancel'))

    expect(screen.queryByText('ListingEditor: edit')).not.toBeInTheDocument()
    expect(screen.getByTestId('turnstile')).toBeInTheDocument()
  })

  it('is mounted for a legacy ?form=report link, since it now opens the edit form (which files removals too)', () => {
    renderWithProviders(
      <FindResources view="grocery" listings={[listing()]} anchor={anchor} onUp={vi.fn()} searchForm="report" searchItem="l1" />,
      { content: { categories: [grocery] } },
    )
    expect(screen.getByText('ListingEditor: edit')).toBeInTheDocument()
    expect(screen.getByTestId('turnstile')).toBeInTheDocument()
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
