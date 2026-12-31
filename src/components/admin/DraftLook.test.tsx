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
import { fineNow, lookNow, lookValue } from './DraftLook'

// A place the site drafted itself, on To do (boards E1, E2, E4): whether
// there's anything to look at comes first, each thing with why; the rest
// is folded until asked for. Made-up places only.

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

describe('a drafted place on To do', () => {
  it('with nothing to look at: says so, and shows the listing', () => {
    show(filed(clear, { nusach: 'Ashkenaz' }))
    const head = screen.getByTestId('draft-headline')
    expect(head.textContent).toBe('Nothing to look at5 facts · from its site and Google')
    expect(head.dataset.clear).toBe('true')
    expect(screen.queryByTestId('draft-look')).toBeNull()
    expect(screen.queryByTestId('draft-rest')).toBeNull()
    expect(screen.getByTestId('draft-listing').className).not.toContain('hidden')
  })

  // Add's "Anything we should know?" (board M2, Dec 24).
  it('shows what was written when it was added, and nothing when nothing was', () => {
    show(filed({ ...clear, said: 'They moved in June' }, { nusach: 'Ashkenaz' }))
    expect(screen.getByTestId('draft-said').textContent).toBe('Said when it was addedThey moved in June')
    cleanup()
    show(filed(clear, { nusach: 'Ashkenaz' }))
    expect(screen.queryByTestId('draft-said')).toBeNull()
  })

  it('with things to look at: each with why, a doubt before a blank, and the rest folded', async () => {
    show(filed(toLook))
    expect(screen.getByTestId('draft-headline').textContent).toBe('2 to look atThe other 3 are from its site and Google')
    const rows = screen.getAllByTestId('draft-look')
    expect(rows.map((r) => r.textContent)).toEqual(['DenominationOrthodoxOne reading of two saw it', 'NusachBlankIts site doesn’t say'])
    expect(screen.getByTestId('draft-listing').className).toContain('hidden')
    await userEvent.click(screen.getByTestId('draft-rest'))
    expect(screen.getByTestId('draft-listing').className).not.toContain('hidden')
    expect(screen.queryByTestId('draft-rest')).toBeNull()
  })

  it('a row opens its field to fix, with the words it was read from over it', async () => {
    show(filed(toLook))
    await userEvent.click(within(screen.getAllByTestId('draft-look')[0]).getByRole('button'))
    const said = await screen.findByTestId('draft-said')
    expect(said.textContent).toContain('“a warm Orthodox shul”')
    expect(within(said).getByRole('link', { name: 'See it on the page' }).getAttribute('href')).toBe('https://madeupshul.example/about')
    // The listing unfolds with that row open in it.
    const listing = screen.getByTestId('draft-listing')
    expect(listing.className).not.toContain('hidden')
    expect(within(listing).getByRole('button', { name: 'Done' })).toBeTruthy()
  })

  it('a place that came another way looks as it did', () => {
    show(filed(undefined))
    expect(screen.queryByTestId('draft-headline')).toBeNull()
    expect(screen.queryByTestId('draft-listing')).toBeNull()
  })

  it('a blank the admin has filled is no longer to look at, and counts with the rest', () => {
    const now = lookNow(toLook, (k) => k === 'nusach')
    expect(now.map((l) => l.key)).toEqual(['denomination'])
    expect(fineNow(toLook, now)).toBe(4)
    // A doubt stays until the admin decides: filling it isn't what it asks.
    expect(lookNow(toLook, () => true).map((l) => l.key)).toEqual(['denomination'])
  })
})

// Dec 31: a place Google gave, asked about because its list gave only a name, read "Google Maps: Not found".
it('a place Google gave and the draft asks about is shown by its address; one it hasn’t got is “Not found”', () => {
  const look = { key: 'place', label: 'Google Maps', why: 'Is this the place?', kind: 'doubt' as const }
  const values = { address: '1 Elm St', phone: '', details: {} }
  const said = (from: 'google' | 'list') => lookValue(look, { detailFields: [] } as never, values, { given: '', look: [look], sources: { address: { from } } })
  expect(said('google')).toBe('1 Elm St')
  expect(said('list')).toBe('Not found')
})
