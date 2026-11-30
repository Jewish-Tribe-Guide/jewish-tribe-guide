// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockRouter } from '@/test/nextNavigationMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { fetchJson } from '@/lib/fetchJson'
import PlacePage from './PlacePage'
import { forgetWatchJobs } from './useWatchJobs'
import { day } from './watchText'
import { makeCategory, makeListing } from '@/test/providerFixtures'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/philly/admin/watches/place/a',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/lib/fetchJson', () => ({ fetchJson: vi.fn(), parseOkJson: vi.fn() }))

const field = (label: string, kind: string) => ({ field: label.toLowerCase(), label, value: 'x', by: { kind } })
const place = (id: string, name: string, over = {}) => ({
  id, name, street: null, address: null, category: 'synagogue', categoryLabel: 'Synagogues', href: `/philly/synagogues/${id}`,
  matched: true, section: 'checked', fields: [field('Name', 'google')], readAt: new Date().toISOString(), failedAt: null, notOnGoogle: null, closure: null, compare: null, ...over,
})

async function renderPage(id: string, places: unknown[], more: (url: string, init?: RequestInit) => unknown = () => undefined, from?: string) {
  vi.mocked(fetchJson).mockImplementation(async (url, init) => {
    const got = more(String(url), init)
    if (got !== undefined) return got
    if (String(url).includes('/api/admin/categories')) return { ok: true, categories: [{ id: 'synagogue', pluralLabel: 'Synagogues', kind: 'listing', hasAddress: true }] }
    if (String(url).includes('/api/admin/watches/google')) return { ok: true, counts: {}, places }
    // Every other job answers with nothing: none of these places is in it.
    throw new Error('down')
  })
  renderWithProviders(<PlacePage token="tok" id={id} from={from} />, { community: { slug: 'philly' } })
  await act(() => new Promise((r) => setTimeout(r, 0)))
}

afterEach(() => {
  cleanup()
  vi.mocked(fetchJson).mockReset()
  forgetWatchJobs()
})

/** The line sits on the gray under the white card, with Done after it (boards
 *  KosherOpen12, AddGoogle8): inside the card it crowded the button. */
/** The opened row's source line: inside its box, under a thin line (board
 *  L2, Nov 25), with the row's sticker in that box; Done under the box. */
function expectLineUnderCard() {
  const line = screen.getByTestId('row-source')
  const box = line.closest('.bg-white')!
  expect(box).not.toBeNull()
  expect(line.closest('[data-testid="row-source-foot"]')).toHaveClass('border-t')
  // The sticker: in the opened row's header, or beside the title of a
  // row's own screen (Nov 26), never twice.
  const stickers = [...within(box as HTMLElement).queryAllByTestId('row-job'), ...(screen.queryByTestId('screen-aside') ? within(screen.getByTestId('screen-aside')).queryAllByTestId('row-job') : [])]
  expect(stickers).toHaveLength(1)
  expect(stickers[0]).toHaveTextContent(/^(Checked nightly|Checked weekly|Not checked|Checking…)$/)
  const done = screen.getByRole('button', { name: 'Done' })
  expect(line.compareDocumentPosition(done) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(done.closest('.bg-white')).toBeNull()
}

/** The icon actions on a line, in order (IconAction's data-action). */
const iconsOn = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>('[data-action]')).map((b) => b.dataset.action)

