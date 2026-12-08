import type { Watch } from './watches'
import { guessPlace, isWaitingSender, senderAddress, type SenderEmail } from './newsletter'

// A newsletter's To do card (boards N1–N3, Dec 7): each sender the guide
// doesn't watch or ignore yet, once, with its latest email and the place
// it's most likely from.

/** `category` is its category's label ("Shuls"), as the picker shows it. */
export type SenderPlace = { id: string; name: string; category: string }

export type SenderCard = {
  watchId: string
  /** Its name in From ("Shul Office"), or the address. */
  label: string
  address: string
  email: SenderEmail
  /** The one place whose website is at the address's domain; none for a
   *  Mailchimp or Gmail address, or when two places share it. */
  guess: SenderPlace | null
}

type Place = SenderPlace & { website?: string | null }

/** The waiting senders' cards, newest email first. A sender kept before
 *  its email was (none yet) has nothing to show and waits for one. */
export function senderCards(watches: readonly Watch[], places: readonly Place[]): SenderCard[] {
  return watches
    .filter((w) => isWaitingSender(w) && w.lastCheck?.email)
    .map((w) => {
      const email = w.lastCheck!.email!
      const address = w.url.replace(/^mailto:/, '')
      const found = guessPlace([address, senderAddress(email.from) ?? address], places)
      return {
        watchId: w.id,
        label: w.label ?? address,
        address,
        email,
        guess: found ? { id: found.id, name: found.name, category: found.category } : null,
      }
    })
    .sort((a, b) => b.email.at.localeCompare(a.email.at))
}
