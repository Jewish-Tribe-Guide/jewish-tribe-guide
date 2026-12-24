// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import DaveningCard from './DaveningCard'
import { TellAboutContext } from './tellAbout'

vi.mock('@vercel/analytics', () => ({ track: vi.fn() }))
// A day's sheet is in the address (?sheet=day/<date>), through the router.
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), forward: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/philly/synagogue/x', useSearchParams: () => new URLSearchParams() }))
// This week's candle lighting, as a test sets it (none unless it does).
const zmanimShabbos = vi.hoisted(() => ({ candleLighting: null as null | { label: string; time: string; iso: string } }))
// This week, as the calendar has it: Chol HaMoed Thursday, Hoshana Rabbah
// Friday, Shemini Atzeres on Shabbos, Simchas Torah Sunday.
vi.mock('@/lib/useZmanim', () => ({
  useZmanim: () => ({
    status: 'ready',
    data: {
      isYomTov: false,
      daysThrough: '2026-10-07',
      days: [
        { date: '2026-10-01', yomTov: false, cholHamoed: true, name: 'Chol HaMoed', festival: 'Sukkos' },
        { date: '2026-10-02', yomTov: false, cholHamoed: true, name: 'Hoshana Rabbah', festival: 'Sukkos' },
        { date: '2026-10-03', yomTov: true, cholHamoed: false, name: 'Shemini Atzeres', festival: 'Sukkos' },
        { date: '2026-10-04', yomTov: true, cholHamoed: false, name: 'Simchas Torah', festival: 'Sukkos' },
      ],
      // Shabbos Bereishis's: when this week becomes the week ahead.
      shabbos: { candleLighting: zmanimShabbos.candleLighting, havdalah: { label: 'Havdalah', time: '7:05 PM', iso: '2026-10-10T19:05:00-04:00' } },
    },
  }),
}))

// This week's zmanim at every shul, as a test sets them (none unless it does).
const zmanAnchors = vi.hoisted(() => ({ value: null as null | { timezone: string; candleLightingIso?: string; havdalahIso?: string; sunsetIso?: string } }))
vi.mock('@/lib/useZmanAnchors', async (original) => {
  const real = await original<typeof import('@/lib/useZmanAnchors')>()
  return { ...real, useZmanAnchors: (coords: ({ lat: number; lng: number } | null | undefined)[]) => (zmanAnchors.value ? Object.fromEntries(coords.flatMap((c) => (c ? [[real.geoKey(c), zmanAnchors.value]] : []))) : {}) }
})

/** The next-seven-days list's days as they read, top to bottom. */
const nextDays = () => [...screen.getByTestId('davening-next-days-list').querySelectorAll('[data-testid="davening-next-day"]')].map((d) => d.textContent)

/** The usual boxes draw only before the page knows the time (the server's
 *  HTML, what a crawler or a page without JavaScript gets): once it does,
 *  the next seven days' list is the one schedule (Dec 20, the "Usual
 *  weekly schedule" fold dropped). Set before rendering, it draws the
 *  card as the server does, with no week schedule yet. */
const beforeTime = vi.hoisted(() => ({ value: false }))
vi.mock('@/lib/useMinyanSchedule', async (original) => {
  const real = await original<typeof import('@/lib/useMinyanSchedule')>()
  return { ...real, useMinyanSchedule: (...a: Parameters<typeof real.useMinyanSchedule>) => (beforeTime.value ? (real.useMinyanSchedule(...a), null) : real.useMinyanSchedule(...a)) }
})
const usualBoxes = () => {
  beforeTime.value = true
}

afterEach(() => {
  cleanup()
  zmanAnchors.value = null
  beforeTime.value = false
})

