// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeListing } from '@/test/providerFixtures'
import ListingEditBar from './ListingEditBar'
import { TellAboutContext } from './tellAbout'

afterEach(() => cleanup())

// Oct 6: one door. Where a category page offers the "+ Add" box, Suggest
// an edit opens it about the listing (its "Edit the details myself" is the
// editor); the "+" that sat beside it, doing the same, is gone. Where the
// page has no box (the Map), Edit listing opens the editor itself.
describe('ListingEditBar', () => {
  const item = makeListing({ name: 'Trader Joe’s' })
  const bar = (tell: ((i: typeof item) => void) | null, onEdit = vi.fn()) => {
    renderWithProviders(
      <TellAboutContext.Provider value={tell}>
        <ListingEditBar onEdit={onEdit} />
      </TellAboutContext.Provider>,
    )
    return onEdit
  }

  // Oct 15: "when you click edit on a listing we should show actual edit.
  // Not AI." Even where the page has the "+ Add" box, Edit listing is the
  // editor, not that box.
  it('opens the editor itself even where the page offers the “+ Add” box, with no “+” beside it', () => {
    const tell = vi.fn()
    const onEdit = bar(tell)
    fireEvent.click(screen.getByRole('button', { name: 'Edit listing' }))
    expect(onEdit).toHaveBeenCalledTimes(1)
    expect(tell).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Add or update/ })).not.toBeInTheDocument()
  })

  it('opens the editor itself where there’s no box (the Map)', () => {
    const onEdit = bar(null)
    fireEvent.click(screen.getByRole('button', { name: /Edit listing/ }))
    expect(onEdit).toHaveBeenCalled()
  })

  // The user, Nov 17: filled on a listing that is one link too, as on every
  // other (it was outlined from Oct 6 beside a big filled Join; Join is a
  // light pill now, board B6).
  it('is always the outlined pill, not blue (Dec 12): it doesn’t know which listing it’s under', () => {
    renderWithProviders(<ListingEditBar onEdit={vi.fn()} />)
    const edit = screen.getByRole('button', { name: /Edit listing/ })
    expect(edit.className).toMatch(/\bborder-slate-300\b/)
    expect(edit.className).toMatch(/\btext-ink\b/)
    expect(edit.className).not.toMatch(/primary|text-white/)
  })

  // Dec 6 (board E6): asking for a place to come off is "Ask to remove it"
  // under Edit listing's Send. The red bin that sat beside Edit from Oct 15
  // is gone, so the bar is Edit listing alone.
  it('is Edit listing alone: no removal button beside it', () => {
    renderWithProviders(<ListingEditBar onEdit={vi.fn()} />)
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Edit listing'])
  })

  it('renders nothing where the listing can’t be edited', () => {
    const { container } = renderWithProviders(<ListingEditBar />)
    expect(container).toBeEmptyDOMElement()
  })
})
