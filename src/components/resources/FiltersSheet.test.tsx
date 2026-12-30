// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FiltersSheet, { TOP_ITEMS } from './FiltersSheet'
import MapFiltersSheet from '@/components/map/MapFiltersSheet'

const viewport = vi.hoisted(() => ({ mobile: true }))
vi.mock('@/lib/useIsMobile', () => ({ useIsMobile: () => viewport.mobile }))
afterEach(() => {
  cleanup()
  viewport.mobile = true
})

// Oct 6: on a phone, Filters drags down to close, like the listing, “+ Add”
// and Add a place sheets. It was the plain sheet with only a ✕. Dec 29: it
// is as tall as what it holds, one height, pulled down by its header: at
// half it cut its chips off, and the first thing to do was pull it up.
describe('Filters on a phone', () => {
  it('a category page’s is the sheet, as tall as what it holds', () => {
    render(
      <FiltersSheet isOpen onClose={() => {}} hasOpenNow openNow={false} onOpenNow={() => {}} booleans={[]} onBoolean={() => {}} selects={[]} onSelect={() => {}} onClearAll={() => {}} count={3} />,
    )
    expect(screen.getByRole('dialog', { name: 'Filters' })).toHaveAttribute('data-sheet', 'content')
    expect(screen.queryByRole('button', { name: 'Drag to resize' })).toBeNull()
  })

  it('the Map’s is the sheet, as tall as what it holds', () => {
    render(
      <MapFiltersSheet
        isOpen
        onClose={() => {}}
        top={{ shown: false, on: false, note: null }}
        onTopOpenNow={() => {}}
        sections={[]}
        onOpenNow={() => {}}
        onBoolean={() => {}}
        onSelect={() => {}}
        onClearAll={() => {}}
        anyOn={false}
        count={3}
      />,
    )
    expect(screen.getByRole('dialog', { name: 'Filters' })).toHaveAttribute('data-sheet', 'content')
    expect(screen.queryByRole('button', { name: 'Drag to resize' })).toBeNull()
  })
})

// Oct 15: "All N items" is a step inside the sheet, so its name takes the
// sheet's title, with Back before it — "‹ Has" where "Filters" was. It used to
// open under "Filters" with a back chip and "Has · 10 items" of its own: two
// titles and two ways back, stacked. The same on a phone and in the dialog.
describe('“All N items” takes the header', () => {
  const tags = Array.from({ length: TOP_ITEMS + 2 }, (_, i) => ({ tag: `Item ${String.fromCharCode(65 + i)}`, count: 1 }))
  const sheet = (isOpen = true) => (
    <FiltersSheet
      isOpen={isOpen}
      onClose={() => {}}
      hasOpenNow={false}
      openNow={false}
      onOpenNow={() => {}}
      booleans={[]}
      onBoolean={() => {}}
      selects={[]}
      onSelect={() => {}}
      items={[{ key: 'm', label: 'Has', counts: tags, chosen: [] }]}
      onItem={() => {}}
      onClearAll={() => {}}
      count={3}
    />
  )

  for (const mobile of [true, false]) {
    it(mobile ? 'on a phone' : 'in the dialog', async () => {
      viewport.mobile = mobile
      const user = userEvent.setup()
      render(sheet())
      await user.click(screen.getByRole('button', { name: `All ${tags.length} items` }))

      const dialog = screen.getByRole('dialog', { name: 'Has' })
      expect(within(dialog).getByRole('heading', { name: 'Has' })).toBeInTheDocument()
      expect(within(dialog).queryByRole('heading', { name: 'Filters' })).not.toBeInTheDocument()
      // No second heading, and no "· 10 items" under the title.
      expect(within(screen.getByTestId('all-items')).queryByRole('heading')).not.toBeInTheDocument()
      expect(dialog).not.toHaveTextContent(/·\s*\d+ items/)
      // One way back, the header's.
      const backs = within(dialog).getAllByRole('button', { name: /^Back/ })
      expect(backs).toHaveLength(1)

      await user.click(backs[0])
      expect(screen.getByRole('dialog', { name: 'Filters' })).toBeInTheDocument()
      expect(screen.queryByTestId('all-items')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /^Back/ })).not.toBeInTheDocument()
    })
  }

  it('opens again on the whole list, not where it was left', async () => {
    viewport.mobile = false
    const user = userEvent.setup()
    const { rerender } = render(sheet())
    await user.click(screen.getByRole('button', { name: `All ${tags.length} items` }))
    rerender(sheet(false))
    rerender(sheet(true))
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeInTheDocument()
    expect(screen.queryByTestId('all-items')).not.toBeInTheDocument()
  })
})

