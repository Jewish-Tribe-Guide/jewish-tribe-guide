// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { useZmanAnchors, geoKey, resolveAnchorTime } from './useZmanAnchors'

// The community the page is showing: its clock.
const clock = vi.hoisted(() => ({ timezone: 'America/New_York' }))
vi.mock('@/lib/communityContext', () => ({ useCommunityTimezone: () => clock.timezone }))

// The module-level cache used to be keyed on location alone, on the reasoning
// that zmanim "don't change within a session". A session here is a phone in
// someone's pocket: a tab opened on Thursday evening went on captioning
// Friday's mincha with Thursday's sunset, under the word "today".

function Probe({ geo }: { geo: { lat: number; lng: number } }) {
  const anchors = useZmanAnchors([geo])
  return <span data-testid="sunset">{anchors[geoKey(geo)]?.sunsetIso ?? '—'}</span>
}

let sunsetIso: string
let fetchCount: number

/** The cache is module-level and outlives a test, so each test needs
 *  coordinates no other test has used. */
let nextLat = 39.9
function freshGeo() {
  nextLat += 0.01
  return { lat: Number(nextLat.toFixed(3)), lng: -75.1652 }
}

/** Lets the fetch's promise chain settle. `waitFor` can't be used here: it
 *  polls on timers, and these tests need fake ones for setSystemTime. */
async function flush() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

function becomeVisible() {
  Object.defineProperty(document, 'hidden', { value: false, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  clock.timezone = 'America/New_York'
  fetchCount = 0
  sunsetIso = '2026-08-28T19:23:00-04:00'
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-08-28T18:00:00'))
  vi.stubGlobal('fetch', vi.fn(async () => {
    fetchCount++
    return {
      json: async () => ({
        ok: true,
        data: {
          dailyZmanim: [{ label: 'Sunset', iso: sunsetIso }],
          shabbos: { candleLighting: null, havdalah: null },
        },
      }),
    } as unknown as Response
  }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function Many({ geos }: { geos: Array<{ lat: number; lng: number }> }) {
  const anchors = useZmanAnchors(geos)
  return <span data-testid="many">{geos.map((g) => anchors[geoKey(g)]?.sunsetIso ?? '—').join(' ')}</span>
}

describe('useZmanAnchors batching', () => {
  const urls = () => (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]))

  function stubBatch(failLat?: number) {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      const points = url.includes('/batch')
        ? new URL(url, 'http://x').searchParams.getAll('p').map((p) => p.split(',').map(Number))
        : [[Number(new URL(url, 'http://x').searchParams.get('lat')), Number(new URL(url, 'http://x').searchParams.get('lng'))]]
      const data = (lat: number) => ({
        dailyZmanim: [{ label: 'Sunset', iso: `sunset@${lat}` }],
        shabbos: { candleLighting: null, havdalah: null },
      })
      const results = points.map(([lat, lng]) => ({ lat, lng, ok: lat !== failLat, data: data(lat) }))
      return { json: async () => (url.includes('/batch') ? { ok: true, results } : { ok: true, data: data(points[0][0]) }) } as unknown as Response
    }))
  }

  it('asks for several new locations in one request', async () => {
    stubBatch()
    const a = freshGeo(), b = freshGeo(), c = freshGeo()
    render(<Many geos={[a, b, c]} />)
    await flush()
    // Every request is a batch (never one per location). Not asserted as a
    // count of exactly one: see the date-seeding note in the first test above.
    expect(urls().length).toBeGreaterThan(0)
    expect(urls().every((u) => u.includes('/api/zmanim/batch'))).toBe(true)
    expect(urls().length).toBeLessThan(3)
    expect(screen.getByTestId('many').textContent).toBe([a, b, c].map((g) => `sunset@${roundedLat(g.lat)}`).join(' '))
  })

  it('keeps a single new location on the plain per-location URL', async () => {
    stubBatch()
    render(<Many geos={[freshGeo()]} />)
    await flush()
    expect(urls().length).toBeGreaterThan(0)
    expect(urls().some((u) => u.includes('/batch'))).toBe(false)
  })

  it('does not ask twice for two keys that round to the same spot', async () => {
    stubBatch()
    const base = freshGeo()
    render(<Many geos={[base, { lat: base.lat + 0.001, lng: base.lng }]} />)
    await flush()
    expect(urls().length).toBeGreaterThan(0)
    expect(urls().some((u) => u.includes('/batch'))).toBe(false)
    expect(new Set(urls()).size).toBe(1)
  })

  // Nov 18 review, item 33: both asked on the deployment config's clock
  // (the batch by saying nothing), so another community's shuls were given
  // Philadelphia's "today".
  it('asks on the community’s own clock, one spot or several', async () => {
    clock.timezone = 'Asia/Jerusalem'
    stubBatch()
    render(<Many geos={[freshGeo(), freshGeo()]} />)
    render(<Many geos={[freshGeo()]} />)
    await flush()
    expect(urls().some((u) => u.includes('/batch'))).toBe(true)
    expect(urls().some((u) => !u.includes('/batch'))).toBe(true)
    for (const u of urls()) expect(u).toContain('tzid=Asia%2FJerusalem')
  })

  it('one failing spot does not take the others down', async () => {
    const a = freshGeo(), b = freshGeo()
    stubBatch(roundedLat(b.lat))
    render(<Many geos={[a, b]} />)
    await flush()
    const text = screen.getByTestId('many').textContent!
    expect(text.startsWith('sunset@')).toBe(true)
    expect(text.endsWith('—')).toBe(true)
  })
})

