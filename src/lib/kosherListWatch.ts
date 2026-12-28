import type { Watch } from './watches'
import { isMekorList } from './mekorWatch'
import { isKclList } from './kclWatch'
import { isPlaceListWatch } from './placeListWatch'

/** A certifier's list: Keystone-K's, Mekor Habracha's or KCL's. One test
 *  for every place that sorts the watches, since three copies of it named
 *  only the first two, and KCL's list (added Nov 4) went under "Other" on
 *  Watches and was counted with the plain websites (the user, Nov 4). */
export function isKosherListWatch(w: Pick<Watch, 'kind' | 'url'>): boolean {
  return w.kind === 'keystone_list' || isMekorList(w.url) || isKclList(w.url)
}

/** Any list of places the nightly job reads: one of those three, read by
 *  code written for it, or one an admin gave in Add's box, read by the AI
 *  when its words change (placeListWatch.ts, Dec 24). For sorting the
 *  watches; `isKosherListWatch` still says which have a reader of their
 *  own. */
export function isListWatch(w: Pick<Watch, 'kind' | 'url'> & { createdBy?: string | null }): boolean {
  return isKosherListWatch(w) || isPlaceListWatch({ createdBy: w.createdBy ?? null })
}