const shuls = makeCategory({ id: 'synagogue', label: 'Synagogue', detailFields: [{ key: 'minyanim', label: 'Davening Times', type: 'minyanim' }] })
const minyanim = [
  { id: 'r1', tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '7:00am' },
  { id: 'r2', tefillah: 'maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: '7:45pm' },
]
const sukkos = {
  id: 's1',
  name: 'Sukkos 5787',
  from: '2026-09-26',
  to: '2026-10-04',
  mode: 'replace',
  minyanim: [
    { id: 'a', tefillah: 'shacharis', on: ['chol_hamoed'], time: '6:45am' },
    { id: 'b', tefillah: 'mincha_maariv', on: ['chol_hamoed'], time: '6:30pm' },
    { id: 'c', tefillah: 'shacharis', on: ['yom_tov'], time: '9:00am', notes: 'Yizkor on Shemini Atzeres' },
  ],
}

describe('a shul’s card over Yom Tov (step 4)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-01T17:30:00-04:00')) // Thu Oct 1, 5:30 PM, Chol HaMoed
  })
  afterEach(() => vi.useRealTimers())

  it('with its schedule: its times in the list, each day named and marked as the shul’s own, and no box beside it', () => {
    const shul = makeListing({ id: 'k', name: 'Mekor Habracha', category: 'synagogue', minyanim, minyanim_schedules: [sukkos] })
    renderWithProviders(<DaveningCard item={shul} minyanim={minyanim} schedules={[sukkos]} category={shuls} />, { content: { categories: [shuls] } })
    // Dec 21: one list, never the holiday's box beside it.
    expect(screen.queryByTestId('davening-special-box')).not.toBeInTheDocument()
    // Dec 20: the list is the one schedule; no usual times folded under it.
    expect(screen.queryByTestId('davening-folded')).not.toBeInTheDocument()
    expect(screen.queryByTestId('davening-weekday')).not.toBeInTheDocument()
    // The next seven days take the schedule's times while it applies, the
    // day named under its date and "Holiday times" with them; the usual
    // ones after it, unmarked.
    expect(nextDays()).toEqual([
      'TodayChol HaMoedShacharis 6:45 AMMincha & Maariv 6:30 PMHoliday times',
      'Fri 2Hoshana RabbahShacharis 6:45 AMMincha & Maariv 6:30 PMHoliday times',
      'Sat 3Shemini AtzeresShacharis 9:00 AMHoliday times',
      'Sun 4Simchas TorahShacharis 9:00 AMHoliday times',
      'Mon 5Shacharis 7:00 AMMaariv 7:45 PM',
      'Tue 6Shacharis 7:00 AMMaariv 7:45 PM',
      'Wed 7Shacharis 7:00 AMMaariv 7:45 PM',
    ])
  })

  it('without one: Chol HaMoed’s usual times marked so, Yom Tov “No times posted”, and a way to add them', () => {
    const shul = makeListing({ id: 'k', name: 'Kesher Israel', category: 'synagogue', minyanim })
    renderWithProviders(<DaveningCard item={shul} minyanim={minyanim} category={shuls} />, { content: { categories: [shuls] } })
    const note = screen.getByTestId('davening-not-posted')
    expect(note).toHaveTextContent('Sukkos times not posted')
    // The list says it day by day, so the box doesn't.
    expect(note).not.toHaveTextContent('may not apply')
    expect(within(note).getByRole('button', { name: 'Know their Sukkos times? Add them' })).toBeInTheDocument()
    expect(nextDays().slice(0, 5)).toEqual([
      'TodayChol HaMoedShacharis 7:00 AMMaariv 7:45 PMUsual times',
      'Fri 2Hoshana RabbahShacharis 7:00 AMUsual times',
      'Sat 3Shemini AtzeresNo times posted',
      'Sun 4Simchas TorahNo times posted',
      'Mon 5Shacharis 7:00 AMMaariv 7:45 PM',
    ])
    const marks = screen.getAllByTestId('next-day-times-mark')
    expect(marks.map((m) => m.dataset.own ?? 'usual')).toEqual(['usual', 'usual'])
  })

  it('a festival on by the seventh day runs the list on to its last, named in the title (Dec 21)', () => {
    vi.setSystemTime(new Date('2026-09-27T09:00:00-04:00')) // Sun Sep 27: day seven is Shemini Atzeres, Simchas Torah after it
    const shul = makeListing({ id: 'k', name: 'Mekor Habracha', category: 'synagogue', minyanim, minyanim_schedules: [sukkos] })
    renderWithProviders(<DaveningCard item={shul} minyanim={minyanim} schedules={[sukkos]} category={shuls} />, { content: { categories: [shuls] } })
    expect(within(screen.getByTestId('davening-next-days')).getByRole('heading')).toHaveTextContent('Minyanim · through Simchas Torah')
    expect(nextDays()).toHaveLength(8)
    expect(nextDays().at(-1)).toBe('Sun 4Simchas TorahShacharis 9:00 AMHoliday times')
    cleanup()
    // Thu Sep 24: day seven is Wed Sep 30, before this calendar's festival
    // days (it names them from Oct 1), so seven days and the usual title.
    vi.setSystemTime(new Date('2026-09-24T09:00:00-04:00'))
    renderWithProviders(<DaveningCard item={shul} minyanim={minyanim} schedules={[sukkos]} category={shuls} />, { content: { categories: [shuls] } })
    expect(within(screen.getByTestId('davening-next-days')).getByRole('heading')).toHaveTextContent('Minyanim · next 7 days')
    expect(nextDays()).toHaveLength(7)
  })

  it('a Sephardi minyan is tagged on its row, as an online one is (Dec 21)', () => {
    vi.setSystemTime(new Date('2026-10-06T09:00:00-04:00'))
    const both = [...minyanim, { id: 's', tefillah: 'shacharis', days: ['tue'], time: '6:15am', notes: 'Sephardic Minyan, In the Chapel' }]
    const shul = makeListing({ id: 'k', name: 'Kesher Israel', category: 'synagogue', minyanim: both })
    renderWithProviders(<DaveningCard item={shul} minyanim={both} category={shuls} />, { content: { categories: [shuls] } })
    expect(nextDays()[0]).toBe('TodayShacharis 6:15 AMSephardiShacharis 7:00 AMMaariv 7:45 PM')
  })

  it('two minyanim at the same time each say which, on the first screen (Dec 21)', () => {
    vi.setSystemTime(new Date('2026-10-06T09:00:00-04:00'))
    const rooms = [...minyanim, { id: 'b1', tefillah: 'shacharis', days: ['tue'], time: '7:00am', notes: 'Beit Midrash' }]
    const shul = makeListing({ id: 'k', name: 'Kesher Israel', category: 'synagogue', minyanim: rooms })
    renderWithProviders(<DaveningCard item={shul} minyanim={rooms} category={shuls} />, { content: { categories: [shuls] } })
    expect(screen.getAllByTestId('next-day-tell').map((e) => e.textContent?.trim())).toContain('Beit Midrash')
    expect(nextDays()[0]).toContain('Shacharis 7:00 AM Beit Midrash')
  })

  it('no way to add them where edits are off', () => {
    const closed = makeCategory({ ...shuls, capabilities: { add: true, report: true, directorySearch: true, map: true, edit: false } })
    const shul = makeListing({ id: 'k', name: 'Kesher Israel', category: 'synagogue', minyanim })
    renderWithProviders(<DaveningCard item={shul} minyanim={minyanim} category={closed} />, { content: { categories: [closed] } })
    expect(within(screen.getByTestId('davening-not-posted')).queryByRole('button')).not.toBeInTheDocument()
  })

  it('any day: “Update their times” opens the paste / photo / one time choice, and isn’t there where edits are off', () => {
    vi.setSystemTime(new Date('2026-10-06T09:00:00-04:00'))
    const shul = makeListing({ id: 'k', name: 'Kesher Israel', category: 'synagogue', minyanim })
    renderWithProviders(<DaveningCard item={shul} minyanim={minyanim} category={shuls} />, { content: { categories: [shuls] } })
    fireEvent.click(screen.getByRole('button', { name: 'Update their times' }))
    const box = screen.getByTestId('update-times')
    expect(within(box).getByRole('button', { name: /Paste their message/ })).toBeInTheDocument()
    expect(within(box).getByRole('button', { name: /Add a photo or PDF/ })).toBeInTheDocument()
    expect(within(box).getByRole('button', { name: /Or add one time/ })).toBeInTheDocument()
    cleanup()
    const closed = makeCategory({ ...shuls, capabilities: { add: true, report: true, directorySearch: true, map: true, edit: false } })
    renderWithProviders(<DaveningCard item={shul} minyanim={minyanim} category={closed} />, { content: { categories: [closed] } })
    expect(screen.queryByRole('button', { name: 'Update their times' })).not.toBeInTheDocument()
  })

  it('after the festival: plainly the regular times', () => {
    vi.setSystemTime(new Date('2026-10-06T09:00:00-04:00'))
    const shul = makeListing({ id: 'k', name: 'Kesher Israel', category: 'synagogue', minyanim, minyanim_schedules: [sukkos] })
    renderWithProviders(<DaveningCard item={shul} minyanim={minyanim} schedules={[sukkos]} category={shuls} />, { content: { categories: [shuls] } })
    expect(screen.queryByTestId('davening-not-posted')).not.toBeInTheDocument()
    expect(screen.queryByTestId('davening-special')).not.toBeInTheDocument()
  })
})

