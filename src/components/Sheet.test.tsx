// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Sheet from './Sheet'

// The site's sheet on Base UI's Drawer (docs/one-sheet-plan.md). What a
// visitor is given and what the caller hears. How it moves under a finger
// is a real browser's to show (e2e/go-to-sheet.spec.ts).
afterEach(cleanup)

describe('Sheet', () => {
  it('is a dialog named by its title, with what it holds', () => {
    render(
      <Sheet isOpen onClose={vi.fn()} title="Go to">
        <p>times</p>
      </Sheet>,
    )
    const dialog = screen.getByRole('dialog', { name: 'Go to' })
    expect(dialog).toContainElement(screen.getByText('times'))
    expect(screen.getByRole('heading', { name: 'Go to' })).toBeInTheDocument()
  })

  it('draws nothing while it’s closed', () => {
    render(
      <Sheet isOpen={false} onClose={vi.fn()} title="Go to">
        <p>times</p>
      </Sheet>,
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByText('times')).not.toBeInTheDocument()
  })

  it('tells the caller once when Escape closes it, and not that it was pushed down', async () => {
    const onClose = vi.fn()
    const onPushedDown = vi.fn()
    render(
      <Sheet isOpen onClose={onClose} onPushedDown={onPushedDown} title="Go to">
        <p>times</p>
      </Sheet>,
    )
    await userEvent.setup().keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onPushedDown).not.toHaveBeenCalled()
  })

  // The old sheet sat open after it was let go, until the caller came
  // back round with isOpen false (its `close` has the story).
  it('goes at once when closed, without waiting for the caller', async () => {
    render(
      <Sheet isOpen onClose={vi.fn()} title="Go to">
        <p>times</p>
      </Sheet>,
    )
    await userEvent.setup().keyboard('{Escape}')
    // isOpen is still true: the caller hasn't answered. It's leaving all the same.
    const dialog = screen.queryByRole('dialog', { hidden: true })
    expect(dialog === null || dialog.hasAttribute('data-ending-style') || dialog.hasAttribute('data-closed')).toBe(true)
  })

  it('opens again when the caller says so after a close', async () => {
    const view = (open: boolean) => (
      <Sheet isOpen={open} onClose={vi.fn()} title="Go to">
        <p>times</p>
      </Sheet>
    )
    const { rerender } = render(view(true))
    rerender(view(false))
    rerender(view(true))
    expect(await screen.findByRole('dialog', { name: 'Go to' })).toBeInTheDocument()
  })

  it('shows Back, an action and a line under a large title when given them', async () => {
    const onBack = vi.fn()
    render(
      <Sheet isOpen onClose={vi.fn()} title="Tell us" onBack={onBack} action={<button>Clear all</button>} lead="What changed?">
        <p>box</p>
      </Sheet>,
    )
    expect(screen.getByText('What changed?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: /back/i }))
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('is as tall as what it holds unless asked for half, which rests; every size pulls down by what it holds', () => {
    const { unmount } = render(
      <Sheet isOpen onClose={vi.fn()} title="Go to">
        <p>times</p>
      </Sheet>,
    )
    expect(screen.getByRole('dialog')).toHaveAttribute('data-sheet', 'content')
    // Every sheet pulls down by what it holds too (the owner, Dec 29:
    // "some have it that you scroll to top more it pulls down and some
    // don't"). Until then one as tall as what it holds pulled by its
    // header alone.
    expect(screen.getByText('times').closest('[data-base-ui-swipe-ignore]')).toBeNull()
    unmount()
    // Unless what it holds wants the finger itself: Go to's wheel.
    const wheel = render(
      <Sheet isOpen onClose={vi.fn()} title="Go to" bodyKeepsTouch>
        <p>wheel</p>
      </Sheet>,
    )
    expect(screen.getByText('wheel').closest('[data-base-ui-swipe-ignore]')).not.toBeNull()
    wheel.unmount()
    render(
      <Sheet isOpen onClose={vi.fn()} title="Filters" size="half">
        <p>filters</p>
      </Sheet>,
    )
    expect(screen.getByRole('dialog')).toHaveAttribute('data-sheet', 'half')
    // Dimmed behind at half too: the library clears the page at a
    // sheet's lowest rest, and the first Filters on it had no dimming
    // (caught by a photograph beside the old one, Dec 29).
    const dim = document.querySelector('[class*="bg-slate-900/40"]') as HTMLElement
    expect(dim.className).toMatch(/\bopacity-100\b/)
    expect(dim.className).not.toMatch(/drawer-swipe-progress/)
    expect(screen.getByText('filters').closest('[data-base-ui-swipe-ignore]')).toBeNull()
  })
})
