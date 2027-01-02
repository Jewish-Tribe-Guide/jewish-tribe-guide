// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockRouter } from '@/test/nextNavigationMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { fetchJson } from '@/lib/fetchJson'
import SettingsScreen from './SettingsScreen'

vi.mock('next/navigation', () => ({ useRouter: () => mockRouter, usePathname: () => '/philly/admin', useSearchParams: () => new URLSearchParams() }))
vi.mock('@/lib/fetchJson', () => ({ fetchJson: vi.fn(), parseOkJson: vi.fn() }))
const who = vi.hoisted(() => ({ owner: false, signOut: vi.fn() }))
vi.mock('./AdminAuthGate', () => ({ useAdminSession: () => ({ access_token: 'tok', user: { email: 'me@example.com' } }), useIsSuperAdmin: () => who.owner }))
vi.mock('@/lib/supabase/client', () => ({ getBrowserClient: () => ({ auth: { signOut: who.signOut } }) }))

beforeEach(() => {
  who.owner = false
  vi.mocked(fetchJson).mockImplementation(async (url) => {
    if (String(url).includes('site-settings')) return { settings: { name: 'Made-up Guide', logoUrl: null } }
    if (String(url).includes('/team')) return { adminEmails: ['a@x.co', 'b@x.co', 'c@x.co'] }
    throw new Error('down')
  })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})
const show = () => renderWithProviders(<SettingsScreen />, { community: { slug: 'philly' } })
const rows = (region: string) => within(screen.getByRole('region', { name: region })).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')!.replace('/philly/admin', '')])

// Page E, board 10 (Jan 2).
describe('Settings', () => {
  it('opens each page from a row; one whose count can’t be read still opens', async () => {
    show()
    await waitFor(() => expect(rows('Your community')).toEqual([['Admins3', '/team'], ['Campaigns', '/campaigns']]))
    expect(screen.getByRole('link', { name: /Made-up Guide/ })).toHaveAttribute('href', '/philly/admin/name')
    expect(rows('Keeping it current')).toEqual([
      ['ListsChecked every night for changes', '/lists'],
      ['NewslettersRead as each email comes', '/newsletters'],
      ['How it works', '/current'],
    ])
  })

  it('has the site owner’s pages for the site owner alone', () => {
    show()
    expect(screen.queryByRole('region', { name: 'Site owner' })).toBeNull()
    cleanup()
    who.owner = true
    show()
    expect(rows('Site owner').map(([label]) => label)).toEqual(['Home page', 'Category pages', 'Reports', 'Default location', 'About and Privacy', 'Communities'])
  })

  it('says who is signed in, and signs out', async () => {
    show()
    expect(screen.getByText('me@example.com')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(who.signOut).toHaveBeenCalledTimes(1)
  })
})