// Oct 6: “Davening times” becomes the shul's usual times in two boxes: the
// week as one small table, today marked, and Shabbos in the order it
// happens; Shabbos first from Thursday evening. Production's times.
describe('a shul’s usual times, two boxes under the next seven days (Oct 6, Dec 16)', () => {
  afterEach(() => vi.useRealTimers())
  const at = (iso: string) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(iso))
  }
  const lowerMerion = [
    { id: 'a', tefillah: 'shacharis', days: ['sun'], time: '7:30am' },
    { id: 'b', tefillah: 'shacharis', days: ['sun'], time: '8:30am' },
    { id: 'c', tefillah: 'shacharis', days: ['mon', 'thu'], time: '6:45am' },
    { id: 'd', tefillah: 'shacharis', days: ['tue', 'wed', 'fri'], time: '7:00am' },
    { id: 'e', tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '8:00am' },
    { id: 'f', tefillah: 'mincha_maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: '10 min before Sunset', anchor: 'sunset', offsetMinutes: -10 },
  ]
  const mekor = [
    { id: 'a', tefillah: 'shacharis', days: ['sat'], time: '9:15am' },
    { id: 'b', tefillah: 'mincha_maariv', days: ['sat'], time: '30 min before Sunset', anchor: 'sunset', offsetMinutes: -30 },
    { id: 'c', tefillah: 'mincha', days: ['sat'], time: '12:20pm', season: 'winter', notes: 'following Kiddush' },
    { id: 'd', tefillah: 'mincha_maariv', days: ['fri'], time: 'At Candle Lighting', anchor: 'candle_lighting', offsetMinutes: 0, notAfter: '7:00 PM' },
    { id: 'e', tefillah: 'shacharis', days: ['mon', 'thu'], time: '6:45am' },
  ]
  const rodeph = [
    { id: 'a', tefillah: 'shacharis', days: ['sat'], time: '10:45am', notes: 'Ends at 12:15pm' },
    { id: 'b', tefillah: 'kabbalas_shabbos', days: ['fri'], time: '6:00pm', notes: 'Ends at 7:30pm' },
  ]
  const show = (times: unknown[]) => {
    const shul = makeListing({ id: 'k', name: 'Shul', category: 'synagogue', minyanim: times })
    usualBoxes()
    renderWithProviders(<DaveningCard item={shul} minyanim={times} category={shuls} />, { content: { categories: [shuls] } })
  }
  const boxes = () => [...screen.getByTestId('listing-davening').querySelectorAll('[data-testid="davening-weekday"], [data-testid="davening-shabbos"]')].map((e) => e.getAttribute('data-testid'))

  // Nov 19: a box missing its times isn't drawn to ask for them (the user:
  // "can't we just not nag"). Adding them is Edit or "+ Add", as anything.
  // Nov 19 (board 7e): a row a day, Sunday to Friday, no longer days with
  // the same times merged ("Mon, Thu").
  it('the week as one table, a row a day; no Shabbos box asking for Shabbos times', () => {
    at('2026-10-06T17:30:00-04:00') // Tue
    show(lowerMerion)
    const table = screen.getByTestId('davening-week-table')
    expect([...table.querySelectorAll('tbody tr')].map((r) => r.textContent)).toEqual([
      'Sun7:30, 8:30 AM10 min before sunset',
      'Mon6:45, 8:00 AM10 min before sunset',
      // Not today marked: these boxes draw only before the page knows the
      // day (Dec 20).
      'Tue7:00, 8:00 AM10 min before sunset',
      'Wed7:00, 8:00 AM10 min before sunset',
      'Thu6:45, 8:00 AM10 min before sunset',
      'Fri7:00, 8:00 AM–',
    ])
    expect(table.querySelector('[data-today]')).toBeNull()
    // No more switching between today-and-tomorrow and the week.
    expect(screen.queryByRole('button', { name: /The whole week|Today and tomorrow/ })).not.toBeInTheDocument()
    expect(boxes()).toEqual(['davening-weekday'])
    expect(screen.getByTestId('listing-davening')).not.toHaveTextContent(/Shabbos times aren’t listed|Add their Shabbos times/)
  })

  // Oct 26 put Shabbos first once the week's last weekday minyan had
  // started. The next seven days, from today, do that job now (Dec 16), so
  // the usual boxes (the server's HTML, Dec 20) keep the week's order.
  it('Shabbos in the order it happens, written as the shul gives it; the weekdays first, any day', () => {
    for (const iso of ['2026-10-06T17:30:00-04:00', '2026-10-09T08:00:00-04:00', '2026-10-10T15:00:00-04:00']) {
      cleanup()
      at(iso)
      show(mekor)
      expect(boxes()).toEqual(['davening-weekday', 'davening-shabbos'])
    }
    expect([...screen.getByTestId('davening-shabbos-lines').children].map((l) => l.textContent)).toEqual([
      // Nov 19 (board 7e): Friday night and Shabbos, the times to the right.
      'Friday nightMincha & Maarivat candle lighting, never after 7:00 PM',
      // Every season's, before the page knows which it is (Dec 20).
      'ShabbosShacharis9:15 AMMinchaFollowing Kiddush12:20 PMMincha & Maariv30 min before sunset',
    ])
    // So no "In winter, also…" note repeating a line it shows.
    expect(screen.getByTestId('davening-shabbos')).not.toHaveTextContent('In winter, also')
  })

  it('a Shabbos-only shul: one box, notes as “Until”, and nothing asking for weekday times', () => {
    at('2026-10-06T17:30:00-04:00')
    show(rodeph)
    expect(screen.queryByTestId('davening-weekday')).not.toBeInTheDocument()
    expect(screen.getByTestId('davening-shabbos-lines')).toHaveTextContent('Friday nightKabbalas ShabbosUntil 7:30 PM6:00 PMShabbosShacharisUntil 12:15 PM10:45 AM')
    expect(screen.getByTestId('listing-davening')).not.toHaveTextContent(/No weekday minyan|Add one/)
  })

  // Oct 15, second pass: an empty box keeps its Add (the "+ Add" box, its
  // AI reading a pasted schedule), even with the listing's box editor; only
  // a box with times in it has Edit.
  describe('with the box editor, an empty box still offers its Add, not Edit', () => {
    const withEditor = (times: unknown[]) => {
      const onEditBox = vi.fn()
      const tell = vi.fn()
      const shul = makeListing({ id: 'k', name: 'Shul', category: 'synagogue', minyanim: times })
      renderWithProviders(
        <TellAboutContext.Provider value={tell}>
          <DaveningCard item={shul} minyanim={times} category={shuls} onEditBox={onEditBox} />
        </TellAboutContext.Provider>,
        { content: { categories: [shuls] } },
      )
      return { onEditBox, tell, shul }
    }

    it('no times at all', () => {
      at('2026-10-06T17:30:00-04:00')
      const { tell } = withEditor([])
      const none = screen.getByTestId('davening-none')
      expect(within(none).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
      fireEvent.click(within(none).getByRole('button', { name: 'Add their times' }))
      expect(tell).toHaveBeenCalledTimes(1)
    })
  })
})

