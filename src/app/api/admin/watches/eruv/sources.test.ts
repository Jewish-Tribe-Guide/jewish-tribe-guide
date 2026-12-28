import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  getAdminUserForCommunity: vi.fn(),
  listEruvimForAdmin: vi.fn(),
  findEruvStatusPages: vi.fn(),
  updateEruv: vi.fn(),
  saveStatusRead: vi.fn(),
  saveLineRead: vi.fn(),
  readEruvMap: vi.fn(),
  saveEmailRead: vi.fn(),
  previewEruv: vi.fn(),
  addWatch: vi.fn(),
  getWatchByUrl: vi.fn(),
  updateWatch: vi.fn(),
}))
vi.mock('@/lib/eruvSiteRead', () => ({ previewEruv: m.previewEruv }))
vi.mock('@/lib/rateLimit', () => ({ enforceRateLimit: async () => null }))
vi.mock('@/lib/adminAuth', () => ({ getAdminUserForCommunity: m.getAdminUserForCommunity }))
vi.mock('@/lib/communityStore', () => ({ communitySlugFromRequest: () => 'philly', resolveCommunity: async () => ({ slug: 'philly', timezone: 'America/New_York' }) }))
vi.mock('@/lib/eruvFind', () => ({ findEruvStatusPages: m.findEruvStatusPages }))
vi.mock('@/lib/eruvLines', () => ({ readEruvMap: m.readEruvMap }))
vi.mock('@/lib/watchStore', () => ({ listWatches: vi.fn(), addWatch: m.addWatch, getWatchByUrl: m.getWatchByUrl, updateWatch: m.updateWatch }))
vi.mock('@/lib/watchRunner', () => ({ runAndRecord: vi.fn() }))
vi.mock('@/lib/categoryStore', () => ({ listCategoriesUncached: vi.fn() }))
vi.mock('@/lib/watchFindingStore', () => ({ jobFindings: vi.fn() }))
vi.mock('@/lib/eruvStore', () => ({
  listEruvimForAdmin: m.listEruvimForAdmin,
  updateEruv: m.updateEruv,
  saveStatusRead: m.saveStatusRead,
  saveLineMissing: vi.fn(),
  saveLineRead: m.saveLineRead,
  saveEmailRead: m.saveEmailRead,
}))

const { POST } = await import('./route')
const req = (body: unknown) => new Request('http://x/api/admin/watches/eruv', { method: 'POST', body: JSON.stringify(body) })
const eruv = (over: Record<string, unknown>) => ({ id: 'center-city', name: 'Center City', website: 'https://centercityeruv.com/', statusUrl: null, lineUrl: null, ...over })

beforeEach(() => {
  vi.clearAllMocks()
  m.getAdminUserForCommunity.mockResolvedValue({ email: 'me@x.co' })
  m.listEruvimForAdmin.mockResolvedValue({ eruvim: [eruv({})], available: true })
})

describe("POST /api/admin/watches/eruv { action: 'find' }", () => {
  it('refuses anyone who isn’t this community’s admin', async () => {
    m.getAdminUserForCommunity.mockResolvedValue(null)
    expect((await POST(req({ action: 'find', id: 'center-city' }))).status).toBe(401)
    expect(m.findEruvStatusPages).not.toHaveBeenCalled()
  })

  it('offers the pages its website has, and saves nothing', async () => {
    const page = { url: 'https://centercityeruv.com/', link: null, status: 'up', words: 'The eruv is currently up.' }
    m.findEruvStatusPages.mockResolvedValue({ found: [page] })
    const body = await (await POST(req({ action: 'find', id: 'center-city' }))).json()
    expect(m.findEruvStatusPages).toHaveBeenCalledWith('https://centercityeruv.com/')
    expect(body).toEqual({ ok: true, found: [page], error: null })
    expect(m.updateEruv).not.toHaveBeenCalled()
    expect(m.saveStatusRead).not.toHaveBeenCalled()
  })

  it('says why its website didn’t open', async () => {
    m.findEruvStatusPages.mockResolvedValue({ error: 'it says the page isn’t there (404)' })
    const body = await (await POST(req({ action: 'find', id: 'center-city' }))).json()
    expect(body).toEqual({ ok: true, found: [], error: 'Its website, https://centercityeruv.com/, wouldn’t open: it says the page isn’t there (404)' })
  })

  it('an eruv with no website is told to give its page', async () => {
    m.listEruvimForAdmin.mockResolvedValue({ eruvim: [eruv({ website: null })], available: true })
    const res = await POST(req({ action: 'find', id: 'center-city' }))
    expect(res.status).toBe(400)
    expect((await res.json()).errors).toEqual(['It has no website in the guide. Give its status page instead.'])
  })
})

