// @vitest-environment jsdom
import { STATUS_AND_MAP } from '@/test/eruvPageFixture'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import { mockRouter } from '@/test/nextNavigationMock'
import type { CategoryField } from '@/lib/categories'
import type { MinyanSchedule } from '@/lib/useMinyanSchedule'
import type { ZmanimData } from '@/types'
import { clearEruvStatuses } from '@/lib/useEruvStatuses'
import RightNow, { placeholderDayScript } from './RightNow'

// The admin preview's day (previewDay.ts), set per test; null like any
// visitor's page.
const preview = vi.hoisted(() => ({ day: null as null | 'weekday' | 'erev' | 'shabbos' }))
vi.mock('@/lib/contentContext', async (actual) => ({ ...(await actual<typeof import('@/lib/contentContext')>()), usePreviewDay: () => preview.day }))

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community',
  useSearchParams: () => new URLSearchParams(),
}))

// The phone home's Right now (the user, Oct 17), for each kind of day, with
// the clock fixed: what's open on a weekday, the candles card and Before
// candles on Friday, the card alone on Shabbos; the next minyan or the eruv
// only when the admin chose them (board V1, Nov 15).
const NY = 'America/New_York'
const hours: CategoryField = { key: 'hours', label: 'Hours', type: 'hours', filterable: true }
const meatDairy: CategoryField = {
  key: 't',
  label: 'Type',
  type: 'select',
  filterable: true,
  options: ['Meat', 'Dairy', 'Parve'].map((v) => ({ value: v, label: v })),
}
const kosherType: CategoryField = {
  key: 'isKosher',
  label: 'Kosher Store',
  type: 'select',
  filterable: true,
  options: ['Kosher Store', 'Kosher Items'].map((v) => ({ value: v, label: v })),
}
const items: CategoryField = { key: 'm', label: 'Items', type: 'tags', showCountInHeader: true, countLabel: 'kosher item' }
const shuls = makeCategory({ id: 'synagogue', label: 'Synagogue', pluralLabel: 'Synagogues', detailFields: [{ key: 'minyanim', label: 'Minyanim', type: 'minyanim' }] })
const FOOD_PICTURE = 'https://example.supabase.co/storage/v1/object/public/site-assets/category-band/food-pic.jpeg'
const food = makeCategory({ id: 'restaurant', label: 'Food', pluralLabel: 'Food', icon: '🍽️', cardBandImageUrl: FOOD_PICTURE, detailFields: [hours, meatDairy] })
const grocery = makeCategory({ id: 'grocery', label: 'Grocery', pluralLabel: 'Grocery', detailFields: [hours, kosherType, items] })
const zmanimPage = makeCategory({ id: 'prayer-shabbat-times', kind: 'zmanim', label: 'Zmanim', pluralLabel: 'Zmanim' })
const eruvPage = makeCategory({ id: 'eruv-information', ...STATUS_AND_MAP, label: 'Eruv', pluralLabel: 'Eruv Information' })
const eventsPage = makeCategory({ id: 'events', label: 'Event', pluralLabel: 'Events', detailFields: [{ key: 'when', label: 'When', type: 'when' }] })
const categories = [shuls, food, grocery, zmanimPage, eruvPage, eventsPage]
const everyDay = Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, { open: '09:00', close: '21:00' }]))
const listings = [
  makeListing({ id: 'hip', name: 'HipCityVeg', category: 'restaurant', hours: everyDay, t: 'Parve' }),
  makeListing({ id: 'shtetl', name: 'Shtetl', category: 'restaurant', hours: everyDay, t: 'Meat' }),
  makeListing({ id: 'hok', name: 'House of Kosher', category: 'grocery', hours: everyDay, isKosher: 'Kosher Store', m: ['Challah'] }),
  makeListing({ id: 'tj', name: 'Trader Joe’s', category: 'grocery', geo: { lat: 39.9545, lng: -75.1614 }, hours: everyDay, isKosher: 'Kosher Items', m: ['Challah', 'Wine', 'Chicken'] }),
  makeListing({ id: 'mekor', name: 'Mekor Habracha', category: 'synagogue' }),
]
const week = {
  hebrewDate: '2 Cheshvan 5787',
  dayOfWeek: 2,
  isFriday: false,
  isShabbos: false,
  parsha: 'Parashat Noach',
  dailyZmanim: [],
  shabbos: {
    candleLighting: { label: 'Friday', time: '6:01 PM', iso: '2026-10-16T18:01:00-04:00' },
    havdalah: { label: 'Saturday', time: '6:59 PM', iso: '2026-10-17T18:59:00-04:00' },
  },
} as unknown as ZmanimData

