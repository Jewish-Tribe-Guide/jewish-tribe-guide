// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRef } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { MobileRecenterButton } from './LocationButtons'

afterEach(() => cleanup())

// The user, Dec 11: "the location button on map still looks a bit
// different. smaller maybe". Its arrow was 20px and faded to 40% until a
// location was set, beside the eruv button's 24px icon. Now 24px and full
// blue: an outline until a location is set, filled once it is. A class
// check, as jsdom has no layout.
describe('the Map’s location button', () => {
  const arrow = () => screen.getByRole('button').querySelector('svg')!
  const draw = (set: boolean) =>
    render(<MobileRecenterButton activeLocation={set ? { lat: 1, lng: 1 } : null} follow={false} setFollow={vi.fn()} locationButtonRef={createRef()} />)

  it('draws its arrow at 24px, never faded', () => {
    for (const set of [false, true]) {
      draw(set)
      const cls = arrow().getAttribute('class')!.split(' ')
      expect(cls).toEqual(expect.arrayContaining(['h-6', 'w-6']))
      expect(cls.filter((c) => c.startsWith('opacity-'))).toEqual([])
      cleanup()
    }
  })

  it('an outline until a location is set, filled once it is', () => {
    draw(false)
    expect(arrow().getAttribute('fill')).toBe('none')
    cleanup()
    draw(true)
    expect(arrow().getAttribute('fill')).toBe('currentColor')
  })
})
