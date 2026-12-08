// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/renderWithProviders'
import { mockRouter } from '@/test/nextNavigationMock'
import EventSources from './EventSources'

// The Events watch's sources with its newsletters (board N6d, Dec 7).

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/philly/admin',
  useSearchParams: () => new URLSearchParams(),
}))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const calendar = { id: 'c1', url: 'https://bzbi.org/events', label: 'BZBI', active: true, lastRunAt: '2026-12-07T03:00:00Z', lastError: null, read: null }
const mekor = { id: 'n1', label: 'Mekor Habracha newsletter', address: 'office@mekor.org', readAt: '2026-12-07T15:00:00Z', eventsOnly: false }
const fed = { id: 'n2', label: 'Jewish Federation weekly', address: 'weekly@fed.org', readAt: '2026-12-05T15:00:00Z', eventsOnly: true }

function serve() {
  const sent: unknown[] = []
  let newsletters = [mekor, fed]
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        const body = JSON.parse(String(init.body))
        sent.push(body)
        if (body.action === 'events-off' || body.action === 'remove') newsletters = newsletters.filter((n) => n.id !== body.id)
      }
      return new Response(JSON.stringify({ ok: true, sources: [calendar], newsletters }), { status: 200 })
    }),
  )
  return sent
}

const rowOf = (name: string) => screen.getByText(name).closest('[data-testid="event-source"]') as HTMLElement

describe('the Events watch’s newsletters (N6d)', () => {
  it('lists each by name with when its email was read, and only ✕ in Remove’s place', async () => {
    serve()
    renderWithProviders(<EventSources token="tok" />)
    expect(await screen.findByText('Mekor Habracha newsletter')).toBeInTheDocument()
    expect(screen.getByText('Sources · 3')).toBeInTheDocument()
    expect(within(rowOf('Mekor Habracha newsletter')).getByText('Email · read Dec 7')).toBeInTheDocument()
    expect(within(rowOf('Jewish Federation weekly')).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Remove Jewish Federation weekly'])
    expect(within(rowOf('BZBI')).getAllByRole('button')).toHaveLength(3)
  })

  it('✕ stops a shul’s newsletter being read for events and removes an events-only one; Undo puts each back', async () => {
    const sent = serve()
    renderWithProviders(<EventSources token="tok" />)
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Remove Mekor Habracha newsletter' }))
    await u.click(screen.getByRole('button', { name: 'Remove Jewish Federation weekly' }))
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Undo' })).toHaveLength(2))
    expect(sent).toEqual([{ action: 'events-off', id: 'n1' }, { action: 'remove', id: 'n2' }])
    for (const b of screen.getAllByRole('button', { name: 'Undo' })) await u.click(b)
    await waitFor(() => expect(sent.slice(2)).toEqual([{ action: 'events-on', id: 'n1' }, { action: 'add-email', address: 'weekly@fed.org', label: 'Jewish Federation weekly' }]))
  })

  it('+ Add a source takes a newsletter’s email address', async () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
    const sent = serve()
    renderWithProviders(<EventSources token="tok" />)
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Add a source' }))
    await u.type(screen.getByTestId('source-address'), 'news@kesher.org')
    expect(screen.getByTestId('source-found')).toHaveTextContent('A newsletter.')
    await u.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(sent).toEqual([{ action: 'add-email', address: 'news@kesher.org' }]))
  })
})

describe('loading the sources', () => {
  it('asks for them once, not again on every render (Dec 7: it asked about once a second)', async () => {
    serve()
    renderWithProviders(<EventSources token="tok" />)
    expect(await screen.findByText('BZBI')).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 200))
    const gets = vi.mocked(fetch).mock.calls.filter(([, init]) => !init?.method || init.method === 'GET')
    expect(gets).toHaveLength(1)
  })
})
