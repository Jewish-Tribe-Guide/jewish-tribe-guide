import type { DirectoryResource } from '@/types'
import { hechsherFieldOf, type CategoryConfig } from '@/lib/categories'
import { KOSHER_SECTION, boxDate, personConfirmedAt } from '@/lib/boxDates'
import { googleKeeps } from '@/lib/contactRead'
import { boxesGiven } from '@/lib/listingView'

// ─────────────────────────────────────────────────────────────────────────────
// Who said so, and when: one answer for any fact on a place.
//
// The design's third step (docs/design.md, agreed Dec 28): every fact
// carries its witness and date. The site has kept both for a while, but
// the answer was worked out in several places: a box's date (boxDates.ts),
// the list of fields Google keeps on a place, the listing's own date, and
// which box a field sits in (listingView.ts). The first count of live was
// a script that stitched them together. This is that answer once, by the
// same rules the screens go by, so it can be counted and, later, recorded
// against each fact as it is written.
//
// It reads what is stored and changes nothing. A date belongs to a box,
// and since the step's second part a check that dates a box says which of
// its fields it read (ConfirmedFrom.facts): its date then speaks for those
// alone. A date from before says nothing of which, and speaks for the box.
//
// For the site owner and for counting. Not shown to a visitor, who sees
// "Checked <date>" under a box, nor to a community's admin (the owner,
// Dec 28: "what things are necessary for an admin and what should just be
// for superadmin").
// ─────────────────────────────────────────────────────────────────────────────

export type Witness =
  /** Something that reads the place gave or confirmed it: Google, a
   *  certifier's list, the place's own website, Refuah. */
  | { who: 'check'; name: string; at: string }
  /** A person did: a visitor's "Yes", an edit an admin approved, or an
   *  admin's approval of what a source brought. */
  | { who: 'person'; by: 'visitor' | 'edit' | 'admin'; at: string }
  /** It has a date and nobody is known to have given it: an admin's stamp
   *  on a whole listing, or a date from before the site kept who. */
  | { who: 'unknown'; at: string }

export const GOOGLE = 'Google'

type Page = Pick<CategoryConfig, 'detailFields'> & CategoryConfig

/** The boxes whose date speaks for this fact, by the page's fields and
 *  never by which page it is. */
export function factBoxes(item: DirectoryResource, category: Page, key: string): string[] {
  const field = category.detailFields.find((f) => f.key === key)
  // A shul's usual times: its weekday and Shabbos boxes. A posted week is
  // other facts, dated on its own (THIS_WEEK_SECTION).
  if (field?.type === 'minyanim') return ['weekday', 'shabbos']
  if (field && hechsherFieldOf(category)?.key === key) return [KOSHER_SECTION]
  // Hours of a kind of their own (a mikvah's women's): that section.
  if (field?.type === 'hours' && field.audienceKey) return [field.audienceKey]
  // One of the admin's boxes, a section, or the contact box.
  const given = boxesGiven(item, category, [key])
  // About, the main card and the Shabbos card are dated under their own
  // field's key (ListingView).
  return given.length ? given : [key]
}

const newest = <T extends { at: string }>(all: readonly T[]): T | undefined => [...all].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0]

/** Who gave or last confirmed this fact, and when; null when nothing
 *  dates it. */
export function factWitness(item: DirectoryResource, category: Page, key: string): Witness | null {
  // What Google keeps on this place is Google's, as of its last sync.
  if (item.googleSyncedAt && googleKeeps(item as unknown as Record<string, unknown>, key)) return { who: 'check', name: GOOGLE, at: item.googleSyncedAt }
  const dated = factBoxes(item, category, key).flatMap((box): Witness[] => {
    const { confirmedAt: at, source, by } = boxDate(item, box)
    if (!at) return []
    // A check that says which fields it read speaks for those alone: the
    // contact box's date, for the phone a page gave and not the address.
    if (source?.facts && !source.facts.includes(key)) return []
    if (source) return [{ who: 'check', name: source.from, at }]
    // A box's own date that no check gave is a visitor's tap; the
    // listing's is whoever it says, and an admin's stamp says nobody.
    if (by && by.at === at) return [{ who: 'person', by: by.by, at }]
    return [{ who: 'unknown', at }]
  })
  if (dated.length) return newest(dated)!
  // No box of its own has a date: the listing's, when a person gave it.
  const at = personConfirmedAt(item)
  if (!at) return null
  return item.confirmedBy?.at === at ? { who: 'person', by: item.confirmedBy.by, at } : { who: 'unknown', at }
}

/** Every fact a place holds: its address and phone, and each of its
 *  page's fields with something in it. */
export function factsOf(item: DirectoryResource, category: Page): { key: string; witness: Witness | null }[] {
  const row = item as unknown as Record<string, unknown>
  const filled = (v: unknown) => v != null && v !== '' && !(Array.isArray(v) && v.length === 0) && !(typeof v === 'object' && !Array.isArray(v) && Object.keys(v as object).length === 0)
  const keys = [...(['address', 'phone'] as const).filter((k) => filled(row[k])), ...category.detailFields.filter((f) => filled(row[f.key])).map((f) => f.key)]
  return [...new Set(keys)].map((key) => ({ key, witness: factWitness(item, category, key) }))
}