// Dec 16 (the user: "Merge"; artifact "This week vs usual times"): once a
// week the shul posted reaches them, the next seven days are one list from
// today, the posted days in a green band saying where they're from, the
// rest on the usual times, and the usual weekly schedule folded under it.
// Until Dec 16 this was a This week box and a This Shabbos box, the usual
// boxes folded with "Not this week" beside them.
describe('the next seven days (Dec 16)', () => {
  afterEach(() => vi.useRealTimers())
  const usual = [
    { id: 'a', tefillah: 'shacharis', days: ['sat'], time: '9:15am' },
    { id: 'b', tefillah: 'mincha_maariv', days: ['fri'], time: 'At Candle Lighting', anchor: 'candle_lighting', offsetMinutes: 0 },
    { id: 'c', tefillah: 'shacharis', days: ['mon', 'thu'], time: '6:45am' },
  ]
  const weekPost = (name: string, from: string, to: string, extra: object = {}) => ({
    id: name,
    name,
    from,
    to,
    mode: 'replace',
    kind: 'week',
    minyanim: [
      { id: `${name}1`, tefillah: 'mincha_maariv', on: [from], time: '6:10pm' },
      { id: `${name}2`, tefillah: 'shacharis', on: [to], time: '9:00am', notes: 'Kiddush after davening' },
    ],
    ...extra,
  })
  const before = [weekPost('Shabbos Haazinu', '2026-09-25', '2026-09-26'), weekPost('Times for Oct 2 – Oct 3', '2026-10-02', '2026-10-03')]
  const bereishis = weekPost('Shabbos Bereishis', '2026-10-09', '2026-10-10', { postedAt: '2026-10-07T15:00:00.000Z' })
  const show = (schedules: unknown[], { at = '2026-10-08T16:00:00-04:00', rows = usual, onEditBox, ...over }: { at?: string; rows?: unknown[]; onEditBox?: () => void } & Record<string, unknown> = {}) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(at))
    const shul = makeListing({ id: 'k', name: 'Mekor Habracha', category: 'synagogue', minyanim: rows, minyanim_schedules: schedules, ...over })
    renderWithProviders(<DaveningCard item={shul} minyanim={rows} schedules={schedules} category={shuls} onEditBox={onEditBox} />, { content: { categories: [shuls] } })
  }
  /** The list's days as they read, top to bottom: one list, no bands
   *  (board "Checked only", Dec 16). */
  const days = () => nextDays()
  /** The list's one date line. */
  const foot = () => within(screen.getByTestId('davening-next-days')).getByTestId('freshness')

  // The user, Dec 16: "Yes, always show it". Most shuls never post a
  // week, so a list shown only beside one left most pages on the old boxes.
  it('before this week’s comes in: the same list, from the usual times, and no second schedule under it', () => {
    show(before)
    expect(screen.getByTestId('davening-next-days')).toHaveTextContent(/^Minyanim · next 7 days/)
    expect(days()[0]).toMatch(/^Today/)
    expect(screen.queryByTestId('davening-shabbos')).not.toBeInTheDocument()
    expect(screen.queryByTestId('davening-weekday')).not.toBeInTheDocument()
    expect(screen.queryByTestId('davening-fold-reason')).not.toBeInTheDocument()
    // Dec 20: one list, as Google Maps shows one list of hours; the usual
    // times are the days it fills, not a "Usual weekly schedule" as well.
    expect(screen.queryByTestId('davening-usual-fold')).not.toBeInTheDocument()
    expect(screen.queryByTestId('davening-folded')).not.toBeInTheDocument()
    expect(days().join(' ')).toContain('Shacharis 9:15 AM')
  })

  it('a shul that has never sent one out: the list from its usual times, “Update their times” under it', () => {
    show([])
    expect(days().join(' ')).toContain('6:45 AM')
    fireEvent.click(within(screen.getByTestId('davening-next-days')).getByRole('button', { name: 'Update their times' }))
    expect(within(screen.getByTestId('davening-next-days')).getByTestId('update-times')).toBeInTheDocument()
  })

  it('a shul with no times at all keeps its one empty box, not seven days of nothing', () => {
    show([], { rows: [] })
    expect(screen.queryByTestId('davening-next-days')).not.toBeInTheDocument()
    expect(screen.getByTestId('davening-none')).toBeInTheDocument()
  })

  it('once it’s in: one plain list from today, by date, the posted days and the usual alike', () => {
    show([...before, bereishis], { sectionConfirmed: { weekday: '2026-10-05T12:00:00Z', shabbos: '2026-10-05T12:00:00Z' } })
    expect(screen.getByTestId('davening-next-days')).toHaveTextContent(/^Minyanim · next 7 days/)
    // Notes stay off the rows (Sat 10's "Kiddush after davening" is in its
    // day's sheet); a › says there's more.
    expect(days()).toEqual([
      'TodayShacharis 6:45 AM',
      'Fri 9Mincha & Maariv 6:10 PM',
      'Sat 10Shacharis 9:00 AM',
      // Days with nothing run together; the drawing's "Sun–Wed".
      'Sun 11No minyan',
      'Mon 12Shacharis 6:45 AM',
      'Tue–WedNo minyan',
    ])
    // No green band, no "This week's times" or "Usual times", no source.
    const list = screen.getByTestId('davening-next-days')
    expect(list.querySelector('.bg-emerald-50')).toBeNull()
    expect(list).not.toHaveTextContent(/This week’s times|Usual times?|Usual time|Confirmed|on their website/)
    // One date for the list: the oldest of its parts' (Oct 5's usual times
    // against Oct 7's post).
    expect(screen.getAllByTestId('freshness').filter((f) => list.contains(f))).toHaveLength(1)
    expect(foot()).toHaveTextContent(/^Checked Oct 5/)
    // No usual box open beside it, and nothing saying "not this week".
    expect(screen.queryByTestId('davening-weekday')).not.toBeInTheDocument()
    expect(screen.queryByTestId('davening-shabbos')).not.toBeInTheDocument()
  })

  it('the list’s date is the post’s when the usual times were checked later', () => {
    show([...before, bereishis], { sectionConfirmed: { weekday: '2026-10-08T12:00:00Z', shabbos: '2026-10-08T12:00:00Z' } })
    expect(foot()).toHaveTextContent(/^Checked Oct 7/)
  })

  it('a row with a note opens its day: the date, the place and the whole note', () => {
    show([...before, bereishis])
    const sat = screen.getAllByTestId('davening-next-day').find((d) => d.getAttribute('data-date') === '2026-10-10')!
    expect(sat.tagName).toBe('BUTTON')
    // A day with nothing more to say isn't a button.
    expect(screen.getAllByTestId('davening-next-day').find((d) => d.getAttribute('data-date') === '2026-10-12')!.tagName).toBe('DIV')
    fireEvent.click(sat)
    const sheet = screen.getByTestId('davening-day-sheet')
    expect(sheet).toHaveTextContent('Shacharis 9:00 AMKiddush after davening')
    // On a computer, a box beside the row (RowPopover, Dec 16), headed by
    // the date; the shul's name is the page's own heading beside it.
    const box = screen.getByTestId('row-popover')
    expect(within(box).getByRole('heading')).toHaveTextContent('Saturday, Oct 10')
    expect(box).not.toHaveTextContent('Mekor Habracha')
    expect(box).not.toHaveAttribute('aria-modal')
    // Board "Tapping a minyan on the board" (Dec 16): when that day was
    // checked, and, being on the shul's page already, no way to it or
    // Directions (the page has them).
    expect(within(sheet).getByTestId('day-sheet-checked')).toHaveTextContent(/^Checked Oct \d+/)
    expect(within(sheet).queryByTestId('day-sheet-shul')).not.toBeInTheDocument()
    expect(within(sheet).queryByTestId('day-sheet-directions')).not.toBeInTheDocument()
    // Its own row again closes it, as a menu's button does (Dec 17).
    fireEvent.click(sat)
    expect(screen.queryByTestId('davening-day-sheet')).not.toBeInTheDocument()
  })

  // The user, Dec 20: "yes" to one 7-day list like Google Maps. A week
  // posted or not, no "Usual weekly schedule" under it; before the page
  // knows the time (the server's HTML) the usual boxes are all there is.
  it('no usual weekly schedule under it, a week posted or not; the usual boxes only before the time is known', () => {
    show([...before, bereishis])
    expect(screen.queryByTestId('davening-usual-fold')).not.toBeInTheDocument()
    expect(screen.queryByTestId('davening-weekday')).not.toBeInTheDocument()
    expect(screen.queryByTestId('davening-shabbos')).not.toBeInTheDocument()
    expect(screen.queryByTestId('davening-folded')).not.toBeInTheDocument()
    cleanup()
    usualBoxes()
    show([...before, bereishis])
    expect(screen.queryByTestId('davening-next-days')).not.toBeInTheDocument()
    expect(screen.getByTestId('davening-shabbos')).toHaveTextContent('Shacharis9:15 AM')
    expect(screen.getByTestId('davening-weekday')).toHaveTextContent('6:45 AM')
  })

  // The user, Dec 16: "Checked" and a date, as Shtetly says it; the source
  // is the admin's. A week from their website reads the same as any.
  it('a week from their website says only when it was checked', () => {
    const site = weekPost('Times for Oct 4 – Oct 10', '2026-10-04', '2026-10-10', { postedBy: 'website', postedAt: '2026-10-07T15:00:00.000Z' })
    show([site])
    expect(foot()).toHaveTextContent(/^Checked Oct 7/)
    expect(screen.getByTestId('davening-next-days')).not.toHaveTextContent(/website|Confirmed/)
  })

  // Nov 10, Mekor: Friday night from a person's week, Shabbos morning from
  // a one-day post off their website. Edit opened only the first.
  it('Edit opens every post the band shows a time from', () => {
    const onEditBox = vi.fn()
    const person = { ...weekPost('Times for Oct 4 – Oct 9', '2026-10-04', '2026-10-09', { postedAt: '2026-10-06T15:00:00.000Z' }), minyanim: [{ id: 'p1', tefillah: 'mincha_maariv', on: ['2026-10-09'], time: '7:00pm' }] }
    const site = { ...weekPost('Times for Oct 10', '2026-10-10', '2026-10-10', { postedBy: 'website', postedAt: '2026-10-07T15:00:00.000Z' }), minyanim: [{ id: 's1', tefillah: 'shacharis', on: ['2026-10-10'], time: '9:15pm' }] }
    show([...before, person, site], { onEditBox })
    expect(days()).toContain('Sat 10Shacharis 9:15 PM')
    fireEvent.click(within(screen.getByTestId('davening-next-days')).getByTestId('box-edit-button'))
    expect(onEditBox).toHaveBeenCalledWith('this_week', 'This week’s schedule', expect.arrayContaining(['Times for Oct 4 – Oct 9', 'Times for Oct 10']))
  })

  // Oct 23: "we know that there is no schedule this week".
  it('their calendar’s week with nothing in it: No minyan through its last day', () => {
    const none = { ...weekPost('Times for Oct 4 – Oct 10', '2026-10-04', '2026-10-10', { postedBy: 'website', whole: true, postedAt: '2026-10-07T15:00:00.000Z' }), minyanim: [] }
    show([...before, none])
    expect(days().slice(0, 3)).toEqual(['Today–SatNo minyan', 'Sun 11No minyan', 'Mon 12Shacharis 6:45 AM'])
  })

  // BZBI: a pasted week to Thursday. A day the week covers and gives no
  // minyan has none, never its usual times put in.
  it('a day the week covers and gives nothing has no minyan; past its end, the usual times', () => {
    const rows = [...usual, { id: 'e', tefillah: 'shacharis', days: ['fri'], time: '7:30am' }]
    const pasted = {
      ...weekPost('Times for Oct 2 – Oct 8', '2026-10-02', '2026-10-08', { whole: true }),
      minyanim: [{ id: 'p1', tefillah: 'shacharis', on: ['2026-10-05', '2026-10-08'], time: '6:50am' }],
    }
    show([pasted], { rows, at: '2026-10-06T10:00:00-04:00' })
    expect(days()).toEqual([
      'Today–WedNo minyan',
      'Thu 8Shacharis 6:50 AM',
      'Fri 9Shacharis 7:30 AMMincha & Maariv at candle lighting',
      'Sat 10Shacharis 9:15 AM',
      'Sun 11No minyan',
      'Mon 12Shacharis 6:45 AM',
    ])
  })

  // The user, Nov 5: "no borrowing". A week's minyan is sign-up only when
  // the week says so.
  it('the week’s minyanim take no sign-up group or join link from the usual ones', () => {
    const group = { link: 'https://chat.whatsapp.com/Mekor' }
    const ZOOM = 'https://upenn.zoom.us/j/97084263584'
    const rows = [{ id: 'c', tefillah: 'shacharis', days: ['mon', 'thu'], time: '6:45am', signUp: group, joinLink: ZOOM }]
    const week = { ...weekPost('Times for Oct 4 – Oct 10', '2026-10-04', '2026-10-10'), minyanim: [{ id: 'w1', tefillah: 'shacharis', on: ['2026-10-08'], time: '6:45am' }] }
    show([week], { rows, at: '2026-10-06T10:00:00-04:00' })
    const thu = screen.getAllByTestId('davening-next-day').find((d) => d.getAttribute('data-date') === '2026-10-08')!
    // Plain: no Sign-up or Online mark, nothing to open.
    expect(thu.textContent).toBe('Thu 8Shacharis 6:45 AM')
    expect(thu.tagName).toBe('DIV')
    // Monday's usual 6:45, a day past the week, keeps its own group.
    const mon = screen.getAllByTestId('davening-next-day').find((d) => d.getAttribute('data-date') === '2026-10-12')!
    expect(mon.textContent).toBe('Mon 12Shacharis 6:45 AMSign-upOnline')
    // Its button is also in the day's sheet (Dec 20).
    fireEvent.click(mon)
    expect(within(screen.getByTestId('davening-day-sheet')).getByRole('link', { name: 'Say you’re coming' })).toHaveAttribute('href', 'https://chat.whatsapp.com/Mekor')
  })

  // The user, Dec 22: "a tag for minyanim that aren't all the time".
  it('a minyan held some weeks: a Some weeks mark on its line, its own words in its day', () => {
    const rows = [
      { id: 'f', tefillah: 'kabbalas_shabbos', days: ['fri'], time: '6:30pm', notes: 'We hold two hybrid Friday night services per month.' },
      { id: 's', tefillah: 'shacharis', days: ['sat'], time: '10:00am' },
    ]
    show([], { rows, at: '2026-10-06T10:00:00-04:00' })
    const fri = screen.getAllByTestId('davening-next-day').find((d) => d.getAttribute('data-date') === '2026-10-09')!
    expect(within(fri).getByTestId('next-day-mark')).toHaveTextContent('Some weeks')
    // A minyan held every week has no mark.
    const sat = screen.getAllByTestId('davening-next-day').find((d) => d.getAttribute('data-date') === '2026-10-10')!
    expect(within(sat).queryByTestId('next-day-mark')).not.toBeInTheDocument()
    fireEvent.click(fri)
    expect(screen.getByTestId('davening-day-sheet')).toHaveTextContent('We hold two hybrid Friday night services per month.')
  })

  it('a week’s own join link: an Online mark on its line, the link in its day', () => {
    const ZOOM = 'https://upenn.zoom.us/j/97084263584'
    const week = { ...weekPost('Times for Oct 4 – Oct 10', '2026-10-04', '2026-10-10'), minyanim: [{ id: 'w1', tefillah: 'shacharis', on: ['2026-10-08'], time: '8:10am', joinLink: ZOOM }] }
    show([week], { at: '2026-10-06T10:00:00-04:00' })
    const thu = screen.getAllByTestId('davening-next-day').find((d) => d.getAttribute('data-date') === '2026-10-08')!
    expect(within(thu).getByTestId('next-day-mark')).toHaveTextContent('Online')
    expect(within(screen.getByTestId('davening-next-days')).queryByRole('link', { name: /on Zoom/ })).not.toBeInTheDocument()
    fireEvent.click(thu)
    const link = within(screen.getByTestId('davening-day-sheet')).getByRole('link', { name: /on Zoom/ })
    expect(link).toHaveAttribute('href', ZOOM)
    expect(link).toHaveAttribute('target', '_blank')
  })
})

