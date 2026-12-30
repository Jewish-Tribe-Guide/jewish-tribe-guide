// Mekor Habracha's kosher list, read by the parser written for its page
// (mekorWatch.ts). Until Dec 30 this file was also the list's nightly run;
// the one list reader does that now (placeListRun.ts). What is left is the
// read the admin's Kosher certification page still makes
// (/api/admin/watches/kosher), to go when that page reads from the one
// reader's record.

import { WATCH_FETCH_HEADERS } from '@/lib/websiteWatch'
import { parseMekorList, type MekorEntry } from '@/lib/mekorWatch'

/** Fewer places than this means the page changed shape, not that Mekor
 *  dropped half its list. The list had 78 on Oct 18, 2026. */
const MIN_ENTRIES = 40

/** The food places a kosher list is compared with. */
export const CATEGORIES = ['restaurant', 'grocery']

/** Mekor Habracha's list, read now: its entries and its "Last Updated"
 *  date, or why it couldn't be. */
export async function readMekorList(url: string): Promise<{ updated: string | null; entries: MekorEntry[] } | { error: string }> {
  let res: Response
  try {
    res = await fetch(url, { headers: WATCH_FETCH_HEADERS, cache: 'no-store', signal: AbortSignal.timeout(20_000) })
  } catch (err) {
    return { error: `Couldn’t reach Mekor Habracha’s list (${err instanceof Error ? err.message : String(err)})` }
  }
  if (!res.ok) return { error: `Mekor Habracha’s list answered ${res.status}` }
  const { updated, entries } = parseMekorList(await res.text())
  if (entries.length < MIN_ENTRIES) {
    return { error: `Read only ${entries.length} places from Mekor Habracha’s list; its page may have changed.` }
  }
  return { updated, entries }
}
