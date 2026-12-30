// Asking Google whether a place a list names is still open, for the card
// that suggests it. Until Dec 30 this file was the run shared by the
// readers written for Keystone-K's and Mekor Habracha's lists; the one list
// reader runs every list now (placeListRun.ts). What is left is what
// Refuah's suggested hospitals still ask (refuahSuggestRun.ts).

import { canAskGoogle, findPlaceStatus, namesOverlap } from '@/lib/googlePlaces'

/** `placeId`: the place Google found, to file with a new place, so
 *  approving it fills the listing from Google at once (the user, Nov 2). */
/** `name`: Google's own name for that place, given with `placeId` and only
 *  then: the name of the place the listing will be tied to. */
export type GoogleSays = { closed: boolean; line: string; placeId?: string; name?: string }

/** Whether Google says a place a list names is still open, as a line for
 *  its card. */
export async function askGoogleIfOpen(name: string, address: string): Promise<GoogleSays> {
  // Run with no Google key (the test project's daily run, which leaves
  // Google's paid calls out): said so, never "couldn't find it", so the
  // admin checks it's open before approving.
  if (!canAskGoogle()) return { closed: false, line: 'Google wasn’t asked whether it’s still open.' }
  const g = await findPlaceStatus(name, address)
  if (!g) return { closed: false, line: 'Google: couldn’t find it.' }
  const as = g.name ? ` (as "${g.name}")` : ''
  if (g.businessStatus === 'CLOSED_PERMANENTLY') return { closed: true, line: `Google: permanently closed${as}.` }
  // Kept only when Google's name for it is the list's, as approval asks of
  // a place picked by address (withResolvedPlaceId): Find Place's first
  // answer can be the building, or the shop next door.
  const place = g.name && namesOverlap(g.name, name) ? { placeId: g.placeId, name: g.name } : {}
  if (g.businessStatus === 'CLOSED_TEMPORARILY') return { closed: false, line: `Google: temporarily closed${as}.`, ...place }
  return { closed: false, line: `Google: open${as}.`, ...place }
}

/** A new place's details with Google's place, unless it has one. */
export function withPlaceId<T extends Record<string, unknown>>(details: T, placeId: string | undefined): T {
  return placeId && !details.placeId ? { ...details, placeId } : details
}