// Oct 20: a calendar's dated service (Rodeph Shalom's Thursday minyan) is
// an addition: it's in the list on its day, beside the usual times, which
// are marked as such in its band. Next week's isn't.
describe('this week’s one-day additions (Oct 20)', () => {
  afterEach(() => vi.useRealTimers())
  const usual = [
    { id: 'm1', tefillah: 'shacharis', days: ['thu'], time: '7:00am' },
    { id: 'm2', tefillah: 'shacharis', days: ['sat'], time: '10:45am' },
    { id: 'm3', tefillah: 'kabbalas_shabbos', days: ['fri'], time: '6:00pm' },
  ]
  const day = (date: string, name: string, extra: object = {}) => ({
    id: date, name, from: date, to: date, mode: 'add', postedBy: 'website',
    minyanim: [{ id: `${date}m`, tefillah: 'shacharis', on: [date], time: '8:10 AM' }], ...extra,
  })
  const thursdays = [day('2026-10-08', 'Thu Oct 8'), day('2026-10-15', 'Thu Oct 15')]
  const show = (at: string, schedules: unknown[], onEditBox?: () => void) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(at))
    const shul = makeListing({ id: 'k', name: 'Congregation Rodeph Shalom', category: 'synagogue', minyanim: usual, minyanim_schedules: schedules })
    renderWithProviders(<DaveningCard item={shul} minyanim={usual} schedules={schedules} category={shuls} onEditBox={onEditBox} />, { content: { categories: [shuls] } })
  }

  it('on its day, beside the usual time, with nothing marking either; not next week’s', () => {
    show('2026-10-06T10:00:00-04:00', thursdays) // Tue Oct 6
    expect(nextDays()).toContain('Thu 8Shacharis 7:00 AMShacharis 8:10 AM')
    expect(screen.getByTestId('davening-next-days')).not.toHaveTextContent('Thu 15')
    expect(screen.queryByTestId('davening-special-box')).not.toBeInTheDocument()
  })

  it('after havdalah, the week ahead’s', () => {
    show('2026-10-10T19:30:00-04:00', thursdays)
    expect(nextDays()).toContain('Thu 15Shacharis 7:00 AMShacharis 8:10 AM')
  })

  it('sits beside a Yom Tov schedule’s times in the one list, the same day', () => {
    show('2026-10-01T10:00:00-04:00', [sukkos, day('2026-10-01', 'Thu Oct 1')]) // Chol HaMoed
    expect(screen.queryByTestId('davening-special-box')).not.toBeInTheDocument()
    expect(nextDays()[0]).toContain('Shacharis 8:10 AM')
    expect(nextDays()[0]).toContain('Holiday times')
  })

  it('the list’s Edit opens it', () => {
    const onEditBox = vi.fn()
    show('2026-10-06T10:00:00-04:00', [day('2026-10-08', 'Thu Oct 8')], onEditBox)
    fireEvent.click(within(screen.getByTestId('davening-next-days')).getByRole('button', { name: 'Edit' }))
    expect(onEditBox).toHaveBeenCalledWith('this_week', 'This week’s schedule', ['2026-10-08'])
  })
})

