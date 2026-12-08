// @vitest-environment jsdom
import { ScreenHeaderProvider, useScreenHeader } from '@/lib/headerVisibility'
import { SITE_SETTINGS_DEFAULTS } from '@/lib/siteSettings'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, screen, within } from '@testing-library/react'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory } from '@/test/providerFixtures'
import { mockRouter } from '@/test/nextNavigationMock'
import { ChangesProvider } from '@/lib/changesContext'
import type { ChangeLogRow } from '@/lib/whatChanged'
import ChangesScreen from './ChangesScreen'
import type { NightRow } from '@/lib/validatedNights'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community/changes',
  useSearchParams: () => new URLSearchParams(),
}))

// The What changed page at Friday Oct 2, 2026, 1:30 PM in New York (the test
// community's time zone), from the log as the server hands it over.
const categories = [
  makeCategory({ id: 'grocery', label: 'Grocery', detailFields: [{ key: 'hours', label: 'Hours', type: 'hours' }] }),
  makeCategory({ id: 'restaurant', label: 'Food' }),
  makeCategory({ id: 'synagogue', label: 'Synagogues', detailFields: [{ key: 'minyanim', label: 'Davening Times (Minyanim)', type: 'minyanim' }] }),
  makeCategory({ id: 'events', label: 'Events', detailFields: [{ key: 'when', label: 'When', type: 'when' }] }),
]
let id = 1
const row = (createdAt: string, over: Partial<ChangeLogRow> = {}): ChangeLogRow => ({
  id: id++,
  createdAt,
  kind: 'listing_edited',
  source: 'submission',
  item: null,
  submissionId: null,
  hidden: false,
  listing: { id: '11111111-aaaa', name: 'ALDI', category: 'grocery', status: 'approved' },
  ...over,
})

