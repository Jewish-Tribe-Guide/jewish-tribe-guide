// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, screen, within } from '@testing-library/react'
import { renderWithProviders } from '@/test/renderWithProviders'
import { mockRouter } from '@/test/nextNavigationMock'
import type { EventPlace } from '@/lib/eventsPage'
import EventsScreen from './EventsScreen'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community/events',
  useSearchParams: () => new URLSearchParams(),
}))

// The Events page (board E1b) at Saturday night Dec 5, 2026 in New York.
const places: EventPlace[] = [
  {
    id: 'judah',
    name: 'Judah Touro',
    category: 'synagogue',
    slug: 'judah-touro-judah',
    events: [
      { id: 'party', name: 'Chanukah party', date: '2026-12-09', start: '19:30', end: '21:00', forWhom: 'Families', source: 'its newsletter', read: '2026-12-03' },
      { id: 'gone', name: 'Last week’s shiur', date: '2026-11-28', start: '20:00' },
    ],
  },
  { id: 'mekor', name: 'Mekor', category: 'synagogue', slug: 'mekor-mekor', events: [{ id: 'melave', name: 'Melave malka', date: '2026-12-05', start: '20:30', where: 'Social hall' }] },
]

function show(at: string | null = null, list: EventPlace[] | null = places) {
  renderWithProviders(<EventsScreen places={list} at={at} />, { community: { timezone: 'America/New_York' } })
  // useNow reads the clock when the tab is focused.
  act(() => {
    window.dispatchEvent(new Event('focus'))
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-05T19:00:00-05:00'))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('the Events page', () => {
  it('lists the coming events by day, past ones left off', () => {
    show()
    const days = screen.getAllByTestId('events-day')
    expect(days.map((d) => within(d).getByRole('heading').textContent)).toEqual(['Today · Dec 5', 'Wednesday · Dec 9'])
    expect(screen.queryByText('Last week’s shiur')).toBeNull()
    expect(screen.getByTestId('events-count').textContent).toBe('2 coming up')
  })

  it('gives each row its time, place, who it’s for and where we read it', () => {
    show()
    const party = screen.getAllByTestId('event-row')[1]
    expect(party.textContent).toContain('7:30 PM')
    expect(party.textContent).toContain('to 9 PM')
    expect(party.textContent).toContain('Judah Touro · For Families')
    expect(party.textContent).toContain('From its newsletter · Dec 3')
  })

  it('opens the place with the event on top', () => {
    show()
    const link = within(screen.getAllByTestId('event-row')[1]).getByRole('link')
    expect(link.getAttribute('href')).toBe('/test-community/synagogue/judah-touro-judah?event=party')
  })

  it('shows one place’s events when `at` names it, as a tag that clears it', () => {
    show('judah')
    expect(screen.getAllByTestId('event-row')).toHaveLength(1)
    const tag = screen.getByTestId('events-place-tag')
    expect(tag.textContent).toContain('At Judah Touro')
    expect(tag.getAttribute('href')).toBe('/test-community/events')
  })

  it('says so when nothing is coming up, and when the list failed', () => {
    show(null, [places[0]].map((p) => ({ ...p, events: [p.events[1]] })))
    expect(screen.getByText('No events coming up.')).toBeTruthy()
    cleanup()
    show(null, null)
    expect(screen.getByText(/couldn’t be loaded/)).toBeTruthy()
  })
})
