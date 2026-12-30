import { listingSlug } from './listingSlug'

// How the Map's address names the place that is picked: `?place=`.
//
// It is the Map with a place picked, not the place's own page, so it stays
// a `?place=` on the Map's address; but it says the place the way the
// place's own address does (/philly/restaurant/bar-bomb-n-fb212e →
// ?place=bar-bomb-n-fb212e), not by its long id (the owner, Dec 30: "instead
// of the name of the place like we have in category landing page. Is that
// on purpose?"). A link from before then, with the long id, still opens
// its place.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Named = { id: string; name: string }

/** What `?place=` says for a place: its readable name and the start of
 *  its id, as its own address has. Anything on the Map that isn't a
 *  listing (an eruv's lines, a dropped pin) keeps the id it has. */
export function placeKey(place: Named): string {
  return UUID.test(place.id) ? listingSlug(place) : place.id
}

/** Whether `?place=` names this place, by its readable key or its id. */
export function namesPlace(param: string | null | undefined, place: Named): boolean {
  return !!param && (param === place.id || param === placeKey(place))
}

/** The place `?place=` names, among these. */
export function placeNamed<T extends Named>(places: readonly T[], param: string | null | undefined): T | undefined {
  if (!param) return undefined
  return places.find((p) => placeKey(p) === param) ?? places.find((p) => p.id === param)
}