/** The clock as useMinyanSchedule gives it, at a fixed moment. Local time
 *  for the hours (the device's clock), the instant for the zmanim. */
function scheduleAt(nyIso: string): MinyanSchedule {
  const [h, m] = nyIso.slice(11, 16).split(':').map(Number)
  return { now: Date.parse(nyIso), nowMinutes: h * 60 + m, linkCategoryId: 'synagogue', shuls: [] } as unknown as MinyanSchedule
}

function show(nyIso: string | null, zmanim: ZmanimData | null, choice: readonly string[] | null = null, schedule?: Partial<MinyanSchedule>, places: typeof listings = listings) {
  return renderWithProviders(
    <RightNow
      listings={places}
      categories={categories}
      communitySlug="test-community"
      timezone={NY}
      schedule={nyIso ? { ...scheduleAt(nyIso), ...schedule } : null}
      zmanim={zmanim}
      from={{ lat: 39.9526, lng: -75.1652 }}
      items={['Challah', 'Wine', 'Chicken']}
      onOpenListing={vi.fn()}
      choice={choice}
    />,
    { content: { categories } },
  )
}

// /api/eruv: one eruv read from its site, one with only a hotline.
const eruvim = [
  { id: 'cc', name: 'Center City Eruv', hotline: null, statusUrl: 'https://example.org/', statusDated: false, status: 'up', statusWords: 'Up', statusPostedOn: null, statusCheckedAt: '2026-10-16T17:25:00Z', statusErrorAt: null, statusError: null },
  { id: 'ne', name: 'Northeast Eruv', hotline: '(215) 333-ERUV', statusUrl: null, statusDated: false, status: null, statusWords: null, statusPostedOn: null, statusCheckedAt: null, statusErrorAt: null, statusError: null },
]
// A shop's hours read the visitor's own clock (hours.ts, on purpose), and
// every time here is a Philadelphia one, so the visitor is in Philadelphia.
// Unpinned, CI's UTC clock made Tuesday 11:30 PM into Wednesday 3:30 AM and
// the overnight row said "Opens 9 AM" instead of "Opens Wed 9 AM" (CI on
// PR 387, Nov 16); in Tokyo five tests failed.
const machineTZ = process.env.TZ
beforeAll(() => {
  process.env.TZ = NY
})
afterAll(() => {
  process.env.TZ = machineTZ
})

