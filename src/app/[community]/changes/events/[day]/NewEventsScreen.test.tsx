// @vitest-environment jsdom
import { ScreenHeaderProvider, useScreenHeader } from '@/lib/headerVisibility'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, screen, within } from '@testing-library/react'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory } from '@/test/providerFixtures'
import { mockRouter } from '@/test/nextNavigationMock'
import { ChangesProvider } from '@/lib/changesContext'
import type { ChangeLogRow } from '@/lib/whatChanged'
import NewEventsScreen from './NewEventsScreen'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community/changes/events/2026-10-02',
  useSearchParams: () => new URLSearchParams(),
}))

// Friday Oct 2, 2026, 1:30 PM in New York.
const categories = [
  makeCategory({ id: 'grocery', label: 'Grocery' }),
  makeCategory({ id: 'events', label: 'Events', detailFields: [{ key: 'when', label: 'When', type: 'when' }] }),
]
let id = 1
const row = (createdAt: string, name: string, category = 'events', kind: ChangeLogRow['kind'] = 'listing_added'): ChangeLogRow => ({
  id: id++,
  createdAt,
  kind,
  source: 'submission',
  item: null,
  submissionId: null,
  hidden: false,
  listing: { id: `id-${name}`, name, category, status: 'approved' },
})

function HeaderTitle() {
  const h = useScreenHeader()
  return <p data-testid="header-state">{h ? `${h.title}${h.onBack ? ' ‹' : ''}` : 'none'}</p>
}

function show(rows: ChangeLogRow[], day = '2026-10-02') {
  renderWithProviders(
    <ScreenHeaderProvider>
      <ChangesProvider rows={rows}>
        <NewEventsScreen day={day} failed={false} />
        <HeaderTitle />
      </ChangesProvider>
    </ScreenHeaderProvider>,
    { content: { categories }, community: { timezone: 'America/New_York' } },
  )
  act(() => {
    window.dispatchEvent(new Event('focus'))
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-02T13:30:00-04:00'))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

// The user, Dec 8: the day's one row in What changed opens the events it
// stands for, each opening its listing.
describe('a day of new events', () => {
  it('lists that day’s added events, newest first, each a link, with Back to What changed', () => {
    show([
      row('2026-10-02T16:00:00Z', 'Lecture'),
      row('2026-10-02T14:00:00Z', 'Concert'),
      row('2026-10-02T15:00:00Z', 'ALDI', 'grocery'),
      row('2026-10-02T13:00:00Z', 'Kiddush', 'events', 'listing_edited'),
      row('2026-10-01T16:00:00Z', 'Purim party'),
    ])
    const page = screen.getByTestId('new-events-page')
    expect(screen.getByTestId('header-state')).toHaveTextContent(/^New events today ‹$/)
    expect(screen.getByTestId('new-events-count')).toHaveTextContent('2 events added')
    const items = within(page).getAllByTestId('change')
    expect(items.map((li) => li.textContent)).toEqual([expect.stringContaining('Lecture'), expect.stringContaining('Concert')])
    expect(within(items[0]).getByRole('link')).toHaveAttribute('href', expect.stringMatching(/^\/test-community\/events\/lecture-/))
    expect(screen.queryByText('ALDI')).not.toBeInTheDocument()
    expect(screen.queryByText('Kiddush')).not.toBeInTheDocument()
  })

  it('a day with none says so', () => {
    show([row('2026-10-01T16:00:00Z', 'Purim party')], '2026-09-01')
    expect(screen.getByText('No events were added that day.')).toBeInTheDocument()
    expect(screen.queryByTestId('change')).not.toBeInTheDocument()
  })
})
