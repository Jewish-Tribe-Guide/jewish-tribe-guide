// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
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

// Search's Right now, before anything is typed: today's minyanim left, as
// rows; once they're over, none. Not tomorrow's, and no row that changes
// shape at night (the user, Dec 15: "it loses our simplicity that a row
// changes shape at a certain time"). Home's Right now says tomorrow's.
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

  it('at night, once today’s are over: no minyanim, not tomorrow’s', () => {
    show('2026-10-13T22:30:00-04:00')
    const rightNow = screen.queryByTestId('search-screen-right-now')
    if (!rightNow) return
    expect(within(rightNow).queryByTestId('search-screen-minyanim')).not.toBeInTheDocument()
    expect(rightNow).not.toHaveTextContent(/tomorrow|Shacharis|Kesher Israel|Mekor Habracha/i)
  })

  it('in the day, today’s minyanim left, as rows', () => {
    show('2026-10-13T12:00:00-04:00')
    const rightNow = screen.getByTestId('search-screen-right-now')
    expect(within(rightNow).getByText('Mekor Habracha')).toBeInTheDocument()
  })
})

// As an iPhone app's search: dragging the rows lets go of the box, so the
// keyboard goes down (the user, Dec 15). A tap, or a wobble under a tap,
// doesn't. The map's search is this same screen.
describe('dragging the rows', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }))
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  function drag(dy: number) {
    show('2026-10-13T12:00:00-04:00')
    const box = within(screen.getByTestId('search-screen-box')).getByRole('textbox')
    box.focus()
    expect(box).toHaveFocus()
    const body = screen.getByTestId('search-screen-body')
    fireEvent.touchStart(body, { touches: [{ clientX: 100, clientY: 400 }] })
    fireEvent.touchMove(body, { touches: [{ clientX: 100, clientY: 400 + dy }] })
    return box
  }

  it('a drag lets go of the box; its words stay', () => {
    expect(drag(-40)).not.toHaveFocus()
    expect(screen.getByTestId('search-screen')).toHaveFocus()
    expect(screen.getByTestId('search-screen')).toBeInTheDocument()
  })

  it('a tap’s small wobble doesn’t', () => {
    expect(drag(-4)).toHaveFocus()
  })
})
