// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockRouter } from '@/test/nextNavigationMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import { fetchJson } from '@/lib/fetchJson'
import NewslettersScreen from './NewslettersScreen'

vi.mock('next/navigation', () => ({ useRouter: () => mockRouter, usePathname: () => '/philly/admin', useSearchParams: () => new URLSearchParams() }))
vi.mock('@/lib/fetchJson', () => ({ fetchJson: vi.fn(), parseOkJson: vi.fn() }))

let email: string | null = null
let newsletters: unknown[] = []
beforeEach(() => {
  email = 'philly@guide.example'
  newsletters = []
  vi.mocked(fetchJson).mockImplementation(async (url) => (String(url).includes('community-email') ? { email } : { newsletters }))
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})
const show = () => renderWithProviders(<NewslettersScreen token="tok" />, { community: { slug: 'philly' } })

// Page E, board 12 (Jan 2).
describe('Newsletters', () => {
  it('copies the address to sign up with', async () => {
    // After setup(): user-event puts a clipboard of its own on navigator.
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    show()
    const box = await screen.findByRole('region', { name: 'Add a newsletter' })
    expect(box).toHaveTextContent('philly@guide.example')
    await user.click(within(box).getByRole('button', { name: 'Copy' }))
    expect(writeText).toHaveBeenCalledWith('philly@guide.example')
    expect(await within(box).findByRole('button', { name: 'Copied' })).toBeInTheDocument()
    expect(screen.getByText('None coming in yet.')).toBeInTheDocument()
  })

  it('lists the ones coming in, and one we can’t place leads to To do', async () => {
    newsletters = [
      { watchId: 'w1', shul: 'Made-up Shul', email: 'news@shul.example', page: '/philly/admin/places?place=s1', bad: false, status: 'Read', last: 'Jan 1' },
      { watchId: 'w2', shul: null, email: 'who@nowhere.example', page: '', bad: true, status: '', last: null },
    ]
    show()
    const list = await screen.findByRole('region', { name: 'Coming in' })
    expect(within(list).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Made-up ShulJan 1', '/philly/admin/places?place=s1'],
      ['who@nowhere.exampleWhose is it? See To do', '/philly/admin'],
    ])
  })

  it('has no address to give where none is set up', async () => {
    email = null
    show()
    await screen.findByText('None coming in yet.')
    await waitFor(() => expect(fetchJson).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('region', { name: 'Add a newsletter' })).toBeNull()
  })
})
