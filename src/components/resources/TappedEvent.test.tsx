// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import { mockRouter } from '@/test/nextNavigationMock'
import { withEventsFieldOn } from '@/lib/events'
import ListingView from './ListingView'
import { parseTappedEvent, TappedEventContext } from './TappedEvent'

vi.mock('@vercel/analytics', () => ({ track: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/lib/useZmanim', () => ({ useZmanim: () => ({ data: null, status: 'idle' }) }))

// Dec 5: an event on the Events page opens its place with that event first.

afterEach(() => cleanup())
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-05T12:00:00-05:00'))
})
afterEach(() => vi.useRealTimers())

const shuls = withEventsFieldOn(makeCategory({ id: 'synagogue', label: 'Synagogue' }), true)!
const judah = makeListing({
  id: 'judah',
  name: 'Judah Touro',
  category: 'synagogue',
  events: [{ id: 'party', name: 'Chanukah party', date: '2026-12-09', start: '19:30', end: '21:00', where: 'Social hall', forWhom: 'Families', link: 'https://judah.org/party', note: 'Bring a menorah.', source: 'its newsletter', read: '2026-12-03' }],
})
const open = (param: string | null, itemId = 'judah') =>
  renderWithProviders(
    <TappedEventContext.Provider value={parseTappedEvent(param, itemId)}>
      <ListingView item={judah} category={shuls} color="#2657bf" path="/philly/synagogue/judah" foot={null} />
    </TappedEventContext.Provider>,
    { content: { categories: [shuls] } },
  )

describe('the event you tapped', () => {
  it('opens the place on that event, every part of it', () => {
    open('party')
    const box = screen.getByTestId('tapped-event')
    expect(box.textContent).toContain('Chanukah party')
    expect(box.textContent).toContain('Wed, Dec 9 · 7:30 PM–9 PM')
    expect(box.textContent).toContain('Social hall · For Families')
    expect(box.textContent).toContain('Bring a menorah.')
    expect(box.textContent).toContain('From its newsletter · Dec 3')
    expect(within(box).getByRole('link', { name: 'Open its page' }).getAttribute('href')).toBe('https://judah.org/party')
  })

  it('shows nothing for an event the place hasn’t got, or another place’s', () => {
    open('nope')
    expect(screen.queryByTestId('tapped-event')).toBeNull()
    cleanup()
    open('party', 'mekor')
    expect(screen.queryByTestId('tapped-event')).toBeNull()
  })
})
