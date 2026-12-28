// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import { mockRouter } from '@/test/nextNavigationMock'
import MinyanimView, { minyanSheetKey, readMinyanSheetKey } from './MinyanimView'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/philly/synagogue',
  useSearchParams: () => new URLSearchParams(),
}))

// This week, as the calendar has it.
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
    },
  }),
}))

afterEach(() => cleanup())

const shuls = makeCategory({ id: 'synagogue', label: 'Synagogue', pluralLabel: 'Synagogues', detailFields: [{ key: 'minyanim', label: 'Davening Times', type: 'minyanim' }] })
const regular = [
  { id: 'r1', tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '7:00am' },
  { id: 'r2', tefillah: 'maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: '7:45pm' },
  { id: 'r3', tefillah: 'shacharis', days: ['sat'], time: '9:30am' },
]
const sukkos = {
  id: 's1',
  name: 'Sukkos 5787',
  from: '2026-09-26',
  to: '2026-10-04',
  mode: 'replace',
  minyanim: [
    { id: 'a', tefillah: 'mincha_maariv', on: ['chol_hamoed'], time: '6:30pm' },
    { id: 'b', tefillah: 'shacharis', on: ['yom_tov'], time: '9:00am', notes: 'Yizkor about 10:45' },
  ],
}
const mekor = makeListing({ id: 'mekor', name: 'Mekor Habracha', category: 'synagogue', minyanim: regular, minyanim_schedules: [sukkos], milesFromCenter: 1.3 })
const kesher = makeListing({ id: 'kesher', name: 'Kesher Israel', category: 'synagogue', minyanim: regular, milesFromCenter: 2.4 })
const view = (chosenDay: string | null = null) => renderWithProviders(<MinyanimView items={[mekor, kesher]} categoryId="synagogue" chosenDay={chosenDay} />, { content: { categories: [shuls] } })
/** A day's section by its date, and its rows: the first section by default. */
const section = (date: string) => document.querySelector<HTMLElement>(`[data-section="${date}"]`)!
const rowsIn = (at: number | HTMLElement = 0) => {
  const s = typeof at === 'number' ? document.querySelectorAll<HTMLElement>('[data-section]')[at] : at
  return within(s).getByTestId('minyanim-rows')
}
const rowsOf = (at: number | HTMLElement = 0) => within(rowsIn(at)).getAllByRole('listitem').map((li) => li.textContent)

describe('the Minyanim view (step 4)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-01T17:30:00-04:00')) // Thu, Chol HaMoed, 5:30 PM
  })
  afterEach(() => vi.useRealTimers())

  // Board F7 (Dec 16): one list across the week, today from now, each day
  // under its heading; the day tabs over it go to a day and hide nothing.
  it('one list across the week: the rest of today, then each day under its heading', () => {
    view()
    const headings = screen.getAllByTestId('minyanim-day-heading').map((h) => h.textContent)
    expect(headings.slice(0, 2)).toEqual(['Today · Oct 1 · Chol HaMoed', 'Tomorrow · Oct 2 · Hoshana Rabbah'])
    expect(headings).toContain('Shabbos · Oct 3 · Shemini Atzeres')
    expect(rowsOf(0)).toEqual([expect.stringMatching(/^6:30 PM/), expect.stringMatching(/^7:45 PM/)])
    expect(rowsOf(1)[0]).toMatch(/^7:00 AM/)
  })

  it('a tab for each day with minyanim, Today first, then Tomorrow, then each by name', () => {
    view()
    const tabs = within(screen.getByRole('group', { name: 'Days' })).getAllByRole('button')
    expect(tabs.map((t) => t.textContent)).toEqual(['Today', 'Tomorrow', 'Shabbos', 'Sun', 'Mon', 'Tue', 'Wed'])
    expect(tabs[0]).toHaveAttribute('aria-current', 'true')
    expect(tabs[0].className).toMatch(/font-bold/)
    expect(tabs[1]).not.toHaveAttribute('aria-current')
  })

  it('a tab tapped goes to its day, says so, and underlines it', () => {
    const chose = vi.fn()
    const scrolled: Element[] = []
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
      scrolled.push(this)
    })
    renderWithProviders(<MinyanimView items={[mekor, kesher]} categoryId="synagogue" onChooseDay={chose} />, { content: { categories: [shuls] } })
    fireEvent.click(screen.getByRole('button', { name: 'Shabbos' }))
    expect(chose).toHaveBeenLastCalledWith('sat')
    expect(scrolled.at(-1)).toHaveAttribute('data-section', '2026-10-03')
    expect(screen.getByRole('button', { name: 'Shabbos' })).toHaveAttribute('aria-current', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(chose).toHaveBeenLastCalledWith(null)
  })

  it('late at night: tomorrow’s heading, with no “Nothing more today” above it (Dec 14)', () => {
    vi.setSystemTime(new Date('2026-10-01T23:00:00-04:00')) // Thu, 11 PM
    view()
    expect(screen.queryByTestId('minyanim-answer')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('minyanim-day-heading')[0]).toHaveTextContent('Tomorrow · Oct 2 · Hoshana Rabbah')
    expect(screen.queryByRole('button', { name: 'Today' })).not.toBeInTheDocument()
  })

  it('late at night, “tonight” typed: today alone, and says it’s over', () => {
    vi.setSystemTime(new Date('2026-10-01T23:00:00-04:00')) // Thu, 11 PM
    renderWithProviders(<MinyanimView items={[mekor, kesher]} categoryId="synagogue" search="mincha tonight" />, { content: { categories: [shuls] } })
    expect(screen.getByTestId('minyanim-answer')).toHaveTextContent('No more Mincha today.')
    expect(screen.queryByTestId('minyanim-day-heading')).not.toBeInTheDocument()
  })

  // Dec 16: no "Show 1 earlier". A minyan that began within ten minutes
  // stays, marked, for someone walking in late.
  it('what has passed is gone, but a minyan that began within ten minutes stays, marked', () => {
    vi.setSystemTime(new Date('2026-10-01T18:36:00-04:00')) // 6:36 PM
    view()
    expect(screen.queryByRole('button', { name: /earlier/i })).not.toBeInTheDocument()
    const [first] = within(rowsIn(0)).getAllByRole('listitem')
    expect(within(first).getByTestId('minyan-started')).toHaveTextContent('started 6 min ago')
    cleanup()
    vi.setSystemTime(new Date('2026-10-01T18:41:00-04:00')) // 6:41 PM
    view()
    expect(rowsOf(0)).toEqual([expect.stringMatching(/^7:45 PM/)])
  })

  // Friday night is on Friday, as a calendar has it, and the Shabbos tab
  // is Shabbos day (the user, Dec 16). It used to fold Friday's Mincha and
  // Maariv under Shabbos.
  it('Friday night is on Friday; Shabbos is Shabbos day', () => {
    vi.setSystemTime(new Date('2026-10-06T12:00:00-04:00')) // Tue noon
    const friday = makeListing({ id: 'friday', name: 'Friday Shul', category: 'synagogue', minyanim: [...regular, { id: 'k', tefillah: 'kabbalas_shabbos', days: ['fri'], time: '6:15pm' }], milesFromCenter: 1 })
    renderWithProviders(<MinyanimView items={[friday]} categoryId="synagogue" />, { content: { categories: [shuls] } })
    const fri = section('2026-10-09')
    expect(within(fri).getByTestId('minyanim-day-heading')).toHaveTextContent('Fri · Oct 9')
    expect(rowsOf(fri)).toEqual([expect.stringMatching(/^7:00 AM/), expect.stringMatching(/^6:15 PM/)])
    const sat = section('2026-10-10')
    expect(within(sat).getByTestId('minyanim-day-heading')).toHaveTextContent('Shabbos · Oct 10')
    // Shabbos opens on its morning, not on Friday's evening.
    expect(rowsOf(sat)[0]).toMatch(/AM/)
  })

  // The week was built 24 hours at a time. Nov 1, 2026 has 25 (the clocks
  // go back), so just after midnight that week two steps landed on Sunday
  // and Monday was never shown (found 12:13 AM, Oct 27).
  it('reaches the right day in the week the clocks go back', () => {
    vi.setSystemTime(new Date('2026-10-27T00:13:00-04:00')) // Tue, just after midnight
    view()
    const headings = screen.getAllByTestId('minyanim-day-heading').map((h) => h.textContent)
    expect(headings).toContain('Sun · Nov 1')
    expect(headings).toContain('Mon · Nov 2')
  })

  // Board F12 (Dec 16): From now opens Go to; Go moves the list to that
  // time on the day being looked at. Nothing is hidden.
  it('Go to a time: the list goes there, and From says it; Now goes back', () => {
    const chose = vi.fn()
    const scrolled: Element[] = []
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
      scrolled.push(this)
    })
    renderWithProviders(<MinyanimView items={[mekor, kesher]} categoryId="synagogue" chosenTime="19:00" onChooseTime={chose} />, { content: { categories: [shuls] } })
    expect(screen.getByTestId('minyanim-from')).toHaveTextContent('From 7:00 pm')
    expect(rowsOf(0)).toEqual([expect.stringMatching(/^6:30 PM/), expect.stringMatching(/^7:45 PM/)])
    expect(scrolled.at(-1)).toHaveAttribute('data-minutes', String(19 * 60 + 45))
    cleanup()
    renderWithProviders(<MinyanimView items={[mekor, kesher]} categoryId="synagogue" chosenTime={null} onChooseTime={chose} />, { content: { categories: [shuls] } })
    expect(screen.getByTestId('minyanim-from')).toHaveTextContent('From now')
    expect(rowsOf(0)[0]).toMatch(/^6:30 PM/)
  })

  it('Go to on another day: that day’s first minyan from then', () => {
    const scrolled: Element[] = []
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
      scrolled.push(this)
    })
    renderWithProviders(<MinyanimView items={[mekor, kesher]} categoryId="synagogue" chosenDay="mon" chosenTime="08:00" onChooseTime={() => {}} />, { content: { categories: [shuls] } })
    const target = scrolled.at(-1)!
    expect(target).toHaveAttribute('data-minutes', String(19 * 60 + 45))
    expect(target.closest('[data-section]')).toHaveAttribute('data-section', '2026-10-05')
  })

  it('a row: the time in a tile, the shul and how far, the tefillah and how soon before its denomination', () => {
    renderWithProviders(<MinyanimView items={[mekor, kesher]} categoryId="synagogue" kindOf={(item) => (item.id === 'mekor' ? 'Orthodox' : 'Conservative')} />, { content: { categories: [shuls] } })
    const [first, second] = within(rowsIn()).getAllByRole('listitem')
    const time = within(first).getByTestId('minyan-time')
    expect(time).toHaveClass('h-13', 'w-13')
    expect(time).not.toContainElement(within(first).getByTestId('minyan-tefillah'))
    expect(within(first).getByTestId('minyan-tefillah')).toHaveTextContent('Mincha & Maariv in 60 min')
    expect(first).toHaveTextContent(/^6:30 PMMekor Habracha1\.3 miMincha & Maariv in 60 min·Orthodox·Sukkos times$/)
    expect(second).toHaveTextContent(/^7:45 PMKesher Israel2\.4 miMaariv·Conservative/)
    expect(within(rowsIn(1)).queryByTestId('minyan-soon')).not.toBeInTheDocument()
    expect(rowsIn(section('2026-10-03'))).not.toHaveTextContent('Yizkor')
  })

  it('a minyan hovered lights its shul on the map, as a shul’s own row does', () => {
    const onHoverShul = vi.fn()
    renderWithProviders(<MinyanimView items={[mekor, kesher]} categoryId="synagogue" onHoverShul={onHoverShul} />, { content: { categories: [shuls] } })
    const [first] = within(rowsIn()).getAllByRole('listitem')
    fireEvent.mouseMove(first, { movementX: 2, movementY: 1 })
    expect(onHoverShul).toHaveBeenLastCalledWith('mekor')
    fireEvent.mouseLeave(first)
    expect(onHoverShul).toHaveBeenLastCalledWith(null)
  })

  // No sentence over the list (Oct 13): the first row is the next minyan.
  it('today: the next minyan first, then each with whose times they are', () => {
    view()
    expect(screen.queryByTestId('minyanim-answer')).not.toBeInTheDocument()
    expect(within(section('2026-10-01')).getByText(/1 of 2 shuls/)).toBeInTheDocument()
    expect(rowsOf(0)).toEqual(['6:30 PMMekor Habracha1.3 miMincha & Maariv in 60 min·Sukkos times', '7:45 PMKesher Israel2.4 miMaarivRegular times · Sukkos not posted'])
  })

  it('a Yom Tov: posted times listed; the regular times of shuls that haven’t posted folded into one note', () => {
    view()
    const sat = section('2026-10-03')
    expect(rowsOf(sat).at(-1)).toBe('9:00 AMMekor Habracha1.3 miShacharis·Sukkos times')
    const note = within(sat).getByTestId('minyanim-not-posted')
    expect(note).toHaveTextContent('Not posted for Shemini Atzeres · 1 shul')
    expect(note).toHaveTextContent('Their regular times may not apply. Kesher Israel')
    expect(note).not.toHaveTextContent('9:30')
    // A day with nothing posted at all is its note alone.
    cleanup()
    renderWithProviders(<MinyanimView items={[kesher]} categoryId="synagogue" />, { content: { categories: [shuls] } })
    const sun = section('2026-10-04')
    expect(within(sun).queryByTestId('minyanim-rows')).not.toBeInTheDocument()
    const again = within(sun).getByTestId('minyanim-not-posted')
    expect(again).toHaveTextContent('Not posted for Simchas Torah · 1 shul')
    fireEvent.click(within(again).getByRole('button', { name: 'Their regular times' }))
    expect(again).toHaveTextContent('Kesher Israel')
  })

  it('folded regular times open on asking', () => {
    view()
    const note = within(section('2026-10-03')).getByTestId('minyanim-not-posted')
    fireEvent.click(within(note).getByRole('button', { name: 'Their regular times' }))
    expect(note).toHaveTextContent(/9:30 AMKesher Israel/)
  })

  it('each minyan opens its shul’s own page', () => {
    view()
    expect(within(rowsIn()).getAllByRole('link')[0]).toHaveAttribute('href', expect.stringMatching(/^\/[^/]+\/synagogue\/mekor-habracha/))
  })

  // Board M4 (Dec 14): no box. The rows sit open on the page, as the
  // Synagogues list beside them does ("do we want this box around them?").
  it('lists the minyanim open on the page, with no box', () => {
    view()
    const box = screen.getByTestId('minyanim-box')
    expect(box.className).not.toMatch(/\bbg-white\b|\brounded-2xl\b|\bborder\b/)
  })
})

