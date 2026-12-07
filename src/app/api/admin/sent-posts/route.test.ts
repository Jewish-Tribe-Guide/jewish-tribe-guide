import { beforeEach, describe, expect, it, vi } from 'vitest'

// Posts the AI's read couldn't file whole, for an admin (Nov 27); loading
// them is also the retry for a read that never finished.
const m = vi.hoisted(() => ({
  admin: vi.fn(),
  left: vi.fn(),
  unread: vi.fn(),
  done: vi.fn(),
  readAndFile: vi.fn(),
  doneEmail: vi.fn(),
  block: vi.fn(),
  afterCallbacks: [] as (() => unknown)[],
}))
vi.mock('next/server', () => ({ after: (fn: () => unknown) => m.afterCallbacks.push(fn) }))
vi.mock('@/lib/adminAuth', () => ({ getAdminUserForCommunity: m.admin }))
vi.mock('@/lib/communityStore', () => ({ communitySlugFromRequest: () => 'philly', resolveCommunity: async () => ({ slug: 'philly' }) }))
vi.mock('@/lib/serverError', () => ({ reportServerError: vi.fn() }))
vi.mock('@/lib/sentMessageStore', () => ({ listLeftForAdmin: m.left, listUnread: m.unread, markDone: m.done, blockSender: m.block }))
vi.mock('@/lib/messageFiling', () => ({ readAndFile: m.readAndFile, MAX_ATTEMPTS: 3 }))
vi.mock('@/lib/confirmationEmail', () => ({ sendPostDoneEmail: m.doneEmail }))

const { GET, POST } = await import('./route')
const ID = '00000000-aaaa-4aaa-8aaa-000000000001'
const req = (method: string, body?: unknown) => new Request('http://x/api/admin/sent-posts?community=philly', { method, body: body === undefined ? undefined : JSON.stringify(body) })

beforeEach(() => {
  vi.resetAllMocks()
  m.afterCallbacks.length = 0
  process.env.OPENAI_API_KEY = 'k'
  m.admin.mockResolvedValue({ email: 'me@x.co' })
  m.left.mockResolvedValue([{ id: ID, text: 'TJ has challah', photoUrls: [], left: ['Which place? Arch St or Market St: “TJ”'], createdAt: '2026-11-27T12:00:00Z', email: 'them@x.co', status: 'left', submissionIds: [] }])
  m.unread.mockResolvedValue([{ id: 'stuck', attempts: 1 }])
})

describe('/api/admin/sent-posts', () => {
  it('lists what was left, as sent, without the sender’s email; then tries stuck reads again', async () => {
    const body = await (await GET(req('GET'))).json()
    expect(body.posts).toEqual([{ id: ID, text: 'TJ has challah', photoUrls: [], left: ['Which place? Arch St or Market St: “TJ”'], createdAt: '2026-11-27T12:00:00Z', whatsapp: false }])
    expect(m.readAndFile).not.toHaveBeenCalled()
    await m.afterCallbacks[0]()
    expect(m.unread).toHaveBeenCalledWith('philly', 10 * 60 * 1000, 3)
    expect(m.readAndFile).toHaveBeenCalledWith({ slug: 'philly' }, { id: 'stuck', attempts: 1 }, { apiKey: 'k' })
  })

  it('marks one done', async () => {
    m.done.mockResolvedValue({ id: ID, community: 'philly', left: [], submissionIds: [], text: 'TJ has challah', email: null })
    expect(await (await POST(req('POST', { id: ID }))).json()).toEqual({ ok: true, done: true })
    expect(m.done).toHaveBeenCalledWith('philly', ID)
    expect(m.afterCallbacks).toHaveLength(0)
    expect((await POST(req('POST', { id: 'nope' }))).status).toBe(400)
    m.done.mockResolvedValue(null)
    expect(await (await POST(req('POST', { id: ID }))).json()).toEqual({ ok: true, done: false })
  })

  // Tracker 103: "Email me when it's on the site" on a post left for an
  // admin was kept, and Done emailed no one.
  it('emails the visitor who asked, once it’s done', async () => {
    const post = { id: ID, community: 'philly', text: 'TJ has challah', email: 'them@x.co', left: ['Which place?'], submissionIds: [] }
    m.done.mockResolvedValue(post)
    m.doneEmail.mockRejectedValue(new Error('Resend down'))
    expect(await (await POST(req('POST', { id: ID }))).json()).toEqual({ ok: true, done: true })
    expect(m.doneEmail).not.toHaveBeenCalled()
    await m.afterCallbacks[0]()
    expect(m.doneEmail).toHaveBeenCalledWith(post)
  })

  it('blocks a WhatsApp post’s number with Done, and nothing else’s', async () => {
    m.done.mockResolvedValueOnce({ id: ID, community: 'philly', left: [], submissionIds: [], text: 'buy now', email: null, source: 'whatsapp', sender: '12155550100' })
    expect(await (await POST(req('POST', { id: ID, block: true }))).json()).toEqual({ ok: true, done: true })
    expect(m.block).toHaveBeenCalledWith('philly', '12155550100')
    m.done.mockResolvedValueOnce({ id: ID, community: 'philly', left: [], submissionIds: [], text: 'x', email: null, source: 'box', sender: null })
    await POST(req('POST', { id: ID, block: true }))
    m.done.mockResolvedValueOnce({ id: ID, community: 'philly', left: [], submissionIds: [], text: 'x', email: null, source: 'whatsapp', sender: '12155550199' })
    await POST(req('POST', { id: ID }))
    expect(m.block).toHaveBeenCalledTimes(1)
  })

  // Tracker 115: what the AI read as feedback is on To do with Feedback,
  // not with the posts to sort by hand; its Done sends no "it's on the
  // site" email, as nothing was put on the site.
  it('leaves out what was read as feedback, and Done on one emails no one', async () => {
    m.left.mockResolvedValue([
      { id: ID, text: 'TJ has challah', photoUrls: [], left: ['Which place?'], createdAt: 'a', submissionIds: [] },
      { id: 'fb', text: 'Love the site', photoUrls: [], left: ['Not an update: thanks'], createdAt: 'b', submissionIds: [] },
    ])
    expect((await (await GET(req('GET'))).json()).posts.map((p: { id: string }) => p.id)).toEqual([ID])
    m.afterCallbacks.length = 0
    m.done.mockResolvedValue({ id: ID, community: 'philly', text: 'Love the site', email: 'them@x.co', left: ['Not an update: thanks'], submissionIds: [] })
    expect(await (await POST(req('POST', { id: ID }))).json()).toEqual({ ok: true, done: true })
    expect(m.afterCallbacks).toHaveLength(0)
  })

  it('is for admins only', async () => {
    m.admin.mockResolvedValue(null)
    expect((await GET(req('GET'))).status).toBe(401)
    expect((await POST(req('POST', { id: ID }))).status).toBe(401)
    expect(m.done).not.toHaveBeenCalled()
  })
})
