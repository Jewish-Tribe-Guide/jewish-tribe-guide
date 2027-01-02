// The hourly retry of newsletters that came and weren't read
// (unreadEmail.ts; /api/cron/retry-emails). One at a time, in a job of its
// own: on Dec 28 and 29 the nightly run read missed emails itself, five at
// once, and was held to its limit both nights. Server-only.

import { resolveCommunity } from '@/lib/communityStore'
import { isNewsletterWatch } from '@/lib/newsletter'
import { receiveNewsletter, saveUnread } from '@/lib/newsletterRun'
import { receivedEmailById, receivingClient } from '@/lib/receivedEmail'
import { reportServerError } from '@/lib/serverError'
import { changedUnread, doneReading, dueAgain, startedReading } from '@/lib/unreadEmail'
import { listAllWatches } from '@/lib/watchStore'

/** No read starts after this: one can take four of the route's five
 *  minutes. What's left is read the next hour. */
const START_NONE_AFTER_MS = 40_000

export type EmailRetryRun = { read: number; failed: number; left: number }

export async function retryUnreadEmails(started = Date.now()): Promise<EmailRetryRun> {
  const { watches } = await listAllWatches()
  // Longest since its last try first, so one that keeps failing slowly
  // can't keep the others from their turn.
  const due = watches
    .filter((w) => w.active && isNewsletterWatch(w))
    .flatMap((watch) => dueAgain(watch.lastCheck?.unreadEmails, started).map((unread) => ({ watch, unread })))
    .sort((a, b) => a.unread.triedAt.localeCompare(b.unread.triedAt))
  const run: EmailRetryRun = { read: 0, failed: 0, left: 0 }
  if (!due.length) return run
  const resend = receivingClient()
  const apiKey = process.env.OPENAI_API_KEY
  if (!resend || !apiKey) return { ...run, left: due.length }

  for (const { watch, unread } of due) {
    if (Date.now() - started > START_NONE_AFTER_MS) {
      run.left++
      continue
    }
    try {
      const email = await receivedEmailById(resend, unread.receivedId!)
      if (!email) {
        const gone = { ...unread, date: unread.at }
        await saveUnread(watch.communityId, watch, (list) => changedUnread(startedReading(list, gone, new Date().toISOString()), unread.messageId, { error: 'Resend didn’t give it back' }))
        run.failed++
        continue
      }
      const community = await resolveCommunity(watch.communityId)
      const result = await receiveNewsletter(watch.communityId, email, { apiKey, communityName: community.name, where: community, tellAdmins: true })
      if (result.status === 'already') await saveUnread(watch.communityId, watch, (list) => doneReading(list, email))
      if (result.status === 'read') run.read++
    } catch (err) {
      // On the watch already (receiveNewsletter): the next hour tries again.
      reportServerError('[retry-emails] still couldn’t read an email:', err)
      run.failed++
    }
  }
  return run
}
