// One email from an eruv's sender, received: read for its status, which
// goes live at once (eruvEmail.ts has the rules). Called by
// /api/inbound/email before anything is read as a shul newsletter.
// Server-only.

import { listEmailedEruvim, saveEmailRead } from '@/lib/eruvStore'
import { readEruvEmail } from '@/lib/eruvEmail'
import { senderAddress } from '@/lib/newsletter'
import type { NewsletterEmail } from '@/lib/newsletterRun'
import { sentFrom } from '@/lib/emailAuth'
import { reportServerError } from '@/lib/serverError'
import { listCategoriesUncached } from '@/lib/categoryStore'
import { pageSourceOff } from '@/lib/fieldSources'
import { jobsOff } from '@/lib/jobOff'
import { listWatches } from '@/lib/watchStore'

/** What became of it: every one is done with.
 *  `unverified`: the mail service didn't find the eruv's address sent it,
 *  or the email came with no check at all, so it was not read
 *  (emailAuth.ts). `off`: the eruv watch is off on Watches, or its
 *  page's Status field has Its emails off (board J1): taken in, not read. */
export type EruvEmailResult = { status: 'eruv'; eruv: string; read: 'up' | 'down' | 'unclear' | 'no_status' | 'already' | 'unverified' | 'off' }

/**
 * Receives one email, if it's from an eruv's sender, or came through its
 * mailing list (whoever posted it); null when it isn't,
 * for the newsletter reader to take. An email no newer than what the eruv
 * already shows (the same one sent again, or an older one arriving
 * late) changes nothing.
 */
export async function receiveEruvEmail(community: string, email: NewsletterEmail, { timezone, now = new Date().toISOString() }: { timezone: string; now?: string }): Promise<EruvEmailResult | null> {
  const addresses = [senderAddress(email.from), email.list].filter(Boolean)
  if (!addresses.length) return null
  const eruv = (await listEmailedEruvim(community)).find((e) => addresses.includes(e.statusEmail))
  if (!eruv) return null
  const done = (read: EruvEmailResult['read']): EruvEmailResult => ({ status: 'eruv', eruv: eruv.id, read })

  // Its switches (Dec 1): until now an eruv's emails were read whatever the
  // Eruv watch or its page's Its emails said, so both read as a switch
  // that did nothing. Still the eruv's, so no newsletter reader takes it.
  const [{ watches }, pages] = await Promise.all([listWatches(community), listCategoriesUncached(community)])
  const page = pages.find((c) => c.id === eruv.category)
  if (jobsOff(watches).includes('eruvs') || (page && pageSourceOff(page, 'emails'))) return done('off')

  // Its From and List-Post are only words in the email: Gmail's own check
  // of who sent it decides (the health sweep, Nov 20). With no check to go
  // by (a header gone missing) it isn't read either (the user, Nov 21): a
  // status goes live at once, so one nobody can vouch for waits for the
  // next email, and Sentry says so.
  const verified = sentFrom(email.auth, eruv.statusEmail!, email.authServers)
  if (verified === false) {
    reportServerError(`[inbound/eruv] an email for ${eruv.id} wasn’t found to be from ${eruv.statusEmail} by a server we trust: not read`, email.auth)
    return done('unverified')
  }
  if (verified === null) {
    reportServerError(`[inbound/eruv] an email for ${eruv.id} came with no Authentication-Results, so it wasn’t read: check the mail service still adds the header`)
    return done('unverified')
  }

  const sentAt = email.date ?? now
  const latest = Math.max(...[eruv.statusCheckedAt, eruv.statusErrorAt, eruv.statusEmailKept?.sentAt].map((t) => (t ? Date.parse(t) : 0)))
  if (eruv.statusEmailKept?.messageId === email.messageId || Date.parse(sentAt) <= latest) return done('already')

  const reading = readEruvEmail(email, sentAt, timezone)
  if (reading.kind === 'read') {
    await saveEmailRead(community, eruv.id, reading.write, null)
    return done(reading.write.status)
  }
  await saveEmailRead(community, eruv.id, reading.kind === 'unclear' ? reading.write : null, reading.kept)
  return done(reading.kind)
}
