// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import { mockRouter } from '@/test/nextNavigationMock'
import type { CategoryField } from '@/lib/categories'
import type { MinyanSchedule } from '@/lib/useMinyanSchedule'
import type { ZmanimData } from '@/types'
import { minyanimFor } from '@/lib/searchScreen'
import SearchScreen from './SearchScreen'
// The page-wide rule every search box goes by, as the root layout loads it.
import '@/lib/letGoOnDrag'
import { dynamicLoaded } from '@/test/eagerDynamic'

// A row's listing sheet loads ahead (preloadable), and pieces inside it load
// with next/dynamic once it has: wait for that second round too, or a short
// test ends while it is still loading.
beforeAll(async () => {
  await dynamicLoaded()
})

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

function show(nyIso: string, typed = '', more: { onQueryChange?: (q: string) => void; onSubmit?: () => void } = {}) {
  vi.setSystemTime(new Date(nyIso))
  const schedule = scheduleAt(nyIso)
  const minyanim = typed ? minyanimFor(schedule, typed, listings, null) : null
  renderWithProviders(
    <SearchScreen
      query={typed}
      onQueryChange={more.onQueryChange ?? (() => {})}
      onSubmit={more.onSubmit}
      onClose={() => {}}
      placeholder="Ask"
      listings={listings}
      categories={categories}
      schedule={schedule}
      zmanim={zmanim}
      zmanimLoading={false}
      timezone={NY}
      coords={null}
      center={{ lat: 39.95, lng: -75.16 }}
      choice={['synagogue']}
      beforeCandleItems={[]}
      onOpenListing={() => {}}
      rows={minyanim ? { kind: 'minyanim', minyanim } : null}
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

// Board T3: on home's screen the search key puts the keyboard away, as a
// drag does, and the words stay. The map's still pins every match.
describe('the search key', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }))
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('puts the keyboard away; the words stay', () => {
    show('2026-10-13T12:00:00-04:00', 'mincha')
    const box = within(screen.getByTestId('search-screen-box')).getByRole('textbox')
    box.focus()
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(box).not.toHaveFocus()
    expect(screen.getByTestId('search-screen')).toHaveFocus()
    expect(box).toHaveValue('mincha')
  })

  it('a screen with its own (the map’s) does that instead', () => {
    const onSubmit = vi.fn()
    show('2026-10-13T12:00:00-04:00', 'mincha', { onSubmit })
    const box = within(screen.getByTestId('search-screen-box')).getByRole('textbox')
    box.focus()
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onSubmit).toHaveBeenCalledOnce()
  })
})

// Boards T and T4: a minyan search answers today, each row a time tile
// with the tefillah on its second line; tomorrow's is a search of its own.
describe('a minyan search', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }))
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('rows: the time in a tile, the tefillah and how soon on the second line', () => {
    show('2026-10-13T13:00:00-04:00', 'mincha')
    const rows = screen.getByTestId('search-screen-minyanim')
    const time = within(rows).getByTestId('minyan-time')
    expect(time).toHaveClass('h-13', 'w-13')
    expect(time).toHaveTextContent('1:45 PM')
    expect(within(rows).getByTestId('minyan-tefillah')).toHaveTextContent('Mincha in 45 min')
    // The tefillah sits beside the kind of shul, not under the time.
    expect(time).not.toContainElement(within(rows).getByTestId('minyan-tefillah'))
  })

  it('while today’s remain: today’s only, then a line that searches tomorrow’s', () => {
    const onQueryChange = vi.fn()
    show('2026-10-13T12:00:00-04:00', 'mincha', { onQueryChange })
    expect(within(screen.getByTestId('search-screen-minyanim')).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.queryByText(/^Tomorrow/)).not.toBeInTheDocument()
    const line = screen.getByTestId('search-screen-minyanim-tomorrow')
    expect(line).toHaveTextContent('Mincha tomorrow(1)')
    fireEvent.click(line)
    expect(onQueryChange).toHaveBeenCalledWith('mincha tomorrow')
  })

  it('once they’re over: the empty screen, Ask first, Mincha tomorrow second, no Add', () => {
    const onQueryChange = vi.fn()
    show('2026-10-13T21:30:00-04:00', 'mincha', { onQueryChange })
    const none = screen.getByTestId('search-screen-minyanim-none')
    expect(within(none).getByText('No more Mincha today.')).toBeInTheDocument()
    const buttons = within(within(none).getByTestId('ask-the-group-buttons')).getAllByRole('button')
    expect(buttons.map((b) => b.textContent)).toEqual(['Ask in a WhatsApp group', 'Mincha tomorrow'])
    expect(screen.queryByTestId('search-screen-minyanim-tomorrow')).not.toBeInTheDocument()
    fireEvent.click(buttons[1]!)
    expect(onQueryChange).toHaveBeenCalledWith('mincha tomorrow')
  })

  it('the ask says tonight', async () => {
    const shared: ShareData[] = []
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: ShareData) => void shared.push(d) })
    show('2026-10-13T21:30:00-04:00', 'mincha')
    fireEvent.click(screen.getByRole('button', { name: 'Ask in a WhatsApp group' }))
    await vi.waitFor(() => expect(shared[0]?.text).toContain('Anyone know a Mincha still tonight?'))
    expect(shared[0]?.text).not.toContain('not in the guide')
    Reflect.deleteProperty(navigator, 'share')
  })
})
