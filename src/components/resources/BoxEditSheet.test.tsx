// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import { mockRouter } from '@/test/nextNavigationMock'
import type { CategoryField } from '@/lib/categories'
import { minyanWriting } from '@/lib/minyanText'
import BoxEditSheet, { BoxEditor } from './BoxEditSheet'

vi.mock('@vercel/analytics', () => ({ track: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community',
  useSearchParams: () => new URLSearchParams(),
}))

// Edit under one box (agreed Oct 10): that box's fields alone, Send once
// something changed, and "Edit something else here" only after it's sent.
const notes: CategoryField = { key: 'women_notes', label: 'Notes', type: 'textarea', renderAs: 'row', audienceKey: 'women' }
const phone: CategoryField = { key: 'women_phone', label: 'Phone', type: 'tel', renderAs: 'row', audienceKey: 'women' }
const mikvah = makeCategory({ id: 'mikvah', detailFields: [{ key: 'women', label: 'Women', type: 'boolean', renderAs: 'badge' }, notes, phone] })
const item = makeListing({ id: '0b6c4c1e-2f55-4a8e-9d57-3b7f0d6f4a21', name: 'Lower Merion Mikvah', women: true, women_notes: 'By appointment on Shabbos.', women_phone: '2155550100' })

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('BoxEditor', () => {
  it('shows only the box’s fields, and nothing to send until something changed', () => {
    renderWithProviders(<BoxEditor item={item} category={mikvah} edit={{ title: 'Women’s', fields: [notes] }} onClose={vi.fn()} />)
    expect(screen.getByLabelText('Notes')).toHaveValue('By appointment on Shabbos.')
    expect(screen.queryByLabelText('Phone')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'No changes yet' })).toBeDisabled()
    // Nothing else to do on this screen.
    expect(screen.queryByRole('button', { name: /something else/i })).not.toBeInTheDocument()
  })

  it('sends the change as an edit of the listing, then says it’s sent, and only then offers the rest', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    const onEditElse = vi.fn()
    renderWithProviders(<BoxEditor item={item} category={mikvah} edit={{ title: 'Women’s', fields: [notes] }} onClose={vi.fn()} onEditElse={onEditElse} />)
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'By appointment, one hour after candle lighting.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    const sent = await screen.findByTestId('box-edit-sent')
    expect(sent).toHaveTextContent('Sent')
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toMatch(/^\/api\/submissions\?community=/)
    const body = JSON.parse(String(init!.body))
    expect(body).toMatchObject({ operation: 'update', targetType: 'listing', targetId: item.id })
    expect(JSON.stringify(body)).toContain('one hour after candle lighting')
    fireEvent.click(within(sent).getByRole('button', { name: 'Edit something else here' }))
    expect(onEditElse).toHaveBeenCalled()
  })

  // Nov 22: Hotels' "What makes it Shabbat friendly?" is asked only after a
  // Yes. The whole-listing editor followed showIf; the box's sheet asked it
  // under a No too.
  it('asks a question that follows an answer only while that answer is given', () => {
    const friendly: CategoryField = { key: 'shabbatFriendly', label: 'Shabbat friendly', type: 'boolean', renderAs: 'badge' }
    const why: CategoryField = { key: 'shabbatFriendlyNote', label: 'What makes it Shabbat friendly?', type: 'textarea', renderAs: 'row', showIf: { field: 'shabbatFriendly', equals: true } }
    const hotel = makeCategory({ id: 'hotel', detailFields: [friendly, why] })
    const wyndham = makeListing({ id: 'dfd0e534-d0b4-4a4c-aee5-adf7a73c6b17', name: 'Wyndham', shabbatFriendly: true })
    renderWithProviders(<BoxEditor item={wyndham} category={hotel} edit={{ title: 'Shabbos friendly', fields: [friendly, why] }} onClose={vi.fn()} />)
    expect(screen.getByLabelText('What makes it Shabbat friendly?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'No' }))
    expect(screen.queryByLabelText('What makes it Shabbat friendly?')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }))
    expect(screen.getByLabelText('What makes it Shabbat friendly?')).toBeInTheDocument()
  })
})