describe("POST /api/admin/watches/eruv { action: 'preview' }", () => {
  const read = { status: null, maps: [], site: null }
  beforeEach(() => m.previewEruv.mockResolvedValue(read))

  it('refuses anyone who isn’t this community’s admin', async () => {
    m.getAdminUserForCommunity.mockResolvedValue(null)
    expect((await POST(req({ action: 'preview', status: 'https://e.org/status' }))).status).toBe(401)
    expect(m.previewEruv).not.toHaveBeenCalled()
  })

  it('reads links with no place to look up, and saves nothing', async () => {
    const body = await (await POST(req({ action: 'preview', status: 'https://e.org/status', maps: ['https://e.org/a.kml'], website: 'https://e.org/', find: ['map', 'phone'] }))).json()
    expect(m.previewEruv).toHaveBeenCalledWith({ status: 'https://e.org/status', maps: ['https://e.org/a.kml'], website: 'https://e.org/', find: ['map', 'phone'] }, { render: expect.any(Function) })
    expect(body).toEqual({ ok: true, ...read })
    expect(m.listEruvimForAdmin).not.toHaveBeenCalled()
    expect(m.updateEruv).not.toHaveBeenCalled()
  })

  it('keeps only web links, two maps at most, and the things it can look for', async () => {
    await POST(req({ action: 'preview', status: 'file:///etc/passwd', maps: ['https://a.org/1', 'javascript:x', 'https://a.org/2', 'https://a.org/3'], website: 'https://e.org/', find: ['map', 'secrets'] }))
    expect(m.previewEruv).toHaveBeenCalledWith({ status: undefined, maps: ['https://a.org/1', 'https://a.org/2'], website: 'https://e.org/', find: ['map'] }, { render: expect.any(Function) })
  })

  it('refuses when there’s nothing to read', async () => {
    const res = await POST(req({ action: 'preview', website: 'https://e.org/' }))
    expect(res.status).toBe(400)
    expect(m.previewEruv).not.toHaveBeenCalled()
  })
})

describe("POST /api/admin/watches/eruv { action: 'save' }", () => {
  const edit = (lineUrl: string) => ({ action: 'save', id: 'center-city', edit: { name: 'Center City', lineUrl } })
  const save = { ok: true, file: { lines: [] }, at: '2026-10-22T12:00:00Z' }
  beforeEach(() => {
    m.readEruvMap.mockReset()
    m.saveLineRead.mockReset()
    m.readEruvMap.mockResolvedValue({ map: null, save, missing: [] })
  })

  it('a new map address is read at once: nothing else reads it till night', async () => {
    m.listEruvimForAdmin.mockResolvedValue({ eruvim: [eruv({ lineUrl: 'https://centercityeruv.com/old.geojson' })], available: true })
    expect((await POST(req(edit('https://centercityeruv.com/new.geojson')))).status).toBe(200)
    expect(m.readEruvMap).toHaveBeenCalledTimes(1)
    expect(m.saveLineRead).toHaveBeenCalledWith('philly', 'center-city', save)
  })

  // Dec 24: a sender at the place's own website links itself; one an admin
  // took off must not. Its sender is kept, waiting and marked.
  it('a status email taken off keeps its sender marked, so it never links itself again', async () => {
    m.addWatch.mockReset()
    m.updateWatch.mockReset()
    m.addWatch.mockResolvedValue({ id: 'w-kept', lastCheck: null })
    m.listEruvimForAdmin.mockResolvedValue({ eruvim: [eruv({ statusEmail: 'status@rivertoneruv.example' })], available: true })
    expect((await POST(req({ action: 'save', id: 'center-city', edit: { statusUrl: '', statusEmail: '' } }))).status).toBe(200)
    expect(m.addWatch).toHaveBeenCalledWith('philly', expect.objectContaining({ url: 'mailto:status@rivertoneruv.example', resourceId: null, active: false }))
    expect(m.updateWatch).toHaveBeenCalledWith('philly', 'w-kept', { lastCheck: expect.objectContaining({ answered: true }) })
    // Linking one (none before), or saving the same one, marks nothing.
    m.updateWatch.mockReset()
    await POST(req({ action: 'save', id: 'center-city', edit: { statusEmail: 'status@rivertoneruv.example' } }))
    m.listEruvimForAdmin.mockResolvedValue({ eruvim: [eruv({})], available: true })
    await POST(req({ action: 'save', id: 'center-city', edit: { statusEmail: 'status@rivertoneruv.example' } }))
    expect(m.updateWatch).not.toHaveBeenCalled()
  })

  it('the same address isn’t read again', async () => {
    m.listEruvimForAdmin.mockResolvedValue({ eruvim: [eruv({ lineUrl: 'https://centercityeruv.com/old.geojson' })], available: true })
    expect((await POST(req(edit('https://centercityeruv.com/old.geojson')))).status).toBe(200)
    expect(m.readEruvMap).not.toHaveBeenCalled()
  })
})

