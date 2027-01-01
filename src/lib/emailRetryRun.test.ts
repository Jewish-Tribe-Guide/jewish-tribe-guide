import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { NEWSLETTER_WATCH_CREATOR } from './newsletter'
import type { UnreadEmail } from './unreadEmail'

// The hourly retry of emails that came and weren't read (Jan 1).
const m = vi.hoisted(() => ({ watches: vi.fn(), byId: vi.fn(), receive: vi.fn(), save: vi.fn(), report: vi.fn() }))
vi.mock('@/lib/watchStore', () => ({ listAllWatches: m.watches }))
vi.mock('@/lib/receivedEmail', () => ({ receivingClient: () => ({}), receivedEmailById: m.byId }))
vi.mock('@/lib/newsletterRun', () => ({ receiveNewsletter: m.receive, saveUnread: m.save }))
vi.mock('@/lib/communityStore', () => ({ resolveCommunity: async () => ({ name: 'Philadelphia' }) }))
vi.mock('@/lib/serverError', () => ({ reportServerError: m.report }))

const { retryUnreadEmails } = await import('./emailRetryRun')

const NOW = Date.parse('2027-01-01T01:20:00Z')
const unread = (id: string, over: Partial<UnreadEmail> = {}): UnreadEmail => ({ messageId: id, receivedId: `em_${id}`, subject: id, at: '2027-01-01T00:00:00Z', tries: 1, triedAt: '2027-01-01T00:00:00Z', error: null, ...over })
const watch = (id: string, unreadEmails: UnreadEmail[], over = {}) => ({ id, communityId: 'philly', url: `mailto:${id}@shul.org`, active: true, createdBy: NEWSLETTER_WATCH_CREATOR, lastCheck: { unreadEmails }, ...over })
const given = (...watches: unknown[]) => m.watches.mockResolvedValue({ available: true, watches })

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('OPENAI_API_KEY', 'k')
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  onTestFinished(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })
  m.byId.mockImplementation(async (_r: unknown, id: string) => ({ messageId: id.slice(3), subject: id, date: null }))
  m.receive.mockResolvedValue({ status: 'read', filed: 1 })
})

describe('retryUnreadEmails', () => {
  it('reads again one cut off and one that failed, telling the admins', async () => {
    given(watch('mekor', [unread('a')]), watch('shtiebel', [unread('b', { triedAt: '2027-01-01T01:15:00Z', error: 'Message reader: 500' })]))
    expect(await retryUnreadEmails(NOW)).toEqual({ read: 2, failed: 0, left: 0 })
    expect(m.receive.mock.calls.map((c) => c[1].messageId)).toEqual(['a', 'b'])
    expect(m.receive.mock.calls[0][2]).toMatchObject({ tellAdmins: true })
  })

  it('leaves one being read now, out of tries, part filed, or of a paused sender', async () => {
    given(watch('a', [unread('now', { triedAt: '2027-01-01T01:18:00Z' }), unread('tried', { tries: 4 }), unread('filing', { filing: true })]), watch('b', [unread('paused')], { active: false }))
    expect(await retryUnreadEmails(NOW)).toEqual({ read: 0, failed: 0, left: 0 })
    expect(m.receive).not.toHaveBeenCalled()
  })

  it('starts no other after a slow one: the next hour has it', async () => {
    given(watch('a', [unread('a')]), watch('b', [unread('b')]))
    m.receive.mockImplementation(async () => (vi.setSystemTime(NOW + 60_000), { status: 'read', filed: 0 }))
    expect(await retryUnreadEmails(NOW)).toEqual({ read: 1, failed: 0, left: 1 })
  })

  it('goes on to the next when one fails again', async () => {
    given(watch('a', [unread('a')]), watch('b', [unread('b')]))
    m.receive.mockRejectedValueOnce(new Error('x'))
    expect(await retryUnreadEmails(NOW)).toEqual({ read: 1, failed: 1, left: 0 })
    expect(m.report).toHaveBeenCalledOnce()
  })

  it('counts a try when Resend doesn’t give the email back', async () => {
    const list = [unread('a')]
    given(watch('a', list))
    m.byId.mockResolvedValue(null)
    expect(await retryUnreadEmails(NOW)).toEqual({ read: 0, failed: 1, left: 0 })
    expect(m.save.mock.calls[0][2](list)).toMatchObject([{ messageId: 'a', receivedId: 'em_a', tries: 2, error: 'Resend didn’t give it back' }])
  })
})
