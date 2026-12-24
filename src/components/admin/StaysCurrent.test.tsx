// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import StaysCurrent, { STAYS_CURRENT } from './StaysCurrent'

afterEach(() => cleanup())

describe('Settings: how the guide stays current', () => {
  it('is three short points, and nothing to switch', () => {
    render(<StaysCurrent />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('How the guide stays current')
    expect(screen.getByTestId('stays-current').querySelectorAll('li')).toHaveLength(3)
    expect(screen.queryByRole('switch')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  // The user, Dec 24: an admin doesn't think in watch terms.
  it('never says "watch"', () => {
    for (const s of STAYS_CURRENT) expect(`${s.title} ${s.text}`).not.toMatch(/watch/i)
  })
})
