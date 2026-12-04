// ── The site's own email address (tracker 100, Nov 27) ──────────────────────
// Each community has an address at the site's receiving domain,
// `<community>@<INBOUND_EMAIL_DOMAIN>` (phillyjewishguide.com): a
// catch-all at the mail service (Resend), so a new community has one with
// nothing to create. Resend hands each email to /api/inbound/email within
// seconds (the guide's old Gmail and its hourly script went on Nov 29).
// The site sends from the same address (email.ts), so a
// visitor sees one address everywhere.
//
// What becomes of one:
// - from an eruv's sender: read for up or down, live at once (eruvEmailRun);
// - from a watched shul newsletter: read and filed for an admin
//   (newsletterRun);
// - any other newsletter or list (Dec 2): dropped. The address is for
//   watches and To do (the user); add a list on Watches to have it read;
// - anything else (a visitor answering "Just reply to this email", a
//   shul's office writing in): forwarded to the community's admins, with
//   Reply-To the sender, so the admin's Reply answers them.
// Automatic mail (out-of-office, bounces) is never forwarded, so two
// auto-responders can't answer each other through it.
//
// The pure parts are here; the route does the network.

import { senderAddress } from './newsletter'
import { senderEmail } from './eruvEmail'
import { htmlToText } from './menuReader'
import type { NewsletterEmail } from './newsletterRun'

/** The servers whose Authentication-Results we believe for an email the
 *  site took in itself, as eruvEmailRun needs to: Resend's receiving
 *  server's name in that header, read off the first real email (Nov 28).
 *  Never a server a sender could write the header as: only the receiving
 *  server's own, which sits on top (`topHeader`). */
export const INBOUND_AUTH_SERVERS: readonly string[] = ['receive.forge.rmta.net']

/** The topmost copy of a header that can appear more than once. Resend
 *  gives a repeated header as one JSON array in a string, top first (its
 *  `received` shows it), so a sender's own Authentication-Results, written
 *  under the receiving server's, would otherwise make the pair unreadable
 *  or, worse, be read instead. */
export function topHeader(value: string | null): string | null {
  if (!value?.trimStart().startsWith('[')) return value
  try {
    const list: unknown = JSON.parse(value)
    if (Array.isArray(list)) return typeof list[0] === 'string' ? list[0] : null
  } catch {
    // Not a list after all: a header can start with "[".
  }
  return value
}

/** The site's receiving domain, lower case, or null when it isn't set up. */
export function inboundDomain(): string | null {
  const d = process.env.INBOUND_EMAIL_DOMAIN?.trim().toLowerCase().replace(/^@/, '')
  return d || null
}

/** The address a community's email is received at, or null without a
 *  receiving domain. */
export function communityInboundAddress(community: string, domain = inboundDomain()): string | null {
  return domain ? `${community}@${domain}` : null
}

/** Which community the email was sent to: the first recipient at the
 *  receiving domain whose name is a community's. A Bcc'd copy (a mailing
 *  list) names us only in `received_for`, so that's asked too. */
export function communityOfRecipients(addresses: readonly string[], domain: string, slugs: readonly string[]): string | null {
  for (const raw of addresses) {
    const address = senderAddress(raw)
    if (!address) continue
    const at = address.lastIndexOf('@')
    if (at < 0 || address.slice(at + 1) !== domain) continue
    const local = address.slice(0, at).split('+')[0]
    if (slugs.includes(local)) return local
  }
  return null
}

/** A header's value, whatever its case in the map. */
export function headerOf(headers: Record<string, string> | null | undefined, name: string): string | null {
  if (!headers) return null
  const want = name.toLowerCase()
  for (const [k, v] of Object.entries(headers)) if (k.toLowerCase() === want) return v
  return null
}

/** An auto-reply or a bounce: the only mail never forwarded, so an
 *  admin's out-of-office can't answer the forward and come round again
 *  (RFC 3834's Auto-Submitted: auto-replied, and the headers
 *  auto-responders set before it). Other machine mail is forwarded: a
 *  list's "confirm your address" comes from noreply@groups.io marked
 *  auto-generated, and the admin moving a list over has to click it
 *  (Nov 28, the first one was dropped). */
export function isAutomatic(headers: Record<string, string> | null | undefined, from: string): boolean {
  const auto = headerOf(headers, 'auto-submitted')?.trim().toLowerCase()
  if (auto?.startsWith('auto-replied')) return true
  if (headerOf(headers, 'x-autoreply') || headerOf(headers, 'x-autorespond')) return true
  const precedence = headerOf(headers, 'precedence')?.trim().toLowerCase()
  if (precedence === 'junk' || precedence === 'auto_reply') return true
  return /^(mailer-daemon|postmaster)@/i.test(senderAddress(from) ?? '')
}

/** A newsletter or a list's post: it says so in its List- headers
 *  (RFC 2369/2919, and the List-Unsubscribe every bulk sender must set).
 *  Never forwarded: one the guide watches is read for To do, and the rest
 *  are no admin's business (Dec 2). A list's "confirm your address" is
 *  sent by the list's service, not through the list, so it usually has
 *  none and still reaches an admin. */
export function isNewsletterMail(headers: Record<string, string> | null | undefined): boolean {
  return ['list-id', 'list-post', 'list-unsubscribe'].some((h) => headerOf(headers, h)?.trim())
}

