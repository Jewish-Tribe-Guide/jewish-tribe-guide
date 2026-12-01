import { kindKey, type PlaceKind } from './placeKinds'

// A page's icon is its admin's pick (board J3, Dec 1), from the site's own
// line icons, saved in the page's `icon`. A page with no pick yet (every
// page before this, whose `icon` holds the old emoji) draws its kind's, so
// Philly's pages keep the icons they show today. Each key is the one the
// drawn icon is found by in categoryIcons.tsx.

export const PAGE_ICONS = [
  { key: 'restaurant', name: 'Food' },
  { key: 'grocery', name: 'Grocery' },
  { key: 'hotel', name: 'Bed' },
  { key: 'mikvah', name: 'Water' },
  { key: 'synagogue', name: 'Star' },
  { key: 'hospital', name: 'Hospital' },
  { key: 'childcare', name: 'Pacifier' },
  { key: 'school', name: 'School' },
  { key: 'eruv', name: 'Rings' },
  { key: 'whatsapp', name: 'Chat' },
  { key: 'young-professional', name: 'People' },
  { key: 'cemetery', name: 'Headstone' },
  { key: 'zmanim', name: 'Candle' },
  { key: 'squares', name: 'Squares' },
] as const

export type PageIconKey = (typeof PAGE_ICONS)[number]['key']

export function isPageIcon(value: unknown): value is PageIconKey {
  return typeof value === 'string' && PAGE_ICONS.some((i) => i.key === value)
}

type Page = { id: string; icon?: string; placeKind?: PlaceKind }

/** The key a page's icon is drawn by: its pick, else its kind's. */
export function glyphKeyOf(page: Page): string {
  return isPageIcon(page.icon) ? page.icon : kindKey(page)
}

/** glyphKeyOf for a page known only by id, looked up in `categories`. An id
 *  that's no page (the map's hospitals filter) is its own key. */
export function glyphKeyById(id: string, categories: readonly Page[] | null | undefined): string {
  const page = categories?.find((c) => c.id === id)
  return page ? glyphKeyOf(page) : id
}
