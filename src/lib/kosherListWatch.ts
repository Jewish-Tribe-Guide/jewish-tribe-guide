import type { Watch } from './watches'
import { isDirectoryWatch, isPlaceListWatch } from './placeListWatch'

/** A row still marked for Keystone-K's own reader, by the kind migration
 *  070 gave it. That reader is gone (Dec 30): the row is said to be not
 *  working until it's removed and added again (watchRunner.ts). Mekor
 *  Habracha's and KCL's lists were once known here by their addresses;
 *  every list is a row marked as one now (placeListWatch.ts). */
export function isKosherListWatch(w: Pick<Watch, 'kind'>): boolean {
  return w.kind === 'keystone_list'
}

/** Any list of places the nightly job reads, for sorting the watches. */
export function isListWatch(w: Pick<Watch, 'kind'> & { createdBy?: string | null }): boolean {
  return isKosherListWatch(w) || isPlaceListWatch({ createdBy: w.createdBy ?? null }) || isDirectoryWatch({ createdBy: w.createdBy ?? null })
}
