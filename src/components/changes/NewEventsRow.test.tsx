// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import NewEventsRow from './NewEventsRow'
import { renderWithProviders } from '@/test/renderWithProviders'

afterEach(cleanup)

// The user, Dec 13: "why doesn't event have the color it has on activity?"
// A day's events grouped into one row had a white circle with a blue icon,
// while a single event had its page's colour. Now both are the home's circle.
describe('NewEventsRow', () => {
  it('draws the Events page’s icon in its colour’s circle', () => {
    renderWithProviders(<NewEventsRow day="2026-12-13" count={3} page={{ id: 'events', icon: 'calendar', label: 'Events' }} color="#c55526" communitySlug="philly" when="2:10 PM" />)
    const icon = screen.getByTestId('new-events-icon')
    expect(icon).toHaveClass('category-circle')
    expect(icon).not.toHaveClass('bg-white')
    expect(icon.style.getPropertyValue('--circle-pale')).toBe('#ffdbcf')
    expect(icon.style.getPropertyValue('--circle-deep')).toBe('#802a00')
  })
})
