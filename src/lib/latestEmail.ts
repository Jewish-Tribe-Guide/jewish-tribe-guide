import type { NewsletterEmail } from './newsletterRun'
import { communityInboundAddress } from './inboundEmail'
import { latestReceivedFrom, receivingClient } from './receivedEmail'

// Read now for email (boards *14): that address's latest email, in what the
// community's own address received (tracker 100). The site reads what comes
// back. Until Nov 29 a list still on the guide's old Gmail was asked through
// a script there; every list moved, and the script went.

export type EmailLook =
  /** The receiving service didn't answer: the next email is still read. */
  | { state: 'no-answer' }
  | { state: 'no-email'; account: string | null }
  | { state: 'found'; account: string | null; email: NewsletterEmail; on: string }

/** "Oct 30", when it was sent. */
export function sentOn(date: string | null): string {
  return date ? new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'recent'
}

export async function latestEmailFrom(community: string, address: string): Promise<EmailLook> {
  const own = communityInboundAddress(community)
  const resend = own ? receivingClient() : null
  if (!resend) return { state: 'no-email', account: own }
  const received = await latestReceivedFrom(resend, community, address)
  if (received === 'failed') return { state: 'no-answer' }
  return received ? { state: 'found', account: own, email: received, on: sentOn(received.date) } : { state: 'no-email', account: own }
}
