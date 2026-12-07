import { createHmac } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// A message to the guide's WhatsApp number (Dec 3, docs/forwarding-number.md):
// kept as a sent message and read like a post from the "+ Add" box.
const m = vi.hoisted(() => ({
  limit: vi.fn(),
  spend: vi.fn(),
  blocked: vi.fn(),
  wasKept: vi.fn(),
  keep: vi.fn(),
  keepFile: vi.fn(),
  download: vi.fn(),
  reply: vi.fn(),
  readAndFile: vi.fn(),
  ui: {} as Record<string, unknown>,
  afterCallbacks: [] as (() => unknown)[],
}))
vi.mock('next/server', () => ({ after: (fn: () => unknown) => m.afterCallbacks.push(fn) }))
vi.mock('@/lib/rateLimit', () => ({ limitFor: m.limit, photoReaderSpend: m.spend }))
vi.mock('@/lib/serverError', () => ({ reportServerError: vi.fn() }))
vi.mock('@/lib/communityStore', () => ({ resolveCommunity: async (slug: string) => ({ slug: slug === 'gone' ? 'philly' : slug, name: 'Philadelphia', ui: m.ui }) }))
vi.mock('@/lib/sentMessageStore', () => ({ isBlocked: m.blocked, wasKept: m.wasKept, keepForwarded: m.keep }))
vi.mock('@/lib/messageFiling', () => ({ readAndFile: m.readAndFile }))
vi.mock('@/lib/messageFiles', async (orig) => ({ ...(await orig<object>()), keepMessageFile: m.keepFile }))
vi.mock('@/lib/whatsapp', async (orig) => ({ ...(await orig<object>()), downloadMedia: m.download, reply: m.reply }))

const { GET, POST } = await import('./route')

const SECRET = 'app-secret'
const hook = (...messages: object[]) => ({ entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: '111' }, messages } }] }] })
const text = (id: string, body: string) => ({ id, from: '12155550100', type: 'text', text: { body } })
const post = (body: object, signature?: string) => {
  const raw = JSON.stringify(body)
  return POST(
    new Request('http://x/api/inbound/whatsapp', {
      method: 'POST',
      body: raw,
      headers: { 'x-hub-signature-256': signature ?? `sha256=${createHmac('sha256', SECRET).update(raw).digest('hex')}` },
    }),
  )
}
const runAfter = async () => {
  for (const fn of m.afterCallbacks.splice(0)) await fn()
}

beforeEach(() => {
  vi.resetAllMocks()
  m.afterCallbacks.length = 0
  m.ui = {}
  Object.assign(process.env, { WHATSAPP_APP_SECRET: SECRET, WHATSAPP_ACCESS_TOKEN: 'tok', WHATSAPP_VERIFY_TOKEN: 'ours', WHATSAPP_NUMBERS: '111:philly', OPENAI_API_KEY: 'k' })
  m.limit.mockResolvedValue({ ok: true })
  m.spend.mockResolvedValue(null)
  m.blocked.mockResolvedValue(false)
  m.wasKept.mockResolvedValue(false)
  m.keep.mockImplementation(async (_c: string, x: object) => ({ id: 'sent1', attempts: 0, ...x }))
  m.keepFile.mockResolvedValue('https://x.supabase.co/storage/v1/object/public/site-assets/message-source/a.jpeg')
  m.reply.mockResolvedValue(true)
})

describe('GET /api/inbound/whatsapp', () => {
  it('answers Meta’s check only with our verify token', async () => {
    const res = await GET(new Request('http://x/api/inbound/whatsapp?hub.mode=subscribe&hub.verify_token=ours&hub.challenge=42'))
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('42')
    expect((await GET(new Request('http://x/api/inbound/whatsapp?hub.mode=subscribe&hub.verify_token=no&hub.challenge=42'))).status).toBe(403)
  })
})

