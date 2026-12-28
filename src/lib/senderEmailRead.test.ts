import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./newsletterRun', async () => ({ emailHash: (id: string) => `hash:${id}`, receiveNewsletter: vi.fn() }))
vi.mock('./communityStore', () => ({ readCommunity: vi.fn() }))
vi.mock('./latestEmail', () => ({ latestEmailFrom: vi.fn() }))
vi.mock('./receivedEmail', () => ({ receivedEmailById: vi.fn(), receivingClient: vi.fn() }))

const { readMissedEmail } = await import('./senderEmailRead')

// The nightly run's look for an email the guide was never handed (Dec 28:
// Resend's webhook was off for two weeks), or whose read failed after
// Resend had been answered.
const email = { from: 'Elm Street Shul <office@elmstreetshul.example>', subject: 'This week', date: '2026-12-24T15:00:00Z', messageId: '<new@elm>', text: 'Mincha 4:15' }
const watch = { communityId: 'springfield', url: 'mailto:office@elmstreetshul.example', pageHash: 'hash:<old@elm>', pageChangedAt: '2026-12-10T15:00:00Z' }
const community = { slug: 'springfield', name: 'Springfield', timezone: 'America/New_York' }
const deps = () => ({
  latest: vi.fn().mockResolvedValue({ state: 'found', account: 'springfield@in.example.org', email, on: 'Dec 24' }),
  receive: vi.fn().mockResolvedValue({ status: 'read', filed: 2 }),
  community: vi.fn().mockResolvedValue(community),
})

beforeEach(() => vi.stubEnv('OPENAI_API_KEY', 'k'))
afterEach(() => vi.unstubAllEnvs())

describe('readMissedEmail', () => {
  it('reads the sender’s latest email when it isn’t the one last read', async () => {
    const d = deps()
    expect(await readMissedEmail(watch, d as never)).toEqual({ status: 'read', filed: 2 })
    expect(d.latest).toHaveBeenCalledWith('springfield', 'office@elmstreetshul.example')
    expect(d.receive).toHaveBeenCalledWith('springfield', email, { apiKey: 'k', communityName: 'Springfield', where: community })
  })

  it('reads nothing when the latest is the one it has', async () => {
    const d = deps()
    expect(await readMissedEmail({ ...watch, pageHash: 'hash:<new@elm>' }, d as never)).toBeNull()
    expect(d.receive).not.toHaveBeenCalled()
  })

  it('never goes back to an older email than the last one read', async () => {
    const d = deps()
    expect(await readMissedEmail({ ...watch, pageChangedAt: '2026-12-25T00:00:00Z' }, d as never)).toBeNull()
    expect(d.receive).not.toHaveBeenCalled()
  })

  it('reads nothing when none has come, the mail service didn’t answer, or there’s no AI key', async () => {
    for (const state of ['no-email', 'no-answer']) {
      const d = deps()
      d.latest.mockResolvedValue({ state, account: null })
      expect(await readMissedEmail(watch, d as never)).toBeNull()
      expect(d.receive).not.toHaveBeenCalled()
    }
    vi.stubEnv('OPENAI_API_KEY', '')
    const d = deps()
    expect(await readMissedEmail(watch, d as never)).toBeNull()
    expect(d.latest).not.toHaveBeenCalled()
  })
})
