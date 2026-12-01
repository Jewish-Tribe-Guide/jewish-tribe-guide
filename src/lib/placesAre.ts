/**
 * What a place is, from the place (tracker 111): Google's own `types` for
 * it, which the nightly sync saves as `details.googleTypes`. A page is
 * what most of its places are, never what its name, slug or kind says.
 *
 * The names match the search's concepts (ask.ts), so "where can I eat"
 * finds every page whose places are restaurants, whatever an admin
 * called it.
 */

export type PlaceType = 'synagogue' | 'hospital' | 'hotel' | 'grocery' | 'food'

/** Checked in this order: a hotel with a restaurant in it is a hotel, a
 *  grocery with a deli counter a grocery. */
const BY_GOOGLE: [PlaceType, RegExp][] = [
  ['synagogue', /^synagogue$/],
  ['hospital', /^(hospital|general_hospital)$/],
  ['hotel', /^(lodging|hotel|motel|inn|resort_hotel|extended_stay_hotel|bed_and_breakfast|guest_house|hostel)$/],
  ['grocery', /^(grocery_store|supermarket|grocery_or_supermarket|butcher_shop|food_store|convenience_store|asian_grocery_store)$/],
  ['food', /^(restaurant|.+_restaurant|cafe|coffee_shop|tea_house|bakery|bagel_shop|deli|meal_takeaway|meal_delivery|food_court|diner|cafeteria|bar_and_grill|confectionery|dessert_shop|ice_cream_shop|juice_shop|donut_shop|sandwich_shop|chocolate_shop|candy_store)$/],
]

export const PLACE_TYPES: readonly PlaceType[] = BY_GOOGLE.map(([t]) => t)

export function isPlaceType(v: unknown): v is PlaceType {
  return typeof v === 'string' && (PLACE_TYPES as readonly string[]).includes(v)
}

/** What Google's `types` for one place say it is. null when they say none
 *  of these, or Google gave none. */
export function placeTypeOf(types: unknown): PlaceType | null {
  if (!Array.isArray(types) || types.length === 0) return null
  for (const [type, re] of BY_GOOGLE) if (types.some((t) => typeof t === 'string' && re.test(t))) return type
  return null
}

/** What each page's places are: a type held by at least half of the page's
 *  places that Google has told us about. A page with none of those is in
 *  no list, and is found by its name alone. */
export function placesAreByCategory(listings: readonly { category: string; googleTypes?: unknown }[]): Map<string, PlaceType[]> {
  const told = new Map<string, number>()
  const counts = new Map<string, Map<PlaceType, number>>()
  for (const l of listings) {
    if (!Array.isArray(l.googleTypes) || l.googleTypes.length === 0) continue
    told.set(l.category, (told.get(l.category) ?? 0) + 1)
    const type = placeTypeOf(l.googleTypes)
    if (!type) continue
    const byType = counts.get(l.category) ?? new Map<PlaceType, number>()
    byType.set(type, (byType.get(type) ?? 0) + 1)
    counts.set(l.category, byType)
  }
  const out = new Map<string, PlaceType[]>()
  for (const [category, byType] of counts) {
    const of = told.get(category) ?? 0
    const types = PLACE_TYPES.filter((t) => (byType.get(t) ?? 0) * 2 >= of)
    if (types.length) out.set(category, types)
  }
  return out
}