// A shul's usual box (Oct 10, canvas page "Minyan edit"): its minyanim as a
// list, one opened at a time, every change sent together.
// Oct 19: "This week's schedule" had no way to edit it. Edit under it opens
// the week's own times, on its own days, and sends them back into that
// week, leaving the usual times alone.
describe('BoxEditor, this week’s schedule', () => {
  const minyanim: CategoryField = { key: 'minyanim', label: 'Davening', type: 'minyanim', renderAs: 'row' }
  const shuls = makeCategory({ id: 'synagogue', detailFields: [minyanim] })
  const usual = [{ id: 'sh', tefillah: 'shacharis', days: ['sat'], time: '9:15am' }]
  const week = {
    id: 'w1',
    name: 'Shabbos Bereishis',
    from: '2026-10-09',
    to: '2026-10-10',
    mode: 'replace',
    kind: 'week',
    postedAt: '2026-10-07T15:00:00.000Z',
    minyanim: [
      { id: 'fn', tefillah: 'mincha_maariv', on: ['2026-10-09'], time: '6:10pm' },
      { id: 'sm', tefillah: 'shacharis', on: ['2026-10-10'], time: '9:00am', notes: 'Kiddush after davening' },
    ],
  }
  const shul = makeListing({ id: '5d0a7c1e-2f55-4a8e-9d57-3b7f0d6f4a21', name: 'Mekor Habracha', category: 'synagogue', minyanim: usual, minyanim_schedules: [week] })
  const edit = { title: 'This week’s schedule', fields: [minyanim], minyanimBox: 'this_week' as const, writing: minyanWriting, weeks: ['w1'] }

  it('lists the week’s times in Shabbos order, offers only its own days, and sends the change into that week', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    renderWithProviders(<BoxEditSheet item={shul} category={shuls} edit={edit} onClose={vi.fn()} />)
    const list = screen.getByTestId('minyan-box-list')
    expect(within(list).getAllByRole('button', { name: /^(Mincha|Shacharis)/ }).map((b) => b.textContent)).toEqual([
      'Mincha & Maariv 6:10 PM',
      'Shacharis 9:00 AMKiddush after davening',
    ])
    expect(within(list).queryByText(/9:15/)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^Shacharis/ }))
    const sheet = screen.getByRole('dialog', { name: 'Shacharis' })
    expect(within(within(sheet).getByRole('group', { name: 'Days' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Fri', 'Shabbos'])
    fireEvent.change(within(sheet).getByLabelText('Time'), { target: { value: '8:45am' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Done' }))
    fireEvent.click(screen.getByRole('button', { name: 'Send 1 change' }))
    await screen.findByTestId('box-edit-sent')

    const details = JSON.parse(String(fetchMock.mock.calls[0][1]!.body)).payload.details
    expect(details.minyanim).toEqual(usual)
    const [sent] = details.minyanim_schedules
    expect(sent).toMatchObject({ id: 'w1', from: '2026-10-09', to: '2026-10-10', kind: 'week' })
    expect(sent.minyanim).toEqual([week.minyanim[0], { id: 'sm', tefillah: 'shacharis', on: ['2026-10-10'], time: '8:45am', notes: 'Kiddush after davening' }])
  })

  // Shul times' Edit (Oct 21): the week its website posted, not on the
  // listing yet, opened in the listing's own box and saved the admin's way.
  it('opened from a preset, a week only the website has; Save to the listing goes the admin’s way, unchallenged', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    const via = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    const onSaved = vi.fn()
    const bare = makeListing({ ...shul, minyanim_schedules: [] })
    renderWithProviders(<BoxEditSheet item={bare} category={shuls} edit={{ ...edit, preset: { minyanim_schedules: [week] }, save: { label: 'Save to the listing', via, onSaved } }} onClose={vi.fn()} />)
    expect(within(screen.getByTestId('minyan-box-list')).getAllByRole('button', { name: /^(Mincha|Shacharis)/ })).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Save to the listing' }))
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    const details = via.mock.calls[0][0].payload.details
    expect(details.minyanim_schedules).toEqual([week])
    expect(fetchMock).not.toHaveBeenCalled()
    expect(screen.queryByText(/Verifying/)).not.toBeInTheDocument()
  })

  // Oct 22: Kol Tzedek's and Mikveh Israel's websites gave this week and
  // next, and the update had no Edit. Each week is a list under its dates,
  // one opened at a time; one Save keeps both weeks' changes.
  it('two weeks: a list each, under its dates, both weeks’ changes saved together', async () => {
    const next = { ...week, id: 'w2', name: 'Times for Oct 11 – Oct 17', from: '2026-10-11', to: '2026-10-17', minyanim: [{ id: 'n1', tefillah: 'shacharis', on: ['2026-10-12', '2026-10-13'], time: '7:00am' }] }
    const via = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    const onSaved = vi.fn()
    const bare = makeListing({ ...shul, minyanim_schedules: [] })
    renderWithProviders(
      <BoxEditSheet item={bare} category={shuls} edit={{ ...edit, weeks: ['w1', 'w2'], preset: { minyanim_schedules: [week, next] }, save: { label: 'Save to the listing', via, onSaved } }} onClose={vi.fn()} />,
    )
    const lists = screen.getAllByTestId('minyan-box-list')
    expect(lists.map((l) => l.querySelector('p')!.textContent)).toEqual(['Oct 9–10', 'Oct 11–17'])

    fireEvent.click(within(lists[1]).getByRole('button', { name: /^7:00 AM/ }))
    const sheet = screen.getByRole('dialog', { name: 'Shacharis' })
    // Only the open week shows.
    expect(lists[0].closest('[hidden]')).not.toBeNull()
    expect(within(within(sheet).getByRole('group', { name: 'Days' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Shabbos'])
    fireEvent.change(within(sheet).getByLabelText('Time'), { target: { value: '6:45am' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Done' }))

    fireEvent.click(within(screen.getAllByTestId('minyan-box-list')[0]).getByRole('button', { name: /^Shacharis/ }))
    fireEvent.change(within(screen.getByRole('dialog', { name: 'Shacharis' })).getByLabelText('Time'), { target: { value: '8:45am' } })
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Shacharis' })).getByRole('button', { name: 'Done' }))

    fireEvent.click(screen.getByRole('button', { name: 'Save to the listing' }))
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    const [w1, w2] = via.mock.calls[0][0].payload.details.minyanim_schedules
    expect(w1.minyanim[1]).toMatchObject({ id: 'sm', time: '8:45am', on: ['2026-10-10'] })
    expect(w2.minyanim).toEqual([{ id: 'n1', tefillah: 'shacharis', on: ['2026-10-12', '2026-10-13'], time: '6:45am' }])
  })
})

// A page's phone and email (Oct 22, contactRead.ts): Edit opens the
// listing's own contact box, filled in with the website's.
describe('the contact box, opened from a website’s phone and email', () => {
  it('starts from the website’s phone, and saves it the admin’s way', async () => {
    const email: CategoryField = { key: 'e', label: 'Email', type: 'text', renderAs: 'row' }
    const food = makeCategory({ id: 'restaurant', hasPhone: true, detailFields: [email] })
    const place = makeListing({ id: '7d1f3c2a-9b8e-4c6d-a5f4-3e2d1c0b9a87', category: 'restaurant', name: 'Chalavita', phone: '(215) 555-0100', e: 'old@chalavita.com' })
    const via = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    const onSaved = vi.fn()
    renderWithProviders(<BoxEditSheet item={place} category={food} edit={{ title: 'Phone', fields: [], rows: ['contact'], preset: { phone: '2155550123', e: 'hi@chalavita.com' }, save: { label: 'Save to the listing', via, onSaved } }} onClose={vi.fn()} />)
    expect(document.getElementById('edit-phone')).toHaveValue('(215) 555-0123')
    fireEvent.click(screen.getByRole('button', { name: 'Save to the listing' }))
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    const { payload } = via.mock.calls[0][0]
    expect(payload.phone).toBe('(215) 555-0123')
    expect(payload.details.e).toBe('hi@chalavita.com')
  })
})

describe('BoxEditor, a shul’s usual Shabbos times', () => {
  const minyanim: CategoryField = { key: 'minyanim', label: 'Davening', type: 'minyanim', renderAs: 'row' }
  const shuls = makeCategory({ id: 'synagogue', detailFields: [minyanim] })
  const shul = makeListing({
    id: '5d0a7c1e-2f55-4a8e-9d57-3b7f0d6f4a21',
    name: 'Mekor Habracha',
    minyanim: [
      { id: 'mm', tefillah: 'mincha_maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'], time: '15 min before sunset', anchor: 'sunset', offsetMinutes: -15 },
      { id: 'sh', tefillah: 'shacharis', days: ['sat'], time: '9:15am' },
      { id: 'wk', tefillah: 'shacharis', days: ['mon', 'thu'], time: '6:45am' },
    ],
  })
  const edit = { title: 'Usual Shabbos times', fields: [minyanim], minyanimBox: 'shabbos' as const, writing: minyanWriting }
  const open = () => renderWithProviders(<BoxEditSheet item={shul} category={shuls} edit={edit} onClose={vi.fn()} />)

  it('lists the box as it reads, in the order of Shabbos, and nothing of the week', () => {
    open()
    const list = screen.getByTestId('minyan-box-list')
    expect(within(list).getAllByRole('button', { name: /^(Mincha|Shacharis)/ }).map((b) => b.textContent)).toEqual([
      'Mincha & Maariv 15 min before sunset',
      'Shacharis 9:15 AM',
    ])
    expect(within(list).getByText('Friday night')).toBeInTheDocument()
    expect(within(list).queryByText(/6:45/)).not.toBeInTheDocument()
    expect(within(list).getByRole('button', { name: 'No changes yet' })).toBeDisabled()
  })

  it('opens one minyan, Done marks it changed on the list, and Send sends only that part of the row', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    open()
    fireEvent.click(screen.getByRole('button', { name: /^Mincha & Maariv/ }))
    const sheet = screen.getByRole('dialog', { name: 'Mincha & Maariv' })
    // Which box and which shul, on one line under the minyan's name.
    expect(within(sheet).getByText('Usual Shabbos times · Mekor Habracha')).toBeInTheDocument()
    expect(within(sheet).queryByText('Mekor Habracha')).not.toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'From a zman' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.change(within(sheet).getByLabelText('Offset in minutes'), { target: { value: '25' } })
    // Time of year and earliest/latest wait under More.
    expect(within(sheet).queryByRole('group', { name: 'Time of year' })).not.toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Done' }))

    const list = screen.getByTestId('minyan-box-list')
    expect(within(list).getByRole('button', { name: /25 min before sunset.*Changed/ })).toBeInTheDocument()
    fireEvent.click(within(list).getByRole('button', { name: 'Send 1 change' }))
    await screen.findByTestId('box-edit-sent')
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]!.body))
    const sent = body.details?.minyanim ?? body.proposed?.minyanim ?? JSON.parse(JSON.stringify(body)).minyanim
    const rows = (sent ?? findMinyanim(body)) as { id: string; days: string[]; time: string }[]
    // The weekday part of the row is as it was; Friday night is the change.
    expect(rows.find((r) => r.id === 'mm')).toMatchObject({ days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: '15 min before sunset' })
    expect(rows.find((r) => r.id === 'mm-shabbos')).toMatchObject({ days: ['fri'], anchor: 'sunset', offsetMinutes: -25 })
    expect(rows.find((r) => r.id === 'wk')).toMatchObject({ time: '6:45am' })
  })

  it('adds a minyan on Shabbos, and takes one out, as two changes', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Add a minyan' }))
    const add = screen.getByRole('dialog', { name: 'Add a minyan' })
    expect(within(add).getByRole('button', { name: 'Shabbos' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(add).queryByRole('button', { name: /Remove/ })).not.toBeInTheDocument()
    expect(within(add).getByRole('button', { name: 'Done' })).toBeDisabled()
    fireEvent.change(within(add).getByLabelText('Tefillah'), { target: { value: 'mincha' } })
    fireEvent.change(within(add).getByLabelText('Time'), { target: { value: '12:20pm' } })
    fireEvent.click(within(add).getByRole('button', { name: 'Done' }))
    expect(screen.getByRole('button', { name: /^Mincha 12:20 PM.*New/ })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^Shacharis/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove this minyan' }))
    expect(screen.queryByRole('button', { name: /^Shacharis/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send 2 changes' })).toBeEnabled()
  })

  it('says a minyan’s time of year once, with its note', () => {
    const winter = makeListing({ id: shul.id, minyanim: [{ id: 'k', tefillah: 'mincha', days: ['sat'], time: '12:20pm', season: 'winter', notes: 'Following Kiddush' }] })
    renderWithProviders(<BoxEditSheet item={winter} category={shuls} edit={edit} onClose={vi.fn()} />)
    expect(screen.getByRole('button', { name: /^Mincha 12:20 PM/ })).toHaveTextContent(/Winter only · Following Kiddush$/)
    fireEvent.click(screen.getByRole('button', { name: /^Mincha 12:20 PM/ }))
    // A minyan that has one opens with More open, its season chosen.
    expect(screen.getByRole('button', { name: 'Winter' })).toHaveAttribute('aria-pressed', 'true')
  })

  // A page can switch off what it doesn't ask (the user, Nov 9): sign-ups,
  // join from home, summer or winter only.
  const openWithOff = (minyanOff: CategoryField['minyanOff']) => {
    const f = { ...minyanim, minyanOff }
    renderWithProviders(<BoxEditSheet item={shul} category={makeCategory({ id: 'synagogue', detailFields: [f] })} edit={{ ...edit, fields: [f] }} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /^Shacharis/ }))
    return screen.getByRole('dialog', { name: 'Shacharis' })
  }

  it('asks none of what a page switched off, and has no More when nothing is left under it', () => {
    const sheet = openWithOff(['signUp', 'joinLink', 'season'])
    expect(within(sheet).queryByRole('button', { name: /^More/ })).not.toBeInTheDocument()
  })

  it('leaves out only the parts switched off', () => {
    const sheet = openWithOff(['season'])
    fireEvent.click(within(sheet).getByRole('button', { name: /^More/ }))
    expect(within(sheet).queryByRole('group', { name: 'Time of year' })).not.toBeInTheDocument()
    expect(within(sheet).getByLabelText('Zoom or livestream link')).toBeInTheDocument()
    expect(within(sheet).getByRole('group', { name: 'Only on days enough people sign up?' })).toBeInTheDocument()
  })

  it('More folds away again with Less, keeping what was set', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: /^Mincha & Maariv/ }))
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    fireEvent.click(screen.getByRole('button', { name: 'Winter' }))
    fireEvent.click(screen.getByRole('button', { name: 'Less' }))
    expect(screen.queryByRole('group', { name: 'Time of year' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    expect(screen.getByRole('button', { name: 'Winter' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('Yom Tov is a day in neither usual box; Kabbalas Shabbos isn’t a weekday tefillah', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Add a minyan' }))
    expect(screen.getByRole('button', { name: 'Friday night' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Yom Tov' })).not.toBeInTheDocument()
    expect(within(screen.getByLabelText('Tefillah')).getByRole('option', { name: 'Kabbalas Shabbos' })).toBeInTheDocument()
    cleanup()
    renderWithProviders(<BoxEditSheet item={shul} category={shuls} edit={{ ...edit, title: 'Usual weekday times', minyanimBox: 'weekday' }} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Add a minyan' }))
    expect(screen.queryByRole('button', { name: 'Yom Tov' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rosh Chodesh' })).toBeInTheDocument()
    expect(within(screen.getByLabelText('Tefillah')).queryByRole('option', { name: 'Kabbalas Shabbos' })).not.toBeInTheDocument()
  })

  // Oct 16: whether it only runs when enough sign up, and where, under
  // More: a WhatsApp group the guide lists, a pasted link, or a person.
  it('a minyan that only runs when enough sign up: its group picked from the guide’s, sent with it', async () => {
    const groups = makeCategory({ id: 'whatsapp', label: 'WhatsApp Group', hasAddress: false, detailFields: [{ key: 'link', label: 'Link', type: 'url', showInHeader: true }] })
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      String(url).startsWith('/api/resources')
        ? new Response(JSON.stringify({ ok: true, resources: [makeListing({ id: 'g1', name: 'Mekor Hashkama', category: 'whatsapp', link: 'https://chat.whatsapp.com/Hash' })] }), { status: 200 })
        : new Response(JSON.stringify({ ok: true }), { status: 200 }),
    )
    renderWithProviders(<BoxEditSheet item={shul} category={shuls} edit={edit} onClose={vi.fn()} />, { content: { categories: [shuls, groups] } })
    fireEvent.click(screen.getByRole('button', { name: /^Shacharis/ }))
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    const ask = within(screen.getByRole('group', { name: 'Only on days enough people sign up?' }))
    expect(ask.getByRole('button', { name: 'No' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(ask.getByRole('button', { name: 'Yes' }))

    // Not a web link: Done waits for one.
    fireEvent.change(screen.getByLabelText('The group’s link'), { target: { value: 'chat.whatsapp.com/Hash' } })
    expect(screen.getByText('Paste the whole link, starting https://')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled()
    fireEvent.change(await screen.findByLabelText('Their WhatsApp group'), { target: { value: 'https://chat.whatsapp.com/Hash' } })
    expect(screen.getByLabelText('The group’s link')).toHaveValue('https://chat.whatsapp.com/Hash')
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))

    const list = screen.getByTestId('minyan-box-list')
    expect(within(list).getByRole('button', { name: /^Shacharis 9:15 AM.*Sign-up/ })).toBeInTheDocument()
    fireEvent.click(within(list).getByRole('button', { name: 'Send 1 change' }))
    await screen.findByTestId('box-edit-sent')
    const send = fetchMock.mock.calls.find(([url]) => String(url).startsWith('/api/submissions'))!
    const rows = findMinyanim(JSON.parse(String(send[1]!.body))) as { id: string; signUp?: unknown }[]
    expect(rows.find((r) => r.id === 'sh')?.signUp).toEqual({ link: 'https://chat.whatsapp.com/Hash' })
  })

  // Oct 22: a minyan people can join from home, its link under More.
  it('a minyan’s Zoom or livestream link, a web link only, sent with it', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({ ok: true, resources: [] }), { status: 200 }))
    renderWithProviders(<BoxEditSheet item={shul} category={shuls} edit={edit} onClose={vi.fn()} />, { content: { categories: [shuls] } })
    fireEvent.click(screen.getByRole('button', { name: /^Shacharis/ }))
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    fireEvent.change(screen.getByLabelText('Zoom or livestream link'), { target: { value: 'upenn.zoom.us/j/97084263584' } })
    expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Zoom or livestream link'), { target: { value: 'https://upenn.zoom.us/j/97084263584' } })
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    const list = screen.getByTestId('minyan-box-list')
    fireEvent.click(within(list).getByRole('button', { name: /^Shacharis 9:15 AM.*Online/ }))
    expect(screen.getByLabelText('Zoom or livestream link'), 'opens with More open').toHaveValue('https://upenn.zoom.us/j/97084263584')
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    fireEvent.click(within(screen.getByTestId('minyan-box-list')).getByRole('button', { name: 'Send 1 change' }))
    await screen.findByTestId('box-edit-sent')
    const send = fetchMock.mock.calls.find(([url]) => String(url).startsWith('/api/submissions'))!
    const rows = findMinyanim(JSON.parse(String(send[1]!.body))) as { id: string; joinLink?: string }[]
    expect(rows.find((r) => r.id === 'sh')?.joinLink).toBe('https://upenn.zoom.us/j/97084263584')
  })

  it('Back from a minyan leaves it as it was', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: /^Shacharis/ }))
    fireEvent.change(screen.getByLabelText('Time'), { target: { value: '9:30am' } })
    fireEvent.click(screen.getByRole('button', { name: /back/i }))
    expect(screen.getByRole('button', { name: /^Shacharis 9:15 AM$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'No changes yet' })).toBeDisabled()
  })
})

/** The minyanim list wherever the submission carries it. */
function findMinyanim(v: unknown): unknown {
  if (Array.isArray(v) && v.some((x) => x && typeof x === 'object' && 'tefillah' in x)) return v
  if (v && typeof v === 'object') for (const x of Object.values(v)) {
    const found = findMinyanim(x)
    if (found) return found
  }
  return undefined
}