beforeEach(() => {
  clearEruvStatuses()
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, available: true, timezone: NY, candles: null, eruvim }))))
})
afterEach(() => {
  preview.day = null
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Right now', () => {
  // The hours are read off the device's clock (getOpenStatus); the tests
  // run with it at the same moment.
  const at = (nyIso: string) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(nyIso))
  }

  it('a weekday: what’s open in the first two categories with hours, each to its page with Open now on; no minyan', () => {
    at('2026-10-13T12:30:00-04:00')
    show('2026-10-13T12:30:00-04:00', week)
    const section = screen.getByTestId('right-now')
    expect(section).toHaveAttribute('data-moment', 'weekday')
    expect(screen.getByRole('heading', { name: /Right now/ })).toHaveTextContent(/^Right now$/)
    const rows = within(section).getAllByRole('link')
    expect(rows.map((r) => [r.textContent, r.getAttribute('href')])).toEqual([
      ['Food2 open now', '/test-community/restaurant?openNow=1'],
      ['Grocery2 open now', '/test-community/grocery?openNow=1'],
    ])
    expect(section).not.toHaveTextContent(/minyan|Mincha|Candles/i)
  })

  // Board H2b (the user, Dec 12, "Yes, build both"): lines, each the
  // category's line icon, its name, the answer beside it in green when
  // something is open. The user, Dec 13 ("Let's do no boxes, no
  // chevron"): no card round them, no lines between, no chevron, no tint
  // behind the icon.
  it('on a phone, lines on the page: icon, name, the answer in green; no card, no chevron', () => {
    at('2026-10-13T12:30:00-04:00')
    show('2026-10-13T12:30:00-04:00', week)
    const section = screen.getByTestId('right-now')
    const list = within(section).getByRole('list')
    expect(list.className).not.toMatch(/\b(ring-|rounded|bg-)/)
    const [foodRow, groceryRow] = within(section).getAllByRole('link')
    for (const row of [foodRow!, groceryRow!]) {
      expect(row.querySelector('img')).toBeNull()
      expect(row).not.toHaveClass('bg-white')
      // The line icon, and the computer's chevron hidden: no emoji.
      expect(row.querySelectorAll('svg')).toHaveLength(2)
      expect(row.lastElementChild).toHaveClass('hidden')
      expect(row.innerHTML).not.toMatch(/border-b|background-color/)
      expect(within(row).getByTestId('right-now-answer')).toHaveClass('text-emerald-700')
    }
    // Dark mode reaches it: nothing keeps light mode's colours.
    expect(section.querySelector('[data-own-colours]')).toBeNull()
    expect(section).not.toHaveTextContent(/🍽️|🛒/u)
  })

  // Board V3 (the user, Nov 15): the card used to go overnight. Each row
  // says when its first place opens, and opens the category itself, since
  // Open now would be an empty list.
  it('late at night, with nothing open: each row says when the first place opens', () => {
    at('2026-10-13T23:30:00-04:00')
    show('2026-10-13T23:30:00-04:00', week)
    const rows = within(screen.getByTestId('right-now')).getAllByRole('link')
    expect(rows.map((r) => [r.textContent, r.getAttribute('href')])).toEqual([
      [expect.stringMatching(/^Foodopens Wed \d+(:\d\d)? [AP]M$/), '/test-community/restaurant'],
      [expect.stringMatching(/^Groceryopens Wed \d+(:\d\d)? [AP]M$/), '/test-community/grocery'],
    ])
  })

  // Board V1/V2 (the user, Nov 15): an admin can choose what Right now
  // answers, say the next minyan and the eruv for a community where those
  // are what matter on a weekday.
  it('the admin’s choice: the next minyan, to that day’s davening times, and the eruv', async () => {
    at('2026-10-13T12:30:00-04:00')
    const minyanim = { shuls: [{ id: 'mekor', name: 'Mekor Habracha', minyanim: [{ id: 'm1', tefillah: 'mincha', days: ['tue'], time: '1:45pm' }] }], todayDayKeys: ['tue'], tomorrowDayKeys: ['wed'], tomorrowKey: 'wed', anchors: {}, season: null } as Partial<MinyanSchedule>
    show('2026-10-13T12:30:00-04:00', week, ['synagogue', 'eruv-information'], minyanim)
    const section = screen.getByTestId('right-now')
    await within(section).findByText('1 up')
    expect(within(section).getAllByTestId('right-now-row').map((r) => [r.textContent, r.getAttribute('href')])).toEqual([
      ['Mincha1 more today', '/test-community/synagogue?davening=1'],
      ['Eruv Information1 up', '/test-community/eruv-information'],
    ])
    expect(section).not.toHaveTextContent('open now')
  })

  // The user, Dec 24: "adding events to 'right now' like how we have food
  // grocery and minyan". A page with a When field, once the admin picks it.
  it('the admin’s choice: events, counted for the week, to the events page', () => {
    at('2026-10-13T12:30:00-04:00')
    const on = (id: string, date: string, start: string) => ({ id, name: id, category: 'events', anchorId: 'all', distance: 0, address: '', when: { date, start } })
    const places = [...listings, on('tonight', '2026-10-13', '19:30'), on('thu', '2026-10-15', '18:00'), on('later', '2026-10-27', '18:00')] as typeof listings
    show('2026-10-13T12:30:00-04:00', week, ['restaurant', 'events'], undefined, places)
    const rows = within(screen.getByTestId('right-now')).getAllByTestId('right-now-row')
    expect(rows.map((r) => r.getAttribute('href'))).toEqual(['/test-community/restaurant?openNow=1', '/test-community/events'])
    expect(rows[1]).toHaveTextContent('EventsTonight · 2 this week')
  })

  // Dec 13 (board right-now-minyan-count-dec13; the user: "these are the
  // remaining open minyanim"): the next tefillah and how many of it are
  // left today, green like "open now", no shul and no time.
  it('the minyan line counts what’s left of the next tefillah, green', () => {
    at('2026-10-13T12:30:00-04:00')
    const minyanim = {
      shuls: [
        { id: 'mekor', name: 'Mekor Habracha', minyanim: [{ id: 'm1', tefillah: 'mincha', days: ['tue'], time: '1:45pm' }, { id: 'm2', tefillah: 'maariv', days: ['tue'], time: '8:00pm' }] },
        { id: 'sh', name: 'Society Hill Synagogue', minyanim: [{ id: 'm1', tefillah: 'shacharis', days: ['tue'], time: '7:00am' }, { id: 'm2', tefillah: 'mincha_maariv', days: ['tue'], time: '4:30pm' }] },
      ],
      todayDayKeys: ['tue'], tomorrowDayKeys: ['wed'], tomorrowKey: 'wed', anchors: {}, season: null,
    } as Partial<MinyanSchedule>
    show('2026-10-13T12:30:00-04:00', week, ['synagogue'], minyanim)
    const [row] = within(screen.getByTestId('right-now')).getAllByTestId('right-now-row')
    expect(row).toHaveTextContent(/^Mincha2 more today$/)
    expect(within(row).getByTestId('right-now-answer')).toHaveClass('text-emerald-700')
  })

  it('the next minyan is tomorrow’s first: it says so, and opens tomorrow', () => {
    at('2026-10-13T22:30:00-04:00')
    const minyanim = { shuls: [{ id: 'mekor', name: 'Mekor Habracha', minyanim: [{ id: 'm1', tefillah: 'shacharis', days: ['wed'], time: '7:00am' }] }], todayDayKeys: ['tue'], tomorrowDayKeys: ['wed'], tomorrowKey: 'wed', anchors: {}, season: null } as Partial<MinyanSchedule>
    show('2026-10-13T22:30:00-04:00', week, ['synagogue'], minyanim)
    const [row] = within(screen.getByTestId('right-now')).getAllByTestId('right-now-row')
    expect(row).toHaveTextContent(/^Shacharis1 tomorrow$/)
    expect(within(row).getByTestId('right-now-answer')).not.toHaveClass('text-emerald-700')
    expect(row).toHaveAttribute('href', '/test-community/synagogue?davening=1&day=wed')
  })

  // Board right-now-photos-dec14, C (the user, Dec 14: "Yes, next minyan's
  // shul"): the minyan row pictures the next minyan's shul, with the rest
  // of that tefillah behind it, today's or, since Dec 24, tomorrow's.
  it('the minyan row shows the next minyan’s shul, and how many more are left behind it', () => {
    at('2026-10-13T12:30:00-04:00')
    const minyanim = {
      shuls: [
        { id: 'mekor', name: 'Mekor Habracha', minyanim: [{ id: 'm1', tefillah: 'mincha', days: ['tue'], time: '1:45pm' }, { id: 'm2', tefillah: 'maariv', days: ['tue'], time: '8:00pm' }] },
        { id: 'sh', name: 'Society Hill Synagogue', minyanim: [{ id: 'm1', tefillah: 'mincha_maariv', days: ['tue', 'wed'], time: '4:30pm' }] },
      ],
      todayDayKeys: ['tue'], tomorrowDayKeys: ['wed'], tomorrowKey: 'wed', anchors: {}, season: null,
    } as Partial<MinyanSchedule>
    const pictured = [
      ...listings.map((l) => (l.id === 'mekor' ? { ...l, photo: 'https://example.org/mekor.jpg' } : l)),
      makeListing({ id: 'sh', name: 'Society Hill Synagogue', category: 'synagogue', photo: 'https://example.org/sh.jpg' }),
    ]
    show('2026-10-13T12:30:00-04:00', week, ['synagogue'], minyanim, pictured)
    let [row] = within(screen.getByTestId('right-now')).getAllByTestId('right-now-row')
    expect(within(row).getByTestId('right-now-face')).toHaveAttribute('title', 'Mekor Habracha')
    expect(within(row).getByTestId('right-now-more')).toHaveTextContent('+1')
    expect(within(row).queryByTestId('right-now-icon')).toBeNull()
    cleanup()
    // Tomorrow's first (Society Hill's 4:30), the only one: its shul alone.
    at('2026-10-13T22:30:00-04:00')
    show('2026-10-13T22:30:00-04:00', week, ['synagogue'], minyanim, pictured)
    ;[row] = within(screen.getByTestId('right-now')).getAllByTestId('right-now-row')
    expect(within(row).getByTestId('right-now-face')).toHaveAttribute('title', 'Society Hill Synagogue')
    expect(within(row).queryByTestId('right-now-more')).toBeNull()
    cleanup()
    // Two tomorrow: "2 tomorrow", so the first's picture with "+1" behind
    // it, as the rows of open places have (the user, Dec 24).
    const two = { ...minyanim, shuls: [...minyanim.shuls!, { id: 'mekor2', name: 'Made-up Shul', minyanim: [{ id: 'm9', tefillah: 'mincha_maariv', days: ['wed'], time: '4:45pm' }] }] } as Partial<MinyanSchedule>
    show('2026-10-13T22:30:00-04:00', week, ['synagogue'], two, pictured)
    ;[row] = within(screen.getByTestId('right-now')).getAllByTestId('right-now-row')
    expect(row).toHaveTextContent(/2 tomorrow/)
    expect(within(row).getByTestId('right-now-more')).toHaveTextContent('+1')
  })

  // Dec 13: 52px rows, so the circles aren't squeezed (at 44px, the tap
  // minimum, they sat 8px apart; the user: "Yes, make them 52px").
  it('each row is 52px tall', () => {
    at('2026-10-13T12:30:00-04:00')
    show('2026-10-13T12:30:00-04:00', week, ['grocery'])
    const [row] = within(screen.getByTestId('right-now')).getAllByTestId('right-now-row')
    expect(row).toHaveClass('min-h-[52px]')
    expect(row).not.toHaveClass('min-h-11')
  })

  // Dec 13: the rows start at the edge, under their heading, as a
  // category page's rows do; the line between them starts under the words
  // (the user: "Just move them to 16px"). Since board site-alive-dec14 F
  // there is no line between them: the counts under them have one above
  // and below instead.
  it('starts each row’s circle at the edge, under the heading, with no line between rows', () => {
    at('2026-10-13T12:30:00-04:00')
    show('2026-10-13T12:30:00-04:00', week, ['grocery'])
    const [row] = within(screen.getByTestId('right-now')).getAllByTestId('right-now-row')
    expect(row.style.paddingLeft).toBe('')
    expect(row.className).not.toMatch(/(^|\s)p[lx]-/)
    expect(row.parentElement!.className).not.toMatch(/after:h-px|border-/)
  })

  // Board right-now-photos-dec14 C (the user, Dec 14): an open row shows
  // the nearest open place's own picture, and the rest open as "+N" behind
  // it, as a social app stacks faces.
  it('shows the nearest open place’s picture, and how many more are open behind it', () => {
    at('2026-10-13T12:30:00-04:00')
    const pictured = listings.map((l) => (l.category === 'grocery' ? { ...l, photo: `https://example.org/${l.id}.png` } : l))
    show('2026-10-13T12:30:00-04:00', week, ['grocery', 'restaurant'], undefined, pictured)
    const [grocery, food] = within(screen.getByTestId('right-now')).getAllByTestId('right-now-row')
    // Trader Joe's is placed and nearby; House of Kosher isn't placed.
    expect(within(grocery).getByTestId('right-now-face')).toHaveAttribute('title', 'Trader Joe’s')
    expect(within(grocery).getByTestId('right-now-face').querySelector('img')?.getAttribute('src')).toContain('tj.png')
    expect(within(grocery).getByTestId('right-now-more')).toHaveTextContent('+1')
    expect(within(grocery).queryByTestId('right-now-icon')).toBeNull()
    // No place in Food has a picture: its icon, as before.
    expect(within(food).queryByTestId('right-now-face')).toBeNull()
    expect(within(food).getByTestId('right-now-icon')).toBeInTheDocument()
  })

  // Dec 13, board home-colour-dec13b C: a row's icon on its category's
  // circle, as the tiles'.
  it('draws each row’s icon on its category’s circle', () => {
    at('2026-10-13T12:30:00-04:00')
    show('2026-10-13T12:30:00-04:00', week, ['grocery'])
    const [row] = within(screen.getByTestId('right-now')).getAllByTestId('right-now-row')
    const icon = within(row).getByTestId('right-now-icon')
    expect(icon.querySelector('svg')).not.toBeNull()
    expect(icon).toHaveClass('category-circle', 'rounded-full', 'h-9', 'w-9')
    expect(icon.style.getPropertyValue('--circle-pale')).toMatch(/^#[0-9a-f]{6}$/)
    expect(icon.style.getPropertyValue('--circle-deep')).toMatch(/^#[0-9a-f]{6}$/)
    // A Right now row reads as a category page's row does (Dec 13, "an even
    // experience"): the name 16px semibold as GenericListingCard's
    // row-name, the answer 14px medium as its "Open until". The icon is
    // 20px on its 36px circle.
    expect(icon.querySelector('svg')).toHaveClass('h-5', 'w-5')
    expect(within(row).getByTestId('right-now-name')).toHaveClass('text-base', 'font-semibold')
    expect(within(row).getByTestId('right-now-answer')).toHaveClass('text-sm', 'font-medium')
  })

  it('an admin who chose nothing gets nothing; a choice that’s gone is left out', () => {
    at('2026-10-13T12:30:00-04:00')
    show('2026-10-13T12:30:00-04:00', week, ['deleted', 'grocery'])
    expect(within(screen.getByTestId('right-now')).getAllByTestId('right-now-row').map((r) => r.textContent)).toEqual(['Grocery2 open now'])
    cleanup()
    show('2026-10-13T12:30:00-04:00', week, [])
    expect(screen.queryByTestId('right-now')).not.toBeInTheDocument()
  })

  it('Friday afternoon: the candles card with the eruvim on it, and Shabbos shopping; nothing “open now”', async () => {
    at('2026-10-16T13:30:00-04:00')
    show('2026-10-16T13:30:00-04:00', { ...week, hebrewDate: '5 Cheshvan 5787', dayOfWeek: 5, isFriday: true } as ZmanimData)
    const section = screen.getByTestId('right-now')
    expect(section).toHaveAttribute('data-moment', 'erev')
    const card = screen.getByTestId('today-candles')
    expect(card).toHaveTextContent('Candles 6:01 PM')
    // The answer, in place of a button to it (the user, Oct 17).
    const eruv = await within(card).findByTestId('today-eruv')
    expect(eruv).toHaveTextContent('Eruvim1 up1 by phone')
    expect(eruv).toHaveAttribute('href', '/test-community/eruv-information')
    expect(within(card).getAllByRole('link').map((a) => a.textContent)).toEqual([eruv.textContent, 'Minyanim', 'Zmanim'])
    // Board U3f (Nov 14): Before candles is Shabbos shopping, a button per
    // item to the stores open now that have it.
    const shopping = screen.getByTestId('shabbos-shopping')
    expect(shopping).toHaveTextContent(/^Shabbos shopping2 stores openClosest 0\.2 mi/)
    expect(within(shopping).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Challah', '/test-community/grocery?openNow=1&has_m=Challah'],
      ['Wine', '/test-community/grocery?openNow=1&has_m=Wine'],
      ['Chicken', '/test-community/grocery?openNow=1&has_m=Chicken'],
    ])
    expect(screen.queryByTestId('today-before-candles')).not.toBeInTheDocument()
    expect(section).not.toHaveTextContent('open now')
  })

  it('Shabbos: the card alone, saying when it ends, with the eruvim; nothing to buy, nothing open', async () => {
    at('2026-10-17T11:00:00-04:00')
    show('2026-10-17T11:00:00-04:00', { ...week, hebrewDate: '6 Cheshvan 5787', dayOfWeek: 6, isShabbos: true } as ZmanimData)
    expect(await screen.findByTestId('today-eruv')).toHaveTextContent('Eruvim1 up1 by phone')
    expect(screen.getByTestId('right-now')).toHaveAttribute('data-moment', 'shabbos')
    expect(screen.getByTestId('today-candles')).toHaveTextContent('Havdalah 6:59 PM')
    expect(screen.queryByTestId('shabbos-shopping')).not.toBeInTheDocument()
    expect(screen.getByTestId('right-now')).not.toHaveTextContent('open now')
    expect(screen.getByRole('heading', { name: /Right now/ })).toHaveTextContent(/^Right now$/)
  })

  // The user, Nov 14: after havdalah it said "Shabbos" over what's open.
  // The day is gone from the label now (Dec 13: the greeting above says it,
  // and after midnight the two named different days).
  it('Saturday night, after havdalah: what’s open, under a plain “Right now”', () => {
    at('2026-10-17T20:00:00-04:00')
    show('2026-10-17T20:00:00-04:00', { ...week, hebrewDate: '6 Cheshvan 5787', dayOfWeek: 6, isShabbos: true } as ZmanimData)
    expect(screen.getByTestId('right-now')).toHaveAttribute('data-moment', 'weekday')
    expect(screen.getByRole('heading', { name: /Right now/ })).toHaveTextContent(/^Right now$/)
  })

  // Friday, an item no store open now lists: no button for it; none at
  // all, no card.
  it('Shabbos shopping leaves out an item no store has, and goes when none has any', () => {
    at('2026-10-16T13:30:00-04:00')
    const friday = { ...week, hebrewDate: '5 Cheshvan 5787', dayOfWeek: 5, isFriday: true } as ZmanimData
    renderWithProviders(
      <RightNow listings={listings} categories={categories} communitySlug="test-community" timezone={NY} schedule={scheduleAt('2026-10-16T13:30:00-04:00')} zmanim={friday} from={{ lat: 39.9526, lng: -75.1652 }} items={['Challah', 'Fish']} onOpenListing={vi.fn()} />,
      { content: { categories } },
    )
    expect(within(screen.getByTestId('shabbos-shopping')).getAllByRole('link').map((a) => a.textContent)).toEqual(['Challah'])
    cleanup()
    renderWithProviders(
      <RightNow listings={listings} categories={categories} communitySlug="test-community" timezone={NY} schedule={scheduleAt('2026-10-16T13:30:00-04:00')} zmanim={friday} from={{ lat: 39.9526, lng: -75.1652 }} items={['Fish']} onOpenListing={vi.fn()} />,
      { content: { categories } },
    )
    expect(screen.queryByTestId('shabbos-shopping')).not.toBeInTheDocument()
    expect(screen.getByTestId('today-candles')).toBeInTheDocument()
  })

  // Board D4 (Dec 16): the computer shows the phone's lines, labelled,
  // each with a chevron (shown on the computer only). The white side-by-
  // side cards (board W8) are gone.
  it('the label shows, and each line carries a chevron for the computer', () => {
    at('2026-10-13T12:30:00-04:00')
    renderWithProviders(
      <RightNow listings={listings} categories={categories} communitySlug="test-community" timezone={NY} schedule={scheduleAt('2026-10-13T12:30:00-04:00')} zmanim={week} from={{ lat: 39.9526, lng: -75.1652 }} items={['Challah']} onOpenListing={vi.fn()} />,
      { content: { categories } },
    )
    expect(screen.getByRole('heading', { name: /Right now/ })).not.toHaveClass('sr-only')
    const list = within(screen.getByTestId('right-now')).getByRole('list')
    expect(list).not.toHaveClass('grid')
    for (const row of within(list).getAllByRole('link')) {
      expect(row.lastElementChild!.tagName).toBe('svg')
      expect(row.lastElementChild).toHaveClass('hidden', 'desktop:block')
    }
  })

  // The tiles under it shouldn't jump down when the clock arrives.
  it('before the clock is known: a placeholder its size, not nothing', () => {
    const { container } = show(null, null)
    expect(screen.queryByTestId('right-now')).not.toBeInTheDocument()
    expect(container.querySelector('.animate-pulse')).toBeInTheDocument()
  })
})