describe('POST /api/inbound/whatsapp', () => {
  it('keeps a forwarded post, replies once, and reads it only afterwards', async () => {
    const res = await post(hook(text('wamid.1', ' Mincha at Mekor is 4:15 this week ')))
    expect(res.status).toBe(200)
    expect(m.keep).toHaveBeenCalledWith('philly', { text: 'Mincha at Mekor is 4:15 this week', photoUrls: [], sender: '12155550100', externalId: 'wamid.1' })
    expect(m.readAndFile).not.toHaveBeenCalled()
    await runAfter()
    expect(m.readAndFile).toHaveBeenCalledWith(expect.objectContaining({ slug: 'philly' }), expect.objectContaining({ id: 'sent1' }), { apiKey: 'k' })
    expect(m.reply).toHaveBeenCalledWith('111', '12155550100', expect.stringMatching(/^Got it/), 'tok')
  })

  it('refuses anything Meta didn’t sign, keeping nothing', async () => {
    expect((await post(hook(text('wamid.1', 'spam')), 'sha256=' + '0'.repeat(64))).status).toBe(401)
    expect((await post(hook(text('wamid.1', 'spam')), '')).status).toBe(401)
    expect(m.keep).not.toHaveBeenCalled()
  })

  it('files a repeat of the same message once', async () => {
    m.keep.mockResolvedValueOnce({ id: 'sent1', attempts: 0 }).mockResolvedValueOnce(null)
    await post(hook(text('wamid.1', 'ACME has challah')))
    await post(hook(text('wamid.1', 'ACME has challah')))
    m.wasKept.mockResolvedValue(true)
    await post(hook(text('wamid.1', 'ACME has challah')))
    await runAfter()
    expect(m.readAndFile).toHaveBeenCalledTimes(1)
    expect(m.keep).toHaveBeenCalledTimes(2)
  })

  it('keeps a photo and its caption, and gives the read its address', async () => {
    m.download.mockResolvedValue({ bytes: new ArrayBuffer(10), mime: 'image/jpeg' })
    await post(hook({ id: 'wamid.2', from: '12155550100', type: 'image', image: { id: 'media1', mime_type: 'image/jpeg', caption: 'New hours' } }))
    expect(m.download).toHaveBeenCalledWith('media1', 'tok')
    expect(m.keepFile).toHaveBeenCalledWith(expect.any(ArrayBuffer))
    expect(m.keep).toHaveBeenCalledWith('philly', expect.objectContaining({ text: 'New hours', photoUrls: [expect.stringContaining('message-source/')] }))
  })

  // The security review, Dec 7: a file is kept as what its bytes say, so
  // one that says it's a photo and isn't is not kept (keepMessageFile).
  it('keeps nothing from a file whose bytes aren’t a photo or PDF', async () => {
    m.download.mockResolvedValue({ bytes: new ArrayBuffer(10), mime: 'image/jpeg' })
    m.keepFile.mockResolvedValue(null)
    await post(hook({ id: 'wamid.20', from: '12155550100', type: 'image', image: { id: 'media2', mime_type: 'image/jpeg' } }))
    await runAfter()
    expect(m.keep).not.toHaveBeenCalled()
    expect(m.reply.mock.calls.map((c) => c[2])).toEqual([expect.stringMatching(/text, photos and PDFs/)])
  })

  it('keeps nothing from a blocked number, and doesn’t answer it', async () => {
    m.blocked.mockResolvedValue(true)
    expect((await post(hook(text('wamid.3', 'buy now')))).status).toBe(200)
    await runAfter()
    expect(m.keep).not.toHaveBeenCalled()
    expect(m.reply).not.toHaveBeenCalled()
    expect(m.blocked).toHaveBeenCalledWith('philly', '12155550100')
  })

  it('keeps nothing past a number’s limit, or for a number in no community, or where contributions are off', async () => {
    m.limit.mockResolvedValueOnce({ ok: false, retryAfter: 60 })
    await post(hook(text('wamid.4', 'x x x')))
    process.env.WHATSAPP_NUMBERS = '999:philly'
    await post(hook(text('wamid.5', 'x x x')))
    process.env.WHATSAPP_NUMBERS = '111:gone'
    await post(hook(text('wamid.6', 'x x x')))
    process.env.WHATSAPP_NUMBERS = '111:philly'
    m.ui = { contributions: { add: false, edit: false } }
    await post(hook(text('wamid.7', 'x x x')))
    expect(m.keep).not.toHaveBeenCalled()
  })

  it('says what it can’t read: a voice note, a file we don’t read, one too large', async () => {
    await post(hook({ id: 'wamid.8', from: '12155550100', type: 'audio', audio: { id: 'a' } }))
    await post(hook({ id: 'wamid.9', from: '12155550100', type: 'document', document: { id: 'd', mime_type: 'application/zip' } }))
    m.download.mockResolvedValue({ bytes: new ArrayBuffer(6 * 1024 * 1024), mime: 'image/jpeg' })
    await post(hook({ id: 'wamid.10', from: '12155550100', type: 'image', image: { id: 'i', mime_type: 'image/jpeg' } }))
    await runAfter()
    expect(m.keep).not.toHaveBeenCalled()
    expect(m.reply.mock.calls.map((c) => c[2])).toEqual([expect.stringMatching(/text, photos and PDFs/), expect.stringMatching(/text, photos and PDFs/), expect.stringMatching(/too large/)])
  })

  it('answers at most once in ten minutes, so a post sent as several messages gets one reply', async () => {
    m.limit.mockImplementation(async (name: string) => ({ ok: name !== 'whatsapp-reply' || m.reply.mock.calls.length === 0 }))
    await post(hook(text('wamid.11', 'part one'), text('wamid.12', 'part two')))
    await runAfter()
    expect(m.keep).toHaveBeenCalledTimes(2)
    expect(m.reply).toHaveBeenCalledTimes(1)
  })

  it('past the readers’ ceiling, keeps it unread for To do’s retry', async () => {
    m.spend.mockResolvedValue(Response.json({ ok: false }, { status: 503 }))
    await post(hook(text('wamid.13', 'ACME has challah')))
    await runAfter()
    expect(m.keep).toHaveBeenCalled()
    expect(m.readAndFile).not.toHaveBeenCalled()
  })

  it('answers 500 when it couldn’t keep it, so Meta sends it again', async () => {
    m.keep.mockRejectedValue(new Error('db down'))
    expect((await post(hook(text('wamid.14', 'ACME has challah')))).status).toBe(500)
  })

  it('isn’t open until it’s set up', async () => {
    delete process.env.WHATSAPP_APP_SECRET
    expect((await post(hook(text('wamid.15', 'x x x')))).status).toBe(503)
  })
})