// Oct 20: "There's only one schedule for a given week": a newsletter's week
// and one read off the website are one list, the newsletter's times on any
// day both give.
describe('one week, from the newsletter and the website (Oct 20)', () => {
  afterEach(() => vi.useRealTimers())
  const usual = [
    { id: 'u1', tefillah: 'shacharis', days: ['sat'], time: '9:15am' },
    { id: 'u2', tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu'], time: '6:45am' },
  ]
  const website = {
    id: 'site', name: 'Times for Oct 6 – Oct 10', from: '2026-10-06', to: '2026-10-10', mode: 'replace', kind: 'week', postedBy: 'website', whole: true, postedAt: '2026-10-05T18:00:00.000Z',
    minyanim: [
      { id: 's1', tefillah: 'shacharis', on: ['2026-10-06', '2026-10-07'], time: '7:00am' },
      { id: 's2', tefillah: 'shacharis', on: ['2026-10-10'], time: '9:30am' },
    ],
  }
  const newsletter = {
    id: 'news', name: 'Shabbos Bereishis', from: '2026-10-09', to: '2026-10-10', mode: 'replace', kind: 'week', postedAt: '2026-10-05T18:00:00.000Z',
    minyanim: [
      { id: 'n1', tefillah: 'kabbalas_shabbos', on: ['2026-10-09'], time: '6:10pm' },
      { id: 'n2', tefillah: 'shacharis', on: ['2026-10-10'], time: '9:00am' },
    ],
  }
  const show = (schedules: unknown[], onEditBox?: () => void) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-06T10:00:00-04:00')) // Tue Oct 6
    const shul = makeListing({ id: 'k', name: 'Mekor Habracha', category: 'synagogue', minyanim: usual, minyanim_schedules: schedules })
    renderWithProviders(<DaveningCard item={shul} minyanim={usual} schedules={schedules} category={shuls} onEditBox={onEditBox} />, { content: { categories: [shuls] } })
  }

  it('is one list, day by day, the newsletter’s times on the day both give', () => {
    show([website, newsletter])
    expect(nextDays().slice(0, 5)).toEqual([
      'TodayShacharis 7:00 AM',
      'Wed 7Shacharis 7:00 AM',
      'Thu 8No minyan',
      'Fri 9Kabbalas Shabbos 6:10 PM',
      'Sat 10Shacharis 9:00 AM',
    ])
  })

  it('its Edit opens both weeks', () => {
    const onEditBox = vi.fn()
    show([website, newsletter], onEditBox)
    fireEvent.click(within(screen.getByTestId('davening-next-days')).getByTestId('box-edit-button'))
    expect(onEditBox).toHaveBeenLastCalledWith('this_week', 'This week’s schedule', expect.arrayContaining(['news', 'site']))
  })
})