// The user, Nov 15: the admin can see Right now on another day; the preview
// asks for one, and on a Tuesday it shows Friday's or Shabbos's.
describe('Right now in the admin’s preview, on another day', () => {
  const at = (nyIso: string) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(nyIso))
  }
  it('a Tuesday asked for Friday shows Friday’s candles card; for Shabbos, Shabbos’s', () => {
    at('2026-10-13T12:30:00-04:00')
    preview.day = 'erev'
    show('2026-10-13T12:30:00-04:00', week)
    expect(screen.getByTestId('right-now')).toHaveAttribute('data-moment', 'erev')
    expect(screen.getByTestId('right-now')).toHaveTextContent('Candles 6:01 PM')
    cleanup()
    preview.day = 'shabbos'
    show('2026-10-13T12:30:00-04:00', week)
    expect(screen.getByTestId('right-now')).toHaveAttribute('data-moment', 'shabbos')
  })

  it('a Friday asked for a weekday shows the weekday rows', () => {
    at('2026-10-16T13:30:00-04:00')
    preview.day = 'weekday'
    show('2026-10-16T13:30:00-04:00', { ...week, dayOfWeek: 5, isFriday: true } as ZmanimData)
    expect(screen.getByTestId('right-now')).toHaveAttribute('data-moment', 'weekday')
  })
})

