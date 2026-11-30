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
// ListingEditor owns opening and showing this panel —
// this suite exercises the panel on its own, so it's always "open" as far as
// this component is concerned.
function setup(props: Partial<React.ComponentProps<typeof RemovalRequest>> = {}) {
  const handlers = {
    onDone: vi.fn(),
    onCancel: vi.fn(),
    resetTurnstile: vi.fn(),
    onSubmitterEmailChange: vi.fn(),
  }
  renderWithProviders(
    <RemovalRequest
      listing={listing}
      turnstileToken="tok"
      canSubmit
      honeypot=""
      submitterEmail=""
      {...handlers}
      {...props}
    />,
  )
  return handlers
}

describe('RemovalRequest', () => {
  // No title or explanatory copy of its own any more — the embedding caller
  // (MapPlaceDetail/FindResources) shows "Request removal
  // of {name}" as its own dialog title via onRemovalOpenChange, instead of a
  // second, smaller one repeated here. Covered by each of those components'
  // own tests, not this one, which has no such caller to report to.
  it('shows the reason picker, details and a request worded as a request (not "Delete")', () => {
    setup()
    expect(screen.getByRole('button', { name: 'Confirm removal request' })).toBeTruthy()
    expect(screen.queryByText(/delete/i)).toBeNull()
    expect(screen.getByRole('group', { name: 'Why should it come off?' })).toBeTruthy()
  })

  // Board G1 (Nov 30): the four reasons all showing, one tap each, not a
  // dropdown that hides them; the first is chosen to start.
  it('shows every reason as a choice, the first chosen', () => {
    setup()
    const reasons = screen.getAllByRole('radio')
    expect(reasons.map((r) => (r as HTMLInputElement).value)).toEqual(['Permanently closed', 'Duplicate listing', 'Shouldn’t be listed', 'Other'])
    expect(screen.getByRole('radio', { name: 'Permanently closed' })).toBeChecked()
    expect(screen.queryByRole('combobox')).toBeNull()
  })

  // The user, Nov 30, on G1: "the coloring is better too". Red, filled,
  // like the bin that opens it; blue was Send's.
  it('confirms with a filled red button', () => {
    setup()
    const confirm = screen.getByRole('button', { name: 'Confirm removal request' })
    expect(confirm.className).toContain('bg-red-600')
    expect(confirm.className).not.toContain('bg-primary')
  })

  it('calls onCancel from Cancel, without submitting anything', async () => {
    const user = userEvent.setup()
    const fetchMock = stubFetch({ ok: true })
    const { onCancel } = setup()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('files a reviewed removal (operation delete) for this listing, with the reason and details in the note', async () => {
    const user = userEvent.setup()
    const fetchMock = stubFetch({ ok: true })
    const { onDone } = setup({ submitterEmail: 'dana@example.com', honeypot: '' })
    await user.click(screen.getByRole('radio', { name: 'Duplicate listing' }))
    await user.type(screen.getByRole('textbox', { name: /anything else/i }), 'Same as Kosher Market')
    await user.click(screen.getByRole('button', { name: 'Confirm removal request' }))

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/api/submissions')
    expect(JSON.parse(init.body)).toEqual({
      operation: 'delete',
      targetType: 'listing',
      targetId: 'listing-1',
      note: 'Duplicate listing: Same as Kosher Market',
      submittedBy: { email: 'dana@example.com' },
      company: '',
      turnstileToken: 'tok',
    })
  })

  // Removal used to be the one screen in the form with no way to leave an
  // email at all. Now it has its own, on useListingSubmit's shared state. No
  // name field — see the component's own comment on why.
  it('offers an email field, pre-filled from the shared state', () => {
    setup({ submitterEmail: 'dana@example.com' })
    expect(screen.getByLabelText('Your email (optional)')).toHaveValue('dana@example.com')
    expect(screen.queryByLabelText(/Your name/)).not.toBeInTheDocument()
  })

  // Reason, details and email used to be two separately-bordered blocks
  // stacked on top of the (also bordered, full-width) buttons — reported
  // live as three long boxes right on top of each other. Folding email
  // into the same box as reason/details is a deliberate exception to
  // "a box means a field group" (which the longer edit form still follows)
  // made just for this one screen.
  it('puts the email field inside the same box as reason/details, not its own block below it', () => {
    setup()
    const box = screen.getByRole('group', { name: 'Why should it come off?' }).closest('.rounded-2xl.border.border-slate-200')
    expect(box).not.toBeNull()
    expect(box).toContainElement(screen.getByLabelText('Your email (optional)'))
  })

  // This panel had no privacy note of its own — the old form's copy used to
  // cover both screens — so it needs its own, under its own email field.
  // Fails without the <PrivacyNote /> added alongside that field.
  it('shows its own privacy note directly under its own email field', () => {
    setup()
    const emailInput = screen.getByLabelText('Your email (optional)')
    const note = screen.getByText(/never for marketing/)
    expect(emailInput.parentElement).toContainElement(note)
  })

  it('reports email edits upward instead of holding its own copy', async () => {
    const user = userEvent.setup()
    const { onSubmitterEmailChange } = setup()
    await user.type(screen.getByLabelText('Your email (optional)'), 'd')
    expect(onSubmitterEmailChange).toHaveBeenCalledWith('d')
  })

  it('sends just the reason when no details are given', async () => {
    const user = userEvent.setup()
    const fetchMock = stubFetch({ ok: true })
    setup()
    await user.click(screen.getByRole('button', { name: 'Confirm removal request' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).note).toBe('Permanently closed')
  })

  it('waits for the Turnstile challenge instead of submitting without a token', async () => {
    const user = userEvent.setup()
    const fetchMock = stubFetch({ ok: true })
    setup({ canSubmit: false, turnstileToken: '' })
    const button = screen.getByRole('button', { name: 'Verifying…' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    await user.click(button)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows the server’s reason and does not report done when the request is refused', async () => {
    const user = userEvent.setup()
    stubFetch({ ok: false, errors: ['This action is not available for this category.'] }, false)
    const { onDone } = setup()
    await user.click(screen.getByRole('button', { name: 'Confirm removal request' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This action is not available for this category.')
    expect(onDone).not.toHaveBeenCalled()
  })

  it('refreshes an expired challenge once, then stops promising a retry will work', async () => {
    const user = userEvent.setup()
    stubFetch({ ok: false, code: 'turnstile', errors: ['Verification failed.'] }, false)
    const { resetTurnstile } = setup()
    await user.click(screen.getByRole('button', { name: 'Confirm removal request' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/refreshed it/)
    expect(resetTurnstile).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Confirm removal request' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/keeps failing/))
    expect(resetTurnstile).toHaveBeenCalledTimes(1)
  })

  it('reports a network failure', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    setup()
    await user.click(screen.getByRole('button', { name: 'Confirm removal request' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Network error/)
  })
})
