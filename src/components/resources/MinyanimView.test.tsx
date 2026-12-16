// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import { mockRouter } from '@/test/nextNavigationMock'
import MinyanimView from './MinyanimView'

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
const rowsOf = (id = 'minyanim-rows') => within(screen.getByTestId(id)).getAllByRole('listitem').map((li) => li.textContent)

describe('the Minyanim view (step 4)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-01T17:30:00-04:00')) // Thu, Chol HaMoed, 5:30 PM
  })
  afterEach(() => vi.useRealTimers())

  // Board M4 (Dec 14): no day pills. One list from now, on past midnight
  // into tomorrow under its own heading; a day is picked in Filters.
  it('no day picked: the rest of today, then tomorrow under its heading', () => {
    view()
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
    expect(screen.queryByTestId('minyanim-day')).not.toBeInTheDocument()
    expect(rowsOf()).toEqual([expect.stringMatching(/^6:30 PM/), expect.stringMatching(/^7:45 PM/)])
    expect(screen.getByTestId('minyanim-tomorrow')).toHaveTextContent('Tomorrow · Oct 2 · Hoshana Rabbah')
    expect(rowsOf('minyanim-tomorrow-rows')[0]).toMatch(/^7:00 AM/)
  })

  it('late at night: tomorrow’s heading, with no “Nothing more today” above it (Dec 14)', () => {
    vi.setSystemTime(new Date('2026-10-01T23:00:00-04:00')) // Thu, 11 PM
    view()
    expect(screen.queryByTestId('minyanim-answer')).not.toBeInTheDocument()
    expect(screen.getByTestId('minyanim-tomorrow')).toHaveTextContent('Tomorrow · Oct 2 · Hoshana Rabbah')
    expect(rowsOf('minyanim-tomorrow-rows').length).toBeGreaterThan(0)
  })

  it('late at night, “tonight” typed: today alone, and says it’s over', () => {
    vi.setSystemTime(new Date('2026-10-01T23:00:00-04:00')) // Thu, 11 PM
    renderWithProviders(<MinyanimView items={[mekor, kesher]} categoryId="synagogue" search="mincha tonight" />, { content: { categories: [shuls] } })
    expect(screen.getByTestId('minyanim-answer')).toHaveTextContent('No more Mincha today.')
    expect(screen.queryByTestId('minyanim-tomorrow')).not.toBeInTheDocument()
  })

  it('a day picked in Filters is that day alone, under its name', () => {
    view('fri')
    expect(screen.getByTestId('minyanim-day')).toHaveTextContent('Fri · Oct 2 · Hoshana Rabbah')
    expect(rowsOf()[0]).toMatch(/^7:00 AM/)
    expect(screen.queryByTestId('minyanim-tomorrow')).not.toBeInTheDocument()
    expect(screen.queryByText(/in \d+ min/)).not.toBeInTheDocument()
  })

  // Shabbos is Friday night to Havdalah: Friday's Mincha and Maariv first.
  it('Shabbos picked: Friday night first, then Shabbos day', () => {
    view('sat')
    expect(screen.getByTestId('minyanim-day')).toHaveTextContent('Shabbos · Fri night to Havdalah')
    expect(rowsOf().map((r) => r!.slice(0, 7))).toEqual(['6:30 PM', '9:00 AM'])
  })

  // The week was built 24 hours at a time. Nov 1, 2026 has 25 (the clocks
  // go back), so just after midnight that week two steps landed on Sunday
  // and Monday was never shown (found 12:13 AM, Oct 27).
  it('reaches the right day in the week the clocks go back', () => {
    vi.setSystemTime(new Date('2026-10-27T00:13:00-04:00')) // Tue, just after midnight
    view('mon')
    expect(screen.getByTestId('minyanim-day')).toHaveTextContent('Mon · Nov 2')
    cleanup()
    view('sun')
    expect(screen.getByTestId('minyanim-day')).toHaveTextContent('Sun · Nov 1')
  })

  // Search's rows (board T, Dec 15; the page too, the user Dec 15): the
  // time in a tile where a place's logo goes, then the shul and how far;
  // the tefillah (green with how soon, within the hour) starts the second
  // line, before the denomination. No notes: "too noisy for a row" (the
  // user, Dec 14); they're on the minyan's own page.
  // Job 13 (Dec 16): pick a time and the board moves to it, as a transit
  // board's "leave at" does; Now puts it back.
  it('a time picked runs the board from then, and Now runs it from now again', () => {
    const chose = vi.fn()
    renderWithProviders(<MinyanimView items={[mekor, kesher]} categoryId="synagogue" chosenTime="19:00" onChooseTime={chose} />, { content: { categories: [shuls] } })
    expect(screen.getByTestId('minyanim-from')).toHaveTextContent('From 7:00 PM')
    expect(rowsOf()).toEqual([expect.stringMatching(/^7:45 PM.*Kesher/)])
    expect(screen.getByRole('button', { name: /show \d+ earlier/i })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('From what time'), { target: { value: '06:00' } })
    expect(chose).toHaveBeenLastCalledWith('06:00')
    fireEvent.click(screen.getByRole('button', { name: 'Now' }))
    expect(chose).toHaveBeenLastCalledWith(null)
    cleanup()
    renderWithProviders(<MinyanimView items={[mekor, kesher]} categoryId="synagogue" chosenTime={null} onChooseTime={chose} />, { content: { categories: [shuls] } })
    expect(screen.getByTestId('minyanim-from')).toHaveTextContent('From now')
    expect(rowsOf()[0]).toMatch(/^6:30 PM/)
  })

  it('a time on a day picked: that day from then', () => {
    renderWithProviders(<MinyanimView items={[mekor, kesher]} categoryId="synagogue" chosenDay="mon" chosenTime="08:00" onChooseTime={() => {}} />, { content: { categories: [shuls] } })
    expect(rowsOf().every((r) => !/^7:00 AM/.test(r ?? ''))).toBe(true)
    expect(rowsOf()[0]).toMatch(/^7:45 PM/)
  })

  it('a row: the time in a tile, the shul and how far, the tefillah and how soon before its denomination', () => {
    renderWithProviders(<MinyanimView items={[mekor, kesher]} categoryId="synagogue" kindOf={(item) => (item.id === 'mekor' ? 'Orthodox' : 'Conservative')} />, { content: { categories: [shuls] } })
    const [first, second] = within(screen.getByTestId('minyanim-rows')).getAllByRole('listitem')
    const time = within(first).getByTestId('minyan-time')
    expect(time).toHaveClass('h-13', 'w-13')
    expect(time).not.toContainElement(within(first).getByTestId('minyan-tefillah'))
    expect(within(first).getByTestId('minyan-tefillah')).toHaveTextContent('Mincha & Maariv in 60 min')
    expect(first).toHaveTextContent(/^6:30 PMMekor Habracha1\.3 miMincha & Maariv in 60 min·Orthodox·Sukkos times$/)
    expect(second).toHaveTextContent(/^7:45 PMKesher Israel2\.4 miMaariv·Conservative/)
    expect(within(screen.getByTestId('minyanim-tomorrow-rows')).queryByTestId('minyan-soon')).not.toBeInTheDocument()
    cleanup()
    view('sat')
    expect(screen.getByTestId('minyanim-rows')).not.toHaveTextContent('Yizkor')
  })

  it('a minyan hovered lights its shul on the map, as a shul’s own row does', () => {
    const onHoverShul = vi.fn()
    renderWithProviders(<MinyanimView items={[mekor, kesher]} categoryId="synagogue" onHoverShul={onHoverShul} />, { content: { categories: [shuls] } })
    const [first] = within(screen.getByTestId('minyanim-rows')).getAllByRole('listitem')
    fireEvent.mouseMove(first, { movementX: 2, movementY: 1 })
    expect(onHoverShul).toHaveBeenLastCalledWith('mekor')
    fireEvent.mouseLeave(first)
    expect(onHoverShul).toHaveBeenLastCalledWith(null)
  })

  // No sentence over the list (Oct 13): the first row is the next minyan.
  it('today: the next minyan first, then each with whose times they are; earlier ones folded', () => {
    view()
    expect(screen.queryByTestId('minyanim-answer')).not.toBeInTheDocument()
    expect(screen.getByText(/1 of 2 shuls/)).toBeInTheDocument()
    const rows = within(screen.getByTestId('minyanim-rows')).getAllByRole('listitem').map((li) => li.textContent)
    expect(rows).toEqual(['6:30 PMMekor Habracha1.3 miMincha & Maariv in 60 min·Sukkos times', '7:45 PMKesher Israel2.4 miMaarivRegular times · Sukkos not posted'])
    // Kesher's 7 AM Shacharis has passed; Mekor's regular 7 AM is replaced.
    // A plain "Show 1 earlier" over a Today heading (Dec 15), so it isn't
    // read as the title of today's rows.
    const show = screen.getByRole('button', { name: 'Show 1 earlier' })
    expect(show.className).not.toMatch(/font-bold/)
    expect(screen.getByTestId('minyanim-today')).toHaveTextContent('Today · Oct 1')
    expect(show.compareDocumentPosition(screen.getByTestId('minyanim-today')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(show)
    expect(within(screen.getByTestId('minyanim-earlier')).getByTestId('minyan-time')).toHaveTextContent('7:00 AM')
    expect(screen.getByRole('button', { name: 'Hide earlier' })).toBeInTheDocument()
  })

  it('a Yom Tov: posted times listed; the regular times of shuls that haven’t posted folded into one note', () => {
    view('sat')
    expect(rowsOf().at(-1)).toBe('9:00 AMMekor Habracha1.3 miShacharis·Sukkos times')
    const note = screen.getByTestId('minyanim-not-posted')
    expect(note).toHaveTextContent('Not posted for Shemini Atzeres · 1 shul')
    expect(note).toHaveTextContent('Their regular times may not apply. Kesher Israel')
    expect(note).not.toHaveTextContent('9:30')
    // With nothing posted at all, the answer says so, rather than "nothing".
    cleanup()
    renderWithProviders(<MinyanimView items={[kesher]} categoryId="synagogue" chosenDay="sun" />, { content: { categories: [shuls] } })
    expect(screen.getByTestId('minyanim-answer')).toHaveTextContent('No shul has posted Simchas Torah times yet. The regular times of 1 shul are below, and may not apply.')
    const again = screen.getByTestId('minyanim-not-posted')
    fireEvent.click(within(again).getByRole('button', { name: 'Their regular times' }))
    expect(again).toHaveTextContent('Kesher Israel')
  })

  it('folded regular times open on asking', () => {
    view('sat')
    const note = screen.getByTestId('minyanim-not-posted')
    fireEvent.click(within(note).getByRole('button', { name: 'Their regular times' }))
    expect(note).toHaveTextContent(/9:30 AMKesher Israel/)
  })

  it('each minyan opens its shul’s own page', () => {
    view()
    expect(within(screen.getByTestId('minyanim-rows')).getAllByRole('link')[0]).toHaveAttribute('href', expect.stringMatching(/^\/[^/]+\/synagogue\/mekor-habracha/))
  })

  // Board M4 (Dec 14): no box. The rows sit open on the page, as the
  // Synagogues list beside them does ("do we want this box around them?").
  it('lists the minyanim open on the page, with no box or day pills', () => {
    view()
    const box = screen.getByTestId('minyanim-box')
    expect(box.className).not.toMatch(/\bbg-white\b|\brounded-2xl\b|\bborder\b/)
    expect(within(box).queryByRole('tablist')).not.toBeInTheDocument()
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
    expect(within(screen.getByTestId('minyanim-rows')).getAllByRole('link').map((a) => a.textContent)).toEqual([
      expect.stringMatching(/^6:30 PMMekor Habracha1\.3 miMincha & Maariv in 60 min/),
      expect.stringMatching(/Kesher Israel/),
    ])
    cleanup()
    // Today's are over: tomorrow's follow under their heading, with no
    // "No more Shacharis today." first (Dec 14).
    searched('shacharis')
    expect(screen.queryByTestId('minyanim-answer')).not.toBeInTheDocument()
    expect(screen.getByTestId('minyanim-tomorrow')).toHaveTextContent('Tomorrow · Oct 2')
    expect(rowsOf('minyanim-tomorrow-rows').every((r) => r?.includes('Shacharis'))).toBe(true)
  })

  it('a part of the day typed reads as typed; a Yom Tov nobody has posted for says so', () => {
    searched('Shabbos morning')
    expect(screen.queryByTestId('minyanim-answer')).not.toBeInTheDocument()
    expect(within(screen.getByTestId('minyanim-rows')).getAllByRole('link')[0]).toHaveTextContent(/^9:00 AMMekor Habracha1\.3 miShacharis/)
    cleanup()
    renderWithProviders(<MinyanimView items={[kesher]} categoryId="synagogue" search="Shabbos morning" />, { content: { categories: [shuls] } })
    expect(screen.getByTestId('minyanim-answer')).toHaveTextContent('No shul has posted Shemini Atzeres times yet.')
  })

  it('a day typed picks that day; a day picked in Filters wins', () => {
    searched('shabbos')
    expect(screen.getByTestId('minyanim-day')).toHaveTextContent('Shabbos')
    cleanup()
    searched('shabbos', { chosenDay: 'fri' })
    expect(screen.getByTestId('minyanim-day')).toHaveTextContent('Fri')
    cleanup()
    searched('hoshana rabbah')
    expect(screen.getByTestId('minyanim-day')).toHaveTextContent('Hoshana Rabbah')
  })

  it('a time typed moves the board to it (job 13)', () => {
    renderWithProviders(<MinyanimView items={[mekor, kesher]} categoryId="synagogue" search="maariv 7:30" onChooseTime={() => {}} />, { content: { categories: [shuls] } })
    expect(screen.getByTestId('minyanim-from')).toHaveTextContent('From 7:30 PM')
    expect(rowsOf()).toEqual([expect.stringMatching(/^7:45 PM.*Kesher/)])
  })

  it('a shul’s name shows its minyanim; a name nobody has says so', () => {
    searched('kesher')
    const rows = within(screen.getByTestId('minyanim-rows')).getAllByRole('link').map((a) => a.textContent)
    expect(rows).toEqual([expect.stringContaining('Kesher Israel')])
    cleanup()
    searched('xyzzy')
    expect(screen.getByTestId('minyanim-answer')).toHaveTextContent('No shul in the guide matches “xyzzy”.')
  })

  // Dec 14: the list's foot adds nothing; adding goes through Tell us,
  // as every other category does (the user: "both can be removed").
  it('ends with the minyanim: no “+ Add a minyan” row', () => {
    searched('mincha', { canAdd: true })
    expect(screen.getByTestId('minyanim-rows')).toBeInTheDocument()
    expect(screen.queryByTestId('add-minyan')).not.toBeInTheDocument()
    expect(screen.queryByText(/^Add a /)).not.toBeInTheDocument()
  })

  it('on a Yom Tov, “Add their times” beside each shul that hasn’t posted', () => {
    searched('', { canAdd: true, chosenDay: 'sat' })
    const list = screen.getByTestId('not-posted-shuls')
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
    const rows = within(screen.getByTestId('minyanim-rows')).getAllByRole('listitem')
    const mincha = rows.find((r) => r.textContent?.includes('Market Street Mincha'))!
    expect(mincha).toHaveTextContent('1:15 PM')
    expect(within(mincha).queryByTestId('sign-up-mark')).not.toBeInTheDocument()
    expect(mincha).not.toHaveTextContent(/check group first/i)
  })

  // Oct 19: Mekor's week, approved as "Shabbat Schedule", listed its Tuesday
  // Maariv as "Shabbat Schedule times". Not with the usual one's WhatsApp
  // group either (the user, Nov 5: "no borrowing").
  it('a week the shul sent out: “this week’s times”, and no usual minyan’s group', () => {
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
    const row = within(screen.getByTestId('minyanim-rows')).getAllByRole('listitem')[0]
    expect(within(row).getByTestId('minyan-whose')).toHaveTextContent('this week’s times')
    expect(within(row).queryByTestId('sign-up-mark')).not.toBeInTheDocument()
  })

  // Board M1 A gave a usual time nobody checked a third line; taken off
  // for now (the user, Dec 14: "clutter that we need to figure out").
  it('a usual time nobody checked has no third line, for now', () => {
    renderWithProviders(<MinyanimView items={[kesher]} categoryId="synagogue" />, { content: { categories: [shuls] } })
    const rows = screen.getByTestId('minyanim-rows')
    expect(within(rows).queryByTestId('minyan-whose')).not.toBeInTheDocument()
    expect(rows).not.toHaveTextContent(/not confirmed/i)
  })

  // …and a minyan opens its place on that minyan: its id, the day shown and
  // the time the row worked out (TappedMinyan).
  it('opens its place on that minyan', () => {
    renderWithProviders(<MinyanimView items={[kesher]} categoryId="synagogue" />, { content: { categories: [shuls] } })
    const link = within(screen.getByTestId('minyanim-rows')).getAllByRole('link')[0]
    expect(link).toHaveAttribute('href', expect.stringMatching(/\/synagogue\/kesher-israel[^?]*\?minyan=r2~2026-10-06~1185$/))
  })
})
