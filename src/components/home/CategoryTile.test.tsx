// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { CategoryTile } from './CategoryTiles'
import type { CardDef } from './sections'

// The user, Dec 12: "I'm open to trying dropping category pictures". A
// phone home category is a row, like a phone's settings: its line icon on
// its tint, its name, a chevron. No photo (it was board R3's picture with
// the name under it). Board H2b (Dec 12, "Yes, build both"): a tile in a
// grid of four, the icon bigger and the name under it; no chevron. The
// user, Dec 13 ("no boxes"): the icon alone, no square. And black (Dec 13,
// "let's just use what you're suggesting"): one matched set of line icons
// in ink, as a phone's own settings draw them, not each in its colour.
// Then colour back, round (board home-colour-dec13b, C; the user, Dec 13:
// "Yes, build C"): the icon on a circle of its category's pale shade, in
// its deep one, swapped in dark mode by globals.css's .category-circle.

afterEach(cleanup)

const card = { id: 'restaurant', title: 'Food', href: '/philly/restaurant' } as CardDef

describe('a phone home category tile (board H2b, Dec 12)', () => {
  it('its line icon on its category’s circle, its name under it, no chevron and no picture', () => {
    const { container } = render(<CategoryTile card={card} />)
    const link = screen.getByRole('link', { name: 'Food' })
    expect(link).toHaveAttribute('href', '/philly/restaurant')
    expect(container.querySelector('img')).toBeNull()
    const icon = screen.getByTestId('tile-icon')
    expect(icon.querySelector('svg')).not.toBeNull()
    expect(icon).toHaveClass('category-circle', 'rounded-full', 'h-[52px]', 'w-[52px]')
    // With no categories to hand, the slate fallback's Material pair.
    expect(icon.style.getPropertyValue('--circle-pale')).toBe('#d3e4fe')
    expect(icon.style.getPropertyValue('--circle-deep')).toBe('#38485d')
    // The icon comes first, then the name.
    expect(icon.compareDocumentPosition(screen.getByTestId('tile-name')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByTestId('tile-name')).toHaveClass('text-ink')
    // A 28px icon on the circle and a medium-weight 13px name, a step
    // under a list row's semibold name.
    expect(screen.getByTestId('tile-name')).toHaveClass('font-medium', 'text-[0.8125rem]')
    expect(icon.querySelector('svg')).toHaveClass('h-7', 'w-7')
    expect(link).toHaveClass('flex-col')
    // The icon only: no chevron.
    expect(link.querySelectorAll('svg')).toHaveLength(1)
  })
})
