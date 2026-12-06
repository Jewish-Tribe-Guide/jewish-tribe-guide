// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/renderWithProviders'
import { mockRouter } from '@/test/nextNavigationMock'
import RemovalRequest from './RemovalRequest'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community',
  useSearchParams: () => new URLSearchParams(),
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function stubFetch(body: Record<string, unknown>, ok = true) {
  const fetchMock = vi.fn().mockResolvedValue({ ok, json: async () => body })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const listing = { id: 'listing-1', name: 'Kosher Mart' }
// ListingEditor owns opening and showing this panel; this suite exercises
// the panel on its own.
function setup(props: Partial<React.ComponentProps<typeof RemovalRequest>> = {}) {
  const handlers = {
    onDone: vi.fn(),
    onCancel: vi.fn(),
    resetTurnstile: vi.fn(),
  }
  renderWithProviders(<RemovalRequest listing={listing} turnstileToken="tok" canSubmit honeypot="" {...handlers} {...props} />)
  return handlers
}

const send = () => screen.getByRole('button', { name: 'Send' })

describe('RemovalRequest', () => {
  // Board E6 (Dec 6): the choices, a note box, Send. Nothing chosen to
  // start, so a visitor says why rather than sending the first one.
  it('shows Closed for good and Other as choices, none chosen, Send waiting for one', () => {
    setup()
    expect(screen.getAllByRole('radio').map((r) => (r as HTMLInputElement).value)).toEqual(['Closed for good', 'Other'])
    expect(screen.getAllByRole('radio').some((r) => (r as HTMLInputElement).checked)).toBe(false)
    expect(send()).toBeDisabled()
    expect(screen.queryByText(/delete/i)).toBeNull()
  })

  // E7: only where the page has a hechsher field.
  it('adds Lost its hechsher on a page with a hechsher', () => {
    setup({ hechsher: true })
    expect(screen.getAllByRole('radio').map((r) => (r as HTMLInputElement).value)).toEqual(['Closed for good', 'Lost its hechsher', 'Other'])
  })

  // P4: nothing a visitor sends asks for an email any more.
  it('asks for no email', () => {
    setup()
    expect(screen.queryByLabelText(/email/i)).toBeNull()
  })

  it('sends with a filled red button', () => {
    setup()
    expect(send().className).toContain('bg-red-600')
  })

  it('calls onCancel from Cancel, without submitting anything', async () => {
    const user = userEvent.setup()
    const fetchMock = stubFetch({ ok: true })
    const { onCancel } = setup()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('files a removal (operation delete) for this listing, with the reason and the note', async () => {
    const user = userEvent.setup()
    const fetchMock = stubFetch({ ok: true })
    const { onDone } = setup({ hechsher: true })
    await user.click(screen.getByRole('radio', { name: 'Lost its hechsher' }))
    await user.type(screen.getByRole('textbox'), 'Keystone dropped them in May')
    await user.click(send())

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/api/submissions')
    expect(JSON.parse(init.body)).toEqual({
      operation: 'delete',
      targetType: 'listing',
      targetId: 'listing-1',
      note: 'Lost its hechsher: Keystone dropped them in May',
      company: '',
      turnstileToken: 'tok',
    })
  })

  it('sends just the reason when the note is empty', async () => {
    const user = userEvent.setup()
    const fetchMock = stubFetch({ ok: true })
    setup()
    await user.click(screen.getByRole('radio', { name: 'Closed for good' }))
    await user.click(send())
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).note).toBe('Closed for good')
  })

  // E8: Other says nothing without a few words.
  it('needs a note for Other', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByRole('radio', { name: 'Other' }))
    expect(send()).toBeDisabled()
    expect(screen.getByRole('textbox')).toHaveAttribute('placeholder', 'What’s wrong with it?')
    await user.type(screen.getByRole('textbox'), 'It’s a private home')
    expect(send()).toBeEnabled()
  })

  it('waits for the Turnstile challenge instead of submitting without a token', async () => {
    const user = userEvent.setup()
    const fetchMock = stubFetch({ ok: true })
    setup({ canSubmit: false, turnstileToken: '' })
    await user.click(screen.getByRole('radio', { name: 'Closed for good' }))
    const button = screen.getByRole('button', { name: 'Verifying…' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    await user.click(button)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows the server’s reason and does not report done when the request is refused', async () => {
    const user = userEvent.setup()
    stubFetch({ ok: false, errors: ['This action is not available for this category.'] }, false)
    const { onDone } = setup()
    await user.click(screen.getByRole('radio', { name: 'Closed for good' }))
    await user.click(send())
    expect(await screen.findByRole('alert')).toHaveTextContent('This action is not available for this category.')
    expect(onDone).not.toHaveBeenCalled()
  })

  it('refreshes an expired challenge once, then stops promising a retry will work', async () => {
    const user = userEvent.setup()
    stubFetch({ ok: false, code: 'turnstile', errors: ['Verification failed.'] }, false)
    const { resetTurnstile } = setup()
    await user.click(screen.getByRole('radio', { name: 'Closed for good' }))
    await user.click(send())
    expect(await screen.findByRole('alert')).toHaveTextContent(/refreshed it/)
    expect(resetTurnstile).toHaveBeenCalledTimes(1)
    await user.click(send())
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/keeps failing/))
    expect(resetTurnstile).toHaveBeenCalledTimes(1)
  })

  it('reports a network failure', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    setup()
    await user.click(screen.getByRole('radio', { name: 'Closed for good' }))
    await user.click(send())
    expect(await screen.findByRole('alert')).toHaveTextContent(/Network error/)
  })
})
