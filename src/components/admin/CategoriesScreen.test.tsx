// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockRouter } from '@/test/nextNavigationMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { fetchJson } from '@/lib/fetchJson'
import { makeCategory } from '@/test/providerFixtures'
import CategoriesScreen, { AddCategory, OneCategory } from './CategoriesScreen'

vi.mock('next/navigation', () => ({ useRouter: () => mockRouter, usePathname: () => '/philly/admin', useSearchParams: () => new URLSearchParams() }))
vi.mock('@/lib/fetchJson', () => ({ fetchJson: vi.fn(), parseOkJson: vi.fn() }))
const who = vi.hoisted(() => ({ owner: false }))
vi.mock('./AdminAuthGate', () => ({ useIsSuperAdmin: () => who.owner }))

const food = makeCategory({ id: 'food', label: 'Food', pluralLabel: 'Food', description: 'Places to eat', detailFields: [{ key: 'h', label: 'Hours', type: 'hours' }] } as never)
const mikvah = makeCategory({ id: 'mikvah', label: 'Mikvah', pluralLabel: 'Mikvahs', active: false } as never)
const candles = makeCategory({ id: 'candles', label: 'Zmanim', pluralLabel: 'Zmanim', kind: 'zmanim' } as never)
let fail = false
const sent = () => vi.mocked(fetchJson).mock.calls.filter(([, i]) => i?.method).map(([url, i]) => [i!.method, String(url), JSON.parse(String(i!.body))])
beforeEach(() => {
  who.owner = false
  fail = false
  vi.mocked(fetchJson).mockImplementation(async (url, init) => {
    if (init?.method) {
      if (fail) throw new Error('Could not save that.')
      return { ok: true }
    }
    if (String(url).includes('home-sections')) return { sections: [{ id: 's', kind: 'section', title: 'Eat', cardIds: ['food'], sortOrder: 1 }] }
    if (String(url).includes('setup/categories')) return { choices: [{ id: 'food', label: 'Food', on: true, own: true, found: 0 }, { id: 'gemach', label: 'Gemachs', on: false, own: false, found: 0, line: 'Hours and Phone' }] }
    return { categories: [food, mikvah, candles] }
  })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})
const show = (ui: React.ReactElement) => renderWithProviders(ui, { community: { slug: 'philly' } })

// Page E, boards 7 to 9 (Jan 2).
describe('Categories', () => {
  it('lists them under the home page’s headings, one turned off saying so, and Add a category', async () => {
    show(<CategoriesScreen token="tok" />)
    expect(await screen.findByRole('region', { name: 'Eat' })).toHaveTextContent(/^EatFood$/)
    expect(within(screen.getByRole('region', { name: 'Not on the home page' })).getAllByRole('link').map((a) => a.textContent)).toEqual(['MikvahsOff', 'Zmanim'])
    expect(screen.getByRole('link', { name: 'Food' })).toHaveAttribute('href', '/philly/admin/categories/cat:food')
    expect(screen.getByRole('link', { name: 'Add a category' })).toHaveAttribute('href', '/philly/admin/categories/add')
  })

  it('one says what it’s for and turns off; its fields are the site owner’s', async () => {
    show(<OneCategory token="tok" id="food" />)
    expect(await screen.findByText('Places to eat. Each one shows Hours.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Edit its page/ })).toBeNull()
    await userEvent.click(screen.getByRole('switch', { name: 'Show Food on the site' }))
    await waitFor(() => expect(sent()).toEqual([['POST', '/api/admin/setup/categories?community=philly', { id: 'food', on: false }]]))
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false')
    cleanup()
    who.owner = true
    show(<OneCategory token="tok" id="food" />)
    expect(await screen.findByRole('link', { name: /Edit its page/ })).toHaveAttribute('href', '/philly/admin/category-pages/cat:food')
  })

  it('goes back, and says so, when it can’t be saved', async () => {
    fail = true
    show(<OneCategory token="tok" id="mikvah" />)
    await userEvent.click(await screen.findByRole('switch', { name: 'Show Mikvahs on the site' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save that.')
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false')
  })

  it('a page of the site’s own is switched by itself', async () => {
    show(<OneCategory token="tok" id="candles" />)
    await userEvent.click(await screen.findByRole('switch', { name: 'Show Zmanim on the site' }))
    await waitFor(() => expect(sent()).toEqual([['PATCH', '/api/admin/categories/candles?community=philly', { active: false }]]))
  })

  it('Add a category offers only what isn’t here yet, and says Added', async () => {
    show(<AddCategory token="tok" />)
    const list = await screen.findByRole('region', { name: 'Categories to add' })
    expect(list).toHaveTextContent(/^GemachsHours and PhoneAdd$/)
    await userEvent.click(within(list).getByRole('button', { name: 'Add Gemachs' }))
    expect(await within(list).findByRole('status')).toHaveTextContent('Added')
    expect(sent()).toEqual([['POST', '/api/admin/setup/categories?community=philly', { id: 'gemach', on: true }]])
  })
})
