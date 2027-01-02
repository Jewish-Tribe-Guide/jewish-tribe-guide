// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/renderWithProviders'
import { mockRouter } from '@/test/nextNavigationMock'
import TodoNewsletter from './TodoNewsletter'

vi.mock('next/navigation', () => ({ useRouter: () => mockRouter, usePathname: () => '/philly/admin', useSearchParams: () => new URLSearchParams() }))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const offer = { id: 's1', name: 'Congregation Example', category: 'shul', form: 'https://eepurl.com/x', at: '2027-01-01T09:00:00Z' }
function show(status = 200, over: { signedUp?: string } = {}) {
  const sent: unknown[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    sent.push([String(url).split('?')[0], JSON.parse(String(init?.body))])
    return new Response(JSON.stringify(status === 200 ? { ok: true } : { ok: false, errors: ['Could not save that.'] }), { status })
  }))
  const user = userEvent.setup()
  renderWithProviders(<TodoNewsletter thing={{ kind: 'newsletter', id: 'newsletter:s1', label: 'Has a newsletter', filter: 'new', offer: { ...offer, ...over }, email: 'philly@guide.example' }} category={undefined} position={{ at: 0, total: 1, back: () => {} }} switches={null} token="tok" />)
  return { sent, user }
}

// Page E, board 3: the address to copy, their form, and two answers.
describe('a newsletter to sign up for', () => {
  it('copies the community’s address and opens their form', async () => {
    const { user } = show()
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(await navigator.clipboard.readText()).toBe('philly@guide.example')
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open their sign-up form' })).toHaveAttribute('href', offer.form)
  })
  it.each([['I signed up', 'use'], ['Not this one', 'not']])('%s is kept', async (name, action) => {
    const { sent, user } = show()
    await user.click(screen.getByRole('button', { name }))
    await waitFor(() => expect(sent).toEqual([['/api/admin/watches/look-again', { action, kind: 'newsletter', id: 's1' }]]))
  })
  it('one that never came says since when, where to look first, and waits again or stops', async () => {
    const { sent, user } = show(200, { signedUp: '2027-01-02T15:00:00Z' })
    expect(screen.getByText('You signed up Jan 2, and nothing has come.')).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Look for an email asking you to confirm', 'No email? Copy this address', 'Sign up again with it'])
    expect(screen.queryByRole('button', { name: 'I signed up' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Stop asking' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(sent).toEqual([['/api/admin/watches/look-again', { action: 'use', kind: 'newsletter', id: 's1' }]]))
  })
  it('says so when it couldn’t be saved, and can be tried again', async () => {
    const { user } = show(502)
    await user.click(screen.getByRole('button', { name: 'I signed up' }))
    expect(await screen.findByText('Could not save that.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'I signed up' })).toBeEnabled()
  })
})
