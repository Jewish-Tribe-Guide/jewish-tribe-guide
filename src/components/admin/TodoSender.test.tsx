// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/renderWithProviders'
import { mockRouter } from '@/test/nextNavigationMock'
import TodoSender from './TodoSender'
import type { SenderCard, SenderPlace } from '@/lib/newsletterSenders'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/philly/admin',
  useSearchParams: () => new URLSearchParams(),
}))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const email = { subject: 'This week: Chanukah events', from: 'Office <news@tribe12.org>', at: '2026-12-07T15:00:00Z', receivedId: 'r1', count: 2, since: '2026-12-03T15:00:00Z' }
const PLACES: SenderPlace[] = [
  { id: 'kt', name: 'Kol Tzedek', category: 'Shuls' },
  { id: 'rs', name: 'Rodeph Shalom', category: 'Shuls' },
  { id: 't12', name: 'Tribe 12', category: 'Networking' },
]
const W = '11111111-1111-4111-8111-111111111111'

function serve() {
  const sent: unknown[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') sent.push(JSON.parse(String(init.body)))
      const body = url.includes('newsletters/email') ? { ok: true, email: { subject: email.subject, from: email.from, date: email.at, text: 'Speed dating Tuesday at 7' } } : { ok: true }
      return new Response(JSON.stringify(body), { status: 200 })
    }),
  )
  return sent
}

function show(guess: SenderPlace | null) {
  const sender: SenderCard = { watchId: W, label: 'Tribe 12', address: 'news@tribe12.org', email, guess }
  renderWithProviders(<TodoSender thing={{ kind: 'sender', id: `sender:${W}`, label: 'New newsletter', filter: 'new', sender, places: PLACES }} position={{ at: 3, total: 93, back: () => {} }} switches={null} token="tok" />)
}

describe('a new newsletter on To do (N1–N3)', () => {
  it('shows its latest email and, with a guess, watches it for that place, reading the email', async () => {
    const sent = serve()
    show(PLACES[2])
    const u = userEvent.setup()
    expect(screen.getByRole('heading', { name: 'A new newsletter' })).toBeInTheDocument()
    expect(screen.getByText('This week: Chanukah events')).toBeInTheDocument()
    expect(screen.getByText('2 emails since Dec 3')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Open the email' }))
    expect(await screen.findByTestId('sender-email')).toHaveTextContent('Speed dating Tuesday at 7')
    await u.click(screen.getByRole('button', { name: 'Watch it for Tribe 12' }))
    await waitFor(() => expect(sent).toEqual([{ id: W, action: 'link', resourceId: 't12', read: true }]))
  })

  it('with no guess, Watch it waits for a pick; No place, events only watches it for events', async () => {
    const sent = serve()
    show(null)
    const u = userEvent.setup()
    expect(screen.getByRole('button', { name: 'Watch it' })).toBeDisabled()
    await u.type(screen.getByRole('searchbox'), 'rod')
    expect(screen.queryByRole('radio', { name: /Kol Tzedek/ })).not.toBeInTheDocument()
    await u.click(screen.getByRole('radio', { name: /Rodeph Shalom/ }))
    expect(screen.getByRole('button', { name: 'Watch it for Rodeph Shalom' })).toBeEnabled()
    await u.click(screen.getByRole('radio', { name: 'No place, events only' }))
    await u.click(screen.getByRole('button', { name: 'Watch it for events' }))
    await waitFor(() => expect(sent).toEqual([{ id: W, action: 'events-only' }]))
  })

  it('Change on a guess opens the picker', async () => {
    serve()
    show(PLACES[2])
    await userEvent.setup().click(screen.getByRole('button', { name: 'Change' }))
    expect(screen.getByRole('radio', { name: /Tribe 12/ })).toBeChecked()
  })

  it('Ignore this sender can be undone', async () => {
    const sent = serve()
    show(null)
    const u = userEvent.setup()
    await u.click(screen.getByRole('button', { name: 'Ignore this sender' }))
    await u.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(sent).toEqual([{ id: W, action: 'ignore' }, { id: W, action: 'unignore' }]))
    expect(screen.getByRole('button', { name: 'Ignore this sender' })).toBeInTheDocument()
  })
})
