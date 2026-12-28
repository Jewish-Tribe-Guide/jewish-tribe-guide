import { latestEmailFrom } from './latestEmail'
import { emailHash, receiveNewsletter, type NewsletterEmail, type NewsletterResult } from './newsletterRun'
import { readCommunity } from './communityStore'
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

/**
 * The nightly run's look for an email the guide was never handed, or whose
 * read failed after Resend had its answer (the inbound route answers
 * before a long read is done): the sender's latest in what the community
 * received, when it isn't the one the watch last read and isn't older.
 * Read as it would have been on arrival; the admins hear by the morning
 * email. null when there's nothing missed.
 */
export async function readMissedEmail(
  watch: Pick<Watch, 'communityId' | 'url'> & Partial<Pick<Watch, 'pageHash' | 'pageChangedAt'>>,
  deps = { latest: latestEmailFrom, receive: receiveNewsletter, community: readCommunity },
): Promise<NewsletterResult | null> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) return null
  const look = await deps.latest(watch.communityId, watch.url.replace(/^mailto:/, ''))
  if (look.state !== 'found') return null
  const { email } = look
  if (emailHash(email.messageId) === watch.pageHash) return null
  if (watch.pageChangedAt && email.date && Date.parse(email.date) <= Date.parse(watch.pageChangedAt)) return null
  const community = await deps.community(watch.communityId)
  return deps.receive(watch.communityId, email, { apiKey, communityName: community.name, where: community })
}
