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

export type NewsletterOffer = { id: string; name: string; category: string; form: string; at: string }

export const isFoundNewsletter = (f: unknown): f is FoundNewsletter => !!f && typeof f === 'object' && 'form' in f

/** Those found and not answered, for To do. */
export function newsletterOffers(needing: readonly { id: string; name: string; category: string }[], rows: readonly LookRow[]): NewsletterOffer[] {
  const found = new Map(rows.filter((r) => r.kind === 'newsletter' && !r.stoppedAt).map((r) => [r.targetId, r.found]))
  return needing.flatMap((p) => {
    const f = found.get(p.id)
    return isFoundNewsletter(f) && !f.signedUp ? [{ id: p.id, name: p.name, category: p.category, form: f.form, at: f.at }] : []
  })
}