function roundedLat(n: number) {
  return Math.round(n * 100) / 100 + 0
}

describe('useZmanAnchors', () => {
  it('fetches once for a location and reuses it within the day', async () => {
    const geo = freshGeo()
    render(<Probe geo={geo} />)
    await flush()
    expect(screen.getByTestId('sunset').textContent).toBe(sunsetIso)
    // Counted relative to whatever the first mount cost rather than as an
    // absolute: the clock's snapshot is seeded at module load, which under
    // fake timers is a different date from the one the test then sets, so the
    // first mount can legitimately settle on the real date and then the faked
    // one. What's being asserted is that a second mount adds nothing.
    const afterFirstMount = fetchCount

    cleanup()
    render(<Probe geo={geo} />)
    await flush()
    // Second mount, same day: served from the module cache, no new request.
    expect(screen.getByTestId('sunset').textContent).toBe(sunsetIso)
    expect(fetchCount).toBe(afterFirstMount)
  })

  it('refetches once the date rolls over', async () => {
    const geo = freshGeo()
    render(<Probe geo={geo} />)
    await flush()
    expect(screen.getByTestId('sunset').textContent).toBe(sunsetIso)
    const beforeMidnight = fetchCount

    // The tab sits open past midnight, then is looked at again — which is the
    // moment useNow broadcasts and useToday's snapshot changes.
    sunsetIso = '2026-08-29T19:21:00-04:00'
    vi.setSystemTime(new Date('2026-08-29T01:00:00'))
    act(() => becomeVisible())
    await flush()

    expect(fetchCount).toBe(beforeMidnight + 1)
    expect(screen.getByTestId('sunset').textContent).toBe(sunsetIso)
  })
})

// ── Bounded rules ─────────────────────────────────────────────────────────────
//
// The shtiebel case: Kabbalas Shabbos at candle lighting, never before 5:00pm
// and never after 7:00pm. Both real Philadelphia candle-lightings below — the
// December one falls under the floor, the June one over the ceiling, and the
// rule is the same single rule on both dates.

describe('resolveAnchorTime with bounds', () => {
  const at = (candleLightingIso: string) => ({ candleLightingIso })
  const rule = { anchor: 'candle_lighting' as const, offsetMinutes: 0 }

  it('shows the real candle lighting when it falls inside the window', () => {
    // Late October — 5:47pm, comfortably between the two bounds.
    expect(
      resolveAnchorTime(
        { ...rule, notBefore: '17:00', notAfter: '19:00' },
        at('2026-10-23T17:47:00-04:00'),
      ),
    ).toBe('5:47 PM')
  })

  it('holds at the floor when candle lighting is earlier', () => {
    // Mid-December — candle lighting is 4:12pm, but the shul never starts
    // before 5:00pm.
    expect(
      resolveAnchorTime(
        { ...rule, notBefore: '17:00', notAfter: '19:00' },
        at('2026-12-18T16:12:00-05:00'),
      ),
    ).toBe('5:00 PM')
  })

  it('holds at the ceiling when candle lighting is later', () => {
    // Late June — candle lighting is 8:13pm, but the shul never starts after
    // 7:00pm. This is the case seasons could not express: it is the same rule
    // as December, not a different one.
    expect(
      resolveAnchorTime(
        { ...rule, notBefore: '17:00', notAfter: '19:00' },
        at('2026-06-26T20:13:00-04:00'),
      ),
    ).toBe('7:00 PM')
  })

  // Nov 18 review, item 33: read back out on the deployment config's clock,
  // a Yerushalayim shul's 4:47pm candle lighting came out as 9:47 AM.
  it('reads the time on the clock it was asked for in', () => {
    expect(resolveAnchorTime(rule, { timezone: 'Asia/Jerusalem', candleLightingIso: '2026-10-23T16:47:00+03:00' })).toBe('4:47 PM')
  })

  it('is unaffected when a row carries no bounds', () => {
    expect(resolveAnchorTime(rule, at('2026-06-26T20:13:00-04:00'))).toBe('8:13 PM')
  })
})

// The user, Dec 17: "those 15 minutes before sunsets aren't always exact".
// Shuls round, and earlier is the safe side.
describe('resolveAnchorTime rounds a sunset rule earlier to the 5 minutes', () => {
  const sunset = (sunsetIso: string) => ({ sunsetIso })
  const before15 = { anchor: 'sunset' as const, offsetMinutes: -15 }

  it('shows 4:20 for 15 before a 4:37 sunset, not 4:22', () => {
    expect(resolveAnchorTime(before15, sunset('2026-12-17T16:37:00-05:00'))).toBe('4:20 PM')
  })

  it('leaves a time already on the 5 minutes', () => {
    expect(resolveAnchorTime(before15, sunset('2026-12-17T16:35:00-05:00'))).toBe('4:20 PM')
  })

  it('rounds down past the seconds too', () => {
    expect(resolveAnchorTime(before15, sunset('2026-12-17T16:39:59-05:00'))).toBe('4:20 PM')
  })

  it('leaves Havdalah exact, so Maariv is never before Shabbos is out', () => {
    expect(resolveAnchorTime({ anchor: 'havdalah', offsetMinutes: 5 }, { havdalahIso: '2026-12-19T17:23:00-05:00' })).toBe('5:28 PM')
  })

  it('still holds at a floor above the rounded time', () => {
    expect(resolveAnchorTime({ ...before15, notBefore: '16:22' }, sunset('2026-12-17T16:37:00-05:00'))).toBe('4:22 PM')
  })
})

