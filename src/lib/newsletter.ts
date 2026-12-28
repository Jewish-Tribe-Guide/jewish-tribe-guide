// ─────────────────────────────────────────────────────────────────────────────
// Shul newsletters (the user, Oct 18): the community's own address is
// subscribed to the shuls' weekly emails, and each one is read for what it
// changes.
//
// Each newsletter sender is a watch on `mailto:<address>`, added on the
// Watches tab with the shul it's from, so the AI is never left to guess
// which shul an email is from. Each email to the community's address
// arrives at /api/inbound/email (tracker 100); one from a sender the guide
// doesn't have is never added as a newsletter; a list's is dropped (Dec 2:
// isNewsletterMail), and only a person's is forwarded to the admins. Until Nov 29 a Gmail script in the guide's
// old inbox sent only the watched senders' emails here.
//
// Times go through the shul card's own week reader (shulWeekReading.ts);
// anything else the email says about a place in the guide, through the
// "+ Add" box's reader (messageReader.ts). Every change goes to the
// moderation queue, with the email beside it. Approved, the shul's own
// times say "Confirmed by <shul>": a shul is the authority on its times.
//
// Pure: no database, no network, nothing server-only (the Watches tab uses
// it). newsletterRun.ts files them.
// ─────────────────────────────────────────────────────────────────────────────

import { isMinyanLink } from './minyanLinks'
import { SHARED_HOST } from './movementLists'
import { sameSite } from './placeDraftGiven'
import type { Watch, WatchCheck } from './watches'

/** The `created_by` of a newsletter sender's watch, so the daily run knows
 *  it isn't a page to fetch, and the Watches tab says what it does. */
export const NEWSLETTER_WATCH_CREATOR = 'shul newsletters'

/** A sender an admin said isn't a shul (an account notice, a store's
 *  promotions): its emails are skipped from then on. Removing the watch
 *  undoes it. */
export const NEWSLETTER_IGNORED_CREATOR = 'shul newsletters: not a shul'

/** Who files a newsletter's suggestions, as the queue says it. */
export const NEWSLETTER_WATCH_NAME = 'Shul newsletter (automated)'

/** A newsletter that hasn't come in this long is worth an admin's look:
 *  weekly ones skip a week now and then, not two running. Thirty days
 *  until Dec 28, when five had been silent for 18 and nothing said so. */
export const QUIET_AFTER_MS = 15 * 86_400_000

/** The longest email the readers are given. */
export const MAX_NEWSLETTER_TEXT = 8_000

/** The sender's address, lower case, from a From header
 *  ("Young Israel <office@yi.org>", or the bare address). Null for anything
 *  without one. */
export function senderAddress(from: string): string | null {
  const bracketed = from.match(/<([^<>\s]+@[^<>\s]+)>/)
  const bare = bracketed ? bracketed[1] : from.trim().match(/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i)?.[0]
  return bare ? bare.toLowerCase() : null
}

/** The name in a From header, if it has one: `Young Israel` from
 *  `"Young Israel" <office@yi.org>`. */
export function senderName(from: string): string | null {
  const m = from.match(/^\s*"?([^"<]+?)"?\s*</)
  return m ? m[1].trim() || null : null
}

/** A sender's watch address. */
export function newsletterUrl(address: string): string {
  return `mailto:${address.toLowerCase()}`
}

/** A newsletter that isn't a place's, read for the Events watch only
 *  (board N2b, Dec 7): "No place, events only" on its To do card. */
export const NEWSLETTER_EVENTS_ONLY_CREATOR = 'shul newsletters: events only'

/** A place's newsletter whose events the Events watch no longer takes
 *  (its ✕ there, board N6d): it still keeps the place current. */
export const NEWSLETTER_NO_EVENTS_CREATOR = 'shul newsletters: no events'

const NEWSLETTER_CREATORS = new Set([NEWSLETTER_WATCH_CREATOR, NEWSLETTER_EVENTS_ONLY_CREATOR, NEWSLETTER_NO_EVENTS_CREATOR])

/** Any newsletter the guide reads or holds: a place's, one waiting for its
 *  place, or one read for events only. */