// Tracker 104: on a Friday the tiles dropped about 260px on a phone, once
// the zmanim said it was Friday: first under a weekday's rows guessed
// while they were on their way, then under the candles card.
describe('the placeholder, until the kind of day is known', () => {
  it('waits for the zmanim rather than guessing a weekday', () => {
    renderWithProviders(
      <RightNow listings={listings} categories={categories} communitySlug="test-community" timezone={NY} schedule={scheduleAt('2026-10-16T13:30:00-04:00')} zmanim={null} zmanimLoading from={{ lat: 39.9526, lng: -75.1652 }} items={[]} onOpenListing={vi.fn()} />,
      { content: { categories } },
    )
    expect(screen.getByTestId('right-now-placeholder')).toBeInTheDocument()
    expect(screen.queryByTestId('right-now')).not.toBeInTheDocument()
  })

  // Dev's admin chose three rows (Mincha added) and the tiles moved 52px
  // once the answer came: the placeholder was always two rows tall.
  it('is as tall as the rows the admin chose', () => {
    const height = (choice: readonly string[] | null) => {
      const { unmount } = renderWithProviders(
        <RightNow listings={listings} categories={categories} communitySlug="test-community" timezone={NY} schedule={scheduleAt('2026-10-13T12:30:00-04:00')} zmanim={null} zmanimLoading choice={choice} from={{ lat: 39.9526, lng: -75.1652 }} items={[]} onOpenListing={vi.fn()} />,
        { content: { categories } },
      )
      const box = screen.getByTestId('right-now-placeholder').querySelector('[style]') as HTMLElement
      const value = box.style.getPropertyValue('--right-now-h')
      unmount()
      return value
    }
    const ids = categories.map((c) => c.id)
    expect(height(null)).toBe('100px')
    expect(height(ids.slice(0, 3))).toBe('152px')
    expect(height([ids[0], 'gone'])).toBe('48px')
  })

  // The script runs in the page as built, before it paints.
  const run = (iso: string, timezone = NY) => {
    vi.useFakeTimers({ now: new Date(iso), toFake: ['Date'] })
    const placeholder = document.createElement('div')
    try {
      new Function('document', placeholderDayScript(timezone))({ currentScript: { previousElementSibling: placeholder } })
    } finally {
      vi.useRealTimers()
    }
    return placeholder.getAttribute('data-day')
  }

  it('takes Friday’s height on a Friday before 4pm where the community is', () => {
    expect(run('2026-10-16T09:00:00-04:00')).toBe('erev')
    expect(run('2026-10-16T15:59:00-04:00')).toBe('erev')
    // Late Thursday in Philadelphia is already Friday in UTC.
    expect(run('2026-10-15T22:00:00-04:00')).toBeNull()
    expect(run('2026-10-16T16:00:00-04:00')).toBeNull()
    expect(run('2026-10-13T12:00:00-04:00')).toBeNull()
    expect(run('2026-10-17T11:00:00-04:00')).toBeNull()
  })

  it('is plain data in the page: a timezone can’t close the script', () => {
    expect(placeholderDayScript('</script><script>alert(1)')).not.toContain('</script>')
  })
})
