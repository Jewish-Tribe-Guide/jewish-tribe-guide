// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { CategoryConfig } from '@/lib/categories'
import { renderWithProviders } from '@/test/renderWithProviders'
import { mockRouter } from '@/test/nextNavigationMock'
import AddGiven, { LATE_MS, withDrafts, type Sent } from './AddGiven'

// Add's one box (boards D1, D2): send a website or a name, and see under
// the box where each one is. Made-up places only.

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
beforeEach(() => {
  calls = []
  answers = []
  drafts = []
  window.sessionStorage.clear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push({ url: String(url), method, body: init?.body ? JSON.parse(String(init.body)) : undefined })
      const body = method === 'GET' ? { ok: true, drafts } : { ok: true, ...(answers.shift() ?? { state: 'reading' }) }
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
  await userEvent.type(screen.getByRole('textbox', { name: 'A website, a Maps link or a name' }), text)
  await userEvent.click(screen.getByRole('button', { name: 'Send' }))
}
const posts = () => calls.filter((c) => c.method === 'POST')
const rows = () => screen.getAllByTestId('sent-row').map((r) => r.textContent)

describe('Add’s one box', () => {
  it('sends what was typed and says it’s being read, under the box, by the place’s name', async () => {
    answers = [{ state: 'reading', name: 'Made-up Shul' }]
    show()
    expect(screen.getByRole('button', { name: 'Send' })).toHaveProperty('disabled', true)
    await type('madeupshul.example')
    await waitFor(() => expect(rows()).toEqual(['Made-up ShulReading']))
    expect(posts()[0]).toMatchObject({ body: { given: 'madeupshul.example' } })
    expect(posts()[0].url).toContain('/api/admin/drafts')
    // The box is empty again, for the next one.
    expect(screen.getByRole('textbox')).toHaveProperty('value', '')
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

  it('a draft from earlier today is there to open, in To do', async () => {
    drafts = [{ id: 's9', given: 'madeupgrill.example', name: 'Made-up Grill', look: 2, at: new Date().toISOString() }]
    show()
    await waitFor(() => expect(rows()).toEqual(['Made-up GrillReady to check · 2 to look at']))
    expect(within(screen.getByTestId('sent-row')).getByRole('link').getAttribute('href')).toBe('/test-community/admin?open=s9')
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

  it('a refusal stays as it was', () => {
    const no: Sent = { given: 'x', state: 'not-found', at: now - 1 }
    expect(withDrafts([no], [], now)).toEqual([no])
  })
})
