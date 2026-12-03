import { createHmac, timingSafeEqual } from 'node:crypto'

// The guide's WhatsApp number, through Meta's Cloud API (Dec 3 2026,
// tracker 96, docs/forwarding-number.md). People forward a post to it; the
// webhook (/api/inbound/whatsapp) keeps it as a sent message and it's read
// like a post from the "+ Add" box. This file is what talks to Meta: the
// webhook's signature and shape, a photo's download, and the one reply.
//
// Settings, all server-only (.env.example):
//   WHATSAPP_APP_SECRET    the Meta app's secret, which signs every webhook
//   WHATSAPP_VERIFY_TOKEN  our own word, which Meta repeats when the webhook
//                          is set up
//   WHATSAPP_ACCESS_TOKEN  for downloading photos and sending the reply
//   WHATSAPP_NUMBERS       which number is which community's:
//                          "<phone number id>:<slug>", comma-separated

/** Meta's Graph API version. Each lasts about two years; move it on when
 *  Meta says one is going. */
export const GRAPH = 'https://graph.facebook.com/v23.0'

/** Meta signs the raw body with the app secret (X-Hub-Signature-256:
 *  sha256=<hex>). Anything else is refused. */
export function signedByMeta(raw: string, header: string | null, secret: string): boolean {
  const m = /^sha256=([0-9a-f]{64})$/i.exec(header?.trim() ?? '')
  if (!m) return false
  const want = createHmac('sha256', secret).update(raw, 'utf8').digest()
  const got = Buffer.from(m[1], 'hex')
  return got.length === want.length && timingSafeEqual(got, want)
}

/** "<phone number id>:<slug>, …" → id → slug. */
export function numberCommunities(setting: string | undefined): Map<string, string> {
  const out = new Map<string, string>()
  for (const pair of (setting ?? '').split(',')) {
    const [id, slug] = pair.split(':').map((s) => s.trim())
    if (id && slug) out.set(id, slug)
  }
  return out
}

export type Forwarded = {
  /** Meta's id for the message, kept so a repeat files nothing. */
  id: string
  /** Which of our numbers it was sent to. */
  numberId: string
  /** The sender's WhatsApp number, digits. */
  from: string
  text: string
  /** A photo or PDF to download, if it carried one. */
  media: { id: string; mime: string } | null
  /** A kind we don't read (a voice note, a sticker, a location…). */
  unreadable: boolean
}

type Message = {
  id?: string
  from?: string
  type?: string
  text?: { body?: string }
  image?: { id?: string; mime_type?: string; caption?: string }
  document?: { id?: string; mime_type?: string; caption?: string }
}

type Change = { field?: string; value?: { metadata?: { phone_number_id?: string }; messages?: Message[] } }

/** The messages in a webhook. Delivery receipts and anything not a message
 *  are left out. */
export function messagesIn(body: unknown): Forwarded[] {
  const out: Forwarded[] = []
  const entries = (body as { entry?: unknown })?.entry
  for (const entry of Array.isArray(entries) ? entries : []) {
    const changes = (entry as { changes?: unknown })?.changes
    for (const change of Array.isArray(changes) ? changes : []) {
      const c = change as Change
      const value = c?.field === 'messages' ? c.value : undefined
      const numberId = value?.metadata?.phone_number_id
      for (const msg of Array.isArray(value?.messages) ? value.messages : []) {
        if (!numberId || typeof msg?.id !== 'string' || typeof msg.from !== 'string') continue
        const file = msg.type === 'image' ? msg.image : msg.type === 'document' ? msg.document : undefined
        const text = (msg.type === 'text' ? msg.text?.body : file?.caption) ?? ''
        out.push({
          id: msg.id,
          numberId,
          from: msg.from.replace(/\D/g, ''),
          text: text.trim(),
          media: file?.id ? { id: file.id, mime: (file.mime_type ?? '').split(';')[0].trim() } : null,
          unreadable: msg.type !== 'text' && !file,
        })
      }
    }
  }
  return out
}

/** A photo or PDF someone sent: Meta gives its address first, then the
 *  bytes, both behind the access token. */
export async function downloadMedia(mediaId: string, token: string, fetchImpl: typeof fetch = fetch): Promise<{ bytes: ArrayBuffer; mime: string } | null> {
  const auth = { Authorization: `Bearer ${token}` }
  const info = await fetchImpl(`${GRAPH}/${encodeURIComponent(mediaId)}`, { headers: auth }).catch(() => null)
  if (!info?.ok) return null
  const { url, mime_type } = (await info.json().catch(() => ({}))) as { url?: string; mime_type?: string }
  if (!url) return null
  const file = await fetchImpl(url, { headers: auth }).catch(() => null)
  if (!file?.ok) return null
  return { bytes: await file.arrayBuffer(), mime: (mime_type ?? file.headers.get('content-type') ?? '').split(';')[0].trim() }
}

/** A text reply. Only ever to someone who just wrote to us, inside the 24
 *  hours Meta doesn't charge for. */
export async function reply(numberId: string, to: string, body: string, token: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const res = await fetchImpl(`${GRAPH}/${encodeURIComponent(numberId)}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body } }),
  }).catch(() => null)
  return !!res?.ok
}
