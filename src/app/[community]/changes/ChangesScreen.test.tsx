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
  // The user, Dec 12 (board whatsapp-plain, 5: "definitely good"): a chat
  // list, as WhatsApp's. No day headings and no count; each row its name,
  // when at the right (the time today, Yesterday, the weekday within the
  // week, then the date), and what changed in grey under it.
  it('a chat list: no day headings, the name, and when at the right', () => {
    show([
      row('2026-10-02T14:00:00Z', { listing: { id: '22222222-bbbb', name: 'Ben & Jerry’s', category: 'restaurant', status: 'approved' } }),
      row('2026-10-01T22:00:00Z'),
      row('2026-09-28T16:00:00Z', { kind: 'item_added', item: 'Pretzel Buns' }),
      row('2026-09-20T19:00:00Z', { kind: 'listing_added', listing: { id: '33333333-cccc', name: 'Charlie was a sinner.', category: 'restaurant', status: 'approved' } }),
      row('2026-10-02T15:00:00Z', { kind: 'listing_confirmed', source: 'visitor' }),
    ])
    expect(screen.queryAllByTestId('changes-day')).toHaveLength(0)
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument()
    const rows = screen.getAllByTestId('change')
    expect(rows.map((r) => within(r).getByTestId('change-name').textContent)).toEqual(['Ben & Jerry’s', 'ALDI', 'ALDI', 'Charlie was a sinner.'])
    expect(rows.map((r) => within(r).getByTestId('change-when').textContent)).toEqual(['10 AM', 'Yesterday', 'Monday', 'Sep 20'])
    expect(rows.map((r) => within(r).getByTestId('change-line').textContent)).toEqual(['Updated', 'Updated', 'Pretzel Buns added', 'New to the guide'])
    expect(within(rows[0]).getByRole('link')).toHaveAttribute('href', expect.stringContaining('/test-community/'))
  })

  // Each night is a row among the changes at the time it ran (the user,
  // Nov 17), opening what it validated; a night older than 30 days isn't.
  it('each night a row among the changes, by time, opening that night', () => {
    show(
      [row('2026-10-01T22:00:00Z'), row('2026-10-01T03:00:00Z')],
      [
        { key: '2026-10-02', at: '2026-10-02T05:00:00Z', google: 132, own: 119 },
        { key: '2026-10-01', at: '2026-10-01T05:00:00Z', google: 131, own: 0 },
        { key: '2026-08-01', at: '2026-08-01T05:00:00Z', google: 9, own: 9 },
      ],
    )
    expect(screen.getAllByRole('listitem').map((li) => li.getAttribute('data-testid'))).toEqual(['validated-night', 'change', 'validated-night', 'change'])
    const [today, yesterday] = screen.getAllByTestId('validated-night')
    expect(within(today).getByTestId('change-name')).toHaveTextContent('Validated')
    expect(within(today).getByTestId('change-when')).toHaveTextContent('1 AM')
    expect(within(today).getByTestId('change-line')).toHaveTextContent('132 against Google · 119 against their own websites')
    expect(within(today).getByRole('link')).toHaveAttribute('href', '/test-community/changes/validated/2026-10-02')
    expect(within(yesterday).getByTestId('change-line')).toHaveTextContent(/^131 against Google$/)
    expect(within(yesterday).getByTestId('change-when')).toHaveTextContent('Yesterday')
  })

  // Board W9 C (the user, Nov 15), round since Dec 12: each row is about one
  // place, so its own picture, whole on white (most are logos). A place
  // with no picture keeps its category's icon.
  it('each place’s own picture, whole on a round white tile; the category’s icon where it has none', () => {
    show([
      row('2026-10-01T22:00:00Z', { listing: { id: '22222222-bbbb', name: 'Ben & Jerry’s', category: 'restaurant', status: 'approved', photo: 'https://example.supabase.co/storage/v1/object/public/site-assets/listing-photo/bj.jpeg' } }),
      row('2026-10-01T16:00:00Z'),
    ])
    const [withPhoto, without] = screen.getAllByTestId('change')
    const tile = withPhoto!.querySelector('[data-whole-picture]')
    expect(tile).not.toBeNull()
    expect(tile).toHaveClass('rounded-full')
    expect(decodeURIComponent(tile!.querySelector('img')!.getAttribute('src')!)).toContain('listing-photo/bj')
    expect(tile!.querySelector('img')).toHaveClass('object-contain')
    expect(without!.querySelector('[data-whole-picture]')).toBeNull()
    expect(without!.querySelector('img')).toBeNull()
  })

  // Board whatsapp-plain, 5: the count line goes. The Tell us card stays
  // beside the list on a computer.
  it('no count line; the Tell us card beside the list', () => {
    show([row('2026-10-01T22:00:00Z'), row('2026-09-15T16:00:00Z'), row('2026-09-10T16:00:00Z')])
    expect(screen.queryByText(/changes in the last 30 days/)).not.toBeInTheDocument()
    expect(within(screen.getByTestId('changes-suggest')).getByRole('button', { name: 'Tell us' })).toBeInTheDocument()
    expect(screen.getByTestId('changes-box').querySelectorAll('[data-testid=change]')).toHaveLength(3)
  })

  // The user, Dec 12: in dark mode the phone's list was a grey box on the
  // black page. On a phone the list is the page, as WhatsApp's; only the
  // computer's column puts it in a box.
  it('on a phone the list has no colour of its own', () => {
    show([row('2026-10-01T22:00:00Z')])
    const classes = screen.getByTestId('changes-box').className.split(/\s+/)
    expect(classes.filter((c) => c.startsWith('bg-'))).toEqual([])
    expect(classes).toContain('desktop:bg-white')
  })

  // The user, Nov 23: "pretty wordy". A short fact keeps its value; a
  // field changed in several places or at length is only named.
  it('under each edit, what it changed on one line: short facts in full, the rest named, and N more', () => {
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
    expect(screen.getByTestId('change-line')).toHaveTextContent(/^Phone \(215\) 917-0209 · Hours updated · and 2 more$/)
    act(() => screen.getByRole('button', { name: 'and 2 more' }).click())
    expect(screen.getByTestId('change-line')).toHaveTextContent(/^Phone \(215\) 917-0209 · Hours updated · What isn’t kosher\? updated · New photo$/)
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
    expect(screen.getByTestId('change-line')).toHaveTextContent(/^Usual times updated · Times for Nov 22 – Nov 28 posted$/)
  })

  it('a place taken out of the guide says so, and has no link (its page is gone)', () => {
    show([row('2026-10-01T22:00:00Z', { kind: 'listing_removed', listing: { id: '44444444-dddd', name: 'Closed Deli', category: 'grocery', status: 'archived' } })])
    const change = screen.getByTestId('change')
    expect(within(change).getByTestId('change-name')).toHaveTextContent('Closed Deli')
    expect(within(change).getByTestId('change-line')).toHaveTextContent('Taken out of the guide')
    expect(within(change).queryByRole('link')).not.toBeInTheDocument()
  })

  // The user, Dec 14: the list ends by saying it's the last 30 days, where
  // someone asking "is that all?" has scrolled to. Not twice when the top
  // already says it.
  it('the list ends with “That’s the last 30 days.”, after the last row', () => {
    show([row('2026-10-01T22:00:00Z'), row('2026-09-15T16:00:00Z')])
    const end = screen.getByTestId('changes-window')
    expect(end).toHaveTextContent('That’s the last 30 days.')
    const box = screen.getByTestId('changes-box')
    expect(box.compareDocumentPosition(end) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(box.contains(end)).toBe(false)
    cleanup()
    show([row('2026-08-01T22:00:00Z')], [{ key: '2026-10-02', at: '2026-10-02T05:00:00Z', google: 3, own: 0 }])
    expect(screen.getByText('Nothing’s changed in the last 30 days.')).toBeInTheDocument()
    expect(screen.queryByTestId('changes-window')).not.toBeInTheDocument()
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
    expect(screen.getAllByRole('listitem').map((li) => li.getAttribute('data-testid'))).toEqual(['new-events-day', 'change', 'change'])
    const events = screen.getByTestId('new-events-day')
    expect(within(events).getByTestId('change-name')).toHaveTextContent('2 new events')
    expect(within(events).getByTestId('change-when')).toHaveTextContent('12 PM')
    expect(within(events).getByTestId('change-line')).toHaveTextContent('Events')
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