// Oct 6 (migration 072): each box its own date, and “Update their times”
// beside it, opening in that box. Someone who only davens there on Shabbos
// can vouch for Shabbos without vouching for Shacharis.
describe('a date per box (Oct 6)', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })
  const times = [
    { id: 'a', tefillah: 'shacharis', days: ['mon', 'thu'], time: '6:45am' },
    { id: 'b', tefillah: 'shacharis', days: ['sat'], time: '9:15am' },
  ]
  const show = (over: object = {}) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-06T17:30:00-04:00'))
    const shul = makeListing({ id: '0b6c4c1e-2f55-4a8e-9d57-3b7f0d6f4a21', name: 'Mekor Habracha', category: 'synagogue', minyanim: times, ...over })
    usualBoxes()
    renderWithProviders(<DaveningCard item={shul} minyanim={times} category={shuls} />, { content: { categories: [shuls] } })
  }

  it('each box says when its own times were confirmed, the listing’s date where that’s later', () => {
    show({ confirmedAt: '2026-08-20T12:00:00Z', sectionConfirmed: { shabbos: '2026-09-29T12:00:00Z' } })
    // Nov 19 (board 7e): under its box, the line needn't name the times.
    expect(within(screen.getByTestId('davening-weekday')).getByTestId('freshness')).toHaveTextContent(/^Checked Aug 20\./)
    expect(within(screen.getByTestId('davening-shabbos')).getByTestId('freshness')).toHaveTextContent(/^Checked Sep 29\./)
  })

  it('“Yes” confirms that box’s times alone', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ok: true, confirmedAt: '2026-10-06T21:30:00Z' }), { status: 200 }))
    show()
    fireEvent.click(within(screen.getByTestId('davening-shabbos')).getByRole('button', { name: 'Yes' }))
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]!.body))).toEqual({ section: 'shabbos' })
  })

  it('“Update their times” sits beside the date and opens in that box; there’s no separate button at the end', () => {
    show()
    // One beside each box's date (no list yet, before the time is known).
    expect(screen.getAllByRole('button', { name: 'Update their times' })).toHaveLength(2)
    fireEvent.click(within(screen.getByTestId('davening-weekday')).getByRole('button', { name: 'Update their times' }))
    expect(within(screen.getByTestId('davening-weekday')).getByTestId('update-times')).toBeInTheDocument()
    expect(screen.queryByTestId('davening-confirm')).not.toBeInTheDocument()
  })
})

// Oct 6: on a category page, “Update their times” opens the regular “+ Add”
// box about the shul, asking for their schedule: one way to send times
// everywhere. It was a second box, inside the listing's, with a choice to
// make first. Where there's no box (the Map), it still opens in place.
describe('“Update their times” on a category page', () => {
  afterEach(() => vi.useRealTimers())
  const times = [
    { id: 'a', tefillah: 'shacharis', days: ['mon', 'thu'], time: '6:45am' },
    { id: 'b', tefillah: 'shacharis', days: ['sat'], time: '9:15am' },
  ]

  it('opens the regular box about the shul, asking for their schedule; nothing opens inside the listing', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-06T17:30:00-04:00'))
    const tellAbout = vi.fn()
    const shul = makeListing({ id: 'k', name: 'Mekor Habracha', category: 'synagogue', minyanim: times })
    renderWithProviders(
      <TellAboutContext.Provider value={tellAbout}>
        <DaveningCard item={shul} minyanim={times} category={shuls} />
      </TellAboutContext.Provider>,
      { content: { categories: [shuls] } },
    )
    // Under the next seven days, the one schedule (Dec 20).
    fireEvent.click(within(screen.getByTestId('davening-next-days')).getByRole('button', { name: 'Update their times' }))
    expect(tellAbout).toHaveBeenCalledWith(shul, undefined, { times: true })
    expect(screen.queryByTestId('update-times')).not.toBeInTheDocument()
  })
})

