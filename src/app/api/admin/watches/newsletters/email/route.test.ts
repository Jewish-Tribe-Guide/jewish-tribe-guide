import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Watch } from '@/lib/watches'
import { NEWSLETTER_WATCH_CREATOR } from '@/lib/newsletter'

const m = vi.hoisted(() => ({
  getAdminUserForCommunity: vi.fn(),
  resolveCommunity: vi.fn(),
  getWatch: vi.fn(),
  senderLatestEmail: vi.fn(),
}))
vi.mock('@/lib/adminAuth', () => ({ getAdminUserForCommunity: m.getAdminUserForCommunity }))
vi.mock('@/lib/communityStore', () => ({
  communitySlugFromRequest: (r: Request) => new URL(r.url).searchParams.get('community'),
  resolveCommunity: m.resolveCommunity,
}))
vi.mock('@/lib/watchStore', () => ({ getWatch: m.getWatch }))
vi.mock('@/lib/senderEmailRead', () => ({ senderLatestEmail: m.senderLatestEmail }))

const { GET } = await import('./route')
const WATCH = '7d1f3c2a-9b8e-4c6d-a5f4-3e2d1c0b9a87'
const req = (watch: string) => new Request(`http://x/api/admin/watches/newsletters/email?community=philly&watch=${watch}`)
const sender = { id: WATCH, url: 'mailto:office@mekor.org', resourceId: null, createdBy: NEWSLETTER_WATCH_CREATOR } as Watch

beforeEach(() => {
  vi.clearAllMocks()
  m.resolveCommunity.mockResolvedValue({ slug: 'philly' })
  m.getAdminUserForCommunity.mockResolvedValue({ email: 'me@x.co' })
  m.getWatch.mockResolvedValue(sender)
  m.senderLatestEmail.mockResolvedValue({ messageId: 'x', from: 'Office <office@mekor.org>', subject: 'Shabbos', date: '2026-12-07T10:00:00.000Z', text: 'Kiddush at noon', attachment: null })
})

// A new newsletter's To do card opens its email (board N1, Dec 7).
describe('/api/admin/watches/newsletters/email', () => {
  it('opens a sender’s latest email for its admin only', async () => {
    m.getAdminUserForCommunity.mockResolvedValue(null)
    expect((await GET(req(WATCH))).status).toBe(401)
    m.getAdminUserForCommunity.mockResolvedValue({ email: 'me@x.co' })
    expect(await (await GET(req(WATCH))).json()).toEqual({
      ok: true,
      email: { subject: 'Shabbos', from: 'Office <office@mekor.org>', date: '2026-12-07T10:00:00.000Z', text: 'Kiddush at noon' },
    })
  })

  it('opens only a newsletter’s', async () => {
    expect((await GET(req('nope'))).status).toBe(400)
    m.getWatch.mockResolvedValue({ ...sender, url: 'https://mekor.org/', createdBy: 'me@x.co' })
    expect((await GET(req(WATCH))).status).toBe(404)
    expect(m.senderLatestEmail).not.toHaveBeenCalled()
  })

  it('says so when the email has gone', async () => {
    m.senderLatestEmail.mockResolvedValue(null)
    expect(await (await GET(req(WATCH))).json()).toEqual({ ok: true, email: null })
  })
})
