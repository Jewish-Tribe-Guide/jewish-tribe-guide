// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'

// Next's Link, reduced to what this checks: the prefetch it is given, and
// the pending state its children read.
let pending = false
vi.mock('next/link', () => ({
  default: ({ prefetch, children, ...props }: { prefetch?: boolean | null | 'auto'; children?: ReactNode; href: string }) => (
    <a data-prefetch={String(prefetch)} {...props}>
      {children}
    </a>
  ),
  useLinkStatus: () => ({ pending }),
}))

const { default: IntentLink, LinkPending } = await import('./IntentLink')

afterEach(() => {
  cleanup()
  pending = false
})

function link() {
  return screen.getByRole('link', { name: 'Food' })
}

describe('IntentLink: loads a page once someone means to open it (the slow first click)', () => {
  it('prefetches nothing before then', () => {
    render(<IntentLink href="/philly/restaurant">Food</IntentLink>)
    expect(link().dataset.prefetch).toBe('false')
  })

  it.each([
    ['a pointer resting on it', (el: HTMLElement) => fireEvent.pointerEnter(el)],
    ['a finger touching it', (el: HTMLElement) => fireEvent.pointerDown(el)],
    ['the keyboard reaching it', (el: HTMLElement) => fireEvent.focus(el)],
  ])('prefetches in full on %s', (_, show) => {
    render(<IntentLink href="/philly/restaurant">Food</IntentLink>)
    show(link())
    expect(link().dataset.prefetch).toBe('true')
  })

  it("still runs the caller's own handlers", () => {
    const onPointerDown = vi.fn()
    const onFocus = vi.fn()
    render(
      <IntentLink href="/philly/restaurant" onPointerDown={onPointerDown} onFocus={onFocus}>
        Food
      </IntentLink>,
    )
    fireEvent.pointerDown(link())
    fireEvent.focus(link())
    expect(onPointerDown).toHaveBeenCalledOnce()
    expect(onFocus).toHaveBeenCalledOnce()
  })
})

describe('LinkPending: the tap shows at once', () => {
  it('is always there and shows only while the page is coming', () => {
    const { rerender } = render(<IntentLink href="/philly/restaurant">Food<LinkPending /></IntentLink>)
    const wash = screen.getByTestId('link-pending')
    expect(wash.className).toContain('opacity-0')
    pending = true
    rerender(<IntentLink href="/philly/restaurant">Food<LinkPending /></IntentLink>)
    expect(screen.getByTestId('link-pending')).toBe(wash)
    expect(wash.className).toContain('opacity-100')
    expect(wash.dataset.pending).toBe('')
  })
})
