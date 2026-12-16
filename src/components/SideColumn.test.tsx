// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory, makeCommunity } from '@/test/providerFixtures'
import { mockRouter, resetMockRouter } from '@/test/nextNavigationMock'
import { SITE_SETTINGS_DEFAULTS } from '@/lib/siteSettings'
import SideColumn from './SideColumn'

// The computer's side column (board D4, Dec 16): the name, Home, Map and
// You, the categories under their groups, and the site's own pages at the
// foot. It took the header's name, its menus and the footer.

const path = vi.hoisted(() => ({ current: '/test-community' }))
vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => path.current,
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@vercel/analytics', () => ({ track: vi.fn() }))

afterEach(() => {
  path.current = '/test-community'
  cleanup()
  resetMockRouter()
})

describe('SideColumn', () => {
  it('names the site, goes home from it, and has no switcher with one community', () => {
    renderWithProviders(<SideColumn />, { content: { settings: { ...SITE_SETTINGS_DEFAULTS, name: 'Test Directory' } } })
    const name = screen.getByText('Test Directory')
    expect(name.closest('a')).toHaveAttribute('href', '/test-community')
    expect(screen.queryByRole('button', { name: /switch community/i })).not.toBeInTheDocument()
  })

  it('lists every category, with no counts, and marks the one open', () => {
    path.current = '/test-community/food'
    const food = makeCategory({ id: 'food', pluralLabel: 'Food' })
    const shuls = makeCategory({ id: 'shuls', pluralLabel: 'Shuls' })
    renderWithProviders(<SideColumn />, { content: { categories: [food, shuls] } })
    const cats = screen.getByRole('navigation', { name: 'Categories' })
    const foodLink = within(cats).getByRole('link', { name: 'Food' })
    expect(foodLink).toHaveAttribute('aria-current', 'page')
    expect(within(cats).getByRole('link', { name: 'Shuls' })).not.toHaveAttribute('aria-current')
    expect(cats.textContent).not.toMatch(/\d/)
  })

  it('carries Home and You, and How it works, About and Privacy at the foot', () => {
    renderWithProviders(<SideColumn />)
    const main = screen.getByRole('navigation', { name: 'Main' })
    expect(within(main).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
    expect(within(main).getByRole('link', { name: /You/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'How it works' })).toHaveAttribute('href', '/test-community?sheet=how-it-works')
    expect(screen.getByRole('link', { name: 'About' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Privacy' })).toBeInTheDocument()
  })

  it('several communities: the name is the switcher, and choosing one goes there', async () => {
    const user = userEvent.setup()
    const philly = makeCommunity({ slug: 'philly', name: 'Philadelphia' })
    const baltimore = makeCommunity({ slug: 'baltimore', name: 'Baltimore' })
    renderWithProviders(<SideColumn />, { community: philly, communities: [philly, baltimore] })
    await user.click(screen.getByRole('button', { name: /switch community/i }))
    await user.click(screen.getByRole('button', { name: /Baltimore/ }))
    expect(mockRouter.push).toHaveBeenCalledWith('/baltimore')
  })
})
