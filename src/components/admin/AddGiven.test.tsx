// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { CategoryConfig } from '@/lib/categories'
import { renderWithProviders } from '@/test/renderWithProviders'
import { mockRouter } from '@/test/nextNavigationMock'
import AddGiven, { LATE_MS, lookLine, lookWithoutOpening, sentLine, withDrafts, type Sent } from './AddGiven'

// The guide's form (boards M2, M3): give a website or a name, see what
// it's taken for, and under the form where each one is. Made-up places only.

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community',
  useSearchParams: () => new URLSearchParams(),
}))

const categories = [
  { id: 'restaurant', label: 'Food', detailFields: [{ key: 'cert', type: 'select', holds: 'hechsher' }] },
  { id: 'synagogue', label: 'Synagogue', detailFields: [{ key: 'minyanim', type: 'minyanim' }] },
  { id: 'hotel', label: 'Hotel', detailFields: [] },
] as unknown as CategoryConfig[]

type Call = { url: string; method: string; body: unknown }
let calls: Call[] = []
let answers: Record<string, unknown>[] = []
let drafts: unknown[] = []
let looks: unknown[] = []
beforeEach(() => {
  calls = []
  answers = []
  drafts = []
  looks = []
  window.sessionStorage.clear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push({ url: String(url), method, body: init?.body ? JSON.parse(String(init.body)) : undefined })
      const sent = init?.body ? (JSON.parse(String(init.body)) as { look?: boolean }) : null
      const body = method === 'GET' ? { ok: true, drafts } : sent?.look ? { ok: true, look: looks.shift() ?? null } : { ok: true, ...(answers.shift() ?? { state: 'reading' }) }
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const show = () => renderWithProviders(<AddGiven token="t" categories={categories} />)
const type = async (text: string) => {
  await userEvent.type(screen.getByRole('textbox', { name: 'A name, or a link to a place or a list' }), text)
  await userEvent.click(screen.getByRole('button', { name: 'Add it' }))
}
// What was sent to be added: a look before sending is not one.
const posts = () => calls.filter((c) => c.method === 'POST' && !(c.body as { look?: boolean }).look)
const peeks = () => calls.filter((c) => c.method === 'POST' && (c.body as { look?: boolean }).look)
const rows = () => screen.getAllByTestId('sent-row').map((r) => r.textContent)

describe('the guide’s form', () => {
  it('sends what was typed and says it’s being read, under the box, by the place’s name', async () => {
    answers = [{ state: 'reading', name: 'Made-up Shul' }]
    show()
    expect(screen.getByRole('button', { name: 'Add it' })).toHaveProperty('disabled', true)
    await type('madeupshul.example')
    await waitFor(() => expect(rows()).toEqual(['Made-up ShulReading']))
    expect(posts()[0]).toMatchObject({ body: { given: 'madeupshul.example' } })
    expect(posts()[0].url).toContain('/api/admin/drafts')
    // The box is empty again, for the next one.
    expect(screen.getByRole('textbox', { name: 'A name, or a link to a place or a list' })).toHaveProperty('value', '')
  })

  // Board M2: what it's taken for is said before it's sent.
  it('a name or a Maps link is a place, said at once with nothing asked', async () => {
    show()
    await userEvent.type(screen.getByRole('textbox', { name: 'A name, or a link to a place or a list' }), 'Made-up Grill')
    expect(screen.getByTestId('add-look').textContent).toBe('A placeWe’ll look for it on Google Maps')
    expect(peeks()).toEqual([])
  })

  it('a website is opened once the typing stops, and a list says about how many places', async () => {
    looks = [{ kind: 'list', name: 'Made-up Vaad', about: 40 }]
    show()
    await userEvent.type(screen.getByRole('textbox', { name: 'A name, or a link to a place or a list' }), 'vaad.example/list')
    expect(screen.queryByTestId('add-look')).toBeNull()
    await waitFor(() => expect(screen.getByTestId('add-look').textContent).toBe('A list of about 40 placesMade-up Vaad'), { timeout: 3000 })
    // Once for the whole address, not once a letter.
    expect(peeks().map((c) => c.body)).toEqual([{ given: 'vaad.example/list', look: true }])
    expect(posts()).toEqual([])
  })

  // Page E, board 6 (Jan 2): the switch is there for a list alone, on, and
  // off reads it this once.
  it('a list has Tell me when this list changes, on; off reads it once and keeps nothing', async () => {
    looks = [{ kind: 'list', name: 'Made-up Vaad', about: 40 }, { kind: 'list', name: 'Made-up Council', about: 12 }]
    show()
    const box = screen.getByRole('textbox', { name: 'A name, or a link to a place or a list' })
    const tell = () => screen.queryByRole('switch', { name: 'Tell me when this list changes' })
    await userEvent.type(box, 'Made-up Grill')
    expect(tell()).toBeNull()
    await userEvent.clear(box)
    await userEvent.type(box, 'vaad.example/list')
    await waitFor(() => expect(tell()).toHaveAttribute('aria-checked', 'true'), { timeout: 3000 })
    await userEvent.click(screen.getByRole('button', { name: 'Add it' }))
    await waitFor(() => expect(posts()[0]?.body).toEqual({ given: 'vaad.example/list' }))
    await userEvent.type(box, 'council.example/list')
    await waitFor(() => expect(tell()).not.toBeNull(), { timeout: 3000 })
    await userEvent.click(tell()!)
    await userEvent.click(screen.getByRole('button', { name: 'Add it' }))
    await waitFor(() => expect(posts()[1]?.body).toEqual({ given: 'council.example/list', once: true }))
  })

  it('Fill it in yourself is under the box where the screen has it', async () => {
    const onFillIn = vi.fn()
    renderWithProviders(<AddGiven token="t" categories={categories} onFillIn={onFillIn} />)
    await userEvent.click(screen.getByRole('button', { name: 'Fill it in yourself' }))
    expect(onFillIn).toHaveBeenCalledTimes(1)
  })

  it('says why a place wasn’t drafted, and links one the guide has', async () => {
    answers = [{ state: 'not-found', name: 'Nowhere Cafe' }, { state: 'listed', name: 'Made-up Deli', id: 'l1' }]
    show()
    await type('Nowhere Cafe')
    await waitFor(() => expect(rows()).toEqual(['Nowhere CafeNot found on Google Maps']))
    await type('Made-up Deli')
    await waitFor(() => expect(rows()[0]).toBe('Made-up DeliAlready in the guide'))
    expect(within(screen.getAllByTestId('sent-row')[0]).getByRole('link').getAttribute('href')).toBe('/test-community/admin/places?place=l1')
  })

  it('asks which page when it can’t tell, offering the pages a draft can fill, and sends the pick', async () => {
    answers = [{ state: 'which-page', name: 'Made-up Judaica' }, { state: 'reading', name: 'Made-up Judaica' }]
    show()
    await type('Made-up Judaica')
    const group = await screen.findByRole('group', { name: 'Which page is it for?' })
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Food', 'Synagogue'])
    await userEvent.click(within(group).getByRole('button', { name: 'Synagogue' }))
    await waitFor(() => expect(rows()).toEqual(['Made-up JudaicaReading']))
    expect(posts()[1].body).toEqual({ given: 'Made-up Judaica', page: 'synagogue' })
  })

  it('a calendar is added; a list it reads says how many places have arrived', async () => {
    answers = [{ state: 'calendar', given: 'https://shul.example/calendar' }, { state: 'list', name: 'Made-up Vaad', given: 'https://vaad.example/list' }]
    show()
    await type('shul.example/calendar')
    await waitFor(() => expect(rows()).toEqual(['shul.example/calendarAdded. Its events will be in To do']))
    await type('vaad.example/list')
    await waitFor(() => expect(rows()[0]).toBe('Made-up VaadReading the list'))
    expect(screen.getAllByTestId('sent-row')[0].dataset.state).toBe('list')
  })

  it('a draft from earlier today is there to open, in To do', async () => {
    drafts = [{ id: 's9', given: 'madeupgrill.example', name: 'Made-up Grill', look: 2, at: new Date().toISOString() }]
    show()
    await waitFor(() => expect(rows()).toEqual(['Made-up GrillReady to check · 2 to look at']))
    expect(within(screen.getByTestId('sent-row')).getByRole('link').getAttribute('href')).toBe('/test-community/admin?open=s9')
  })
})

describe('what a thing given is taken for', () => {
  it('says the kind and what is known of it', () => {
    expect(lookLine({ kind: 'calendar' })).toEqual({ name: 'A calendar', line: 'Its events will be in To do' })
    expect(lookLine({ kind: 'place', by: 'website', name: 'Made-up Shul' })).toEqual({ name: 'A place', line: 'Made-up Shul' })
    expect(lookLine({ kind: 'place', by: 'maps' }).line).toBe('From its Google Maps link')
    expect(lookLine({ kind: 'wont-open' })).toMatchObject({ warn: true })
  })

  it('only a website needs opening: a calendar is known by its address', () => {
    expect(lookWithoutOpening('Made-up Grill')).toEqual({ kind: 'place', by: 'name' })
    expect(lookWithoutOpening('https://maps.app.goo.gl/abc')).toEqual({ kind: 'place', by: 'maps' })
    expect(lookWithoutOpening('shul.example/calendar')).toEqual({ kind: 'calendar' })
    expect(lookWithoutOpening('vaad.example/list')).toBeNull()
    expect(lookWithoutOpening('   ')).toBeNull()
  })
})

describe('what was sent, with what has arrived', () => {
  const now = Date.parse('2026-12-24T15:00:00Z')
  const reading = (given: string, ago: number): Sent => ({ given, state: 'reading', at: now - ago })
  const draft = (id: string, given: string, ago: number) => ({ id, given, name: `${given} (named)`, look: 0, at: new Date(now - ago).toISOString() })

  it('a reading whose draft has arrived is ready; one out too long is late', () => {
    const got = withDrafts([reading('a.example', 60_000), reading('b.example', LATE_MS + 1)], [draft('s1', 'a.example', 10_000)], now)
    expect(got).toEqual([
      { given: 'a.example', state: 'ready', id: 's1', name: 'a.example (named)', look: 0, at: now - 60_000 },
      { given: 'b.example', state: 'late', at: now - LATE_MS - 1 },
    ])
  })

  it('a draft filed before this one was sent is another’s, and a late one still becomes ready', () => {
    const got = withDrafts([reading('a.example', 60_000)], [draft('old', 'a.example', 3_600_000)], now)
    expect(got.map((s) => [s.state, s.id])).toEqual([['reading', undefined], ['ready', 'old']])
    const late: Sent = { given: 'b.example', state: 'late', at: now - LATE_MS - 5 }
    expect(withDrafts([late], [draft('s2', 'b.example', 1_000)], now)[0]).toMatchObject({ state: 'ready', id: 's2' })
  })

  it('a ready one that’s been approved or left drops off; yesterday’s drafts aren’t listed', () => {
    const ready: Sent = { given: 'a.example', state: 'ready', id: 's1', at: now - 60_000 }
    expect(withDrafts([ready], [], now)).toEqual([])
    expect(withDrafts([], [draft('y', 'c.example', 30 * 3_600_000)], now)).toEqual([])
  })

  it('a list counts the drafts filed under it since it was given, and they aren’t listed again on their own', () => {
    const list: Sent = { given: 'vaad.example/list', state: 'list', key: 'https://vaad.example/list', name: 'Made-up Vaad', at: now - 60_000 }
    const got = withDrafts([list], [draft('s1', 'https://vaad.example/list', 30_000), draft('s2', 'https://vaad.example/list', 20_000), draft('old', 'https://vaad.example/list', 3_600_000)], now)
    expect(got[0]).toMatchObject({ state: 'list', found: 2 })
    // The one filed before it was given is another sending's.
    expect(got.map((s) => [s.state, s.id])).toEqual([['list', undefined], ['ready', 'old']])
  })

  it('a refusal stays as it was', () => {
    const no: Sent = { given: 'x', state: 'not-found', at: now - 1 }
    expect(withDrafts([no], [], now)).toEqual([no])
  })
})

describe('what an ending says', () => {
  it('a calendar that switched the hidden page of events on says so; one that didn’t says only that it was added', () => {
    expect(sentLine({ state: 'calendar', turnedOn: 'Events' })).toBe('Added. Its events will be in To do. The Events page is on now')
    expect(sentLine({ state: 'calendar' })).toBe('Added. Its events will be in To do')
    expect(sentLine({ state: 'no-events' })).toBe('This guide has no page for events')
  })
})

describe('the look line for a list', () => {
  it('says about how many when its addresses were counted, and only its name when the reader told it', () => {
    expect(lookLine({ kind: 'list', name: 'Made-up Vaad', about: 30 })).toEqual({ name: 'A list of about 30 places', line: 'Made-up Vaad' })
    expect(lookLine({ kind: 'list', name: 'Made-up Council', about: 0 })).toEqual({ name: 'A list of places', line: 'Made-up Council' })
  })
})
