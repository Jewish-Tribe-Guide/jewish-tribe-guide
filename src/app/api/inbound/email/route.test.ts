import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The community's own address (tracker 100): Resend's signed webhook, the
// community from the address, then an eruv, a watched newsletter, or a
// person's email passed to the admins.
const m = vi.hoisted(() => ({
  verify: vi.fn(),
  keys: [] as string[],
  get: vi.fn(),
  listAttachments: vi.fn(),
  listCommunities: vi.fn(),
  receiveEruvEmail: vi.fn(),
  receiveNewsletter: vi.fn(),
  keepNewSender: vi.fn(),
  sendForwardedEmail: vi.fn(),
  reportServerError: vi.fn(),
  sendReports: vi.fn(),
  after: vi.fn(),
}))
vi.mock('next/server', () => ({ after: m.after }))
vi.mock('resend', () => ({
  Resend: class {
    constructor(key: string) {
      m.keys.push(key)
    }
    webhooks = { verify: m.verify }
    emails = { receiving: { get: m.get, attachments: { list: m.listAttachments } } }
  },
}))
vi.mock('@/lib/communityStore', () => ({ listCommunities: m.listCommunities }))
vi.mock('@/lib/eruvEmailRun', () => ({ receiveEruvEmail: m.receiveEruvEmail }))
vi.mock('@/lib/newsletterRun', () => ({ receiveNewsletter: m.receiveNewsletter, keepNewSender: m.keepNewSender }))
vi.mock('@/lib/email', () => ({ sendForwardedEmail: m.sendForwardedEmail }))
vi.mock('@/lib/serverError', () => ({ reportServerError: m.reportServerError, sendReports: m.sendReports }))

const { POST } = await import('./route')

const event = (over: Record<string, unknown> = {}) => ({
  type: 'email.received',
  created_at: '2026-11-27T15:00:00Z',
  data: { email_id: 'em_1', from: 'dana@gmail.com', to: ['philly@in.example.org'], cc: [], bcc: [], received_for: [], message_id: '<m1@gmail.com>', subject: 'Re: your listing', attachments: [], ...over },
})
const received = (over: Record<string, unknown> = {}) => ({
  object: 'email',
  id: 'em_1',
  to: ['philly@in.example.org'],
  from: 'dana@gmail.com',
  created_at: '2026-11-27T15:00:00Z',
  subject: 'Re: your listing',
  bcc: null,
  cc: null,
  reply_to: null,
  received_for: [],
  html: null,
  text: 'Thanks! One more thing: they close at 3 on Fridays.',
  headers: { From: 'Dana <dana@gmail.com>' },
  message_id: '<m1@gmail.com>',
  attachments: [],
  ...over,
})
const req = (headers: Record<string, string> = { 'svix-id': 'msg_1', 'svix-timestamp': '1', 'svix-signature': 'v1,x' }) =>
  new Request('http://x/api/inbound/email', { method: 'POST', headers, body: JSON.stringify(event()) })

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('RESEND_WEBHOOK_SECRET', 'whsec_test')
  vi.stubEnv('RESEND_API_KEY', 're_test')
  vi.stubEnv('INBOUND_EMAIL_DOMAIN', 'in.example.org')
  vi.stubEnv('OPENAI_API_KEY', 'k')
  m.verify.mockReturnValue(event())
  m.get.mockResolvedValue({ data: received(), error: null })
  m.listCommunities.mockResolvedValue([{ slug: 'philly', name: 'Philadelphia', timezone: 'America/New_York' }])
  m.receiveEruvEmail.mockResolvedValue(null)
  m.receiveNewsletter.mockResolvedValue({ status: 'unknown' })
  m.keepNewSender.mockResolvedValue({ status: 'waiting', watchId: 'w-new' })
  m.sendForwardedEmail.mockResolvedValue(undefined)
})
afterEach(() => vi.unstubAllEnvs())

