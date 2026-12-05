import type { DirectoryResource } from '@/types'
import type { CategoryConfig } from './categories'
import { listingSlug } from './listingSlug'
import { hostFieldsOf, readHost, readWhen, whenFieldOf } from './whenField'

// ── The links between a place and the events it hosts (boards N1–N8) ───────
// An event is its own listing; "Hosted by" names a place. Each end links to
// the other:
//
//   the host's listing   "Events here · 2 coming up", to the events page
//                        narrowed to it (?host=<id>)
//   the event's listing  "Hosted by Kesher Israel", to the place's listing
//
// Worked out on the server from every listing, and only the links travel to
// the page: the whole set is ~113KB (listingsContext.tsx), this is a few
// lines. Nothing when no page on the site has a Hosted by field.

export type EventLinks = {
  /** By a host's id: the page its events are on, and their days. */
  hosting: Record<string, { page: string; dates: string[] }>
  /** By a host's id: where its own listing is. */
  hosts: Record<string, { page: string; listing: string }>
}

export const NO_EVENT_LINKS: EventLinks = { hosting: {}, hosts: {} }

export function eventLinksFrom(
  categories: readonly Pick<CategoryConfig, 'id' | 'detailFields'>[],
  listings: readonly DirectoryResource[],
): EventLinks {
  const hosting: EventLinks['hosting'] = {}
  const hostIds = new Set<string>()
  for (const page of categories) {
    const hostKeys = hostFieldsOf(page)
    if (hostKeys.length === 0) continue
    const whenKey = whenFieldOf(page)
    for (const item of listings) {
      if (item.category !== page.id) continue
      for (const key of hostKeys) {
        const host = readHost(item[key])
        if (!host) continue
        hostIds.add(host.id)
        // One page per host: the first that has its events.
        const entry = (hosting[host.id] ??= { page: page.id, dates: [] })
        if (entry.page !== page.id) continue
        const date = whenKey ? readWhen(item[whenKey])?.date : undefined
        // No date counts as coming up (whenField's comingUp), so its "day"
        // is one never gone by.
        entry.dates.push(date ?? '9999-12-31')
      }
    }
  }
  const hosts: EventLinks['hosts'] = {}
  const shown = new Set(categories.map((c) => c.id))
  for (const item of listings) {
    if (hostIds.has(item.id) && shown.has(item.category)) hosts[item.id] = { page: item.category, listing: listingSlug(item) }
  }
  return { hosting, hosts }
}
