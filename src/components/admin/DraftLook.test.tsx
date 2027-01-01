// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { EnrichedSubmission } from '@/types'
import type { CategoryConfig } from '@/lib/categories'
import type { PlaceDraft } from '@/lib/placeDraft'
import { renderWithProviders } from '@/test/renderWithProviders'
import { mockRouter } from '@/test/nextNavigationMock'
import TodoNewPlace from './TodoNewPlace'

// A place the site drafted itself, opened: one listing, each thing to check
// in the row it is about, a blank "Not found" in its place (the owner, Dec
// 31; two lists over a folded listing before). Made-up places only.

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community',
  useSearchParams: () => new URLSearchParams(),
}))
beforeEach(() => {
  window.history.replaceState(null, '', '/philly/admin/todo?item=s1')
})
afterEach(() => cleanup())

const shuls = {
  id: 'synagogue',
  label: 'Synagogue',
  hasAddress: true,
  capabilities: { add: true },
  detailFields: [
    { key: 'website', type: 'url', label: 'Website' },
    { key: 'denomination', type: 'select', label: 'Denomination', options: [{ value: 'Orthodox', label: 'Orthodox' }, { value: 'Conservative', label: 'Conservative' }] },
    { key: 'nusach', type: 'select', label: 'Nusach', options: [{ value: 'Ashkenaz', label: 'Ashkenaz' }, { value: 'Sefard', label: 'Sefard' }] },
  ],
} as unknown as CategoryConfig

const clear: PlaceDraft = { given: 'madeupshul.example', sources: { address: { from: 'google' }, phone: { from: 'google' }, website: { from: 'sender' }, denomination: { from: 'site', quote: 'a warm Orthodox shul', url: 'https://madeupshul.example/about' }, nusach: { from: 'site' } }, look: [] }
const toLook: PlaceDraft = {
  given: 'madeupshul.example',
  sources: { address: { from: 'google' }, phone: { from: 'google' }, website: { from: 'sender' }, denomination: { from: 'site', quote: 'a warm Orthodox shul', url: 'https://madeupshul.example/about' } },
  look: [
    { key: 'denomination', label: 'Denomination', why: 'One reading of two saw it', kind: 'doubt' },
    { key: 'nusach', label: 'Nusach', why: 'Its site doesn’t say', kind: 'blank' },
  ],
}
const filed = (draft: PlaceDraft | undefined, details: Record<string, unknown> = {}) =>
  ({
    id: 's1',
    target_type: 'listing',
    target_id: null,
    operation: 'create',
    status: 'pending',
    created_at: '2026-12-24T03:00:00Z',
    categoryLabel: 'Synagogue',
    payload: { category: 'synagogue', name: 'Made-up Shul', address: '12 Elm St, Made-up City, PA', phone: '(215) 555-0100', details: { website: 'https://madeupshul.example/', denomination: 'Orthodox', ...details }, ...(draft ? { draft } : {}) },
  }) as unknown as EnrichedSubmission

const show = (s: EnrichedSubmission) =>
  renderWithProviders(<TodoNewPlace submission={s} category={shuls} name="Made-up Shul" position={{ at: 0, total: 1, back: () => {} }} switches={null} token="t" onModerate={() => {}} onUpdated={() => {}} onEditing={() => {}} />)

const text = (id: string) => screen.getByTestId(id).textContent
const sub = () => (screen.queryAllByText(/to check/)[0] ?? null)