export function isNewsletterWatch(w: Pick<Watch, 'createdBy' | 'url'>): boolean {
  return NEWSLETTER_CREATORS.has(w.createdBy ?? '') && w.url.startsWith('mailto:')
}

/** One read for the Events watch alone, with no place. */
export function isEventsOnlyNewsletter(w: Pick<Watch, 'createdBy' | 'url'>): boolean {
  return w.createdBy === NEWSLETTER_EVENTS_ONLY_CREATOR && w.url.startsWith('mailto:')
}

/** A sender whose newsletters came in before anyone said whose they are:
 *  its To do card (board N1) waits on it. */
export function isWaitingSender(w: Pick<Watch, 'createdBy' | 'url' | 'resourceId'>): boolean {
  return w.createdBy === NEWSLETTER_WATCH_CREATOR && w.url.startsWith('mailto:') && !w.resourceId
}

/** A sender an admin answered about (a place, events only, or neither)
 *  and then took off or undid: it waits in To do again, and never links
 *  itself (`ownSitePlace`). The mark is kept on its watch's `lastCheck`,
 *  with its card's email if it has one. */
export function answeredCheck(before: WatchCheck | null | undefined, now: string): WatchCheck {
  const email = before?.email
  return { at: email?.at ?? now, what: 'times', from: null, result: 'nothing', read: [], differences: [], queue: null, ...(email ? { email } : {}), answered: true }
}

/** A place's newsletter, as its listing's rows name it (board Rows2,
 *  Dec 7): one more source on every row its emails can change. */
export type PlaceNewsletter = Pick<Watch, 'id' | 'url' | 'active' | 'pageChangedAt'>

/** Each place's newsletters, by its id: linked to it, and not ignored or
 *  read for events alone. */
export function placeNewsletters(watches: readonly Watch[]): Map<string, PlaceNewsletter[]> {
  const out = new Map<string, PlaceNewsletter[]>()
  for (const w of watches) {
    if (!w.resourceId || !isNewsletterWatch(w) || isIgnoredSender(w) || isEventsOnlyNewsletter(w)) continue
    const { id, url, active, pageChangedAt } = w
    out.set(w.resourceId, [...(out.get(w.resourceId) ?? []), { id, url, active, pageChangedAt }])
  }
  return out
}

/** Whether its emails' events go to the Events watch. */
export function readsEvents(w: Pick<Watch, 'createdBy'>): boolean {
  return w.createdBy !== NEWSLETTER_NO_EVENTS_CREATOR
}

/** A waiting sender's latest email, kept on its watch (`lastCheck.email`)
 *  for its To do card: what it was, and how many have come since the
 *  first. `receivedId` is the receiving service's id, to open it by. */
export type SenderEmail = { subject: string; from: string; at: string; receivedId: string | null; count: number; since: string }

/** The card's email after one more comes in: the newer is shown, and
 *  counted. The same email again (Resend retries) isn't counted twice. */
export function nextSenderEmail(
  before: SenderEmail | null | undefined,
  email: { subject: string; from: string; date: string | null; receivedId?: string | null },
  now: string,
): SenderEmail {
  const at = email.date ?? now
  if (before && before.receivedId && before.receivedId === email.receivedId) return before
  const latest = { subject: email.subject.slice(0, 200), from: email.from.slice(0, 200), at, receivedId: email.receivedId ?? null }
  if (!before) return { ...latest, count: 1, since: at }
  const newer = Date.parse(at) >= Date.parse(before.at)
  return { ...(newer ? latest : before), count: before.count + 1, since: at < before.since ? at : before.since }
}

/** The place whose website is on the sender's own domain (board N1:
 *  "same address as its website"), when exactly one is. A mail service's
 *  address (Gmail's, Mailchimp's) is no place's website, so it guesses
 *  nothing; a website on a host's subdomain (kesher.shulcloud.com) isn't
 *  matched by the host's own mail (shulcloud.com). */
