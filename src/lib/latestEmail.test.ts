import { afterEach, describe, expect, it, vi } from 'vitest'
import { latestEmailFrom, sentOn } from './latestEmail'

const m = vi.hoisted(() => ({ latest: vi.fn() }))
vi.mock('./receivedEmail', () => ({ receivingClient: () => ({}), latestReceivedFrom: m.latest }))

afterEach(() => {
  vi.unstubAllEnvs()
  m.latest.mockReset()
})

it('sentOn says the day', () => {
  expect(sentOn('2026-10-30T14:00:00.000Z')).toBe('Oct 30')
})

// Tracker 100 (Nov 28): Read now looks in what the site's own address
// received. Nov 29: only there, since the guide's Gmail and its script went.
describe('latestEmailFrom', () => {
  const email = { messageId: '<a>', from: 'admin@mekor.org', list: null, subject: 's', date: '2026-11-27T10:00:00.000Z', text: 't', attachment: null, auth: null }

  it('finds it in the received mail, and signs up with the site’s address', async () => {
    vi.stubEnv('INBOUND_EMAIL_DOMAIN', 'guide.example')
    m.latest.mockResolvedValue(email)
    expect(await latestEmailFrom('philly', 'admin@mekor.org')).toEqual({ state: 'found', account: 'philly@guide.example', email, on: 'Nov 27' })
  })

  it('none yet, still naming the site’s address to sign up with', async () => {
    vi.stubEnv('INBOUND_EMAIL_DOMAIN', 'guide.example')
    m.latest.mockResolvedValue(null)
    expect(await latestEmailFrom('philly', 'admin@mekor.org')).toEqual({ state: 'no-email', account: 'philly@guide.example' })
  })

  it('the receiving service not answering is said, not read as no email', async () => {
    vi.stubEnv('INBOUND_EMAIL_DOMAIN', 'guide.example')
    m.latest.mockResolvedValue('failed')
    expect(await latestEmailFrom('philly', 'admin@mekor.org')).toEqual({ state: 'no-answer' })
  })

  it('with no address of its own, nothing is asked and there’s no Gmail to fall back on', async () => {
    vi.stubEnv('INBOUND_EMAIL_DOMAIN', '')
    expect(await latestEmailFrom('philly', 'admin@mekor.org')).toEqual({ state: 'no-email', account: null })
    expect(m.latest).not.toHaveBeenCalled()
  })
})
