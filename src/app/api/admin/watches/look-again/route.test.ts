import { beforeEach, describe, expect, it, vi } from 'vitest'

// Nov 23: it read all seven jobs' runs, which Sentry flagged as an N+1
// (seven job_run reads a load), then Look again's only. Nov 29: the page
// shows no runs at all, so it reads none.
const m = vi.hoisted(() => ({ getAdminUserForCommunity: vi.fn(), listJobRuns: vi.fn(), loadLookAgain: vi.fn(), saveSignedUp: vi.fn(), saveStopped: vi.fn(), answerFound: vi.fn() }))
vi.mock('@/lib/adminAuth', () => ({ getAdminUserForCommunity: m.getAdminUserForCommunity }))
vi.mock('@/lib/communityStore', () => ({ communitySlugFromRequest: () => 'philly', resolveCommunity: async () => ({ slug: 'philly' }) }))
vi.mock('@/lib/jobRunStore', () => ({ listJobRuns: m.listJobRuns }))
vi.mock('@/lib/lookAgainRun', () => ({ loadLookAgain: m.loadLookAgain, tryLook: vi.fn() }))

vi.mock('@/lib/lookAgainStore', () => ({ saveSignedUp: m.saveSignedUp, saveStopped: m.saveStopped, answerFound: m.answerFound }))

const { GET, POST } = await import('./route')

beforeEach(() => {
  vi.clearAllMocks()
  m.getAdminUserForCommunity.mockResolvedValue({ email: 'me@x.co' })
  m.loadLookAgain.mockResolvedValue({ available: true, items: [] })
  m.listJobRuns.mockResolvedValue({ available: true, runs: { 'look-again': [{ id: 'r' }] } })
})

describe('GET /api/admin/watches/look-again', () => {
  it('reads no job runs', async () => {
    const body = await (await GET(new Request('http://x/api/admin/watches/look-again'))).json()
    expect(body).toMatchObject({ ok: true, available: true })
    expect(m.listJobRuns).not.toHaveBeenCalled()
    expect(body.runs).toBeUndefined()
  })
})

// A newsletter found on a place's website (page E, board 3, Jan 2).
describe('POST, a newsletter', () => {
  const found = { form: 'https://eepurl.com/x', at: '2027-01-01T09:00:00Z' }
  const post = (action: string) => POST(new Request('http://x/api/admin/watches/look-again', { method: 'POST', body: JSON.stringify({ action, kind: 'newsletter', id: 's1' }) }))
  beforeEach(() => m.loadLookAgain.mockResolvedValue({ available: true, items: [{ kind: 'newsletter', id: 's1', name: 'S', found }] }))
  it('signed up: the find is kept and marked, and it’s still tried for nothing else', async () => {
    expect((await post('use')).status).toBe(200)
    expect(m.saveSignedUp).toHaveBeenCalledWith('philly', 's1', found, expect.any(String))
    expect(m.saveStopped).not.toHaveBeenCalled()
  })
  it('not this one: never looked for again', async () => {
    expect((await post('not')).status).toBe(200)
    expect(m.answerFound).toHaveBeenCalledWith('philly', 'newsletter', 's1', found.form)
    expect(m.saveStopped).toHaveBeenCalledWith('philly', 'newsletter', 's1', expect.any(String))
    expect(m.saveSignedUp).not.toHaveBeenCalled()
  })
})
