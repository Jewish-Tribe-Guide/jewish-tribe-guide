// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { consumeBackReveal, markBackReveal } from './backReveal'
import { useBackReveal } from './useBackReveal'

function Under({ shown }: { shown: boolean }) {
  const reveal = useBackReveal(shown)
  return <div data-testid="under" hidden={!shown} className={reveal.className} onAnimationEnd={reveal.onAnimationEnd} />
}
const under = () => screen.getByTestId('under')

afterEach(() => {
  cleanup()
  consumeBackReveal()
})

describe('a screen uncovered by Back', () => {
  // That it comes off at the slide's own end is the browser's to show
  // (e2e/place-slide.spec.ts): jsdom plays no animation. Here, that it
  // comes off even if that end is never heard.
  it('slides back in when a ‹ asked for it, and the class doesn’t stay', () => {
    vi.useFakeTimers()
    try {
      const { rerender } = render(<Under shown={false} />)
      markBackReveal()
      rerender(<Under shown />)
      expect(under()).toHaveClass('reveal-slide-back')
      act(() => void vi.advanceTimersByTime(800))
      expect(under()).not.toHaveClass('reveal-slide-back')
    } finally {
      vi.useRealTimers()
    }
  })

  it('doesn’t slide when nothing asked (the browser’s own Back), or when it was showing all along', () => {
    const { rerender } = render(<Under shown={false} />)
    rerender(<Under shown />)
    expect(under()).not.toHaveClass('reveal-slide-back')
    markBackReveal()
    rerender(<Under shown />)
    expect(under()).not.toHaveClass('reveal-slide-back')
  })
})
