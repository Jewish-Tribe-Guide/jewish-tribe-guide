// @vitest-environment jsdom
import { STATUS_AND_MAP } from '@/test/eruvPageFixture'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { CompactCardGrid, cardCount, resourceCards } from './sections'
import type { CardDef } from './sections'
import type { CategoryConfig } from '@/lib/categories'

afterEach(() => cleanup())

// The flat "Browse everything" index on desktop. Two things are being pinned
// down here, and both were real regressions in the shipped build rather than
// hypotheticals:
//
//  1. A 32px crop of a photograph is not a photograph. Every one of this
//     community's twelve category photos rendered to the same brown-grey disc
//     at that size, so the index looked like twelve identical grey circles
//     even though the markup was full of distinct images. The row draws the
//     tinted, colour-ringed glyph now — see CompactCard's own doc.
//  2. A row that says only "Grocery" doesn't say whether Grocery has four
//     places in it or forty.
//
// Both are asserted against the DOM rather than against a class string: the
// bug in (1) was invisible in the markup — the <img> was correct and present
// the whole time — so "no image element is rendered here" is the only form of
// the assertion that would have failed against the old code.

const category = (over: Partial<CategoryConfig> = {}): CategoryConfig =>
  ({
    id: 'grocery',
    label: 'Grocery',
    pluralLabel: 'Grocery',
    icon: '🛒',
    description: '',
    detailFields: [],
    kind: 'listing',
    sortOrder: 10,
    hasAddress: true,
    hasPhone: true,
    upvotesEnabled: true,
    pinColor: '#b63167',
    active: true,
    ...over,
  }) as CategoryConfig

const card = (over: Partial<CardDef> = {}): CardDef =>
  ({
    title: 'Grocery',
    id: 'grocery',
    icon: '🛒',
    href: '/philly/grocery',
    go: () => {},
    ...over,
  }) as CardDef

describe('CompactCard — the browse index row', () => {
  it('draws the glyph, never a photo', () => {
    const { container } = render(
      <CompactCardGrid
        cards={[card()]}
        categories={[category({ cardImageUrl: 'https://images.unsplash.com/photo-123' })]}
      />,
    )

    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText('Grocery')).toBeTruthy()
  })

  it("carries the category's own colour, so two rows are told apart at a glance", () => {
    const { container } = render(
      <CompactCardGrid
        cards={[card(), card({ title: 'Synagogues', id: 'synagogue', icon: '✡️' })]}
        categories={[category(), category({ id: 'synagogue', pluralLabel: 'Synagogues', pinColor: '#4c7b0d' })]}
      />,
    )

    // The avatars are the home's circles: a pale and a deep shade of the
    // category's colour (board category-colour-dec13, Dec 13).
    const circles = [...container.querySelectorAll<HTMLElement>('.category-circle')]
    expect(circles.length).toBe(2)
    // Distinct — the whole point. Against the old photo path both were the
    // slate-100 placeholder behind an <img> and this was one repeated value.
    expect(new Set(circles.map((el) => el.style.getPropertyValue('--circle-pale'))).size).toBe(2)
    expect(circles[1].style.getPropertyValue('--circle-deep')).toBe('#2e4f00')

    // No ring with no picture: that was for a white logo over the tint.
    expect(container.querySelectorAll('[style*="box-shadow"]').length).toBe(0)
  })

  it('shows how many listings are behind a category, and nothing when it does not know', () => {
    render(
      <CompactCardGrid
        cards={[card({ count: '22 listings' }), card({ title: 'Map', id: 'map', icon: '🗺️' })]}
        categories={[category()]}
      />,
    )

    expect(screen.getByText('22 listings')).toBeTruthy()
    // The Map pseudo-category counts nothing; it must not read "0 listings".
    expect(screen.queryByText(/0 listings/)).toBeNull()
  })
})

// CompactCardGrid collapses past ROWS_WHEN_COLLAPSED rows by measuring each
// card's real rendered row position (same technique GenericDirectory's own
// alignRows uses) and clipping the grid's height, rather than slicing which
// cards render — a fixed item count would be wrong on its own terms here,
// since this grid runs 2/3/4 columns depending on viewport width. jsdom
// doesn't compute real layout (getBoundingClientRect is always zero), so
// there's no row for it to measure and the collapse never engages — the
// same reason alignRows itself has no unit test. What IS testable here,
// and worth pinning down: every card stays mounted regardless of expanded
// state, since the collapse is a CSS clip, not conditional rendering — a
// future change back to slicing would silently drop this. The actual
// collapse-at-N-rows behavior is covered by an e2e test instead (see
// e2e/home.spec.ts), where a real browser lays the grid out for real.
describe('CompactCardGrid — the collapse clips height, it does not unmount cards', () => {
  const manyCards = (n: number): CardDef[] =>
    Array.from({ length: n }, (_, i) => card({ title: `Category ${i}`, id: `cat-${i}` }))

  it('keeps every card in the DOM even when there are many more than fit collapsed', () => {
    render(<CompactCardGrid cards={manyCards(40)} categories={[category()]} />)

    expect(screen.getByText('Category 0')).toBeInTheDocument()
    expect(screen.getByText('Category 39')).toBeInTheDocument()
  })
})

describe('cardCount — the wording', () => {
  // One noun regardless of address — this used to split "N places" (has an
  // address) from "N listings" (doesn't, e.g. WhatsApp Groups/Networking,
  // where you can't "go to" one), but that made "place" the term that
  // needed an exception. "Listing" holds up either way.
  it('always says "listing", addressable category or not', () => {
    expect(cardCount(category(), { grocery: 22 })).toBe('22 listings')
    expect(cardCount(category(), { grocery: 1 })).toBe('1 listing')

    const chat = category({ id: 'whatsapp', hasAddress: false })
    expect(cardCount(chat, { whatsapp: 19 })).toBe('19 listings')
    expect(cardCount(chat, { whatsapp: 1 })).toBe('1 listing')
  })

  it('says nothing while counts are loading, or when there are none', () => {
    expect(cardCount(category(), null)).toBeUndefined()
    expect(cardCount(category(), undefined)).toBeUndefined()
    expect(cardCount(category(), {})).toBeUndefined()
    expect(cardCount(category(), { grocery: 0 })).toBeUndefined()
  })
})

// Oct 15: the Eruv card says how many eruvim, in a category card's words:
// "5 listings", not "5 eruvim". Since Nov 30 that is its page's listings,
// as any card's: a shul with a Status filled in is an eruv on the map, but
// not one of the Eruv page's listings (board F8).
describe('the Eruv card’s count', () => {
  const eruv = category({ id: 'eruv-information', ...STATUS_AND_MAP, pluralLabel: 'Eruv Information' })
  const grocery = category()
  const cards = (counts: Record<string, number> | null) => resourceCards(() => {}, [grocery, eruv], 'philly', counts)!
  const countOf = (counts: Record<string, number> | null, id: string) => cards(counts).find((c) => c.id === id)?.count

  it('"3 listings", "1 listing", as the categories’ counts read', () => {
    expect(countOf({ grocery: 22, 'eruv-information': 3 }, 'eruv-information')).toBe('3 listings')
    expect(countOf({ grocery: 22, 'eruv-information': 3 }, 'grocery')).toBe('22 listings')
    expect(countOf({ 'eruv-information': 1 }, 'eruv-information')).toBe('1 listing')
  })

  it('nothing until it’s known, or when there are none', () => {
    expect(countOf(null, 'eruv-information')).toBeUndefined()
    expect(countOf({ grocery: 22 }, 'eruv-information')).toBeUndefined()
  })
})
