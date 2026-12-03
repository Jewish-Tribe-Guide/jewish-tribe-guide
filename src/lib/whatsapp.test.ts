import { createHmac } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { downloadMedia, messagesIn, numberCommunities, reply, signedByMeta } from './whatsapp'

const sign = (raw: string, secret = 's3cret') => `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`

describe('signedByMeta', () => {
  it('takes Meta’s signature of the body and nothing else', () => {
    const raw = '{"entry":[]}'
    expect(signedByMeta(raw, sign(raw), 's3cret')).toBe(true)
    expect(signedByMeta(raw, sign(raw, 'other'), 's3cret')).toBe(false)
    expect(signedByMeta(`${raw} `, sign(raw), 's3cret')).toBe(false)
    expect(signedByMeta(raw, null, 's3cret')).toBe(false)
    expect(signedByMeta(raw, 'sha256=abc', 's3cret')).toBe(false)
  })
})

describe('numberCommunities', () => {
  it('reads "<id>:<slug>" pairs and skips half ones', () => {
    expect([...numberCommunities(' 111:philly, 222:ues ,333:, :x')]).toEqual([
      ['111', 'philly'],
      ['222', 'ues'],
    ])
    expect(numberCommunities(undefined).size).toBe(0)
  })
})

const hook = (...messages: object[]) => ({
  object: 'whatsapp_business_account',
  entry: [{ id: 'w', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: '111' }, messages, statuses: [] } }] }],
})

describe('messagesIn', () => {
  it('reads text, a photo with its caption, a PDF, and marks what we don’t read', () => {
    expect(
      messagesIn(
        hook(
          { id: 'a', from: '+1 215 555 0100', type: 'text', text: { body: ' Mincha is 4:15 ' } },
          { id: 'b', from: '12155550100', type: 'image', image: { id: 'm1', mime_type: 'image/jpeg', caption: 'New hours' } },
          { id: 'c', from: '12155550100', type: 'document', document: { id: 'm2', mime_type: 'application/pdf' } },
          { id: 'd', from: '12155550100', type: 'audio', audio: { id: 'm3' } },
        ),
      ),
    ).toEqual([
      { id: 'a', numberId: '111', from: '12155550100', text: 'Mincha is 4:15', media: null, unreadable: false },
      { id: 'b', numberId: '111', from: '12155550100', text: 'New hours', media: { id: 'm1', mime: 'image/jpeg' }, unreadable: false },
      { id: 'c', numberId: '111', from: '12155550100', text: '', media: { id: 'm2', mime: 'application/pdf' }, unreadable: false },
      { id: 'd', numberId: '111', from: '12155550100', text: '', media: null, unreadable: true },
    ])
  })

  it('leaves out delivery receipts, other fields and anything malformed', () => {
    expect(messagesIn({ entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: '111' }, statuses: [{ id: 's' }] } }] }] })).toEqual([])
    expect(messagesIn({ entry: [{ changes: [{ field: 'account_update', value: { metadata: { phone_number_id: '111' }, messages: [{ id: 'a', from: '1', type: 'text' }] } }] }] })).toEqual([])
    expect(messagesIn(hook({ from: '1', type: 'text', text: { body: 'x' } }))).toEqual([])
    expect(messagesIn(null)).toEqual([])
    expect(messagesIn({ entry: 'x' })).toEqual([])
  })
})

describe('downloadMedia', () => {
  it('asks Meta for the address, then the bytes, with the token both times', async () => {
    const fetchImpl = vi.fn(async (url: string, _init?: RequestInit) =>
      url.endsWith('/m1') ? Response.json({ url: 'https://lookaside.fbsbx.com/x', mime_type: 'image/jpeg' }) : new Response('bytes', { headers: { 'content-type': 'image/jpeg' } }),
    )
    const got = await downloadMedia('m1', 'tok', fetchImpl as unknown as typeof fetch)
    expect(got?.mime).toBe('image/jpeg')
    expect(new TextDecoder().decode(got!.bytes)).toBe('bytes')
    expect(fetchImpl.mock.calls.map((c) => [c[0], (c[1] as RequestInit).headers])).toEqual([
      ['https://graph.facebook.com/v23.0/m1', { Authorization: 'Bearer tok' }],
      ['https://lookaside.fbsbx.com/x', { Authorization: 'Bearer tok' }],
    ])
  })

  it('is null when either step fails', async () => {
    expect(await downloadMedia('m1', 't', (async () => new Response('', { status: 404 })) as unknown as typeof fetch)).toBeNull()
    expect(await downloadMedia('m1', 't', (async () => Response.json({})) as unknown as typeof fetch)).toBeNull()
  })
})

describe('reply', () => {
  it('sends a text from our number to the sender', async () => {
    const fetchImpl = vi.fn(async () => Response.json({ messages: [{ id: 'x' }] }))
    expect(await reply('111', '12155550100', 'Got it', 'tok', fetchImpl as unknown as typeof fetch)).toBe(true)
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://graph.facebook.com/v23.0/111/messages')
    expect(JSON.parse(init.body as string)).toEqual({ messaging_product: 'whatsapp', to: '12155550100', type: 'text', text: { body: 'Got it' } })
  })
})