export function guessPlace<T extends { id: string; website?: string | null }>(addresses: readonly string[], places: readonly T[]): T | null {
  const domains = addresses.map((a) => a.split('@')[1]?.toLowerCase()).filter((d): d is string => !!d)
  if (!domains.length) return null
  const hostOf = (url: string) => {
    try {
      return new URL(/^https?:/i.test(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, '')
    } catch {
      return null
    }
  }
  const same = (domain: string, host: string) => domain === host || domain.endsWith(`.${host}`)
  const found = places.filter((p) => {
    const host = p.website ? hostOf(p.website) : null
    return !!host && domains.some((d) => same(d, host))
  })
  return found.length === 1 ? found[0] : null
}

/** A sender an admin took off, before its next email: nothing to show or
 *  ask about until one comes. */
export function isForgottenSender(w: Pick<Watch, 'createdBy' | 'url' | 'resourceId' | 'lastCheck'>): boolean {
  return isWaitingSender(w) && !!w.lastCheck?.answered && !w.lastCheck.email
}

/** Addresses anyone can have: a mail provider's, a mailing service's, a
 *  list host's. One names no place, whatever a listing gives as its
 *  website. */
const MAIL_PROVIDER =
  /(?:^|\.)(?:gmail\.com|googlemail\.com|googlegroups\.com|outlook\.com|hotmail\.com|live\.com|msn\.com|yahoo\.com|ymail\.com|aol\.com|icloud\.com|me\.com|mac\.com|proton\.me|protonmail\.com|comcast\.net|verizon\.net|att\.net|groups\.io|mailchimp\.com|mailchimpapp\.com|mcsv\.net|list-manage\.com|constantcontact\.com|ccsend\.com|sendgrid\.net|substack\.com|mailerlite\.com|brevo\.com|sendinblue\.com)$/i

/**
 * The place a new sender's newsletter links itself to (the user, Dec 24):
 * the one place whose own website is the site the address is at, the same
 * host, "www." or not (`sameSite`). Stricter than `guessPlace`, which only
 * offers a guess for an admin to confirm: no domain under the website's
 * (mail.shul.example is not shul.example), one address only (the one its
 * watch has), and never an address at a mail provider or a host many
 * places share. Two places on one site, or none, is no place.
 */
export function ownSitePlace<T extends { id: string; website?: string | null }>(address: string, places: readonly T[]): T | null {
  const domain = address.split('@')[1]?.toLowerCase()
  if (!domain || MAIL_PROVIDER.test(domain) || SHARED_HOST.test(domain)) return null
  const found = places.filter((p) => sameSite(p.website, domain))
  return found.length === 1 ? found[0] : null
}

export function isIgnoredSender(w: Pick<Watch, 'createdBy' | 'url'>): boolean {
  return w.createdBy === NEWSLETTER_IGNORED_CREATOR && w.url.startsWith('mailto:')
}

/**
 * A newsletter's words, as the readers are given them: the links taken out
 * (a mailing-list email's plain text is half tracking links, which would
 * crowd the times out of the reader's window), blank lines squeezed, cut to
 * the window.
 */
export function newsletterText(text: string): string {
  // A WhatsApp group's or a Zoom's stays, its address bare: the reader
  // gives a minyan its own (minyanLinks.ts).
  const keep = (whole: string, link: string) => (isMinyanLink(link) ? ` ${link} ` : '')
  return text
    .replace(/\(\s*(https?:\/\/[^)\s]*)\s*\)/gi, keep)
    .replace(/<(https?:\/\/[^>\s]*)>/gi, keep)
    .replace(/\[(https?:\/\/[^\]\s]*)\]/gi, keep)
    .replace(/https?:\/\/\S{60,}/gi, (link) => (isMinyanLink(link) ? link : ''))
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_NEWSLETTER_TEXT)
}

/** The daily run's check on a sender: an error once its newsletter has
 *  gone quiet, so the admin is emailed (once) and the tab shows it red.
 *  `lastEmailAt` is the watch's pageChangedAt; before the first email, the
 *  quiet is counted from when it was linked. */
export function quietError(lastEmailAt: string | null, since: string, now: number): string | null {
  const from = lastEmailAt ?? since
  if (now - Date.parse(from) <= QUIET_AFTER_MS) return null
  const day = new Date(from).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
  return lastEmailAt ? `No newsletter from them since ${day}` : `No newsletter from them since it was linked, ${day}`
}
