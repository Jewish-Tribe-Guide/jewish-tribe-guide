import { listCategories } from './categoryStore'
import { hasBikurCholim, type CategoryConfig } from './categories'
import type { HospitalChoice } from './forms'
import { listApprovedResources } from './resourceStore'

// ── The community's hospitals, for a form that asks which (Nov 29) ──────────
// A hospital is a listing on a page with a bikur cholim section (tracker
// 111), like any other place. Until Nov 29 the volunteer form's "Where can you help?"
// and the map's hospital pins read a separate `hospital` table instead: four
// rows from the start of the project that no admin screen could edit, so a
// hospital added as a listing never reached the form, and the map pinned
// HUP, CHOP and Jefferson twice. Both cached reads underneath are the ones
// every page already uses, so an admin's save reaches this too.

/** Each listing in `categories`' hospital pages, by name. */
export function hospitalsOf(categories: readonly Pick<CategoryConfig, 'id' | 'detailFields'>[], listings: readonly { id: string; name: string; category: string }[]): HospitalChoice[] {
  const ids = new Set(categories.filter(hasBikurCholim).map((c) => c.id))
  return listings
    .filter((l) => ids.has(l.category))
    .map((l) => ({ id: l.id, name: l.name }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** The community's hospitals: none when it has no hospital page. */
export async function hospitalChoices(community: string): Promise<HospitalChoice[]> {
  const categories = await listCategories(community)
  const ids = categories.filter(hasBikurCholim).map((c) => c.id)
  const lists = await Promise.all(ids.map((category) => listApprovedResources(community, { category })))
  return hospitalsOf(categories, lists.flat())
}
