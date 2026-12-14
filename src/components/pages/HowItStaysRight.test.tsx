// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '@/test/renderWithProviders'
import { mockRouter } from '@/test/nextNavigationMock'
import { clearEruvStatuses } from '@/lib/useEruvStatuses'
import { clearChecksRun } from '@/lib/useChecksRun'
import type { CheckKind, LastChecks } from '@/lib/phoneHome'
import HowItStaysRight from './HowItStaysRight'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/philly/about',
  useSearchParams: () => new URLSearchParams(),
}))

// How the guide stays right, on About (Dec 12; until then the sheet the
// home's trust band opened): the idea in three lines, each check named only
// once it has run this week (the user, Oct 23: all of them, and no source
// by name).
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString()
let eruvChecked: (string | null)[] = []
// What /api/checks says ran; null for it failing.
let ran: { kind: CheckKind; at: string }[] | null = []
const fetchMock = vi.fn(async (url: string) => {
  if (String(url).startsWith('/api/checks')) return ran ? new Response(JSON.stringify({ ok: true, checks: ran })) : new Response('{"ok":false,"checks":[]}', { status: 502 })
  return new Response(
    JSON.stringify({ ok: true, available: true, timezone: 'America/New_York', candles: null, eruvim: eruvChecked.map((at, i) => ({ id: `e${i}`, name: `E${i}`, statusUrl: 'https://example.org/', statusCheckedAt: at })) }),
  )
})

beforeEach(() => {
  clearEruvStatuses()
  clearChecksRun()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  eruvChecked = []
  ran = []
  cleanup()
  vi.unstubAllGlobals()
  fetchMock.mockClear()
})

const every = (h: number): LastChecks['checks'] => Object.fromEntries((['times', 'mikvah', 'kosher', 'menus', 'hospitals'] as const).map((k) => [k, hoursAgo(h)]))
const show = (last: LastChecks) => renderWithProviders(<HowItStaysRight last={last} />, { community: { slug: 'philly', region: 'Philadelphia' } })

const rows = async () => {
  await waitFor(() => expect(screen.queryByTestId('stays-right-loading')).toBeNull())
  return Array.from(screen.getByTestId('stays-right').querySelectorAll('li')).map((li) => li.textContent)
}

describe('how the guide stays right, on About', () => {
  it('a section of its own, under its heading', () => {
    show({ google: null, checks: {} })
    expect(screen.getByRole('heading', { level: 2, name: 'How the guide stays right' })).toBeInTheDocument()
    expect(screen.getByTestId('stays-right')).toHaveAttribute('id', 'stays-right')
  })

  // The user, Oct 23, word for word; every listing dated before people
  // for the rest since Dec 14 (the user).
  it('the idea in three lines: everything checked this week, every listing dated, people for the rest', async () => {
    eruvChecked = [hoursAgo(1), null]
    show({ google: hoursAgo(5), checks: every(5) })
    expect(await rows()).toEqual([
      'The site checks it every dayMinyan times, mikvah hours, kosher certifications, menus, hospitals and eruv status. Places on Google Maps are checked against Google.',
      'Every listing says when it was last checkedSomething wrong? Open the place and tap Edit listing.',
      'People fill in the restNew places, kosher items at grocery stores, and Shabbos-friendly hotels. A person reviews every change before it shows.',
    ])
  })

  // The user, Oct 23: "I'm not seeing mikvah times, minyan times,
  // hospitals, or kosher certification on what we check." Each was read
  // that morning; a read that found a difference dates no box.
  it('names the checks that ran this week, though they dated no box', async () => {
    ran = [
      { kind: 'times', at: hoursAgo(3) },
      { kind: 'mikvah', at: hoursAgo(3) },
      { kind: 'hospitals', at: hoursAgo(3) },
      { kind: 'kosher', at: hoursAgo(30) },
    ]
    show({ google: hoursAgo(5), checks: { menus: hoursAgo(5) } })
    expect((await rows())[0]).toBe('The site checks it every dayMinyan times, mikvah hours, kosher certifications, menus and hospitals. Places on Google Maps are checked against Google.')
  })

  it('when the checks can’t be fetched, it says what the places show', async () => {
    ran = null
    show({ google: hoursAgo(5), checks: { menus: hoursAgo(5) } })
    expect((await rows())[0]).toBe('The site checks it every dayMenus. Places on Google Maps are checked against Google.')
  })

  // A check that's set up but hasn't dated anything this week, and no eruv
  // status read yet. Only Google is named.
  it('a check that hasn’t run this week claims nothing', async () => {
    eruvChecked = [null]
    show({ google: hoursAgo(5), checks: { kosher: hoursAgo(24 * 9) } })
    expect((await rows())[0]).toBe('The site checks it every dayPlaces on Google Maps are checked against Google.')
  })

  // A community that doesn't sync with Google and reads nothing else.
  it('no source at all: people keep everything, and nothing about Google', async () => {
    show({ google: null, checks: {} })
    const r = await rows()
    expect(r[1]).toBe('People in Philadelphia keep it upEverything here is added and fixed by people in the community. A person reviews every change before it shows.')
    expect(screen.getByTestId('stays-right')).not.toHaveTextContent('Google')
  })
})
