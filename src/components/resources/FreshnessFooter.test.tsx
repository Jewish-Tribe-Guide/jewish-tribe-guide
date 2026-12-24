// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import FreshnessFooter from './FreshnessFooter'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function mockFetch(...responses: unknown[]) {
  const spy = vi.spyOn(globalThis, 'fetch')
  for (const r of responses) spy.mockResolvedValueOnce(new Response(JSON.stringify(r)))
  return spy
}

describe('FreshnessFooter', () => {
  // Quiet while recent, asking once old (agreed Sep 30: 90 days).
  it('says when a listing was checked, and doesn’t ask while that’s recent', () => {
    vi.useFakeTimers({ now: new Date('2026-09-24T12:00:00.000Z') })
    render(<FreshnessFooter resourceId="r1" confirmedAt="2026-08-20T12:00:00.000Z" />)
    expect(screen.getByTestId('freshness')).toHaveTextContent('Checked Aug 20.')
    expect(screen.queryByRole('button')).toBeNull()
  })

  // The user, Dec 24: "should we have a check mark like we do on the rows?"
  it('marks the date with the rows’ tick in their colour; what is asked after it is not part of the mark', () => {
    vi.setSystemTime(new Date('2026-09-25T12:00:00.000Z'))
    render(<FreshnessFooter resourceId="r1" confirmedAt="2026-06-26T12:00:00.000Z" />)
    const mark = screen.getByTestId('freshness-checked')
    expect(mark).toHaveClass('text-checked')
    expect(mark.querySelector('svg')).not.toBeNull()
    expect(mark).toHaveTextContent(/^Checked Jun 26$/)
    expect(screen.getByTestId('freshness')).toHaveTextContent('Still right?')
    cleanup()
    // Nothing to tick where nothing was checked.
    render(<FreshnessFooter resourceId="r1" subject="Kosher details" ask={false} />)
    expect(screen.queryByTestId('freshness-checked')).toBeNull()
  })

  it('asks “Still right?” once the date is 90 days old', () => {
    vi.useFakeTimers({ now: new Date('2026-09-24T12:00:00.000Z') })
    render(<FreshnessFooter resourceId="r1" confirmedAt="2026-06-26T12:00:00.000Z" />)
    expect(screen.getByTestId('freshness')).toHaveTextContent('Checked Jun 26. Still right? Yes')
    expect(screen.getByRole('button', { name: 'Yes' })).toBeTruthy()
  })

  // What hardly changes (a hechsher, meat or dairy) is only dated, never
  // asked about, however old (agreed Sep 30).
  it('only says when it was last checked, however old, where it isn’t to be asked about', () => {
    vi.useFakeTimers({ now: new Date('2026-09-24T12:00:00.000Z') })
    render(<FreshnessFooter resourceId="r1" confirmedAt="2026-03-01T12:00:00.000Z" subject="Kosher details" ask={false} />)
    expect(screen.getByTestId('freshness')).toHaveTextContent('Kosher details checked Mar 1.')
    expect(screen.queryByRole('button')).toBeNull()
    cleanup()
    render(<FreshnessFooter resourceId="r1" subject="Kosher details" ask={false} />)
    expect(screen.getByTestId('freshness')).toHaveTextContent('Kosher details not checked yet.')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('a day short of 90, still quiet', () => {
    vi.useFakeTimers({ now: new Date('2026-09-24T12:00:00.000Z') })
    render(<FreshnessFooter resourceId="r1" confirmedAt="2026-06-27T12:00:00.000Z" />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('with the year, once it’s most of a year ago', () => {
    vi.useFakeTimers({ now: new Date('2026-09-24T12:00:00.000Z') })
    render(<FreshnessFooter resourceId="r1" confirmedAt="2025-08-01T12:00:00.000Z" />)
    expect(screen.getByTestId('freshness')).toHaveTextContent('Checked Aug 1, 2025.')
  })

  it('says so, and asks, for a listing nobody has checked yet', () => {
    render(<FreshnessFooter resourceId="r1" />)
    expect(screen.getByTestId('freshness')).toHaveTextContent('Not checked yet. Right? Yes')
  })

  it('names what’s checked where it isn’t the whole listing', () => {
    vi.useFakeTimers({ now: new Date('2026-09-24T12:00:00.000Z') })
    render(<FreshnessFooter resourceId="r1" confirmedAt="2026-09-20T12:00:00.000Z" subject="Times" />)
    expect(screen.getByTestId('freshness')).toHaveTextContent('Times checked Sep 20.')
  })

  // The user, Dec 16: "Checked" and a date, as Shtetly says it. Who or what
  // checked it (Google, their website, Keystone-K, a visitor) is the
  // admin's to see; a visitor who finds a wrong time blames the site, not
  // the source. The footer has no way to be told one.
  it('says only “Checked” and the date, never who checked it', () => {
    vi.useFakeTimers({ now: new Date('2026-10-17T12:00:00.000Z') })
    const line = () => screen.getByTestId('freshness').textContent
    render(<FreshnessFooter resourceId="r1" confirmedAt="2026-10-12T12:00:00.000Z" />)
    expect(line()).toBe('Checked Oct 12.')
    cleanup()
    render(<FreshnessFooter resourceId="r1" confirmedAt="2026-10-12T12:00:00.000Z" subject="Kosher details" ask={false} />)
    expect(line()).toBe('Kosher details checked Oct 12.')
    cleanup()
    render(<FreshnessFooter resourceId="r1" confirmedAt="2026-10-12T12:00:00.000Z" onEdit={() => {}} />)
    expect(line()).toBe('Checked Oct 12Edit')
    expect(line()).not.toMatch(/Confirmed|by |with |website|Google|community/)
  })

  it('once someone says Yes: “Checked. Thanks!”', async () => {
    vi.useFakeTimers({ now: new Date('2026-10-17T12:00:00.000Z'), toFake: ['Date'] })
    mockFetch({ ok: true, confirmedAt: '2026-10-17T12:00:00.000Z', changed: true, activityId: 1 })
    render(<FreshnessFooter resourceId="r1" confirmedAt="2026-03-01T12:00:00.000Z" />)
    expect(screen.getByTestId('freshness')).toHaveTextContent('Checked Mar 1. Still right? Yes')
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }))
    await waitFor(() => expect(screen.getByTestId('freshness')).toHaveTextContent('Checked. Thanks!'))
  })

  // The link that used to sit beside this line is gone on purpose — see the
  // component's doc. Asserted so it can't quietly come back as a second,
  // near-invisible door to the same form the "Edit listing" bar opens.
  it('offers no route into the edit form of its own', () => {
    render(<FreshnessFooter resourceId="r1" confirmedAt="2026-09-01T00:00:00.000Z" />)
    expect(screen.queryByRole('button', { name: /suggest/i })).toBeNull()
  })

  // Undo sends back the server's signed note and the log id, and nothing
  // of its own: the date an undo restores is the server's to say (Nov 20).
  it('on undo, sends back the server’s undo note and log id, and no dates', async () => {
    const spy = mockFetch(
      { ok: true, confirmedAt: '2026-09-25T15:00:00.000Z', changed: true, activityId: 42, undo: 'note.sig' },
      { ok: true, confirmedAt: '2026-05-01T00:00:00.000Z', changed: true },
    )
    render(<FreshnessFooter resourceId="r1" confirmedAt="2026-05-01T00:00:00.000Z" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Yes' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2))
    expect(JSON.parse(spy.mock.calls[1][1]!.body as string)).toEqual({ undo: 'note.sig', activityId: 42 })
  })

  // The listing on screen came with the page, before the Yes: closing it and
  // opening it again used to ask "Still right?" all over again (the user,
  // Oct 18).
  it('stays confirmed when the box is opened again from the page’s older copy', async () => {
    const now = new Date().toISOString()
    mockFetch({ ok: true, confirmedAt: now, changed: true, activityId: 7 }, { ok: true, confirmedAt: '2026-01-05T12:00:00.000Z', changed: true })
    const box = (resourceId = 'r1') => <FreshnessFooter resourceId={resourceId} confirmedAt="2026-01-05T12:00:00.000Z" section="womenTevillah" onEdit={() => {}} />
    const first = render(box())
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }))
    await screen.findByText(/Checked\. Thanks!/)
    first.unmount()

    const again = render(box())
    expect(screen.getByTestId('freshness')).not.toHaveTextContent('Still right?')
    expect(screen.queryByRole('button', { name: 'Yes' })).toBeNull()
    again.unmount()
    // Only that box of that listing: another's still asks.
    render(box('r2'))
    expect(screen.getByTestId('freshness')).toHaveTextContent('Still right?')
  })

  it('a box opened again after an undo is back to the date it had', async () => {
    mockFetch({ ok: true, confirmedAt: new Date().toISOString(), changed: true, activityId: 7 }, { ok: true, confirmedAt: '2026-01-05T12:00:00.000Z', changed: true })
    const box = () => <FreshnessFooter resourceId="r1" confirmedAt="2026-01-05T12:00:00.000Z" />
    const first = render(box())
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    await screen.findByText(/Still right\?/)
    first.unmount()
    render(box())
    expect(screen.getByTestId('freshness')).toHaveTextContent('Checked Jan 5')
  })

  // Inside the server's cooldown nothing changed, so there's nothing of this
  // browser's to undo, and "Undo" would restore a stamp it never set.
  it('offers no Undo when the tap changed nothing (someone confirmed minutes ago)', async () => {
    mockFetch({ ok: true, confirmedAt: '2026-09-25T14:55:00.000Z', changed: false, activityId: null })
    render(<FreshnessFooter resourceId="r1" />)
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }))
    expect(await screen.findByText(/Checked\. Thanks!/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  })
})
