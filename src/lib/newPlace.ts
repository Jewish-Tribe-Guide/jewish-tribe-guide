// What's changed is a "New" label on the place, not a feed (the user,
// Dec 16; job 15 in docs/what-the-site-is.md). A place carries it for its
// first NEW_PLACE_DAYS on the site, wherever it shows, as Google Maps
// marks a new business. Dated by the listing's own row (`created_at`,
// written when an admin's approval puts it on), so it needs no read of
// the activity log.

/** How long a place counts as new. A month: long enough that a place
 *  added on a quiet week is still seen as new by someone who looks in
 *  every few weeks; short enough that "New" still means something. */
export const NEW_PLACE_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000

/** Whether a place added at `addedAt` is still new at `now`. A place
 *  with no date (a row from before the field was read) isn't. */
export function isNewPlace(addedAt: string | undefined, now: number): boolean {
  if (!addedAt) return false
  const at = Date.parse(addedAt)
  if (Number.isNaN(at)) return false
  return now - at >= 0 ? now - at < NEW_PLACE_DAYS * DAY_MS : true
}
