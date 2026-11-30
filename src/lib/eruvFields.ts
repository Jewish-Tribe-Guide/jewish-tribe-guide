import type { CategoryConfig, CategoryField, FieldType } from './categories'
import type { ListingParts } from './listingParts'

// ── An eruv's fields and boxes (Nov 9) ──────────────────────────────────────
// The user, Nov 9: "keep what we have but just have it on that category page
// that way someone can change it if they want. And an admin starting a new
// community can add or change things as they apply." So the Eruv page has
// Fields like every category page (CategoryEditor), and an opened eruv
// (EruvListing) shows its boxes from them, after its name and status, which
// are always first.
//
// Four fields are the eruv table's own columns, and ready-made: the same
// name everywhere, taken off and put back but never renamed. A page that has
// never had its fields saved has these four, in the boxes an eruv always
// had. A field an admin makes keeps its value in the eruv's `details`
// (migration 094), by its key, as a listing keeps its own.

// Since Nov 30 (tracker 110) the page also starts with its Status and Map,
// the two kinds of field only an eruv has, by the keys the copy from the
// old table used: a new community's Eruv page
// needs one of them to hold eruvs at all (eruvStore's eruvPages).
export const ERUV_FIELDS: readonly CategoryField[] = [
  { key: 'eruvStatus', label: 'Status', type: 'eruvStatus' },
  { key: 'covers', label: 'Where it goes', type: 'textarea' },
  { key: 'website', label: 'Website', type: 'url' },
  { key: 'hotline', label: 'Hotline', type: 'tel' },
  { key: 'alertsUrl', label: 'Email alerts', type: 'url', linkLabel: 'Email alerts from the eruv' },
  { key: 'eruvMap', label: 'Map', type: 'mapLine' },
]

/** Where it goes in a box of its own, by that name, as it always was. */
export const ERUV_PARTS: ListingParts = { boxes: [{ title: 'Where it goes', fields: ['covers'] }] }

const BUILT_IN = new Set(ERUV_FIELDS.map((f) => f.key))

/** One of the eruv table's own columns, not a field an admin made. */
export function isEruvColumn(key: string): boolean {
  return BUILT_IN.has(key)
}

/** The kinds Add an eruv (AddEruv) takes as one input, until it is the
 *  shared Add (H1). The Eruv page itself takes every kind (Nov 30). */
export const ERUV_FIELD_TYPES: readonly FieldType[] = ['text', 'textarea', 'tel', 'url', 'number', 'boolean', 'select']

/** A new Eruv page, as the admin's switch makes it (CategoryManager): its
 *  fields and boxes saved, as a ready-made page's are, so it reads like
 *  any page from then on. No address or phone: an eruv isn't a place on
 *  the map, and its hotline is a field. Until Nov 30 it was made empty and
 *  every read filled these in (withEruvFields). */
export const ERUV_PAGE_START: Pick<CategoryConfig, 'detailFields' | 'listingParts' | 'hasAddress' | 'hasPhone'> = {
  detailFields: ERUV_FIELDS.map((f) => ({ ...f })),
  listingParts: ERUV_PARTS,
  hasAddress: false,
  hasPhone: false,
}

/** The fields made on the page: the ones whose values are kept in
 *  `details`. Only the kinds an eruv takes: a field of any other (a photo)
 *  isn't one an eruv has. */
export function ownEruvFields(fields: readonly CategoryField[]): CategoryField[] {
  return fields.filter((f) => !isEruvColumn(f.key) && f.renderAs !== 'hidden' && ERUV_FIELD_TYPES.includes(f.type))
}

const KEY = /^[a-z][a-z0-9_]{0,59}$/i

/** What an eruv keeps for its page's own fields, as sent: a field key to
 *  short text, a yes, or a few choices. Anything else is left out; an empty
 *  value isn't kept. Null when it isn't an object at all. */
export function readEruvDetails(raw: unknown): Record<string, string | boolean | string[]> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const out: Record<string, string | boolean | string[]> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 40)) {
    if (!KEY.test(k) || isEruvColumn(k)) continue
    if (typeof v === 'string' && v.trim()) out[k] = v.trim().slice(0, 600)
    else if (typeof v === 'number' && Number.isFinite(v)) out[k] = String(v)
    else if (v === true) out[k] = true
    else if (Array.isArray(v)) {
      const picks = v.filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.trim().slice(0, 120)).slice(0, 20)
      if (picks.length > 0) out[k] = picks
    }
  }
  return out
}
