// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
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
    render(<MobileRecenterButton activeLocation={set ? { lat: 1, lng: 1 } : null} follow={false} setFollow={vi.fn()} onGoHome={vi.fn()} />)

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

// The user, Dec 11: "Yes, central Philly". With no location set the arrow
// opened the pin's sheet, so two buttons did one job. Now it takes the map
// back to the community's centre, where distances are measured from.
describe('the Map’s arrow with no location set', () => {
  it('goes to the community’s centre and opens nothing', async () => {
    const onGoHome = vi.fn()
    const opened = vi.fn()
    document.addEventListener('jpc:toggle-location', opened)
    try {
      render(<MobileRecenterButton activeLocation={null} follow={false} setFollow={vi.fn()} onGoHome={onGoHome} />)
      screen.getByRole('button', { name: /^Go to central / }).click()
      expect(onGoHome).toHaveBeenCalledTimes(1)
      expect(opened).not.toHaveBeenCalled()
    } finally {
      document.removeEventListener('jpc:toggle-location', opened)
    }
  })

  it('with a location set, it recenters there as before', () => {
    const onGoHome = vi.fn()
    const setFollow = vi.fn()
    render(<MobileRecenterButton activeLocation={{ lat: 1, lng: 1 }} follow={false} setFollow={setFollow} onGoHome={onGoHome} />)
    screen.getByRole('button', { name: 'Recenter' }).click()
    expect(setFollow).toHaveBeenCalledWith(true)
    expect(onGoHome).not.toHaveBeenCalled()
  })
})
