import { beforeEach, describe, expect, it, vi } from 'vitest'

// The Events job page's sources (boards V2d–V2f, Dec 6): listed, looked at
// before they're added, added under their page's name, and renamed.
const m = vi.hoisted(() => ({
  getAdminUserForCommunity: vi.fn(),
  resolveCommunity: vi.fn(),
  listWatches: vi.fn(),
  addWatch: vi.fn(),
  getWatch: vi.fn(),
  updateWatch: vi.fn(),
  runAndRecord: vi.fn(),
  previewEventsSource: vi.fn(),
  listResourcesForAdmin: vi.fn(),
  readSenderEmail: vi.fn(),
}))
vi.mock('@/lib/adminAuth', () => ({ getAdminUserForCommunity: m.getAdminUserForCommunity }))
vi.mock('@/lib/communityStore', () => ({
  communitySlugFromRequest: (r: Request) => new URL(r.url).searchParams.get('community'),
  resolveCommunity: m.resolveCommunity,
}))
vi.mock('@/lib/watchStore', () => ({ listWatches: m.listWatches, addWatch: m.addWatch, getWatch: m.getWatch, updateWatch: m.updateWatch }))
vi.mock('@/lib/watchRunner', () => ({ runAndRecord: m.runAndRecord }))
vi.mock('@/lib/eventsRun', () => ({ previewEventsSource: m.previewEventsSource }))
vi.mock('@/lib/resourceStore', () => ({ listResourcesForAdmin: m.listResourcesForAdmin }))
vi.mock('@/lib/senderEmailRead', () => ({ readSenderEmail: m.readSenderEmail }))
vi.mock('@/lib/rateLimit', () => ({ enforceRateLimit: async () => null }))

const route = await import('./route')
const url = 'http://x/api/admin/watches/events?community=riverton'
const post = (body: unknown) => route.POST(new Request(url, { method: 'POST', body: JSON.stringify(body) }))
const ID = '11111111-1111-4111-8111-111111111111'
const source = { id: ID, communityId: 'riverton', kind: 'website', url: 'https://bzbi.org/events', label: 'BZBI', createdBy: 'events source', active: true, lastRunAt: null, lastError: null, lastCheck: null }

beforeEach(() => {
  vi.resetAllMocks()
  m.resolveCommunity.mockResolvedValue({ slug: 'riverton' })
  m.getAdminUserForCommunity.mockResolvedValue({ email: 'me@x.co' })
  m.runAndRecord.mockImplementation(async (w) => ({ watch: { ...w, lastCheck: { from: 'calendar' } } }))
})