/** The header block at the top of a raw email (RFC 5322), with folded
 *  lines joined. A header given twice keeps its first. */
export function parseHeaderBlock(raw: string): Record<string, string> {
  const end = raw.search(/\r?\n\r?\n/)
  const lines = (end < 0 ? raw : raw.slice(0, end)).split(/\r?\n/)
  const headers: Record<string, string> = {}
  let name: string | null = null
  for (const line of lines) {
    if (/^[ \t]/.test(line)) {
      if (name) headers[name] += ' ' + line.trim()
      continue
    }
    const colon = line.indexOf(':')
    if (colon <= 0) {
      name = null
      continue
    }
    const key = line.slice(0, colon).trim()
    if (headerOf(headers, key) !== null) {
      name = null
      continue
    }
    name = key
    headers[key] = line.slice(colon + 1).trim()
  }
  return headers
}

/** The addresses in a To or Cc header. */
export function addressesIn(header: string | null | undefined): string[] {
  return [...new Set((header?.match(/[^\s<>"',;:]+@[^\s<>"',;]+\.[a-z]{2,}/gi) ?? []).map((a) => a.toLowerCase()))]
}

/** The words of an email: its HTML, the copy every mail app shows, read as
 *  a page is (`htmlToText`); its text part only when the HTML has none.
 *
 *  Not the text part first (Dec 4): Mailchimp stops updating an email's
 *  plain-text copy once someone has edited it by hand, so a shul that
 *  starts each week from last year's email can send this week's times in
 *  the HTML and last December's in the text part. The Shtiebel's "Shabbat
 *  VaYeishev 5787" (sent Dec 3 2026) carried Mikeitz, "Friday, 12/19" and
 *  "Shabbat, 12/13" in its text part, and those were filed as dated times. */
export function plainText(text: string | null | undefined, html: string | null | undefined): string {
  const shown = html ? htmlToText(withLinksWritten(html)) : ''
  return shown || text?.trim() || ''
}

/** Each web link written after its words, "Join (https://…)", as a text
 *  part writes it: a minyan's WhatsApp or Zoom link is kept from there
 *  (newsletterText), and a forwarded email keeps its links for the admin. */
function withLinksWritten(html: string): string {
  return html.replace(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi, (whole, attrs: string, inner: string) => {
    const href = /\bhref\s*=\s*["'](https?:\/\/[^"']+)["']/i.exec(attrs)?.[1].replace(/&amp;/g, '&').trim()
    return href && !inner.includes(href) ? `${inner} (${href})` : whole
  })
}

/** A list's own address, from its List-Post header
 *  (`<mailto:shul@groups.io>`), as the Gmail script reads it. */
export function listAddress(listPost: string | null | undefined): string | null {
  const mailto = listPost?.match(/<\s*mailto:([^>?\s]+)/i)?.[1] ?? listPost?.match(/mailto:([^>?\s,]+)/i)?.[1]
  return mailto ? senderEmail(mailto) : null
}

/** A groups.io list's address from its List-Id (`<name.groups.io>`), the
 *  one List- header every groups.io post carries. Other services' List-Ids
 *  don't say the address, so only groups.io's is read. */
export function listIdAddress(listId: string | null | undefined): string | null {
  const id = listId?.match(/<\s*([^>\s]+)\.groups\.io\s*>/i)?.[1]
  return id ? `${id.toLowerCase()}@groups.io` : null
}

/** Every address the email may have come through as a list: its
 *  List-Post, and whoever it was sent to (a list's post is addressed to
 *  the list). */
export function listsOf(email: Pick<NewsletterEmail, 'list' | 'recipients'>): string[] {
  return [...new Set([email.list, ...(email.recipients ?? [])].filter((a): a is string => !!a))]
}

/** The received email, as the eruv and newsletter readers take one. */
export function toNewsletterEmail(
  received: { from: string; to?: readonly string[] | null; cc?: readonly string[] | null; subject: string; message_id: string; created_at: string; text: string | null; html: string | null; headers: Record<string, string> | null },
  attachment: { mime: string; b64: string } | null,
): NewsletterEmail {
  const date = headerOf(received.headers, 'date')
  const sent = date && !Number.isNaN(Date.parse(date)) ? new Date(date).toISOString() : received.created_at
  return {
    messageId: received.message_id,
    // The display name too, as Gmail's From is ("Mekor <info@mekor.org>").
    from: headerOf(received.headers, 'from') || received.from,
    list: listAddress(headerOf(received.headers, 'list-post')) ?? listIdAddress(headerOf(received.headers, 'list-id')),
    recipients: [...(received.to ?? []), ...(received.cc ?? [])].flatMap((a) => senderEmail(senderAddress(a) ?? '') ?? []),
    subject: received.subject ?? '',
    date: sent,
    text: plainText(received.text, received.html).slice(0, 200_000),
    attachment,
    auth: topHeader(headerOf(received.headers, 'authentication-results')),
    authServers: INBOUND_AUTH_SERVERS,
  }
}

/** The first PDF or picture, as the Gmail script sends one. */
export function readableAttachment<T extends { content_type: string; size: number }>(attachments: readonly T[], maxBytes = 3_000_000): T | null {
  return attachments.find((a) => (a.content_type === 'application/pdf' || a.content_type.startsWith('image/')) && a.size <= maxBytes) ?? null
}