// Oct 16: a minyan that only runs on days enough people sign up in its
// WhatsApp group. Its time is marked where it's shown, and tapping it opens
// the day's sheet, which says so and has one button to its group (or
// someone to text, for an invite-only group). The box that named them under
// the times is gone (the user, Dec 20: "Yes, take it off"), except on top of
// a place where every minyan is one.
describe('a minyan that only runs when enough sign up (Oct 16)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-06T09:00:00-04:00')) // Tue, no festival
  })
  afterEach(() => vi.useRealTimers())
  const show = (times: unknown[]) => {
    const shul = makeListing({ id: 'k', name: 'Center City Beth Am', category: 'synagogue', minyanim: times })
    renderWithProviders(<DaveningCard item={shul} minyanim={times} category={shuls} />, { content: { categories: [shuls] } })
  }
  const lateMaariv = { id: 'l', tefillah: 'maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: '9:45pm', signUp: { link: 'https://chat.whatsapp.com/Late1' } }

  // The day the sheet opens on: Tuesday Oct 6, today.
  const openToday = () => {
    const tue = screen.getAllByTestId('davening-next-day').find((d) => d.getAttribute('data-date') === '2026-10-06')!
    fireEvent.click(tue)
    return screen.getByTestId('davening-day-sheet')
  }

  it('one of several: its time marked, no box under the list, the button in the day’s sheet', () => {
    show([...minyanim, lateMaariv])
    expect(screen.queryByTestId('sign-up-box')).not.toBeInTheDocument()
    const tue = screen.getAllByTestId('davening-next-day').find((d) => d.getAttribute('data-date') === '2026-10-06')!
    expect(tue).toHaveTextContent('Maariv 9:45 PMSign-up')
    const sheet = openToday()
    expect(sheet).toHaveTextContent('Runs only if enough people sign up.')
    const link = within(sheet).getByRole('link', { name: 'Say you’re coming' })
    expect(link).toHaveAttribute('href', 'https://chat.whatsapp.com/Late1')
    expect(link).toHaveAttribute('target', '_blank')
    // In the usual weekday table, as the server draws it (Dec 20).
    cleanup()
    usualBoxes()
    show([...minyanim, lateMaariv])
    expect(screen.queryByTestId('sign-up-box')).not.toBeInTheDocument()
    const marked = screen.getAllByTestId('sign-up-time')
    // A row a day, Sunday to Thursday (board 7e, Nov 19).
    expect(marked.map((m) => m.textContent)).toEqual(Array(5).fill('9:45 PM (check group first)'))
  })

  it('every minyan at the place: the box speaks for the place', () => {
    show([{ ...lateMaariv, days: ['mon', 'tue', 'wed', 'thu', 'fri'], tefillah: 'mincha', time: '1:15pm' }])
    expect(screen.getAllByTestId('sign-up-box'), 'one box, for the place, though Friday’s Mincha is in the Shabbos box').toHaveLength(1)
    expect(screen.getByTestId('sign-up-box')).toHaveTextContent(/^Check the group before you goIt only runs on days enough people sign up\.Say you’re coming$/)
  })

  it('an invite-only group: someone to text, the number written out', () => {
    show([...minyanim, { ...lateMaariv, signUp: { name: 'Moshe', phone: '215-555-0142' } }])
    const box = openToday()
    expect(within(box).getByRole('link', { name: 'Text Moshe to be added' })).toHaveAttribute('href', 'sms:2155550142')
    expect(box).toHaveTextContent('215-555-0142')
  })

  it('a link that isn’t a web link is never a button', () => {
    show([...minyanim, { ...lateMaariv, signUp: { link: 'javascript:alert(1)' } }])
    expect(within(openToday()).queryByRole('link', { name: /coming|Text/ })).not.toBeInTheDocument()
  })

  it('a regular shul has neither', () => {
    show(minyanim)
    expect(screen.queryByTestId('sign-up-box')).not.toBeInTheDocument()
    expect(screen.queryByTestId('sign-up-time')).not.toBeInTheDocument()
  })

  it('on Shabbos, the line carries the mark', () => {
    usualBoxes()
    show([...minyanim, { id: 's', tefillah: 'shacharis', days: ['sat'], time: '9:00am' }, { id: 'h', tefillah: 'shacharis', days: ['sat'], time: '7:30am', signUp: { link: 'https://chat.whatsapp.com/Hash' } }])
    expect(screen.getByTestId('davening-shabbos-lines')).toHaveTextContent('ShacharisCheck group first7:30 AM')
    expect(screen.queryByTestId('sign-up-box')).not.toBeInTheDocument()
  })

  // Oct 16 put one "All weekday times" box under a table whose times were
  // all sign-up, and marked none. With no box under the times (Dec 20),
  // each is marked, as anywhere else.
  it('every weekday time sign-up, but not Shabbos: each marked, no box', () => {
    const group = { link: 'https://chat.whatsapp.com/Week' }
    usualBoxes()
    show([
      { id: 'a', tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '7:00am', signUp: group },
      { id: 'b', tefillah: 'maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: '7:45pm', signUp: group },
      { id: 'c', tefillah: 'shacharis', days: ['sat'], time: '9:00am' },
    ])
    expect(screen.queryByTestId('sign-up-box')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('sign-up-time').length).toBeGreaterThan(0)
  })
})

// The user, Oct 22: Rodeph Shalom's Thursday minyan is on Zoom, and the
// listing never said so. "Join on Zoom" on the minyan's own row.
describe('a minyan people can join from home (Oct 22)', () => {
  const ZOOM = 'https://upenn.zoom.us/j/97084263584'
  const usual = [
    { id: 'k', tefillah: 'kabbalas_shabbos', days: ['fri'], time: '6:00pm' },
    { id: 't', tefillah: 'shacharis', days: ['thu'], time: '8:10 AM' },
  ]
  const show = (times: unknown[], schedules: unknown[] = []) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-22T07:00:00-04:00')) // Thu Oct 22
    const shul = makeListing({ id: 'rs', name: 'Congregation Rodeph Shalom', category: 'synagogue', minyanim: times, minyanim_schedules: schedules })
    renderWithProviders(<DaveningCard item={shul} minyanim={times} schedules={schedules} category={shuls} />, { content: { categories: [shuls] } })
  }
  afterEach(() => vi.useRealTimers())

  it('in the usual weekday table: under it, naming the minyan; and on a Shabbos line', () => {
    usualBoxes()
    show([{ ...usual[0], joinLink: 'https://www.youtube.com/@rodephshalom/live' }, { ...usual[1], joinLink: ZOOM }])
    expect(within(screen.getByTestId('davening-weekday')).getByRole('link', { name: 'Join Thu Shacharis on Zoom' })).toHaveAttribute('href', ZOOM)
    expect(within(screen.getByTestId('davening-shabbos-lines')).getByRole('link', { name: 'Watch on YouTube' })).toHaveAttribute('href', 'https://www.youtube.com/@rodephshalom/live')
  })

  it('a link that isn’t a web link is never a link', () => {
    show([{ ...usual[1], joinLink: 'javascript:alert(1)' }])
    expect(screen.queryByTestId('join-link')).not.toBeInTheDocument()
  })
})


// Dec 19, the user on Young Israel of Hollywood Beach's "Confirm by
// phone": "can we put the phone number there?" The listing's own number,
// as a link, after a note that sends you to the phone and gives none.
describe('a note that says to phone', () => {
  it("gives the shul's number after it, and nothing after any other note", () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-21T09:00:00-05:00'))
    const times = [
      { id: 'p1', tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '7:00am', notes: 'Confirm by phone. Minyan is not always a certainty.' },
      { id: 'p2', tefillah: 'mincha', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: '4:15pm', notes: 'In the small room' },
    ]
    const shul = makeListing({ id: 'hb', name: 'Shul', category: 'synagogue', phone: '9545551234', minyanim: times })
    usualBoxes()
    renderWithProviders(<DaveningCard item={shul} minyanim={times} category={shuls} />, { content: { categories: [shuls] } })
    const links = screen.getAllByRole('link', { name: '(954) 555-1234' })
    expect(links.length).toBeGreaterThan(0)
    for (const a of links) expect(a).toHaveAttribute('href', 'tel:9545551234')
    expect(screen.getByTestId('davening-weekday')).toHaveTextContent('confirm by phone. Minyan is not always a certainty. (954) 555-1234')
    vi.useRealTimers()
  })
})
