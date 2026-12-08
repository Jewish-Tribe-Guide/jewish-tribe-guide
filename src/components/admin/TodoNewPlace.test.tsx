// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { EnrichedSubmission } from '@/types'
import type { CategoryConfig } from '@/lib/categories'
import { EVENTS_PAGE_FIELDS } from '@/lib/eventsPage'
import { renderWithProviders } from '@/test/renderWithProviders'
import { mockRouter } from '@/test/nextNavigationMock'
import TodoNewPlace from './TodoNewPlace'

// A new event that may be one already listed, or one already waiting in To
// do from another source (Dec 7), asks the admin which: "Same event" leaves
// it, saying which it was.

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community',
  useSearchParams: () => new URLSearchParams(),
}))

beforeEach(() => {
  window.history.replaceState(null, '', '/philly/admin/todo?item=s1')
})
afterEach(() => cleanup())

const events = { id: 'events', label: 'Events', hasAddress: true, detailFields: EVENTS_PAGE_FIELDS, capabilities: { add: true } } as unknown as CategoryConfig
const when = { date: '2026-12-09', start: '18:00' }
const filed = (extra: Record<string, unknown>) =>
  ({
    id: 's1',
    target_type: 'listing',
    target_id: null,
    operation: 'create',
    status: 'pending',
    created_at: '2026-12-06T03:00:00Z',
    categoryLabel: 'Events',
    payload: { category: 'events', name: 'Chanukah party', address: '', phone: '', details: { when }, event: { source: 'https://bzbi.org/events', title: 'Chanukah party', when }, ...extra },
  }) as unknown as EnrichedSubmission

const show = (s: EnrichedSubmission, onModerate = vi.fn()) => {
  renderWithProviders(
    <TodoNewPlace submission={s} category={events} name="Chanukah party" position={{ at: 1, total: 1, back: () => {} }} switches={null} token="t" onModerate={onModerate} onUpdated={() => {}} onEditing={() => {}} />,
  )
  return onModerate
}

describe('a new event that may be a duplicate', () => {
  it('asks "Already listed?" and leaves it as already listed', async () => {
    const onModerate = show(filed({ alreadyListed: { id: 'r9', name: 'Latke Night', date: '2026-12-09' } }))
    expect(screen.getByTestId('already-listed').textContent).toContain('Already listed?')
    await userEvent.click(screen.getByRole('button', { name: 'Same event' }))
    expect(onModerate).toHaveBeenCalledWith('s1', 'rejected', 'Already listed')
  })

  it('asks "Waiting already?" for one like it waiting here, and leaves it as already waiting', async () => {
    const onModerate = show(filed({ alsoWaiting: { name: 'Latke Night', date: '2026-12-09' } }))
    const box = screen.getByTestId('already-listed')
    expect(box.textContent).toContain('Waiting already?')
    expect(box.textContent).toContain('Latke Night')
    await userEvent.click(screen.getByRole('button', { name: 'Same event' }))
    expect(onModerate).toHaveBeenCalledWith('s1', 'rejected', 'Already waiting')
  })

  it('asks nothing for an event like none other', () => {
    show(filed({}))
    expect(screen.queryByTestId('already-listed')).toBeNull()
  })
})

describe('a new event with its own page (E2)', () => {
  it('says where Event page goes', () => {
    show(filed({ details: { when, link: 'https://bzbi.org/event/chanukah-party/' } }))
    expect(screen.getByTestId('event-page-line').textContent).toBe('Event page goes to bzbi.org/event/chanukah-party')
  })
  it('says nothing when the calendar gave none', () => {
    show(filed({}))
    expect(screen.queryByTestId('event-page-line')).toBeNull()
  })
})
