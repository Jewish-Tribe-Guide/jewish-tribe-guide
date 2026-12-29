import { latestEmailFrom } from './latestEmail'
import { receiveNewsletter, type NewsletterEmail, type NewsletterResult } from './newsletterRun'
import { receivedEmailById, receivingClient } from './receivedEmail'
import type { CommunityPlace } from './shulWeekReading'
import type { Watch } from './watches'

// What a sender's To do card waited on (board N1): its latest email, opened
// to show, and read as soon as the admin says whose it is ("Watch it reads
// that email at once").

/** The card's email: the one it kept, or failing that the latest from its
 *  address in what the community received. */
export async function senderLatestEmail(community: string, watch: Watch): Promise<NewsletterEmail | null> {
  const id = watch.lastCheck?.email?.receivedId
  const resend = id ? receivingClient() : null
  const kept = resend && id ? await receivedEmailById(resend, id) : null
  if (kept) return kept
  const look = await latestEmailFrom(community, watch.url.replace(/^mailto:/, ''))
  return look.state === 'found' ? look.email : null
}

/** Reads it now that the watch is linked (or events only). Nothing when
 *  there's no AI key or the email has gone: the next one is read. */
export async function readSenderEmail(
  community: { slug: string; name: string } & CommunityPlace,
  watch: Watch,
): Promise<NewsletterResult | null> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) return null
  const email = await senderLatestEmail(community.slug, watch)
  if (!email) return null
  return receiveNewsletter(community.slug, email, { apiKey, communityName: community.name, where: community })
}
