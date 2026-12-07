// A page's icon is its admin's pick (board J3, Dec 1), from the site's own
// line icons, saved in the page's `icon`. Migration 129 gave every page its
// pick; one without (a page saved with the old emoji since) draws by its id,
// which for Philly's pages is their own icon's key. Each key is the one the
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
  { key: 'calendar', name: 'Calendar' },
  { key: 'squares', name: 'Squares' },
] as const

export type PageIconKey = (typeof PAGE_ICONS)[number]['key']

export function isPageIcon(value: unknown): value is PageIconKey {
  return typeof value === 'string' && PAGE_ICONS.some((i) => i.key === value)
}

type Page = { id: string; icon?: string }

/** The key a page's icon is drawn by: its pick, else its id. */
export function glyphKeyOf(page: Page): string {
  return isPageIcon(page.icon) ? page.icon : page.id
}

/** glyphKeyOf for a page known only by id, looked up in `categories`. An id
 *  that's no page (the map's hospitals filter) is its own key. */
export function glyphKeyById(id: string, categories: readonly Page[] | null | undefined): string {
  const page = categories?.find((c) => c.id === id)
  return page ? glyphKeyOf(page) : id
}
