import { listCategories } from './categoryStore'
import { listApprovedResources } from './resourceStore'
import { eventLinksFrom, NO_EVENT_LINKS, type EventLinks } from './eventLinks'
import { hostFieldsOf } from './whenField'

/** A community's event links (eventLinks.ts), for a category or listing
 *  page. Reads every listing only when a shown page has a Hosted by field;
 *  both reads are cached. A failed read links nothing. */
export async function loadEventLinks(community: string): Promise<EventLinks> {
  try {
    const categories = await listCategories(community)
    if (!categories.some((c) => hostFieldsOf(c).length > 0)) return NO_EVENT_LINKS
    return eventLinksFrom(categories, await listApprovedResources(community))
  } catch {
    return NO_EVENT_LINKS
  }
}
