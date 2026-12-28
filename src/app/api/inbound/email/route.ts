import { Resend } from 'resend'
import { reportServerError } from '@/lib/serverError'
import { listCommunities } from '@/lib/communityStore'
import { receiveEruvEmail } from '@/lib/eruvEmailRun'
import { keepNewSender, receiveNewsletter } from '@/lib/newsletterRun'
import { sendForwardedEmail } from '@/lib/email'
import { communityOfRecipients, inboundDomain, isAutomatic, isNewsletterMail, listsOf, toNewsletterEmail } from '@/lib/inboundEmail'
import { attachmentOf, withOriginalHeaders } from '@/lib/receivedEmail'

// POST /api/inbound/email — Resend's `email.received` webhook (tracker 100).
// A community's own address, `<community>@<INBOUND_EMAIL_DOMAIN>`, is a
// catch-all at Resend, which posts each email here within seconds
// (inboundEmail.ts has the rules):
// - an eruv's sender: read for up or down, live at once;
// - a watched shul newsletter: read and filed for an admin;
// - a newsletter from a sender the guide doesn't have: kept, waiting in
//   To do for an admin to say whose it is (board N1, Dec 7), unless its
//   address is at one place's own website: then it's linked to that place
//   and read (Dec 24);
// - anything else from a person: forwarded to the community's admins,
//   Reply-To the sender. Automatic mail (out-of-office, bounces) and a
//   sender an admin chose to ignore are dropped; a confirmation or receipt
//   from a no-reply address is forwarded.
//
// Signed by Resend (Svix): RESEND_WEBHOOK_SECRET; read with
// RESEND_RECEIVING_API_KEY, a full-access key (else RESEND_API_KEY), from the webhook's page
// in Resend. Without it, or without INBOUND_EMAIL_DOMAIN, the route is
// closed: it forwards mail and spends model calls. The webhook carries only
// who and what; the words and attachments are fetched from Resend's API.
//
// Answers 200 for everything that's done with, mail to no community
// included, so Resend doesn't send it again; a failure to read or forward
// answers 500, and Resend tries again (a forward is sent once per email).

export const maxDuration = 60

const closed = (why: string) => Response.json({ ok: false, error: why }, { status: 503 })

export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET
  const domain = inboundDomain()
  // Reading received mail needs a full-access key; the site's sending key
  // is usually restricted to sending (Resend: "restricted_api_key"), so it
  // has a key of its own, kept to this route.
  const apiKey = process.env.RESEND_RECEIVING_API_KEY || process.env.RESEND_API_KEY
  if (!secret || !domain || !apiKey) return closed('Receiving email isn’t set up here.')

  const payload = await request.text()
  const resend = new Resend(apiKey)
  let event
  try {
    event = resend.webhooks.verify({
      payload,
      headers: {
        id: request.headers.get('svix-id') ?? '',
        timestamp: request.headers.get('svix-timestamp') ?? '',
        signature: request.headers.get('svix-signature') ?? '',
      },
      webhookSecret: secret,
    })
  } catch {
    return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }
  if (event.type !== 'email.received') return Response.json({ ok: true, status: 'not_received' })

  const data = event.data
  const communities = await listCommunities()
  const slug = communityOfRecipients([...data.to, ...(data.cc ?? []), ...(data.received_for ?? [])], domain, communities.map((c) => c.slug))
  const community = communities.find((c) => c.slug === slug)
  // Mail to an address that's no community's: spam, mostly. Done with.
  if (!community) return Response.json({ ok: true, status: 'no_community' })

  const { data: got, error } = await resend.emails.receiving.get(data.email_id)
  if (error || !got) {
    // Said plainly, since Resend's webhook log is where it'll be read.
    const why = error?.name === 'restricted_api_key' ? 'The Resend key can only send: set RESEND_RECEIVING_API_KEY to a full-access key.' : 'Couldn’t fetch it.'
    reportServerError(`[inbound/email] couldn’t fetch the email from Resend: ${why}`, error)
    return Response.json({ ok: false, error: why }, { status: 502 })
  }
  // A list's post can reach us without the list's headers or address in
  // Resend's copy; the original says (withOriginalHeaders).
  const received = await withOriginalHeaders(got)
  const seen = toNewsletterEmail(received, null)
  // What the route went by, so a wrong forward can be traced in the logs.
  const said = (status: string) => {
    console.log(
      `[inbound/email] ${data.email_id} ${status}: from ${seen.from}; lists ${listsOf(seen).join(', ') || 'none'}; ` +
        `headers ${Object.keys(received.headers ?? {}).join(', ') || 'none'}${received.fromOriginal ? ' (read from the original)' : ''}`,
    )
    return status
  }

  try {
    const eruv = await receiveEruvEmail(community.slug, seen, { timezone: community.timezone })
    if (eruv) {
      said(eruv.status)
      return Response.json({ ok: true, ...eruv })
    }

    const email = { ...toNewsletterEmail(received, await attachmentOf(resend, data.email_id, received.attachments)), receivedId: data.email_id }
    const reading = { apiKey: process.env.OPENAI_API_KEY ?? '', communityName: community.name, where: community, tellAdmins: true }
    const newsletter = await receiveNewsletter(community.slug, email, reading)
    if (newsletter.status !== 'unknown' && newsletter.status !== 'not_newsletter') {
      said(newsletter.status)
      return Response.json({ ok: true, ...newsletter })
    }

    if (isAutomatic(received.headers, received.from)) return Response.json({ ok: true, status: said('automatic') })
    // A newsletter or list the guide doesn't have yet: its sender waits in
    // To do, once, however many it sends (until Dec 7 it was dropped). One
    // whose address is at a place's own website links itself and is read
    // (Dec 24).
    if (isNewsletterMail(received.headers)) {
      const kept = await keepNewSender(community.slug, email, undefined, reading)
      return Response.json({ ok: true, ...kept, status: said(kept.status) })
    }
    await sendForwardedEmail(community.slug, {
      emailId: data.email_id,
      from: email.from,
      to: data.to.join(', '),
      subject: email.subject,
      date: email.date ?? received.created_at,
      text: email.text,
      attachments: received.attachments.map((a) => a.filename ?? a.content_type),
    })
    return Response.json({ ok: true, status: said('forwarded') })
  } catch (err) {
    reportServerError('[inbound/email] failed:', err)
    return Response.json({ ok: false, error: err instanceof Error ? err.message : 'Couldn’t take it in.' }, { status: 500 })
  }
}
