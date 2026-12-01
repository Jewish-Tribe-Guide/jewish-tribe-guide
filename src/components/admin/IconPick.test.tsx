// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CategoryEditor } from './CategoryEditor'
import { forgetReadyMade } from './useReadyMade'
import { renderWithProviders } from '@/test/renderWithProviders'
import { historyRouter } from '@/test/nextNavigationMock'
import { fetchJson } from '@/lib/fetchJson'
import { CategoryGlyph } from '@/lib/categoryIcons'
import type { CategoryConfig } from '@/lib/categories'
import real from './__fixtures__/realCategories.json'

// Board J3: a page picks its own icon, on a screen of its own.

vi.mock('@/lib/fetchJson', async (original) => ({ ...(await original<typeof import('@/lib/fetchJson')>()), fetchJson: vi.fn() }))
vi.mock('./useJobsOff', () => ({ useJobsOff: () => [] }))
vi.mock('./CategoryPreview', () => ({ default: () => null }))
vi.mock('./AdminAuthGate', async (original) => ({ ...(await original<typeof import('./AdminAuthGate')>()), useIsSuperAdmin: () => true }))
vi.mock('next/navigation', () => ({
  useRouter: () => historyRouter,
  usePathname: () => '/test-community',
  useSearchParams: () => new URLSearchParams(),
}))

const food = (real as unknown as CategoryConfig[]).find((c) => c.id === 'restaurant')!

beforeEach(() => {
  vi.mocked(fetchJson).mockResolvedValue({ ok: true })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  forgetReadyMade()
  history.replaceState(null, '', '/')
})

const open = (page: CategoryConfig = food) =>
  renderWithProviders(<CategoryEditor token="t" initial={page} siblings={null} onSaved={vi.fn()} onCancel={vi.fn()} />)
const bar = () => screen.queryByRole('region', { name: 'Save' })?.querySelector('[role=status]')?.textContent ?? null
const icons = () => within(screen.getByRole('list', { name: 'Icons' })).getAllByRole('button')
const ringed = () => icons().filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.getAttribute('aria-label'))

describe('the Icon row', () => {
  it('opens a screen with its own address, the page’s icon ringed', async () => {
    const user = userEvent.setup()
    open()
    await user.click(screen.getByRole('button', { name: /^Icon/ }))
    expect(new URLSearchParams(location.search).get('icon')).toBe('1')
    expect(screen.getByRole('heading', { name: 'Icon' })).toBeTruthy()
    expect(icons().map((b) => b.getAttribute('aria-label'))).toEqual(['Food', 'Grocery', 'Bed', 'Water', 'Star', 'Hospital', 'Pacifier', 'School', 'Rings', 'Chat', 'People', 'Headstone', 'Candle', 'Squares'])
    expect(ringed()).toEqual(['Food'])
  })

  it('a tap picks it and goes back, and the Save bar has it', async () => {
    const user = userEvent.setup()
    open()
    expect(bar()).toBeNull()
    await user.click(screen.getByRole('button', { name: /^Icon/ }))
    await user.click(screen.getByRole('button', { name: 'Candle' }))
    await vi.waitFor(() => expect(screen.queryByRole('list', { name: 'Icons' })).toBeNull())
    expect(new URLSearchParams(location.search).get('icon')).toBeNull()
    expect(bar()).toMatch(/1 change/)
    // The row draws the pick.
    expect(screen.getByTestId('category-icon-preview').innerHTML).toContain('M9 21.5h6')
  })

  it('a reload on the screen lands on it', () => {
    history.replaceState(null, '', '/?icon=1')
    open()
    expect(screen.getByRole('list', { name: 'Icons' })).toBeTruthy()
  })

  it('a page with no icon of its own has the squares ringed', async () => {
    const user = userEvent.setup()
    open({ ...food, id: 'bakery', placeKind: 'plain', icon: '📋' } as CategoryConfig)
    await user.click(screen.getByRole('button', { name: /^Icon/ }))
    expect(ringed()).toEqual(['Squares'])
  })
})

describe('CategoryGlyph', () => {
  it('draws the page’s pick over its kind’s', () => {
    const { container } = render(<CategoryGlyph categoryId="restaurant" icon="zmanim" />)
    expect(container.innerHTML).toContain('M9 21.5h6')
  })
})
