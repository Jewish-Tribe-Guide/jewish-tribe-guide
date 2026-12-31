import { describe, expect, it, vi } from 'vitest'
import { makeCategory, makeCommunity } from '@/test/providerFixtures'

const m = vi.hoisted(() => ({ fillDraft: vi.fn(), findGiven: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('./placeDraftRun', async (orig) => ({ ...(await orig<typeof import('./placeDraftRun')>()), fillDraft: m.fillDraft, findGiven: m.findGiven }))

const { draftMikvah, draftShul, joinMikvahs, saysHere } = await import('./cityFinder')

const category = makeCategory({ id: 'shul', pluralLabel: 'Synagogues', detailFields: [{ key: 'minyanim', label: 'Minyanim', type: 'minyanim' }] })
const where = () => ({ community: makeCommunity({ region: 'Memphis' }), categories: [category], listed: [], waiting: [] })
const google = { placeId: 'g1', name: 'Beth Test', address: '1 Main St, Memphis, TN', phone: '', website: 'https://bethtest.example/', businessStatus: 'OPERATIONAL' }

/** Runs one shul: what its home page says and the times its site gives. */
async function run({ home, times = [], vouched, place = google, website = 'https://bethtest.example/' }: { home: string | null; times?: unknown[]; vouched?: string; place?: Record<string, unknown>; website?: string }) {
  m.fillDraft.mockResolvedValue({ name: 'Beth Test', category: 'shul', details: times.length ? { minyanim: times } : {}, draft: { given: 'Beth Test', sources: {}, look: [] } })
  const reach = { place: async () => place, open: async () => (home === null ? null : { url: 'https://bethtest.example/', body: home }) } as never
  const filed: { draft?: { look: { why: string }[] } }[] = []
  let ask = false
  const lead = { name: 'Beth Test', address: '1 Main St', website, placeId: 'g1', vouched, kosher: undefined as string[] | undefined }
  const ended = await draftShul(lead, where(), category, reach, async (d, q) => {
    filed.push(d)
    ask = !!q
  })
  return { ended, filed: filed.length, lead, asked: ask ? filed[0]?.draft?.look[0]?.why : undefined }
}

describe('draftShul: what makes a lead a draft', () => {
  it('its own site giving times', async () => {
    expect(await run({ home: '<p>Welcome</p>', times: [{ tefillah: 'shacharis' }] })).toMatchObject({ ended: 'drafted', filed: 1 })
  })
  it('no times, and a directory that speaks for it: a draft with none', async () => {
    expect(await run({ home: '<p>Welcome</p>', vouched: 'Chabad' })).toMatchObject({ ended: 'drafted', filed: 1, asked: undefined })
  })
  it('no times, and nothing says it is a shul: not drafted', async () => {
    expect(await run({ home: '<p>Our museum is open daily</p>' })).toMatchObject({ ended: 'not-shown', filed: 0 })
  })
  // Indianapolis Hebrew Congregation, the city's largest: its site turns
  // readers away, and it was dropped without a word (Dec 31).
  it('Google’s word alone, its site not opening: shown with a question, not dropped', async () => {
    const r = await run({ home: null })
    expect(r).toMatchObject({ ended: 'drafted', filed: 1 })
    expect(r.asked).toBe('Its website didn’t open, so nothing on it was read')
  })
  it('one a directory speaks for, with no website anywhere: shown with a question', async () => {
    const r = await run({ home: null, vouched: 'Chabad', website: '', place: { ...google, website: null } })
    expect(r).toMatchObject({ ended: 'drafted', filed: 1 })
    expect(r.asked).toBe('No website found for it')
  })
  it('no website and only Google’s word: waits unseen', async () => {
    expect(await run({ home: null, website: '', place: { ...google, website: null } })).toMatchObject({ ended: 'no-site', filed: 0 })
  })
  it('one Google says closed for good: not drafted', async () => {
    expect(await run({ home: '<p>Shabbat services</p>', times: [{}], place: { ...google, businessStatus: 'CLOSED_PERMANENTLY' } })).toMatchObject({ ended: 'not-found', filed: 0 })
  })
  it('keeps the kosher pages its site links, for the lists', async () => {
    const { lead } = await run({ home: '<a href="/kosher-memphis">Kosher in Memphis</a>', times: [{}] })
    expect(lead.kosher).toEqual(['https://bethtest.example/kosher-memphis'])
  })
})

// Baron Hirsch, Memphis's largest: its site took longer than one place gets
// beside two others, and it was filed with nothing read (Dec 31).
describe('a shul whose site is slow', () => {
  const slow = async (tries: number, ms: number) => {
    vi.useFakeTimers()
    m.fillDraft.mockImplementation(async (_f: unknown, _w: unknown, r: { open: () => Promise<unknown> }) => ((await r.open()) === null ? { name: 'x', category: 'shul', details: {}, draft: { given: 'x', sources: {}, look: [] } } : new Promise(() => {})))
    const filed: unknown[] = []
    const w = where()
    const reach = { place: async () => google, open: async () => ({ url: 'https://bethtest.example/', body: '<p>Shabbat services</p>' }) } as never
    const done = draftShul({ name: 'Beth Test', address: '1 Main St', website: 'https://bethtest.example/', placeId: 'g1', vouched: 'OU', tries }, w, category, reach, async (d) => filed.push(d))
    await vi.advanceTimersByTimeAsync(ms)
    const ended = await done
    vi.useRealTimers()
    return { ended, filed: filed.length, waiting: w.waiting.length }
  }
  it('is left for another turn the first time, and not taken for its own twin then', async () => {
    expect(await slow(1, 120_000)).toEqual({ ended: null, filed: 0, waiting: 0 })
  })
  it('has longer the second time, then is filed with what Google has', async () => {
    expect(await slow(2, 240_000)).toMatchObject({ ended: 'drafted', filed: 1 })
  })
})

describe('saysHere: whether a list is about this city', () => {
  const city = { state: 'TN', stateName: 'Tennessee' }
  it('names the city, its state, or an address in it', () => {
    expect(saysHere('Kosher in Memphis', city, 'Memphis')).toBe(true)
    expect(saysHere('across Tennessee', city, 'Memphis')).toBe(true)
    expect(saysHere('5 Oak Ct, Germantown, TN 38138', city, 'Memphis')).toBe(true)
  })
  it('a certifier across the country is not', () => {
    expect(saysHere('Establishments in Los Angeles, CA 90035', city, 'Memphis')).toBe(false)
  })
})

// Beth Sholom of Memphis's mikvah was found on live and never shown: it is
// in the shul, so it was taken for the shul, already waiting (Dec 31).
describe('draftMikvah: one inside a shul', () => {
  const mikvahs = makeCategory({ id: 'mikvah', pluralLabel: 'Mikvahs' })
  const lead = { name: 'Beth Test Mikvah', address: '1 Main St, Memphis, TN', website: 'https://bethtest.example/mikvah', url: 'https://bethtest.example/mikvah' }
  const draft = async (known: { category: string; name: string }) => {
    m.findGiven.mockReset()
    m.fillDraft.mockImplementation(async (f: { name: string }) => ({ name: f.name, category: 'mikvah', details: {}, draft: { given: 'x', sources: {}, look: [] } }))
    // As the real one answers: the guide's own is said first, then Google's place there, the shul.
    m.findGiven.mockImplementation(async (_g: string, w: { waiting: { id: string; name: string }[] }) =>
      w.waiting.length ? { ok: false, why: 'waiting', name: w.waiting[0].name, id: w.waiting[0].id } : { ok: true, found: { given: 'x', how: 'name', kind: 'mikvah', category: mikvahs, name: 'Beth Test', address: google.address, phone: '', website: google.website, place: google, home: null } },
    )
    const filed: { name: string }[] = []
    const w = { ...where(), waiting: [{ id: '1', name: known.name, category: known.category }] }
    const ended = await draftMikvah(lead, w as never, mikvahs, {} as never, async (d) => filed.push(d as { name: string }))
    return { ended, names: filed.map((f) => f.name) }
  }
  it('is a place of its own, by its own name', async () => {
    expect(await draft({ category: 'shul', name: 'Beth Test' })).toEqual({ ended: 'drafted', names: ['Beth Test Mikvah'] })
  })
  it('a mikvah already waiting is still the same one', async () => {
    expect(await draft({ category: 'mikvah', name: 'Beth Test Mikvah' })).toEqual({ ended: 'listed', names: [] })
  })
})

describe('joinMikvahs', () => {
  const org = { name: 'Mikvah Test', address: '55 Oak Court, Memphis, TN 38117', website: null, url: 'https://mikvah.example/1' }
  it('a shul’s page giving the same address is its website, not another mikvah', () => {
    const got = joinMikvahs([org], [{ url: 'https://shul.example/mikvah', shul: 'Beth Test', text: 'The mikvah is at 55 Oak Court, Memphis', town: 'Memphis, TN' }])
    expect(got).toHaveLength(1)
    expect(got[0].website).toBe('https://shul.example/mikvah')
  })
  it('one only a shul’s page gives is one more', () => {
    const got = joinMikvahs([org], [{ url: 'https://shul.example/mikvah', shul: 'Beth Test', text: 'Our mikvah is located at 9 Elm Street. Call ahead.', town: 'Memphis, TN' }])
    expect(got.map((x) => x.address)).toEqual([org.address, '9 Elm Street, Memphis, TN'])
  })
})
