// A watched website: read it, keep its words' fingerprint, and say whether
// they changed since last time (freshness map, Oct 5). Server-only.
//
// "Changed" is the signal, not a verdict: a page that changed gets looked at
// (by an admin now; by the AI week reader for a shul's times next), a page
// that didn't is left alone.

import { createHash } from 'node:crypto'
import type { WatchOutcome } from './watches'

/** Chrome's version on a date: 130 shipped Oct 15, 2024, and a new one
 *  ships every four weeks. One behind, so it's never a version not out yet.
 *  The agent was fixed at Chrome 130 until Dec 2, when Keystone-K's server
 *  had been dropping it for three days (anything older than 135 went
 *  unanswered; 135 and up, and Firefox, were fine): a stale browser
 *  version reads as a bot. So it's worked out, never written down. */
export function chromeMajor(now = Date.now()): number {
  const weeks = (now - Date.UTC(2024, 9, 15)) / (7 * 24 * 3600 * 1000)
  return 130 + Math.max(0, Math.floor(weeks / 4) - 1)
}

export function watchUserAgent(now = Date.now()): string {
  return `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeMajor(now)}.0.0.0 Safari/537.36 PhillyJewishGuide/1.0`
}

/** How every watch asks for a page: a browser's ordinary headers, with an
 *  agent that still names the guide. Measured Oct 5 against the pages the
 *  guide watches: Lower Merion's and Sons of Israel's sites answer 406
 *  without them, Keystone-K's answers 403 to the usual bot form
 *  ("compatible;"). Not a disguise: the guide's name is in it.
 *
 *  Some shul sites still refuse now and then (a firewall scoring requests:
 *  the same address gave 200 and 406 minutes apart). A refusal (401, 403,
 *  429) is drawn in a browser since Nov 29 (readListingPage). Since Oct 22
 *  every ShulCloud site (Sons of Israel's, Lower Merion's) answers any
 *  program 406, these headers or not, so since Dec 17 a 406 is drawn in a
 *  browser too (refusal, browserIntroduction). Any other answer shows the
 *  watch as not working and the admin is told. */
export const WATCH_FETCH_HEADERS: Record<string, string> = {
  'user-agent': watchUserAgent(),
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'accept-language': 'en-US,en;q=0.9',
  'accept-encoding': 'gzip, deflate, br',
}

/** A page's readable words, so a change to its markup, scripts or styling
 *  isn't a change. */
export function pageWords(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function pageHash(html: string): string {
  return createHash('sha256').update(pageWords(html)).digest('hex')
}
/** A page with fewer words than this didn't really load (a firewall's
 *  challenge page, an empty shell that builds itself in the browser). */
export const MIN_PAGE_WORDS = 30

/** Reads a page and fingerprints its words. Never throws: a page that
 *  can't be read is a failed run, with the reason. */
export async function readWebsite(url: string, fetcher: typeof fetch = fetch): Promise<WatchOutcome> {
  let res: Response
  try {
    res = await fetcher(url, {
      headers: WATCH_FETCH_HEADERS,
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    })
  } catch (err) {
    return { ok: false, error: `Couldn\u2019t reach the page (${err instanceof Error ? err.message : String(err)})` }
  }
  if (!res.ok) return { ok: false, error: `The page answered ${res.status}` }
  const html = await res.text()
  const words = pageWords(html)
  if (words.split(' ').length < MIN_PAGE_WORDS) {
    return { ok: false, error: 'The page came back nearly empty (blocked, or built in the browser)' }
  }
  return { ok: true, filed: 0, pageHash: createHash('sha256').update(words).digest('hex') }
}
