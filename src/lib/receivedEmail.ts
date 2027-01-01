import { Resend } from 'resend'
import { reportServerError } from './serverError'
import { senderAddress } from './newsletter'
import type { NewsletterEmail } from './newsletterRun'
import { addressesIn, listsOf, communityOfRecipients, headerOf, inboundDomain, isNewsletterMail, parseHeaderBlock, readableAttachment, toNewsletterEmail } from './inboundEmail'

// The mail the site's own address received (tracker 100), read back from
// Resend: the webhook route's attachment, and Read now's "its latest
// email", which the Gmail script answered before. Resend keeps received
// mail 30 days; Read now looks back 14, as the script did.

/** Reading received mail needs a full-access key: the sending key is
 *  usually restricted to sending (Resend: "restricted_api_key"). */
export function receivingClient(): Resend | null {
  const key = process.env.RESEND_RECEIVING_API_KEY || process.env.RESEND_API_KEY
  return key ? new Resend(key) : null
}

/** Resend's "2026-11-28 05:15:20.198049+00", as a time. */
export function receivedAt(created: string): number {
  return Date.parse(created.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00'))
}

/** The email's first PDF or picture, for the readers, as the Gmail script
 *  sends one; null when it has none or it can't be fetched (the words are
 *  still read). */
export async function attachmentOf(
  resend: Resend,
  emailId: string,
  attachments: { id: string; content_type: string; size: number }[],
): Promise<{ mime: string; b64: string } | null> {
  const wanted = readableAttachment(attachments)
  if (!wanted) return null
  try {
    const { data } = await resend.emails.receiving.attachments.list({ emailId })
    const url = data?.data.find((a) => a.id === wanted.id)?.download_url
    if (!url) return null
    const res = await fetch(url)
    if (!res.ok) return null
    return { mime: wanted.content_type, b64: Buffer.from(await res.arrayBuffer()).toString('base64') }
  } catch (err) {
    reportServerError('[receivedEmail] couldn’t fetch an attachment:', err)
    return null
  }
}

/** The most of a raw email read for its headers. */
const HEADER_BYTES = 256 * 1024

/** The header block of the original email, read from Resend's copy of
 *  it until the blank line that ends it; null when it can't be. */
async function originalHeaders(url: string): Promise<Record<string, string> | null> {
  try {
    const res = await fetch(url)
    if (!res.ok || !res.body) return null
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let text = ''
    for (;;) {
      const { done, value } = await reader.read()
      if (value) text += decoder.decode(value, { stream: true })
      if (done || /\r?\n\r?\n/.test(text) || text.length > HEADER_BYTES) {
        if (!done) await reader.cancel().catch(() => {})
        break
      }
    }
    return parseHeaderBlock(text)
  } catch {
    return null
  }
}

/**
 * The received email with what its original says about a list filled in.
 * Resend's copy can carry neither a list's headers nor the list's address
 * in To (Dec 2 and 3: JCOR posts from a person's own address were taken
 * for a person's email and forwarded), so when it has no List- header the
 * original is read: its headers fill in what Resend's copy lacks, and its
 * To and Cc are added to the recipients. Unchanged when the original
 * can't be read, or it already says.
 */
export async function withOriginalHeaders<T extends { headers: Record<string, string> | null; to: string[]; cc?: string[] | null; raw?: { download_url: string } | null }>(
  received: T,
): Promise<T & { fromOriginal: boolean }> {
  const url = received.raw?.download_url
  if (isNewsletterMail(received.headers) || !url) return { ...received, fromOriginal: false }
  const original = await originalHeaders(url)
  if (!original) return { ...received, fromOriginal: false }
  const own = received.headers ?? {}
  const headers = { ...own }
  for (const [k, v] of Object.entries(original)) if (headerOf(own, k) === null) headers[k] = v
  const listed = [...addressesIn(headerOf(original, 'to')), ...addressesIn(headerOf(original, 'cc'))]
  const have = new Set([...received.to, ...(received.cc ?? [])].map((a) => (senderAddress(a) ?? a).toLowerCase()))
  return { ...received, headers, cc: [...(received.cc ?? []), ...listed.filter((a) => !have.has(a))], fromOriginal: true }
}

/** Pages of 100 looked through, newest first, and emails opened to see
 *  which list sent them: enough for a community's two weeks. */
const PAGES = 5
const OPENED = 25

/**
 * The latest email to `community`'s address from `address` in the last
 * `days`: sent by it, or through its mailing list (whoever posted it, as
 * the List-Post header says; the Gmail script's `list:`). null when there's
 * none; 'failed' when Resend didn't answer.
 */
export async function latestReceivedFrom(
  resend: Resend,
  community: string,
  address: string,
  { now = Date.now(), days = 14 }: { now?: number; days?: number } = {},
): Promise<NewsletterEmail | null | 'failed'> {
  const domain = inboundDomain()
  if (!domain) return null
  const want = address.trim().toLowerCase()
  const since = now - days * 24 * 60 * 60 * 1000
  let after: string | undefined
  let opened = 0
  try {
    for (let page = 0; page < PAGES; page++) {
      const { data, error } = await resend.emails.receiving.list(after ? { limit: 100, after } : { limit: 100 })
      if (error || !data) return 'failed'
      for (const e of data.data) {
        if (receivedAt(e.created_at) < since) return null
        if (communityOfRecipients([...e.to, ...(e.cc ?? []), ...(e.received_for ?? [])], domain, [community]) !== community) continue
        const from = senderAddress(e.from)
        // Someone else's: it may have come through the list. Each one is
        // opened for its List-Post, so only so many.
        if (from !== want && opened++ >= OPENED) continue
        if (from !== want && !(await isFromList(resend, e.id, want))) continue
        const { data: full, error: notGot } = await resend.emails.receiving.get(e.id)
        if (notGot || !full) return 'failed'
        return { ...toNewsletterEmail(await withOriginalHeaders(full), await attachmentOf(resend, e.id, full.attachments)), receivedId: e.id }
      }
      if (!data.has_more || !data.data.length) return null
      after = data.data[data.data.length - 1].id
    }
    return null
  } catch (err) {
    reportServerError('[receivedEmail] couldn’t look through the received mail:', err)
    return 'failed'
  }
}

async function isFromList(resend: Resend, id: string, list: string): Promise<boolean> {
  const { data } = await resend.emails.receiving.get(id)
  if (!data) return false
  return listsOf(toNewsletterEmail(await withOriginalHeaders(data), null)).includes(list)
}

/** One received email by its id (a sender's To do card keeps it, board
 *  N1), as the readers take it; null when Resend no longer has it (it
 *  keeps 30 days) or didn't answer. */
export async function receivedEmailById(resend: Resend, id: string): Promise<NewsletterEmail | null> {
  try {
    const { data, error } = await resend.emails.receiving.get(id)
    if (error || !data) return null
    return { ...toNewsletterEmail(await withOriginalHeaders(data), await attachmentOf(resend, id, data.attachments)), receivedId: id }
  } catch (err) {
    reportServerError('[receivedEmail] couldn’t open a received email:', err)
    return null
  }
}

/** The address Resend's webhook posts received mail to. */
const INBOUND_PATH = '/api/inbound/email'

/**
 * Whether Resend has stopped handing the guide its mail: its webhook for
 * received email is switched off. Resend does that on its own after
 * deliveries fail for days, and says nothing; from Dec 14 to Dec 28 the
 * mail came in to Resend and none of it reached the guide. null when it
 * can't be told (no key, Resend didn't answer, no such webhook there).
 */
export async function receivingSwitchedOff(resend: Resend | null = receivingClient()): Promise<boolean | null> {
  if (!resend) return null
  try {
    const { data, error } = await resend.webhooks.list({ limit: 100 })
    if (error || !data) return null
    const ours = data.data.filter((w) => w.endpoint.includes(INBOUND_PATH) || (w.events ?? []).includes('email.received'))
    if (!ours.length) return null
    return ours.every((w) => w.status === 'disabled')
  } catch {
    return null
  }
}
