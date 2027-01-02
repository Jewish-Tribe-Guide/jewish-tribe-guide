import type { CategoryConfig } from './categories'
import type { FoundNewsletter, LookRow } from './lookAgain'
import { guessPlace, isIgnoredSender, isNewsletterWatch, isWaitingSender, senderAddress } from './newsletter'
import { readSchedules, schedulesKey, sendsWeekly } from './schedules'
import type { Watch } from './watches'

// ── A newsletter worth signing up for (page E, board 3) ─────────────────────
// A place with minyan times whose site has a newsletter, when nothing gives
// its times week by week: no email of its own reaches us, no page or calendar
// of its gives a week, and its listing isn't getting week posts. To do offers
// it once. Keyed on the field type, so a category of any name. Pure: the
// nightly look (lookAgainRun.ts) and To do's route both ask it.

type Place = { id: string; name: string; category: string; website?: string | null } & Record<string, unknown>

/** The places a newsletter would help. */
export function needNewsletter<P extends Place>(places: readonly P[], categories: readonly Pick<CategoryConfig, 'id' | 'detailFields'>[], watches: readonly Watch[], today: string): P[] {
  const timesKey = new Map(categories.flatMap((c) => c.detailFields.filter((f) => f.type === 'minyanim').map((f) => [c.id, f.key] as const)))
  const emails = watches.filter((w) => isNewsletterWatch(w) && !isIgnoredSender(w))
  // One that came and waits to be said whose it is counts as its likely
  // place's: To do already asks about it.
  const coming = new Set(
    emails.map((w) => {
      if (w.resourceId || !isWaitingSender(w)) return w.resourceId
      const address = w.url.replace(/^mailto:/, '')
      return guessPlace([address, senderAddress(w.lastCheck?.email?.from ?? '') ?? address], places)?.id
    }),
  )
  const weekly = new Set(watches.filter((w) => w.active && w.lastCheck?.parts?.some((p) => p.part === 'week')).map((w) => w.resourceId))
  return places.filter((p) => {
    const key = timesKey.get(p.category)
    return !!key && !!p.website && !coming.has(p.id) && !weekly.has(p.id) && !sendsWeekly(readSchedules(p[schedulesKey(key)]), today)
  })
}

/** `signedUp`: an admin said they had, and nothing has come since. */
export type NewsletterOffer = { id: string; name: string; category: string; form: string; at: string; signedUp?: string }

export const isFoundNewsletter = (f: unknown): f is FoundNewsletter => !!f && typeof f === 'object' && 'form' in f

/** How long after signing up to say nothing came: long enough for a weekly
 *  one to have been sent twice. */
export const NEWSLETTER_LATE_DAYS = 14

/** Those found and not answered, for To do, and those an admin signed up
 *  for that never came (Jan 2, the owner). `needing` has already left out a
 *  place whose email comes. Not said while it may have come: a sender at
 *  the place's own website an admin skipped or keeps for events, or one
 *  since then that names no place (Mailchimp's), which To do asks about. */
export function newsletterOffers(
  needing: readonly { id: string; name: string; category: string }[],
  rows: readonly LookRow[],
  { now, watches, places }: { now: string; watches: readonly Watch[]; places: readonly { id: string; website?: string | null }[] },
): NewsletterOffer[] {
  const found = new Map(rows.filter((r) => r.kind === 'newsletter' && !r.stoppedAt).map((r) => [r.targetId, r.found]))
  const unlinked = watches
    .filter((w) => w.url.startsWith('mailto:') && !w.resourceId)
    .map((w) => {
      const address = w.url.replace(/^mailto:/, '')
      const email = w.lastCheck?.email
      return { place: guessPlace([address, senderAddress(email?.from ?? '') ?? address], places)?.id, since: email ? Date.parse(email.since) : null }
    })
  const mayHaveCome = (id: string, signedUp: number) => unlinked.some((s) => (s.place ? s.place === id : s.since !== null && s.since >= signedUp))
  return needing.flatMap((p) => {
    const f = found.get(p.id)
    if (!isFoundNewsletter(f)) return []
    const offer = { id: p.id, name: p.name, category: p.category, form: f.form, at: f.at }
    if (!f.signedUp) return [offer]
    const since = Date.parse(f.signedUp)
    return Date.parse(now) - since >= NEWSLETTER_LATE_DAYS * 86_400_000 && !mayHaveCome(p.id, since) ? [{ ...offer, signedUp: f.signedUp }] : []
  })
}