// The user, Dec 6: Open now first, then the choices (Food's Type), then the
// other switches; and Open now is the size of Type over its chips (it was
// larger, Type small and gray).
describe('Open now first, then the choices, every filter named the same size', () => {
  const type = { key: 'type', label: 'Food Type', values: ['Meat', 'Dairy'], chosen: [] }
  const follows = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

  it('on a category page', () => {
    render(
      <FiltersSheet isOpen onClose={() => {}} hasOpenNow openNow={false} onOpenNow={() => {}} booleans={[{ key: 'delivery', label: 'Delivers', on: false }]} onBoolean={() => {}} selects={[type]} onSelect={() => {}} onClearAll={() => {}} count={3} />,
    )
    const legend = screen.getByText('Food Type')
    const openNow = screen.getByText('Open now', { selector: 'span' })
    expect(follows(openNow, legend)).toBe(true)
    expect(follows(legend, screen.getByText('Delivers', { selector: 'span' }))).toBe(true)
    expect(openNow.className).toBe(legend.className.replace('mb-2 ', ''))
  })

  it('on the Map', () => {
    render(
      <MapFiltersSheet
        isOpen
        onClose={() => {}}
        top={{ shown: false, on: false, note: null }}
        onTopOpenNow={() => {}}
        sections={[{ id: 'food', label: 'Food', color: '#000', note: 'all 3', openNow: false, booleans: [], selects: [type] }]}
        onOpenNow={() => {}}
        onBoolean={() => {}}
        onSelect={() => {}}
        onClearAll={() => {}}
        anyOn={false}
        count={3}
      />,
    )
    const legend = screen.getByText('Food Type')
    const openNow = screen.getByText('Open now', { selector: 'span' })
    expect(follows(openNow, legend)).toBe(true)
    expect(openNow.className).toBe(legend.className.replace('mb-2 ', ''))
  })
})

// The user, Dec 12: blue is for a link or the one main button. A chosen
// chip and a switch that's on are filled with the words' colour (black in
// light, white in dark), like Cards/List; Show, the one main button, stays
// blue and is pinned to the sheet's foot ("The show button is something
// you need to scroll for").
describe('the colour rule in Filters', () => {
  it('chosen is the words’ colour, never blue, and Show is pinned at the foot with its count', () => {
    render(
      <FiltersSheet
        isOpen
        onClose={() => {}}
        hasOpenNow
        openNow
        onOpenNow={() => {}}
        booleans={[]}
        onBoolean={() => {}}
        selects={[{ key: 'k', label: 'Kosher', values: ['Meat', 'Dairy'], chosen: ['Meat'] }]}
        onSelect={() => {}}
        onClearAll={() => {}}
        count={3}
      />,
    )
    const meat = screen.getByRole('button', { name: 'Meat' })
    expect(meat).toHaveAttribute('aria-pressed', 'true')
    expect(meat.className).toMatch(/\bbg-ink\b/)
    expect(meat.className).not.toMatch(/primary/)
    expect(screen.getByRole('switch', { name: 'Open now' }).className).not.toMatch(/primary/)
    // In the sheet's foot, outside what scrolls (Dec 29: it was a sticky
    // line inside it, and the Map's Filters had none).
    const show = screen.getByRole('button', { name: 'Show 3 listings' })
    expect(show.className).toMatch(/\bbg-primary\b/)
    const foot = show.closest('[data-sheet-foot]')!
    expect(foot).not.toBeNull()
    expect(foot.closest('.overflow-y-auto')).toBeNull()
  })
})