function show(rows: ChangeLogRow[] | null, nights: NightRow[] = []) {
  renderWithProviders(
    <ChangesProvider rows={rows}>
      <ChangesScreen failed={rows === null} nights={nights} />
    </ChangesProvider>,
    { content: { categories }, community: { timezone: 'America/New_York' } },
  )
  // useNow reads the clock when the tab is focused.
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

describe('the What changed page', () => {
  // The user, Nov 17 (board W1): each night is a quiet row in the
  // timeline, under its day at the time it ran, not pinned at the top, and
  // opens what it validated. A night older than the page's 30 days isn't.
  it('each night a row under its day, at its time, among the changes, opening that night', () => {
    show(
      [row('2026-10-01T22:00:00Z'), row('2026-10-01T03:00:00Z')],
      [
        { key: '2026-10-02', at: '2026-10-02T05:00:00Z', google: 132, own: 119 },
        { key: '2026-10-01', at: '2026-10-01T05:00:00Z', google: 131, own: 0 },
        { key: '2026-08-01', at: '2026-08-01T05:00:00Z', google: 9, own: 9 },
      ],
    )
    const days = screen.getAllByTestId('changes-day')
    expect(days.map((d) => d.querySelector('h2')!.textContent)).toEqual(['Today', 'Yesterday', 'Wednesday, Sep 30'])
    expect(within(days[0]).getByTestId('validated-night')).toHaveTextContent('Validated · 132 against Google · 119 against their own websites · 1 AM')
    expect(within(days[0]).getByRole('link')).toHaveAttribute('href', '/test-community/changes/validated/2026-10-02')
    // Yesterday: the 6 PM change, then the 1 AM night, by time.
    expect(within(days[1]).getAllByRole('listitem').map((li) => li.getAttribute('data-testid'))).toEqual(['change', 'validated-night'])
    expect(within(days[1]).getByTestId('validated-night')).toHaveTextContent('Validated · 131 against Google · 1 AM')
    expect(screen.getAllByTestId('validated-night')).toHaveLength(2)
  })

  // Board W9 C (the user, Nov 15): each row is about one place, so its own
  // picture, whole on a white tile (most are logos, which filling a square
  // cuts). A place with no picture keeps its category's icon.
  it('each place’s own picture, whole on a white tile; the category’s icon where it has none', () => {
    show([
      row('2026-10-01T22:00:00Z', { listing: { id: '22222222-bbbb', name: 'Ben & Jerry’s', category: 'restaurant', status: 'approved', photo: 'https://example.supabase.co/storage/v1/object/public/site-assets/listing-photo/bj.jpeg' } }),
      row('2026-10-01T16:00:00Z'),
    ])
    const [withPhoto, without] = screen.getAllByTestId('change')
    const tile = withPhoto!.querySelector('[data-whole-picture]')
    expect(tile).not.toBeNull()
    expect(tile).toHaveClass('rounded-xl')
    expect(decodeURIComponent(tile!.querySelector('img')!.getAttribute('src')!)).toContain('listing-photo/bj')
    expect(tile!.querySelector('img')).toHaveClass('object-contain')
    expect(without!.querySelector('[data-whole-picture]')).toBeNull()
    expect(without!.querySelector('img')).toBeNull()
  })

  it('by day in the community’s time, newest first, each line opening its listing', () => {
    show([
      row('2026-10-01T22:00:00Z', { listing: { id: '22222222-bbbb', name: 'Ben & Jerry’s', category: 'restaurant', status: 'approved' } }),
      row('2026-10-01T16:00:00Z', { kind: 'item_added', item: 'Pretzel Buns' }),
      row('2026-09-30T19:00:00Z', { kind: 'listing_added', listing: { id: '33333333-cccc', name: 'Charlie was a sinner.', category: 'restaurant', status: 'approved' } }),
      row('2026-10-02T14:00:00Z', { kind: 'listing_confirmed', source: 'visitor' }),
    ])
    const days = screen.getAllByTestId('changes-day')
    expect(days.map((d) => d.querySelector('h2')?.textContent)).toEqual(['Yesterday', 'Wednesday, Sep 30'])
    expect(within(days[0]).getAllByTestId('change').map((c) => c.textContent)).toEqual(['Ben & Jerry’s updatedFood · 6 PM', 'Pretzel Buns added at ALDIGrocery · 12 PM'])
    expect(within(days[1]).getByRole('link')).toHaveTextContent('New: Charlie was a sinner.')
  })

  // Board W11 (the user, Nov 15): the count is of the 30 days the page lists,
  // not the last 7, on the photo on a computer and under the title on a
  // phone; no paragraph explaining it; the Tell us card beside the days.
  it('counts the 30 days it lists, on the photo and under the phone’s title, with the Tell us card beside', () => {
    show([row('2026-10-01T22:00:00Z'), row('2026-09-15T16:00:00Z'), row('2026-09-10T16:00:00Z')])
    expect(screen.getByTestId('category-hero-count')).toHaveTextContent('3 changes in the last 30 days')
    expect(screen.getByTestId('changes-count')).toHaveTextContent('3 changes in the last 30 days')
    expect(screen.queryByText(/places added, edited or taken out/)).not.toBeInTheDocument()
    expect(within(screen.getByTestId('changes-suggest')).getByRole('button', { name: 'Tell us' })).toBeInTheDocument()
    expect(screen.getByTestId('changes-box').querySelectorAll('[data-testid=changes-day]')).toHaveLength(3)
  })

  // The user, Nov 23: "pretty wordy". A short fact keeps its value; a
  // field changed in several places or at length is only named.
  it('under each edit, a line for each thing it changed: short facts in full, the rest named', () => {
    const note = 'Alcoholic beverages are NOT under supervision; list of approved alcoholic beverages available at restaurant upon request.'
    show([
      row('2026-10-01T22:00:00Z', {
        changes: [
          { key: 'phone', label: 'Phone', value: '(215) 917-0209' },
          { key: 'hours', label: 'Hours', value: 'Sunday 11 AM – 10 PM' },
          { key: 'hours', label: 'Hours', value: 'Monday 11 AM – 8 PM' },
          { key: 'kosherNote', label: 'What isn’t kosher?', value: note },
          { key: 'photo', label: '', value: 'New photo', quiet: true },
        ],
      }),
    ])
    const lines = [...screen.getByTestId('change-parts').children].map((c) => c.textContent)
    expect(lines).toEqual(['Phone (215) 917-0209', 'Hours updated', 'What isn’t kosher? updated', 'New photo'])
    expect(screen.queryByRole('button', { name: /more/ })).not.toBeInTheDocument()
  })

  // As live saved them on Nov 23: Sons of Israel's usual times a minyan a
  // line, and Lower Merion's every week, with only one of them new.
  it('a shul’s times saved before: one line for its usual times, one for the week posted', () => {
    const shul = { id: '55555555-eeee', name: 'Sons of Israel', category: 'synagogue', status: 'approved' }
    show([
      row('2026-10-01T22:00:00Z', {
        listing: shul,
        changes: [
          { key: 'minyanim', label: '', value: 'Shabbos Shacharis 8:30 AM' },
          { key: 'minyanim', label: 'New:', value: 'Shabbos Shacharis 9 AM · Main sanctuary minyan' },
          { key: 'minyanim', label: 'No longer listed:', value: 'Kabbalas Shabbos 7 PM · Summer only' },
          { key: 'minyanim_schedules', label: '', value: 'Times for Oct 22 – Oct 24 times' },
          { key: 'minyanim_schedules', label: 'New:', value: 'Times for Nov 22 – Nov 28 times' },
          { key: 'minyanim_schedules', label: 'New:', value: 'Times for Nov 22 – Nov 28 times' },
        ],
      }),
    ])
    const lines = [...screen.getByTestId('change-parts').children].map((c) => c.textContent)
    expect(lines).toEqual(['Usual times updated', 'Times for Nov 22 – Nov 28 posted'])
  })

  it('a place taken out of the guide says so, and has no link (its page is gone)', () => {
    show([row('2026-10-01T22:00:00Z', { kind: 'listing_removed', listing: { id: '44444444-dddd', name: 'Closed Deli', category: 'grocery', status: 'archived' } })])
    const change = screen.getByTestId('change')
    expect(change).toHaveTextContent('Closed Deli taken out of the guide')
    expect(within(change).queryByRole('link')).not.toBeInTheDocument()
  })

  it('nothing in 30 days says so; a failed read says that, not “nothing changed”', () => {
    show([row('2026-08-01T22:00:00Z')])
    expect(screen.getByText('Nothing’s changed in the last 30 days.')).toBeInTheDocument()
    cleanup()
    show(null)
    expect(screen.getByText(/couldn’t be loaded/)).toBeInTheDocument()
    expect(screen.queryByText(/Nothing’s changed/)).not.toBeInTheDocument()
  })
})

// The user, Dec 8: a day's new events are one row ("start with daily row and
// we can change if people don't like it"), at its latest approval, opening
// that day's list. An event's edit is a row of its own, as any edit is.
describe('the What changed page — new events', () => {
  const event = (createdAt: string, name: string, kind: ChangeLogRow['kind'] = 'listing_added') =>
    row(createdAt, { kind, listing: { id: `id-${name}`, name, category: 'events', status: 'approved' } })

  it('a day’s added events are one row, at the latest, opening the day', () => {
    show([
      event('2026-10-02T16:00:00Z', 'Lecture'),
      event('2026-10-02T14:00:00Z', 'Concert'),
      row('2026-10-02T15:00:00Z'),
      event('2026-10-02T13:00:00Z', 'Kiddush', 'listing_edited'),
    ])
    const [today] = screen.getAllByTestId('changes-day')
    expect(within(today).getAllByRole('listitem').map((li) => li.getAttribute('data-testid'))).toEqual(['new-events-day', 'change', 'change'])
    const events = within(today).getByTestId('new-events-day')
    expect(events).toHaveTextContent('2 new events · 12 PM')
    expect(within(events).getByRole('link')).toHaveAttribute('href', '/test-community/changes/events/2026-10-02')
    expect(screen.queryByText('Lecture')).not.toBeInTheDocument()
    expect(screen.queryByText('Concert')).not.toBeInTheDocument()
    expect(screen.getByText('Kiddush')).toBeInTheDocument()
  })
})

// The user, Nov 16: a tab's page names itself in the phone header, in the
// tab bar's own word for it, and the page starts with its content.
describe('ChangesScreen — the header', () => {
  function HeaderTitle() {
    const h = useScreenHeader()
    return <p data-testid="header-state">{h ? `${h.title}${h.onBack ? ' ‹' : ''}` : 'none'}</p>
  }
  it('names the tab as the bar does, with no Back; the page’s own title is for a screen reader', () => {
    renderWithProviders(
      <ScreenHeaderProvider>
        <ChangesProvider rows={[]}>
          <ChangesScreen failed={false} />
          <HeaderTitle />
        </ChangesProvider>
      </ScreenHeaderProvider>,
      { content: { categories, settings: { ...SITE_SETTINGS_DEFAULTS, mobileTabs: [{ id: 'changes', label: 'Activity', target: 'changes' }] } }, community: { timezone: 'America/New_York' } },
    )
    expect(screen.getByTestId('header-state')).toHaveTextContent(/^Activity$/)
    // The phone's (the computer's is on the photo).
    expect(screen.getAllByRole('heading', { level: 1, name: 'What changed' }).some((h) => h.classList.contains('sr-only'))).toBe(true)
  })
})

