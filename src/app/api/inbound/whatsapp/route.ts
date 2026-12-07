import { after } from 'next/server'
import { reportServerError } from '@/lib/serverError'
import { limitFor, photoReaderSpend } from '@/lib/rateLimit'
import { contributionsFor } from '@/lib/uiConfig'
import { resolveCommunity } from '@/lib/communityStore'
import { isBlocked, keepForwarded, wasKept } from '@/lib/sentMessageStore'
import { readAndFile } from '@/lib/messageFiling'
import { keepMessageFile, MESSAGE_FILE_MAX_BYTES, MESSAGE_FILE_TYPES } from '@/lib/messageFiles'
import { downloadMedia, messagesIn, numberCommunities, reply, signedByMeta, type Forwarded } from '@/lib/whatsapp'

// GET  /api/inbound/whatsapp  Meta's check when the webhook is set up:
//      answers hub.challenge when hub.verify_token is ours.
// POST /api/inbound/whatsapp  A message to the guide's WhatsApp number
//      (Dec 3 2026, tracker 96, docs/forwarding-number.md). Kept as a sent
//      message, as a post from the "+ Add" box is, and read afterwards by
//      the same readAndFile: what it says becomes suggestions for an admin,
//      and what it can't file waits on To do. Nothing reaches the site
//      without an admin.
//
// Anyone may send (decided Dec 3): a forward can only ever suggest. What
// stops a flood is a limit per number, the readers' daily ceiling and an
// admin's Block. The one reply, "Got it", goes at most once in ten minutes
// to a number, so a post forwarded as four messages gets one.
//
// Meta sends a message again when we answer slowly or not with a 200, so
// Meta's id for it is kept, and a repeat files nothing. A failure to keep
// one answers 500, so Meta tries it again.

export const maxDuration = 300

const RECEIVED = 'Got it, thanks. Someone checks it before it goes on the guide.'
const UNREADABLE = 'Thanks. We can read text, photos and PDFs, so this one didn’t come through.'
const TOO_BIG = 'Thanks. That file is too large for us to read. A photo of it works.'
/** Forwards a number may send in ten minutes. A post with three photos is
 *  four messages. */
const PER_NUMBER = { limit: 20, windowSec: 600 }
const ONE_REPLY = { limit: 1, windowSec: 600 }

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams
  const ours = process.env.WHATSAPP_VERIFY_TOKEN
  if (ours && q.get('hub.mode') === 'subscribe' && q.get('hub.verify_token') === ours) {
    return new Response(q.get('hub.challenge') ?? '', { status: 200, headers: { 'Content-Type': 'text/plain' } })
  }
  return new Response('Forbidden', { status: 403 })
}

export async function POST(request: Request) {
  const secret = process.env.WHATSAPP_APP_SECRET
  const token = process.env.WHATSAPP_ACCESS_TOKEN
  if (!secret || !token) return Response.json({ ok: false, error: 'Not set up.' }, { status: 503 })
  const raw = await request.text()
  if (!signedByMeta(raw, request.headers.get('x-hub-signature-256'), secret)) return Response.json({ ok: false }, { status: 401 })
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return Response.json({ ok: false }, { status: 400 })
  }

  const numbers = numberCommunities(process.env.WHATSAPP_NUMBERS)
  try {
    for (const msg of messagesIn(body)) await take(msg, numbers.get(msg.numberId), token)
    return Response.json({ ok: true })
  } catch (err) {
    reportServerError('[inbound/whatsapp] could not keep a message:', err)
    return Response.json({ ok: false }, { status: 500 })
  }
}

async function take(msg: Forwarded, slug: string | undefined, token: string): Promise<void> {
  const said = (status: string) => console.log(`[inbound/whatsapp] ${msg.id} ${status}`)
  if (!slug) return said(`not ours: number ${msg.numberId} is in no community (WHATSAPP_NUMBERS)`)
  const community = await resolveCommunity(slug)
  if (community.slug !== slug) return said(`not ours: no community ${slug}`)
  const contributions = contributionsFor(community.ui)
  if (!contributions.add && !contributions.edit) return said('dropped: contributions are off')
  if (await isBlocked(slug, msg.from)) return said('dropped: blocked')
  if (!(await limitFor('whatsapp', msg.from, PER_NUMBER)).ok) return said('dropped: over the limit')
  if (await wasKept(msg.id)) return said('repeat')

  const answer = (text: string) =>
    after(async () => {
      if (!(await limitFor('whatsapp-reply', msg.from, ONE_REPLY)).ok) return
      if (!(await reply(msg.numberId, msg.from, text, token))) reportServerError('[inbound/whatsapp] the reply didn’t send', msg.id)
    })

  const photoUrls: string[] = []
  if (msg.media) {
    const file = MESSAGE_FILE_TYPES.has(msg.media.mime) ? await downloadMedia(msg.media.id, token) : null
    if (file && file.bytes.byteLength > MESSAGE_FILE_MAX_BYTES) {
      answer(TOO_BIG)
      return said('dropped: too large')
    }
    // Kept as what its bytes say it is, or not at all (keepMessageFile).
    const kept = file && MESSAGE_FILE_TYPES.has(file.mime) ? await keepMessageFile(file.bytes) : null
    if (kept) photoUrls.push(kept)
    else if (!msg.text) {
      answer(UNREADABLE)
      return said(file ? `dropped: ${file.mime}` : `dropped: ${msg.media.mime || 'a file'} not read`)
    }
  }
  if (msg.unreadable || (!msg.text && photoUrls.length === 0)) {
    answer(UNREADABLE)
    return said('dropped: nothing to read')
  }

  const sent = await keepForwarded(slug, { text: msg.text.slice(0, 8000), photoUrls, sender: msg.from, externalId: msg.id })
  if (!sent) return said('repeat')
  said(`kept as ${sent.id}`)
  answer(RECEIVED)
  const apiKey = process.env.OPENAI_API_KEY
  // Past the readers' ceiling, it waits: To do's loading tries unread posts
  // again (/api/admin/sent-posts).
  if (apiKey && !(await photoReaderSpend())) after(() => readAndFile(community, sent, { apiKey }))
}