describe('the Minyanim tab’s search (the user’s note 4)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-01T17:30:00-04:00')) // Thu, Chol HaMoed, 5:30 PM
  })
  afterEach(() => vi.useRealTimers())
  const searched = (search: string, more: object = {}) =>
    renderWithProviders(<MinyanimView items={[mekor, kesher]} categoryId="synagogue" search={search} {...more} />, { content: { categories: [shuls] } })

  it('a tefillah narrows the minyanim; a sentence only says why there are none', () => {
    searched('maariv')
    expect(screen.queryByTestId('minyanim-answer')).not.toBeInTheDocument()
    expect(within(rowsIn()).getAllByRole('link').map((a) => a.textContent)).toEqual([
      expect.stringMatching(/^6:30 PMMekor Habracha1\.3 miMincha & Maariv in 60 min/),
      expect.stringMatching(/Kesher Israel/),
    ])
    cleanup()
    // Today's are over: tomorrow's follow under their heading, with no
    // "No more Shacharis today." first (Dec 14).
    searched('shacharis')
    expect(screen.queryByTestId('minyanim-answer')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('minyanim-day-heading')[0]).toHaveTextContent('Tomorrow · Oct 2')
    expect(rowsOf(0).every((r) => r?.includes('Shacharis'))).toBe(true)
  })

  it('a part of the day typed reads as typed; a Yom Tov nobody has posted for says so', () => {
    searched('Shabbos morning')
    expect(screen.queryByTestId('minyanim-answer')).not.toBeInTheDocument()
    expect(within(rowsIn(section('2026-10-03'))).getAllByRole('link')[0]).toHaveTextContent(/^9:00 AMMekor Habracha1\.3 miShacharis/)
    cleanup()
    renderWithProviders(<MinyanimView items={[kesher]} categoryId="synagogue" search="Shabbos morning" />, { content: { categories: [shuls] } })
    expect(within(section('2026-10-03')).getByTestId('minyanim-not-posted')).toHaveTextContent('Not posted for Shemini Atzeres')
  })

  it('a day typed goes to that day; a tab tapped wins', () => {
    const scrolled: Element[] = []
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
      scrolled.push(this)
    })
    searched('shabbos')
    expect(scrolled.at(-1)).toHaveAttribute('data-section', '2026-10-03')
    expect(screen.getByRole('button', { name: 'Shabbos' })).toHaveAttribute('aria-current', 'true')
    cleanup()
    searched('shabbos', { chosenDay: 'fri' })
    expect(scrolled.at(-1)).toHaveAttribute('data-section', '2026-10-02')
    cleanup()
    searched('hoshana rabbah')
    expect(scrolled.at(-1)).toHaveAttribute('data-section', '2026-10-02')
  })

  it('a time typed moves the board to it (job 13)', () => {
    const scrolled: Element[] = []
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
      scrolled.push(this)
    })
    renderWithProviders(<MinyanimView items={[mekor, kesher]} categoryId="synagogue" search="maariv 7:30" onChooseTime={() => {}} />, { content: { categories: [shuls] } })
    expect(screen.getByTestId('minyanim-from')).toHaveTextContent('From 7:30 pm')
    expect(scrolled.at(-1)).toHaveTextContent(/^7:45 PM.*Kesher/)
  })

  it('a shul’s name shows its minyanim; a name nobody has says so', () => {
    searched('kesher')
    const rows = within(rowsIn()).getAllByRole('link').map((a) => a.textContent)
    expect(rows).toEqual([expect.stringContaining('Kesher Israel')])
    cleanup()
    searched('xyzzy')
    expect(screen.getByTestId('minyanim-answer')).toHaveTextContent('No shul in the guide matches “xyzzy”.')
  })

  // Dec 14: the list's foot adds nothing; adding goes through Tell us,
  // as every other category does (the user: "both can be removed").
  it('ends with the minyanim: no “+ Add a minyan” row', () => {
    searched('mincha', { canAdd: true })
    expect(rowsIn()).toBeInTheDocument()
    expect(screen.queryByTestId('add-minyan')).not.toBeInTheDocument()
    expect(screen.queryByText(/^Add a /)).not.toBeInTheDocument()
  })

  it('on a Yom Tov, “Add their times” beside each shul that hasn’t posted', () => {
    searched('', { canAdd: true })
    const list = within(section('2026-10-03')).getByTestId('not-posted-shuls')
    expect(list).toHaveTextContent('Kesher Israel · 2.4 mi')
    fireEvent.click(within(list).getByRole('button', { name: 'Add their times' }))
    expect(within(list).getByTestId('add-schedule')).toBeInTheDocument()
  })
})


