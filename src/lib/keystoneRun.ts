// Keystone-K's list of the places it certifies, read by the parser written
// for its page (keystoneWatch.ts). Until Dec 30 this file was also the
// list's nightly run; the one list reader does that now (placeListRun.ts).
// What is left is the read the admin's Kosher certification page still
// makes (/api/admin/watches/kosher), to go when that page reads from the
// one reader's record.

import { WATCH_FETCH_HEADERS } from '@/lib/websiteWatch'
import { parseKeystoneList, type KeystoneEntry } from '@/lib/keystoneWatch'

/** Fewer entries than this means the page changed shape, not that Keystone-K
 *  stopped certifying half of Philadelphia. The list had 54 on Oct 5, 2026. */
const MIN_ENTRIES = 30

/** Keystone-K's list, read now: every entry on it, or why it couldn't be. */
export async function readKeystoneList(url: string): Promise<{ entries: KeystoneEntry[] } | { error: string }> {
  let res: Response
  try {
    res = await fetch(url, {
      headers: WATCH_FETCH_HEADERS,
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    })
  } catch (err) {
    return { error: `Couldn\u2019t reach Keystone-K's list (${err instanceof Error ? err.message : String(err)})` }
  }
  if (!res.ok) return { error: `Keystone-K's list answered ${res.status}` }
  const entries = parseKeystoneList(await res.text())
  if (entries.length < MIN_ENTRIES) {
    return { error: `Read only ${entries.length} places from Keystone-K's list; its page may have changed.` }
  }
  return { entries }
}