describe('POST /api/inbound/email', () => {
  it('is closed until it’s set up', async () => {
    vi.stubEnv('RESEND_WEBHOOK_SECRET', '')
    expect((await POST(req())).status).toBe(503)
    vi.stubEnv('RESEND_WEBHOOK_SECRET', 'whsec_test')
    vi.stubEnv('INBOUND_EMAIL_DOMAIN', '')
    expect((await POST(req())).status).toBe(503)
    expect(m.verify).not.toHaveBeenCalled()
  })

  it('refuses what Resend didn’t sign, and checks the signature with its headers', async () => {
    m.verify.mockImplementation(() => {
      throw new Error('bad signature')
    })
    expect((await POST(req())).status).toBe(401)
    expect(m.verify).toHaveBeenCalledWith({ payload: JSON.stringify(event()), headers: { id: 'msg_1', timestamp: '1', signature: 'v1,x' }, webhookSecret: 'whsec_test' })
    expect(m.get).not.toHaveBeenCalled()
    expect(m.sendForwardedEmail).not.toHaveBeenCalled()
  })

  it('leaves mail to no community alone, and done with', async () => {
    m.verify.mockReturnValue(event({ to: ['sales@in.example.org'] }))
    const res = await POST(req())
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ status: 'no_community' })
    expect(m.get).not.toHaveBeenCalled()
  })

  it('reads an eruv’s email for its status, and nothing more', async () => {
    m.receiveEruvEmail.mockResolvedValue({ status: 'eruv', eruv: 'center-city', read: 'up' })
    const res = await POST(req())
    expect(await res.json()).toMatchObject({ status: 'eruv', read: 'up' })
    expect(m.receiveEruvEmail).toHaveBeenCalledWith('philly', expect.objectContaining({ from: 'Dana <dana@gmail.com>', messageId: '<m1@gmail.com>' }), { timezone: 'America/New_York' })
    expect(m.receiveNewsletter).not.toHaveBeenCalled()
    expect(m.sendForwardedEmail).not.toHaveBeenCalled()
  })

  it('reads a watched newsletter, with its PDF, and doesn’t forward it', async () => {
    m.get.mockResolvedValue({ data: received({ attachments: [{ id: 'at_1', filename: 'times.pdf', size: 1000, content_type: 'application/pdf', content_id: null, content_disposition: 'attachment' }] }), error: null })
    m.listAttachments.mockResolvedValue({ data: { data: [{ id: 'at_1', download_url: 'https://files.example/at_1' }] } })
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(new Uint8Array([37, 80, 68, 70])))
    m.receiveNewsletter.mockResolvedValue({ status: 'read', filed: 2 })
    try {
      const res = await POST(req())
      expect(await res.json()).toMatchObject({ status: 'read', filed: 2 })
      expect(m.receiveNewsletter).toHaveBeenCalledWith('philly', expect.objectContaining({ attachment: { mime: 'application/pdf', b64: 'JVBERg==' } }), expect.objectContaining({ apiKey: 'k', tellAdmins: true }))
      expect(m.sendForwardedEmail).not.toHaveBeenCalled()
    } finally {
      fetchMock.mockRestore()
    }
  })

  it('passes a person’s email to the admins, replying to them', async () => {
    const res = await POST(req())
    expect(await res.json()).toMatchObject({ status: 'forwarded' })
    expect(m.sendForwardedEmail).toHaveBeenCalledWith('philly', {
      emailId: 'em_1',
      from: 'Dana <dana@gmail.com>',
      to: 'philly@in.example.org',
      subject: 'Re: your listing',
      date: '2026-11-27T15:00:00Z',
      text: 'Thanks! One more thing: they close at 3 on Fridays.',
      attachments: [],
    })
  })

  it('forwards no auto-reply or bounce, and nothing from a sender an admin ignores', async () => {
    m.get.mockResolvedValue({ data: received({ headers: { From: 'Dana <dana@gmail.com>', 'Auto-Submitted': 'auto-replied' } }), error: null })
    expect(await (await POST(req())).json()).toMatchObject({ status: 'automatic' })
    m.get.mockResolvedValue({ data: received(), error: null })
    m.receiveNewsletter.mockResolvedValue({ status: 'ignored' })
    expect(await (await POST(req())).json()).toMatchObject({ status: 'ignored' })
    expect(m.sendForwardedEmail).not.toHaveBeenCalled()
  })

  // Dec 2, the user: what a watch gets isn't forwarded, even when it
  // changes nothing (a JCOR email that isn't about the eruv).
  it('forwards nothing a watch gets, even what changes nothing', async () => {
    const jcor = received({ from: 'jcor-ne-philadelphia@groups.io', headers: { From: 'JCOR <jcor-ne-philadelphia@groups.io>', 'List-Post': '<mailto:jcor-ne-philadelphia@groups.io>' }, subject: 'Chanukah party' })
    m.get.mockResolvedValue({ data: jcor, error: null })
    m.receiveEruvEmail.mockResolvedValue({ status: 'eruv', eruv: 'northeast', read: 'no_status' })
    expect(await (await POST(req())).json()).toMatchObject({ status: 'eruv', read: 'no_status' })
    m.receiveEruvEmail.mockResolvedValue(null)
    for (const result of [{ status: 'read', filed: 0 }, { status: 'already' }, { status: 'paused' }, { status: 'unlinked', watchId: 'w1' }]) {
      m.receiveNewsletter.mockResolvedValue(result)
      expect(await (await POST(req())).json()).toMatchObject(result)
    }
    expect(m.sendForwardedEmail).not.toHaveBeenCalled()
  })

  // Dec 2: the address is for watches and To do; a list no watch reads
  // isn't an admin's mail. Dec 7 (board N1): nor is it dropped: its sender
  // waits in To do, with this email to open.
  it('keeps a newsletter the guide doesn’t have for To do, and forwards it to no one', async () => {
    m.get.mockResolvedValue({ data: received({ from: 'news@shop.example', headers: { From: 'Shop <news@shop.example>', 'List-Id': '<news.shop.example>', 'List-Unsubscribe': '<https://shop.example/u>' } }), error: null })
    expect(await (await POST(req())).json()).toMatchObject({ status: 'waiting', watchId: 'w-new' })
    expect(m.receiveNewsletter).toHaveBeenCalled()
    expect(m.keepNewSender).toHaveBeenCalledWith('philly', expect.objectContaining({ from: 'Shop <news@shop.example>', receivedId: 'em_1' }), undefined, expect.anything())
    expect(m.sendForwardedEmail).not.toHaveBeenCalled()
  })

  // Dec 24: a new sender at a place's own website links itself and is
  // read, so the route hands over what a read needs and says what came of it.
  it('lets a new sender link itself: what it needs to be read, and the read’s answer', async () => {
    m.get.mockResolvedValue({ data: received({ from: 'office@elmstreetshul.example', headers: { From: 'Elm Street Shul <office@elmstreetshul.example>', 'List-Unsubscribe': '<https://elmstreetshul.example/u>' } }), error: null })
    m.keepNewSender.mockResolvedValue({ status: 'read', filed: 1 })
    expect(await (await POST(req())).json()).toMatchObject({ ok: true, status: 'read', filed: 1 })
    expect(m.keepNewSender.mock.calls[0][3]).toMatchObject({ apiKey: 'k', communityName: expect.any(String), where: expect.objectContaining({ timezone: expect.any(String) }), tellAdmins: true })
    expect(m.sendForwardedEmail).not.toHaveBeenCalled()
  })

  it('keeps no person’s email as a newsletter', async () => {
    await POST(req())
    expect(m.keepNewSender).not.toHaveBeenCalled()
    expect(m.sendForwardedEmail).toHaveBeenCalled()
  })

  // Dec 3: two JCOR posts were forwarded. groups.io kept each poster's own
  // From, and Resend's copy of the email carried neither the list's
  // headers nor its To, so nothing said it came through the eruv's list.
  // The original email does.
  it('finds the list in the original email when Resend’s copy leaves it out', async () => {
    const yiska = received({
      from: 'yiska@gmail.com',
      headers: { From: 'Yiska <yiska@gmail.com>' },
      subject: 'Looking for a ride Sunday',
      raw: { download_url: 'https://raw.example/em_1', expires_at: '2026-12-04T00:00:00Z' },
    })
    m.get.mockResolvedValue({ data: yiska, error: null })
    const original = [
      'From: Yiska <yiska@gmail.com>',
      'To: "JCOR-NE-Philadelphia" <JCOR-NE-Philadelphia@groups.io>',
      'List-Id: <JCOR-NE-Philadelphia.groups.io>',
      'List-Post: <mailto:JCOR-NE-Philadelphia@groups.io>',
      'List-Unsubscribe: <mailto:JCOR-NE-Philadelphia+unsubscribe@groups.io>,',
      ' <https://groups.io/g/JCOR-NE-Philadelphia/leave>',
      'Subject: Looking for a ride Sunday',
      '',
      'Anyone driving to Lakewood?',
    ].join('\r\n')
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(original))
    try {
      m.receiveEruvEmail.mockImplementation(async (_c, email) => (email.list === 'jcor-ne-philadelphia@groups.io' ? { status: 'eruv', eruv: 'northeast', read: 'no_status' } : null))
      expect(await (await POST(req())).json()).toMatchObject({ status: 'eruv', read: 'no_status' })
      // No eruv watches the list: it's a list's post, still not forwarded.
      m.receiveEruvEmail.mockResolvedValue(null)
      expect(await (await POST(req())).json()).toMatchObject({ status: 'waiting' })
      expect(m.receiveNewsletter).toHaveBeenCalledWith('philly', expect.objectContaining({ list: 'jcor-ne-philadelphia@groups.io', recipients: expect.arrayContaining(['jcor-ne-philadelphia@groups.io']) }), expect.anything())
      expect(m.sendForwardedEmail).not.toHaveBeenCalled()
    } finally {
      fetchMock.mockRestore()
    }
  })

  it('still forwards a person’s email when the original can’t be read, or says no list', async () => {
    const raw = { download_url: 'https://raw.example/em_1', expires_at: '2026-12-04T00:00:00Z' }
    m.get.mockResolvedValue({ data: received({ raw }), error: null })
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('From: Dana <dana@gmail.com>\nTo: philly@in.example.org\n\nThanks!')).mockRejectedValueOnce(new Error('expired'))
    try {
      expect(await (await POST(req())).json()).toMatchObject({ status: 'forwarded' })
      expect(await (await POST(req())).json()).toMatchObject({ status: 'forwarded' })
      expect(m.sendForwardedEmail).toHaveBeenCalledTimes(2)
    } finally {
      fetchMock.mockRestore()
    }
  })

  // Nov 27: the live sending key could only send, so every email stopped here.
  it('reads with its own key, and says when the key can only send', async () => {
    vi.stubEnv('RESEND_RECEIVING_API_KEY', 're_full')
    m.get.mockResolvedValue({ data: null, error: { name: 'restricted_api_key', message: 'This API key is restricted to only send emails' } })
    const res = await POST(req())
    expect(res.status).toBe(502)
    expect((await res.json()).error).toMatch(/RESEND_RECEIVING_API_KEY/)
    expect(m.keys.at(-1)).toBe('re_full')
  })

  // Dec 28: the read came before the answer. From Dec 10 every delivery
  // timed out at Resend, which switched the webhook off on Dec 14, and no
  // newsletter was read for 18 days.
  describe('a read that takes longer than Resend waits', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    it('answers Resend within seconds, and finishes the read afterwards', async () => {
      let finish: (r: { status: 'read'; filed: number }) => void = () => {}
      m.receiveNewsletter.mockReturnValue(new Promise((done) => (finish = done)))
      const answering = POST(req())
      await vi.advanceTimersByTimeAsync(5_000)
      const res = await answering
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({ ok: true, status: 'reading' })
      // The read is kept going past the answer, not dropped: what the
      // platform waits on ends only when the read does.
      expect(m.after).toHaveBeenCalledTimes(1)
      const kept = (m.after.mock.calls[0][0] as () => Promise<void>)()
      let done = false
      void kept.then(() => (done = true))
      await vi.advanceTimersByTimeAsync(60_000)
      expect(done).toBe(false)
      finish({ status: 'read', filed: 2 })
      await kept
      expect(done).toBe(true)
      // And for its errors to reach Sentry (Jan 1).
      expect(m.sendReports).toHaveBeenCalledOnce()
      expect(m.reportServerError).not.toHaveBeenCalled()
      expect(m.sendForwardedEmail).not.toHaveBeenCalled()
    })

    it('answers with what came of it when the read is quick', async () => {
      m.receiveNewsletter.mockResolvedValue({ status: 'read', filed: 1 })
      const answering = POST(req())
      await vi.advanceTimersByTimeAsync(100)
      expect(await (await answering).json()).toMatchObject({ status: 'read', filed: 1 })
    })
  })

  it('asks Resend to send it again when forwarding fails', async () => {
    m.sendForwardedEmail.mockRejectedValue(new Error('Resend down'))
    expect((await POST(req())).status).toBe(500)
  })
})