// Oct 16: a minyan that only runs when enough sign up is listed in time
// order like the rest, marked, so nobody walks over without checking.
describe('a minyan that only runs when enough sign up', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-06T12:00:00-04:00')) // Tue, noon
  })
  afterEach(() => vi.useRealTimers())

  // Dec 14, the user: "can we take off check group first and times not
  // confirmed by anyone yet for now? I feel like that's clutter". The
  // shul's own page still marks it, beside where to sign up.
  it('is not marked “Check group first” on the row, for now', () => {
    const market = makeListing({
      id: 'market',
      name: 'Market Street Mincha',
      category: 'synagogue',
      minyanim: [{ id: 'm1', tefillah: 'mincha', days: ['mon', 'tue', 'wed', 'thu'], time: '1:15pm', signUp: { link: 'https://chat.whatsapp.com/Mkt' } }],
      milesFromCenter: 0.2,
    })
    renderWithProviders(<MinyanimView items={[market, kesher]} categoryId="synagogue" />, { content: { categories: [shuls] } })
    const rows = within(rowsIn()).getAllByRole('listitem')
    const mincha = rows.find((r) => r.textContent?.includes('Market Street Mincha'))!
    expect(mincha).toHaveTextContent('1:15 PM')
    expect(within(mincha).queryByTestId('sign-up-mark')).not.toBeInTheDocument()
    expect(mincha).not.toHaveTextContent(/check group first/i)
  })

  // Oct 19: Mekor's week, approved as "Shabbat Schedule", listed its Tuesday
  // Maariv as "Shabbat Schedule times". Not with the usual one's WhatsApp
  // group either (the user, Nov 5: "no borrowing").
  // Until Dec 24 the row said "this week's times" in green, and a usual
  // time said nothing (the user: "should we do the same checked with date
  // like the other rows?").
  it('a week the shul sent out: no words for where the time came from, and no usual minyan’s group', () => {
    const group = { link: 'https://chat.whatsapp.com/Mekor' }
    const shul = makeListing({
      id: 'mekor',
      name: 'Mekor Habracha',
      category: 'synagogue',
      minyanim: [{ id: 'u1', tefillah: 'mincha_maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: '6:30pm', signUp: group }],
      minyanim_schedules: [
        { id: 'w', kind: 'week', name: 'Shabbat Schedule', from: '2026-10-04', to: '2026-10-08', mode: 'replace', minyanim: [{ id: 'w1', tefillah: 'mincha_maariv', on: ['2026-10-06'], time: '5:55pm' }] },
      ],
      milesFromCenter: 1.3,
    })
    renderWithProviders(<MinyanimView items={[shul]} categoryId="synagogue" />, { content: { categories: [shuls] } })
    const row = within(rowsIn()).getAllByRole('listitem')[0]
    expect(row).toHaveTextContent('5:55')
    expect(within(row).queryByTestId('minyan-whose')).not.toBeInTheDocument()
    expect(row).not.toHaveTextContent(/this week/i)
    expect(within(row).queryByTestId('sign-up-mark')).not.toBeInTheDocument()
  })

  it('every row says when its shul’s times were checked, a posted week’s or the usual ones, the same quiet way', () => {
    const usual = makeListing({
      id: 'usual',
      name: 'Usual Shul',
      category: 'synagogue',
      minyanim: [{ id: 'u1', tefillah: 'mincha_maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: '6:30pm' }],
      sectionConfirmed: { weekday: '2026-09-14T12:00:00Z' },
      milesFromCenter: 1,
    })
    const week = makeListing({
      id: 'week',
      name: 'Week Shul',
      category: 'synagogue',
      minyanim: [{ id: 'u1', tefillah: 'mincha_maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: '6:40pm' }],
      minyanim_schedules: [
        { id: 'w', kind: 'week', name: 'Shabbat Schedule', from: '2026-10-04', to: '2026-10-08', mode: 'replace', minyanim: [{ id: 'w1', tefillah: 'mincha_maariv', on: ['2026-10-06'], time: '5:55pm' }] },
      ],
      sectionConfirmed: { weekday: '2026-09-01T12:00:00Z', week: '2026-10-05T12:00:00Z' },
      milesFromCenter: 2,
    })
    const unchecked = makeListing({ id: 'none', name: 'Undated Shul', category: 'synagogue', minyanim: [{ id: 'u1', tefillah: 'mincha_maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: '7:00pm' }], milesFromCenter: 3 })
    renderWithProviders(<MinyanimView items={[usual, week, unchecked]} categoryId="synagogue" />, { content: { categories: [shuls] } })
    const rowOf = (name: string) => within(rowsIn()).getAllByRole('listitem').find((li) => li.textContent!.includes(name))!
    expect(within(rowOf('Usual Shul')).getByTestId('row-checked')).toHaveTextContent('Checked Sep 14')
    expect(within(rowOf('Week Shul')).getByTestId('row-checked')).toHaveTextContent('Checked Oct 5')
    // A shul nothing dates has no line, as a place's row hasn't.
    expect(within(rowOf('Undated Shul')).queryByTestId('row-checked')).not.toBeInTheDocument()
  })

  // Board M1 A gave a usual time nobody checked a third line; taken off
  // for now (the user, Dec 14: "clutter that we need to figure out").
  it('a usual time nobody checked has no third line, for now', () => {
    renderWithProviders(<MinyanimView items={[kesher]} categoryId="synagogue" />, { content: { categories: [shuls] } })
    const rows = rowsIn()
    expect(within(rows).queryByTestId('minyan-whose')).not.toBeInTheDocument()
    expect(rows).not.toHaveTextContent(/not confirmed/i)
  })

})

// Dec 16, board "Tapping a minyan on the board": a minyan tapped on the
// board opens its day at its shul in a sheet over the board, rather than
// the shul's page with a box at the top. The sheet is in the address.
describe('a minyan tapped on the board', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-06T12:00:00-04:00')) // Tue, noon
  })
  afterEach(() => vi.useRealTimers())

  const signUpShul = makeListing({
    id: 'market',
    name: 'Market Street Mincha',
    category: 'synagogue',
    minyanim: [{ id: 'm1', tefillah: 'mincha', days: ['mon', 'tue', 'wed', 'thu'], time: '1:15pm', signUp: { link: 'https://chat.whatsapp.com/Mkt' } }],
    milesFromCenter: 0.2,
  })
  const online = makeListing({
    id: 'zoomshul',
    name: 'Zoom Shul',
    category: 'synagogue',
    minyanim: [{ id: 'z1', tefillah: 'mincha', days: ['mon', 'tue', 'wed', 'thu'], time: '2:00pm', joinLink: 'https://zoom.us/j/123' }],
    milesFromCenter: 0.3,
  })
  const rowOf = (name: string) => within(rowsIn()).getAllByRole('listitem').find((r) => r.textContent?.includes(name))!

  it('opens a sheet named by its shul, minyan and day, not a link', () => {
    const open = vi.fn()
    renderWithProviders(<MinyanimView items={[kesher]} categoryId="synagogue" onOpenMinyan={open} />, { content: { categories: [shuls] } })
    expect(within(rowsIn()).queryAllByRole('link')).toHaveLength(0)
    fireEvent.click(within(rowOf('Kesher Israel')).getByTestId('minyan-open'))
    expect(open).toHaveBeenCalledWith(minyanSheetKey('kesher', 'r2', '2026-10-06'))
  })

  it('every row opens it, not only ones with something to add', () => {
    renderWithProviders(<MinyanimView items={[kesher, signUpShul]} categoryId="synagogue" onOpenMinyan={() => {}} />, { content: { categories: [shuls] } })
    const rows = within(rowsIn()).getAllByRole('listitem').filter((r) => /\d:\d\d/.test(r.textContent ?? ''))
    expect(rows.length).toBeGreaterThan(1)
    for (const r of rows) expect(within(r).getByTestId('minyan-open')).toBeInTheDocument()
  })

  it('the open one is shaded, and the last one tapped stays shaded once it closes', () => {
    // The page's part: the sheet open in the address, and ✕ closing it.
    function Board() {
      const [open, setOpen] = useState<string | null>(minyanSheetKey('market', 'm1', '2026-10-06'))
      return (
        <>
          <button type="button" onClick={() => setOpen(null)}>Close</button>
          <MinyanimView items={[kesher, signUpShul]} categoryId="synagogue" openMinyan={open} onOpenMinyan={setOpen} />
        </>
      )
    }
    renderWithProviders(<Board />, { content: { categories: [shuls] } })
    expect(rowOf('Market Street Mincha')).toHaveAttribute('data-on')
    expect(rowOf('Kesher Israel')).not.toHaveAttribute('data-on')
    fireEvent.click(within(rowOf('Kesher Israel')).getByTestId('minyan-open'))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(rowOf('Kesher Israel')).toHaveAttribute('data-on')
    expect(rowOf('Market Street Mincha')).not.toHaveAttribute('data-on')
  })

  // A reload with the sheet in the address, then Back: the row it was
  // for stays shaded, as after a tap (caught by board-minyan-sheet.spec).
  it('one opened from the address stays shaded once it closes, too', () => {
    function Board() {
      const [open, setOpen] = useState<string | null>(minyanSheetKey('market', 'm1', '2026-10-06'))
      return (
        <>
          <button type="button" onClick={() => setOpen(null)}>Close</button>
          <MinyanimView items={[kesher, signUpShul]} categoryId="synagogue" openMinyan={open} onOpenMinyan={setOpen} />
        </>
      )
    }
    renderWithProviders(<Board />, { content: { categories: [shuls] } })
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(rowOf('Market Street Mincha')).toHaveAttribute('data-on')
  })

  it('a sign-up minyan and an online one carry grey marks', () => {
    renderWithProviders(<MinyanimView items={[signUpShul, online, kesher]} categoryId="synagogue" onOpenMinyan={() => {}} />, { content: { categories: [shuls] } })
    expect(within(rowOf('Market Street Mincha')).getByTestId('next-day-mark')).toHaveTextContent('Sign-up')
    expect(within(rowOf('Zoom Shul')).getByTestId('next-day-mark')).toHaveTextContent('Online')
    expect(within(rowOf('Kesher Israel')).queryByTestId('next-day-mark')).not.toBeInTheDocument()
  })

  it('its key goes into the address and back whole, whatever its ids hold', () => {
    const key = minyanSheetKey('shul_1', 'a~b', '2026-10-06')
    expect(key).not.toContain('~')
    expect(readMinyanSheetKey(key)).toEqual({ shulId: 'shul_1', minyanId: 'a~b', date: '2026-10-06' })
    expect(readMinyanSheetKey('x_y_not-a-date')).toBeNull()
    expect(readMinyanSheetKey(null)).toBeNull()
  })
})

describe('the day tabs’ bar', () => {
  it('sticks just below a sticky site header', () => {
    const header = document.createElement('header')
    header.setAttribute('data-site-header', '')
    header.style.position = 'sticky'
    Object.defineProperty(header, 'offsetHeight', { value: 62 })
    document.body.prepend(header)
    try {
      renderWithProviders(<MinyanimView items={[mekor, kesher]} categoryId="synagogue" />, { content: { categories: [shuls] } })
      expect(screen.getByTestId('minyanim-days').style.top).toBe('62px')
    } finally {
      header.remove()
    }
  })
})