describe('PlacePage', () => {
  it('opens a place not checked by what’s wrong, each with its own fix', async () => {
    const added = new Date(Date.now() - 2 * 86_400_000).toISOString()
    const page = { id: 'w2', url: 'https://lms.example/', active: true, lastRunAt: null, lastOkAt: null, lastError: null, failingSince: null, createdAt: added, lastCheck: null }
    const shul = { id: 'b', name: 'Lower Merion Synagogue', href: '/philly/synagogues/b', website: 'https://lms.example', pages: [{ watch: page }], off: false, reason: null, fields: [], times: { key: 'minyanim', minyanim: [], schedules: [] } }
    const posts: unknown[] = []
    const lms = place('b', 'Lower Merion Synagogue', { matched: false, section: 'to_check', fields: [field('Name', 'nothing'), field('Website', 'nothing')] })
    await renderPage('b', [lms], (url, init) => {
      if (url.includes('job=times') && !init?.method) return { name: 'Shul times', places: [shul] }
      if (init?.method === 'POST') {
        const body = JSON.parse(String(init.body))
        posts.push([url.replace(/[?&]community=philly/, ''), body])
        return body.action === 'check' && !body.id ? { read: ['w2'] } : { ok: true }
      }
    })
    const user = userEvent.setup()
    const open = screen.getByTestId('place-open')
    expect(within(open).getAllByTestId('problem').map((p) => p.textContent)).toEqual([
      'Nothing checks its nameNamexFind it on GoogleNot on Google',
      `lms.example·never read · added ${day(added)}WebsitexRead it now`,
    ])
    expect(within(open).queryByText(/more checked/)).toBeNull()
    // Its listing, not the job page it waits on.
    expect(within(open).getByRole('link', { name: 'Open its listing' })).toHaveAttribute('href', '/philly/synagogues/b')

    // Read it now reads that page: its website searched, then the page.
    await user.click(within(open).getByRole('button', { name: 'Read it now' }))
    expect(posts).toEqual([
      ['/api/admin/watches/hours?job=times', { action: 'check', resourceId: 'b' }],
      ['/api/admin/watches/hours?job=times', { action: 'check', resourceId: 'b', id: 'w2' }],
    ])
    posts.length = 0
    await user.click(within(open).getByRole('button', { name: 'Not on Google' }))
    expect(posts).toEqual([['/api/admin/watches/google', { action: 'not_on_google', id: 'b' }]])
  })

  // Oct 26: Chabad of the Main Line's schedule page turned the reader away
  // every night, with only Read it now beside it.
  it('a page that doesn’t load: Stop, asked first, beside Read it now', async () => {
    const since = new Date(Date.now() - 6 * 86_400_000).toISOString()
    const ran = new Date(Date.now() - 3_600_000).toISOString()
    const page = { id: 'w3', url: 'https://chabad.example/Schedule.htm', active: true, lastRunAt: ran, lastOkAt: since, lastError: 'Couldn’t read the page: it turned the reader away (403)', failingSince: since, createdAt: since, lastCheck: null }
    const shul = { id: 'c', name: 'Chabad of the Main Line', href: '/philly/synagogues/c', website: 'https://chabad.example', pages: [{ watch: page }], off: false, reason: null, fields: ['Minyanim'], times: { key: 'minyanim', minyanim: [], schedules: [] } }
    const posts: unknown[] = []
    await renderPage('c', [place('c', 'Chabad of the Main Line')], (url, init) => {
      if (url.includes('job=times') && !init?.method) return { name: 'Shul times', places: [shul] }
      if (init?.method === 'POST') {
        posts.push([url.replace(/[?&]community=philly/, ''), JSON.parse(String(init.body))])
        return { ok: true }
      }
    })
    const user = userEvent.setup()
    const open = screen.getByTestId('place-open')
    const problem = within(open).getByTestId('problem')
    expect(within(problem).getByRole('button', { name: 'Read it now' })).toBeTruthy()
    await user.click(within(problem).getByRole('button', { name: 'Stop' }))
    expect(within(problem).getByText('Stop reading chabad.example/Schedule.htm?')).toBeTruthy()
    await user.click(within(problem).getByRole('button', { name: 'Keep reading' }))
    expect(posts).toEqual([])
    await user.click(within(problem).getByRole('button', { name: 'Stop' }))
    await user.click(within(problem).getByRole('button', { name: 'Stop reading' }))
    expect(posts).toContainEqual(['/api/admin/watches/hours?job=times', { action: 'stop', resourceId: 'c', id: 'w3' }])
  })

  // Oct 25: the weekly link check found House of Kosher's kosher
  // certificate link gone (404).
  it('opens a place whose link doesn’t open, with Check it again', async () => {
    const since = new Date(Date.now() - 3 * 86_400_000).toISOString()
    const link = { resourceId: 'b', key: 'kosher_url', field: 'Kosher certificate', url: 'http://houseofkosher.com/Philadelphia', place: 'House of Kosher', category: 'synagogue', href: '/philly/synagogues/b', id: 'w9', checkedAt: since, error: 'Not found', failingSince: since }
    const posts: unknown[] = []
    await renderPage('b', [place('a', 'Kesher Israel'), place('b', 'House of Kosher')], (url, init) => {
      if (url.includes('/api/admin/watches/links') && !init?.method) return { ok: true, links: [link] }
      if (init?.method === 'POST') {
        posts.push([url.replace(/[?&]community=philly/, ''), JSON.parse(String(init.body))])
        return { ok: true }
      }
    })
    const user = userEvent.setup()
    const open = screen.getByTestId('place-open')
    // A link's day is New York's (linkCheck.ts), not the machine's: CI runs
    // in UTC, where after 8 PM here it's already tomorrow.
    const nyDay = new Date(since).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })
    expect(within(open).getAllByTestId('problem').map((p) => p.textContent)).toEqual([`Kosher certificate·not found since ${nyDay}Linkhouseofkosher.com/PhiladelphiaCheck it again`])
    await user.click(within(open).getByRole('button', { name: 'Check it again' }))
    expect(posts).toEqual([['/api/admin/watches/links', { action: 'check', resourceId: 'b', key: 'kosher_url' }]])
  })

  it('opens a place waiting by where each change came from, each decided on its own', async () => {
    const at = new Date().toISOString()
    const weekday = (time: string) => [{ id: 'm', tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time }]
    const times = { id: 'f1', operation: 'update', targetId: 'b', name: 'Lower Merion Synagogue', from: 'its website', says: 'Its page says', named: null, at, notes: [], lines: [], page: 'https://lms.example/davening', part: 'weekday', times: { field: {}, current: weekday('6:45 AM'), proposed: weekday('6:30 AM'), currentSchedules: [], proposedSchedules: [] } }
    const shul = { id: 'b', name: 'Lower Merion Synagogue', href: '/philly/synagogues/b', website: 'https://lms.example', pages: [], off: false, reason: null, fields: [], times: { key: 'minyanim', minyanim: weekday('6:45 AM'), schedules: [] }, findings: [times] }
    const lms = place('b', 'Lower Merion Synagogue', {
      fields: [field('Name', 'google'), { field: 'phone', label: 'Phone', value: '610-555-0100', by: { kind: 'google' } }],
      compare: { at, rows: [{ field: 'phone', label: 'Phone', google: '610-555-0199', changed: true }] },
    })
    const sent: unknown[] = []
    await renderPage('b', [lms], (url, init) => {
      if (url.includes('job=times') && !init?.method) return { name: 'Shul times', places: [shul] }
      if (init?.method) {
        sent.push([init.method, url.replace(/[?&]community=philly/, ''), JSON.parse(String(init.body))])
        return { ok: true }
      }
    })
    const user = userEvent.setup()
    const open = screen.getByTestId('place-open')
    expect(within(open).getAllByTestId('waiting-group').map((g) => g.textContent)).toEqual([
      `From lms.example/davening · ${day(at)}Usual weekday timesMonday to FridayShacharis6:30 AM6:45 AMAcceptEditKeep as is`,
      `From its Google listing · ${day(at)}Phone610-555-0199Was 610-555-0100AcceptEditKeep as isWrong place`,
    ])
    // Edit opens the change here, not its job page.
    expect(within(open).queryByRole('link', { name: 'Edit' })).toBeNull()
    expect(within(open).getAllByRole('button', { name: 'Edit' })).toHaveLength(2)
    expect(within(open).getByRole('link', { name: 'Open its listing' })).toHaveAttribute('href', '/philly/synagogues/b')

    const [shulTimes, google] = within(open).getAllByTestId('waiting-group')
    await user.click(within(shulTimes).getByRole('button', { name: 'Accept' }))
    expect(sent).toEqual([['PATCH', '/api/admin/submissions/f1', { status: 'approved' }]])
    sent.length = 0
    await user.click(within(google).getByRole('button', { name: 'Keep as is' }))
    expect(sent).toEqual([['POST', '/api/admin/watches/google', { action: 'keep', id: 'b' }]])
    // Oct 26: BZBI Early Childhood, matched to the temple.
    sent.length = 0
    await user.click(within(google).getByRole('button', { name: 'Wrong place' }))
    expect(sent).toEqual([['POST', '/api/admin/watches/google', { action: 'wrong_place', id: 'b' }]])
  })

  // The user, Oct 27: "I want to see the whole schedule with the new ones
  // highlighted." A week the listing has: all of it by day, only what
  // changes highlighted; one it hasn't got, all of it, all highlighted.
  it('a week’s times: the whole week by day, what changes highlighted', async () => {
    const at = new Date().toISOString()
    const day1 = (id: string, on: string, time: string) => ({ id, tefillah: 'shacharis', on: [on], time })
    const week = (minyanim: ReturnType<typeof day1>[]) => ({ id: 'w', name: 'Times for Oct 26 – Oct 31', from: '2026-10-26', to: '2026-10-31', mode: 'replace', kind: 'week', minyanim })
    const had = week([day1('1', '2026-10-26', '6:45am'), day1('2', '2026-10-27', '6:45am')])
    const read = week([day1('1', '2026-10-26', '6:45am'), day1('2', '2026-10-27', '7:00am')])
    const finding = (currentSchedules: unknown[]) => ({ id: 'f1', operation: 'update', targetId: 'b', name: 'Sons of Israel', from: 'its website', says: 'Its page says', named: null, at, notes: [], lines: [], page: 'https://soi.example/cal', part: 'week', times: { field: {}, current: [], proposed: [], currentSchedules, proposedSchedules: [read] } })
    for (const [schedules, changed] of [[[had], ['Shacharis7 AM6:45 AM']], [[], ['Shacharis6:45 AM', 'Shacharis7 AM']]] as const) {
      const shul = { id: 'b', name: 'Sons of Israel', href: '/philly/synagogues/b', website: 'https://soi.example', pages: [], off: false, reason: null, fields: [], times: { key: 'minyanim', minyanim: [], schedules }, findings: [finding([...schedules])] }
      await renderPage('b', [place('b', 'Sons of Israel')], (url, init) => {
        if (url.includes('job=times') && !init?.method) return { name: 'Shul times', places: [shul] }
      })
      const group = within(screen.getByTestId('place-open')).getByTestId('waiting-group')
      expect(within(group).getAllByTestId('waiting-day').map((d) => d.textContent)).toEqual(['Mon, Oct 26', 'Tue, Oct 27'])
      // A row a minyan (the user, Oct 28: "the way we displayed minyan
      // times before we changed was normal and good"), the old time struck.
      expect([...group.querySelectorAll('[data-testid=box-row]:not([data-mark=same])')].map((r) => r.textContent)).toEqual(changed)
      expect([...group.querySelectorAll('[data-testid=box-row] s')].map((r) => r.textContent)).toEqual(schedules.length ? ['6:45 AM'] : [])
      if (!schedules.length) expect(within(group).getByTestId('waiting-part')).toHaveTextContent('This week’s schedule, Oct 26 – Oct 31New')
      cleanup()
    }
  })

  // Oct 25 (the user): "grocery should go to grocery". What a grocery's
  // own website found waits here, with no job page of its own.
  it('a grocery’s website finding waits under Grocery: Accept or Keep as is', async () => {
    const at = new Date().toISOString()
    const phone = { id: 'f1', operation: 'update', targetId: 'g', name: 'GIANT', from: 'its website', says: 'Its page says', named: null, at, notes: [], page: 'https://giant.example/store', section: 'contact', values: { phone: '215-555-0199' }, lines: [{ key: 'phone', label: 'Phone', before: '215-555-0100', after: '215-555-0199' }] }
    const store = { id: 'g', name: 'GIANT', category: 'grocery', href: '/philly/grocery/g', pages: [{ watch: { id: 'w1', url: 'https://giant.example/store', active: true, lastOkAt: at, lastRunAt: at, createdAt: at } }], findings: [phone] }
    const giant = place('g', 'GIANT', { category: 'grocery', categoryLabel: 'Grocery', href: '/philly/grocery/g' })
    const sent: unknown[] = []
    await renderPage('g', [giant], (url, init) => {
      if (url.includes('/api/admin/categories')) return { ok: true, categories: [{ id: 'grocery', pluralLabel: 'Grocery', kind: 'listing', hasAddress: true }] }
      if (url.includes('/api/admin/watches/sites')) return { ok: true, places: [store] }
      if (init?.method) {
        sent.push([init.method, url.replace(/[?&]community=philly/, ''), JSON.parse(String(init.body))])
        return { ok: true }
      }
    })
    const user = userEvent.setup()
    const open = screen.getByTestId('place-open')
    expect(within(open).getAllByTestId('waiting-group').map((g) => g.textContent)).toEqual([`From giant.example/store · ${day(at)}Phone215-555-0199Was 215-555-0100AcceptEditKeep as is`])
    await user.click(within(open).getByRole('button', { name: 'Accept' }))
    expect(sent).toEqual([['PATCH', '/api/admin/submissions/f1', { status: 'approved' }]])
  })

  // Oct 25 (the user): "Edit still sends you to the job page instead of
  // opening the change right there."
  it('Edit opens the change right here: its box, filled in with what was read, saved to the listing', async () => {
    const at = new Date().toISOString()
    const phone = { id: 'f1', operation: 'update', targetId: 'g', name: 'GIANT', from: 'its website', says: 'Its page says', named: null, at, notes: [], page: 'https://giant.example/store', section: 'contact', values: { phone: '215-555-0199' }, lines: [{ key: 'phone', label: 'Phone', before: '215-555-0100', after: '215-555-0199' }] }
    const store = { id: 'g', name: 'GIANT', category: 'grocery', href: '/philly/grocery/g', pages: [], findings: [phone] }
    const giant = place('g', 'GIANT', { category: 'grocery', categoryLabel: 'Grocery', href: '/philly/grocery/g' })
    const category = makeCategory({ id: 'grocery', hasPhone: true, detailFields: [] })
    const item = makeListing({ id: 'g', category: 'grocery', name: 'GIANT', address: '1 Main St', phone: '215-555-0100' })
    await renderPage('g', [giant], (url) => {
      if (url.includes('/api/admin/categories')) return { ok: true, categories: [{ id: 'grocery', pluralLabel: 'Grocery', kind: 'listing', hasAddress: true }] }
      if (url.includes('item=g')) return { ok: true, item, category }
      if (url.includes('/api/admin/watches/sites')) return { ok: true, places: [store] }
    })
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    const user = userEvent.setup()
    await user.click(within(screen.getByTestId('place-open')).getByRole('button', { name: 'Edit' }))
    expect(vi.mocked(fetchJson).mock.calls.map(([u]) => u)).toContain('/api/admin/watches/google?item=g&community=philly')
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByDisplayValue('(215) 555-0199')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Save to the listing' }))
    const [url, init] = fetchMock.mock.calls.find(([u]) => String(u).includes('/api/admin/submissions/'))!
    expect(String(url)).toBe('/api/admin/submissions/f1?community=philly')
    const body = JSON.parse(String(init!.body))
    expect(body).toMatchObject({ status: 'approved', payload: { phone: '(215) 555-0199', address: '1 Main St' } })
    fetchMock.mockRestore()
  })

  it('Edit on a group of several changes opens each one’s box in turn', async () => {
    const at = new Date().toISOString()
    const page = 'https://lmc.example/hours'
    const note = (id: string, key: string, label: string, after: string) => ({ id, operation: 'update', targetId: 'lmc', name: 'LMC', from: 'its website', says: 'Its page says', named: null, at, notes: [], page, section: key, values: { [`${key}_notes`]: after }, lines: [{ key: `${key}_notes`, label, before: '—', after }] })
    const mikvah = {
      id: 'lmc', name: 'LMC', href: '/philly/mikvahs/lmc', website: 'https://lmc.example', pages: [], off: false, reason: null, fields: [],
      sections: [{ section: 'women', label: 'Women’s', hours: null, notes: 'women_notes', now: {} }, { section: 'men', label: 'Men’s', hours: null, notes: 'men_notes', now: {} }],
      findings: [note('s1', 'women', 'Women’s Notes', 'Call ahead.'), note('s2', 'men', 'Men’s Notes', 'Fridays only.')],
    }
    const category = makeCategory({ id: 'mikvah', detailFields: [{ key: 'women_notes', label: 'Women’s Notes', type: 'textarea' }, { key: 'men_notes', label: 'Men’s Notes', type: 'textarea' }] })
    const item = makeListing({ id: 'lmc', category: 'mikvah', name: 'LMC' })
    await renderPage('lmc', [place('lmc', 'LMC', { category: 'mikvah', categoryLabel: 'Mikvahs', href: '/philly/mikvahs/lmc' })], (url, init) => {
      if (url.includes('/api/admin/categories')) return { ok: true, categories: [{ id: 'mikvah', pluralLabel: 'Mikvahs', kind: 'listing', hasAddress: true }] }
      if (url.includes('item=lmc')) return { ok: true, item, category }
      if (url.includes('/api/admin/watches/hours') && !url.includes('job=times') && !init?.method) return { name: 'Mikvah hours', places: [mikvah] }
    })
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    const user = userEvent.setup()
    expect(screen.getAllByTestId('waiting-group')).toHaveLength(1)
    await user.click(within(screen.getByTestId('place-open')).getByRole('button', { name: 'Edit' }))
    let sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByDisplayValue('Call ahead.')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Save to the listing' }))
    sheet = await screen.findByRole('dialog')
    expect(await within(sheet).findByDisplayValue('Fridays only.')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Save to the listing' }))
    const sentTo = fetchMock.mock.calls.map(([u]) => String(u)).filter((u) => u.includes('/api/admin/submissions/'))
    expect(sentTo).toEqual(['/api/admin/submissions/s1?community=philly', '/api/admin/submissions/s2?community=philly'])
    fetchMock.mockRestore()
  })

  it('a new place the guide has archived: Bring it back first, then Add as new or Don’t add', async () => {
    const at = new Date().toISOString()
    const lines = [{ key: 'kosherCert', label: 'Kosher Certification', before: '—', after: 'Keystone-K' }]
    const f = { id: 'n1', operation: 'create', targetId: null, name: 'Rita’s', from: 'Mekor Habracha’s list', says: 'The list says', named: null, at, notes: [], lines, values: { kosherCert: ['Keystone-K'] }, address: '1 Main St', category: 'restaurant' }
    const kosher = {
      available: true, categories: [], counts: {}, places: [],
      lists: [{ list: 'mekor', url: 'https://mekor.example/list', watch: null, error: null, entries: 1, updated: null }],
      newPlaces: [{ name: 'Rita’s', address: '1 Main St', on: [{ list: 'mekor', name: 'Rita’s', url: '', says: '' }], archived: 'Rita’s Water Ice', archivedId: 'r-old', filed: 'queued', findings: [f] }],
    }
    const sent: unknown[] = []
    await renderPage('new:Rita’s', [], (url, init) => {
      if (url.includes('/api/admin/categories')) return { ok: true, categories: [{ id: 'restaurant', pluralLabel: 'Food', kind: 'listing', hasAddress: true }] }
      if (url.includes('/api/admin/watches/kosher') && !init?.method) return { ok: true, ...kosher }
      if (init?.method) {
        sent.push([init.method, url.replace(/[?&]community=philly/, ''), JSON.parse(String(init.body))])
        return { ok: true }
      }
    })
    const user = userEvent.setup()
    const [g] = within(screen.getByTestId('place-open')).getAllByTestId('waiting-group')
    expect(within(g).getAllByRole('button').map((b) => b.textContent)).toEqual(['Bring it back', 'Add as new', 'Don’t add'])
    await user.click(within(g).getByRole('button', { name: 'Bring it back' }))
    expect(sent).toEqual([['POST', '/api/admin/watches/kosher', { action: 'restore', resourceId: 'r-old', id: 'n1' }]])
  })

  it('a closure: Keep closed or Show as open', async () => {
    const at = new Date().toISOString()
    const ritas = place('r', 'Rita’s', { closure: { status: 'CLOSED_TEMPORARILY', shownOpen: false, since: at, readAt: at, kept: null } })
    const sent: unknown[] = []
    await renderPage('r', [ritas], (url, init) => {
      if (init?.method) {
        sent.push(JSON.parse(String(init.body)))
        return { ok: true }
      }
    })
    const user = userEvent.setup()
    const [g] = within(screen.getByTestId('place-open')).getAllByTestId('waiting-group')
    expect(g.textContent).toBe(`From its Google listing · ${day(at)}Open or closedClosed for nowWas OpenOn the siteShown closed since ${day(at)}Opens again by itself when Google says open.Keep closedShow as open`)
    await user.click(within(g).getByRole('button', { name: 'Keep closed' }))
    expect(sent).toEqual([{ action: 'open', open: false, id: 'r' }])
  })

  // Nov 1, boards Rule4, Listing6, Menu5, Change5: a job's row opens a page
  // that already exists. With nothing to decide, that's the listing.
  describe('nothing waiting: its listing, as in Places', () => {
    const at = new Date(Date.now() - 3_600_000).toISOString()
    const page = { id: 'w1', url: 'https://kesher.example/davening', active: true, lastRunAt: at, lastOkAt: at, lastError: null, failingSince: null, createdAt: at, lastCheck: { at, what: 'times', from: 'page', result: 'agrees', read: [], parts: [{ part: 'weekday', size: 1 }], differences: [], queue: null } }
    const shul = { id: 'a', name: 'Kesher Israel', href: '/philly/synagogues/a', website: 'https://kesher.example', pages: [{ watch: page }], off: false, reason: null, fields: [], times: { key: 'minyanim', minyanim: [{ id: 'm', tefillah: 'shacharis', days: ['mon'], time: '7 AM' }], schedules: [] } }
    const shulCategory = makeCategory({ id: 'synagogue', label: 'Synagogue', pluralLabel: 'Synagogues', detailFields: [{ key: 'minyanim', label: 'Minyanim', type: 'minyanim' }, { key: 'website', label: 'Website', type: 'url' }] as never })
    const row = (over = {}) => ({ id: 'a', name: 'Kesher Israel', category: 'synagogue', status: 'approved', hasAddress: true, changedAt: at, listing: makeListing({ id: 'a', name: 'Kesher Israel', category: 'synagogue', minyanim: [{ id: 'm', tefillah: 'shacharis', days: ['mon'], time: '7 AM' }], ...over } as never) })
    const posts: unknown[] = []
    const listingPage = (over: { places?: unknown[]; job?: (url: string) => unknown; google?: unknown[] } = {}) =>
      renderPage('a', over.google ?? [place('a', 'Kesher Israel')], (url, init) => {
        if (init?.method === 'POST') {
          const body = JSON.parse(String(init.body))
          posts.push([url.replace(/[?&]community=philly/, ''), body])
          return { ok: true }
        }
        if (url.includes('/api/admin/categories')) return { ok: true, categories: [shulCategory] }
        if (url.includes('/api/admin/listings')) return { ok: true, places: over.places ?? [row()], categories: [shulCategory] }
        return over.job?.(url)
      })
    const withTimes = (url: string) => (url.includes('job=times') ? { name: 'Shul times', places: [shul] } : undefined)
    afterEach(() => {
      posts.length = 0
    })

    it('opens the listing, not a watch screen, and each row names only its job', async () => {
      await listingPage({ job: withTimes })
      expect(screen.queryByTestId('place-open')).toBeNull()
      expect(screen.getByRole('button', { name: 'No changes yet' })).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Archive it' })).toBeTruthy()
      const jobs = screen.getAllByTestId('row-job').map((j) => j.dataset.job)
      expect(jobs).toContain('Website')
      expect(jobs).toContain('Google')
      for (const job of jobs) expect(job).not.toMatch(/\d/)
    })

    // Board W3, Nov 25: what it's read from, at the top, each with its own way to fill it.
    // Nov 25: every row says its own source, so no Read from box; what only
    // it had moved to the row it's about.
    it('opens with no Read from box', async () => {
      await listingPage({ job: withTimes, places: [row({ website: 'https://kesher.example' })] })
      expect(screen.queryByRole('region', { name: 'Read from' })).toBeNull()
    })

    it('a place Google hasn’t matched: its name row says so, with Find it on Google', async () => {
      await listingPage({ job: withTimes, google: [place('a', 'Kesher Israel', { matched: false })] })
      const user = userEvent.setup()
      const name = screen.getAllByTestId('row-job').find((j) => j.closest('button')?.textContent?.includes('Kesher Israel'))!
      expect(name).toHaveTextContent('Not checked')
      await user.click(name.closest('button')!)
      expect(screen.getByTestId('row-source')).toHaveTextContent('Not found on Google · Find it on Google')
      await user.click(screen.getByRole('button', { name: 'Find it on Google' }))
      expect(await screen.findByRole('dialog')).toBeTruthy()
    })

    describe('this week’s schedule, with no email reading it', () => {
      const openWeek = async (job: (url: string) => unknown) => {
        await listingPage({ job })
        await userEvent.click(screen.getByRole('button', { name: /^This week’s schedule/ }))
      }
      it('says what to sign up with', async () => {
        await openWeek((url) => (url.includes('community-email') ? { email: 'guide@example.org' } : url.includes('newsletters') ? { newsletters: [] } : withTimes(url)))
        expect(await screen.findByText(/Sign up for its emails with guide@example.org/)).toBeTruthy()
      })
      // Nov 29: no Gmail to set up. Without an address of its own the
      // site has nothing to sign up with, and says nothing.
      it('with no address to sign up with, no Gmail line and no Set it up', async () => {
        let read = false
        await openWeek((url) => {
          if (url.includes('newsletters')) read = true
          return url.includes('community-email') ? { email: null } : url.includes('newsletters') ? { newsletters: [] } : withTimes(url)
        })
        await waitFor(() => expect(read).toBe(true))
        await act(async () => {})
        expect(screen.queryByText(/Sign up for its emails/)).toBeNull()
        expect(screen.queryByText(/Gmail/)).toBeNull()
        expect(screen.queryByRole('link', { name: 'Set it up' })).toBeNull()
      })
      it('an email that came in linked to nothing: Link it links it here', async () => {
        await openWeek((url) => (url.includes('community-email') ? { email: 'guide@example.org' } : url.includes('newsletters') ? { newsletters: [{ watchId: 'n1', email: 'office@kesher.example', shul: null }] } : withTimes(url)))
        expect(await screen.findByText(/An email from office@kesher.example came in/)).toBeTruthy()
        await userEvent.click(screen.getByRole('button', { name: 'Link it' }))
        await waitFor(() => expect(posts).toContainEqual(['/api/admin/watches', { action: 'link', id: 'n1', resourceId: 'a' }]))
      })
    })

    // Board N4, Nov 25: Change opens a field in the row itself; its Done saves it.
    it('its row opened says where it’s read, and Change opens a field that Done saves', async () => {
      await listingPage({ job: withTimes })
      const user = userEvent.setup()
      const minyans = screen.getAllByTestId('row-job').find((j) => j.dataset.job === 'Website')!.closest('button')!
      await user.click(minyans)
      // The user, Nov 26: the line says its sticker's own words.
      expect(screen.getByTestId('row-source')).toHaveTextContent(`Checked nightly from kesher.example/davening · last ${day(at)}`)
      expectLineUnderCard()
      // The user, Nov 26: what to do on the right, apart from what it says.
      const actions = screen.getByTestId('row-source-actions')
      // Read now, Edit and Remove are icons, each named for the row (L2i, Nov 28).
      expect(iconsOn(actions)).toEqual(['read', 'edit', 'remove'])
      expect(within(actions).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Read now Usual weekday times', 'Edit Usual weekday times', 'Remove Usual weekday times'])
      expect(actions).toHaveClass('ml-auto')
      expect(screen.queryByTestId('source-field')).toBeNull()
      await user.click(within(screen.getByTestId('row-source')).getByRole('button', { name: /^Edit\b/ }))
      expect(screen.queryByTestId('source-screen')).toBeNull()
      const input = screen.getByTestId('source-field')
      expect(input).toHaveValue('https://kesher.example/davening')
      expect(input.closest('.bg-white')).not.toBeNull()
      // The line stays, its Change gone, and the field is under it (the
      // user, Nov 28: not over it, as Nov 25 had it).
      const line = screen.getByTestId('row-source')
      expect(line).toHaveTextContent('Checked nightly from kesher.example/davening')
      expect(within(line).queryByRole('button', { name: /^Edit\b/ })).toBeNull()
      expect(line.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      await user.clear(input)
      await user.type(input, 'https://kesher.example/times')
      expect(posts).toEqual([])
      await user.click(screen.getByRole('button', { name: 'Done' }))
      await waitFor(() => expect(posts).toEqual([['/api/admin/watches/hours?job=times', { action: 'give', resourceId: 'a', url: 'https://kesher.example/times', replaces: 'w1' }]]))
    })

    // Nov 25: a row nothing reads shows no field till Add a page is tapped.
    it('a row nothing reads: Add a page opens its field', async () => {
      await listingPage({ job: (url) => (url.includes('job=times') ? { name: 'Shul times', places: [] } : undefined) })
      const user = userEvent.setup()
      await user.click(screen.getAllByTestId('row-job').find((j) => j.closest('button')?.textContent?.includes('Usual weekday times'))!.closest('button')!)
      expect(screen.queryByTestId('source-field')).toBeNull()
      await user.click(screen.getByRole('button', { name: /^Add a page/ }))
      expect(screen.getByTestId('source-field')).toHaveValue('')
      expect(screen.queryByRole('button', { name: /^Add a page/ })).toBeNull()
    })

    it('Done with the field left as it was, or emptied, changes nothing', async () => {
      await listingPage({ job: withTimes })
      const user = userEvent.setup()
      await user.click(screen.getAllByTestId('row-job').find((j) => j.dataset.job === 'Website')!.closest('button')!)
      await user.click(within(screen.getByTestId('row-source')).getByRole('button', { name: /^Edit\b/ }))
      await user.click(screen.getByRole('button', { name: 'Done' }))
      await waitFor(() => expect(screen.queryByTestId('source-field')).toBeNull())
      await user.click(screen.getAllByTestId('row-job').find((j) => j.dataset.job === 'Website')!.closest('button')!)
      await user.click(within(screen.getByTestId('row-source')).getByRole('button', { name: /^Edit\b/ }))
      await user.clear(screen.getByTestId('source-field'))
      await user.click(screen.getByRole('button', { name: 'Done' }))
      await waitFor(() => expect(screen.queryByTestId('source-field')).toBeNull())
      expect(posts).toEqual([])
    })

    // Nov 1 (SavedRead15, SavedAgrees15, SavedFailed15, SavedGoogle15,
    // ReadChange16, ReadWaiting16): the way To do shows what a watch found.
    describe('Read now on its source line', () => {
      const change = {
        id: 'sub-1', status: 'pending', operation: 'update', target_type: 'listing', target_id: 'a', created_at: at, source: 'watch',
        payload: { category: 'synagogue', name: 'Kesher Israel', address: '', details: { minyanim: [] } },
        current: { id: 'a', category: 'synagogue', name: 'Kesher Israel', address: '', details: { minyanim: [{ id: 'm', tefillah: 'Mincha', time: '16:50', days: [0] }] } },
      }
      let release: () => void = () => {}
      let held: Promise<void> = Promise.resolve()
      /** A read, as its routes answer. `filed`: what it files, in the queue. */
      const readPage = (answer: { lastError?: string | null; filed?: boolean; findings?: unknown[] } = {}) => {
        let read = false
        const sent: [string, Record<string, unknown>][] = []
        return renderPage('a', [place('a', 'Kesher Israel', { fields: [field('Name', 'google')] })], (url, init) => {
          if (init?.method === 'POST') {
            const body = JSON.parse(String(init.body))
            sent.push([url.replace(/[?&]community=philly/, ''), body])
            read = true
            return { ok: true, read: body.id ? undefined : ['w1'], pages: [{ watch: { ...page, lastError: answer.lastError ?? null } }] }
          }
          if (init?.method === 'PATCH') return { ok: true }
          if (url.includes('/found')) return { ok: true, found: read && answer.filed ? [{ id: 'sub-1', payload: {} }] : [] }
          if (url.includes('/api/admin/submissions')) return held.then(() => ({ ok: true, submissions: [change] }))
          if (url.includes('/api/admin/categories')) return { ok: true, categories: [shulCategory] }
          if (url.includes('/api/admin/listings')) return { ok: true, places: [row()], categories: [shulCategory] }
          if (url.includes('job=times')) return { name: 'Shul times', places: [{ ...shul, findings: read ? answer.findings ?? [] : [] }] }
          return undefined
        }).then(() => sent)
      }
      const openRow = async (user: ReturnType<typeof userEvent.setup>) => {
        await user.click(screen.getAllByTestId('row-job').find((j) => j.dataset.job === 'Website')!.closest('button')!)
        return within(screen.getByTestId('row-source')).getByRole('button', { name: /^Read now\b/ })
      }

      it('agreeing, it reads each page as the job does and just dates the row', async () => {
        const sent = await readPage()
        const user = userEvent.setup()
        await user.click(await openRow(user))
        expect(sent).toEqual([
          ['/api/admin/watches/hours?job=times', { action: 'check', resourceId: 'a' }],
          ['/api/admin/watches/hours?job=times', { action: 'check', resourceId: 'a', id: 'w1' }],
        ])
        expect(await screen.findByText(/just now/)).toBeTruthy()
        expect(screen.queryByTestId('place-frame')).toBeNull()
      })

      it('differing, it opens To do’s change screen; Back leaves it waiting, not answered', async () => {
        held = new Promise((done) => { release = done })
        const finding = { id: 'sub-1', from: 'its website', lines: [{ key: 'minyanim', label: 'Times', before: '', after: '' }] }
        await readPage({ filed: true, findings: [finding] })
        const user = userEvent.setup()
        await user.click(await openRow(user))
        // Still reading until its screen is up, not a line that flashes past.
        await waitFor(() => expect(vi.mocked(fetchJson).mock.calls.some(([url]) => String(url).includes('/api/admin/submissions'))).toBe(true))
        expect(screen.getAllByTestId('row-source')[0]).toHaveTextContent('Reading its website…')
        const scrolled = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
        release()
        // To do's change screen (TodoChange), with To do's two answers:
        // not a screen of its own with "Edit, then update" and "Leave it".
        const review = await screen.findByTestId('place-frame')
        expect(scrolled).toHaveBeenCalledWith(0, 0)
        expect(within(within(review).getByRole('group', { name: 'Decide' })).getAllByRole('button')).toHaveLength(2)
        expect(within(review).queryByRole('button', { name: 'Edit, then update' })).toBeNull()
        expect(review).not.toHaveTextContent('1 of 1')
        await user.click(within(review).getByRole('button', { name: 'Back' }))
        expect(screen.queryByTestId('place-frame')).toBeNull()
        expect(vi.mocked(fetchJson).mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false)
        const line = screen.getAllByTestId('row-source')[0]
        expect(line).toHaveTextContent('Its website has a change · Open')
        await user.click(within(line).getByRole('button', { name: 'Open' }))
        expect(await screen.findByTestId('place-frame')).toBeTruthy()
      })

      it('failing, it says so in red and keeps its way to read again or change it', async () => {
        await readPage({ lastError: 'down' })
        const user = userEvent.setup()
        await user.click(await openRow(user))
        expect((await screen.findByText('Couldn’t read its website')).closest('[data-testid="row-source"]')).toHaveClass('text-red-700')
        const lines = screen.getAllByTestId('row-source')
        const last = lines[lines.length - 1]
        expect(within(last).getByRole('button', { name: /^Read now\b/ })).toBeTruthy()
        expect(within(last).getByRole('button', { name: /^Edit\b/ })).toBeTruthy()
        // Nothing's keeping it current: Not checked, not Checked nightly (Nov 25).
        const sticker = screen.getAllByTestId('row-job').find((j) => j.dataset.job === 'Website')!
        expect(sticker).toHaveTextContent('Not checked')
      })

      it('none on what Google keeps', async () => {
        await listingPage({ job: withTimes })
        const user = userEvent.setup()
        await user.click(screen.getAllByTestId('row-job').find((j) => j.dataset.job === 'Google')!.closest('button')!)
        expect(within(screen.getByTestId('row-source')).queryByRole('button', { name: /^Read now\b/ })).toBeNull()
      })
    })

    // The user, Nov 28: Remove on the line, beside Change, not inside it.
    it('Remove, on its line beside Change: nothing asked first', async () => {
      await listingPage({ job: withTimes })
      const user = userEvent.setup()
      await user.click(screen.getAllByTestId('row-job').find((j) => j.dataset.job === 'Website')!.closest('button')!)
      expect(iconsOn(screen.getByTestId('row-source-actions'))).toEqual(['read', 'edit', 'remove'])
      await user.click(within(screen.getByTestId('row-source')).getByRole('button', { name: /^Remove\b/ }))
      expect(posts).toEqual([['/api/admin/watches/hours?job=times', { action: 'stop', resourceId: 'a', id: 'w1' }]])
    })

    // The user, Nov 28: as a kosher list's row does, editing a source hides
    // its line's buttons; Cancel brings them back.
    it('editing a source, its line keeps its words and loses Read now and Remove', async () => {
      await listingPage({ job: withTimes })
      const user = userEvent.setup()
      await user.click(screen.getAllByTestId('row-job').find((j) => j.dataset.job === 'Website')!.closest('button')!)
      await user.click(within(screen.getByTestId('row-source')).getByRole('button', { name: /^Edit\b/ }))
      expect(screen.getByTestId('source-field')).toBeTruthy()
      expect(screen.getByTestId('row-source')).toHaveTextContent('kesher.example')
      expect(screen.queryByTestId('row-source-actions')).toBeNull()
      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(iconsOn(screen.getByTestId('row-source-actions'))).toEqual(['read', 'edit', 'remove'])
    })

    it('a page removed says Removed; Change and Done start it, and a failed read says so and stays open', async () => {
      const off = { ...shul, off: true }
      await renderPage('a', [place('a', 'Kesher Israel')], (url, init) => {
        if (init?.method === 'POST') {
          const body = JSON.parse(String(init.body))
          posts.push([url.replace(/[?&]community=philly/, ''), body])
          if (body.action === 'check') return body.id ? { pages: [{ watch: { id: 'w1', url: page.url, lastError: 'It wouldn’t open' }, source: '' }] } : { read: ['w1'] }
          return { ok: true }
        }
        if (url.includes('/api/admin/categories')) return { ok: true, categories: [shulCategory] }
        if (url.includes('/api/admin/listings')) return { ok: true, places: [row()], categories: [shulCategory] }
        return url.includes('job=times') ? { name: 'Shul times', places: [off] } : undefined
      })
      const user = userEvent.setup()
      const job = screen.getAllByTestId('row-job').find((j) => j.dataset.job === 'Stopped')!
      expect(job).toHaveTextContent('Not checked')
      await user.click(job.closest('button')!)
      expect(screen.getByTestId('row-source')).toHaveTextContent('Removed · Read again')
      await user.click(within(screen.getByTestId('row-source')).getByRole('button', { name: /^Edit\b/ }))
      const input = screen.getByTestId('source-field')
      expect(input).toHaveValue(page.url)
      // Start reading again: the page, given again, and Done.
      await user.clear(input)
      await user.type(input, `${page.url}/`)
      await user.click(screen.getByRole('button', { name: 'Done' }))
      await waitFor(() =>
        expect(posts).toEqual([
          ['/api/admin/watches/hours?job=times', { action: 'on', resourceId: 'a' }],
          ['/api/admin/watches/hours?job=times', { action: 'check', resourceId: 'a' }],
          ['/api/admin/watches/hours?job=times', { action: 'check', resourceId: 'a', id: 'w1' }],
        ]),
      )
      // It couldn't be read: the row stays open, saying so.
      expect(await screen.findByText('Couldn’t read that page')).toBeTruthy()
      expect(screen.getByTestId('source-field')).toBeTruthy()
    })

    it('a page removed: Read again reads it at once, from the address it had', async () => {
      const off = { ...shul, off: true }
      await renderPage('a', [place('a', 'Kesher Israel')], (url, init) => {
        if (init?.method === 'POST') {
          const body = JSON.parse(String(init.body))
          posts.push([url.replace(/[?&]community=philly/, ''), body])
          if (body.action === 'check') return body.id ? { pages: [{ watch: { id: 'w1', url: page.url, lastError: 'It wouldn’t open' }, source: '' }] } : { read: ['w1'] }
          return { ok: true }
        }
        if (url.includes('/api/admin/categories')) return { ok: true, categories: [shulCategory] }
        if (url.includes('/api/admin/listings')) return { ok: true, places: [row()], categories: [shulCategory] }
        return url.includes('job=times') ? { name: 'Shul times', places: [off] } : undefined
      })
      const user = userEvent.setup()
      const job = screen.getAllByTestId('row-job').find((j) => j.dataset.job === 'Stopped')!
      expect(job).toHaveTextContent('Not checked')
      await user.click(job.closest('button')!)
      await user.click(within(screen.getByTestId('row-source')).getByRole('button', { name: 'Read again' }))
      await waitFor(() => expect(posts[0]).toEqual(['/api/admin/watches/hours?job=times', { action: 'on', resourceId: 'a' }]))
      expect(screen.queryByTestId('source-field')).toBeNull()
    })

    it('a Google field: From Google, and no Stop on its line', async () => {
      const phoneCategory = shulCategory
      const fields = [field('Name', 'google'), field('Phone', 'google')]
      await renderPage('a', [place('a', 'Kesher Israel', { fields })], (url, init) => {
        if (init?.method === 'POST') {
          const body = JSON.parse(String(init.body))
          posts.push([url.replace(/[?&]community=philly/, ''), body])
          if (body.action === 'use_field') throw new Error('Google has no phone for this place')
          return { ok: true }
        }
        if (url.includes('item=a')) return { ok: true, item: makeListing({ id: 'a', name: 'Kesher Israel', category: 'synagogue' }), category: 'synagogue' }
        if (url.includes('/api/admin/categories')) return { ok: true, categories: [phoneCategory] }
        if (url.includes('/api/admin/listings')) return { ok: true, places: [row({ phone: '215-555-0100', address: '1 Main St' })], categories: [phoneCategory] }
      })
      const user = userEvent.setup()
      await user.click(screen.getAllByTestId('row-job').find((j) => j.dataset.job === 'Google' && j.closest('button')?.textContent?.includes('215'))!.closest('button')!)
      const line = () => screen.getByTestId('row-source')
      // Google keeps several rows; this one is stopped by typing over it.
      expect(line()).toHaveTextContent(`Checked nightly from Google · last ${day(new Date().toISOString())}`)
      expect(within(line()).queryByRole('button', { name: 'Stop' })).toBeNull()
      expectLineUnderCard()
      expect(posts).toEqual([])
    })

    it('says so for a place nothing watches', async () => {
      await renderPage('gone', [place('a', 'Kesher Israel')], (url) => (url.includes('/api/admin/listings') ? { ok: true, places: [], categories: [] } : undefined))
      expect(screen.getByText('Nothing is watching this place now.')).toBeTruthy()
      expect(screen.queryByTestId('place-open')).toBeNull()
    })

    it('says it couldn’t load a place whose list didn’t come back', async () => {
      await renderPage('gone', [place('a', 'Kesher Israel')])
      expect(screen.getByText('Couldn’t load this place.')).toBeTruthy()
    })
  })

  // The user, Oct 31: Sababa Falafel, from the Google job, opened a page of
  // every Food place with its card far below the fold.
  it('is only that place, under its name, and Back goes where it was opened from', async () => {
    const places = [place('a', 'Kesher Israel'), place('b', 'Lower Merion Synagogue')]
    for (const [from, label, href] of [['todo', 'To do', '/philly/admin'], ['job/google', 'Google', '/philly/admin/watches/job/google'], [undefined, 'Watches', '/philly/admin/watches']] as const) {
      await renderPage('a', places, undefined, from)
      expect(screen.getByRole('heading', { name: 'Kesher Israel' })).toBeTruthy()
      expect(screen.queryByText('Lower Merion Synagogue')).toBeNull()
      expect(screen.queryByRole('tab')).toBeNull()
      expect(screen.getByRole('link', { name: new RegExp(label) })).toHaveAttribute('href', href)
      cleanup()
    }
  })

  describe('once it’s decided', () => {
    const at = new Date().toISOString()
    const closed = { closure: { status: 'CLOSED_TEMPORARILY', shownOpen: false, since: at, readAt: at, kept: null } }
    const decided = { closure: { status: 'CLOSED_TEMPORARILY', shownOpen: false, since: at, readAt: at, kept: at } }

    it('goes back when nothing is left to do for it', async () => {
      mockRouter.push.mockClear()
      let row = place('r', 'Rita’s', closed)
      await renderPage('r', [], (url, init) => {
        if (url.includes('/api/admin/watches/google') && init?.method) {
          row = place('r', 'Rita’s', decided)
          return { ok: true }
        }
        if (url.includes('/api/admin/watches/google')) return { ok: true, counts: {}, places: [row] }
      }, 'todo')
      expect(mockRouter.push).not.toHaveBeenCalled()
      await userEvent.setup().click(within(screen.getByTestId('waiting-group')).getByRole('button', { name: 'Keep closed' }))
      await act(() => new Promise((r) => setTimeout(r, 0)))
      expect(mockRouter.push).toHaveBeenCalledWith('/philly/admin')
    })

    it('stays while something else is left', async () => {
      mockRouter.push.mockClear()
      const compare = { at, rows: [{ field: 'phone', label: 'Phone', google: '610-555-0199', changed: true }] }
      const fields = [field('Name', 'google'), { field: 'phone', label: 'Phone', value: '610-555-0100', by: { kind: 'google' } }]
      let row = place('r', 'Rita’s', { ...closed, compare, fields })
      await renderPage('r', [], (url, init) => {
        if (url.includes('/api/admin/watches/google') && init?.method) {
          row = place('r', 'Rita’s', { ...decided, compare, fields })
          return { ok: true }
        }
        if (url.includes('/api/admin/watches/google')) return { ok: true, counts: {}, places: [row] }
      }, 'todo')
      await userEvent.setup().click(within(screen.getByTestId('place-open')).getByRole('button', { name: 'Keep closed' }))
      await act(() => new Promise((r) => setTimeout(r, 0)))
      expect(mockRouter.push).not.toHaveBeenCalled()
    })

    it('doesn’t go back for what was read on an earlier visit catching up', async () => {
      mockRouter.push.mockClear()
      let row = place('r', 'Rita’s', closed)
      await renderPage('r', [], (url) => (url.includes('/api/admin/watches/google') ? { ok: true, counts: {}, places: [row] } : undefined), 'todo')
      cleanup()
      row = place('r', 'Rita’s', decided)
      await renderPage('r', [], (url) => (url.includes('/api/admin/watches/google') ? { ok: true, counts: {}, places: [row] } : undefined), 'todo')
      expect(mockRouter.push).not.toHaveBeenCalled()
    })
  })
})

// Oct 25 (the user): "the job page has all the info of eruv tracked but
// … when you click eruv it only tracks eruv status". Its Details, Map and
// what the Eruv page did with its sources, here.
describe('an eruv', () => {
  const at = new Date(Date.now() - 3_600_000).toISOString()
  const BASE = {
    id: 'x', name: 'x', covers: null, website: null, hotline: null, alertsUrl: null, statusUrl: null, statusDated: false,
    status: null, statusWords: null, statusPostedOn: null, statusCheckedAt: null, statusErrorAt: null, statusError: null,
    lineUrl: null, active: true, rawLine: null, lineReadAt: null, lineError: null, lineLeaveOut: [], lineHidePoints: false, lineMissing: [],
    statusEmail: null, statusEmailKept: null,
  }
  const LM = { ...BASE, id: 'lm', name: 'Lower Merion Eruv', covers: 'Bala Cynwyd', website: 'https://lowermerioneruv.org/', hotline: '(610) 664-5626', statusUrl: 'https://lowermerioneruv.org/status', status: 'up', statusWords: 'The Eruv is UP!', statusCheckedAt: at, lineUrl: 'https://maps.example/lm.kml', lineReadAt: at }
  const ELKINS = { ...BASE, id: 'elkins', name: 'Elkins Park Eruv', statusEmail: 'eruv@yiep.org', statusEmailKept: { messageId: 'm', subject: 'This week', sentAt: at, text: 'Shabbat shalom', words: null } }
  const NORTHEAST = { ...BASE, id: 'ne', name: 'Northeast Eruv', website: 'https://neeruv.org/' }
  const site = { id: 'w-lm', communityId: 'philly', kind: 'website', url: 'https://lowermerioneruv.org/', resourceId: null, active: true, lastRunAt: at, lastOkAt: at, lastError: null, failingSince: null, createdAt: at, lastCheck: null, createdBy: 'eruv website' }
  const posts: unknown[] = []
  const eruvPage = (id: string, found: unknown = { ok: true, found: [], error: null }) =>
    renderPage(id, [], (url, init) => {
      if (url.includes('/api/admin/categories')) return { ok: true, categories: [{ id: 'eruv-information', pluralLabel: 'Eruv Information', kind: 'eruv' }] }
      if (url.includes('/api/admin/watches/eruv') && !init?.method) return { available: true, timezone: 'America/New_York', eruvim: [LM, ELKINS, NORTHEAST], findings: [], watches: [site] }
      if (init?.method === 'POST') {
        const body = JSON.parse(String(init.body))
        posts.push([url.replace(/[?&]community=philly/, ''), body])
        return body.action === 'find' ? found : { ok: true }
      }
    })
  afterEach(() => {
    posts.length = 0
  })

  // Item 95 (Nov 28): no Read from box; its jobs are on the rows. Its
  // Website row edits the website; its Status row says what to sign up
  // with while nothing gives its status, and links a sender who wrote in.
  const withInbox = (newsletters: unknown[]) => (url: string, init?: RequestInit) => {
    if (url.includes('/api/admin/community-email')) return { email: 'guide@gmail.com' }
    if (url.includes('/api/admin/watches/newsletters')) return { newsletters }
    if (url.includes('/api/admin/categories')) return { ok: true, categories: [{ id: 'eruv-information', pluralLabel: 'Eruv Information', kind: 'eruv' }] }
    if (url.includes('/api/admin/watches/eruv') && !init?.method) return { available: true, timezone: 'America/New_York', eruvim: [LM, ELKINS, NORTHEAST], findings: [], watches: [site] }
    if (init?.method === 'POST') {
      posts.push([url.replace(/[?&]community=philly/, ''), JSON.parse(String(init.body))])
      return { ok: true }
    }
  }

  it('no Read from box; its status page, with no sign-up line beside it', async () => {
    await renderPage('lm', [], withInbox([]))
    const user = userEvent.setup()
    expect(screen.queryByRole('region', { name: 'Read from' })).toBeNull()
    await user.click(screen.getByTestId('editor-row-status'))
    expect(screen.getByTestId('editor-open-status')).not.toHaveTextContent('Sign up')
  })

  it('a sender who wrote in is linked from its Status row', async () => {
    await renderPage('lm', [], withInbox([{ watchId: 'n1', email: 'eruv@lowermerioneruv.org', shul: null }]))
    const user = userEvent.setup()
    await user.click(screen.getByTestId('editor-row-status'))
    const open = screen.getByTestId('editor-open-status')
    expect(open).toHaveTextContent('An email from eruv@lowermerioneruv.org came in')
    await user.click(within(open).getByRole('button', { name: 'Link it' }))
    expect(posts).toEqual([
      ['/api/admin/eruvim', { action: 'save', id: 'lm', edit: { statusEmail: 'eruv@lowermerioneruv.org' } }],
      ['/api/admin/watches', { action: 'remove', id: 'n1' }],
    ])
  })

  // Nov 1, boards EruvListing6, EruvStatus5.
  it('with nothing waiting, opens as a listing: every row the Eruvs job’s, but its Website', async () => {
    await eruvPage('lm')
    const user = userEvent.setup()
    expect(screen.queryByTestId('place-open')).toBeNull()
    const rowOf = (id: string) => screen.getByTestId(`editor-row-${id}`)
    expect(rowOf('status')).toHaveTextContent('Status')
    expect(rowOf('map')).toHaveTextContent('On the map')
    expect(rowOf('hotline')).toHaveTextContent('(610) 664-5626')
    for (const id of ['status', 'map', 'hotline', 'alertsUrl']) expect(within(rowOf(id)).getByTestId('row-job')).toHaveAttribute('data-job', 'Website')
    expect(within(rowOf('website')).getByTestId('row-job')).toHaveAttribute('data-job', 'Nothing')

    await user.click(rowOf('status'))
    expect(screen.getByTestId('row-source')).toHaveTextContent(`Its status page · ${day(at)}`)
    expectLineUnderCard()
    await user.click(screen.getByRole('checkbox', { name: 'Its page dates each week’s post' }))
    expect(posts).toEqual([['/api/admin/eruvim', { action: 'save', id: 'lm', edit: { statusDated: true } }]])
    posts.length = 0

    // Its status to its emails: the page emptied. The field opens under
    // its line, in the row, and Done saves it (item 95, Nov 28).
    await user.click(within(screen.getByTestId('row-source')).getByRole('button', { name: /^Edit\b/ }))
    expect(screen.getByTestId('editor-open-status')).toContainElement(screen.getByTestId('source-field'))
    await user.clear(screen.getByTestId('source-field'))
    await user.type(screen.getByTestId('source-field'), 'eruv@lowermerioneruv.org')
    expect(screen.getByTestId('source-field-email')).toHaveTextContent(/^Sign up with the guide’s email to get its emails$/)
    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(posts).toEqual([['/api/admin/eruvim', { id: 'lm', action: 'save', edit: { statusEmail: 'eruv@lowermerioneruv.org', statusUrl: '' } }]])
  })

  it('removes its map from its line; its website has a line and nothing to do', async () => {
    await eruvPage('lm')
    const user = userEvent.setup()
    await user.click(screen.getByTestId('editor-row-map'))
    await user.click(within(screen.getByTestId('row-source')).getByRole('button', { name: /^Remove\b/ }))
    expect(posts).toEqual([['/api/admin/eruvim', { id: 'lm', action: 'save', edit: { lineUrl: '' } }]])
    posts.length = 0
    await user.click(await screen.findByTestId('editor-row-website'))
    expect(screen.getByTestId('row-source')).toHaveTextContent(/^Nothing reads this$/)
  })

  it('saves what was typed, and only that; the bin archives it after asking', async () => {
    await eruvPage('lm')
    const user = userEvent.setup()
    await user.click(screen.getByTestId('editor-row-hotline'))
    await user.clear(screen.getByLabelText('Hotline'))
    await user.type(screen.getByLabelText('Hotline'), '215-555-0100')
    await user.click(screen.getByRole('button', { name: 'Update the listing' }))
    expect(posts).toEqual([['/api/admin/eruvim', { action: 'save', id: 'lm', edit: { hotline: '215-555-0100' } }]])
    expect(mockRouter.push).toHaveBeenCalled()
  })

  // Nov 9: a field made on the Eruv page (eruvFields.ts) is a row of its
  // own, after the eruv's, saved in its details with what else it keeps.
  it('a field made on the Eruv page is a row, saved in its details', async () => {
    const certified = { key: 'certifiedBy', label: 'Certified by', type: 'text' }
    const page = { id: 'eruv-information', pluralLabel: 'Eruv Information', kind: 'eruv', detailFields: [{ key: 'website', label: 'Website', type: 'url' }, certified] }
    await renderPage('lm', [], (url, init) => {
      if (url.includes('/api/admin/categories')) return { ok: true, categories: [page] }
      if (url.includes('/api/admin/watches/eruv') && !init?.method) return { available: true, timezone: 'America/New_York', eruvim: [{ ...LM, details: { certifiedBy: 'Rabbi A', kept: 'Untouched' } }], findings: [], watches: [site] }
      if (init?.method === 'POST') {
        posts.push([url.replace(/[?&]community=philly/, ''), JSON.parse(String(init.body))])
        return { ok: true }
      }
    })
    const user = userEvent.setup()
    const row = screen.getByTestId('editor-row-own-certifiedBy')
    expect(row).toHaveTextContent('Certified by')
    expect(row).toHaveTextContent('Rabbi A')
    await user.click(row)
    await user.clear(screen.getByLabelText('Certified by'))
    await user.type(screen.getByLabelText('Certified by'), 'Rabbi B')
    await user.click(screen.getByRole('button', { name: 'Update the listing' }))
    expect(posts).toEqual([['/api/admin/eruvim', { action: 'save', id: 'lm', edit: { details: { certifiedBy: 'Rabbi B', kept: 'Untouched' } } }]])
  })

  it('the bin asks first, then archives it', async () => {
    await eruvPage('lm')
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Archive it' }))
    expect(posts).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Archive it' }))
    expect(posts).toEqual([['/api/admin/eruvim', { action: 'save', id: 'lm', edit: { active: false } }]])
  })

  // Oct 26: Elkins Park's eruv map page, gone (404) every night since Oct 25.
  it('a website that doesn’t load: Stop pauses it, beside Read it now', async () => {
    const since = new Date(Date.now() - 2 * 86_400_000).toISOString()
    const gone = { ...LM, id: 'ep', name: 'Elkins Park Eruv', website: 'https://yiep.example/eruv-map', lineUrl: null, lineReadAt: null }
    const down = { ...site, id: 'w-ep', url: 'https://yiep.example/eruv-map', lastOkAt: since, lastError: 'The page answered 404', failingSince: since }
    await renderPage('ep', [], (url, init) => {
      if (url.includes('/api/admin/categories')) return { ok: true, categories: [{ id: 'eruv-information', pluralLabel: 'Eruv Information', kind: 'eruv' }] }
      if (url.includes('/api/admin/watches/eruv') && !init?.method) return { available: true, timezone: 'America/New_York', eruvim: [gone], findings: [], watches: [down] }
      if (init?.method === 'POST') {
        posts.push([url.replace(/[?&]community=philly/, ''), JSON.parse(String(init.body))])
        return { ok: true }
      }
    })
    const user = userEvent.setup()
    const problem = within(screen.getByTestId('place-open')).getByTestId('problem')
    expect(within(problem).getByRole('button', { name: 'Read it now' })).toBeTruthy()
    await user.click(within(problem).getByRole('button', { name: 'Stop' }))
    expect(within(problem).getByText('Stop reading its website?')).toBeTruthy()
    await user.click(within(problem).getByRole('button', { name: 'Stop reading' }))
    expect(posts).toContainEqual(['/api/admin/watches', { action: 'pause', id: 'w-ep' }])
  })

  it('an email it couldn’t read: say what it says, here', async () => {
    await eruvPage('elkins')
    const user = userEvent.setup()
    const open = screen.getByTestId('place-open')
    expect(within(open).getByTestId('eruv-kept-email').textContent).toContain('This week')
    await user.click(within(open).getByRole('button', { name: 'It says up' }))
    expect(posts).toEqual([['/api/admin/eruvim', { id: 'elkins', action: 'email-says', says: 'up' }]])
  })

  it('nothing gives its status: find its status page on its website, or add one', async () => {
    await eruvPage('ne', { ok: true, found: [{ url: 'https://neeruv.org/status', link: 'Status', status: 'up', words: 'The eruv is up' }], error: null })
    const user = userEvent.setup()
    const open = screen.getByTestId('place-open')
    await user.click(within(open).getByRole('button', { name: 'Find its status page' }))
    expect(posts).toEqual([['/api/admin/eruvim', { id: 'ne', action: 'find' }]])
    expect(within(open).getByTestId('eruv-found').textContent).toContain('Its “Status” page, neeruv.org/status, says it’s up')
    posts.length = 0
    await user.click(within(open).getByRole('button', { name: 'Read its status from here' }))
    expect(posts).toEqual([
      ['/api/admin/eruvim', { id: 'ne', action: 'save', edit: { statusUrl: 'https://neeruv.org/status', statusEmail: '', statusDated: false } }],
      ['/api/admin/eruvim', { id: 'ne', action: 'check' }],
    ])

    posts.length = 0
    await user.click(within(open).getByRole('button', { name: 'Add a source' }))
    await user.type(within(open).getByLabelText('Its status page, or the address its emails come from'), 'eruv@neeruv.org')
    await user.click(within(open).getByRole('button', { name: 'Add' }))
    expect(posts).toEqual([['/api/admin/eruvim', { id: 'ne', action: 'save', edit: { statusEmail: 'eruv@neeruv.org', statusUrl: '' } }]])
  })
})

// What the Hospitals and Dishes pages' Reads did with a source, here (Oct 25).
describe('stopping a hospital’s or food place’s source', () => {
  const at = new Date(Date.now() - 3_600_000).toISOString()
  const posts: unknown[] = []
  const kind = (id: string, category: string, label: string, job: (url: string) => unknown) =>
    renderPage(id, [place(category[0], category === 'hospital' ? 'CHOP' : 'Cherry Grill', { category })], (url, init) => {
      if (url.includes('/api/admin/categories')) return { ok: true, categories: [{ id: category, pluralLabel: label, kind: 'listing', hasAddress: true }] }
      if (init?.method === 'POST') {
        posts.push([url.replace(/[?&]community=philly/, ''), JSON.parse(String(init.body))])
        return { ok: true }
      }
      if (url.includes('/api/admin/watches/google')) return undefined
      return job(url)
    })
  afterEach(() => {
    posts.length = 0
  })

  it('a hospital Refuah doesn’t have: Not on Refuah, beside Give its page', async () => {
    const chop = { id: 'h', name: 'CHOP', href: '/philly/hospitals/chop', category: 'hospital', watch: null, notOnRefuah: false, source: null, line: '', refuah: null, nearby: [], boxes: [{ title: 'Bikur Cholim', keys: ['bikur'], labels: ['Bikur Cholim room'], now: {} }] }
    await kind('h', 'hospital', 'Hospitals', (url) => (url.includes('/api/admin/watches/hospitals') ? { hospitals: [chop] } : undefined))
    const user = userEvent.setup()
    const open = screen.getByTestId('place-open')
    expect(within(open).getByRole('button', { name: 'Give its page on Refuah' })).toBeTruthy()
    await user.click(within(open).getByRole('button', { name: 'Not on Refuah' }))
    expect(posts).toEqual([['/api/admin/watches/hospitals', { action: 'none', resourceId: 'h' }]])
  })

  it('a food place’s menu: Remove unlinks its menu link', async () => {
    const grill = { id: 'r', name: 'Cherry Grill', href: '/philly/restaurants/cherry', category: 'restaurant', dishes: ['Schnitzel'], website: 'https://cherrygrill88.com', menuUrl: 'https://cherrygrill88.com/menu', reading: { status: 'approved', readAt: at, sourceUrl: 'https://cherrygrill88.com/menu', dishes: [{ name: 'Schnitzel', quote: 'Schnitzel', checked: true }] } }
    const restaurant = makeCategory({ id: 'restaurant', label: 'Restaurant', pluralLabel: 'Restaurants', detailFields: [{ key: 'mainDishes', label: 'Main dishes', type: 'tags', countLabel: 'dish', showCountInHeader: true }] as never })
    const row = { id: 'r', name: 'Cherry Grill', category: 'restaurant', status: 'approved', hasAddress: true, changedAt: at, listing: makeListing({ id: 'r', name: 'Cherry Grill', category: 'restaurant', mainDishes: ['Schnitzel'] } as never) }
    await renderPage('r', [place('r', 'Cherry Grill', { category: 'restaurant' })], (url, init) => {
      if (init?.method === 'POST') {
        posts.push([url.replace(/[?&]community=philly/, ''), JSON.parse(String(init.body))])
        return { ok: true }
      }
      if (url.includes('/api/admin/categories')) return { ok: true, categories: [restaurant] }
      if (url.includes('/api/admin/listings')) return { ok: true, places: [row], categories: [restaurant] }
      if (url.includes('/api/admin/main-dishes')) return { places: [grill] }
    })
    const user = userEvent.setup()
    await user.click(screen.getAllByTestId('row-job').find((j) => j.dataset.job === 'Website')!.closest('button')!)
    expect(screen.getByTestId('row-source')).toHaveTextContent(`· last ${day(at)}`)
    expectLineUnderCard()
    // Its own screen: the sticker beside the title, as a row has it, and
    // not again by the line (the user, Nov 26).
    expect(within(screen.getByTestId('screen-aside')).getByTestId('row-job')).toHaveTextContent('Checked nightly')
    // On the title's own line, not up by Back (the user, Nov 26).
    // (The header's own `right` follows the title too, but a computer
    // draws it up on Back's line: it must share the title's box.)
    const aside = screen.getByTestId('screen-aside')
    expect(aside.previousElementSibling?.tagName).toBe('H1')
    expect(aside.parentElement?.tagName).not.toBe('HEADER')
    await user.click(within(screen.getByTestId('row-source')).getByRole('button', { name: /^Remove\b/ }))
    expect(posts).toEqual([['/api/admin/main-dishes', { action: 'unlink', resourceId: 'r' }]])
  })
})

// Oct 26 (the user: "have everything accounted for so then we can remove
// job pages"): what only the job pages did, on the kinds' pages.
describe('what the job pages did', () => {
  const posts: unknown[] = []
  const answer = (job: (url: string) => unknown) => (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      posts.push([url.replace(/[?&]community=philly/, ''), init.body instanceof FormData ? [...init.body.keys()] : JSON.parse(String(init.body))])
      return { ok: true }
    }
    return job(url)
  }
  afterEach(() => {
    posts.length = 0
  })

  it('a field nothing checks, on a place Google has: Check it against Google', async () => {
    await renderPage('b', [place('b', 'Lower Merion Synagogue', { section: 'to_check', fields: [field('Name', 'google'), field('Website', 'nothing')] })], answer(() => undefined))
    const user = userEvent.setup()
    await user.click(within(screen.getByTestId('place-open')).getByRole('button', { name: 'Check it against Google' }))
    expect(posts).toEqual([['/api/admin/watches/google', { action: 'check', id: 'b' }]])
  })

  const food = (job: (url: string) => unknown) =>
    renderPage('r', [place('r', 'Joy Cafe', { category: 'restaurant' })], (url, init) => {
      if (url.includes('/api/admin/categories')) return { ok: true, categories: [{ id: 'restaurant', pluralLabel: 'Restaurants', kind: 'listing', hasAddress: true }] }
      return answer(job)(url, init)
    })

  it('a menu that can’t be read: photos of it, or Stop reading it', async () => {
    const joy = { id: 'r', name: 'Joy Cafe', href: '/x', category: 'restaurant', dishes: ['Falafel'], website: 'https://joy.example', menuUrl: 'https://joy.example/menu', reading: { status: 'failed', readAt: new Date().toISOString() } }
    await food((url) => (url.includes('/api/admin/main-dishes') ? { places: [joy] } : undefined))
    const user = userEvent.setup()
    const open = screen.getByTestId('place-open')
    await user.upload(within(open).getByLabelText('Photos of the menu'), new File(['x'], 'menu.jpg', { type: 'image/jpeg' }))
    await user.click(within(open).getByRole('button', { name: 'Stop reading it' }))
    expect(posts).toEqual([
      ['/api/admin/main-dishes', ['action', 'resourceId', 'file']],
      ['/api/admin/main-dishes', { action: 'cant_read', resourceId: 'r' }],
    ])
  })
})