describe('a drafted place, opened', () => {
  it('with nothing to check: the listing, and nothing over it', () => {
    show(filed(clear, { nusach: 'Ashkenaz' }))
    expect(screen.getByTestId('editor-list')).toBeVisible()
    expect(sub()).toBeNull()
    expect(screen.queryByText('Not found')).toBeNull()
    expect(document.querySelector('[data-ask]')).toBeNull()
  })

  it('what to check is in its own row, a blank is “Not found” in its place, and only the first is counted', () => {
    show(filed(toLook))
    expect(sub()!.textContent).toContain('New place · Synagogue · 1 to check')
    const asks = [...document.querySelectorAll('[data-ask]')]
    expect(asks.map((r) => r.textContent)).toEqual(['DenominationOrthodoxOne reading of two saw it'])
    expect(text('editor-row-field:nusach')).toBe('NusachNot found')
    expect(screen.queryByText('Look at these')).toBeNull()
    // The whole listing, not folded.
    expect(screen.getByText('12 Elm St, Made-up City, PA')).toBeVisible()
  })

  it('opened: why, the words it was read from, and “It’s right” answers it', async () => {
    show(filed(toLook))
    await userEvent.click(screen.getByTestId('editor-row-field:denomination'))
    const note = screen.getByTestId('draft-note')
    expect(note.textContent).toContain('One reading of two saw it')
    expect(note.textContent).toContain('“a warm Orthodox shul”')
    expect(within(note).getByRole('link', { name: 'See it on the page' }).getAttribute('href')).toBe('https://madeupshul.example/about')
    await userEvent.click(within(note).getByRole('button', { name: 'It’s right' }))
    expect(screen.queryByTestId('draft-note')).toBeNull()
    expect(sub()).toBeNull()
    expect(text('editor-row-field:denomination')).toBe('DenominationOrthodox')
  })

  it('changing what it asks about answers it too, and a blank filled is found', async () => {
    show(filed(toLook))
    await userEvent.click(screen.getByTestId('editor-row-field:denomination'))
    await userEvent.click(within(screen.getByTestId('editor-open-field:denomination')).getByRole('button', { name: 'Conservative' }))
    expect(sub()).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    await userEvent.click(screen.getByTestId('editor-row-field:nusach'))
    expect(screen.getByTestId('draft-note').textContent).toBe('Its site doesn’t say')
    await userEvent.click(within(screen.getByTestId('editor-open-field:nusach')).getByRole('button', { name: 'Sefard' }))
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(text('editor-row-field:nusach')).toBe('NusachSefard')
  })

  it('whether it’s the right place is asked by its address; whether it belongs, by its name', async () => {
    show(filed({ ...clear, look: [{ key: 'place', label: 'Google Maps', why: 'Is this the right “Made-up”?', kind: 'doubt' }, { key: 'kind', label: 'Not a shul?', why: 'It calls itself Messianic', kind: 'doubt' }] }, { nusach: 'Ashkenaz' }))
    expect(sub()!.textContent).toContain('2 to check')
    const [name, address] = [...document.querySelectorAll<HTMLElement>('[data-ask]')]
    expect(name.textContent).toContain('Not a shul? It calls itself Messianic')
    expect(address.textContent).toContain('Is this the right “Made-up”?')
    await userEvent.click(address)
    await userEvent.click(screen.getByRole('button', { name: 'Yes, this is it' }))
    expect(sub()!.textContent).toContain('1 to check')
  })

  it('a doubt about something blank has no “It’s right”: there is nothing there to be right', async () => {
    show(filed({ ...clear, look: [{ key: 'nusach', label: 'Nusach', why: 'Its site says Other', kind: 'doubt' }] }))
    await userEvent.click(screen.getByTestId('editor-row-field:nusach'))
    expect(within(screen.getByTestId('draft-note')).queryByRole('button')).toBeNull()
  })

  // Add's "Anything we should know?" (board M2, Dec 24).
  it('shows what was written when it was added, and nothing when nothing was', () => {
    show(filed({ ...clear, said: 'They moved in June' }, { nusach: 'Ashkenaz' }))
    expect(text('draft-added-said')).toBe('Said when it was addedThey moved in June')
    cleanup()
    show(filed(clear, { nusach: 'Ashkenaz' }))
    expect(screen.queryByTestId('draft-added-said')).toBeNull()
  })

  // Baron Hirsch of Memphis (Jan 1): a week of times was found and saved, and
  // all its listing showed was the usual times, "Not found".
  it('the dated times found are in their own rows, and the usual ones are not called missing', async () => {
    const times = [{ id: 'a', tefillah: 'shacharis', time: '6:25am', on: ['2026-12-29'] }]
    const week = (id: string, from: string, to: string, on: string) => ({ id, kind: 'week', mode: 'replace', name: id, from, to, whole: true, postedBy: 'website', postedAt: '2026-12-28T12:00:00Z', minyanim: times.map((t) => ({ ...t, id: `${id}-a`, on: [on] })) })
    const withTimes = { ...shuls, detailFields: [...shuls.detailFields, { key: 'minyanim', type: 'minyanim', label: 'Minyanim' }] } as unknown as CategoryConfig
    const why = 'Its site posts each week’s times and no usual schedule'
    const s = filed({ ...clear, look: [{ key: 'minyanim', label: 'Minyanim', why, kind: 'blank' }] }, { nusach: 'Ashkenaz', minyanim: [], minyanim_schedules: [week('w1', '2026-12-28', '2027-01-02', '2026-12-29'), week('w2', '2027-01-03', '2027-01-06', '2027-01-04')] })
    renderWithProviders(<TodoNewPlace submission={s} category={withTimes} name="Made-up Shul" position={{ at: 0, total: 1, back: () => {} }} switches={null} token="t" onModerate={() => {}} onUpdated={() => {}} onEditing={() => {}} />)
    expect((await screen.findByTestId('editor-row-minyans:this_week')).textContent).toMatch(/This week’s schedule.*6:25/)
    expect(text('editor-row-minyans:next_week')).toMatch(/6:25/)
    expect(screen.queryByText('Not found')).toBeNull()
    await userEvent.click(screen.getByTestId('editor-add-minyans:weekday'))
    expect(screen.getByTestId('draft-note').textContent).toContain(why)
  })

  it('a found time isn’t marked New: all of a new place is', async () => {
    const withTimes = { ...shuls, detailFields: [...shuls.detailFields, { key: 'minyanim', type: 'minyanim', label: 'Minyanim' }] } as unknown as CategoryConfig
    const s = filed(clear, { nusach: 'Ashkenaz', minyanim: [{ id: 'u', tefillah: 'shacharis', time: '6:25am', days: ['mon'] }] })
    renderWithProviders(<TodoNewPlace submission={s} category={withTimes} name="Made-up Shul" position={{ at: 0, total: 1, back: () => {} }} switches={null} token="t" onModerate={() => {}} onUpdated={() => {}} onEditing={() => {}} />)
    await userEvent.click(screen.getByTestId('editor-row-minyans:weekday'))
    expect(screen.getByText(/6:25/)).toBeVisible()
    expect(screen.queryByText('New')).toBeNull()
  })

  it('a shul with no times found at all still says so, on both usual rows', () => {
    const withTimes = { ...shuls, detailFields: [...shuls.detailFields, { key: 'minyanim', type: 'minyanim', label: 'Minyanim' }] } as unknown as CategoryConfig
    renderWithProviders(<TodoNewPlace submission={filed({ ...clear, look: [{ key: 'minyanim', label: 'Minyanim', why: 'No times found on its site', kind: 'blank' }] }, { nusach: 'Ashkenaz' })} category={withTimes} name="Made-up Shul" position={{ at: 0, total: 1, back: () => {} }} switches={null} token="t" onModerate={() => {}} onUpdated={() => {}} onEditing={() => {}} />)
    expect(text('editor-row-minyans:weekday')).toContain('Not found')
    expect(text('editor-row-minyans:shabbos')).toContain('Not found')
  })

  it('a place that came another way looks as it did: its blanks under “Not on the listing yet”', () => {
    show(filed(undefined))
    expect(screen.queryByText('Not found')).toBeNull()
    expect(screen.getByTestId('editor-add-field:nusach')).toBeInTheDocument()
  })
})
