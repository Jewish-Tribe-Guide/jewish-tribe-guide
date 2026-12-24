// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MapFoldIcon } from './icons'

// The user, Dec 14: the Map tab "loses those lines" when it's the tab
// you're on. Filled in the folds' own colour, they were drawn but
// invisible; filled, they must be cut out of the shape instead.
describe('the Map tab icon', () => {
  it('keeps its two folds when filled', () => {
    const { container } = render(<MapFoldIcon filled />)
    const filled = [...container.querySelectorAll('path')].filter((p) => p.getAttribute('fill') === 'currentColor')
    expect(filled).toHaveLength(1)
    const mask = filled[0].getAttribute('mask')
    expect(mask).toMatch(/^url\(#.+\)$/)
    const cut = container.querySelector(`mask[id="${mask!.slice(5, -1)}"] [data-fold]`)
    expect(cut?.getAttribute('stroke')).toBe('black')
    expect(cut?.getAttribute('d')).toContain('M9')
    expect(cut?.getAttribute('d')).toContain('M15')
  })

  it('draws its folds as lines when not filled', () => {
    const { container } = render(<MapFoldIcon />)
    expect(container.querySelector('mask')).toBeNull()
    expect(container.querySelectorAll('path')).toHaveLength(3)
  })
})
