// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import { mockRouter } from '@/test/nextNavigationMock'
import type { CategoryField } from '@/lib/categories'
import type { MinyanSchedule } from '@/lib/useMinyanSchedule'
import type { ZmanimData } from '@/types'
import SearchScreen from './SearchScreen'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community',
  useSearchParams: () => new URLSearchParams(),
}))

// Search's Right now, before anything is typed, on a weekday night once
// today's minyanim are over: one row for tomorrow's first tefillah, as
// home's card has it, not a "Tomorrow" heading over a list (board M5, C;
// the user, Dec 14: "I agree with the right now idea").
const NY = 'America/New_York'
const hours: CategoryField = { key: 'hours', label: 'Hours', type: 'hours', filterable: true }
const shuls = makeCategory({ id: 'synagogue', label: 'Synagogue', pluralLabel: 'Synagogues', detailFields: [{ key: 'minyanim', label: 'Minyanim', type: 'minyanim' }] })
const food = makeCategory({ id: 'restaurant', label: 'Food', pluralLabel: 'Food', detailFields: [hours] })
const categories = [shuls, food]
const listings = [
  makeListing({ id: 'mekor', name: 'Mekor Habracha', category: 'synagogue' }),
  makeListing({ id: 'kesher', name: 'Kesher Israel', category: 'synagogue' }),
]
const zmanim = { dayOfWeek: 2, isFriday: false, isShabbos: false, dailyZmanim: [], shabbos: { candleLighting: { iso: '2026-10-16T18:01:00-04:00' }, havdalah: { iso: '2026-10-17T18:59:00-04:00' } } } as unknown as ZmanimData
const tue = { date: '2026-10-13', weekday: 'tue', yomTov: false, cholHamoed: false, festival: null, name: null } as const
const wed = { ...tue, date: '2026-10-14', weekday: 'wed' } as const

function scheduleAt(nyIso: string): MinyanSchedule {
  const [h, m] = nyIso.slice(11, 16).split(':').map(Number)
  return {
    now: Date.parse(nyIso),
    nowMinutes: h * 60 + m,
    linkCategoryId: 'synagogue',
    shuls: [
      { id: 'mekor', name: 'Mekor Habracha', minyanim: [{ id: 'm1', tefillah: 'shacharis', days: ['tue', 'wed'], time: '7:00am' }, { id: 'm2', tefillah: 'mincha', days: ['tue', 'wed'], time: '1:45pm' }] },
      { id: 'kesher', name: 'Kesher Israel', minyanim: [{ id: 'k1', tefillah: 'shacharis', days: ['tue', 'wed'], time: '6:45am' }] },
    ],
    week: [tue, wed],
    today: tue,
    tomorrow: wed,
    todayDayKeys: ['tue'],
    tomorrowDayKeys: ['wed'],
    tomorrowKey: 'wed',
    anchors: {},
    season: null,
    posting: {},
  } as unknown as MinyanSchedule
}

function show(nyIso: string) {
  vi.setSystemTime(new Date(nyIso))
  renderWithProviders(
    <SearchScreen
      query=""
      onQueryChange={() => {}}
      onSubmit={() => {}}
      onClose={() => {}}
      placeholder="Ask"
      listings={listings}
      categories={categories}
      schedule={scheduleAt(nyIso)}
      zmanim={zmanim}
      zmanimLoading={false}
      timezone={NY}
      coords={null}
      center={{ lat: 39.95, lng: -75.16 }}
      choice={['synagogue']}
      beforeCandleItems={[]}
      onOpenListing={() => {}}
      rows={null}
      lines={null}
      nothing={null}
      announcer={null}
    />,
  )
}

describe('search’s Right now: minyanim', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }))
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('at night, one row: tomorrow’s first tefillah, how many, the first time; it opens tomorrow', () => {
    show('2026-10-13T22:30:00-04:00')
    const rightNow = screen.getByTestId('search-screen-right-now')
    const row = within(rightNow).getByTestId('search-screen-minyan-tomorrow')
    expect(row).toHaveTextContent(/^Shacharis2 tomorrow · first 6:45 AM$/)
    expect(row).toHaveAttribute('href', '/test-community/synagogue?davening=1&day=wed')
    // No heading over tomorrow's minyanim, and none of them as rows.
    expect(within(rightNow).queryByText(/^Tomorrow/)).not.toBeInTheDocument()
    expect(within(rightNow).queryByText('Kesher Israel')).not.toBeInTheDocument()
  })

  it('in the day, today’s minyanim left, as rows', () => {
    show('2026-10-13T12:00:00-04:00')
    const rightNow = screen.getByTestId('search-screen-right-now')
    expect(within(rightNow).queryByTestId('search-screen-minyan-tomorrow')).not.toBeInTheDocument()
    expect(within(rightNow).getByText('Mekor Habracha')).toBeInTheDocument()
  })
})