describe('/api/admin/watches/events', () => {
  it('is for this community’s admins alone', async () => {
    m.getAdminUserForCommunity.mockResolvedValue(null)
    expect((await route.GET(new Request(url))).status).toBe(401)
    expect((await post({ action: 'add', url: 'bzbi.org/events' })).status).toBe(401)
    expect(m.addWatch).not.toHaveBeenCalled()
  })

  it('lists the events sources only, each with what it read', async () => {
    m.listWatches.mockResolvedValue({ watches: [{ ...source, lastCheck: { from: 'page' } }, { ...source, id: 'x', createdBy: 'me@x.co' }], available: true })
    const body = await (await route.GET(new Request(url))).json()
    expect(body.sources).toEqual([expect.objectContaining({ id: ID, label: 'BZBI', read: 'events page' })])
  })

  it('a preview files nothing', async () => {
    m.previewEventsSource.mockResolvedValue({ ok: true, title: 'BZBI', kind: 'calendar', found: 4 })
    expect(await (await post({ action: 'preview', url: 'bzbi.org/events' })).json()).toMatchObject({ ok: true, title: 'BZBI', found: 4 })
    expect(m.addWatch).not.toHaveBeenCalled()
    m.previewEventsSource.mockResolvedValue({ ok: false, error: 'Couldn’t open this page' })
    expect(await (await post({ action: 'preview', url: 'bzbi.org/events' })).json()).toEqual({ ok: false, errors: ['Couldn’t open this page'] })
  })

  it('adds a source as the watch’s own, named by its page, and reads it once', async () => {
    m.previewEventsSource.mockResolvedValue({ ok: true, title: 'Beth Zion', kind: 'calendar', found: 4 })
    m.addWatch.mockImplementation(async (_c, w) => ({ ...source, ...w, id: ID }))
    const body = await (await post({ action: 'add', url: 'bzbi.org/events' })).json()
    expect(m.addWatch).toHaveBeenCalledWith('riverton', { kind: 'website', url: 'https://bzbi.org/events', resourceId: null, label: 'Beth Zion', createdBy: 'events source' })
    expect(m.runAndRecord).toHaveBeenCalledOnce()
    expect(body.source).toMatchObject({ label: 'Beth Zion', read: 'calendar' })
  })

  it('renames an events source, and no other watch', async () => {
    m.getWatch.mockResolvedValue(source)
    expect(await (await post({ action: 'rename', id: ID, label: ' Beth Zion ' })).json()).toMatchObject({ ok: true, source: { label: 'Beth Zion' } })
    expect(m.updateWatch).toHaveBeenCalledWith('riverton', ID, { label: 'Beth Zion' })
    m.getWatch.mockResolvedValue({ ...source, createdBy: 'me@x.co' })
    expect((await post({ action: 'rename', id: ID, label: 'X' })).status).toBe(404)
  })

  describe('its newsletters (board N6d)', () => {
    const W = (id: string, createdBy: string, more: object = {}) => ({ ...source, id, url: `mailto:${id}@x.org`, label: `Sender ${id}`, createdBy, resourceId: null, pageChangedAt: '2026-12-07T15:00:00Z', ...more })
    const shul = W('mekor', 'shul newsletters', { resourceId: 'r1' })

    it('lists each newsletter read for events by name: a place’s by its place, the rest by sender', async () => {
      m.listResourcesForAdmin.mockResolvedValue([{ id: 'r1', name: 'Mekor Habracha' }])
      m.listWatches.mockResolvedValue({
        available: true,
        watches: [
          source,
          shul,
          W('fed', 'shul newsletters: events only'),
          W('off', 'shul newsletters: no events', { resourceId: 'r1' }),
          W('waiting', 'shul newsletters', { active: false }),
          W('ignored', 'shul newsletters: not a shul'),
          W('paused', 'shul newsletters', { resourceId: 'r1', active: false }),
        ],
      })
      const body = await (await route.GET(new Request(url))).json()
      expect(body.sources).toHaveLength(1)
      expect(body.newsletters).toEqual([
        { id: 'mekor', label: 'Mekor Habracha newsletter', address: 'mekor@x.org', readAt: '2026-12-07T15:00:00Z', eventsOnly: false },
        { id: 'fed', label: 'Sender fed', address: 'fed@x.org', readAt: '2026-12-07T15:00:00Z', eventsOnly: true },
      ])
    })

    it('an address we have from a place’s newsletter is read for events again, its place kept', async () => {
      m.listWatches.mockResolvedValue({ available: true, watches: [{ ...shul, createdBy: 'shul newsletters: no events' }] })
      expect(await (await post({ action: 'add-email', address: 'Mekor@X.org' })).json()).toEqual({ ok: true, eventsOn: 'mekor' })
      expect(m.updateWatch).toHaveBeenCalledWith('riverton', 'mekor', { createdBy: 'shul newsletters' })
      expect(m.addWatch).not.toHaveBeenCalled()
      m.listWatches.mockResolvedValue({ available: true, watches: [shul] })
      expect((await post({ action: 'add-email', address: 'mekor@x.org' })).status).toBe(409)
    })

    it('a new address becomes an events-only newsletter; a waiting sender is read at once', async () => {
      m.listWatches.mockResolvedValue({ available: true, watches: [W('waiting', 'shul newsletters', { active: false })] })
      m.addWatch.mockImplementation(async (_c, w) => ({ ...source, ...w, id: 'new' }))
      expect(await (await post({ action: 'add-email', address: 'weekly@fed.org' })).json()).toEqual({ ok: true, eventsOnly: 'new' })
      expect(m.addWatch).toHaveBeenCalledWith('riverton', { kind: 'website', url: 'mailto:weekly@fed.org', resourceId: null, label: 'weekly@fed.org', createdBy: 'shul newsletters: events only' })
      expect(await (await post({ action: 'add-email', address: 'waiting@x.org' })).json()).toEqual({ ok: true, eventsOnly: 'waiting' })
      expect(m.updateWatch).toHaveBeenCalledWith('riverton', 'waiting', { createdBy: 'shul newsletters: events only', resourceId: null, active: true })
      expect(m.readSenderEmail).toHaveBeenCalledOnce()
      expect((await post({ action: 'add-email', address: 'not an address' })).status).toBe(400)
    })
  })
})
