import type { Watch } from './watches'

// ── An events source (Dec 6) ────────────────────────────────────────────────
// A page the Events watch reads for what's coming up: a calendar, or a page
// that lists events. It is the watch's own, as a kosher list is, not a
// place's: a source can be a shul's calendar, a school's or a city's. It is
// a plain `website` watch marked by who made it, so it needs no migration;
// its label is its name (the page's title, which the admin can change).

export const EVENTS_SOURCE_CREATOR = 'events source'

export const isEventsSourceWatch = (w: Pick<Watch, 'createdBy'>) => w.createdBy === EVENTS_SOURCE_CREATOR
