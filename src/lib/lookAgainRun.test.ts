import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./supabase/admin', () => ({ getAdminClient: vi.fn() }))
vi.mock('./categoryStore', () => ({ listCategoriesUncached: vi.fn() }))
vi.mock('./eruvStore', () => ({ listEruvimForAdmin: vi.fn() }))
vi.mock('./eruvFind', () => ({ findEruvStatusPages: vi.fn() }))
vi.mock('./menuReadingStore', () => ({ listMenuReadings: vi.fn() }))
vi.mock('./menuPlaceRead', () => ({ readMenuAgain: vi.fn() }))
vi.mock('./googleJobRun', () => ({ findOnGoogle: vi.fn(), loadGoogleJob: vi.fn() }))
vi.mock('./watchStore', () => ({ listWatches: vi.fn() }))
vi.mock('./resourceStore', async (real) => ({ ...(await real<object>()), listResourcesForAdmin: vi.fn() }))
vi.mock('./lookAgainStore', () => ({ listLookRows: vi.fn(), getNotThese: vi.fn(async () => []), saveTry: vi.fn(async () => {}) }))

import { listEruvimForAdmin } from './eruvStore'
import { findEruvStatusPages } from './eruvFind'
import { listLookRows, saveTry } from './lookAgainStore'
import { getAdminClient } from './supabase/admin'
import { listCategoriesUncached } from './categoryStore'
import { listMenuReadings } from './menuReadingStore'
import { loadGoogleJob } from './googleJobRun'
import { listWatches } from './watchStore'
import { listResourcesForAdmin } from './resourceStore'
import { loadLookAgain, lookAgainNight, tryLook } from './lookAgainRun'

afterEach(() => vi.clearAllMocks())

const ELKINS = { kind: 'eruv' as const, id: 'elkins-park', name: 'Elkins Park Eruv' }

describe('tryLook, an eruv', () => {
  // The user, Nov 4: Look again said it all worked for Elkins Park, whose
  // website has said "page not found" since Oct 25.
  it('a website that didn’t open is a failed try, not "nothing found"', async () => {
    vi.mocked(listEruvimForAdmin).mockResolvedValue({ eruvim: [{ id: 'elkins-park', website: 'https://www.yiep.org/eruv-map' }] } as never)
    vi.mocked(findEruvStatusPages).mockResolvedValue({ error: 'The page answered 404' })
    await expect(tryLook('philly', ELKINS, undefined)).rejects.toThrow('Its website didn’t open: The page answered 404')
    expect(saveTry).not.toHaveBeenCalled()
  })

  it('a website that opened with nothing on it is a try that found nothing', async () => {
    vi.mocked(listEruvimForAdmin).mockResolvedValue({ eruvim: [{ id: 'elkins-park', website: 'https://www.yiep.org/' }] } as never)
    vi.mocked(findEruvStatusPages).mockResolvedValue({ found: [] })
    await expect(tryLook('philly', ELKINS, undefined)).resolves.toEqual({ found: false })
    expect(saveTry).toHaveBeenCalledWith('philly', 'eruv', 'elkins-park', expect.any(String), null)
  })
})

// Nov 18 review: the night's run saves a try that took too long as found
// nothing, and the try ran on and saved what it found too; whichever landed
// last stood. A try waits for that save before its own.
describe('tryLook, after the night gave up on it', () => {
  it('waits for the night’s "nothing" to be saved before saving what it found', async () => {
    vi.mocked(listEruvimForAdmin).mockResolvedValue({ eruvim: [{ id: 'elkins-park', website: 'https://www.yiep.org/' }] } as never)
    vi.mocked(findEruvStatusPages).mockResolvedValue({ found: [] })
    const order: string[] = []
    vi.mocked(saveTry).mockImplementation(async () => void order.push('try saved'))
    const ready = () => new Promise<void>((ok) => setTimeout(() => (order.push('night saved'), ok()), 20))
    await tryLook('philly', ELKINS, undefined, Date.now(), { ready })
    expect(order).toEqual(['night saved', 'try saved'])
  })
})

describe('lookAgainNight', () => {
  // Its 200 seconds are for every community. Taken in the same order each
  // night, the first could spend them, and the next never had a look
  // (Nov 20, the scale sweep).
  it('takes the communities in turn each night', async () => {
    const select = async () => ({ data: [{ slug: 'ues' }, { slug: 'philly' }], error: null })
    vi.mocked(getAdminClient).mockReturnValue({ from: () => ({ select }) } as never)
    // The first community's load stops the night where it starts: which one
    // it was is all this asks.
    vi.mocked(listEruvimForAdmin).mockRejectedValue(new Error('stop'))
    vi.useFakeTimers({ toFake: ['Date'] })
    const firstOn = async (iso: string) => {
      vi.setSystemTime(Date.parse(iso))
      vi.mocked(listLookRows).mockClear()
      await lookAgainNight(undefined).catch(() => {})
      return vi.mocked(listLookRows).mock.calls[0][0]
    }
    const first = [await firstOn('2026-11-17T09:00:00Z'), await firstOn('2026-11-18T09:00:00Z')]
    vi.useRealTimers()
    expect(new Set(first)).toEqual(new Set(['philly', 'ues']))
  })
})

// Dec 6: events aren't checked on Google either (they happen at a place),
// but they aren't "groups, not places", which is what Left out says.
describe('loadLookAgain, left out', () => {
  it('names the listings of pages with no address, and no event', async () => {
    vi.mocked(listLookRows).mockResolvedValue({ rows: [], available: true } as never)
    vi.mocked(listEruvimForAdmin).mockResolvedValue({ eruvim: [] } as never)
    vi.mocked(listMenuReadings).mockResolvedValue({ readings: [] } as never)
    vi.mocked(loadGoogleJob).mockResolvedValue([] as never)
    vi.mocked(listWatches).mockResolvedValue({ watches: [], available: true } as never)
    vi.mocked(listCategoriesUncached).mockResolvedValue([
      { id: 'groups', hasAddress: false, detailFields: [] },
      { id: 'events', detailFields: [{ key: 'when', type: 'when' }] },
    ] as never)
    vi.mocked(listResourcesForAdmin).mockResolvedValue([
      { id: '1', name: 'Young Professionals', category: 'groups', status: 'approved' },
      { id: '2', name: 'Menorah lighting', category: 'events', status: 'approved' },
    ] as never)
    expect((await loadLookAgain('philly')).leftOut).toEqual(['Young Professionals'])
  })
})
