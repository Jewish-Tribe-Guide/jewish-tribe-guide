import type { CategoryCapabilities, CategoryField } from './categories'

// ── Events, a page every community has (Dec 5) ──────────────────────────────
// An event is its own listing on a page with a When field (whenField.ts), so
// it's edited like any listing: Places, Edit listing, To do. The site gives
// every community that page, hidden until its admin turns it on or gives the
// Add box a calendar (which switches it on, Dec 25); it can then
// be a bottom tab like any page (MobileTabsEditor). Nothing in code treats it
// as special: it is an ordinary page with these fields, which an admin can
// rename, change or hide.
//
// New communities get it from addMissingSiteScreens; existing ones from
// migration 20240101000133_events_page.sql and the Event page field from
// 20240101000136_event_page_link.sql, which write these same fields
// (eventsPage.test.ts checks they agree).

export const EVENTS_PAGE_ID = 'events'

export const EVENTS_PAGE_FIELDS: CategoryField[] = [
  { key: 'when', type: 'when', label: 'When', renderAs: 'row', required: true, filterable: false, showInHeader: true },
  { key: 'host', type: 'host', label: 'Hosted by', renderAs: 'row', filterable: false },
  { key: 'd', type: 'textarea', label: 'About', renderAs: 'row', filterable: false },
  // Its own page, filled by the events watch (E1, migration 136).
  { key: 'link', type: 'url', label: 'Event page', renderAs: 'row', filterable: false },
]

export const EVENTS_PAGE_CAPABILITIES: Partial<CategoryCapabilities> = {
  add: true,
  map: true,
  edit: true,
  report: true,
  directorySearch: true,
}

export const EVENTS_PAGE = {
  id: EVENTS_PAGE_ID,
  label: 'Event',
  pluralLabel: 'Events',
  icon: 'calendar',
  fields: EVENTS_PAGE_FIELDS,
  capabilities: EVENTS_PAGE_CAPABILITIES,
  hasAddress: true,
  sortOrder: 95,
  active: false,
} as const

/** Whether a community already has a page of dated things: any page with a
 *  When field, whatever it's called. */
export const hasEventsPage = (pages: { detailFields?: { type: string }[] }[]) =>
  pages.some((p) => (p.detailFields ?? []).some((f) => f.type === 'when'))
