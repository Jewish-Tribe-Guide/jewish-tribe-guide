// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { CategoryGlyph } from './categoryIcons'
import { PAGE_ICONS } from './pageIcon'

// One matched set (Dec 13, the user: "let's just use what you're
// suggesting"). The icons had been drawn one at a time, at different sizes,
// with the hospital a bold letter "H"; side by side they looked uneven.
// Now every one is a line drawing on the same grid at one stroke, most of
// them Lucide's (ISC), the Jewish ones (shul, eruv, headstone, candles) and
// our fork and knife drawn to match.

afterEach(cleanup)

describe('the page icons', () => {
  it.each(PAGE_ICONS.map((i) => [i.key]))('%s is a line drawing at the set’s one stroke', (key) => {
    const { container } = render(<CategoryGlyph categoryId={key} />)
    const svg = container.querySelector('svg')!
    expect(svg.querySelector('text')).toBeNull()
    // Lighter (Dec 13, the user: "Yes, make it lighter"), nearer the thin
    // lines of the Claude app's own icons.
    expect(svg.getAttribute('stroke-width')).toBe('1.5')
    expect(svg.getAttribute('fill')).toBe('none')
    // No part sets a weight of its own (the headstone's star once did).
    expect(svg.querySelector('[stroke-width]')).toBeNull()
    expect(svg.children.length).toBeGreaterThan(0)
  })

  it('draws each page icon differently', () => {
    const drawn = PAGE_ICONS.map((i) => render(<CategoryGlyph categoryId={i.key} />).container.querySelector('svg')!.innerHTML)
    expect(new Set(drawn).size).toBe(PAGE_ICONS.length)
  })
})