describe("POST /api/admin/watches/eruv { action: 'check' }", () => {
  it('Read them now dates its map’s read even when the map is the same', async () => {
    m.listEruvimForAdmin.mockResolvedValue({ eruvim: [eruv({ lineUrl: 'https://centercityeruv.com/map-data.geojson' })], available: true })
    m.readEruvMap.mockResolvedValue({ map: null, save: { ok: true, file: null, at: '2026-10-22T12:00:00Z' }, missing: [] })
    expect((await POST(req({ action: 'check', id: 'center-city' }))).status).toBe(200)
    expect(m.saveLineRead).toHaveBeenCalledWith('philly', 'center-city', { ok: true, file: null, at: expect.any(String) })
  })

  // Oct 23: Northeast's email was kept as unclear by a reader since fixed.
  // Check now reads a waiting email again, as the reader reads today.
  it('reads a waiting email again: read now, it goes live and is put away', async () => {
    const kept = { messageId: 'g1', subject: '[JCOR] Fw: Fwd: Parshas Lech Lecha 5787 - Eruv is UP', sentAt: '2026-10-23T17:56:17.000Z', text: 'Parshas Lech Lecha 5787 - Eruv is UP. Don’t assume the Eruv is down if you don’t get an email message.', words: 'Eruv is UP.' }
    m.listEruvimForAdmin.mockResolvedValue({ eruvim: [eruv({ id: 'northeast', statusEmail: 'jcor-ne-philadelphia@groups.io', statusEmailKept: kept })], available: true })
    await POST(req({ action: 'check', id: 'northeast' }))
    expect(m.saveEmailRead).toHaveBeenCalledWith('philly', 'northeast', { ok: true, status: 'up', words: 'Eruv is UP.', postedOn: '2026-10-23', at: kept.sentAt }, null)
  })

  it('a waiting email it still can’t read stays waiting', async () => {
    const kept = { messageId: 'g2', subject: 'Eruv dinner', sentAt: '2026-10-23T17:56:17.000Z', text: 'Eruv dinner. Join us Sunday.', words: null }
    m.listEruvimForAdmin.mockResolvedValue({ eruvim: [eruv({ id: 'northeast', statusEmailKept: kept })], available: true })
    await POST(req({ action: 'check', id: 'northeast' }))
    expect(m.saveEmailRead).not.toHaveBeenCalled()
  })

  it('saves a failed read as it is', async () => {
    m.listEruvimForAdmin.mockResolvedValue({ eruvim: [eruv({ lineUrl: 'https://centercityeruv.com/map-data.geojson' })], available: true })
    const save = { ok: false, error: 'The map answered 404', at: '2026-10-22T12:00:00Z' }
    m.readEruvMap.mockResolvedValue({ map: null, save, missing: null })
    await POST(req({ action: 'check', id: 'center-city' }))
    expect(m.saveLineRead).toHaveBeenCalledWith('philly', 'center-city', save)
  })
})
