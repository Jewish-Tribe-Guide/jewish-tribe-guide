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
  it('says when a listing was confirmed, and doesn’t ask while that’s recent', () => {
    vi.useFakeTimers({ now: new Date('2026-09-24T12:00:00.000Z') })
    render(<FreshnessFooter resourceId="r1" confirmedAt="2026-08-20T12:00:00.000Z" />)
    expect(screen.getByTestId('freshness')).toHaveTextContent('Confirmed Aug 20.')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('asks “Still right?” once the confirmation is 90 days old', () => {
    vi.useFakeTimers({ now: new Date('2026-09-24T12:00:00.000Z') })
    render(<FreshnessFooter resourceId="r1" confirmedAt="2026-06-26T12:00:00.000Z" />)
    expect(screen.getByTestId('freshness')).toHaveTextContent('Confirmed Jun 26. Still right? Yes')
    expect(screen.getByRole('button', { name: 'Yes' })).toBeTruthy()
  })

  // What hardly changes (a hechsher, meat or dairy) is only dated, never
  // asked about, however old (agreed Sep 30).
  it('only says when it was last checked, however old, where it isn’t to be asked about', () => {
    vi.useFakeTimers({ now: new Date('2026-09-24T12:00:00.000Z') })
    render(<FreshnessFooter resourceId="r1" confirmedAt="2026-03-01T12:00:00.000Z" subject="Kosher details" ask={false} />)
    expect(screen.getByTestId('freshness')).toHaveTextContent('Kosher details last checked Mar 1.')
    expect(screen.queryByRole('button')).toBeNull()
    cleanup()
    render(<FreshnessFooter resourceId="r1" subject="Kosher details" ask={false} />)
    expect(screen.getByTestId('freshness')).toHaveTextContent('Kosher details not checked by anyone yet.')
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
    expect(screen.getByTestId('freshness')).toHaveTextContent('Confirmed Aug 1, 2025.')
  })

  it('says so, and asks, for a listing nobody has confirmed yet', () => {
    render(<FreshnessFooter resourceId="r1" />)
    expect(screen.getByTestId('freshness')).toHaveTextContent('Not confirmed by anyone yet. Right? Yes')
  })

  it('names what’s confirmed where it isn’t the whole listing, and says Google’s part first', () => {
    vi.useFakeTimers({ now: new Date('2026-09-24T12:00:00.000Z') })
    render(<FreshnessFooter resourceId="r1" confirmedAt="2026-09-20T12:00:00.000Z" subject="Times" lead="Website from Google, Sep 23" />)
    expect(screen.getByTestId('freshness')).toHaveTextContent('Website from Google, Sep 23. Times confirmed Sep 20.')
  })

  // Oct 18 (the user): every dated line says who gave it, with a verb. An
  // authority "Confirmed by Keystone-K"; Google, which isn't the source of
  // truth for anything, "Checked with Google"; a person "Confirmed by
  // community". A later date (an admin's stamp) is plain "Confirmed".
  it('says the authority that gave the date, and only for that date', () => {
    vi.useFakeTimers({ now: new Date('2026-10-17T12:00:00.000Z') })
    const at = '2026-10-12T12:00:00.000Z'
    const source = { from: 'Keystone-K', at }
    const line = () => screen.getByTestId('freshness').textContent
    render(<FreshnessFooter resourceId="r1" confirmedAt={at} source={source} />)
    expect(line()).toBe('Confirmed by Keystone-K, Oct 12.')
    cleanup()
    render(<FreshnessFooter resourceId="r1" confirmedAt="2026-10-14T12:00:00.000Z" source={source} />)
    expect(line()).toBe('Confirmed Oct 14.')
    cleanup()
    render(<FreshnessFooter resourceId="r1" confirmedAt={at} subject="Kosher details" ask={false} source={source} />)
    expect(line()).toBe('Kosher details confirmed by Keystone-K, Oct 12.')
    cleanup()
    render(<FreshnessFooter resourceId="r1" confirmedAt={at} source={source} onEdit={() => {}} />)
    expect(line()).toContain('Confirmed by Keystone-K, Oct 12')
    cleanup()
    render(<FreshnessFooter resourceId="r1" confirmedAt={at} subject="Times" source={source} />)
    expect(line()).toBe('Times confirmed by Keystone-K, Oct 12.')
  })

  // Dec 16: their own website is checked, never confirming (AI rule 5).
  it('their website checked it, never confirmed it', () => {
    vi.useFakeTimers({ now: new Date('2026-10-17T12:00:00.000Z') })
    const at = '2026-10-12T12:00:00.000Z'
    render(<FreshnessFooter resourceId="r1" confirmedAt={at} lead="This week’s times" ask={false} source={{ from: 'their website', at }} />)
    expect(screen.getByTestId('freshness').textContent).toBe('This week’s times. Checked on their website, Oct 12.')
  })

  it('Google checked it, never confirmed it', () => {
    vi.useFakeTimers({ now: new Date('2026-10-17T12:00:00.000Z') })
    const at = '2026-10-12T12:00:00.000Z'
    render(<FreshnessFooter resourceId="r1" confirmedAt={at} source={{ from: 'Google', at }} />)
    expect(screen.getByTestId('freshness').textContent).toBe('Checked with Google, Oct 12.')
    cleanup()
    render(<FreshnessFooter resourceId="r1" confirmedAt={at} subject="Times" source={{ from: 'Google', at }} />)
    expect(screen.getByTestId('freshness').textContent).toBe('Times checked with Google, Oct 12.')
  })

  it('a person’s date, a Yes or an approved edit: “Confirmed by community”, only for the date they gave', () => {
    vi.useFakeTimers({ now: new Date('2026-10-17T12:00:00.000Z') })
    const at = '2026-10-12T12:00:00.000Z'
    const visitor = { by: 'visitor' as const, at }
    const edit = { by: 'edit' as const, at }
    const line = () => screen.getByTestId('freshness').textContent
    render(<FreshnessFooter resourceId="r1" confirmedAt={at} by={visitor} />)
    expect(line()).toBe('Confirmed by community, Oct 12.')
    cleanup()
    render(<FreshnessFooter resourceId="r1" confirmedAt={at} by={edit} />)
    expect(line()).toBe('Confirmed by community, Oct 12.')
    cleanup()
    render(<FreshnessFooter resourceId="r1" confirmedAt={at} by={visitor} onEdit={() => {}} />)
    expect(line()).toContain('Confirmed by community, Oct 12')
    cleanup()
    render(<FreshnessFooter resourceId="r1" confirmedAt={at} by={edit} subject="Times" />)
    expect(line()).toBe('Times confirmed by community, Oct 12.')
    cleanup()
    render(<FreshnessFooter resourceId="r1" confirmedAt={at} by={visitor} subject="Kosher details" ask={false} />)
    expect(line()).toBe('Kosher details confirmed by community, Oct 12.')
    cleanup()
    // A later date isn't theirs: an admin's stamp.
    render(<FreshnessFooter resourceId="r1" confirmedAt="2026-10-14T12:00:00.000Z" by={visitor} />)
    expect(line()).toBe('Confirmed Oct 14.')
    cleanup()
    // An authority that gave the same date is said instead.
    render(<FreshnessFooter resourceId="r1" confirmedAt={at} by={edit} source={{ from: 'Refuah', at }} />)
    expect(line()).toBe('Confirmed by Refuah, Oct 12.')
  })

  it('once someone confirms it, the source is no longer said: the date is theirs', async () => {
    vi.useFakeTimers({ now: new Date('2026-10-17T12:00:00.000Z'), toFake: ['Date'] })
    mockFetch({ ok: true, confirmedAt: '2026-10-17T12:00:00.000Z', changed: true, activityId: 1 })
    const at = '2026-03-01T12:00:00.000Z'
    render(<FreshnessFooter resourceId="r1" confirmedAt={at} source={{ from: 'Refuah', at }} />)
    expect(screen.getByTestId('freshness')).toHaveTextContent('Confirmed by Refuah, Mar 1. Still right? Yes')
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }))
    await waitFor(() => expect(screen.getByTestId('freshness')).toHaveTextContent('Confirmed. Thanks!'))
    expect(screen.getByTestId('freshness')).not.toHaveTextContent('Refuah')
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
    await screen.findByText(/Confirmed\. Thanks!/)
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
    expect(screen.getByTestId('freshness')).toHaveTextContent('Confirmed Jan 5')
  })

  // Inside the server's cooldown nothing changed, so there's nothing of this
  // browser's to undo, and "Undo" would restore a stamp it never set.
  it('offers no Undo when the tap changed nothing (someone confirmed minutes ago)', async () => {
    mockFetch({ ok: true, confirmedAt: '2026-09-25T14:55:00.000Z', changed: false, activityId: null })
    render(<FreshnessFooter resourceId="r1" />)
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }))
    expect(await screen.findByText(/Confirmed\. Thanks!/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  })
})
