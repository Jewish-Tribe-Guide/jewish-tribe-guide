// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '@/test/renderWithProviders'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }), usePathname: () => '/x/admin/setup/places', useSearchParams: () => new URLSearchParams() }))
const { default: SetupPlaces, SetupFound } = await import('./SetupPlaces')

const row = (id: string, over = {}) => ({ id, category: 'food', name: `Place ${id}`, line: 'Memphis · Dairy', from: 'Vaad of Memphis', list: 'https://v.example', times: false, ask: false, ...over })
let rows: ReturnType<typeof row>[]
let finding = false
let looked = false
let extra: object[] = []
const posts: unknown[] = []
afterEach(cleanup)
beforeEach(() => {
  push.mockReset()
  posts.length = 0
  finding = false
  looked = false
  extra = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        posts.push(JSON.parse(String(init.body)))
        return new Response(JSON.stringify({ ok: true, added: [], failed: [] }), { status: 200 })
      }
      return new Response(JSON.stringify({ ok: true, rows, finding, looked, city: 'Memphis', groups: [...(rows.length ? [{ category: 'food', label: 'Food', icon: 'x', count: rows.length, line: 'From Vaad of Memphis' }] : []), ...extra] }), { status: 200 })
    }),
  )
})

describe('Add places', () => {
  it('a row for each category, and Add a place', async () => {
    rows = [row('1'), row('2')]
    renderWithProviders(<SetupPlaces token="t" />)
    const found = await screen.findByRole('region', { name: 'Found for you' })
    expect(within(found).getByRole('link').textContent).toBe('FoodFrom Vaad of Memphis2')
    expect(screen.getByRole('link', { name: 'Add a place' }).getAttribute('href')).toMatch(/\/places\?add=&setup=1$/)
  })
  it('says it is looking, and a kind with none yet opens nothing', async () => {
    rows = [row('1')]
    finding = true
    extra = [{ category: 'mikvah', label: 'Mikvahs', icon: 'x', count: 0, line: 'Next' }]
    renderWithProviders(<SetupPlaces token="t" />)
    expect(await screen.findByRole('status')).toHaveTextContent('Finding places in MemphisUsually under 15 minutes. You can leave and come back.')
    const found = screen.getByRole('region', { name: 'Found for you' })
    expect(found).toHaveTextContent('MikvahsNext')
    expect(within(found).getAllByRole('link')).toHaveLength(1)
  })
  it('says when it has finished, and how many', async () => {
    rows = [row('1'), row('2')]
    looked = true
    renderWithProviders(<SetupPlaces token="t" />)
    expect(await screen.findByRole('status')).toHaveTextContent('Finished looking in Memphis2 places found. Open each kind to add them.')
  })
})

describe('one category’s places', () => {
  it('one with a question starts unticked, so Add takes only those with nothing to check', async () => {
    rows = [row('a1'), row('a2', { ask: true })]
    renderWithProviders(<SetupFound token="t" category="food" />)
    expect(await screen.findByRole('checkbox', { name: 'Add Place a1' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Add Place a2' })).not.toBeChecked()
    expect(screen.getByText('Memphis · Dairy · Has a question')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 to the guide' }))
    await waitFor(() => expect(posts).toEqual([{ add: ['a1'] }]))
  })
  it('keeps what was unticked when a place is opened and come back from', async () => {
    rows = [row('b1'), row('b2')]
    const first = renderWithProviders(<SetupFound token="t" category="food" />)
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Add Place b1' }))
    first.unmount()
    renderWithProviders(<SetupFound token="t" category="food" />)
    expect(await screen.findByRole('checkbox', { name: 'Add Place b1' })).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Add 1 to the guide' })).toBeEnabled()
  })
  it('Not our certifier asks, then takes that list out', async () => {
    rows = [row('c1'), row('c2', { from: 'KCL', list: 'https://k.example' })]
    vi.stubGlobal('confirm', vi.fn(() => true))
    renderWithProviders(<SetupFound token="t" category="food" />)
    await screen.findByRole('region', { name: 'From KCL' })
    fireEvent.click(screen.getAllByRole('button', { name: 'Not our certifier' })[1])
    await waitFor(() => expect(posts).toEqual([{ notOurs: 'https://k.example' }]))
  })
  it('a hospital on Refuah’s word has no certifier to refuse', async () => {
    rows = [row('d1', { from: 'Refuah', list: null })]
    renderWithProviders(<SetupFound token="t" category="food" />)
    await screen.findByRole('checkbox')
    expect(screen.queryByRole('button', { name: 'Not our certifier' })).toBeNull()
  })
})
