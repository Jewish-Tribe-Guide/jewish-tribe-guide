import { createCategory, listCategoriesUncached } from './categoryStore'
import { EVENTS_PAGE, hasEventsPage } from './eventsPage'
import { SITE_SCREENS } from './siteScreens'

// A new community's own screens (Candle Lighting), on from the start. The
// starter pack (starterPack.ts) copies the default's first, when it's on;
// this adds whichever it didn't bring. The Map has no row (it is the site's
// own screen), and an Eruv is a page of places an admin adds like any other.
// Every community also gets an Events page (eventsPage.ts), hidden until its
// admin turns it on, or gives the Add box a calendar.

/** The screens a new community starts with, on, unless what it was cloned
 *  from already gave it them. */
export async function addMissingSiteScreens(community: string): Promise<void> {
  const existing = await listCategoriesUncached(community)
  for (const screen of SITE_SCREENS) {
    if (existing.some((c) => c.kind === screen.kind)) continue
    await createCategory(community, { label: screen.label, pluralLabel: screen.label, kind: screen.kind, icon: screen.icon })
  }
  if (!hasEventsPage(existing)) {
    // Its own address when it's free; a page already called "events" keeps it.
    const { id, fields, ...rest } = EVENTS_PAGE
    const free = !existing.some((c) => c.id === id)
    await createCategory(community, { ...rest, ...(free ? { id } : {}), fields: [...fields] })
  }
}
